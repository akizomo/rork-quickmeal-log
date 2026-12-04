/**
 * Trial expiry local notification utility.
 *
 * 7日間トライアル終了の48時間前 (= 開始から5日後) にローカル通知を1回発火する。
 * 文言は中立トーンで「だまし討ち感」を回避 (PRD §6.1 準拠)。
 *
 * 設計判断:
 *   - expo-notifications を使用 (要 `bun add expo-notifications`)。
 *     未インストール環境でも TS / runtime ともに壊れないよう、dynamic require
 *     で参照し、無ければ no-op になる。
 *   - 通知許諾はペイウォールの前の案内 (/trial-reminder) で取得し、予約は購入成功時に行う (PRD §6.1)。
 *   - schedule ID は固定 (`hachibu_trial_expiry`) — 既存通知を上書きする想定。
 *   - subscriptionStatus が active/cancelled に変わった時はキャンセル必要 (呼び出し側で対応)。
 *
 * 現状: expo-notifications 未インストール時は console.log のみで no-op。
 * 後追いタスク: `bun add expo-notifications` 実行 + Android 通知チャネル設定。
 */

import { TRIAL_NOTIFY_DAYS_BEFORE_END } from '@/constants/onboarding';
import { track } from '@/utils/analytics';
import { Platform } from 'react-native';

const TRIAL_NOTIFY_SCHEDULE_ID = 'hachibu_trial_expiry';
const TRIAL_NOTIFY_CHANNEL_ID = 'trial_expiry';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * expo-notifications の動的読み込み。
 * 未インストール時は null を返し、呼び出し側は安全に no-op になる。
 *
 * 戻り値はライブラリ本体の型にする。以前は手書きの型で受けていて、予約の指定に `type` が
 * 抜けていても型チェックを通り、実行時の例外を握りつぶして**一度も予約されていなかった** (2026-12-04)。
 */
function loadNotificationsModule(): typeof import('expo-notifications') | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications') as typeof import('expo-notifications');
  } catch {
    return null;
  }
}

/**
 * アプリを開いている最中に届いた通知も表示する。指定しないと iOS は前面では何も出さない。
 * 起動時に一度だけ呼ぶ (app/_layout.tsx)。
 */
export function installNotificationHandler(): void {
  loadNotificationsModule()?.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/**
 * 通知許可の現在の状態。ダイアログを出す前に「まだ聞いていないか」を判定するのに使う
 * (許可前の説明は undetermined のときだけ出す)。モジュールが無い / 取得失敗は 'unavailable'。
 */
export async function getTrialNotificationPermissionStatus(): Promise<
  'granted' | 'denied' | 'undetermined' | 'unavailable'
> {
  const N = loadNotificationsModule();
  if (!N) return 'unavailable';
  try {
    const p = await N.getPermissionsAsync();
    if (p.granted || p.status === 'granted') return 'granted';
    if (p.status === 'denied') return 'denied';
    return 'undetermined';
  } catch {
    return 'unavailable';
  }
}

/**
 * 通知許諾を要求する。許諾されれば true。
 * iOS では provisional 許諾も true 扱い。
 */
export async function requestTrialNotificationPermission(lang: 'ja' | 'en-US' = 'ja'): Promise<boolean> {
  const N = loadNotificationsModule();
  if (!N) {
    console.log('[trial-notify] expo-notifications not installed; skipping permission request');
    return false;
  }
  try {
    const existing = await N.getPermissionsAsync();
    if (existing.granted || existing.status === 'granted') return true;
    // Android 13 以降は、通知チャネルが1つも無いと許可ダイアログが出ない
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync(TRIAL_NOTIFY_CHANNEL_ID, {
        name: (NOTIFY_CONTENT[lang] ?? NOTIFY_CONTENT.ja).channelName,
        importance: N.AndroidImportance.DEFAULT,
      }).catch(() => undefined);
    }
    const result = await N.requestPermissionsAsync();
    const granted = result.granted || result.status === 'granted';
    track('notification_permission_result', { result: granted ? 'granted' : 'denied' });
    return granted;
  } catch (e) {
    console.log('[trial-notify] permission request failed', e);
    return false;
  }
}

// i18n-ignore-start: NOTIFY_CONTENT is a locale data table — JA strings are the JA locale, not hardcoded UI text.
const NOTIFY_CONTENT: Record<string, { channelName: string; title: string; body: string }> = {
  ja: {
    channelName: 'トライアル終了のお知らせ',
    title: 'Hachibu 無料期間はあと2日',
    body: '続ける場合は、そのままで大丈夫です。解約は{{deadline}}、{{store}} のサブスクリプション設定から。解約済みなら何も要りません。',
  },
  'en-US': {
    channelName: 'Trial Expiry',
    title: 'Hachibu: 2 days of free trial left',
    body: 'To continue, do nothing. To stop, cancel {{deadline}} in your {{store}} subscription settings. Already cancelled? You are all set.',
  },
};
const DEADLINE = {
  ja: { ios: '終了の24時間前までに', android: '終了の前に' },
  'en-US': { ios: 'at least 24 hours before it ends', android: 'before it ends' },
} as const;
// i18n-ignore-end

/**
 * 購入の直後に、開始時刻と日数から終了前の通知を予約する。
 * そのあとはストアの終了日で予約し直す (syncTrialExpiryNotification)。
 */
export async function scheduleTrialExpiryNotification(
  trialStartedAtISO: string,
  trialDays = 7,
  lang: 'ja' | 'en-US' = 'ja'
): Promise<void> {
  const end = new Date(new Date(trialStartedAtISO).getTime() + trialDays * DAY_MS);
  await scheduleBeforeTrialEnd(end, lang);
}

