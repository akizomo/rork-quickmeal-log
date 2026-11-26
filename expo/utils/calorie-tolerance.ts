/**
 * 目標を超えたときの許容幅 (PRD §6.10)。少しの超過は「超えた」として扱わない。
 * 旧ホームのリング (CalorieOverflowRing の toleranceFraction) と同じ 15%。
 */
export const CALORIE_TOLERANCE = 0.15;

/** 食べた量 ÷ 目標が許容幅を超えたか (ここから暖色と「こえた」になる) */
export function isPastTolerance(ratio: number): boolean {
  return ratio > 1 + CALORIE_TOLERANCE;
}
