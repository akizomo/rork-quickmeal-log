/**
 * BalanceFormula — その日の収支の式 (PRD v1.25 §6.10)。ホームの「のこり」を押すと開くページの中身。
 *
 *   ベース目標 (BMR × 活動係数) + 活動・運動 ± 今週の調整 − 食事 = のこり
 *
 * 大きな数字はページ上部に残る数値まわり (DaySummary) が持つので、ここは式だけ。
 * 値は表示中の日ごとにここで計算する (旧 /balance シートは、日送りの全ページが値を上書きし合い、
 * 別の日の値が出ることがあった)。
 */
import { useRouter } from 'expo-router';
import React, { memo, useMemo } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { ACTIVITY_LEVEL_I18N_KEY } from '@/constants/onboarding';
import { Body, Button, Caption, Card, Label, useTheme, type Theme } from '@/design-system';
import { useDayStatus } from '@/hooks/useDayStatus';
import { useT } from '@/hooks/useT';
import { useAppState } from '@/providers/app-state-provider';
import { calorieBudgetLevel } from '@/utils/goals';
import { isWeeklyBalanceWorthProposing } from '@/utils/weekly-balance';

/** 週の収支を「やめる」前の確認 (iOS 標準アラート) */
export function confirmStopWeeklyBalance(tr: ReturnType<typeof useT>, onConfirm: () => void) {
  Alert.alert(
    tr('statusCard.weeklyBalance.stopDialogTitle'),
    tr('statusCard.weeklyBalance.stopDialogBody'),
    [
      { text: tr('statusCard.weeklyBalance.continue'), style: 'cancel' },
      { text: tr('statusCard.weeklyBalance.stop'), style: 'destructive', onPress: onConfirm },
    ],
  );
}

export const BalanceFormula = memo(function BalanceFormula({ viewedDate }: { viewedDate: Date }) {
  const t = useTheme();
  const tr = useT();
  const router = useRouter();
  const styles = useMemo(() => makeStyles(t), [t]);
  const { profile, weeklyBalance, weeklyBalanceActive, weeklyAdjustmentKcal, stopWeeklyBalance } = useAppState();
  const { isToday, dayMacro, effectiveTarget } = useDayStatus(viewedDate);

  const consumed = Math.round(dayMacro.kcal);
  const remaining = effectiveTarget - consumed;
  const adjusting = isToday && weeklyBalanceActive;
  const adjustment = isToday ? weeklyAdjustmentKcal : 0;
  const added = Math.max(0, effectiveTarget - adjustment - profile.targetCalories);
  const severe = calorieBudgetLevel(effectiveTarget > 0 ? consumed / effectiveTarget : 0) === 'severeExceed';
  const proposal: 'over' | 'under' | null =
    isToday && !weeklyBalanceActive && isWeeklyBalanceWorthProposing(weeklyBalance.balanceKcal, profile.targetCalories)
      ? (weeklyBalance.balanceKcal > 0 ? 'over' : 'under')
      : null;
  const activity = profile.activityLevel
    ? tr(`onboarding.activity.${ACTIVITY_LEVEL_I18N_KEY[profile.activityLevel]}.label`)
    : null;

  return (
    <View style={styles.stack} testID="balance-formula">
      <Card variant="raised" style={styles.card}>
        <Row
          label={tr('statusCard.balance.baseGoal')}
          note={activity ? tr('statusCard.balance.activityIncluded', { level: activity }) : undefined}
          value={profile.targetCalories}
        />
        {added > 0 ? <Row label={tr('statusCard.balance.addedActivity')} value={added} sign="+" /> : null}
        {adjusting ? (
          <Row
            label={tr('statusCard.balance.weeklyAdjustment', { days: weeklyBalance.remainingDays })}
            value={adjustment}
            sign={adjustment > 0 ? '+' : adjustment < 0 ? '−' : undefined}
          />
        ) : null}
        <Row label={tr('statusCard.balance.meals')} value={consumed} sign="−" />
        <View style={styles.divider} />
        <Row
          label={remaining < 0 ? tr('home.status.over') : tr('home.status.remaining')}
          value={remaining}
          strong
          color={severe ? t.colors.nutrition.calorie.severeExceed.text : undefined}
        />
      </Card>

      {adjusting ? (
        <Card variant="raised" style={styles.card}>
          <Label size="sm">{tr('statusCard.weeklyBalance.modalActive')}</Label>
          <View style={styles.actions}>
            <Button
              label={tr('statusCard.weeklyBalance.details')}
              accessibilityLabel={tr('statusCard.weeklyBalance.detailsA11y')}
              variant="plain"
              size="sm"
              onPress={() => router.push('/weekly-balance')}
            />
            <Button
              label={tr('statusCard.weeklyBalance.stop')}
              accessibilityLabel={tr('statusCard.weeklyBalance.stopA11y')}
              variant="plain"
              size="sm"
              labelStyle={{ color: t.colors.status.danger.default }}
              onPress={() => confirmStopWeeklyBalance(tr, stopWeeklyBalance)}
            />
          </View>
        </Card>
      ) : proposal ? (
        // 状況の説明 (読むもの) と、押すものを分ける。長い文をボタンにすると、お知らせかボタンか分からない
        <Card variant="raised" style={styles.proposal} testID="balance-proposal">
          <View style={styles.rowName}>
            <Label size="sm">
              {proposal === 'over' ? tr('statusCard.weeklyBalanceBanner.proposeOver') : tr('statusCard.weeklyBalanceBanner.proposeUnder')}
            </Label>
            <Caption tone="secondary">{tr('statusCard.weeklyBalance.proposeHint')}</Caption>
          </View>
          <Button
            label={tr('statusCard.weeklyBalanceBanner.adjust')}
            accessibilityLabel={tr('statusCard.weeklyBalance.startA11y')}
            variant="secondary"
            size="sm"
            onPress={() => router.push('/weekly-balance')}
          />
        </Card>
      ) : null}
    </View>
  );
});

function Row({ label, note, value, sign, strong, color }: {
  label: string;
  note?: string;
  value: number;
  sign?: '+' | '−';
  strong?: boolean;
  color?: string;
}) {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);
  return (
    <View style={styles.row}>
      <View style={styles.rowName}>
        <Label size={strong ? 'md' : 'sm'} tone={strong ? 'primary' : 'secondary'}>{label}</Label>
        {note ? <Caption tone="secondary">{note}</Caption> : null}
      </View>
      <Body size={strong ? 'lg' : 'md'} weight={strong ? 'semibold' : 'regular'} style={color ? { color } : undefined}>
        {sign ?? ''}{Math.abs(value).toLocaleString()}
        <Caption tone="secondary"> kcal</Caption>
      </Body>
    </View>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  stack: { gap: t.spacing['3'] },
  card: { gap: t.spacing['3'] },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.spacing['3'] },
  rowName: { flex: 1, gap: t.spacing['0.5'] },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: t.colors.border.default },
  proposal: { flexDirection: 'row', alignItems: 'center', gap: t.spacing['3'] },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: t.spacing['2'] },
});
