import React, { memo, useContext, useMemo, useRef } from 'react';
import { Alert, Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { DaySummary } from '@/components/DaySummary';
import { HomeSummaryContext } from '@/components/home-summary-context';
import { ACTIVITY_LEVEL_I18N_KEY } from '@/constants/onboarding';
import { Body, Button, Caption, Label, SheetScreen, useTheme, type Theme } from '@/design-system';
import { useT } from '@/hooks/useT';
import { radius } from '@/design-system/tokens/primitives/radius';
import { fontSize as fs, letterSpacing as ls } from '@/design-system/tokens/primitives/typography';
import { useAppState } from '@/providers/app-state-provider';
import { useRouter } from 'expo-router';
import { HomeNoticeSlot } from '@/components/HomeNoticeSlot';
import { useDayStatus } from '@/hooks/useDayStatus';
import { useProvideSheetProps, useSheetProps } from '@/utils/sheet-props';
import { CARRYOVER_HARD_FLOOR_KCAL, carryoverSoftFloorKcal } from '@/utils/goals';
import { isWeeklyBalanceWorthProposing, type WeeklyBalance } from '@/utils/weekly-balance';

/**
 * リング中央タップで開く「収支」モーダル。
 *
 * 業界標準 (YAZIO / MFP / あすけん) に合わせた計算モデル:
 *   ベース目標 (BMR × 活動係数) + 運動 (gross 全額) − 食事 = 残り
 *
 * 3 階層のテキストヒエラルキー:
 *   Tier 1 (primary):   主役の数字・最終結果      → text 色, bold, large
 *   Tier 2 (secondary): 計算式の値・中間結果      → text 色, medium
 *   Tier 3 (tertiary):  ラベル・補足・設定情報    → muted 色, regular, small
 *
 * 計算式は **常に表示** (前バージョンの "運動がある時のみ表示" を廃止)。
 */
type BalanceSheetProps = {
  baseTargetKcal: number;
  adjustedTargetKcal: number;
  consumedKcal: number;
  exerciseAdded: number;
  addedLabel: string;
  activityLevelLabel: string | null;
  /** 今週の収支を合わせる (PRD §6.4.5) を今週有効にしているか */
  weeklyBalanceActive: boolean;
  /** 今日の目標への加減 (+ = ゆとり, − = 控えめ)。adjustedTargetKcal に含まれている */
  weeklyAdjustmentKcal: number;
  weeklyRemainingDays: number;
  /** 未使用時に提案する向き。null なら提案しない */
  weeklyProposal: 'over' | 'under' | null;
  onStopWeeklyBalance: () => void;
};

/** 週の収支を「やめる」前の確認 (iOS 標準アラート)。旧 Dialog の置き換え */
function confirmStopWeeklyBalance(tr: ReturnType<typeof useT>, onConfirm: () => void) {
  Alert.alert(
    tr('statusCard.weeklyBalance.stopDialogTitle'),
    tr('statusCard.weeklyBalance.stopDialogBody'),
    [
      { text: tr('statusCard.weeklyBalance.continue'), style: 'cancel' },
      { text: tr('statusCard.weeklyBalance.stop'), style: 'destructive', onPress: onConfirm },
    ],
  );
}

/** `/balance` ルートの中身。値は StatusCard が useProvideSheetProps('balance') で渡す */
export function BalanceSheetRoute() {
  const router = useRouter();
  const props = useSheetProps<BalanceSheetProps>('balance');
  if (!props) return null;
  return (
    <BalanceSheet
      {...props}
      onClose={() => router.back()}
      // 収支の説明から「詳しく / 始める」で週の収支シートへ差し替える
      onOpenWeeklyBalance={() => router.replace('/weekly-balance')}
    />
  );
}

const BalanceSheet = memo(function BalanceSheet({
  onClose,
  baseTargetKcal,
  adjustedTargetKcal,
  consumedKcal,
  exerciseAdded,
  addedLabel,
  activityLevelLabel,
  weeklyBalanceActive,
  weeklyAdjustmentKcal,
  weeklyRemainingDays,
  weeklyProposal,
  onOpenWeeklyBalance,
  onStopWeeklyBalance,
}: BalanceSheetProps & {
  onClose: () => void;
  onOpenWeeklyBalance: () => void;
}) {
  const t = useTheme();
  const tr = useT();
  const styles = useMemo(() => makeStyles(t), [t]);
  const remaining = adjustedTargetKcal - consumedKcal;
  const progress = adjustedTargetKcal > 0 ? Math.min(1, Math.max(0, consumedKcal / adjustedTargetKcal)) : 0;
  const overshoot = remaining < 0;
  // リングと同じ tolerance ルール: 15% 超えるまでは danger 色にしない
  const TOLERANCE = 0.15;
  const isPastTolerance = adjustedTargetKcal > 0 && consumedKcal > adjustedTargetKcal * (1 + TOLERANCE);
  const barColor = !overshoot
    ? t.colors.nutrition.calorie.within.graphic
    : isPastTolerance
      ? t.colors.nutrition.calorie.severeExceed.graphic
      : t.colors.nutrition.calorie.within.text;
  const hasExercise = exerciseAdded > 0;
  return (
    // 中身の高さに合わせる小さいシート。右上の × は SheetScreen が出す
    <SheetScreen onCancel={onClose} testID="balance-modal">

      <View style={styles.balanceHero}>
        <Label size="sm" tone="secondary">{overshoot ? tr('statusCard.balance.over') : tr('statusCard.balance.remaining')}</Label>
        <Text style={[styles.balanceHeroValue, isPastTolerance && { color: t.colors.nutrition.calorie.severeExceed.text }]}>
          {Math.abs(remaining).toLocaleString()}
        </Text>
        <Text style={styles.balanceHeroUnit}>kcal</Text>
      </View>

      <View style={[styles.balanceProgressTrack, { backgroundColor: t.colors.surface.sunken }]}>
        <View
          style={[
            styles.balanceProgressFill,
            {
              width: `${Math.min(Math.round(progress * 100), 100)}%`,
              backgroundColor: barColor,
            },
          ]}
        />
      </View>

      <View style={styles.balanceMath}>
        <View>
          <BalanceMathRow label={tr('statusCard.balance.baseGoal')} value={baseTargetKcal} />
          {activityLevelLabel ? (
            <Text style={styles.balanceMathSubtitle}>{tr('statusCard.balance.activityIncluded', { level: activityLevelLabel })}</Text>
          ) : null}
        </View>
        {hasExercise ? (
          <BalanceMathRow label={addedLabel} value={exerciseAdded} sign="+" tone="positive" />
        ) : null}
        {(hasExercise || weeklyBalanceActive) ? (
          <BalanceMathRow label={tr('statusCard.balance.todayGoal')} value={adjustedTargetKcal - weeklyAdjustmentKcal} emphasis="mid" />
        ) : null}
        {weeklyBalanceActive ? (
          <BalanceMathRow
            label={tr('statusCard.balance.weeklyAdjustment', { days: weeklyRemainingDays })}
            value={weeklyAdjustmentKcal}
            sign={weeklyAdjustmentKcal > 0 ? '+' : weeklyAdjustmentKcal < 0 ? '-' : undefined}
            tone={weeklyAdjustmentKcal > 0 ? 'positive' : undefined}
          />
        ) : null}
        <BalanceMathRow label={tr('statusCard.balance.meals')} value={consumedKcal} sign="-" />
        <View style={styles.balanceMathDivider} />
        <BalanceMathRow
          label={tr('statusCard.balance.remaining')}
          value={remaining}
          emphasis="strong"
          tone={isPastTolerance ? 'alert' : undefined}
        />
      </View>

      {weeklyBalanceActive ? (
        <View style={[styles.carryoverToggle, {
          backgroundColor: t.colors.action.primary.container,
          borderColor: t.colors.border.selected,
          flexDirection: 'row',
          alignItems: 'center',
        }]}>
          <View style={styles.carryoverToggleLeft}>
            <Text style={{ fontSize: fs.sm }}>🍽️</Text>
            <Text style={[styles.carryoverToggleLabel, { color: t.colors.action.primary.onContainer }]}>
              {tr('statusCard.weeklyBalance.modalActive')}
            </Text>
          </View>
          <Pressable onPress={onOpenWeeklyBalance} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('statusCard.weeklyBalance.detailsA11y')}>
            <Label size="sm" tone="link">{tr('statusCard.weeklyBalance.details')}</Label>
          </Pressable>
          <Text style={{ color: t.colors.border.default, marginHorizontal: t.spacing['2'] }}>|</Text>
          <Pressable onPress={() => confirmStopWeeklyBalance(tr, () => { onClose(); onStopWeeklyBalance(); })} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('statusCard.weeklyBalance.stopA11y')}>
            <Label size="sm" style={{ color: t.colors.status.danger.default }}>{tr('statusCard.weeklyBalance.stop')}</Label>
          </Pressable>
        </View>
      ) : weeklyProposal ? (
        <Pressable
          onPress={onOpenWeeklyBalance}
          style={[styles.carryoverToggle, {
            backgroundColor: t.colors.surface.sunken,
            borderColor: t.colors.border.interactive,
          }]}
          accessibilityRole="button"
          accessibilityLabel={tr('statusCard.weeklyBalance.startA11y')}
        >
          <View style={styles.carryoverToggleLeft}>
            <Text style={{ fontSize: fs.sm }}>🍽️</Text>
            <Text style={[styles.carryoverToggleLabel, { color: t.colors.content.secondary }]}>
              {weeklyProposal === 'over'
                ? tr('statusCard.weeklyBalance.modalProposeOver')
                : tr('statusCard.weeklyBalance.modalProposeUnder')}
            </Text>
          </View>
        </Pressable>
      ) : null}
    </SheetScreen>
  );
});

