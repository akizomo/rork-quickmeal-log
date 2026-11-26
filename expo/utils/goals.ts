import { ActivityLevel, AppSettings, BiologicalBasis, BodyStage, BodyType9, GoalDirection, Macro, PaceLevel, SubscriptionStatus } from '@/types/nutrition';
import type { AppLocale } from '@/types/locale';
import ja from '@/locales/ja.json';
import enUS from '@/locales/en-US.json';

const GOAL_NOTES: Record<AppLocale, typeof ja.goalEdit.notes> = {
  ja: ja.goalEdit.notes,
  'en-US': enUS.goalEdit.notes,
};
import {
  getCellBodyFatTypical,
  getCellRef,
} from '@/constants/body-matrix';
import {
  ACTIVITY_LEVEL_OPTIONS,
  BODY_STAGE_INFO,
  PACE_OPTIONS,
} from '@/constants/onboarding';

/**
 * Auto-derive the goal direction from current/target 9-matrix body types.
 * Edge case (fat↑ muscle↓) is flagged as 'warning' by deriveTransitionWarning.
 */
export function deriveDirection(current: BodyType9, target: BodyType9): GoalDirection {
  const fatDelta = target.fat - current.fat;
  const muscleDelta = target.muscle - current.muscle;
  if (fatDelta === 0 && muscleDelta === 0) return 'maintain';
  // fat↓ + muscle↑ = recomp (body recomposition)
  if (fatDelta < 0 && muscleDelta > 0) return 'recomp';
  if (fatDelta < 0) return 'lose';
  if (fatDelta > 0) return 'gain';
  // fatDelta === 0
  if (muscleDelta > 0) return 'gain';
  if (muscleDelta < 0) return 'lose';
  return 'maintain';
}

/** Returns a warning string if the transition is considered non-recommended. */
export function deriveTransitionWarning(
  current: BodyType9,
  target: BodyType9,
  locale: AppLocale = 'ja'
): string | null {
  const fatDelta = target.fat - current.fat;
  const muscleDelta = target.muscle - current.muscle;
  if (fatDelta > 0 && muscleDelta < 0) {
    return GOAL_NOTES[locale].transitionWarning;
  }
  return null;
}

/**
 * Forbes の式で、体重が変わったあとの脂肪量 (kg) を推定する (PRD §6.4.1 v1.20)。
 *
 * 体重の微小な変化のうち除脂肪量の割合は 10.4 / (10.4 + 脂肪量kg) (Forbes 2000 / Hall 2007)。
 * 体重 = 脂肪量 + 除脂肪量 なので d除脂肪量 / d脂肪量 = 10.4 / 脂肪量 となり、積分すると
 *   除脂肪量の変化 = 10.4 × ln(変化後の脂肪量 / 今の脂肪量)
 * これを「変化後の脂肪量 + 変化後の除脂肪量 = 目標体重」について二分法で解く
 * (左辺は脂肪量について単調増加なので解は1つ)。
 * 体脂肪の少ない人ほど、体重の変化のうち脂肪の割合が小さくなる。筋トレの効果は見込まない。
 */
const FORBES_CONSTANT_KG = 10.4;

