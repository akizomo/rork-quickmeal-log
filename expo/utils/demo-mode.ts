/**
 * demo-mode.ts — 広告用の画面収録 (XCUITest) のためのデモ環境。
 *
 * **DEBUG ビルド (`__DEV__`) で、かつ起動引数が付いているときだけ動く。** 本番ビルドでは
 * `__DEV__` が false なので、このファイルの関数はすべて何もしない (呼び出し側も同じ条件で囲む)。
 *
 * 起動引数 (iOS の `-key value` は NSUserDefaults に入り、RN の `Settings` から読める):
 *   -hachibuDemoSeed  base | review   保存データをデモデータで置き換える
 *       base   … 過去5日分 + 今日の 昼(Burrito Bowl) と 間食(Protein Bar) だけ
 *       review … base + 今日の朝食・夕食 (1日の振り返りを撮る用)
 *   -hachibuDemoClock HH:MM           アプリ内の「いま」をその時刻にそろえる (食事区分が時刻で決まるため)
 *
 * 経緯と撮影手順: marketing/ad-captures/2026-11-10/README.md
 */
import { LogBox, Settings } from 'react-native';

import { getIdentity } from '@/constants/identity';
import { logDraftToFoodLog } from '@/utils/identity-log-bridge';
import { resolveLog } from '@/utils/identity-resolver';
import { formatDateKey } from '@/utils/nutrition';
import { defaultProfile } from '@/constants/nutrition-data';
import { MIGRATIONS } from '@/utils/log-migrations';
import type { AppSettings, FoodLog, MealSlot, UserProfile, WeightEntry } from '@/types/nutrition';

export type DemoSeed = 'base' | 'review';

function readArg(key: string): string | null {
  if (!__DEV__) return null;
  try {
    const v = Settings.get(key) as unknown;
    return typeof v === 'string' && v.length > 0 ? v : null;
  } catch {
    return null;
  }
}

export function demoSeedMode(): DemoSeed | null {
  const v = readArg('hachibuDemoSeed');
  return v === 'base' || v === 'review' ? v : null;
}

/** `-hachibuDemoClock 08:00` のとき、global の Date を「今日のその時刻から進む」ものに差し替える。 */
export function installDemoClock(): void {
  // 撮影中は開発用の警告トースト (Open debugger to view warnings) を出さない
  if (readArg('hachibuDemoSeed')) LogBox.ignoreAllLogs(true);
  const v = readArg('hachibuDemoClock');
  const m = v ? /^(\d{1,2}):(\d{2})$/.exec(v) : null;
  if (!m) return;
  const RealDate = Date;
  const target = new RealDate();
  target.setHours(Number(m[1]), Number(m[2]), 0, 0);
  const offset = target.getTime() - RealDate.now();
  class ShiftedDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(RealDate.now() + offset);
      else super(...(args as [number]));
    }
    static now(): number {
      return RealDate.now() + offset;
    }
  }
  (globalThis as unknown as { Date: DateConstructor }).Date = ShiftedDate as unknown as DateConstructor;
  console.log('[demo-mode] clock shifted to', v);
}

interface SeedMeal {
  slot: MealSlot;
  time: string; // HH:MM
  items: string[]; // Identity id
}

const PAST_DAYS: SeedMeal[][] = [
  // 5日前 … 1日前
  [
    { slot: 'breakfast', time: '07:50', items: ['us_oatmeal', 'us_milk'] },
    { slot: 'lunch', time: '12:20', items: ['us_burrito_bowl'] },
    { slot: 'dinner', time: '19:10', items: ['us_pasta_tomato', 'us_salad_greens'] },
  ],
  [
    { slot: 'breakfast', time: '08:05', items: ['us_egg', 'us_bread'] },
    { slot: 'lunch', time: '12:40', items: ['us_burrito'] },
    { slot: 'snack', time: '15:30', items: ['us_protein_bar'] },
    { slot: 'dinner', time: '19:30', items: ['us_tacos'] },
  ],
  [
    { slot: 'breakfast', time: '07:40', items: ['us_egg', 'us_bread', 'us_milk'] },
    { slot: 'lunch', time: '12:10', items: ['us_burrito_bowl'] },
    { slot: 'dinner', time: '18:50', items: ['us_ground_beef', 'us_rice_cup', 'us_salad_greens'] },
  ],
  [
    { slot: 'breakfast', time: '08:20', items: ['us_oatmeal', 'us_milk'] },
    { slot: 'lunch', time: '12:50', items: ['us_pizza_pepperoni'] },
    { slot: 'snack', time: '15:45', items: ['us_protein_bar'] },
    { slot: 'dinner', time: '19:20', items: ['us_tacos', 'us_salad_greens'] },
  ],
  [
    { slot: 'breakfast', time: '07:55', items: ['us_egg', 'us_bread', 'us_milk'] },
    { slot: 'lunch', time: '12:30', items: ['us_burrito_bowl'] },
    { slot: 'dinner', time: '19:00', items: ['us_pasta_tomato', 'us_salad_greens'] },
  ],
];

