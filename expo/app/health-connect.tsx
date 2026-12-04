import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HealthExerciseIllustration } from '@/components/HealthExerciseIllustration';

import { Body, Button, Card, Caption, Heading, Icon, type IconName, Label, useTheme } from '@/design-system';
import { useT } from '@/hooks/useT';
import { useAppState } from '@/providers/app-state-provider';
import { useHealthSyncContext } from '@/providers/health-sync-provider';

const DATA_ICONS: IconName[] = ['balance', 'steps', 'exercise'];

/**
 * 登録 (onboarding) の直後に表示するヘルス連携誘導画面 (PRD §5)。
 *
 * `decideInitialRoute()` が `healthConnectSeenAtISO` を見て遷移する。
 * 連携 / スキップどちらでも `markHealthConnectSeen()` を呼び、未課金なら `/trial-intro` へ進む
 * (課金済みでこの画面に来る人は `/` へ戻す)。
 *
 * iOS では「あとで」を出さず、CTA は「続ける」にする (App Store Guideline 5.1.1(iv), 2026-10-29 リジェクト)。
 * 許可を求める前の説明画面からは必ず OS の許可ダイアログへ進ませ、許可するかどうかは
 * OS のダイアログ側で選ばせる。拒否しても次の画面へ進むので、アプリはそのまま使える。
 * Android は Health Connect 未インストール時に抜け道が要るため「あとで」を残す。
 *
 * v1.7+: Android の Health Connect プロバイダ未インストール / 要更新時は、
 * 自動 Play Store 遷移を回避してユーザーに明示的に伝える。「インストールへ」
 * ボタンで Play Store を能動的に開き、戻ってきたタイミングで再度連携できる。
 */
export default function HealthConnectRoute() {
  const router = useRouter();
  const t = useTheme();
  const tr = useT();
  const { markHealthConnectSeen, settings } = useAppState();
  const healthSync = useHealthSyncContext();
  const [busy, setBusy] = useState<boolean>(false);
  const dataItems = tr('healthConnect.dataItems', { returnObjects: true }) as string[];

  const paid = settings.subscriptionStatus === 'active' || settings.subscriptionStatus === 'trialing';
  const goNext = useCallback(() => {
    markHealthConnectSeen();
    router.replace(paid ? '/' : '/trial-intro');
  }, [markHealthConnectSeen, paid, router]);

  const handleConnect = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (healthSync.supported) {
        await healthSync.requestPermissions();
      }
    } finally {
      setBusy(false);
      goNext();
    }
  }, [busy, goNext, healthSync]);

  const handleInstallProvider = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      await healthSync.openInstallPage();
    } finally {
      setBusy(false);
    }
  }, [busy, healthSync]);

  const providerMissing =
    healthSync.status === 'provider_missing' ||
    healthSync.status === 'provider_update_required';
  const needsInstall = providerMissing && healthSync.supported;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flex: 1, backgroundColor: t.colors.surface.default }} testID="health-connect-screen">
        <LinearGradient
          colors={[t.colors.surface.default, t.colors.surface.sunken]}
          style={StyleSheet.absoluteFill}
        />
        <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: t.spacing['5'],
              paddingTop: t.spacing['6'],
              paddingBottom: t.spacing['5'],
              flexGrow: 1,
              gap: t.spacing['4'],
            }}
            keyboardShouldPersistTaps="handled"
          >
            <Heading size="2xl">{tr('healthConnect.title')}</Heading>
            <Body tone="secondary">{tr('healthConnect.subtitle')}</Body>

            <View style={{ flex: 1, justifyContent: 'center' }}>
              <HealthExerciseIllustration />
            </View>

            <View style={{ gap: t.spacing['2'] }}>
              {/* 取り込む項目。主役は上の動きなので、1行に収める */}
              <View style={{ flexDirection: 'row', gap: t.spacing['2'], paddingBottom: t.spacing['2'] }} accessibilityLabel={tr('healthConnect.dataLabel')}>
                {DATA_ICONS.map((icon, i) => (
                  <View key={icon} style={{ flex: 1, alignItems: 'center', gap: t.spacing['1'] }}>
                    <Icon name={icon} size={20} color={t.colors.action.primary.default} />
                    <Body size="sm" tone="secondary" align="center">{dataItems[i] ?? ''}</Body>
                  </View>
                ))}
              </View>
              {needsInstall ? (
                <Card variant="raised" style={{ gap: t.spacing['1'] }}>
                  <Label>{tr('healthConnect.providerRequired')}</Label>
                  <Body size="sm" tone="secondary">
                    {healthSync.status === 'provider_update_required'
                      ? tr('healthConnect.providerUpdateMsg')
                      : tr('healthConnect.providerInstallMsg')}
                  </Body>
                </Card>
              ) : null}
              {!healthSync.supported ? (
                <Body size="sm" tone="secondary" align="center" testID="health-connect-unsupported">
                  {tr('healthConnect.unsupported')}
                </Body>
              ) : null}
              {__DEV__ ? (
                <Caption tone="secondary" align="center">
                  [DEV] status: {healthSync.status} | supported: {String(healthSync.supported)}
                </Caption>
              ) : null}
            </View>
          </ScrollView>

          <View
            style={{
              paddingHorizontal: t.spacing['5'],
              paddingTop: t.spacing['2'],
              paddingBottom: t.spacing['3'],
              gap: t.spacing['2'],
            }}
          >
            {needsInstall ? (
              <Button
                label={healthSync.status === 'provider_update_required' ? tr('healthConnect.ctaUpdate') : tr('healthConnect.ctaInstall')}
                variant="primary"
                size="lg"
                fullWidth
                onPress={handleInstallProvider}
                disabled={busy}
                testID="health-connect-install-cta"
              />
            ) : (
              <Button
                label={healthSync.supported ? tr('healthConnect.ctaConnect') : tr('healthConnect.ctaStart')}
                variant="primary"
                size="lg"
                fullWidth
                onPress={healthSync.supported ? handleConnect : goNext}
                disabled={busy}
                testID="health-connect-cta"
              />
            )}
            {healthSync.supported && Platform.OS !== 'ios' ? (
              <Button
                label={tr('healthConnect.skip')}
                variant="ghost"
                size="lg"
                fullWidth
                onPress={goNext}
                disabled={busy}
                testID="health-connect-skip"
              />
            ) : null}
          </View>
        </SafeAreaView>
      </View>
    </>
  );
}
