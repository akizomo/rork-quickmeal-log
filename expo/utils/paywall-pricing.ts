/** ペイウォールに出す値の計算 (PRD §6.1)。画面から切り離して単体テストする。 */
import { TRIAL_NOTIFY_DAYS_BEFORE_END } from '@/constants/onboarding';

/** 小数を持たない通貨 */
const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX', 'PYG', 'XAF', 'XOF', 'RWF']);

/**
 * 年額を 365 で割った1日あたりの金額。実際より安く見せ過ぎないための丸め規則は「通貨の最小単位で端数切り捨て」。
 * 最小単位に満たない・値が不正なときは null (表示しない)。
 */
export function dailyPriceAmount(annualPrice: number, currencyCode: string): { amount: number; digits: number } | null {
  if (!Number.isFinite(annualPrice) || annualPrice <= 0) return null;
  const digits = ZERO_DECIMAL.has(currencyCode) ? 0 : 2;
  const unit = 10 ** digits;
  // 1e-9 は浮動小数の誤差で1単位下がるのを防ぐ (例: 3.65 / 365 * 100 = 0.9999…)
  const amount = Math.floor((annualPrice / 365) * unit + 1e-9) / unit;
  return amount > 0 ? { amount, digits } : null;
}

export function formatDailyPrice(annualPrice: number, currencyCode: string, locale: string): string | null {
  const daily = dailyPriceAmount(annualPrice, currencyCode);
  if (!daily) return null;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: daily.digits,
      maximumFractionDigits: daily.digits,
    }).format(daily.amount);
  } catch {
    return null;
  }
}

/**
 * 無料期間のタイムライン。「n日目」は無料期間の日数から決める (7日なら 5日目にお知らせ、7日目に課金開始)。
 * お知らせの日は通知の予約 (utils/trial-notifications.ts) と同じ「終了の2日前」。短すぎる期間では出さない。
 */
export function trialTimelineDays(trialDays: number): { notifyDay: number | null; chargeDay: number } | null {
  if (trialDays <= 0) return null;
  const notifyDay = trialDays - TRIAL_NOTIFY_DAYS_BEFORE_END;
  return { notifyDay: notifyDay >= 1 ? notifyDay : null, chargeDay: trialDays };
}