/**
 * 計算式の 1 行。
 * - emphasis="strong": 最終結果 (Tier 1 — 大きく太く、text 色)
 * - emphasis="mid":    中間結果 (Tier 2 — やや太く、text 色)
 * - emphasis=undefined: 通常行 (ラベル Tier 3 muted / 値 Tier 2 medium)
 */
function BalanceMathRow({
  label,
  value,
  sign,
  tone,
  emphasis,
}: {
  label: string;
  value: number;
  sign?: '+' | '-';
  tone?: 'positive' | 'alert';
  emphasis?: 'mid' | 'strong';
}) {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);
  const isStrong = emphasis === 'strong';
  const isMid = emphasis === 'mid';
  const valueColor = tone === 'alert' ? t.colors.status.danger.default : t.colors.content.primary;
  return (
    <View style={[styles.balanceMathRow, isStrong && styles.balanceMathRowStrong]}>
      <Text
        style={[
          styles.balanceMathLabel,
          isMid && styles.balanceMathLabelMid,
          isStrong && styles.balanceMathLabelStrong,
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          styles.balanceMathValue,
          { color: valueColor },
          isMid && styles.balanceMathValueMid,
          isStrong && styles.balanceMathValueStrong,
        ]}
      >
        {sign ?? ''}{Math.abs(value).toLocaleString()}
        <Text style={styles.balanceMathUnit}> kcal</Text>
      </Text>
    </View>
  );
}

