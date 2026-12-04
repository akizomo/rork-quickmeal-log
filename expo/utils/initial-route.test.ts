import { decideInitialRoute } from './initial-route';
import { defaultSettings } from '@/constants/nutrition-data';
import { INTRO_VERSION, ONBOARDING_FLOW_VERSION } from '@/constants/onboarding';
import type { AppSettings } from '@/types/nutrition';

const make = (overrides: Partial<AppSettings> = {}): AppSettings => ({
  ...defaultSettings,
  introSeenVersion: 0,
  onboardingCompleted: false,
  subscriptionStatus: 'none',
  paywallSeenAtISO: null,
  // v1.7+: ヘルス連携誘導は既存テストの "home へ" 期待を維持するため
  // デフォルトで "表示済み" 扱いにする。新規テストで明示的に null にする。
  healthConnectSeenAtISO: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

describe('decideInitialRoute', () => {
  it('新規ユーザーは intro へ', () => {
    expect(decideInitialRoute(make())).toBe('intro');
  });

  it('intro 完了 → onboarding 未了 は onboarding へ', () => {
    expect(decideInitialRoute(make({ introSeenVersion: INTRO_VERSION }))).toBe('onboarding');
  });

  it('onboarding 完了 + paywall 未表示 + 未課金 は paywall へ', () => {
    expect(
      decideInitialRoute(
        make({ introSeenVersion: INTRO_VERSION, onboardingCompleted: true })
      )
    ).toBe('paywall');
  });

  it('onboarding 完了 + 課金中 は home へ', () => {
    expect(
      decideInitialRoute(
        make({
          introSeenVersion: INTRO_VERSION,
          onboardingCompleted: true,
          subscriptionStatus: 'active',
        })
      )
    ).toBe('home');
  });

  it('onboarding 完了 + trial 中 は home へ', () => {
    expect(
      decideInitialRoute(
        make({
          introSeenVersion: INTRO_VERSION,
          onboardingCompleted: true,
          subscriptionStatus: 'trialing',
        })
      )
    ).toBe('home');
  });

  it('onboarding 完了 + paywall 表示済みだが未課金 は paywall へ (強制課金型)', () => {
    // paywallSeenAtISO はルーティングに影響しない。subscriptionStatus が判断基準。
    expect(
      decideInitialRoute(
        make({
          introSeenVersion: INTRO_VERSION,
          onboardingCompleted: true,
          paywallSeenAtISO: new Date().toISOString(),
          subscriptionStatus: 'none',
        })
      )
    ).toBe('paywall');
  });

  it('onboarding 完了 + paywall 表示済み + 課金済み は home へ', () => {
    expect(
      decideInitialRoute(
        make({
          introSeenVersion: INTRO_VERSION,
          onboardingCompleted: true,
          paywallSeenAtISO: new Date().toISOString(),
          subscriptionStatus: 'trialing',
        })
      )
    ).toBe('home');
  });

  // ★ コア修正: 既存ユーザーは INTRO_VERSION bump で巻き込まれない
  it('onboarding 完了済みユーザーは古い introSeenVersion でも intro を見ない', () => {
    expect(
      decideInitialRoute(
        make({
          introSeenVersion: 1,
          onboardingCompleted: true,
          subscriptionStatus: 'active',
        })
      )
    ).toBe('home');

    expect(
      decideInitialRoute(
        make({
          introSeenVersion: 0,
          onboardingCompleted: true,
          subscriptionStatus: 'active',
        })
      )
    ).toBe('home');
  });

  it('introSeenVersion が古くても onboarding 未了なら intro へ (新規ユーザー扱い)', () => {
    expect(
      decideInitialRoute(make({ introSeenVersion: 1, onboardingCompleted: false }))
    ).toBe('intro');
  });

  describe('旧フローで登録を終えた人のヘルス連携誘導', () => {
    it('ペイウォール突破直後 (healthConnectSeenAtISO=null) は health-connect へ', () => {
      expect(
        decideInitialRoute(
          make({
            introSeenVersion: INTRO_VERSION,
            onboardingCompleted: true,
            subscriptionStatus: 'trialing',
            healthConnectSeenAtISO: null,
          })
        )
      ).toBe('health-connect');
    });

    it('ヘルス連携誘導を見たユーザーは home へ直行', () => {
      expect(
        decideInitialRoute(
          make({
            introSeenVersion: INTRO_VERSION,
            onboardingCompleted: true,
            subscriptionStatus: 'trialing',
            healthConnectSeenAtISO: new Date().toISOString(),
          })
        )
      ).toBe('home');
    });

    it('未課金なら health-connect 扱いより paywall が優先される', () => {
      expect(
        decideInitialRoute(
          make({
            introSeenVersion: INTRO_VERSION,
            onboardingCompleted: true,
            subscriptionStatus: 'none',
            healthConnectSeenAtISO: null,
          })
        )
      ).toBe('paywall');
    });
  });

  describe('新規ユーザーの順番 (onboarding → health-connect → trial-intro → trial-reminder → paywall → home)', () => {
    const at = '2026-12-03T00:00:00.000Z';
    const fresh = (overrides: Partial<AppSettings> = {}) =>
      make({
        introSeenVersion: INTRO_VERSION,
        onboardingCompleted: true,
        onboardingFlowVersion: ONBOARDING_FLOW_VERSION,
        healthConnectSeenAtISO: null,
        ...overrides,
      });

    it('登録を終えた直後は health-connect へ', () => {
      expect(decideInitialRoute(fresh())).toBe('health-connect');
    });

    it('health-connect を通ったら trial-intro へ', () => {
      expect(decideInitialRoute(fresh({ healthConnectSeenAtISO: at }))).toBe('trial-intro');
    });

    it('trial-intro を通ったら trial-reminder へ', () => {
      expect(
        decideInitialRoute(fresh({ healthConnectSeenAtISO: at, trialIntroSeenAtISO: at })),
      ).toBe('trial-reminder');
    });

    it('trial-reminder を通ったら paywall へ (再開しても案内を繰り返さない)', () => {
      expect(
        decideInitialRoute(
          fresh({ healthConnectSeenAtISO: at, trialIntroSeenAtISO: at, trialReminderSeenAtISO: at }),
        ),
      ).toBe('paywall');
    });

    it('購入後は home へ', () => {
      expect(
        decideInitialRoute(
          fresh({
            healthConnectSeenAtISO: at,
            trialIntroSeenAtISO: at,
            trialReminderSeenAtISO: at,
            paywallSeenAtISO: at,
            subscriptionStatus: 'trialing',
          }),
        ),
      ).toBe('home');
    });

    it('購読が切れた人は案内を飛ばして paywall へ', () => {
      expect(
        decideInitialRoute(fresh({ paywallSeenAtISO: at, subscriptionStatus: 'expired' })),
      ).toBe('paywall');
    });

    it('旧フローで登録を終えた未課金の人は、案内を通らず paywall のまま', () => {
      expect(
        decideInitialRoute(fresh({ onboardingFlowVersion: null })),
      ).toBe('paywall');
    });
  });
});