/**
 * 終了の2日前にローカル通知を予約する。既存の予約があれば置き換える。
 */
async function scheduleBeforeTrialEnd(trialEndsAt: Date, lang: 'ja' | 'en-US'): Promise<void> {
  const N = loadNotificationsModule();
  if (!N) {
    console.log('[trial-notify] expo-notifications not installed; skipping schedule');
    return;
  }
  const fireAt = new Date(trialEndsAt.getTime() - TRIAL_NOTIFY_DAYS_BEFORE_END * DAY_MS);
  // 既に過ぎたタイミングならスケジュールしない
  if (fireAt.getTime() <= Date.now()) {
    console.log('[trial-notify] target time already passed; not scheduling', fireAt.toISOString());
    return;
  }
  const base = NOTIFY_CONTENT[lang] ?? NOTIFY_CONTENT.ja;
  // 解約先のストア名は端末のOSに合わせる (iOS で Google Play と出さない)
  const store = Platform.OS === 'android' ? 'Google Play' : 'App Store';
  // 解約の期限の書き方はペイウォールと同じ (Apple は終了の24時間前までと案内している)
  const deadline = DEADLINE[lang][Platform.OS === 'android' ? 'android' : 'ios'];
  const content = { ...base, body: base.body.replace('{{store}}', store).replace('{{deadline}}', deadline) };
  try {
    // Android: チャネル登録 (初回のみ。既存ならno-op)
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync(TRIAL_NOTIFY_CHANNEL_ID, {
        name: content.channelName,
        importance: N.AndroidImportance.DEFAULT,
      }).catch(() => undefined);
    }
    // 既存通知を念のためキャンセル
    await N.cancelScheduledNotificationAsync(TRIAL_NOTIFY_SCHEDULE_ID).catch(() => undefined);
    // schedule
    await N.scheduleNotificationAsync({
      identifier: TRIAL_NOTIFY_SCHEDULE_ID,
      content: { title: content.title, body: content.body },
      trigger: {
        type: N.SchedulableTriggerInputTypes.DATE,
        date: fireAt,
        channelId: TRIAL_NOTIFY_CHANNEL_ID,
      },
    });
    console.log('[trial-notify] scheduled for', fireAt.toISOString());
  } catch (e) {
    console.log('[trial-notify] schedule failed', e);
  }
}

/** ストア (RevenueCat) の entitlement のうち、通知の判断に使う部分 */
export type TrialEntitlement = { periodType: string; willRenew: boolean; expirationDate: string | null };

export type TrialReminderPlan = { action: 'schedule'; trialEndsAtISO: string } | { action: 'cancel' } | { action: 'keep' };

/**
 * ストアの状態から、終了前の通知をどうするかを決める。
 *
 * 取り消すのは、そうと分かる情報があるときだけ (解約した・有料に切り替わった・失効した)。
 * entitlement が見当たらないだけのときは触らない (購入直後は反映が遅れることがある)。
 */
export function planTrialReminder(active: TrialEntitlement | null, expired: boolean): TrialReminderPlan {
  if (!active) return expired ? { action: 'cancel' } : { action: 'keep' };
  const inTrial = active.periodType === 'TRIAL' || active.periodType === 'INTRO';
  if (!inTrial || !active.willRenew) return { action: 'cancel' };
  return active.expirationDate ? { action: 'schedule', trialEndsAtISO: active.expirationDate } : { action: 'keep' };
}

/**
 * ストアの状態に合わせて予約し直す・取り消す。許可は聞かない (許可されていなければ何もしない)。
 * 解約した人の通知を消せるのは、**解約のあとにアプリを開いたとき**だけ (端末内の通知で、サーバーは無い)。
 */
export async function syncTrialExpiryNotification(plan: TrialReminderPlan, lang: 'ja' | 'en-US'): Promise<void> {
  if (plan.action === 'cancel') return cancelTrialExpiryNotification();
  if (plan.action === 'keep') return;
  if ((await getTrialNotificationPermissionStatus()) !== 'granted') return;
  await scheduleBeforeTrialEnd(new Date(plan.trialEndsAtISO), lang);
}

/**
 * トライアル終了通知をキャンセル (本登録 / 解約 / 復元成功時に呼ぶ)。
 */
export async function cancelTrialExpiryNotification(): Promise<void> {
  const N = loadNotificationsModule();
  if (!N) return;
  try {
    await N.cancelScheduledNotificationAsync(TRIAL_NOTIFY_SCHEDULE_ID);
    console.log('[trial-notify] cancelled');
  } catch (e) {
    console.log('[trial-notify] cancel failed', e);
  }
}

// ---------------------------------------------------------------------------
// Pure helper: trial 残り日数計算 (UI で使用)
// ---------------------------------------------------------------------------

/**
 * トライアル残り日数 (整数、最低0)。
 * trial 開始日から trialDays 日後を期限とし、現在から期限までの残日数 (繰り上げ) を返す。
 *
 * 使用例:
 *   - 0日: 今日終了 / 既に終了
 *   - 1日: 残り1日 (24h以内に切り替わる)
 *   - 7日: 開始直後
 */
export function calcTrialRemainingDays(
  trialStartedAtISO: string | null | undefined,
  trialDays = 7,
  now: Date = new Date()
): number | null {
  if (!trialStartedAtISO) return null;
  const start = new Date(trialStartedAtISO);
  if (Number.isNaN(start.getTime())) return null;
  const expiresAt = new Date(start.getTime() + trialDays * 24 * 60 * 60 * 1000);
  const remainMs = expiresAt.getTime() - now.getTime();
  if (remainMs <= 0) return 0;
  return Math.ceil(remainMs / (24 * 60 * 60 * 1000));
}