function projectFatMassAtWeight(fatMassKg: number, weightKg: number, targetWeightKg: number): number {
  if (fatMassKg <= 0 || targetWeightKg === weightKg) return fatMassKg;
  const leanMassKg = weightKg - fatMassKg;
  const weightAt = (fat: number) => fat + leanMassKg + FORBES_CONSTANT_KG * Math.log(fat / fatMassKg);
  let lo = 1e-6;
  let hi = Math.max(fatMassKg, targetWeightKg);
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (weightAt(mid) < targetWeightKg) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export interface PlanOutcome {
  /** negative for lose, positive for gain, 0 for maintain */
  totalKgDelta: number;
  /** per-month delta (averaged) */
  monthlyKgDelta: number;
  finalWeightKg: number;
  /** rough estimated final body fat percentage */
  finalBodyFatPct: number;
  /** true when delta exceeds ~4% of current weight (≒ body type level change) */
  reachesTargetCell: boolean;
}

/**
 * Compute outcome of a given pace + direction over a fixed duration.
 *
 * Rate base (出典は constants/calculation-sources.ts の 'pace'):
 *   - lose standard: 0.5%/week (Helms 2014: 0.5–1%/week)
 *   - gain standard: 0.25%/week (Iraki 2019: 0.25–0.5%/week)
 *   pace multiplier (0.5/1.0/1.5) modulates these base rates.
 */
export function computePlanOutcome(
  currentWeightKg: number,
  currentBodyFatPct: number | null,
  pace: PaceLevel,
  direction: GoalDirection,
  durationMonths = 3
): PlanOutcome {
  const baseWeekly = direction === 'lose' ? 0.005 : direction === 'gain' ? 0.0025 : 0;
  const multi = PACE_OPTIONS.find((p) => p.key === pace)?.multiplier ?? 1;
  const weeklyRate = baseWeekly * multi;
  const weeks = durationMonths * 4.345;
  const totalPct = weeklyRate * weeks * (direction === 'lose' ? -1 : direction === 'gain' ? 1 : 0);
  const totalKgDelta = currentWeightKg * totalPct;
  const finalWeight = currentWeightKg + totalKgDelta;
  const bf0 = currentBodyFatPct ?? 0;

  // BF% projection:
  // lose / gain — Forbes の式 (projectFatMassAtWeight)
  // recomp — weight stays ~same, BF% drops ~0.5%/month (pace-scaled)
  let finalBF = bf0;
  if (direction === 'recomp' && bf0 > 0) {
    const bfDropPerMonth = 0.5 * multi;
    finalBF = Math.max(5, bf0 - bfDropPerMonth * durationMonths);
  } else if ((direction === 'lose' || direction === 'gain') && bf0 > 0 && finalWeight > 0) {
    const fatMassAfter = projectFatMassAtWeight(currentWeightKg * (bf0 / 100), currentWeightKg, finalWeight);
    finalBF = (fatMassAfter / finalWeight) * 100;
  }

  return {
    totalKgDelta: direction === 'recomp' ? 0 : Math.round(totalKgDelta * 10) / 10,
    monthlyKgDelta: direction === 'recomp' ? 0 : Math.round((totalKgDelta / durationMonths) * 10) / 10,
    finalWeightKg: direction === 'recomp' ? Math.round(currentWeightKg * 10) / 10 : Math.round(finalWeight * 10) / 10,
    finalBodyFatPct: Math.round(finalBF),
    reachesTargetCell: direction === 'recomp' ? bf0 - finalBF >= 2 : Math.abs(totalKgDelta) >= currentWeightKg * 0.04,
  };
}

const ACTIVITY_FACTOR: Record<BiologicalBasis, number> = {
  male_basis: 1.11,
  female_basis: 1.12,
};

const KCAL_ADJUST_BY_DIRECTION: Record<GoalDirection, number> = {
  lose: -400,
  maintain: 0,
  gain: 250,
  recomp: 0,
};

export interface GoalInputs {
  heightCm: number | null;
  weightKg: number | null;
  ageYears: number | null;
  basis: BiologicalBasis | null;
  direction: GoalDirection | null;
  activityLevel: ActivityLevel | null;
  paceLevel: PaceLevel | null; // null allowed when direction === 'maintain'
  targetBodyType9: BodyType9 | null;
  currentBodyFatPct?: number | null;
  /** Legacy 5-stage body stages (not used in new logic, kept for back-compat). */
  currentStage?: BodyStage | null;
  targetStage?: BodyStage | null;
  locale?: AppLocale;
}

export interface GoalRecommendation {
  rmr: number;
  tdee: number;
  targetKcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  targetWeightKg: number;
  targetBodyFatPct: number;
  note?: string;
}

export function calcRMR(
  weightKg: number,
  heightCm: number,
  ageYears: number,
  basis: BiologicalBasis
): number {
  const base = 9.99 * weightKg + 6.25 * heightCm - 4.92 * ageYears;
  return Math.max(800, Math.round(basis === 'male_basis' ? base + 5 : base - 161));
}

export function calcTDEE(rmr: number, basis: BiologicalBasis): number {
  return Math.round(rmr * ACTIVITY_FACTOR[basis]);
}

export function estimateTargetWeight(
  currentWeightKg: number,
  heightCm: number,
  currentStage: BodyStage | null | undefined,
  targetStage: BodyStage | null | undefined,
  basis: BiologicalBasis,
  direction: GoalDirection
): { targetWeightKg: number; targetBodyFatPct: number } {
  const cur = currentStage ?? 3;
  const tgt = targetStage ?? (direction === 'lose' ? 2 : direction === 'gain' ? 4 : cur);
  const stageDelta = tgt - cur;
  const perStageKg = Math.max(2.5, currentWeightKg * 0.04);
  const rawTarget = currentWeightKg + stageDelta * perStageKg;
  const minWeight = Math.round((heightCm / 100) ** 2 * 18.5 * 10) / 10;
  const maxWeight = Math.round((heightCm / 100) ** 2 * 27 * 10) / 10;
  const clamped = Math.max(minWeight, Math.min(maxWeight, rawTarget));
  const bfInfo = BODY_STAGE_INFO[tgt];
  const bf = basis === 'male_basis' ? bfInfo.maleBodyFatPct : bfInfo.femaleBodyFatPct;
  return {
    targetWeightKg: Math.round(clamped * 10) / 10,
    targetBodyFatPct: bf,
  };
}

// ---------------------------------------------------------------------------
// Goal anchor & manual target-weight helpers (v1.7, PRD §6.4.4)
// ---------------------------------------------------------------------------

/**
 * BMI thresholds for manual target-weight guardrails (PRD §6.4.4).
 *   普通体重 18.5–25 (日本肥満学会), ハード下限 17.5 (摂食障害 臨床紹介基準 MARSIPAN/RCPsych)。
 *   「現在の状態」ではなく「目指す目標」を弾く設計。
 */
export const BMI_UNDERWEIGHT = 18.5;
export const BMI_OVERWEIGHT = 25;
export const BMI_HARD_FLOOR = 17.5;

export function bmiFromWeight(weightKg: number, heightCm: number): number {
  const h = heightCm / 100;
  return weightKg / (h * h);
}

export function weightForBmi(bmi: number, heightCm: number): number {
  const h = heightCm / 100;
  return Math.round(bmi * h * h * 10) / 10;
}

/** 普通体重レンジ [min,max] kg。heightCm 不正時は null。 */
export function healthyWeightRange(
  heightCm: number | null
): { minKg: number; maxKg: number } | null {
  if (!heightCm || heightCm <= 0) return null;
  return {
    minKg: weightForBmi(BMI_UNDERWEIGHT, heightCm),
    maxKg: weightForBmi(BMI_OVERWEIGHT, heightCm),
  };
}

/**
 * 目標体脂肪率の健康判定しきい値 (basis別)。
 *   hard  = 必須脂肪 (essential fat) を下回る水準。ACE/ACSM の体組成分類で
 *           男性 2–5% / 女性 10–13% が必須脂肪とされ、ここを目標に据えさせない。
 *   soft  = アスリート域より下 / 肥満域より上。いずれも「設定は可能だが事実を伝える」帯。
 *           上限は ACE の obesity 境界 (男性 25% / 女性 32%)。
 */
export const BF_HARD_FLOOR_PCT: Record<BiologicalBasis, number> = {
  male_basis: 5,
  female_basis: 13,
};
export const BF_SOFT_FLOOR_PCT: Record<BiologicalBasis, number> = {
  male_basis: 10,
  female_basis: 18,
};
export const BF_SOFT_CEILING_PCT: Record<BiologicalBasis, number> = {
  male_basis: 25,
  female_basis: 32,
};

export type TargetBodyFatVerdict = 'ok' | 'soft-low' | 'soft-high' | 'hard';

/**
 * 目標体脂肪率の健康判定。basis 不明時は 'ok' (判定スキップ) —
 * `classifyTargetWeight` が heightCm 不明時に判定を飛ばすのと同じ方針。
 *
 * **進行方向でしきい値を非対称にする**: 減量方向 (lose/recomp) では
 * 下限のみ、増量方向 (gain) では上限のみを見る。例えば体脂肪率30%の人が
 * 「25%を目指す」という改善方向の目標に対し、上限(25%)超過を理由に
 * 警告するのは "改善しようとしている人を咎める" ことになり不適切なため。
 * maintain / 方向未確定時は判定しない (現在の体組成そのものへの評価になるため)。
 */
export function classifyTargetBodyFat(
  bodyFatPct: number | null,
  basis: BiologicalBasis | null | undefined,
  direction: GoalDirection | null | undefined
): TargetBodyFatVerdict {
  if (bodyFatPct == null || !Number.isFinite(bodyFatPct) || !basis) return 'ok';
  if (direction === 'lose' || direction === 'recomp') {
    if (bodyFatPct < BF_HARD_FLOOR_PCT[basis]) return 'hard';
    if (bodyFatPct < BF_SOFT_FLOOR_PCT[basis]) return 'soft-low';
    return 'ok';
  }
  if (direction === 'gain') {
    if (bodyFatPct > BF_SOFT_CEILING_PCT[basis]) return 'soft-high';
    return 'ok';
  }
  return 'ok';
}

/**
 * 「その目標体重に到達したとき体脂肪率はどのくらいか」の推定。
 *
 * `computePlanOutcome` と同じ Forbes の式 (`projectFatMassAtWeight`) を、3ヶ月という固定期間ではなく
 * **現在体重→目標体重の実際の差** に適用する。
 *
 * これにより手動指定した目標体重と目標体脂肪率が必ず整合する
 * (従来は体重だけ上書きされ、BF% が別の体重の予測値のまま残っていた)。
 * 現在の体脂肪率が不明な場合は推定できないため null。
 */
export function projectBodyFatAtWeight(
  currentWeightKg: number | null,
  currentBodyFatPct: number | null,
  targetWeightKg: number | null
): number | null {
  if (!currentWeightKg || currentWeightKg <= 0) return null;
  if (!targetWeightKg || targetWeightKg <= 0) return null;
  if (currentBodyFatPct == null || currentBodyFatPct <= 0) return null;

  const fatMassAfter = projectFatMassAtWeight(currentWeightKg * (currentBodyFatPct / 100), currentWeightKg, targetWeightKg);
  const pct = (fatMassAfter / targetWeightKg) * 100;
  if (!Number.isFinite(pct)) return null;
  return Math.round(Math.max(0, pct));
}

export type TargetWeightVerdict = 'ok' | 'soft' | 'hard';

/**
 * 目標体重の健康判定 (PRD §6.4.4)。
 *   <17.5 → 'hard' (保存不可) / <18.5 or >25 → 'soft' (警告・保存可) / それ以外 'ok'。
 *   heightCm 不明時は 'ok' (判定スキップ)。
 *
 * **進行方向でしきい値を非対称にする** (classifyTargetBodyFat と同じ理由)。
 * 減量方向は下限のみ、増量方向は上限のみを見る — BMI30の人が「BMI27を目指す」
 * という改善方向の目標を、上限超過を理由に警告しないため。
 * maintain / 方向未確定時は判定しない。
 */
export function classifyTargetWeight(
  weightKg: number | null,
  heightCm: number | null,
  direction: GoalDirection | null | undefined
): TargetWeightVerdict {
  if (!weightKg || weightKg <= 0 || !heightCm || heightCm <= 0) return 'ok';
  // round to 2 decimals so float noise at exact thresholds (e.g. 72.25kg/170cm = BMI 25) is deterministic
  const bmi = Math.round(bmiFromWeight(weightKg, heightCm) * 100) / 100;
  if (direction === 'lose') {
    if (bmi < BMI_HARD_FLOOR) return 'hard';
    if (bmi < BMI_UNDERWEIGHT) return 'soft';
    return 'ok';
  }
  if (direction === 'gain') {
    if (bmi > BMI_OVERWEIGHT) return 'soft';
    return 'ok';
  }
  return 'ok';
}

// ---------------------------------------------------------------------------
// 今週の収支を合わせる (PRD §6.4.5, 旧「帳尻調整」) の安全ガード
// ---------------------------------------------------------------------------

/**
 * 今週の調整で「その日の実効目標」が下回ってはいけない絶対床。
 * 臨床的な VLCD (very low calorie diet) の定義が 800kcal/日未満・医学管理下前提のため、
 * その手前に保守的に置いた値。調整額はここで止める。
 */
export const CARRYOVER_HARD_FLOOR_KCAL = 1000;

/**
 * 注意文を出す閾値 = アプリが「目標」として許容するカロリー下限 (PRD §6.4.1)。
 * `computeGoalPlan` の minKcal と同じ数値を意図的に流用している:
 * 恒久的な目標として設定を拒む水準を、数日の一時的な調整で割る場合は
 * ブロックまではしないが事実として知らせる、という段階付け。
 * hard 側と逆転しないよう必ず hard + 1 以上にクランプする。
 */
export function carryoverSoftFloorKcal(basis: BiologicalBasis | null | undefined): number {
  // basis 不明時は低い方 (1200) を採用し、情報不足で過剰に警告しない
  // (classifyTargetWeight が heightCm 不明時に判定をスキップするのと同じ方針)。
  const floor = basis === 'male_basis' ? 1500 : 1200;
  return Math.max(CARRYOVER_HARD_FLOOR_KCAL + 1, floor);
}

export type CarryoverVerdict = 'ok' | 'soft' | 'hard';

/**
 * 1日あたりの差し引き額が安全かを、控除額そのものではなく
 * **その日の実効目標 (targetKcal - perDayKcal)** で判定する。
 * 同じ 300kcal 控除でも目標 2400 の人と 1300 の人では意味が違うため。
 */
export function classifyCarryoverDeduction(
  targetKcal: number,
  perDayKcal: number,
  basis: BiologicalBasis | null | undefined
): CarryoverVerdict {
  if (!targetKcal || targetKcal <= 0) return 'ok'; // 目標未設定時は判定スキップ
  const effective = targetKcal - perDayKcal;
  if (effective < CARRYOVER_HARD_FLOOR_KCAL) return 'hard';
  if (effective < carryoverSoftFloorKcal(basis)) return 'soft';
  return 'ok';
}

/**
 * 現在体重と目標体重から方向を導出 (手動指定時, PRD §6.4.4)。
 * 差が thresholdKg 以内なら maintain。
 */
export function deriveDirectionFromWeights(
  currentWeightKg: number,
  targetWeightKg: number,
  thresholdKg = 0.5
): GoalDirection {
  const diff = targetWeightKg - currentWeightKg;
  if (Math.abs(diff) <= thresholdKg) return 'maintain';
  return diff < 0 ? 'lose' : 'gain';
}

/**
 * 目標到達までの推定月数 (`computePlanOutcome` の逆算)。
 * maintain/recomp・差0・算出不能時は null。ETA 表示用 (期限主導モードではない)。
 */
export function estimateMonthsToTarget(
  currentWeightKg: number,
  targetWeightKg: number,
  pace: PaceLevel,
  direction: GoalDirection
): number | null {
  if (direction === 'maintain' || direction === 'recomp') return null;
  const baseWeekly = direction === 'lose' ? 0.005 : direction === 'gain' ? 0.0025 : 0;
  if (baseWeekly === 0) return null;
  const multi = PACE_OPTIONS.find((p) => p.key === pace)?.multiplier ?? 1;
  const weeklyKg = currentWeightKg * baseWeekly * multi;
  if (weeklyKg <= 0) return null;
  const deltaKg = Math.abs(targetWeightKg - currentWeightKg);
  if (deltaKg <= 0) return null;
  const months = deltaKg / weeklyKg / 4.345;
  if (!Number.isFinite(months) || months <= 0) return null;
  return months;
}

/**
 * ETA の表記コア (ペース名・「の見込み」は UI 側で付与, PRD §6.4.4 文言表)。
 *   1ヶ月未満 → 「約 N 週間」 / 12ヶ月超 → 「1 年以上」 / それ以外 → 「約 X ヶ月」(0.5刻み)。
 */
// i18n-ignore-start: JA-only helper used only in tests. goal-edit.tsx uses t('goalEdit.duration.*') instead.
export function formatGoalDuration(months: number): string {
  if (months >= 12) return '1 年以上';
  if (months < 1) {
    const weeks = Math.max(1, Math.round(months * 4.345));
    return `約 ${weeks} 週間`;
  }
  const rounded = Math.round(months * 2) / 2;
  return `約 ${rounded} ヶ月`;
}
// i18n-ignore-end

/**
 * Calculates the daily kcal adjustment based on direction + pace.
 * Uses the 7700 kcal/kg body-weight thermodynamic conversion.
 *   - 1% body weight/week ≒ 1100 kcal/day (in grams) ≒ 1 kg/week
 *   - standard lose  = 0.5%/week, standard gain = 0.25%/week
 *   - pace multiplier (0.5/1.0/1.5) scales the base rate
 */
function computeKcalDelta(
  weightKg: number,
  direction: GoalDirection,
  paceLevel: PaceLevel | null
): number {
  if (direction === 'maintain' || direction === 'recomp') return 0;
  if (!paceLevel) return 0;
  const multi = PACE_OPTIONS.find((p) => p.key === paceLevel)?.multiplier ?? 1;
  const baseWeekly = direction === 'lose' ? 0.005 : 0.0025;
  const sign = direction === 'lose' ? -1 : 1;
  const weeklyPct = baseWeekly * multi;
  const weeklyKcal = weightKg * weeklyPct * 7700;
  return Math.round((sign * weeklyKcal) / 7);
}

/**
 * PFC macro calculator: weight-based protein, fat-floor enforcement,
 * remainder to carbs. Used by both `recommendGoal` and on-the-fly
 * kcal adjustments in the preview.
 *
 * Protein: activityLevel.proteinPerKg + direction bonus (+0.3 lose, +0.2 gain)
 * Fat:     max(0.6 g/kg, 20% of kcal / 9) — ISSN / ACSM
 * Carbs:   remaining kcal
 */
export function computePfc(
  kcal: number,
  weightKg: number,
  activityLevel: ActivityLevel,
  direction: GoalDirection
): { proteinG: number; fatG: number; carbsG: number } {
  const activityInfo = ACTIVITY_LEVEL_OPTIONS.find((a) => a.level === activityLevel);
  const proteinBase = activityInfo?.proteinPerKg ?? 1.4;
  // recomp requires highest protein to support simultaneous fat loss + muscle synthesis
  const proteinBonus = direction === 'recomp' ? 0.5 : direction === 'lose' ? 0.3 : direction === 'gain' ? 0.2 : 0;
  const proteinG = Math.round((proteinBase + proteinBonus) * weightKg);

  const fatMinByWeight = 0.6 * weightKg;
  const fatMinByKcal = (kcal * 0.2) / 9;
  const fatG = Math.round(Math.max(fatMinByWeight, fatMinByKcal));

  const proteinKcal = proteinG * 4;
  const fatKcal = fatG * 9;
  const carbKcal = Math.max(0, kcal - proteinKcal - fatKcal);
  const carbsG = Math.round(carbKcal / 4);

  return { proteinG, fatG, carbsG };
}

export function recommendGoal(input: GoalInputs): GoalRecommendation | null {
  const {
    heightCm,
    weightKg,
    ageYears,
    basis,
    direction,
    activityLevel,
    paceLevel,
    targetBodyType9,
    currentBodyFatPct,
    locale = 'ja',
  } = input;
  if (!heightCm || !weightKg || !ageYears || !basis || !direction || !activityLevel || !targetBodyType9) {
    return null;
  }
  if (direction !== 'maintain' && direction !== 'recomp' && !paceLevel) return null;

  // 1. RMR: Katch-McArdle when BF% known, Mifflin-St Jeor otherwise
  let rmr: number;
  if (currentBodyFatPct != null && currentBodyFatPct > 0) {
    const lbm = weightKg * (1 - currentBodyFatPct / 100);
    rmr = Math.max(800, Math.round(370 + 21.6 * lbm));
  } else {
    rmr = calcRMR(weightKg, heightCm, ageYears, basis);
  }

  // 2. TDEE with activity factor
  const activityInfo = ACTIVITY_LEVEL_OPTIONS.find((a) => a.level === activityLevel);
  const factor = activityInfo?.factor ?? 1.375;
  const tdee = Math.round(rmr * factor);

  // 3. kcal with pace adjustment, floor
  const kcalDelta = computeKcalDelta(weightKg, direction, paceLevel);
  const minKcal = basis === 'male_basis' ? 1500 : 1200;
  const rawKcal = tdee + kcalDelta;
  const targetKcal = Math.max(minKcal, Math.round(rawKcal / 10) * 10);

  // 4. PFC
  const { proteinG, fatG, carbsG } = computePfc(targetKcal, weightKg, activityLevel, direction);

  // 5. Target weight / BF%:
  //    Priority 1 — plan outcome: derived from *current* weight/BF% via pace-driven
  //    3-month projection. This is what actually matches the user's real state.
  //    Priority 2 — 9-matrix cell (fallback when pace is not selected yet).
  //    For maintain: target = current (no change over the window).
  let targetWeightKg: number;
  let targetBodyFatPct: number;
  if (direction === 'maintain') {
    targetWeightKg = Math.round(weightKg * 10) / 10;
    targetBodyFatPct =
      currentBodyFatPct != null
        ? Math.round(currentBodyFatPct)
        : getCellBodyFatTypical(getCellRef(basis, targetBodyType9));
  } else if (direction === 'recomp') {
    targetWeightKg = Math.round(weightKg * 10) / 10;
    const outcome = computePlanOutcome(weightKg, currentBodyFatPct ?? null, paceLevel ?? 'standard', 'recomp');
    targetBodyFatPct =
      currentBodyFatPct != null
        ? outcome.finalBodyFatPct
        : getCellBodyFatTypical(getCellRef(basis, targetBodyType9));
  } else if (paceLevel) {
    const outcome = computePlanOutcome(weightKg, currentBodyFatPct ?? null, paceLevel, direction);
    targetWeightKg = outcome.finalWeightKg;
    targetBodyFatPct =
      currentBodyFatPct != null
        ? outcome.finalBodyFatPct
        : getCellBodyFatTypical(getCellRef(basis, targetBodyType9));
  } else {
    const ref = getCellRef(basis, targetBodyType9);
    const h = heightCm / 100;
    const targetBmi = (ref.bmiMin + ref.bmiMax) / 2;
    targetWeightKg = Math.round(targetBmi * h * h * 10) / 10;
    targetBodyFatPct = getCellBodyFatTypical(ref);
  }

  // 6. Note
  let note: string | undefined;
  if (rawKcal < minKcal) {
    note = GOAL_NOTES[locale].floorApplied.replace('{{kcal}}', String(minKcal));
  }

  return {
    rmr,
    tdee,
    targetKcal,
    proteinG,
    fatG,
    carbsG,
    targetWeightKg,
    targetBodyFatPct,
    note,
  };
}

/**
 * Legacy helper kept for back-compat. Prefer `computePfc` which uses
 * weight + activity level for evidence-based macro calculation.
 */
export function recomputePfcFromKcal(
  kcal: number,
  direction: GoalDirection | null | undefined,
  weightKg?: number | null,
  activityLevel?: ActivityLevel | null
): { proteinG: number; fatG: number; carbsG: number } {
  if (weightKg && activityLevel) {
    return computePfc(kcal, weightKg, activityLevel, direction ?? 'maintain');
  }
  // Fallback: old ratio-based calc (for when weight/activity are not available)
  const d = direction ?? 'maintain';
  const proteinKcalRatio = d === 'recomp' ? 0.30 : d === 'lose' ? 0.22 : d === 'gain' ? 0.2 : 0.18;
  const fatKcalRatio = d === 'lose' ? 0.25 : 0.28;
  const carbKcalRatio = 1 - proteinKcalRatio - fatKcalRatio;
  return {
    proteinG: Math.round((kcal * proteinKcalRatio) / 4),
    fatG: Math.round((kcal * fatKcalRatio) / 9),
    carbsG: Math.round((kcal * carbKcalRatio) / 4),
  };
}

export function macroFromGrams(kcal: number, proteinG: number, fatG: number, carbsG: number): Macro {
  return { kcal, protein: proteinG, fat: fatG, carbs: carbsG };
}

// ---------------------------------------------------------------------------
// Exercise calorie calculation (Issue #3 — リアルタイム目標連動)
// ---------------------------------------------------------------------------

/**
 * Baseline calories per exercise session that are already accounted for
 * in the user's TDEE via their activity level factor. We subtract this
 * before adding exercise calories to the daily target to avoid double-counting.
 *
 * Values are rough per-session estimates (not per-day):
 *   Lv1 sedentary  → no exercise built in → 0 kcal baseline
 *   Lv2 light      → light strolls already in TDEE → ~50 kcal baseline
 *   Lv3 moderate   → regular workouts already in TDEE → ~150 kcal baseline
 *   Lv4 active     → heavy training already in TDEE → ~300 kcal baseline
 */
/**
 * @deprecated v1.7+ で使用停止。業界標準 (YAZIO/MFP/あすけん) に合わせて
 * 運動 gross を全額加算する方式に変更したため、per-session baseline は不要。
 * 後方互換のため定数定義は残すが、`calcExerciseNetKcal` 内では参照しない。
 */
export const EXERCISE_BASELINE_KCAL: Record<ActivityLevel, number> = {
  1: 0,
  2: 0,
  3: 0,
  4: 0,
};

// MET は 2024 Adult Compendium (Herrmann 2024, pacompendium.com) の値: walking for pleasure 17160 /
// jogging general 12020 / bicycling leisure 01010 / resistance multiple exercises 02054 / yoga Hatha 02150 /
// swimming leisurely 18310 / HIIT moderate 02210。'other' (スポーツ) は単一の項目が無いため代表値。
// 2026-10-31 に 2011 版の値 (running 7.0 / yoga 2.5 / hiit 8.0) から更新。記録済みログの kcal は保存時の値のまま。
// i18n-ignore-start: EXERCISE_TYPES.label is JA locale data. EN UI uses tr('exercise.typeLabels.*') in ExerciseSheet.
export const EXERCISE_TYPES = [
  { key: 'walking', label: 'ウォーキング', emoji: '🚶', met: 3.5 },
  { key: 'running', label: 'ランニング', emoji: '🏃', met: 7.5 },
  { key: 'cycling', label: 'サイクリング', emoji: '🚴', met: 4.0 },
  { key: 'strength', label: '筋トレ', emoji: '🏋', met: 3.5 },
  { key: 'yoga', label: 'ヨガ', emoji: '🧘', met: 2.3 },
  { key: 'swimming', label: '水泳', emoji: '🏊', met: 6.0 },
  { key: 'hiit', label: 'HIIT', emoji: '💪', met: 7.0 },
  { key: 'other', label: 'スポーツ', emoji: '🏅', met: 5.0 },
] as const;
// i18n-ignore-end

export type ExerciseTypeKey = (typeof EXERCISE_TYPES)[number]['key'];

/** MET-based gross calorie burn: kcal = MET × weight(kg) × (minutes / 60) */
export function calcExerciseGrossKcal(met: number, weightKg: number, minutes: number): number {
  return Math.max(0, Math.round(met * weightKg * (minutes / 60)));
}

/**
 * 運動が今日の目標に加算される kcal。
 *
 * v1.7+ で **per-session baseline 差引を廃止** し、業界標準 (YAZIO / MyFitnessPal /
 * あすけん) に合わせて gross 全額加算とする:
 *   - 活動係数 (RMR×factor) はあくまで "日常生活" の代謝想定
 *   - 意図的に記録された運動はそのまま目標に加算
 *   - 二重計上の責任は活動係数の選択に委ねる (オンボでヒント表示)
 *
 * 第2引数 `activityLevel` は後方互換のため残してあるが、使用していない。
 */
export function calcExerciseNetKcal(grossKcal: number, _activityLevel?: ActivityLevel): number {
  return Math.max(0, Math.round(grossKcal));
}

// ---------------------------------------------------------------------------
// Dynamic TDEE — activity-based daily target adjustment (差分方式, PRD §6.4.3)
// ---------------------------------------------------------------------------

/** 動的TDEE: 1日のアクティブエネルギー加算の上限 (異常値/GPSノイズ吸収)。PRD §6.4.3 */
export const ACTIVITY_BONUS_DAILY_CAP_KCAL = 800;

/** 歩数しか取れない場合の近似係数: kcal ≈ 歩数 × 体重kg × この値。PRD §6.4.3 */
export const KCAL_PER_STEP_PER_KG = 0.0005;

/**
 * 食事誘発性体熱産生 (TEF) の推定割合。
 * TDEE の活動係数には TEF (~RMR の 10%) が含まれるが、
 * Health の Active Energy は TEF を計測しないため差し引く。PRD §6.4.3。
 */
export const TEF_FRACTION = 0.10;

/**
 * 活動係数が既に織り込んでいる「1日の基準アクティブエネルギー」。
 * baselineActiveKcal = RMR × (活動係数 − 1 − TEF_FRACTION)。PRD §6.4.3。
 * TEF を除外することで Health の Active Energy と比較可能な値にする。
 * 必要なプロフィール値が欠ける場合は null。
 */
export function calcBaselineActiveKcal(profile: {
  currentWeightKg: number | null;
  heightCm: number | null;
  ageYears?: number | null;
  biologicalBasis?: BiologicalBasis | null;
  currentBodyFatPct?: number | null;
  activityLevel?: ActivityLevel | null;
}): number | null {
  const { currentWeightKg, heightCm, ageYears, biologicalBasis, currentBodyFatPct, activityLevel } =
    profile;
  if (!currentWeightKg || !heightCm || !ageYears || !biologicalBasis || !activityLevel) {
    return null;
  }
  let rmr: number;
  if (currentBodyFatPct != null && currentBodyFatPct > 0) {
    const lbm = currentWeightKg * (1 - currentBodyFatPct / 100);
    rmr = Math.max(800, Math.round(370 + 21.6 * lbm));
  } else {
    rmr = calcRMR(currentWeightKg, heightCm, ageYears, biologicalBasis);
  }
  const factor = ACTIVITY_LEVEL_OPTIONS.find((a) => a.level === activityLevel)?.factor ?? 1.375;
  return Math.max(0, Math.round(rmr * Math.max(0, factor - 1 - TEF_FRACTION)));
}

/**
 * 当日の活動由来の目標加算 (基準超過分のみ・キャップ付き)。PRD §6.4.3。
 * @param measuredActiveKcal Health の Active Energy。歩数しか取れない場合は
 *   `stepsToActiveKcal` で近似した値を渡す。
 * @returns min(max(0, measured − baseline), CAP)。算出不能時は 0。
 */
export function calcActivityBonusKcal(
  baselineActiveKcal: number | null,
  measuredActiveKcal: number | null | undefined
): number {
  if (baselineActiveKcal == null || measuredActiveKcal == null || measuredActiveKcal <= 0) {
    return 0;
  }
  const excess = Math.max(0, measuredActiveKcal - baselineActiveKcal);
  return Math.min(excess, ACTIVITY_BONUS_DAILY_CAP_KCAL);
}

/** 歩数 → アクティブエネルギー近似 (Health が activeKcal を返さない場合のフォールバック)。 */
export function stepsToActiveKcal(steps: number, weightKg: number | null): number {
  if (!weightKg || steps <= 0) return 0;
  return Math.round(steps * weightKg * KCAL_PER_STEP_PER_KG);
}

/**
 * 当日の活動コンテキスト (ヘルス由来)。両方揃わない場合は「ヘルス未連携」扱い。
 */
export interface ActivityContext {
  /** Health の Active Energy (歩数しか無い場合は stepsToActiveKcal 近似)。 */
  measuredActiveKcal?: number | null;
  /** 活動係数が織り込む基準アクティブエネルギー = calcBaselineActiveKcal(profile)。 */
  baselineActiveKcal?: number | null;
  /**
   * Health が返す生の activeKcal (集計値)。> 0 のとき健康アプリが消費カロリーを包含しているため
   * source='health' の運動ログを TDEE 計算から除外するフラグとして使う。
   * measuredActiveKcal がステップ推定値の場合でも rawActiveKcal = 0 なので除外しない。
   */
  rawActiveKcal?: number;
}

/**
 * 当日の「目標に上乗せできる分」を **単一式** で算出する (PRD §6.4.3, v1.9)。
 *
 *   目標加算 = max(0, 活動係数想定を超えた消費)
 *           = max(0, (歩数activeKcal − 基準) + 運動gross)
 *
 * - 「今日の消費 − 活動係数が想定する分」をそのまま加算する直感的モデル。
 *   画面の数字 (消費・基準・加算) が引き算で一致する。
 * - 歩数が基準を下回った日は不足分が運動クレジットから差し引かれる (会計的に正確)。
 * - ノイズ/GPS 異常吸収の上限 (CAP) は **活動由来の超過分のみ** に適用し、
 *   ユーザーが明示記録した運動はそのまま通す。
 * - baseline はプロフィールの活動レベルから算出するため、ヘルスデータの有無に関わらず常に控除する。
 *   measured = null (ヘルス未同期) は 0 として扱い、今日/過去日で同一ロジックを保証する。
 * - baseline = null (プロフィール未設定) のみ運動ログを全額加算する従来挙動。
 */
export function calcGoalAdditionKcal(exerciseGrossKcal: number, ctx?: ActivityContext): number {
  const baseline = ctx?.baselineActiveKcal ?? null;
  if (baseline == null) {
    // プロフィール未設定: 活動係数が不明なため全額加算
    return Math.max(0, Math.round(exerciseGrossKcal));
  }
  // measured = null (未同期) は 0 として扱う。today/昨日で計算式を統一する。
  const measured = ctx?.measuredActiveKcal ?? 0;
  const activityDelta = Math.min(measured - baseline, ACTIVITY_BONUS_DAILY_CAP_KCAL);
  return Math.max(0, Math.round(activityDelta + exerciseGrossKcal));
}

/** カロリー超過の境目。ここまでは目標どおり / ここまでは軽い超過 / それより上は大きい超過 */
export const CALORIE_WITHIN_RATIO = 1.1;
export const CALORIE_MILD_RATIO = 1.3;

/**
 * 食べた量 ÷ 目標 を3段階に分類する (色トークン `nutrition.calorie.*` のキー)。
 * ホーム (水位・週のバー・ログの地・収支) と実績 (棒・ドット・リング・週次リキャップ) で共有する。
 */
export function calorieBudgetLevel(ratio: number): 'within' | 'mildExceed' | 'severeExceed' {
  if (ratio <= CALORIE_WITHIN_RATIO) return 'within';
  if (ratio <= CALORIE_MILD_RATIO) return 'mildExceed';
  return 'severeExceed';
}

/** 期間集計のカロリー目標比 (実績合計 ÷ 調整後目標合計) を status の3段階で返す。 */
export function calorieRatioTone(ratio: number): 'success' | 'warning' | 'danger' {
  const level = calorieBudgetLevel(ratio);
  return level === 'within' ? 'success' : level === 'mildExceed' ? 'warning' : 'danger';
}

// i18n-ignore-start: not called from UI (dead code candidate). Future: remove or add locale param.
export function calorieRatioLabel(ratio: number): string {
  if (ratio <= 1.1) return '目標どおり';
  if (ratio <= 1.3) return 'やや多め';
  return 'かなり多め';
}
// i18n-ignore-end

/**
 * TDEE に加算すべき運動 kcal を返す。
 * ctx.rawActiveKcal > 0 の日は health 由来ログが measuredActiveKcal に包含されているため除外する。
 * rawActiveKcal = 0 (ステップ推定 or ヘルス未連携) の日は全ログを対象とする。
 */
export function getTdeeExerciseKcalForDate(
  exerciseLogs: { date: string; grossKcal: number; source?: string }[],
  dateKey: string,
  rawActiveKcal: number
): number {
  const healthCovered = rawActiveKcal > 0;
  return exerciseLogs
    .filter((e) => e.date === dateKey)
    .filter((e) => !healthCovered || e.source !== 'health')
    .reduce((sum, e) => sum + e.grossKcal, 0);
}

/**
 * Adjusted daily kcal target = base target + 目標加算 (calcGoalAdditionKcal)。
 * `ctx` 省略時はヘルス未連携扱い = 運動ログ (gross) を全額加算。
 * ctx.rawActiveKcal > 0 のとき health 由来ログを TDEE 計算から除外する。
 */
export function adjustedTargetKcal(
  baseTargetKcal: number,
  exerciseLogs: { date: string; grossKcal: number; source?: string }[],
  dateKey: string,
  ctx?: ActivityContext
): number {
  const exerciseGross = getTdeeExerciseKcalForDate(exerciseLogs, dateKey, ctx?.rawActiveKcal ?? 0);
  return baseTargetKcal + calcGoalAdditionKcal(exerciseGross, ctx);
}

/**
 * Total gross exercise kcal recorded for the given date.
 * StatusCard 右側の「消費」表示など、UI 上の "今日 (またはその日) の消費" として使う値。
 */
export function getGrossExerciseKcalForDate(
  exerciseLogs: { date: string; grossKcal: number }[],
  dateKey: string
): number {
  return exerciseLogs
    .filter((e) => e.date === dateKey)
    .reduce((sum, e) => sum + e.grossKcal, 0);
}

/**
 * その日の運動 kcal を考慮した PFC ターゲットを返す。
 *
 * 運動による追加 kcal はグリコーゲン補充として**炭水化物のみ**に加算する。
 * たんぱく質・脂質の目標値は運動量に関わらず変わらない。
 *
 * 計算: extraKcal = adjustedTargetKcal(date) − base
 *       carbs += extraKcal / 4
 *
 * baseTargetKcal が 0 のときは base PFC をそのまま返す (ゼロ除算回避)。
 */
export function getAdjustedPfcForDate(
  profile: {
    targetCalories: number;
    targetProtein: number;
    targetFat: number;
    targetCarbs: number;
  },
  exerciseLogs: { date: string; grossKcal: number }[],
  dateKey: string,
  ctx?: ActivityContext
): { protein: number; fat: number; carbs: number } {
  const base = profile.targetCalories;
  if (base <= 0) {
    return {
      protein: profile.targetProtein,
      fat: profile.targetFat,
      carbs: profile.targetCarbs,
    };
  }
  const extraKcal = adjustedTargetKcal(base, exerciseLogs, dateKey, ctx) - base;
  return {
    protein: profile.targetProtein,
    fat: profile.targetFat,
    carbs: Math.round(profile.targetCarbs + extraKcal / 4),
  };
}

type TrialSettings = Pick<AppSettings, 'trialStartedAtISO' | 'trialEndsAtISO'>;

/**
 * 無料期間の終わり (epoch ms)。分からなければ null。
 *
 * ストア (RevenueCat) が返した期限 `trialEndsAtISO` を優先する。オファーコードで
 * 1か月・3か月の無料になった人もいるため、無料期間の長さはアプリが決め打ちできない。
 * 期限がまだ届いていないとき (購入直後・旧バージョンで始めた人) だけ、
 * 開始時刻 + `fallbackTrialDays` で見積もる。
 */
export function trialEndMs(settings: TrialSettings, fallbackTrialDays: number): number | null {
  if (settings.trialEndsAtISO) {
    const end = new Date(settings.trialEndsAtISO).getTime();
    if (Number.isFinite(end)) return end;
  }
  if (!settings.trialStartedAtISO) return null;
  const started = new Date(settings.trialStartedAtISO).getTime();
  if (!Number.isFinite(started)) return null;
  return started + fallbackTrialDays * 24 * 60 * 60 * 1000;
}

export function trialDaysRemaining(settings: TrialSettings, fallbackTrialDays: number): number {
  const endMs = trialEndMs(settings, fallbackTrialDays);
  if (endMs === null) return 0;
  const remainingMs = endMs - Date.now();
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
}

/**
 * トライアル表記をローカル時刻でオーバーライドする派生値。
 * 「無料トライアル中」表示の見た目バグを直すための UI 専用ヘルパー。
 *
 * 重要: RC が 'trialing'/'active' を返す = サブスク登録が存在する限り、
 * 'expired'/'none' に降格しない (ペイウォールへ蹴り出さない)。
 * トライアルが経過済みなら 'active' (本登録扱い) として返す。
 * RC が明示的に 'expired' を返すまではアクセスを維持する。
 *
 * - `subscriptionStatus !== 'trialing'` → そのまま返す
 * - `trialing` & 残日数 > 0 → `trialing`
 * - `trialing` & 残日数 <= 0 (trialStartedAtISO 未記録を含む) → `active`
 */
export function getEffectiveSubscriptionStatus(
  settings: Pick<AppSettings, 'subscriptionStatus' | 'trialStartedAtISO' | 'trialEndsAtISO'>,
  trialDays: number
): SubscriptionStatus {
  const current = settings.subscriptionStatus ?? 'none';
  if (current !== 'trialing') return current;
  const remaining = trialDaysRemaining(settings, trialDays);
  return remaining <= 0 ? 'active' : 'trialing';
}
