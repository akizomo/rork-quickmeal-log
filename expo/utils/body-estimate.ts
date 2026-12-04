/**
 * 身長と体重から、現在体型の9分類の「最初に選んでおくマス」を決める (PRD §6.2.2)。
 *
 * BMI だけでは脂肪と筋量を分けられないので、**筋量は「ふつう」と仮定**して脂肪の段を選ぶ。
 * ふつうの行の下限より低いときだけ、筋量・脂肪とも少なめにする。あくまで初期値で、本人が選び直せる。
 */
import { getMatrix } from '@/constants/body-matrix';
import type { BiologicalBasis, BodyAxisLevel, BodyType9 } from '@/types/nutrition';

const MIDDLE_MUSCLE: BodyAxisLevel = 1;

export function estimateBodyCell(
  basis: BiologicalBasis | null,
  heightCm: number | null,
  weightKg: number | null,
): BodyType9 | null {
  if (!basis || !heightCm || !weightKg || heightCm <= 0 || weightKg <= 0) return null;
  const bmi = weightKg / (heightCm / 100) ** 2;
  const row = getMatrix(basis)[MIDDLE_MUSCLE];
  if (bmi < row[0].bmiMin) return { muscle: 0, fat: 0 };
  // 段の境目は次の段の下限。段のあいだに隙間があるときは、手前の段にする
  const fat: BodyAxisLevel = bmi >= row[2].bmiMin ? 2 : bmi >= row[1].bmiMin ? 1 : 0;
  return { muscle: MIDDLE_MUSCLE, fat };
}
