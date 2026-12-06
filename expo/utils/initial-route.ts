import type { AppSettings } from '@/types/nutrition';
import { INTRO_VERSION, ONBOARDING_FLOW_VERSION } from '@/constants/onboarding';

export type InitialRoute =
  | 'home'
  | 'intro'
  | 'onboarding'
  | 'health-connect'
  | 'trial-intro'
  | 'trial-reminder'
  | 'paywall';

/**
 * 起動直後のリダイレクト先を決定する純粋関数。
 *
 * 不変条件:
 *   - onboardingCompleted=true のユーザーは intro を二度と見ない
 *     (INTRO_VERSION が bump されても影響を受けない)
 *   - 新規ユーザーは intro → onboarding → health-connect → trial-intro → trial-reminder
 *     → paywall → home の順で進む (PRD §5)。途中でやめた人は、まだ通っていない最初の画面から再開する
 *   - **強制課金型** (PRD §6.1): 未課金/未トライアルのユーザーは home に到達できない
 *   - RC が 'trialing'/'active' を返す = サブスク登録あり → ペイウォールへ蹴らない。
 *     ローカル時刻ベースで満了に見えても RC の判定を優先する
 *     (RC 遅延でも登録があるユーザーをロックアウトしない)。
 *   - **この流れになる前に登録を終えた人** (onboardingFlowVersion が未設定) の挙動は変えない:
 *     未課金は paywall、課金済みで未表示なら health-connect を一度だけ、ほかは home。
 */
export function decideInitialRoute(settings: AppSettings): InitialRoute {
  const onboardingDone = settings.onboardingCompleted === true;

  // 既存ユーザー (onboarding 完了済み) は intro を絶対に見ない
  if (!onboardingDone) {
    const introSeen = (settings.introSeenVersion ?? 0) >= INTRO_VERSION;
    if (!introSeen) return 'intro';
    return 'onboarding';
  }

  const paid =
    settings.subscriptionStatus === 'active' ||
    settings.subscriptionStatus === 'trialing';
  const currentFlow = (settings.onboardingFlowVersion ?? 0) >= ONBOARDING_FLOW_VERSION;

  if (!paid) {
    // 一度でも課金 (購入・復元) を通った人は、案内を繰り返さずペイウォールへ
    if (!currentFlow || settings.paywallSeenAtISO) return 'paywall';
    if (!settings.healthConnectSeenAtISO) return 'health-connect';
    if (!settings.trialIntroSeenAtISO) return 'trial-intro';
    if (!settings.trialReminderSeenAtISO) return 'trial-reminder';
    return 'paywall';
  }

  if (!settings.healthConnectSeenAtISO) return 'health-connect';

  return 'home';
}
