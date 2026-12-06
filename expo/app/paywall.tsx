import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/design-system/components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PurchasesOffering, PurchasesPackage } from 'react-native-purchases';

import { ENTITLEMENT_ID, PAYWALL_SKIP_ENABLED } from '@/constants/iap';
import { LEGAL_LINKS } from '@/constants/onboarding';
import { Badge, Body, Button, Label, SelectCard, useTheme, type Theme } from '@/design-system';
import { fontSize as fs, lineHeight as lh } from '@/design-system/tokens/primitives/typography';
import { useAppState } from '@/providers/app-state-provider';
import { useT } from '@/hooks/useT';
import { useLocale } from '@/hooks/useLocale';
import { track } from '@/utils/analytics';
import { fetchFreeTrialDays, fetchOffering, purchase } from '@/utils/iap';
import { formatDailyPrice, trialTimelineDays } from '@/utils/paywall-pricing';
import {
  getTrialNotificationPermissionStatus,
  scheduleTrialExpiryNotification,
} from '@/utils/trial-notifications';

export default function PaywallRoute() {
  const router = useRouter();
  const t = useTheme();
  const tr = useT();
  const { uiLanguage } = useLocale();
  const styles = useMemo(() => makeStyles(t), [t]);
  const { restorePurchase, markPaywallSeen, completePurchase, settings, updateSettingsValues } = useAppState();

  const [offering, setOffering] = useState<PurchasesOffering | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  // ストアが実際に提示する無料トライアル日数 (プランごと)。0 = トライアルなし (文言で無料を謳わない)
  const [trialDaysByPlan, setTrialDaysByPlan] = useState<{ annual: number; monthly: number }>({ annual: 0, monthly: 0 });
  // 年額を初期選択にする (PRD §6.1)
  const [selectedPlan, setSelectedPlan] = useState<'annual' | 'monthly'>('annual');
  // 通知が許可されていないのに「お知らせします」と出さないための状態
  const [notifyOff, setNotifyOff] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    getTrialNotificationPermissionStatus().then((status) => {
      if (!cancelled) setNotifyOff(status === 'denied' || status === 'undetermined');
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const [purchasing, setPurchasing] = useState<string | null>(null); // identifier of purchasing pkg

  const isTrialOrActive = settings.subscriptionStatus === 'trialing' || settings.subscriptionStatus === 'active';

  // 取得失敗時に再試行できるよう、loadAttempt を依存に入れて再フェッチする
  const [loadAttempt, setLoadAttempt] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchOffering()
      .then(async (res) => {
        const [annual, monthly] = await Promise.all([
          fetchFreeTrialDays(res?.annual ?? res?.availablePackages.find((p) => p.packageType === 'ANNUAL')),
          fetchFreeTrialDays(res?.monthly ?? res?.availablePackages.find((p) => p.packageType === 'MONTHLY')),
        ]);
        if (cancelled) return;
        setTrialDaysByPlan({ annual, monthly });
        setOffering(res);
      })
      .catch((e) => console.log('[paywall] fetchOffering failed', e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadAttempt]);

  const handlePurchase = useCallback(
    async (pkg: PurchasesPackage, trialDays: number) => {
      if (purchasing) return;
      setPurchasing(pkg.identifier);
      try {
        const info = await purchase(pkg);
        if (info) {
          // subscriptionStatus を即座に更新してからナビゲート (タイミング問題を防ぐ)
          completePurchase(info);
          const startedTrial = trialDays > 0 && ['TRIAL', 'INTRO'].includes(info.entitlements.active[ENTITLEMENT_ID]?.periodType ?? '');
          track('trial_started', { plan: pkg.packageType === 'ANNUAL' ? 'annual' : pkg.packageType === 'MONTHLY' ? 'monthly' : 'unknown' });

          // トライアル開始 → 終了48h前のローカル通知をスケジュール。
          // 許可は前の画面 (/trial-reminder) で聞いている。ここでは聞かない
          if (startedTrial) {
            await scheduleTrialExpiryNotification(new Date().toISOString(), trialDays, uiLanguage);
          }

          router.replace('/');
        }
      } catch (e: unknown) {
        const err = e as { message?: string };
        Alert.alert(tr('paywall.alerts.purchaseError'), err.message ?? tr('paywall.alerts.purchaseErrorRetry'));
      } finally {
        setPurchasing(null);
      }
    },
    [purchasing, completePurchase, router, tr, uiLanguage]
  );

  const handleRestore = useCallback(async () => {
    const restored = await restorePurchase();
    if (restored) {
      track('purchase_restored');
      markPaywallSeen();
      // 終了前の通知は、受け取った購入状態に合わせて app-state が予約・取り消しする
      router.replace('/');
    } else {
      Alert.alert(tr('paywall.alerts.restoreFail'), tr('paywall.alerts.restoreFailBody'));
    }
  }, [restorePurchase, markPaywallSeen, router, tr]);

  // 強制課金型 (PRD §6.1): paywall は「あとで」スキップ不可。
  // ユーザーは「購読する」or「復元する」のいずれかでホームへ進む。

  const openLegal = (url: string) => {
    Linking.openURL(url).catch((e) => console.warn('[paywall] failed to open legal URL', e));
  };

  const monthlyPkg = offering?.monthly ?? offering?.availablePackages.find((p) => p.packageType === 'MONTHLY');
  const annualPkg = offering?.annual ?? offering?.availablePackages.find((p) => p.packageType === 'ANNUAL');

  // 年額が月額の何ヶ月分お得か。価格は地域で変わるので固定文言にせず、ストアの価格から計算する
  // (例: ¥300 × 12 = ¥3,600 に対して ¥3,000 → 約2ヶ月分)。1ヶ月未満しか差が無ければ従来の「お得」に戻す
  const savedMonths =
    monthlyPkg && annualPkg && monthlyPkg.product.price > 0
      ? Math.round((monthlyPkg.product.price * 12 - annualPkg.product.price) / monthlyPkg.product.price)
      : 0;
  const dailyPrice = annualPkg
    ? formatDailyPrice(annualPkg.product.price, annualPkg.product.currencyCode, uiLanguage === 'ja' ? 'ja-JP' : 'en-US')
    : null;

  const selectedType: 'annual' | 'monthly' =
    (selectedPlan === 'annual' && annualPkg) || !monthlyPkg ? 'annual' : 'monthly';
  const selectedPkg = selectedType === 'annual' ? annualPkg : monthlyPkg;
  const trialDays = trialDaysByPlan[selectedType];
  const timeline = trialTimelineDays(trialDays);

  const plans = [
    annualPkg
      ? {
          type: 'annual' as const,
          pkg: annualPkg,
          price: tr('paywall.perYear', { price: annualPkg.product.priceString }),
          detail: [tr('paywall.annual'), dailyPrice ? tr('paywall.perDay', { price: dailyPrice }) : null].filter(Boolean).join(' · '),
          badge: savedMonths >= 1 ? tr('paywall.discountMonths', { months: savedMonths }) : tr('paywall.discount'),
        }
      : null,
    monthlyPkg
      ? {
          type: 'monthly' as const,
          pkg: monthlyPkg,
          price: tr('paywall.perMonth', { price: monthlyPkg.product.priceString }),
          detail: tr('paywall.monthly'),
          badge: null,
        }
      : null,
  ].filter((p) => p !== null);

  return (
    <>
      <Stack.Screen options={{ headerShown: false, presentation: 'modal' }} />
      <View style={styles.page} testID="paywall-screen">
        <LinearGradient colors={[t.colors.surface.default, t.colors.surface.raised]} style={StyleSheet.absoluteFill} />
        <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
          {/* 強制課金型なので閉じるボタンなし。ヘッダー余白だけ確保。 */}
          <View style={styles.closeRow} />

          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            <Text style={styles.title}>{tr('paywall.title')}</Text>
            {/* 無料期間の説明は前の画面で済ませている。ここは日付の並びで示す */}
            {loading || !offering ? null : timeline ? (
              <TrialTimeline
                rows={[
                  { day: tr('paywall.timeline.today'), text: tr('paywall.timeline.start') },
                  ...(timeline.notifyDay
                    ? [{ day: tr('paywall.timeline.day', { n: timeline.notifyDay }), text: tr(notifyOff ? 'paywall.timeline.notifyOff' : 'paywall.timeline.notify') }]
                    : []),
                  { day: tr('paywall.timeline.day', { n: timeline.chargeDay }), text: tr('paywall.timeline.charge') },
                ]}
              />
            ) : (
              <Body tone="secondary">{tr('paywall.subtitleNoTrial')}</Body>
            )}

            {/* PRICING */}
            {loading ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator color={t.colors.action.text.default} />
                <Text style={styles.priceSub}>{tr('paywall.loading')}</Text>
              </View>
            ) : !offering ? (
              <View style={styles.loadingBox}>
                <Text style={styles.priceSub}>{tr('paywall.loadError')}</Text>
                <Text style={styles.priceHint}>{tr('paywall.loadErrorHint')}</Text>
                <Button
                  label={tr('paywall.reload')}
                  variant="secondary"
                  size="sm"
                  onPress={() => setLoadAttempt((n) => n + 1)}
                  testID="paywall-reload"
                />
              </View>
            ) : (
              <View style={{ gap: t.spacing['3'] }}>
                {plans.map((plan) => (
                  <SelectCard
                    key={plan.type}
                    // 請求額と期間を一番大きく出す。1日あたりは添え物 (App Store 審査 3.1.2)
                    label={plan.price}
                    hint={plan.detail}
                    selected={selectedType === plan.type}
                    disabled={!!purchasing}
                    onPress={() => setSelectedPlan(plan.type)}
                    trailing={plan.badge ? <Badge tone="accent" size="sm">{plan.badge}</Badge> : undefined}
                    testID={`paywall-plan-${plan.pkg.packageType}`}
                  />
                ))}
              </View>
            )}

            {/* 注意書きはスクロール側に置く。固定フッターに置くと、大きな文字サイズでプランが隠れる */}
            <Body size="sm" tone="secondary">
              {/* 解約の期限はストアで違う。Apple はトライアル終了の24時間前までと案内している。Google Play にその期限は無い */}
              {trialDays > 0
                ? tr(Platform.OS === 'ios' ? 'paywall.priceHint' : 'paywall.priceHintAndroid', { days: trialDays })
                : tr(Platform.OS === 'ios' ? 'paywall.priceHintNoTrial' : 'paywall.priceHintNoTrialAndroid')}
            </Body>
          </ScrollView>

          <View style={styles.footer}>
            {selectedPkg && !loading ? (
              <Button
                label={trialDays > 0 ? tr('paywall.cta', { days: trialDays }) : tr('paywall.ctaNoTrial')}
                variant="primary"
                size="lg"
                fullWidth
                loading={!!purchasing}
                disabled={!!purchasing || isTrialOrActive}
                onPress={() => handlePurchase(selectedPkg, trialDays)}
                testID="paywall-purchase"
              />
            ) : null}
            {PAYWALL_SKIP_ENABLED ? (
              <Pressable
                onPress={() => {
                  updateSettingsValues({
                    subscriptionStatus: 'trialing',
                    trialStartedAtISO: settings.trialStartedAtISO ?? new Date().toISOString(),
                  });
                  router.replace('/');
                }}
                style={{ alignItems: 'center', paddingVertical: 8 }}
              >
                <Text style={{ fontSize: fs.xs, color: t.colors.status.danger.default, fontWeight: '700' }}>
                  {__DEV__ ? '[DEV]' : '[TEST]'} Paywall スキップ {/* i18n-ignore: dev/test-only label */}
                </Text>
              </Pressable>
            ) : null}
            <View style={styles.secondaryRow}>
              <Pressable
                onPress={handleRestore}
                testID="paywall-restore"
                accessibilityRole="button"
                accessibilityLabel={tr('paywall.restore')}
              >
                <Label size="sm" tone="link">{tr('paywall.restore')}</Label>
              </Pressable>
            </View>
            <View style={styles.legalRow}>
              <Pressable onPress={() => openLegal(LEGAL_LINKS.terms)}>
                <Body size="sm" tone="link" style={{ textDecorationLine: 'underline' }}>{tr('nav.terms')}</Body>
              </Pressable>
              <Body size="sm" tone="secondary">·</Body>
              <Pressable onPress={() => openLegal(LEGAL_LINKS.privacy)}>
                <Body size="sm" tone="link" style={{ textDecorationLine: 'underline' }}>{tr('nav.privacy')}</Body>
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      </View>
    </>
  );
}

/** 今日 → お知らせ → 課金開始 を縦に並べる。いまの位置 (今日) だけ点を濃くする。 */
function TrialTimeline({ rows }: { rows: { day: string; text: string }[] }) {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);
  return (
    <View testID="paywall-timeline">
      {rows.map((row, i) => (
        <View key={row.day} style={styles.timelineRow} accessible accessibilityLabel={`${row.day} ${row.text}`}>
          <View style={styles.timelineRail}>
            <View style={[styles.timelineDot, i === 0 ? styles.timelineDotNow : null]} />
            {i < rows.length - 1 ? <View style={styles.timelineLine} /> : null}
          </View>
          <View style={styles.timelineText}>
            <Label>{row.day}</Label>
            <Body size="sm" tone="secondary">{row.text}</Body>
          </View>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  page: { flex: 1, backgroundColor: t.colors.surface.default },
  safe: { flex: 1 },
  closeRow: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: t.spacing['5'] },
  scroll: { paddingHorizontal: t.spacing['6'], paddingTop: t.spacing['6'], paddingBottom: t.spacing['5'], gap: t.spacing['5'] }, // 上を左右 (24) とそろえる
  title: { fontSize: fs['3xl'], fontWeight: '700', color: t.colors.content.primary, lineHeight: 36 },
  loadingBox: { backgroundColor: t.colors.surface.raised, borderRadius: t.radius['2xl'], padding: t.spacing['5'], alignItems: 'center', gap: t.spacing['2'] },
  priceSub: { fontSize: fs.md, color: t.colors.content.secondary },
  priceHint: { fontSize: fs.sm, lineHeight: lh.sm, color: t.colors.content.secondary },
  timelineRow: { flexDirection: 'row', gap: t.spacing['3'] },
  timelineRail: { alignItems: 'center', width: t.spacing['3'], paddingTop: t.spacing['1'] },
  timelineDot: { width: t.spacing['3'], height: t.spacing['3'], borderRadius: t.radius.full, backgroundColor: t.colors.action.primary.container },
  timelineDotNow: { backgroundColor: t.colors.action.primary.default },
  timelineLine: { flex: 1, width: 2, marginVertical: t.spacing['1'], backgroundColor: t.colors.action.primary.container },
  timelineText: { flex: 1, paddingBottom: t.spacing['3'] },
  footer: { paddingHorizontal: t.spacing['6'], paddingTop: t.spacing['2'], paddingBottom: t.spacing['4'], gap: t.spacing['3'] },
  secondaryRow: { flexDirection: 'row', justifyContent: 'center', gap: t.spacing['3'] },
  legalRow: { flexDirection: 'row', justifyContent: 'center', gap: t.spacing['2'] },
});
