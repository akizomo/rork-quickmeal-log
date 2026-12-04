/**
 * Tests for identity-attribute.ts
 *
 * 「種類 (Attribute)」依存のトッピング・量解決を実データ (mochi / udon / soba /
 * fried_main) で検証する。Node 環境で動作 (RN API 非依存)。
 */

import { resolveLog } from './identity-resolver';
import { getIdentity } from '@/constants/identity';
import {
  prefersAltAmount,
  getEffectiveAltAmountSpec,
  getEffectiveAmountSpec,
  getEffectiveDefaultAddonIds,
  getIncludedAddonIds,
} from './identity-attribute';

describe('getEffectiveDefaultAddonIds', () => {
  it('種類に上書きが無ければ Identity の defaultAddonIds を返す (餅)', () => {
    const mochi = getIdentity('mochi')!;
    expect(getEffectiveDefaultAddonIds(mochi, 'mochi')).toEqual([
      'kinako',
      'honey',
      'nori_furikake',
    ]);
  });

  it('団子はみたらし/あんこへ差し替わる (報告バグの修正)', () => {
    const mochi = getIdentity('mochi')!;
    const dango = getEffectiveDefaultAddonIds(mochi, 'dango');
    expect(dango).toEqual(['mitarashi_tare', 'anko', 'kinako']);
    // 餅の海苔・はちみつは団子の既定には出ない
    expect(dango).not.toContain('nori_furikake');
    expect(dango).not.toContain('honey');
  });

  it('揚げもの: 唐揚げ(もも/むね)=レモン/マヨ, とんかつ=ソース と出し分かれる', () => {
    const fried = getIdentity('fried_main')!;
    expect(getEffectiveDefaultAddonIds(fried, 'karaage_momo')).toEqual(['lemon_squeeze', 'mayo']);
    expect(getEffectiveDefaultAddonIds(fried, 'karaage_mune')).toEqual(['lemon_squeeze', 'mayo']);
    expect(getEffectiveDefaultAddonIds(fried, 'tonkatsu')).toEqual(['sauce', 'mayo']);
    expect(getEffectiveDefaultAddonIds(fried, 'ebi_fry')).toEqual(['tartar', 'lemon_squeeze']);
  });

  it('唐揚げ(もも/むね)は g 単位の量に切り替わる (振替元の鶏肉gと単位を揃える)', () => {
    const fried = getIdentity('fried_main')!;
    expect(getEffectiveAmountSpec(fried, 'karaage_momo').unit).toBe('g');
    expect(getEffectiveAmountSpec(fried, 'karaage_mune').unit).toBe('g');
    expect(getEffectiveAmountSpec(fried, 'tonkatsu').unit).toBe('piece');
  });

  it('includedAddonIds の Add-on も既定リストに残る (月見うどんの卵を「もう1個」足せる)', () => {
    const udon = getIdentity('udon')!;
    expect(getEffectiveDefaultAddonIds(udon, 'kake')).toContain('egg');
    expect(getEffectiveDefaultAddonIds(udon, 'tsukimi')).toContain('egg');
    expect(getIncludedAddonIds(udon, 'tsukimi').has('egg')).toBe(true);
  });

  it('属性キー未指定なら Identity 既定を返す', () => {
    const udon = getIdentity('udon')!;
    expect(getEffectiveDefaultAddonIds(udon, undefined)).toEqual(udon.defaultAddonIds);
  });
});

describe('getIncludedAddonIds', () => {
  it('該当属性の includedAddonIds を Set で返す (山かけそばのとろろ)', () => {
    const soba = getIdentity('soba')!;
    expect(getIncludedAddonIds(soba, 'yamakake').has('tororo')).toBe(true);
    expect(getIncludedAddonIds(soba, 'kake').size).toBe(0);
  });
});

describe('getEffectiveAmountSpec', () => {
  it('種類に量上書きが無ければ Identity.amount を返す', () => {
    const mochi = getIdentity('mochi')!;
    expect(getEffectiveAmountSpec(mochi, 'mochi')).toBe(mochi.amount);
  });

  it('ベーグルは piece 単位・1個 に切り替わる', () => {
    const bread = getIdentity('bread')!;
    const spec = getEffectiveAmountSpec(bread, 'bagel');
    expect(spec.unit).toBe('piece');
    expect(spec.default).toBe(1);
    expect(spec.unitLabel).toBe('個');
  });

  it('ナンも piece 単位・1枚 に切り替わる', () => {
    const bread = getIdentity('bread')!;
    const spec = getEffectiveAmountSpec(bread, 'naan');
    expect(spec.unit).toBe('piece');
    expect(spec.default).toBe(1);
    expect(spec.unitLabel).toBe('枚');
  });

  it('食パン/全粒は Identity の g ベースのまま', () => {
    const bread = getIdentity('bread')!;
    expect(getEffectiveAmountSpec(bread, 'plain')).toBe(bread.amount);
    expect(getEffectiveAmountSpec(bread, 'whole')).toBe(bread.amount);
  });

  it('太巻きは 切 unitLabel に切り替わる', () => {
    const maki = getIdentity('maki')!;
    const spec = getEffectiveAmountSpec(maki, 'maki_thick');
    expect(spec.unitLabel).toBe('切');
    expect(spec.default).toBe(3);
  });

  it('いなりは 個 unitLabel、手巻きも 個', () => {
    const maki = getIdentity('maki')!;
    expect(getEffectiveAmountSpec(maki, 'inari').unitLabel).toBe('個');
    expect(getEffectiveAmountSpec(maki, 'temaki').unitLabel).toBe('個');
  });

  it('細巻きは「切」で数え、既定は 6切 (= 1本)', () => {
    const maki = getIdentity('maki')!;
    const spec = getEffectiveAmountSpec(maki, 'maki_thin');
    expect(spec.unitLabel).toBe('切');
    expect(spec.default).toBe(6);
  });

  it('春巻は 2本 デフォルト', () => {
    const tenshin = getIdentity('tenshin')!;
    const spec = getEffectiveAmountSpec(tenshin, 'harumaki');
    expect(spec.default).toBe(2);
    expect(spec.unitLabel).toBe('本');
  });
});

