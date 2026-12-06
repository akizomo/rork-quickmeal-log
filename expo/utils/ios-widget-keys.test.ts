import { buildRegistry, getIdentity } from '@/constants/identity';
import type { QuickLogHistoryMap } from '@/types/quick-log';
import { buildIosWidgetKeys } from './ios-widget-keys';
import { resolveWidgetEntryIdentityId } from './widget-entry';

const registry = buildRegistry('ja', 'ja');
const nowISO = '2026-12-02T09:00:00.000Z';

function historyOf(ids: string[], times = 1): QuickLogHistoryMap {
  const map: QuickLogHistoryMap = {};
  ids.forEach((id, i) => {
    const identity = getIdentity(id)!;
    map[identity.primaryHome.bucket] = [
      ...(map[identity.primaryHome.bucket] ?? []),
      ...Array.from({ length: times }, (_, k) => ({
        categoryKey: identity.primaryHome.bucket,
        subcategoryKey: id,
        amountValue: 1,
        amountUnit: 'serving' as never,
        // 先に並べたものほど新しい (= 上位)
        loggedAtISO: new Date(Date.parse(nowISO) - (i * 10 + k) * 60_000).toISOString(),
      })),
    ];
  });
  return map;
}

describe('buildIosWidgetKeys', () => {
  it('履歴が無いときは、ホームの食材タブのキー (1タップで記録できるもの) を9つ並べる', () => {
    const keys = buildIosWidgetKeys('favorites', undefined, { registry, nowISO });
    const expected = registry.buckets.filter((b) => b.tab === 'ingredient').slice(0, 9);
    expect(keys.map((k) => k.id)).toEqual(expected.map((b) => b.key));
    expect(keys.map((k) => k.name)).toEqual(expected.map((b) => b.label));
  });

  it('⭐️ が出る人は、ピン留め → 自動の順で先に並び、足りないぶんを食材タブで埋める (同じ食品は二度出さない)', () => {
    const history = historyOf(['egg', 'natto'], 3);
    const keys = buildIosWidgetKeys('favorites', history, { registry, pins: ['banana'], nowISO });
    expect(keys.slice(0, 3).map((k) => k.id)).toEqual(['banana', 'egg', 'natto']);
    expect(keys).toHaveLength(9);
    // 食材タブで埋めたキーの記録先は、⭐️ の食品と重ならない
    const resolved = keys.map((k) => resolveWidgetEntryIdentityId(k.id, registry.byBucket));
    expect(new Set(resolved).size).toBe(resolved.length);
  });

  it('「表示しない」にした食品は ⭐️ の並びに入れない (食材タブのキーとしては、ホームと同じく残る)', () => {
    const history = historyOf(['egg', 'natto'], 3);
    const keys = buildIosWidgetKeys('favorites', history, { registry, hidden: ['egg'], nowISO });
    expect(keys[0].id).toBe('natto');
    expect(keys.filter((k) => k.id === 'egg')).toHaveLength(1); // 卵のバケットのキー
  });

  it('「食材」を選ぶと、履歴・ピン留めに関わらずホームの食材9ボタンになる', () => {
    const history = historyOf(['egg', 'natto'], 3);
    const keys = buildIosWidgetKeys('ingredients', history, { registry, pins: ['banana'], nowISO });
    const expected = registry.buckets.filter((b) => b.tab === 'ingredient').slice(0, 9);
    expect(keys.map((k) => k.id)).toEqual(expected.map((b) => b.key));
    expect(keys).toHaveLength(9);
  });

  it('1タップで記録しないバケット (おやつ甘飲) は、押すとアプリが開くキーになる', () => {
    const keys = buildIosWidgetKeys('ingredients', undefined, { registry, nowISO });
    const opens = keys.filter((k) => k.opensApp);
    expect(opens.map((k) => k.id)).toEqual(['snack_drink']);
    // 他のキーは記録できる (opensApp ではない) ので、記録先に解決できる
    for (const k of keys.filter((x) => !x.opensApp)) expect(resolveWidgetEntryIdentityId(k.id, registry.byBucket)).not.toBeNull();
  });

  it('どのキーも記録先の Identity に解決できる', () => {
    const keys = buildIosWidgetKeys('favorites', historyOf(['egg'], 6), { registry, nowISO });
    for (const k of keys.filter((x) => !x.opensApp)) expect(resolveWidgetEntryIdentityId(k.id, registry.byBucket)).not.toBeNull();
  });
});
