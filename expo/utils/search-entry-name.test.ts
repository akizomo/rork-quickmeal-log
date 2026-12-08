/**
 * 検索結果の名前 (IA spec §1.7)。
 *
 * 2026-12-08、「天ぷら」で検索すると左に「天ぷら」が3行並び、うどんかそばか単品か分からない、
 * そのうえ「天ぷらに」という食品名ではない行も出る、という指摘。検索結果は種類・スタイルが
 * Identity の見出し無しで1行に並ぶので、名前だけで何の食品か分からなければならない。天ぷら
 * だけを直すのではなく、型として検査する:
 *
 *   A. 検索に出る行の名前は全体で重ならない (同じ名前が2行あれば、少なくとも片方は区別できない)
 *   B. 別の食品へ移る種類・スタイル (天ぷらに / 丼に) は検索に出ない (移り先が自分で出る)
 *   C. 代表例の名前 (退行の検知)
 */
import { ALL_IDENTITIES, JP_PRESETS } from '@/constants/identity';
import type { AttributeOption, Identity, StyleOption } from '@/types/identity';
import { describeSearchEntry, searchEntriesFuzzy, searchEntryName, type SearchEntry } from './identity-search';

const JP = ALL_IDENTITIES.filter((i: Identity) => !i.id.startsWith('us_'));
const movesAway = (i: Identity, o: AttributeOption | StyleOption) => !!o.migration && o.migration.identityKey !== i.id;

function searchableEntries(): Array<{ key: string; entry: SearchEntry; opensDefault: boolean }> {
  const out: Array<{ key: string; entry: SearchEntry; opensDefault: boolean }> = [];
  for (const identity of JP) {
    out.push({ key: identity.id, entry: { identity }, opensDefault: true });
    for (const attribute of identity.attributes ?? []) {
      if (movesAway(identity, attribute)) continue;
      out.push({ key: `${identity.id}/${attribute.key}`, entry: { identity, attribute }, opensDefault: !!attribute.isDefault });
    }
    for (const style of identity.styles ?? []) {
      if (movesAway(identity, style)) continue;
      out.push({ key: `${identity.id}[${style.key}]`, entry: { identity, style }, opensDefault: !!style.isDefault });
    }
  }
  for (const preset of JP_PRESETS) {
    const identity = JP.find((i) => i.id === preset.identityId)!;
    out.push({ key: `preset:${preset.id}`, entry: { identity, preset }, opensDefault: false });
  }
  return out;
}

describe('A. 検索に出る行の名前は重ならない', () => {
  it('同じ名前の行が2つ以上ない (Identity と、その既定の種類が同名なのは同じものなので除く)', () => {
    const byName = new Map<string, Array<{ key: string; identityId: string; opensDefault: boolean }>>();
    for (const { key, entry, opensDefault } of searchableEntries()) {
      const name = searchEntryName(entry);
      byName.set(name, [...(byName.get(name) ?? []), { key, identityId: entry.identity.id, opensDefault }]);
    }
    const dup = [...byName]
      .filter(([, rows]) => {
        if (rows.length < 2) return false;
        // ホットドッグ (Identity) と ホットドッグ/ホットドッグ (既定の種類) は同じ記録シートを開く
        const sameThing = rows.every((r) => r.identityId === rows[0].identityId && r.opensDefault);
        return !sameThing;
      })
      .map(([name, rows]) => `${name}: ${rows.map((r) => r.key).join(', ')}`);
    expect(dup).toEqual([]);
  });
});

describe('B. 別の食品へ移る種類・スタイルは検索に出ない', () => {
  it.each(['天ぷら', 'てんぷら', 'とんかつ', 'フライ', '丼'])('「%s」の結果に「〜に」の行が無い', (q) => {
    const r = searchEntriesFuzzy(q);
    const rows = [...r.confident, ...r.maybe];
    expect(rows.filter((x) => x.entry.style && movesAway(x.entry.identity, x.entry.style))).toEqual([]);
    expect(rows.filter((x) => x.entry.attribute && movesAway(x.entry.identity, x.entry.attribute))).toEqual([]);
  });
});

describe('C. 代表例', () => {
  it('「天ぷら」の行は、うどん・そば・単品が名前で分かる', () => {
    const r = searchEntriesFuzzy('天ぷら');
    const names = [...r.confident, ...r.maybe].map((x) => describeSearchEntry(x.entry).label);
    expect(names).toEqual(expect.arrayContaining(['天ぷら', '天ぷらうどん', '天ぷらそば']));
    expect(names).not.toContain('天ぷらに');
  });

  const find = (id: string, key: string): SearchEntry => {
    const identity = JP.find((i) => i.id === id)!;
    const attribute = identity.attributes?.find((a) => a.key === key);
    const style = identity.styles?.find((s) => s.key === key);
    return { identity, attribute, style: attribute ? undefined : style };
  };
  it.each([
    ['ramen_light', 'shio', '塩ラーメン'],
    ['ramen_light', 'no_soup', 'ラーメン（あっさり・汁残し）'],
    ['onigiri', 'salmon', '鮭おにぎり'],
    ['udon', 'yaki', '焼うどん'],
    ['curry_class', 'hashed', 'ハヤシライス'],
    ['egg', 'boiled', '卵（ゆで）'],
    ['chicken_lean', 'no_skin', '鶏むね・ささみ（皮なし）'],
    ['sashimi', 'white_fish', '白身魚（刺身）'],
    ['fried_main', 'tempura', '天ぷら'],
    ['fried_main', 'tonkatsu_hire', 'ヒレかつ'],
  ])('%s/%s → %s', (id, key, name) => {
    expect(searchEntryName(find(id, key))).toBe(name);
  });
});
