/**
 * useDayStatus — ホームが表示中の日の「食べた量 / 目標 / 消費 / PFC目標」をまとめて返す。
 *
 * 数値まわり (StatusCard) と、画面全体の水位 (HomeScreen の HomeWater)、ログのページ (DayLogBottomSheet) が
 * **同じ値**を見るために、StatusCard の中にあった計算をここへ出した (PRD v1.25 §6.10)。
 * 目標 = ベース目標 + 運動・活動 (+ 今日だけ「今週の調整」)。式の中身は utils/goals.ts。
 */
import { useMemo } from 'react';

import { useAppState } from '@/providers/app-state-provider';
import { adjustedTargetKcal, calcBaselineActiveKcal, getTdeeExerciseKcalForDate, stepsToActiveKcal } from '@/utils/goals';
import { isSameDay, sumForDate } from '@/utils/history';
import { formatDateKey } from '@/utils/nutrition';

export function useDayStatus(viewedDate?: Date) {
  const { profile, todayMacro, logs, exerciseLogs, dailyActivities, weeklyAdjustmentKcal } = useAppState();

  const today = useMemo(() => new Date(), []);
  const targetDate = viewedDate ?? today;
  const isToday = isSameDay(targetDate, today);
  const dateKey = formatDateKey(targetDate);

  const dayMacro = useMemo(
    () => (isToday ? todayMacro : sumForDate(logs, dateKey)),
    [isToday, todayMacro, logs, dateKey],
  );

  const activityCtx = useMemo(() => {
    const baseline = calcBaselineActiveKcal(profile);
    const da = (dailyActivities ?? []).find((d) => d.date === dateKey);
    const measured = da
      ? da.activeKcal > 0
        ? da.activeKcal
        : stepsToActiveKcal(da.steps, profile.currentWeightKg)
      : null;
    return {
      measuredActiveKcal: measured,
      baselineActiveKcal: baseline,
      rawActiveKcal: da?.activeKcal ?? 0,
    };
  }, [profile, dailyActivities, dateKey]);

  const effectiveTarget = useMemo(
    () => adjustedTargetKcal(profile.targetCalories, exerciseLogs, dateKey, activityCtx)
      + (isToday ? weeklyAdjustmentKcal : 0),
    [profile.targetCalories, exerciseLogs, dateKey, activityCtx, isToday, weeklyAdjustmentKcal],
  );

  const effectiveExerciseKcal = useMemo(
    () => Math.round(
      getTdeeExerciseKcalForDate(exerciseLogs, dateKey, activityCtx.rawActiveKcal ?? 0) +
      (activityCtx.measuredActiveKcal ?? 0),
    ),
    [exerciseLogs, dateKey, activityCtx],
  );

  const effectivePfc = useMemo(() => {
    const base = profile.targetCalories;
    if (base <= 0) return { protein: profile.targetProtein, fat: profile.targetFat, carbs: profile.targetCarbs };
    const ratio = effectiveTarget / base;
    return {
      protein: Math.round(profile.targetProtein * ratio),
      fat: Math.round(profile.targetFat * ratio),
      carbs: Math.round(profile.targetCarbs * ratio),
    };
  }, [profile, effectiveTarget]);

  /** 食べた量 ÷ 目標。水位とバーの高さの元 (1.0 = ちょうど目標) */
  const ratio = effectiveTarget > 0 ? dayMacro.kcal / effectiveTarget : 0;

  return { dateKey, isToday, dayMacro, effectiveTarget, effectiveExerciseKcal, effectivePfc, ratio };
}
