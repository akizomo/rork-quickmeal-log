/* sanity check (v1.2) */
import { INGREDIENT_BUCKETS, DISH_BUCKETS, IDENTITY_REGISTRY, INGREDIENT_IDENTITIES_BY_BUCKET, DISH_IDENTITIES_BY_BUCKET, buildRegistry, getBucketDef, getIdentitiesInBucket, resolveAddonRef } from './index';
import { IDENTITY_ADDON_REFS } from './addons';
import type { AppLocale } from '@/types/locale';

describe('v1.2 IA changes sanity', () => {
  it('soup Identity is in meal_soup, not veggies', () => {
    // v1.9: 味噌汁/豚汁/洋風/クリームの4 Identity → 1 (soup) に統合。
    expect(IDENTITY_REGISTRY.byId['soup']?.primaryHome.bucket).toBe('meal_soup');
    const veggieIds = INGREDIENT_IDENTITIES_BY_BUCKET.veggies.map(x => x.id);
    expect(veggieIds).not.toContain('soup');
    const miscIds = DISH_IDENTITIES_BY_BUCKET.meal_soup.map(x => x.id);
    expect(miscIds).toContain('soup');
  });
  it('veggies bucket label is 野菜', () => {
    const def = getBucketDef('veggies');
    expect(def?.label).toBe('野菜');
    expect(def?.shortLabel).toBe('野菜');
  });
  it('おかず・単品 と 定食・鍋・汁 に分かれている', () => {
    expect(getBucketDef('misc_dish')?.label).toBe('おかず・単品');
    expect(getBucketDef('meal_soup')?.label).toBe('定食・鍋・汁');
    expect(DISH_IDENTITIES_BY_BUCKET.meal_soup.map((x) => x.id)).toEqual(['teishoku', 'bento', 'nabe', 'soup']);
  });
  it('fatty_protein default = chicken_thigh', () => {
    expect(INGREDIENT_IDENTITIES_BY_BUCKET.fatty_protein[0]?.id).toBe('chicken_thigh');
  });
  it('fruit default = banana', () => {
    expect(INGREDIENT_IDENTITIES_BY_BUCKET.fruit[0]?.id).toBe('banana');
  });
  it('snack_drink bucket has quickTapDisabled', () => {
    const def = getBucketDef('snack_drink');
    expect(def?.quickTapDisabled).toBe(true);
  });
  it('chicken_thigh has no quickTapDisabled (now bucket default for fatty_protein short-tap)', () => {
    const x = IDENTITY_REGISTRY.byId['chicken_thigh'];
    expect(x?.quickTapDisabled).toBeFalsy();
  });
});

/**
 * 9ボタングリッド不変条件 (PRD §6.5.0 / QUICK_LOG_DESIGN.md ① / IA spec §1.5)
 *
 * 「9ボタン × 2タブ」は**認知負荷の物理上限**として固定された PRD レベルの契約で、
 * バケットを1つ足すだけでコア導線 (短押し=即記録) の前提が崩れる。にもかかわらず
 * v1.3 まで**件数を検証するテストが存在せず、人間の記憶だけが制約を守っていた**。
 *
 * 新しい料理ジャンルを足したくなったら、バケットではなく **Identity / Attribute の
 * 層**に足すこと。アルコールを新バケットではなく `snack_drink` 内クラスタで解決した
 * US-food-db-design.md §4.1 が先行事例。
 *
 * このテストが落ちたら「テストを直す」のではなく、**まず設計を疑う**。
 */
