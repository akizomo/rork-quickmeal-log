import React, { memo, useCallback, useMemo } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { MiniProgressBar } from '@/components/MiniProgressBar';
import { useCountUp } from '@/components/motion/useCountUp';
import { ACTIVITY_LEVEL_I18N_KEY } from '@/constants/onboarding';
import { Body, Button, Caption, Icon, Label, SheetScreen, useTheme, type Theme } from '@/design-system';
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
  const router = useRouter();

  const { dateKey, isToday, dayMacro, effectiveTarget, effectiveExerciseKcal, effectivePfc } = useDayStatus(viewedDate);

  const openExerciseSheet = useCallback(
    () => router.push({ pathname: '/exercise', params: { dateKey } }),
    [router, dateKey],
  );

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

  const remaining = effectiveTarget - Math.round(dayMacro.kcal);
  const overTarget = remaining < 0;
  // 記録・取り消しのたびに、数字が前の値から数えて移る
  const shownRemaining = useCountUp(remaining);
  const shownEaten = useCountUp(Math.round(dayMacro.kcal));

  return (
    <View style={styles.statusCard}>
      {/* お知らせの席 (今日だけ)。1枚だけ出し、閉じると次が出る */}
      {isToday ? <HomeNoticeSlot /> : null}

      <View style={styles.bottomGroup}>
        {/* 数値まわり: のこり (大) / 「食べた量 / 目標 kcal」 · 「消費 +N ›」 (PRD v1.25 §6.10) */}
        <View style={styles.numberBlock}>
          <Pressable
            onPress={() => router.push('/balance')}
            testID="status-ring-area"
            accessibilityRole="button"
            // ラベルは子の文字の読み上げを置き換えるので、数字も入れる
            accessibilityLabel={`${overTarget ? tr('home.status.over') : tr('home.status.remaining')} ${Math.abs(remaining)} kcal、${tr('statusCard.a11y.showBalance')}`}
            accessibilityHint={tr('statusCard.a11y.showBalanceHint')}
            style={({ pressed }) => [styles.heroPress, pressed && { opacity: 0.6 }]}
          >
            {/* 言葉は数えている途中の値に合わせる (最終値に合わせると、超えた瞬間に「こえた 200」と読める) */}
            <Caption tone="secondary">{shownRemaining < 0 ? tr('home.status.over') : tr('home.status.remaining')}</Caption>
            {/* 画面でいちばん大きい数字。アプリ最大の文字 (display 44px を超える) の意図的なヒーロー例外 (balanceHeroValue と同じ扱い) */}
            {/* 64px はもともと大きいので、文字サイズ設定による拡大は 1.2 倍まで (これ以上は横幅と下の行を壊す) */}
            <Text style={styles.heroValue} maxFontSizeMultiplier={1.2} testID="status-remaining-value">{Math.abs(shownRemaining).toLocaleString()}</Text>
          </Pressable>

          <View style={styles.subRow}>
            <Pressable
              onPress={onFoodPress}
              disabled={!onFoodPress}
              testID="status-food-area"
              accessibilityRole="button"
              accessibilityLabel={`${Math.round(dayMacro.kcal)} ${tr('home.status.ofTarget', { kcal: effectiveTarget })}、${tr('statusCard.a11y.openMealLog')}`}
              hitSlop={{ top: 12, bottom: 12, left: 8, right: 4 }}
              accessibilityHint={tr('statusCard.a11y.openMealLogHint')}
              style={({ pressed }) => [styles.subItem, pressed && { opacity: 0.6 }]}
            >
              <Label size="sm" tone="primary">{shownEaten.toLocaleString()}</Label>
              <Body size="sm" tone="secondary">{' '}{tr('home.status.ofTarget', { kcal: effectiveTarget.toLocaleString() })}</Body>
            </Pressable>
            <Body size="sm" tone="secondary">·</Body>
            <Pressable
              onPress={openExerciseSheet}
              testID="exercise-add-button"
              accessibilityRole="button"
              accessibilityLabel={`${tr('statusCard.burned')} ${effectiveExerciseKcal} kcal、${tr('statusCard.a11y.viewExerciseDetail')}`}
              hitSlop={{ top: 12, bottom: 12, left: 4, right: 12 }}
              accessibilityHint={tr('statusCard.a11y.viewExerciseDetailHint')}
              style={({ pressed }) => [styles.subItem, pressed && { opacity: 0.6 }]}
            >
              <Body size="sm" tone="secondary">{tr('statusCard.burned')}{' '}</Body>
              <Label size="sm" tone="primary">{effectiveExerciseKcal > 0 ? `+${effectiveExerciseKcal.toLocaleString()}` : '—'}</Label>
              <Icon name="chevronRight" size={12} color={t.colors.content.secondary} />
            </Pressable>
          </View>
        </View>

        {/* PFC: 「P 42/100」+ 細いバー。超えたぶんは暖色 */}
        <View style={styles.pfcMiniRow}>
          <MiniProgressBar
            compact
            letter="P"
            label={tr('common.macros.protein')}
            current={dayMacro.protein}
            target={effectivePfc.protein}
            textColor={t.colors.nutrition.protein.text}
            graphicColor={t.colors.nutrition.protein.graphic}
            trackColor={t.colors.nutrition.protein.background}
          />
          <MiniProgressBar
            compact
            letter="F"
            label={tr('common.macros.fat')}
            current={dayMacro.fat}
            target={effectivePfc.fat}
            textColor={t.colors.nutrition.fat.text}
            graphicColor={t.colors.nutrition.fat.graphic}
            trackColor={t.colors.nutrition.fat.background}
          />
          <MiniProgressBar
            compact
            letter="C"
            label={tr('common.macros.carbs')}
            current={dayMacro.carbs}
            target={effectivePfc.carbs}
            textColor={t.colors.nutrition.carbs.text}
            graphicColor={t.colors.nutrition.carbs.graphic}
            trackColor={t.colors.nutrition.carbs.background}
          />
        </View>
      </View>
    </View>
  );
});

const makeStyles = (t: Theme) => StyleSheet.create({
  // 上にお知らせの席。のこりの数字と PFC は1つのかたまりにして、残りの空きの中央に置く (試作どおり)
  statusCard: { flexGrow: 1, paddingVertical: 4 },
  bottomGroup: { flex: 1, justifyContent: 'center', gap: 20 },
  numberBlock: { alignItems: 'center', gap: 6 },
  heroPress: { alignItems: 'center' },
  // 64px (display 44px を超える)。アプリで最大の文字。ホームの主役 (のこり) だけの意図的な例外。weight 300 で軽く見せる
  heroValue: {
    fontSize: 64,
    fontWeight: '300',
    color: t.colors.content.primary,
    letterSpacing: -2,
    lineHeight: 68,
  },
  // 文字を大きくしたときは折り返す (横に溢れて切れないように)
  subRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 8 },
  subItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  pfcMiniRow: { flexDirection: 'row', gap: 12, marginHorizontal: 12 },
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