function formatSignedKcal(kcal: number): string {
  if (kcal > 0) return `+${kcal.toLocaleString()}`;
  if (kcal < 0) return `−${Math.abs(kcal).toLocaleString()}`;
  return '±0';
}

function SheetRow({ label, value, caption }: { label: string; value: string; caption?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: t.spacing['2'] }}>
      <Label size="sm" tone="secondary">{label}</Label>
      <View style={{ alignItems: 'flex-end' }}>
        <Body size="sm" weight="semibold">{value}</Body>
        {caption ? <Caption tone="secondary">{caption}</Caption> : null}
      </View>
    </View>
  );
}

/**
 * 今週の収支を合わせる (PRD §6.4.5) の確認シート。
 * 日数などの選択肢は持たない — 残り日数は日曜までで決まり、毎日計算し直すため。
 */
type WeeklyBalanceSheetProps = {
  onStart: () => void;
  onStop: () => void;
  active: boolean;
  balance: WeeklyBalance;
  /** 調整前の今日の目標 (ベース + 活動加算) */
  todayTargetKcal: number;
};

/** `/weekly-balance` ルートの中身。値は StatusCard が useProvideSheetProps('weeklyBalance') で渡す */
export function WeeklyBalanceSheetRoute() {
  const router = useRouter();
  const props = useSheetProps<WeeklyBalanceSheetProps>('weeklyBalance');
  if (!props) return null;
  return <WeeklyBalanceSheet {...props} onClose={() => router.back()} />;
}

