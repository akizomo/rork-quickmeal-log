/**
 * データ規約 (docs/IA-identity-spec.md §1.6) の機械検査。日本版・US版の両方に同じ基準を当てる。
 *
 * 初回 (2026-12-03) は既存の違反を**凍結**して増やさないことから始める (ラチェット)。
 * 凍結リストは「直す対象」(TO_FIX) と「規約上あえて残す」(KEEP: 理由つき) に分ける。
 * 直したらリストから消す — 消し忘れもテストが落ちて気づける。
 *
 *   SEARCH_RULES_PRINT=1 npx jest constants/identity/data-rules   現在の違反を全部出す
 */
import { ALL_IDENTITIES, ALL_US_IDENTITIES } from '@/constants/identity';
import type { AttributeOption, Identity } from '@/types/identity';
import { getEffectiveAmountSpec } from '@/utils/identity-attribute';
import { resolveLog } from '@/utils/identity-resolver';

const SETS: [string, Identity[]][] = [
  ['ja', ALL_IDENTITIES],
  ['en-US', ALL_US_IDENTITIES],
];
const COUNT_UNITS = ['piece', 'slice', 'cut', 'plate'];
const PRINT = process.env.SEARCH_RULES_PRINT === '1';

function realAttrs(id: Identity): AttributeOption[] {
  return (id.attributes ?? []).filter((a) => !a.migration);
}

// ---------------------------------------------------------------------------------------------
// §1.6.1 分けるかどうか: 数字が変わらない (1単位あたり kcal 差 30 以内 かつ P/F/C の比が近い) 種類は分けない
// ---------------------------------------------------------------------------------------------

/** 同じ Identity の中で、先に並ぶ種類と「数字が変わらない」種類の key (`identity/attr`) を返す。 */
function twinAttributes(set: Identity[]): string[] {
  const out: string[] = [];
  for (const id of set) {
    const attrs = realAttrs(id);
    if (attrs.length < 2) continue;
    const rows = attrs.map((a) => {
      const spec = getEffectiveAmountSpec(id, a.key);
      const m = resolveLog({ originIdentityId: id.id, attributeKey: a.key }).baseMacro;
      const per = COUNT_UNITS.includes(spec.unit) ? spec.default : 1;
      const energy = m.protein * 4 + m.fat * 9 + m.carbs * 4 || 1;
      return {
        key: a.key,
        unit: spec.unit,
        base: COUNT_UNITS.includes(spec.unit) ? 'each' : spec.default,
        kcal: m.kcal / per,
        p: (m.protein * 4) / energy,
        f: (m.fat * 9) / energy,
        c: (m.carbs * 4) / energy,
      };
    });
    // 比べる相手は「まとまりの代表」だけ (A≈B≈C の連鎖で、A と C が離れていてもまとまるのを防ぐ)
    const reps: typeof rows = [];
    rows.forEach((r) => {
      const twin = reps.find(
        (h) =>
          h.unit === r.unit && h.base === r.base &&
          // kcal の差は「30kcal」か「先に並ぶ種類の 8%」の大きい方以内 (串 1 本は絶対値、1000kcal の料理は割合で見る)。
          // P/F/C は、エネルギーに占める割合が各 5 ポイント以内 (2026-12-03 に 10 → 5 に締めた。脂質 15g と 23g が同じになっていた)
          Math.abs(h.kcal - r.kcal) <= Math.max(30, h.kcal * 0.08) &&
          Math.abs(h.p - r.p) <= 0.05 && Math.abs(h.f - r.f) <= 0.05 && Math.abs(h.c - r.c) <= 0.05,
      );
      if (twin) out.push(`${id.id}/${r.key}`);
      else reps.push(r);
    });
  }
  return out;
}

