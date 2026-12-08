/**
 * BucketDef.identityGroups (記録シートの見出しに並ぶまとまり。パスタ / ピザ) の整合。
 * ボタンに入っている食品が、どのまとまりにも入らないと記録シートから選べなくなる。
 */
import { ALL_BUCKETS, buildRegistry } from '@/constants/identity';
import type { AppLocale } from '@/types/locale';

describe('identityGroups', () => {
  const grouped = ALL_BUCKETS.filter((b) => b.identityGroups);

  it('まとまりを持つボタンがある (パスタ・ピザ)', () => {
    expect(grouped.map((b) => b.key).sort()).toEqual(['pasta', 'pizza_pasta']);
  });

  it.each(grouped.map((b) => [b.key, b] as const))('%s: ボタンの食品はちょうど1つのまとまりに入る', (_key, bucket) => {
    const locale: AppLocale = bucket.locale ?? 'ja';
    const inBucket = (buildRegistry(locale).byBucket[bucket.key] ?? []).map((i) => i.id).sort();
    const listed = bucket.identityGroups!.flatMap((g) => g.identityIds);
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual(inBucket);
  });
});