const TODAY_BASE: SeedMeal[] = [
  { slot: 'lunch', time: '12:30', items: ['us_burrito_bowl'] },
  { slot: 'snack', time: '15:20', items: ['us_protein_bar'] },
];

const TODAY_REVIEW_EXTRA: SeedMeal[] = [
  { slot: 'breakfast', time: '08:00', items: ['us_egg', 'us_bread', 'us_milk'] },
  { slot: 'dinner', time: '19:00', items: ['us_pizza_pepperoni', 'us_soda'] },
];

function buildLogs(dayOffset: number, meals: SeedMeal[], uiLanguage: 'en-US'): FoodLog[] {
  const out: FoodLog[] = [];
  meals.forEach((meal, mi) => {
    const [hh, mm] = meal.time.split(':').map(Number);
    meal.items.forEach((identityId, ii) => {
      if (!getIdentity(identityId)) {
        console.log('[demo-mode] unknown identity, skipped:', identityId);
        return;
      }
      const d = new Date();
      d.setDate(d.getDate() + dayOffset);
      d.setHours(hh, mm + ii, 0, 0);
      const resolved = resolveLog({ originIdentityId: identityId });
      out.push(
        logDraftToFoodLog(
          resolved,
          {
            id: `demo-${dayOffset}-${mi}-${ii}`,
            date: formatDateKey(d),
            timestamp: d.toISOString(),
            mealSlot: meal.slot,
            wasShortTap: true,
          },
          uiLanguage,
        ),
      );
    });
  });
  return out;
}

export interface DemoPersistedState {
  profile: UserProfile;
  logs: FoodLog[];
  settings: AppSettings;
  weights: WeightEntry[];
  bodyFatEntries: never[];
  exerciseLogs: never[];
  dailyActivities: never[];
}

/** デモ用の保存データ一式。`base` はデフォルト設定を上書きするパッチとして settings を返す。 */
export function buildDemoState(mode: DemoSeed, baseSettings: AppSettings): DemoPersistedState {
  const nowISO = new Date().toISOString();
  const logs: FoodLog[] = [];
  PAST_DAYS.forEach((meals, i) => logs.push(...buildLogs(i - 5, meals, 'en-US')));
  logs.push(...buildLogs(0, mode === 'review' ? [...TODAY_REVIEW_EXTRA, ...TODAY_BASE] : TODAY_BASE, 'en-US'));

  const weights: WeightEntry[] = [74.0, 73.6, 73.4, 73.1, 72.8].map((w, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (28 - i * 7));
    return { id: `demo-w-${i}`, date: formatDateKey(d), weightKg: w, createdAt: d.toISOString(), source: 'manual' };
  });

  const profile: UserProfile = {
    ...defaultProfile,
    name: 'You',
    heightCm: 175,
    currentWeightKg: 72.8,
    targetWeightKg: 68,
    goalType: 'balanced',
    targetCalories: 2200,
    targetProtein: 120,
    targetFat: 70,
    targetCarbs: 270,
    ageYears: 32,
    biologicalBasis: 'male_basis',
    goalDirection: 'lose',
    activityLevel: 2,
    paceLevel: 'standard',
    currentBodyType9: { fat: 1, muscle: 1 },
    targetBodyType9: { fat: 0, muscle: 1 },
    createdAt: nowISO,
    updatedAt: nowISO,
  };

  // ホームの上に出るバナー (収支の提案・先週の振り返り) は、広告の画面では邪魔なので閉じた状態にする。
  const lastMonday = new Date();
  lastMonday.setDate(lastMonday.getDate() - ((lastMonday.getDay() + 6) % 7) - 7);

  const settings: AppSettings = {
    ...baseSettings,
    kcalCarryoverDismissedDate: formatDateKey(new Date()),
    weeklyRecapDismissedWeekKey: formatDateKey(lastMonday),
    // 広告の画面は常にライト (OS がダークでも崩れないよう固定する)
    themePreference: 'light',
    uiLanguage: 'en-US',
    foodRegion: 'en-US',
    unitSystem: 'imperial',
    onboardingCompleted: true,
    onboardingStep: 99,
    introSeenVersion: 99,
    onboardingCompletedAtISO: nowISO,
    paywallSeenAtISO: nowISO,
    healthConnectSeenAtISO: nowISO,
    pinNoticeSeenAtISO: nowISO,
    subscriptionStatus: 'active',
    iaSchemaVersion: 2,
    appliedMigrations: MIGRATIONS.map((m) => m.id),
    frequentPins: [
      'us_egg',
      'us_bread',
      'us_milk',
      'us_pizza_pepperoni',
      'us_soda',
      'us_burrito_bowl',
      'us_protein_bar',
    ],
    tabUsageCounts: { ingredient: 3, dish: 3, frequent: 20 },
    currentDefaultTab: 'frequent',
  };

  return { profile, logs, settings, weights, bodyFatEntries: [], exerciseLogs: [], dailyActivities: [] };
}
