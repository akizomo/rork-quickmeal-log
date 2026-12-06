/**
 * HomeNoticeSlot — ホームの「お知らせの席」(PRD v1.25 §6.10)。
 *
 * これまで StatusCard の上に最大3枚が縦に積まれていたカード
 *   ① 今週の収支を合わせる提案 / 調整中の表示 (WeeklyBalanceBanner)
 *   ② 先週の振り返りの予告 (WeeklyRecapTeaser)
 *   ③ ウィジェット追加の案内 (QuickLogSection の WidgetNudgeBanner。Android のみ)
 * を、**1枚だけ**出す1行に集約した。優先順は ①②③。×で閉じると次が出る。
 * 出す条件・閉じたときの記憶は、これまでのカードと同じ設定値 (dismissWeeklyBalanceBanner /
 * weeklyRecapDismissedWeekKey / widgetNudgeDismissedAtISO) をそのまま使う。
 */
import { useRouter } from 'expo-router';
import React, { memo, useMemo } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Body, Icon, IconButton, Label, useTheme, type Theme } from '@/design-system';
import { fontScale } from '@/design-system/tokens/primitives/typography';
import { useT } from '@/hooks/useT';
import { useAppState } from '@/providers/app-state-provider';
import { FREQUENT_TAB_MIN_LOGS } from '@/utils/quick-log-history';
import { computeWeeklyRecap } from '@/utils/weekly-recap';
import { widgetRequestPin } from '@/utils/widget-bridge';

function formatSignedKcal(kcal: number): string {
  if (kcal > 0) return `+${kcal.toLocaleString()}`;
  if (kcal < 0) return `−${Math.abs(kcal).toLocaleString()}`;
  return '±0';
}

type Notice = {
  key: 'balance' | 'recap' | 'widget';
  title: string;
  /** 右の文字リンク。無ければ › だけ */
  cta?: string;
  onPress: () => void;
  onDismiss: () => void;
};

export const HomeNoticeSlot = memo(function HomeNoticeSlot() {
  const t = useTheme();
  const tr = useT();
  const router = useRouter();
  const styles = useMemo(() => makeStyles(t), [t]);
  const {
    logs, profile, exerciseLogs, dailyActivities, settings, updateSettingsValues,
    weeklyBalance, weeklyBalanceActive, weeklyAdjustmentKcal, showWeeklyBalanceBanner, dismissWeeklyBalanceBanner,
  } = useAppState();

  const recap = useMemo(
    () => computeWeeklyRecap(logs, profile, exerciseLogs, dailyActivities, new Date(), settings.uiLanguage),
    [logs, profile, exerciseLogs, dailyActivities, settings.uiLanguage],
  );

  const history = settings.quickLogHistory as Record<string, unknown[]> | undefined;
  const totalEntries = history ? Object.values(history).reduce((sum, arr) => sum + arr.length, 0) : 0;

  let notice: Notice | null = null;
  if (showWeeklyBalanceBanner) {
    const title = weeklyBalanceActive
      ? weeklyAdjustmentKcal === 0
        ? tr('statusCard.weeklyBalanceBanner.activeEven')
        : tr('statusCard.weeklyBalanceBanner.active', { kcal: formatSignedKcal(weeklyAdjustmentKcal) })
      : weeklyBalance.balanceKcal > 0
        ? tr('home.notice.balanceOver')
        : tr('home.notice.balanceUnder');
    notice = {
      key: 'balance',
      title,
      cta: weeklyBalanceActive ? tr('statusCard.weeklyBalance.details') : tr('statusCard.weeklyBalanceBanner.adjust'),
      onPress: () => router.push('/weekly-balance'),
      onDismiss: dismissWeeklyBalanceBanner,
    };
  } else if (recap && settings.weeklyRecapDismissedWeekKey !== recap.weekKey) {
    notice = {
      key: 'recap',
      title: tr('statusCard.weeklyRecap.title'),
      onPress: () => router.push('/weekly-recap'),
      onDismiss: () => updateSettingsValues({ weeklyRecapDismissedWeekKey: recap.weekKey }),
    };
  } else if (
    Platform.OS === 'android' &&
    !settings.widgetNudgeDismissedAtISO &&
    totalEntries >= FREQUENT_TAB_MIN_LOGS
  ) {
    const dismiss = () => updateSettingsValues({ widgetNudgeDismissedAtISO: new Date().toISOString() });
    notice = {
      key: 'widget',
      title: tr('quicklog.widget.title'),
      cta: tr('quicklog.widget.add'),
      onPress: () => { void widgetRequestPin(); dismiss(); },
      onDismiss: dismiss,
    };
  }

  if (!notice) return null;
  return (
    <View style={styles.row} accessibilityRole="alert" testID={`home-notice-${notice.key}`}>
      <Pressable onPress={notice.onPress} style={({ pressed }) => [styles.main, pressed && { opacity: 0.6 }]} accessibilityRole="button">
        <Body size="sm" tone="primary" numberOfLines={1} maxFontSizeMultiplier={fontScale.chrome} style={styles.title}>{notice.title}</Body>
        {/* 右は文字リンクか › のどちらか1つ (両方出すと同じ「押せる」が2回並ぶ) */}
        {notice.cta ? <Label size="sm" tone="link">{notice.cta}</Label> : <Icon name="chevronRight" size={14} color={t.colors.action.text.default} />}
      </Pressable>
      <IconButton icon="close" size="md" hitSlop={4} tone="tertiary" onPress={notice.onDismiss} accessibilityLabel={tr('common.close')} />
    </View>
  );
});

const makeStyles = (t: Theme) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.colors.surface.raised,
    borderRadius: t.radius.md,
    paddingLeft: t.spacing['3'],
    paddingRight: t.spacing['1'],
    minHeight: 44,
  },
  // 本体は行の高さいっぱいを押せるようにし、右の × とは間を空ける (押し間違えないように)
  main: { flex: 1, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: t.spacing['2'], paddingRight: t.spacing['3'], minWidth: 0 },
  title: { flex: 1 },
});
