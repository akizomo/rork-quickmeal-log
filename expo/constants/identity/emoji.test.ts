import { buildRegistry } from '@/constants/identity';
import { IDENTITY_EMOJI } from '@/constants/identity/emoji';

describe('IDENTITY_EMOJI', () => {
  it.each(['ja', 'en-US'] as const)('記録シートに並ぶ食品すべてに絵文字がある (%s)', (region) => {
    const registry = buildRegistry(region);
    const missing = registry.buckets
      .flatMap((b) => registry.byBucket[b.key] ?? [])
      .map((i) => i.id)
      .filter((id) => !IDENTITY_EMOJI[id]);
    expect(missing).toEqual([]);
  });
});
