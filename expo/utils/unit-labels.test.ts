import { getUnitLabel, joinAmount } from './unit-labels';

describe('単位の表示 (IA spec §1.6.4)', () => {
  it('英語の数える単位は単数・複数を出し分け、数字と空ける', () => {
    expect(joinAmount(1, getUnitLabel('piece', 'en-US', 1), 'piece', 'en-US')).toBe('1 piece');
    expect(joinAmount(2, getUnitLabel('piece', 'en-US', 2), 'piece', 'en-US')).toBe('2 pieces');
    expect(joinAmount(1, getUnitLabel('slice', 'en-US', 1), 'slice', 'en-US')).toBe('1 slice');
    expect(joinAmount(2, getUnitLabel('slice', 'en-US', 2), 'slice', 'en-US')).toBe('2 slices');
  });

  it('g / ml と日本語は詰めたまま', () => {
    expect(joinAmount(100, getUnitLabel('g', 'en-US', 100), 'g', 'en-US')).toBe('100g');
    expect(joinAmount(2, getUnitLabel('piece', 'ja', 2), 'piece', 'ja')).toBe('2個');
  });
});