/** 規約 §1.6.1 の b (振り返りが変わる: 全粒と精製など) で、あえて分けたまま残すもの。 */
const KEEP_TWINS: Record<string, string> = {
  // US の食材: 数字は近いが名前や栄養タグが違うので残す (2026-12-03)
  'us_bread/whole_wheat': 'b: 全粒粉',
  'us_bread/sourdough': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_bread/rye': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_rice_cup/brown': 'b: 全粒穀物',
  'us_pasta_plain/whole_grain': 'b: 全粒穀物',
  'us_tortilla/whole_wheat': 'b: 全粒粉',
  'us_bagel/everything': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_bagel/whole_grain': 'b: 全粒穀物',
  'us_turkey_breast/deli': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_white_fish/tilapia': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_egg/boiled': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_egg/poached': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_bacon_strip/thick_cut': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_sausage/italian': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_cheese_slice/american': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_cheese_slice/swiss': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_tofu_us/extra_firm': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_salad_greens/romaine': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_salad_greens/spinach': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_broccoli/steamed': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_beans_legumes/lentils': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_beans_legumes/pinto': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_berries/strawberry': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_berries/blueberry': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_melon/cantaloupe': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_melon/honeydew': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_fruit_other/mango': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_fruit_other/pear': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_fruit_other/cherries': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_fruit_other/plum': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_nuts_mixed/almonds': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_crackers_snack/wheat': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_wine/white': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_wine/rosé': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_cocktail/shot': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_pastry/donut': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_pastry/danish': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  'us_juice/cranberry': 'c: 別の食べ物・調理の名前で、まとめた名前だと中身が分からなくなる',
  // US の料理: 数字は近いが、肉や料理名が違うので残す (2026-12-03 に1件ずつ確認)
  'us_deli_sub/ham': 'c: 肉が違う (ターキー/ハム)',
  'us_burrito/beef': 'c: 肉が違う',
  'us_burrito/carnitas': 'c: 肉が違う',
  'us_bbq_plate/brisket': 'c: 豚と牛',
  'us_roast_plate/ham': 'c: 肉が違う',
  'us_roast_plate/pot_roast': 'c: 肉が違う',
  'us_teriyaki_bowl/beef': 'c: 鶏と牛',
  'us_eggs_bacon/sausage': 'c: ベーコンとソーセージ',
  'us_sushi_roll/spicy_tuna': 'c: ネタが違う',
  'us_soup_creamy/broccoli_cheddar': 'c: 別のスープ',
  'us_stew_gumbo/gumbo': 'c: 別の料理',
  'us_curry_asian/indian': 'c: 別の料理',
  'us_lo_mein_fried_rice/fried_rice': 'c: 麺と米',
  'us_pancakes_waffles/waffles': 'c: 料理名で探される',
  'us_pancakes_waffles/french_toast': 'c: 料理名で探される',
  'us_pizza_pepperoni/veggie': 'c: 菜食の区別',
  'us_pizza_pepperoni/supreme': 'c: 具 (野菜入り) が違う。料理名で探される',
  'us_chinese_combo/general_tso': 'c: 料理名で探される',
  'us_chinese_combo/kung_pao': 'c: 料理名で探される',
  // 日本版 (2026-12-04 に1件ずつ確認。数字が3つとも同じだったナッツの 素焼 / 塩入 / ロースト はまとめた)
  'rice/brown': 'b: 全粒穀物 (玄米)',
  'rice/mixed': 'b: 雑穀',
  'bread/whole': 'b: 全粒粉',
  // 成分表との照合で内訳が「菓子パン全般」に近づいた (2026-12-04)
  'sweet_bread/cream': 'c: 別の食べ物の名前で、まとめるとクリームパンが記録に残らない',
  'noodle_pasta/whole': 'b: 全粒粉',
  'onigiri/okaka_kombu': 'c: 具が違う',
  'cold_sand/tuna': 'c: 具が違う',
  'cold_sand/ham_blt': 'c: 具が違う',
  'burger/fish': 'c: 具が違う',
  'burger/chicken': 'c: 具が違う',
  'pizza_meat/bbq': 'c: 具が違う',
  'pizza_meat/ham': 'c: 具が違う',
  'pizza_meat/sausage': 'c: 具が違う',
  'pizza_cheese/gorgonzola': 'c: 具が違う',
  'pizza_cheese/mozza_rich': 'c: 具が違う',
  'pizza_seafood/shrimp': 'c: 具が違う',
  'pizza_seafood/anchovy': 'c: 具が違う',
  'sashimi/buri_hamachi': 'c: 具が違う',
  'sashimi/ika_tako': 'c: 具が違う',
  'chicken_thigh/minced': 'c: 別の食材',
  'beef_pork/pork': 'c: 別の食材',
  'beef_pork/minced': 'c: 別の食材',
  'bacon_sausage/sausage': 'c: 別の食材',
  'bacon_sausage/wiener': 'c: 別の食材',
  'cheese/mozza': 'c: 別の食材',
  'veg_dense/brussels_sprouts': 'c: 別の食材',
  'veg_dense/spinach': 'c: 別の食材',
  'pickles/asazuke': 'c: 別の食材',
  'citrus/orange': 'c: 別の食材',
  'berry/grape': 'c: 別の食材',
  'butter_cream/margarine': 'c: 別の食材',
  'butter_cream/cream': 'c: 別の食材',
  'bread_rich/danish': 'c: 別の食べ物・商品の名前で、まとめた名前だと中身が分からなくなる',
  'cereal/sweet': 'c: 別の食べ物・商品の名前で、まとめた名前だと中身が分からなくなる',
  'mochi/dango': 'c: 別の食べ物・商品の名前で、まとめた名前だと中身が分からなくなる',
  'yogurt/drink': 'c: 別の食べ物・商品の名前で、まとめた名前だと中身が分からなくなる',
  'soy_milk/adjusted': 'c: 別の食べ物・商品の名前で、まとめた名前だと中身が分からなくなる',
  'gyudon_class/chuka': 'c: 料理名で探される',
  'gyudon_class/mabo': 'c: 料理名で探される',
  'gapao_rice/pad_krapow_pork': 'c: 料理名で探される',
  'gapao_rice/nasi_goreng': 'c: 料理名で探される',
  'bibimbap/stone': 'c: 料理名で探される',
  'curry_class/keema': 'c: 料理名で探される',
  'curry_class/dry': 'c: 料理名で探される',
  'curry_class/stew': 'c: 料理名で探される',
  'curry_class/hashed': 'c: 料理名で探される',
  'soup_curry/green': 'c: 料理名で探される',
  'udon/bukkake': 'c: 料理名で探される',
  'udon/tsukimi': 'c: 料理名で探される',
  'udon/kamaage': 'c: 料理名で探される',
  'soba/yamakake': 'c: 料理名で探される',
  'burger_big/gourmet': 'c: 料理名で探される',
  'hot_dog_pita/banh_mi': 'c: 料理名で探される',
  'hot_dog_pita/pita': 'c: 料理名で探される',
  'teishoku/karaage': 'c: 料理名で探される',
  'teishoku/hamburg': 'c: 料理名で探される',
  'bento/tonkatsu': 'c: 料理名で探される',
  'bento/yakiniku': 'c: 料理名で探される',
  'bento/chuka': 'c: 料理名で探される',
  'bento/makunouchi': 'c: 料理名で探される',
  'tenshin/shumai': 'c: 料理名で探される',
  'tenshin/xiaolongbao': 'c: 料理名で探される',
  'chuka_okazu/pork_vegetable': 'c: 料理名で探される',
  'chuka_okazu/ebi_chili': 'c: 料理名で探される',
  'nabe/shabu': 'c: 料理名で探される',
  'nabe/mizutaki': 'c: 料理名で探される',
  'nabe/tonyu_nabe': 'c: 料理名で探される',
};

