/**
 * 代替の量単位 (AltAmountSpec) と主単位の換算。保存・計算は常に主単位で行う。
 * 記録シートと記録の一覧で同じ丸め方を使う。
 */
import type { AltAmountSpec } from '@/types/identity';

/** 主単位の量 → 代替単位の表示値。 */
export function toAltAmount(alt: AltAmountSpec, primary: number): number {
  if (alt.anchors) {
    const hit = alt.anchors.find((a) => Math.abs(a.primary - primary) < 0.5);
    if (hit) return hit.value;
    // 換算の端数 (150g = 5.29oz) は 0.5 刻みで見せる。保存している量は変えない
    const rounded = Math.round((primary / alt.gramsPerUnit) * 2) / 2;
    return primary > 0 ? Math.max(0.5, rounded) : 0;
  }
  // 整数に丸めると 1.5個 (=45g) が 2個 と表示されて保存値と食い違うため、0.25 まで残す
  return Math.round((primary / alt.gramsPerUnit) * 4) / 4;
}

/** 代替単位の値 → 主単位の量。対応表にある値はその量 (4 oz = 113g) をそのまま使う。 */
export function toPrimaryAmount(alt: AltAmountSpec, value: number): number {
  if (!alt.anchors) return value * alt.gramsPerUnit;
  const hit = alt.anchors.find((a) => a.value === value);
  return hit ? hit.primary : Math.round(value * alt.gramsPerUnit);
}
