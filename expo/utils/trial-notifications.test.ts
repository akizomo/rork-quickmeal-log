import { planTrialReminder, scheduleTrialExpiryNotification } from './trial-notifications';

const mockSchedule = jest.fn(async (_request: unknown) => 'id');

jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  AndroidImportance: { DEFAULT: 5 },
  setNotificationChannelAsync: jest.fn(async () => null),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: (request: unknown) => mockSchedule(request),
}));
jest.mock('@/utils/analytics', () => ({ track: jest.fn() }));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

const DAY = 24 * 60 * 60 * 1000;

describe('scheduleTrialExpiryNotification', () => {
  beforeEach(() => mockSchedule.mockClear());

  it('終了の2日前に、日時指定 (type: date) で予約する', async () => {
    const start = new Date(Date.now() + 1000);
    await scheduleTrialExpiryNotification(start.toISOString(), 7, 'ja');
    expect(mockSchedule).toHaveBeenCalledTimes(1);
    // type が無いとライブラリが例外を投げ、通知は予約されない
    expect(mockSchedule.mock.calls[0][0]).toMatchObject({
      trigger: { type: 'date', date: new Date(start.getTime() + 5 * DAY) },
      content: { title: expect.any(String), body: expect.stringContaining('App Store') },
    });
  });

  it('知らせる時刻を過ぎていたら予約しない', async () => {
    await scheduleTrialExpiryNotification(new Date(Date.now() - 6 * DAY).toISOString(), 7, 'ja');
    expect(mockSchedule).not.toHaveBeenCalled();
  });
});

describe('planTrialReminder', () => {
  const end = '2026-12-11T00:00:00.000Z';
  const trial = { periodType: 'TRIAL', willRenew: true, expirationDate: end };

  it('無料期間中で更新予定なら、ストアの終了日で予約する', () => {
    expect(planTrialReminder(trial, false)).toEqual({ action: 'schedule', trialEndsAtISO: end });
    expect(planTrialReminder({ ...trial, periodType: 'INTRO' }, false).action).toBe('schedule');
  });
  it('解約した (更新しない) なら取り消す', () => {
    expect(planTrialReminder({ ...trial, willRenew: false }, false)).toEqual({ action: 'cancel' });
  });
  it('有料に切り替わった・失効したなら取り消す', () => {
    expect(planTrialReminder({ ...trial, periodType: 'NORMAL' }, false)).toEqual({ action: 'cancel' });
    expect(planTrialReminder(null, true)).toEqual({ action: 'cancel' });
  });
  it('情報が無いだけ・終了日が無いときは触らない', () => {
    expect(planTrialReminder(null, false)).toEqual({ action: 'keep' });
    expect(planTrialReminder({ ...trial, expirationDate: null }, false)).toEqual({ action: 'keep' });
  });
});
