/**
 * 麺の「ゆで前 ⇔ ゆで後」の換算を、日本食品標準成分表(八訂) 本編 表12「調理方法の概要および重量変化率表」と
 * 突き合わせる。表は PDF でしか公開されていないため、値はここに写す (出典は docs/MACRO_SOURCES.md §3.7)。
 */
import { resolveLog } from '@/utils/identity-resolver';
import { getEffectiveAltAmountSpec, getEffectiveAmountSpec } from '@/utils/identity-attribute';
import { getIdentity } from './index';

/** 重量変化率 (倍) と、乾麺ゆで 100g の kcal (第2章)。 */
const OFFICIAL = {
  udon: { foodNo: '01042', ratio: 2.4, boiledKcal: 117 },
  soba: { foodNo: '01130', ratio: 2.6, boiledKcal: 113 },
  somen: { foodNo: '01044', ratio: 2.7, boiledKcal: 114 },
  pasta: { foodNo: '01064', ratio: 2.2 },
} as const;

const amounts = (id: string, attr?: string) => {
  const identity = getIdentity(id)!;
  return {
    main: getEffectiveAmountSpec(identity, attr),
    alt: getEffectiveAltAmountSpec(identity, attr)!,
    kcal: resolveLog({ originIdentityId: id, attributeKey: attr }).baseMacro.kcal,
  };
};

describe('麺のゆで前・ゆで後の換算 (成分表の重量変化率)', () => {
  // うどん・蕎麦はゆでで開く。DB の「ゆで 200g」は生麺をゆでた値なので、乾麺の量は熱量がそろうように置いている
  it.each(['udon', 'soba'] as const)('%s: ゆで前の既定量をゆでた熱量が、既定の記録と 3% 以内', (key) => {
    const { alt, kcal } = amounts('noodle_udon', key);
    const fromOfficial = (alt.default * OFFICIAL[key].ratio * OFFICIAL[key].boiledKcal) / 100;
    expect(Math.abs(fromOfficial - kcal) / kcal).toBeLessThan(0.03);
  });

  it('そうめん: ゆで前 → ゆで後の倍率が重量変化率と一致する', () => {
    // 主単位はゆで後。gramsPerUnit は「ゆで前 1g がゆで後の何 g か」
    expect(amounts('noodle_udon', 'somen').alt.gramsPerUnit).toBeCloseTo(OFFICIAL.somen.ratio, 2);
  });

  it('パスタ: ゆで前 → ゆで後の倍率が重量変化率の 5% 以内', () => {
    // 主単位はゆで前。gramsPerUnit は「ゆで後 1g がゆで前の何 g か」
    const ratio = 1 / amounts('noodle_pasta').alt.gramsPerUnit;
    expect(Math.abs(ratio - OFFICIAL.pasta.ratio) / OFFICIAL.pasta.ratio).toBeLessThan(0.05);
  });
});
