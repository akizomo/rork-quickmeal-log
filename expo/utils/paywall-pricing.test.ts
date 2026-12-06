import { dailyPriceAmount, formatDailyPrice, trialTimelineDays } from './paywall-pricing';

describe('dailyPriceAmount', () => {
  it('円は整数に切り捨てる (¥3,000 / 365 = 8.2…)', () => {
    expect(dailyPriceAmount(3000, 'JPY')).toEqual({ amount: 8, digits: 0 });
    expect(dailyPriceAmount(3285, 'JPY')).toEqual({ amount: 9, digits: 0 });
  });
  it('ドルはセントで切り捨てる', () => {
    expect(dailyPriceAmount(29.99, 'USD')).toEqual({ amount: 0.08, digits: 2 });
    expect(dailyPriceAmount(3.65, 'USD')).toEqual({ amount: 0.01, digits: 2 });
  });
  it('最小単位に満たない・不正な値は出さない', () => {
    expect(dailyPriceAmount(1, 'USD')).toBeNull();
    expect(dailyPriceAmount(0, 'JPY')).toBeNull();
    expect(dailyPriceAmount(Number.NaN, 'JPY')).toBeNull();
  });
  it('通貨記号を付けて整える', () => {
    expect(formatDailyPrice(3000, 'JPY', 'ja-JP')).toMatch(/[¥￥]8$/);
    expect(formatDailyPrice(29.99, 'USD', 'en-US')).toBe('$0.08');
  });
});

describe('trialTimelineDays', () => {
  it('7日なら 5日目にお知らせ、7日目に課金開始', () => {
    expect(trialTimelineDays(7)).toEqual({ notifyDay: 5, chargeDay: 7 });
  });
  it('日数に合わせて変わる', () => {
    expect(trialTimelineDays(30)).toEqual({ notifyDay: 28, chargeDay: 30 });
    expect(trialTimelineDays(2)).toEqual({ notifyDay: null, chargeDay: 2 });
  });
  it('無料期間が無ければ出さない', () => {
    expect(trialTimelineDays(0)).toBeNull();
  });
});
