import { buildRegistry } from '@/constants/identity';
import { toAltAmount, toPrimaryAmount } from '@/utils/alt-amount';
import { getEffectiveAltAmountSpec } from '@/utils/identity-attribute';

const us = buildRegistry('en-US', 'en-US');
const find = (id: string) => Object.values(us.byBucket).flat().find((i) => i.id === id)!;

describe('US の oz 表示', () => {
  it('肉は oz で開き、チップの値は g の既定量とぴったり行き来する', () => {
    const alt = getEffectiveAltAmountSpec(find('us_chicken_breast'), undefined)!;
    expect(alt.unitLabel).toBe('oz');
    expect(alt.preferred).toBe(true);
    expect(toPrimaryAmount(alt, alt.default)).toBe(113);
    expect([85, 113, 170].map((g) => toAltAmount(alt, g))).toEqual([3, 4, 6]);
  });

  it('チップに無い量は g を丸め、表示は 0.5 刻みにする', () => {
    const alt = getEffectiveAltAmountSpec(find('us_chicken_breast'), undefined)!;
    expect(toPrimaryAmount(alt, 5)).toBe(142);
    expect(toAltAmount(alt, 150)).toBe(5.5);
  });

  it('飲み物は fl oz', () => {
    const alt = getEffectiveAltAmountSpec(find('us_juice'), undefined)!;
    expect(alt.unitLabel).toBe('fl oz');
    expect(toPrimaryAmount(alt, 8)).toBe(240);
  });

  it('個数の代替単位 (対応表なし) はこれまでどおり 0.25 刻み', () => {
    const alt = { unit: 'piece' as const, default: 3, gramsPerUnit: 30 };
    expect(toAltAmount(alt, 45)).toBe(1.5);
    expect(toPrimaryAmount(alt, 3)).toBe(90);
  });
});