function WeeklyBalanceSheet({
  onClose,
  onStart,
  onStop,
  active,
  balance,
  todayTargetKcal,
}: WeeklyBalanceSheetProps & { onClose: () => void }) {
  const t = useTheme();
  const tr = useT();
  const { profile } = useAppState();

  const adj = balance.todayAdjustmentKcal;
  const soFarValue = balance.balanceKcal > 0
    ? tr('statusCard.weeklyBalanceSheet.over', { kcal: balance.balanceKcal.toLocaleString() })
    : balance.balanceKcal < 0
      ? tr('statusCard.weeklyBalanceSheet.under', { kcal: Math.abs(balance.balanceKcal).toLocaleString() })
      : tr('statusCard.weeklyBalanceSheet.even');

  let note: string | null = null;
  let noteColor = t.colors.content.secondary;
  if (balance.limitedBy === 'floor') {
    note = tr('statusCard.weeklyBalanceSheet.floorNote', { floor: CARRYOVER_HARD_FLOOR_KCAL.toLocaleString(), kcal: Math.abs(adj).toLocaleString() });
    noteColor = t.colors.status.warning.default;
  } else if (balance.verdict === 'soft') {
    note = tr('statusCard.weeklyBalanceSheet.softWarn', {
      kcal: (todayTargetKcal + adj).toLocaleString(),
      floor: carryoverSoftFloorKcal(profile.biologicalBasis).toLocaleString(),
    });
    noteColor = t.colors.status.warning.default;
  } else if (balance.limitedBy === 'creditCap') {
    note = tr('statusCard.weeklyBalanceSheet.capNote', { kcal: adj.toLocaleString() });
  }

  return (
    <SheetScreen
      title={tr('statusCard.weeklyBalanceSheet.title')}
      onCancel={onClose}
      // 未使用時: 左上キャンセル / 右上「始める」。使用中: 右上 × で閉じ、やめるは本文下の破壊的ボタン
      cancelLabel={active ? undefined : tr('common.cancel')}
      confirmAction={active ? undefined : {
        label: tr('statusCard.weeklyBalanceSheet.confirm'),
        onPress: () => { onClose(); onStart(); },
      }}
    >
      <View>
        <SheetRow
          label={tr('statusCard.weeklyBalanceSheet.soFar')}
          value={soFarValue}
          caption={tr('statusCard.weeklyBalanceSheet.countedDays', { days: balance.countedDays })}
        />
        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.colors.border.subtle }} />
        <SheetRow
          label={tr('statusCard.weeklyBalanceSheet.remaining')}
          value={tr('statusCard.weeklyBalanceSheet.remainingValue', { days: balance.remainingDays })}
        />
        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.colors.border.subtle }} />
        <SheetRow
          label={tr('statusCard.weeklyBalanceSheet.today')}
          value={`${formatSignedKcal(adj)} kcal`}
          caption={tr('statusCard.weeklyBalanceSheet.todayGoal', { kcal: (todayTargetKcal + adj).toLocaleString() })}
        />
        {note ? (
          <Body size="sm" style={{ color: noteColor, paddingTop: t.spacing['2'] }}>
            {note}
          </Body>
        ) : null}
        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.colors.border.subtle, marginTop: t.spacing['2'] }} />
        <Body size="sm" tone="secondary" style={{ paddingTop: t.spacing['3'] }}>
          {tr('statusCard.weeklyBalanceSheet.note')}
        </Body>
      </View>
      {active ? (
        <Button
          label={tr('statusCard.weeklyBalance.stop')}
          variant="ghost"
          labelStyle={{ color: t.colors.status.danger.default }}
          onPress={() => confirmStopWeeklyBalance(tr, () => { onClose(); onStop(); })}
          testID="weekly-balance-stop"
        />
      ) : null}
    </SheetScreen>
  );
}