/** 直す対象として凍結している (まとめる予定)。直したら消す。2026-12-04 にすべて仕分けた。ここは空のまま保つ */
const TO_FIX_TWINS = new Set<string>([]);

describe('§1.6.1 数字が変わらない種類を分けない', () => {
  for (const [name, set] of SETS) {
    it(`[${name}] 新しい「数字が変わらない種類」が増えていない`, () => {
      const found = twinAttributes(set);
      if (PRINT) console.log(`[${name}] twins (${found.length})\n` + found.join('\n'));
      const added = found.filter((k) => !TO_FIX_TWINS.has(k) && !(k in KEEP_TWINS));
      expect(added).toEqual([]);
    });
  }

  it('凍結リストに、もう当てはまらない項目が残っていない', () => {
    const current = new Set(SETS.flatMap(([, set]) => twinAttributes(set)));
    const stale = [...TO_FIX_TWINS, ...Object.keys(KEEP_TWINS)].filter((k) => !current.has(k));
    expect(stale).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// §1.6.4 量: 既定量に対応するチップがある
// ---------------------------------------------------------------------------------------------

function chipGaps(set: Identity[]): string[] {
  const out: string[] = [];
  for (const id of set) {
    const attrs = realAttrs(id);
    for (const a of attrs.length ? attrs : [undefined]) {
      const spec = getEffectiveAmountSpec(id, a?.key);
      if (spec.chips?.length && !spec.chips.some((c) => c.value === spec.default)) {
        out.push(a ? `${id.id}/${a.key}` : id.id);
      }
    }
  }
  return out;
}

const TO_FIX_CHIP_GAPS = new Set<string>([
  // 2026-12-03 時点の違反 (ja 6 / en-US 29) は 2026-12-04 にすべて解消。ここは空のまま保つ
]);

describe('§1.6.4 既定量に対応するチップがある', () => {
  for (const [name, set] of SETS) {
    it(`[${name}] チップを持つのに既定量に対応するチップが無い項目が増えていない`, () => {
      const found = chipGaps(set);
      if (PRINT) console.log(`[${name}] chip gaps (${found.length})\n` + found.join('\n'));
      expect(found.filter((k) => !TO_FIX_CHIP_GAPS.has(k))).toEqual([]);
    });
  }

  it('凍結リストに、もう当てはまらない項目が残っていない', () => {
    const current = new Set(SETS.flatMap(([, set]) => chipGaps(set)));
    expect([...TO_FIX_CHIP_GAPS].filter((k) => !current.has(k))).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// §1.6.9 Add-on の接続: どの食品にもつながっていない Add-on を置かない
// ---------------------------------------------------------------------------------------------
import { PURE_ADDONS } from '@/constants/identity/addons';
import { US_PURE_ADDONS } from '@/constants/identity/us/addons';
import { JP_PRESETS as PRESETS } from '@/constants/identity/presets';

function unwiredAddons(set: Identity[], addons: { id: string }[]): string[] {
  const used = new Set<string>();
  const add = (ids?: string[]) => ids?.forEach((x) => used.add(x));
  for (const id of set) {
    add(id.allowedAddonIds); add(id.defaultAddonIds);
    add(id.counted?.addonIds);
    for (const a of id.attributes ?? []) {
      add(a.allowedAddonIds); add(a.defaultAddonIds); add(a.includedAddonIds); add(a.counted?.addonIds);
    }
  }
  for (const p of PRESETS) p.addons.forEach((x) => used.add(x.refId));
  return addons.map((a) => a.id).filter((x) => !used.has(x));
}

const TO_FIX_UNWIRED = new Set<string>([
  // ja: 旧おでんの Add-on。保存済みログの互換 (legacyAddonMap) のために残している。ログ移行が済んだら消す
  'oden_chikuwa', 'oden_hanpen', 'oden_satsuma', 'oden_gyusuji', 'oden_chikuwabu',
]);

describe('§1.6.9 Add-on の接続', () => {
  const cases: [string, Identity[], { id: string }[]][] = [
    ['ja', ALL_IDENTITIES, PURE_ADDONS],
    ['en-US', ALL_US_IDENTITIES, US_PURE_ADDONS],
  ];
  for (const [name, set, addons] of cases) {
    it(`[${name}] どの食品にもつながっていない Add-on が増えていない`, () => {
      const found = unwiredAddons(set, addons);
      if (PRINT) console.log(`[${name}] unwired (${found.length})\n` + found.join('\n'));
      expect(found.filter((k) => !TO_FIX_UNWIRED.has(k))).toEqual([]);
    });
  }

  it('凍結リストに、もうつながっている Add-on が残っていない', () => {
    const current = new Set([
      ...unwiredAddons(ALL_IDENTITIES, PURE_ADDONS),
      ...unwiredAddons(ALL_US_IDENTITIES, US_PURE_ADDONS),
    ]);
    expect([...TO_FIX_UNWIRED].filter((k) => !current.has(k))).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// §1.6.6 英語の表記: 名前は語の頭を大文字にする。スラッシュは前後に空白
// ---------------------------------------------------------------------------------------------

/** 頭を小文字のままにする語。 */
const MINOR_WORDS = new Set(['a', 'and', 'of', 'on', 'or', 'the', 'to', 'with']);

describe('§1.6.6 英語の表記', () => {
  const labels = [
    ...ALL_US_IDENTITIES.flatMap((i) => [i.label, ...realAttrs(i).map((a) => a.label)]),
    ...US_PURE_ADDONS.map((a) => a.label),
  ];

  it('括弧の中の補足を除き、語の頭が大文字になっている', () => {
    const bad = labels.filter((label) =>
      label
        .replace(/\([^)]*\)/g, '')
        .split(/\s+/)
        .some((w, i) => /^[a-z]/.test(w) && (i === 0 || !MINOR_WORDS.has(w))),
    );
    expect(bad).toEqual([]);
  });

  it('語を並べるスラッシュは前後に空白を置く (80/20 のような比率は除く)', () => {
    expect(labels.filter((l) => /[A-Za-z)]\/|\/[A-Za-z(]/.test(l))).toEqual([]);
  });
});

