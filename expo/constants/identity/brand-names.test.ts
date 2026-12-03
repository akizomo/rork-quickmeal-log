/**
 * 画面に出る食品の文言に、他社のブランド名・商標を入れない。
 *
 * 商標の扱いは App Store の審査に影響する。数値の出どころはコード上のコメントや
 * 検証用データ (dish-references / external-checks / *-links) に残す。
 * 検索語 (searchTags / 別名辞書) は画面に出ないので対象外 — ブランド名で探せるままにする。
 */
import { PURE_ADDONS } from '@/constants/identity/addons';
import { ALL_BUCKETS, ALL_IDENTITIES, ALL_US_IDENTITIES } from '@/constants/identity';

const BRANDS = new RegExp(
  [
    // 外食チェーン
    "mc ?donald|mcmuffin|mcnugget|mcchicken|\\bqpc\\b|quarter pounder|big mac|whopper|burger king|wendy's|in-n-out|five guys|shake shack",
    'chick-?fil|popeyes|\\bkfc\\b|buffalo wild wings|subway|chipotle|taco bell|panda express|olive garden|applebee|ihop|denny\'s|panera|sweetgreen',
    "domino|pizza hut|starbucks|frappuccino|dunkin",
    // 商品名
    'oreo\\b|snickers|pop-?tarts?|nutella|velveeta|cheerios|gatorade|coca-?cola|\\bcoke\\b|pepsi|red bull',
    // 商品名 (2026-12-03 追加: US の種類ラベルに残っていた)
    'quest\\b|arnold palmer|kerrygold|\\britz\\b',
    'マクドナルド|マックバーガー|ケンタッキー|モスバーガー|スターバックス|スタバ|フラペチーノ|ハーゲンダッツ|サイゼリヤ|吉野家|すき家|ココイチ|ファミチキ|からあげクン|ポカリスエット|カロリーメイト',
  ].join('|'),
  'i',
);

/** 画面に出る文言だけを集める (label 系と分量メモ)。 */
function visibleStrings(value: unknown, path: string, out: [string, string][] = []): [string, string][] {
  if (Array.isArray(value)) {
    value.forEach((v, i) => visibleStrings(v, `${path}[${i}]`, out));
  } else if (value && typeof value === 'object') {
    for (const [key, v] of Object.entries(value)) {
      if (typeof v === 'string') {
        if (/label|referenceDescription/i.test(key)) out.push([`${path}.${key}`, v]);
      } else if (key !== 'searchTags') {
        visibleStrings(v, `${path}.${key}`, out);
      }
    }
  }
  return out;
}

describe('画面に出る文言にブランド名がない', () => {
  const strings = [
    ...[...ALL_IDENTITIES, ...ALL_US_IDENTITIES].flatMap((i) => visibleStrings(i, i.id)),
    ...ALL_BUCKETS.flatMap((b) => visibleStrings(b, `bucket:${b.key}`)),
    ...PURE_ADDONS.flatMap((a) => visibleStrings(a, `addon:${a.id}`)),
  ];

  it('文言を集められている', () => {
    expect(strings.length).toBeGreaterThan(1000);
    expect(strings.some(([p]) => p.endsWith('.referenceDescription'))).toBe(true);
  });

  it('ブランド名・商標を含まない', () => {
    expect(strings.filter(([, text]) => BRANDS.test(text))).toEqual([]);
  });
});