export const StatusCard = memo(function StatusCard({
  viewedDate,
  onFoodPress,
}: {
  viewedDate?: Date;
  /** 「食べた量 / 目標」タップ時のコールバック (ログのページを開く) */
  onFoodPress?: () => void;
}) {
  const {
    profile,
    weeklyBalance, weeklyBalanceActive, weeklyAdjustmentKcal,
    startWeeklyBalance, stopWeeklyBalance,
  } = useAppState();
  const t = useTheme();
  const tr = useT();
  const styles = useMemo(() => makeStyles(t), [t]);

  const { dateKey, isToday, dayMacro, effectiveTarget } = useDayStatus(viewedDate);

  const weeklyProposal: 'over' | 'under' | null =
    !weeklyBalanceActive && isWeeklyBalanceWorthProposing(weeklyBalance.balanceKcal, profile.targetCalories)
      ? (weeklyBalance.balanceKcal > 0 ? 'over' : 'under')
      : null;

  // 収支の説明 / 週の収支シート (ネイティブ formSheet ルート) へ渡す値。開いている間に再計算されても反映される
  const todayTargetKcal = isToday ? effectiveTarget - weeklyAdjustmentKcal : effectiveTarget;
  const weeklyBalanceSheetProps = useMemo<WeeklyBalanceSheetProps>(
    () => ({
      onStart: startWeeklyBalance,
      onStop: stopWeeklyBalance,
      active: weeklyBalanceActive,
      balance: weeklyBalance,
      todayTargetKcal,
    }),
    [startWeeklyBalance, stopWeeklyBalance, weeklyBalanceActive, weeklyBalance, todayTargetKcal],
  );
  useProvideSheetProps('weeklyBalance', weeklyBalanceSheetProps);
  const activityLevelLabel = profile.activityLevel
    ? tr(`onboarding.activity.${ACTIVITY_LEVEL_I18N_KEY[profile.activityLevel]}.label`)
    : null;
  const consumedKcal = Math.round(dayMacro.kcal);
  const balanceSheetProps = useMemo<BalanceSheetProps>(
    () => ({
      baseTargetKcal: profile.targetCalories,
      adjustedTargetKcal: effectiveTarget,
      consumedKcal,
      exerciseAdded: Math.max(0, effectiveTarget - (isToday ? weeklyAdjustmentKcal : 0) - profile.targetCalories),
      addedLabel: tr('statusCard.balance.addedActivity'),
      activityLevelLabel,
      weeklyBalanceActive: isToday && weeklyBalanceActive,
      weeklyAdjustmentKcal: isToday ? weeklyAdjustmentKcal : 0,
      weeklyRemainingDays: weeklyBalance.remainingDays,
      weeklyProposal: isToday ? weeklyProposal : null,
      onStopWeeklyBalance: stopWeeklyBalance,
    }),
    [profile.targetCalories, effectiveTarget, consumedKcal, isToday, weeklyAdjustmentKcal, tr, activityLevelLabel,
      weeklyBalanceActive, weeklyBalance.remainingDays, weeklyProposal, stopWeeklyBalance],
  );
  useProvideSheetProps('balance', balanceSheetProps);

  const summary = useContext(HomeSummaryContext);
  const anchorRef = useRef<React.ComponentRef<typeof View>>(null);

  return (
    <View style={styles.statusCard}>
      {/* お知らせの席 (今日だけ)。1枚だけ出し、閉じると次が出る */}
      {isToday ? <HomeNoticeSlot /> : null}

      <View style={styles.bottomGroup}>
        {/* 数値まわり。ログを開いている間は透明にして、縮みながら上へ移る複製 (HomeScreen) に場所を譲る */}
        <View
          ref={anchorRef}
          // 位置を測るための入れ物なので、レイアウト上も消えないようにする
          collapsable={false}
          onLayout={() => {
            const root = summary.rootRef.current;
            if (root) anchorRef.current?.measureLayout(root, (_x, y, _w, height) => summary.report(dateKey, y, height));
          }}
        >
          <Animated.View style={{ opacity: summary.originalOpacity }}>
            <DaySummary viewedDate={viewedDate} onFoodPress={onFoodPress} />
          </Animated.View>
        </View>
      </View>
    </View>
  );
});

