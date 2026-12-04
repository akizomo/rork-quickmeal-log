import { goalDate, goalTrend } from './goal-plan';

describe('goalTrend', () => {
  it('減る・増える・キープを分ける', () => {
    expect(goalTrend(68, 63.6)).toBe('down');
    expect(goalTrend(60, 62)).toBe('up');
    expect(goalTrend(68, 68)).toBe('keep');
    expect(goalTrend(68, 67.6)).toBe('keep');
  });
});

describe('goalDate', () => {
  it('3か月後の同じ日', () => {
    expect(goalDate(new Date(2026, 11, 3))).toEqual(new Date(2027, 2, 3));
  });
  it('末日をまたぐときは月末にする', () => {
    expect(goalDate(new Date(2026, 10, 30))).toEqual(new Date(2027, 1, 28));
  });
});