describe('getEffectiveAltAmountSpec', () => {
  it('唐揚げ(もも/むね)は g⇔個数 の代替単位を持つ (外食時は個数で数えられる)', () => {
    const fried = getIdentity('fried_main')!;
    const momoAlt = getEffectiveAltAmountSpec(fried, 'karaage_momo');
    expect(momoAlt?.unit).toBe('piece');
    expect(momoAlt?.gramsPerUnit).toBeGreaterThan(0);
    expect(getEffectiveAltAmountSpec(fried, 'karaage_mune')?.unit).toBe('piece');
  });

  it('altAmount 未定義の種類 (メンチカツ等) は undefined', () => {
    const fried = getIdentity('fried_main')!;
    expect(getEffectiveAltAmountSpec(fried, 'menchi')).toBeUndefined();
  });

  // 2026-12-02: カツは枚に加えて g でも入れられる。主単位が「枚」なので gramsPerUnit は g 1つあたりの枚数
  it('ロースかつは g でも入れられ、150g = 1枚', () => {
    const fried = getIdentity('fried_main')!;
    const alt = getEffectiveAltAmountSpec(fried, 'tonkatsu')!;
    expect(alt.unit).toBe('g');
    expect(150 * alt.gramsPerUnit).toBeCloseTo(1, 5);
  });

  it('唐揚げはふだん個数で開く (保存は g)', () => {
    const fried = getIdentity('fried_main')!;
    expect(prefersAltAmount(fried, 'karaage_momo')).toBe(true);
    expect(getEffectiveAmountSpec(fried, 'karaage_momo').unit).toBe('g');
    expect(prefersAltAmount(fried, 'tonkatsu')).toBe(false);
  });

  it('属性キー未指定なら undefined', () => {
    const fried = getIdentity('fried_main')!;
    expect(getEffectiveAltAmountSpec(fried, undefined)).toBeUndefined();
  });
});

describe('getEffectiveDefaultAddonIds — 今回追加分', () => {
  it('ramen_heavy: 味噌は背脂なし default (既定は家系)', () => {
    const ramen = getIdentity('ramen_heavy')!;
    expect(getEffectiveDefaultAddonIds(ramen, 'miso')).not.toContain('seabura');
    expect(ramen.attributes?.find((a) => a.isDefault)?.key).toBe('iekei');
  });

  it('ramen_heavy: 基準を家系に置き直しても各種類の kcal は旧値のまま (味噌820/とんこつ722/家系927)', () => {
    const kcal = (key: string) => resolveLog({ originIdentityId: 'ramen_heavy', attributeKey: key }).totalMacro.kcal;
    expect(kcal('miso')).toBeCloseTo(820, -1);
    expect(kcal('tonkotsu')).toBeCloseTo(722, -1);
    expect(kcal('iekei')).toBeCloseTo(927, -1);
    expect(resolveLog({ originIdentityId: 'ramen_heavy', attributeKey: 'miso' }).totalMacro.fat).toBeCloseTo(29, 0);
  });

  it('ramen_heavy: とんこつ/家系は背脂(seabura)が default に入る', () => {
    const ramen = getIdentity('ramen_heavy')!;
    expect(getEffectiveDefaultAddonIds(ramen, 'tonkotsu')).toContain('seabura');
    expect(getEffectiveDefaultAddonIds(ramen, 'iekei')).toContain('seabura');
  });

  it('gyudon_class: 親子丼は egg が織り込み済み (卵が主菜)', () => {
    const gyudon = getIdentity('gyudon_class')!;
    expect(getIncludedAddonIds(gyudon, 'oyakodon').has('egg')).toBe(true);
    expect(getEffectiveDefaultAddonIds(gyudon, 'oyakodon')).toContain('egg');
  });

  it('gyudon_class: 牛丼は egg が default に含まれる', () => {
    const gyudon = getIdentity('gyudon_class')!;
    expect(getEffectiveDefaultAddonIds(gyudon, 'gyudon')).toContain('egg');
  });

  it('okonomi: たこ焼きは sauce のみ default', () => {
    const okonomi = getIdentity('okonomi')!;
    expect(getEffectiveDefaultAddonIds(okonomi, 'takoyaki')).toEqual(['sauce']);
    expect(getEffectiveDefaultAddonIds(okonomi, 'takoyaki')).not.toContain('egg');
    expect(getEffectiveDefaultAddonIds(okonomi, 'takoyaki')).not.toContain('cheese');
  });

  it('okonomi: お好み焼きは sauce/mayo/削り節/卵の Identity 既定', () => {
    const okonomi = getIdentity('okonomi')!;
    const def = getEffectiveDefaultAddonIds(okonomi, 'okonomiyaki');
    expect(def).toContain('sauce');
    expect(def).toContain('mayo');
    expect(def).toContain('katsuobushi');
    expect(def).toContain('egg');
  });
});