const makeStyles = (t: Theme) => StyleSheet.create({
  // 上にお知らせの席。のこりの数字と PFC は1つのかたまりにして、残りの空きの中央に置く (試作どおり)
  statusCard: { flexGrow: 1, paddingVertical: 4 },
  bottomGroup: { flex: 1, justifyContent: 'center' },
  balanceCloseButton: {
    alignSelf: 'flex-end',
  },
  /** HERO: 残り N kcal (主役、最大の数字) */
  balanceHero: {
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 20,
  },
  // 52px はアプリ最大の文字。display(44px)と同様、既存スケールに収まらない
  // 意図的なヒーロー例外として扱う (収支の残り/オーバー kcal を大きく見せる用途)。
  // letterSpacing も display 級の詰めが必要なため tokens の tighter(-0.8) を
  // さらに超える -1.5 を意図的に採用している。
  balanceHeroValue: {
    fontSize: 52,
    fontWeight: '700',
    color: t.colors.content.primary,
    letterSpacing: -1.5,
    lineHeight: 56,
    marginTop: 4,
  },
  balanceHeroUnit: {
    fontSize: fs.xs,
    fontWeight: '500',
    color: t.colors.content.secondary,
    marginTop: -2,
    letterSpacing: ls.wider,
  },
  balanceProgressTrack: {
    height: 12,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  balanceProgressFill: { height: '100%', borderRadius: radius.full },
  balanceMath: {
    marginTop: 24,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: t.colors.border.default,
    gap: 12,
  },
  balanceMathRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  balanceMathRowStrong: { paddingTop: 2 },
  balanceMathLabel: { fontSize: fs.sm, color: t.colors.content.secondary, fontWeight: '500' },
  balanceMathLabelMid: { color: t.colors.content.primary, fontWeight: '600', fontSize: fs.sm },
  balanceMathLabelStrong: { color: t.colors.content.primary, fontWeight: '700', fontSize: fs.md },
  balanceMathValue: { fontSize: fs.md, fontWeight: '500', letterSpacing: ls.tight },
  balanceMathValueMid: { fontSize: fs.md, fontWeight: '700' },
  balanceMathValueStrong: { fontSize: fs.xl, fontWeight: '700', letterSpacing: ls.tight },
  balanceMathUnit: { fontSize: fs.xs, color: t.colors.content.secondary, fontWeight: '500' },
  balanceMathSubtitle: {
    fontSize: fs.xs,
    color: t.colors.content.secondary,
    marginTop: -4,
    marginBottom: 2,
    opacity: 0.85,
  },
  balanceMathDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: t.colors.border.default,
    marginVertical: 2,
  },
  carryoverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginTop: 12,
  },
  carryoverToggleLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  carryoverToggleLabel: { fontSize: fs.sm, fontWeight: '600', flex: 1 },
});
