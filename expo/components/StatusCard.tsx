import React, { memo, useContext, useMemo, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { DaySummary } from '@/components/DaySummary';
import { HomeSummaryContext } from '@/components/home-summary-context';
import { confirmStopWeeklyBalance } from '@/components/BalanceFormula';
import { Body, Button, Caption, Label, SheetScreen, useTheme, type Theme } from '@/design-system';
import { useT } from '@/hooks/useT';
import { useAppState } from '@/providers/app-state-provider';
import { useRouter } from 'expo-router';
import { HomeNoticeSlot } from '@/components/HomeNoticeSlot';
import { useDayStatus } from '@/hooks/useDayStatus';
import { CARRYOVER_HARD_FLOOR_KCAL, carryoverSoftFloorKcal } from '@/utils/goals';
import { type WeeklyBalance } from '@/utils/weekly-balance';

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

/** `/weekly-balance` ルートの中身。今日の値をここで計算する */
export function WeeklyBalanceSheetRoute() {
  const router = useRouter();
  const { weeklyBalance, weeklyBalanceActive, weeklyAdjustmentKcal, startWeeklyBalance, stopWeeklyBalance } = useAppState();
  const { effectiveTarget } = useDayStatus();
  return (
    <WeeklyBalanceSheet
      onStart={startWeeklyBalance}
      onStop={stopWeeklyBalance}
      active={weeklyBalanceActive}
      balance={weeklyBalance}
      todayTargetKcal={effectiveTarget - weeklyAdjustmentKcal}
      onClose={() => router.back()}
    />
  );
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
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);
  const { dateKey, isToday } = useDayStatus(viewedDate);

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
            <DaySummary viewedDate={viewedDate} onFoodPress={onFoodPress} onHeroPress={summary.openBalance} />
          </Animated.View>
        </View>
      </View>
    </View>
  );
});

const makeStyles = (t: Theme) => StyleSheet.create({
  statusCard: { flexGrow: 1, paddingVertical: 4 },
  bottomGroup: { flex: 1, justifyContent: 'center' },
});