describe('9-button grid invariant (PRD-level contract)', () => {
  const LOCALES: AppLocale[] = ['ja', 'en-US'];

  it.each(LOCALES)('%s: ingredient tab has exactly 9 buckets', (locale) => {
    const buckets = buildRegistry(locale).buckets.filter((b) => b.tab === 'ingredient');
    expect(buckets).toHaveLength(9);
  });

  it.each(LOCALES)('%s: dish tab has exactly 9 buckets', (locale) => {
    const buckets = buildRegistry(locale).buckets.filter((b) => b.tab === 'dish');
    expect(buckets).toHaveLength(9);
  });

  it.each(LOCALES)('%s: no duplicate bucket keys across tabs', (locale) => {
    const keys = buildRegistry(locale).buckets.map((b) => b.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

/**
 * Add-on 参照の健全性 (IA spec §5.2 / §5.4)
 *
 * `resolveAddonRef` は `IDENTITY_ADDON_REFS` に **ID が載っているかどうか**しか見ない。
 * そのため `asAddon` を持たない Identity を登録しても `{ type: 'identity' }` が返って
 * **成功したように見えるのに、マクロが一切乗らない**。§4.1 の「書いたのに死んでいる
 * searchTag」と同種の無言の失敗であり、テストが無ければ気づけない。
 *
 * v1.4 の `cheese_low_fat` / `edamame_soy` はこの逆 (Identity はあるが `asAddon` が
 * 無いため Add-on にできなかった) で、両者に `asAddon` を付与して解消した。
 */
describe('Add-on 参照の健全性', () => {
  it('IDENTITY_ADDON_REFS の全 ID が実在し、asAddon を持つ', () => {
    const broken = IDENTITY_ADDON_REFS.filter((id) => !IDENTITY_REGISTRY.byId[id]?.asAddon);
    expect(broken).toEqual([]);
  });

  it('salad_raw の default / allowed Add-on がすべて解決できる', () => {
    const salad = IDENTITY_REGISTRY.byId['salad_raw'];
    const ids = [...(salad?.defaultAddonIds ?? []), ...(salad?.allowedAddonIds ?? [])];
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.filter((id) => !resolveAddonRef(id))).toEqual([]);
  });

  // §5.4: default は 4–6 枠。追加は入れ替えであって、枠の拡張ではない。
  it('salad_raw の default Add-on は 6 枠以内', () => {
    expect(IDENTITY_REGISTRY.byId['salad_raw']?.defaultAddonIds?.length).toBeLessThanOrEqual(6);
  });

  it('salad_raw に低脂チーズと豆が Add-on として乗る (v1.4)', () => {
    const allowed = IDENTITY_REGISTRY.byId['salad_raw']?.allowedAddonIds ?? [];
    expect(allowed).toEqual(expect.arrayContaining(['cheese_low_fat', 'edamame_soy']));
  });

  // v1.4: veg_cooked/veg_dense も salad_raw と同型 (base が低kcalの器、dressing/
  // cheese が allowed に埋もれていた) だったため同じ修正を適用。
  it.each(['veg_cooked', 'veg_dense'])('%s の default Add-on に dressing が含まれる', (id) => {
    expect(IDENTITY_REGISTRY.byId[id]?.defaultAddonIds).toContain('dressing');
  });

  it.each(['veg_cooked', 'veg_dense'])('%s の default / allowed Add-on がすべて解決できる', (id) => {
    const identity = IDENTITY_REGISTRY.byId[id];
    const ids = [...(identity?.defaultAddonIds ?? []), ...(identity?.allowedAddonIds ?? [])];
    expect(ids.filter((refId) => !resolveAddonRef(refId))).toEqual([]);
  });

  // IA spec v1.7 ユーザー指摘: サラダにオイルが無い / パスタに麺大盛りが無い / バーガーの中身を再現できない
  it('salad_raw の default にオイルが出る', () => {
    expect(IDENTITY_REGISTRY.byId['salad_raw']?.defaultAddonIds).toContain('oil');
  });

  it.each(['pasta_tomato', 'pasta_oil', 'pasta_cream', 'pasta_meat', 'pasta_japanese'])(
    '%s の default に麺大盛りが出る',
    (id) => {
      expect(IDENTITY_REGISTRY.byId[id]?.defaultAddonIds).toContain('pasta_omori');
      expect(resolveAddonRef('pasta_omori')).toBeDefined();
    },
  );

  it.each(['burger', 'burger_big'])('%s の default / allowed Add-on がすべて解決でき、卵とマヨを含む', (id) => {
    const identity = IDENTITY_REGISTRY.byId[id];
    const ids = [...(identity?.defaultAddonIds ?? []), ...(identity?.allowedAddonIds ?? [])];
    expect(ids.filter((refId) => !resolveAddonRef(refId))).toEqual([]);
    expect(identity?.defaultAddonIds).toEqual(expect.arrayContaining(['egg', 'mayo']));
    expect(identity?.defaultAddonIds?.length).toBeLessThanOrEqual(6);
  });

  // IA spec v1.8 ユーザー指摘: おでんの入れ方が分からない / 練り物が無い
  it('鍋もの/おでん の default / allowed Add-on がすべて解決でき、6 枠以内', () => {
    const nabe = IDENTITY_REGISTRY.byId['nabe'];
    const oden = nabe?.attributes?.find((a) => a.key === 'oden');
    const ids = [...(oden?.defaultAddonIds ?? []), ...(oden?.allowedAddonIds ?? [])];
    expect(ids.filter((refId) => !resolveAddonRef(refId))).toEqual([]);
    expect(oden?.defaultAddonIds?.length).toBeLessThanOrEqual(6);
    expect(oden?.defaultAddonIds).toEqual(expect.arrayContaining(['egg', 'oden_chikuwa']));
  });

  it('練り物は炭水化物を持つ (白身魚で代用すると C が 0 になる)', () => {
    expect(IDENTITY_REGISTRY.byId['nerimono']?.defaultMacro.carbs).toBeGreaterThan(3);
  });
  // 記録シート上段のチップは見出しにバケット名が出る文脈なので短縮ラベルを使う。
  // 短縮で同じバケット内の別 Identity と見分けがつかなくなる事故を防ぐ。
  // 記録シート上段の切り替えは大きな文字で出すので、長い名前は右端で切れる (半角は0.5文字)
  it('上段に出す名前は全角11文字ぶんまで', () => {
    const width = (s: string) => [...s].reduce((n, c) => n + (/[\x20-\x7e]/.test(c) ? 0.5 : 1), 0);
    const long = [...INGREDIENT_BUCKETS, ...DISH_BUCKETS]
      .flatMap((b) => getIdentitiesInBucket(b.key))
      .map((i) => i.chipLabel ?? i.label)
      .filter((name) => width(name) > 11);
    expect(long).toEqual([]);
  });

  it('chipLabel は label より短く、同じバケット内で一意', () => {
    for (const bucket of [...INGREDIENT_BUCKETS, ...DISH_BUCKETS]) {
      const ids = getIdentitiesInBucket(bucket.key);
      const shown = ids.map((i) => i.chipLabel ?? i.label);
      expect(new Set(shown).size).toBe(shown.length);
      for (const i of ids) {
        if (i.chipLabel === undefined) continue;
        expect(i.chipLabel.length).toBeGreaterThan(0);
        expect(i.chipLabel.length).toBeLessThan(i.label.length);
      }
    }
  });
});
