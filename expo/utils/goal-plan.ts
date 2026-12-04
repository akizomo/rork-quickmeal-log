/** 目標確定画面 (components/GoalPlan.tsx) の計算。画面から切り離して単体テストする。 */

/** プラン試算 (computePlanOutcome) と同じ見通しの長さ */
export const GOAL_PLAN_MONTHS = 3;

/** これ未満の体重差は「キープ」として見せる (維持・引き締め) */
const KEEP_RANGE_KG = 0.5;

export type GoalTrend = 'down' | 'up' | 'keep';

export function goalTrend(currentKg: number, targetKg: number): GoalTrend {
  const diff = targetKg - currentKg;
  if (Math.abs(diff) < KEEP_RANGE_KG) return 'keep';
  return diff < 0 ? 'down' : 'up';
}

/** 今日から見通しの月数後。末日をまたぐときは、その月の末日にする (11/30 の3か月後は 2/28) */
export function goalDate(today: Date, months: number = GOAL_PLAN_MONTHS): Date {
  const lastDay = new Date(today.getFullYear(), today.getMonth() + months + 1, 0).getDate();
  return new Date(today.getFullYear(), today.getMonth() + months, Math.min(today.getDate(), lastDay));
}
