import AsyncStorage from '@react-native-async-storage/async-storage';
import createContextHook from '@nkzw/create-context-hook';
import { useMutation, useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { getLocales } from 'expo-localization';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { defaultBodyFatEntries, defaultProfile, defaultSettings, defaultWeightEntries } from '@/constants/nutrition-data';
import type { CustomerInfo } from 'react-native-purchases';

import { AppSettings, BodyFatEntry, DailyActivitySummary, ExerciseLog, FoodLog, LogMode, SubscriptionStatus, UserProfile, WeightEntry } from '@/types/nutrition';
import type { DiagnosticsData } from '@/types/diagnostics';
import { ENTITLEMENT_ID } from '@/constants/iap';
import { addCustomerInfoListener, getCustomerInfo, refreshCustomerInfo, restorePurchases as iapRestore } from '@/utils/iap';
import { QuickLogHistoryMap, QuickLogSelection, QuickLogTabKey } from '@/types/quick-log';
import { formatDateKey, generateId, getDefaultModeByTime, getMealSlot, sumToday } from '@/utils/nutrition';
import { adjustedTargetKcal, calcBaselineActiveKcal, calcExerciseGrossKcal, calcExerciseNetKcal, EXERCISE_TYPES, stepsToActiveKcal } from '@/utils/goals';
import { computeWeeklyBalance, isWeeklyBalanceWorthProposing } from '@/utils/weekly-balance';
import { getWeekRange, isSameDay } from '@/utils/history';
import { castHistoryMap, deriveDefaultTab, rankFrequentSelections, recordSelection, recordTabUsage } from '@/utils/quick-log-history';
import type { MyFood } from '@/types/my-food';
import { castMyFoods, castSearchRecents, myFoodAmountLabel, myFoodBaseMacro, myFoodMacro, pushSearchRecent, touchMyFood } from '@/utils/my-foods';
import { DIRECT_INPUT_CATEGORY_KEY } from '@/utils/log-edit-route';
import { addHidden, castIdList, movePin, movePinTo, pruneMyFoodPins, removeHidden, setPinned, type FrequentSource } from '@/utils/frequent-pins';
import {
  bumpDiagnosticCounter,
  castDiagnostics,
  type DiagnosticCounterKey,
  editSearchMiss,
  recordSearchMiss,
  removeSearchMiss,
} from '@/utils/diagnostics';
import { beginSpan } from '@/utils/perf';
import { track } from '@/utils/analytics';
import type { MealLogSource } from '@/types/analytics';
import { isDeletedHealthWorkout, pruneDeletedHealthWorkouts, toDeletedHealthWorkout } from '@/utils/health-sync/deleted-workouts';
import { widgetUpdateKcal, widgetDrainPendingQueue, widgetUpdateCategories, widgetUpdateUiLanguage } from '@/utils/widget-bridge';
import { resolveLog, ResolveResult } from '@/utils/identity-resolver';
import { logDraftToFoodLog } from '@/utils/identity-log-bridge';
import { buildRegistry, getBucketDef, getIdentity } from '@/constants/identity';
import { resolveWidgetEntryIdentityId } from '@/utils/widget-entry';
import { ONBOARDING_FLOW_VERSION } from '@/constants/onboarding';
import { planTrialReminder, syncTrialExpiryNotification } from '@/utils/trial-notifications';
import { iosWidgetDrainPending, iosWidgetSyncState, toWidgetMacro } from '@/utils/ios-widget';
import { parseWidgetLogLink } from '@/utils/widget-link';
import { buildIosWidgetKeys } from '@/utils/ios-widget-keys';
import { lookupLegacyIdentity } from '@/constants/identity/migration-map';
import { applyDataMigrations, MIGRATIONS } from '@/utils/log-migrations';
import { freshInstallSettings, resolveLocaleDefaults } from '@/utils/locale-defaults';
import { loadPersistedState } from '@/utils/load-persisted-state';
import { buildDemoState, demoSeedMode } from '@/utils/demo-mode';
import type { BucketKey } from '@/types/identity';

export const MAX_PAST_LOGGING_DAYS = 7;

/** Bump when LEGACY_TO_IDENTITY_MAP changes and we want to re-run backfill.
 *  Aligned with docs/IA-identity-spec.md §7.2 (target schema version = 2). */
const IA_SCHEMA_VERSION = 2;

// ウィジェットカテゴリの fallback kcal（Kotlin defaultCategories と同値）
const WIDGET_FALLBACK_KCAL: Record<string, number> = {
  staple: 252, lean_protein: 114, egg: 76, fatty_protein: 235,
  dairy_soy: 57, veggies: 30, fruit: 86, added_fat: 111, snack_drink: 130,
};

/**
 * Opportunistic backfill: walk legacy logs and add `identityId` /
 * `originIdentityId` when we have a known mapping. Old fields stay intact
 * for backward compatibility (per "旧キーはそのまま残す" decision).
 * Returns a new array only if anything actually changed.
 */
function backfillIdentityIds(logs: FoodLog[]): { logs: FoodLog[]; changed: boolean } {
  let changed = false;
  const next = logs.map((log) => {
    if (log.identityId) return log;
    const newId = lookupLegacyIdentity(log.categoryKey, log.subTypeKey);
    if (!newId) return log;
    changed = true;
    return { ...log, identityId: newId, originIdentityId: log.originIdentityId ?? newId };
  });
  return { logs: changed ? next : logs, changed };
}

const noop = () => undefined;

interface PersistedState {
  profile: UserProfile;
  logs: FoodLog[];
  settings: AppSettings;
  weights: WeightEntry[];
  bodyFatEntries: BodyFatEntry[];
  exerciseLogs: ExerciseLog[];
  /** v1.7+: Health 由来の日次活動サマリ (歩数 + アクティブエネ) */
  dailyActivities?: DailyActivitySummary[];
}

interface FeedbackState {
  id: string;
  label: string;
  macro: FoodLog['macro'];
}

interface UndoState {
  log: FoodLog;
  expiresAt: number;
  kind: 'add' | 'delete';
}

export const STORAGE_KEY = 'quiet-nutrition-state-v1';

const defaultPersistedState: PersistedState = {
  profile: defaultProfile,
  logs: [],
  settings: defaultSettings,
  weights: defaultWeightEntries,
  bodyFatEntries: defaultBodyFatEntries,
  exerciseLogs: [],
  dailyActivities: [],
};

function migrateSettings(raw: Partial<AppSettings> | undefined): AppSettings {
  const base = { ...defaultSettings, ...(raw ?? {}) };
  const { uiLanguage, foodRegion, unitSystem } = resolveLocaleDefaults(raw, getLocales()[0]);
  return {
    ...base,
    uiLanguage,
    foodRegion,
    unitSystem,
    mealStyleBySlot: { ...defaultSettings.mealStyleBySlot!, ...(raw?.mealStyleBySlot ?? {}) },
    favoriteItemIds: raw?.favoriteItemIds ?? [],
    introSeenVersion: raw?.introSeenVersion ?? 0,
    onboardingCompleted: raw?.onboardingCompleted ?? false,
    onboardingStep: raw?.onboardingStep ?? 0,
    portionTendency: raw?.portionTendency ?? 'normal',
    trialStartedAtISO: raw?.trialStartedAtISO ?? null,
    trialEndsAtISO: raw?.trialEndsAtISO ?? null,
    subscriptionStatus: raw?.subscriptionStatus ?? 'none',
    onboardingCompletedAtISO: raw?.onboardingCompletedAtISO ?? null,
    paywallSeenAtISO: raw?.paywallSeenAtISO ?? null,
    healthConnectSeenAtISO: raw?.healthConnectSeenAtISO ?? null,
    onboardingFlowVersion: raw?.onboardingFlowVersion ?? null,
    trialIntroSeenAtISO: raw?.trialIntroSeenAtISO ?? null,
    trialReminderSeenAtISO: raw?.trialReminderSeenAtISO ?? null,
    homeTourPending: raw?.homeTourPending ?? false,
    lastHealthSyncAtISO: raw?.lastHealthSyncAtISO ?? null,
    quickLogHistory: castHistoryMap(raw?.quickLogHistory),
    tabUsageCounts: raw?.tabUsageCounts ?? { ingredient: 0, dish: 0, frequent: 0 },
    currentDefaultTab: raw?.currentDefaultTab,
    frequentPins: castIdList(raw?.frequentPins),
    frequentHidden: castIdList(raw?.frequentHidden),
    pinNoticeSeenAtISO: raw?.pinNoticeSeenAtISO ?? null,
    myFoods: castMyFoods(raw?.myFoods),
    searchRecents: castSearchRecents(raw?.searchRecents),
    diagnostics: castDiagnostics(raw?.diagnostics),
  };
}

function migrateProfile(raw: Partial<UserProfile> | undefined): UserProfile {
  return { ...defaultProfile, ...(raw ?? {}) };
}

function mapCustomerInfoToStatus(info: CustomerInfo): SubscriptionStatus {
  const ent = info.entitlements.active[ENTITLEMENT_ID];
  if (ent) {
    if (ent.periodType === 'TRIAL' || ent.periodType === 'INTRO') return 'trialing';
    return 'active';
  }
  // Active not present — check if previously held entitlement
  const all = info.entitlements.all[ENTITLEMENT_ID];
  if (all && all.expirationDate) return 'expired';
  return 'none';
}

/**
 * 無料期間中なら、ストアが持っている期限 (= 次の課金日) を返す。
 * 7日のお試しオファーでも、オファーコードの1か月・3か月でも同じ値で取れる。
 * 無料期間中でない / 期限が無いときは null。
 */
function trialEndsAtFromCustomerInfo(info: CustomerInfo): string | null {
  const ent = info.entitlements.active[ENTITLEMENT_ID];
  if (!ent || (ent.periodType !== 'TRIAL' && ent.periodType !== 'INTRO')) return null;
  return ent.expirationDate ?? null;
}

export const [AppStateProvider, useAppState] = createContextHook(() => {
  const [profile, setProfile] = useState<UserProfile>(defaultProfile);
  const [logs, setLogs] = useState<FoodLog[]>([]);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [weights, setWeights] = useState<WeightEntry[]>(defaultWeightEntries);
  const [bodyFatEntries, setBodyFatEntries] = useState<BodyFatEntry[]>(defaultBodyFatEntries);
  const [exerciseLogs, setExerciseLogs] = useState<ExerciseLog[]>([]);
  const [dailyActivities, setDailyActivities] = useState<DailyActivitySummary[]>([]);
  // Becomes true only after AsyncStorage data has been fully applied to local state.
  // Must NOT use persistedQuery.isLoading because setSettings() runs in a separate useEffect,
  // meaning isLoading=false but settings is still defaultSettings — causing onboarding/paywall loops.
  const [isHydrated, setIsHydrated] = useState(false);
  const [selectedMode, setSelectedMode] = useState<LogMode>(getDefaultModeByTime());
  // When logging on a past day (within MAX_PAST_LOGGING_DAYS), this is set to that day.
  // null = log to today (default).
  const [loggingDate, setLoggingDate] = useState<Date | null>(null);
  const [identityLogSheet, setIdentityLogSheet] = useState<{
    visible: boolean;
    bucketKey?: BucketKey;
    identityId?: string;
    /** Pre-select this Attribute when opening on identityId (e.g. search result for a specific 種類). */
    attributeKey?: string;
    /** Pre-select this Style when opening on identityId. */
    styleKey?: string;
    /** Pre-fill the amount (insert mode only). Used by Preset search results. */
    initialAmountValue?: number;
    /** Pre-select these Add-ons (insert mode only). Used by Preset search results. */
    initialAddons?: { refId: string; refType: 'identity' | 'addon'; units: number }[];
    /** When set, the sheet edits this existing FoodLog instead of creating new. */
    editingLogId?: string;
    /** Which QuickLogSection tab opened this sheet (for tabUsageCounts tracking). Absent for edits. */
    sourceTab?: QuickLogTabKey;
    /** ⭐️ タブから開いたとき、ピン留め由来か自動由来か (frequent_tap_source の計測用)。 */
    frequentSource?: FrequentSource;
    /** 検索ページから開いた (記録したら検索の「最近」に入れる。PRD §6.5.4)。 */
    viaSearch?: boolean;
    /** 閉じたとき: 新しく記録して閉じたか (app/log-identity.tsx が閉じ方を選ぶ。hooks/useCloseAfterRecord.ts) */
    recorded?: boolean;
  }>({ visible: false });
  /** Called when IdentityLogSheet is dismissed via × / backdrop (not on save). */
  const identityLogSheetOnDismissRef = useRef<(() => void) | null>(null);
  /** /log-identity ルートを積んでいるか (二重 push 防止。state の反映を待たずに読むため ref) */
  const identityLogSheetVisibleRef = useRef(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [undoState, setUndoState] = useState<UndoState | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // SLO 計測: 起動 → ハイドレート完了までの TTI を 1 本の span として測る (docs/SLO.md)。
  const ttiSpanRef = useRef<ReturnType<typeof beginSpan> | null>(null);
  if (ttiSpanRef.current === null) {
    ttiSpanRef.current = beginSpan('app.tti.hydrate', 'app.start');
  }

  const persistedQuery = useQuery<PersistedState>({
    queryKey: ['quiet-nutrition-state'],
    queryFn: async () => {
      console.log('[app-state] Loading persisted state');
      // 広告収録用のデモデータ。DEBUG ビルド + 起動引数 -hachibuDemoSeed のときだけ (utils/demo-mode.ts)。
      if (__DEV__) {
        const demoMode = demoSeedMode();
        if (demoMode) {
          const demo = buildDemoState(demoMode, migrateSettings(undefined));
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(demo));
        }
      }
      // 失敗しても保存済みの記録を失わない読み込み (utils/load-persisted-state.ts)。
      return loadPersistedState<PersistedState>({
        storage: AsyncStorage,
        key: STORAGE_KEY,
        // 新規インストール: 初回起動から端末のロケールで表示する (utils/locale-defaults.ts)。
        fresh: () => ({
          ...defaultPersistedState,
          settings: freshInstallSettings(defaultSettings, getLocales()[0], MIGRATIONS.map((m) => m.id)),
        }),
        normalize: (parsed) => ({
          profile: migrateProfile(parsed.profile),
          logs: parsed.logs ?? [],
          settings: migrateSettings(parsed.settings),
          weights: parsed.weights ?? defaultWeightEntries,
          bodyFatEntries: parsed.bodyFatEntries ?? defaultBodyFatEntries,
          exerciseLogs: parsed.exerciseLogs ?? [],
          dailyActivities: parsed.dailyActivities ?? [],
        }),
        // 保存済みの記録・履歴の「量」を、DB の単位修正に合わせて換算する (utils/log-migrations.ts)。
        migrate: (loaded) => applyDataMigrations(loaded),
      });
    },
  });

  // 読み込みが終わる前 (失敗したままの場合を含む) は保存しない。初期値で記録を上書きしてしまう。
  const canPersistRef = useRef(false);

  const persistMutation = useMutation({
    mutationFn: async (nextState: PersistedState) => {
      if (!canPersistRef.current) {
        console.log('[app-state] Skipped persisting before hydration');
        return nextState;
      }
      console.log('[app-state] Persisting state', {
        logs: nextState.logs.length,
        weights: nextState.weights.length,
      });
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      return nextState;
    },
  });

  useEffect(() => {
    if (!persistedQuery.data) {
      return;
    }

    console.log('[app-state] Hydrating state from storage');
    canPersistRef.current = true;
    setProfile(persistedQuery.data.profile);
    setSettings(persistedQuery.data.settings);
    setWeights(persistedQuery.data.weights);
    setBodyFatEntries(persistedQuery.data.bodyFatEntries);
    setExerciseLogs(persistedQuery.data.exerciseLogs ?? []);
    setDailyActivities(persistedQuery.data.dailyActivities ?? []);

    // Identity-first IA backfill (Phase 5). Runs once per schema bump.
    const needsMigration =
      (persistedQuery.data.settings.iaSchemaVersion ?? 0) < IA_SCHEMA_VERSION;
    if (needsMigration) {
      const { logs: migratedLogs, changed } = backfillIdentityIds(persistedQuery.data.logs);
      const nextSettings: AppSettings = {
        ...persistedQuery.data.settings,
        iaSchemaVersion: IA_SCHEMA_VERSION,
      };
      setLogs(migratedLogs);
      setSettings(nextSettings);
      console.log('[app-state] IA backfill', { changed, count: migratedLogs.length });
      // Persist the bumped schema version + (possibly) updated logs.
      persistMutation.mutate({
        profile: persistedQuery.data.profile,
        logs: migratedLogs,
        settings: nextSettings,
        weights: persistedQuery.data.weights,
        bodyFatEntries: persistedQuery.data.bodyFatEntries,
        exerciseLogs: persistedQuery.data.exerciseLogs ?? [],
        dailyActivities: persistedQuery.data.dailyActivities ?? [],
      });
    } else {
      setLogs(persistedQuery.data.logs);
    }
    setIsHydrated(true);
    // TTI span を 1 度だけ閉じる (以降の persistedQuery.data 変化では再計測しない)。
    if (ttiSpanRef.current) {
      ttiSpanRef.current.end('ok');
      ttiSpanRef.current = null;
    }
    // persistMutation intentionally omitted from deps — it's stable across renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persistedQuery.data]);

  // ストアから最後に受け取った購入状態。終了前の通知の予約・取り消しに使う
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);

  // Subscribe to RevenueCat customer info updates and sync subscriptionStatus
  useEffect(() => {
    let mounted = true;

    const sync = (info: CustomerInfo | null) => {
      if (!mounted || !info) return;
      setCustomerInfo(info);
      const next = mapCustomerInfoToStatus(info);
      const trialEndsAtISO = trialEndsAtFromCustomerInfo(info);
      setSettings((current) => {
        // 期限は無料期間中のときだけ更新する。'none' の一時的な揺れで消さない。
        const nextTrialEndsAtISO =
          next === 'trialing' && trialEndsAtISO ? trialEndsAtISO : current.trialEndsAtISO ?? null;
        const prev: AppSettings =
          nextTrialEndsAtISO === (current.trialEndsAtISO ?? null)
            ? current
            : { ...current, trialEndsAtISO: nextTrialEndsAtISO };
        // RC がサーバー側処理遅延で 'none' を返すことがある。
        // trialing/active を持つユーザーを 'none' でダウングレードしない。
        // 'expired' は明示的な失効信号なので許可する。
        if (
          next === 'none' &&
          (prev.subscriptionStatus === 'trialing' || prev.subscriptionStatus === 'active')
        ) {
          return prev;
        }
        // status 不変だが、trialing で trialStartedAtISO 未記録なら best-effort で補完
        // (修正前に発行されたトライアルの後方互換)。
        if (prev.subscriptionStatus === next) {
          if (next === 'trialing' && !prev.trialStartedAtISO) {
            console.log('[app-state] Backfilling trialStartedAtISO');
            return { ...prev, trialStartedAtISO: new Date().toISOString() };
          }
          return prev;
        }
        const updated: AppSettings = {
          ...prev,
          subscriptionStatus: next,
          trialStartedAtISO:
            next === 'trialing' && !prev.trialStartedAtISO
              ? new Date().toISOString()
              : prev.trialStartedAtISO,
        };
        console.log('[app-state] Subscription status →', next);
        return updated;
      });
    };

    getCustomerInfo().then(sync).catch(() => undefined);
    const unsub = addCustomerInfoListener((info) => sync(info));
    // ストアの設定で解約して戻ってきた場合に備え、前面に出るたびに取り直す
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') refreshCustomerInfo().then(sync).catch(() => undefined);
    });
    return () => {
      mounted = false;
      appState.remove();
      unsub();
    };
  }, []);

  // 無料期間の終了前の通知を、ストアの状態に合わせる (終了日で予約し直す / 解約していたら取り消す)
  useEffect(() => {
    if (!isHydrated || !customerInfo) return;
    const plan = planTrialReminder(
      customerInfo.entitlements.active[ENTITLEMENT_ID] ?? null,
      mapCustomerInfoToStatus(customerInfo) === 'expired',
    );
    void syncTrialExpiryNotification(plan, settings.uiLanguage ?? 'ja');
  }, [isHydrated, customerInfo, settings.uiLanguage]);

  const persist = useCallback(
    (
      nextProfile: UserProfile,
      nextLogs: FoodLog[],
      nextSettings: AppSettings,
      nextWeights: WeightEntry[],
      nextBodyFatEntries: BodyFatEntry[],
      nextExerciseLogs?: ExerciseLog[],
      nextDailyActivities?: DailyActivitySummary[]
    ) => {
      persistMutation.mutate({
        profile: nextProfile,
        logs: nextLogs,
        settings: nextSettings,
        weights: nextWeights,
        bodyFatEntries: nextBodyFatEntries,
        exerciseLogs: nextExerciseLogs ?? exerciseLogs,
        dailyActivities: nextDailyActivities ?? dailyActivities,
      });
    },
    [persistMutation, exerciseLogs, dailyActivities]
  );

  const triggerFeedback = useCallback((log: FoodLog) => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }

    setFeedback({
      id: log.id,
      label: `+${Math.round(log.macro.kcal)} kcal`,
      macro: log.macro,
    });

    feedbackTimerRef.current = setTimeout(() => {
      setFeedback(null);
    }, 1200);
  }, []);

  const triggerUndo = useCallback((log: FoodLog, kind: 'add' | 'delete') => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
    }

    const expiresAt = Date.now() + 4000;
    setUndoState({ log, expiresAt, kind });
    undoTimerRef.current = setTimeout(() => {
      setUndoState((current) => (current?.log.id === log.id ? null : current));
    }, 4000);
  }, []);

  const pushLog = useCallback(
    async (log: FoodLog, analytics?: { source: MealLogSource; tab?: string }) => {
      if (settings.hapticsEnabled) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch((error) => {
          console.log('[app-state] Haptics error', error);
        });
      }

      const nextLogs = [log, ...logs];
      setLogs(nextLogs);
      triggerFeedback(log);
      triggerUndo(log, 'add');
      persist(profile, nextLogs, settings, weights, bodyFatEntries);
      // 利用状況: 入口と区分だけ。食品名・Identity・量・栄養値は載せない (docs/ANALYTICS.md §3)。
      if (analytics) track('meal_logged', { ...analytics, is_first: logs.length === 0 });
    },
    [bodyFatEntries, logs, persist, profile, settings, triggerFeedback, triggerUndo, weights]
  );

  /** Replace an existing log in place (edit mode), preserving its position in the list. */
  const replaceLog = useCallback(
    async (updated: FoodLog) => {
      const idx = logs.findIndex((l) => l.id === updated.id);
      if (idx < 0) {
        console.log('[app-state] replaceLog: log not found', updated.id);
        return;
      }
      track('meal_log_edited');
      const nextLogs = [...logs.slice(0, idx), updated, ...logs.slice(idx + 1)];
      setLogs(nextLogs);
      persist(profile, nextLogs, settings, weights, bodyFatEntries);
    },
    [bodyFatEntries, logs, persist, profile, settings, weights]
  );

  // Rewrite a freshly-created log so it lands on `loggingDate` (a past day) when
  // the user is viewing a past page. Keeps the time-of-day from "now" so the meal
  // slot inference still feels natural.
  const applyLoggingDate = useCallback(
    (log: FoodLog): FoodLog => {
      if (!loggingDate) return log;
      const now = new Date();
      if (isSameDay(loggingDate, now)) return log;
      const t = new Date(loggingDate);
      t.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
      return {
        ...log,
        date: formatDateKey(t),
        timestamp: t.toISOString(),
        mealSlot: getMealSlot(t),
      };
    },
    [loggingDate]
  );

  // ----- Identity-first IA (Phase 2+) -----

  const openIdentityLogSheet = useCallback(
    (
      bucketKey: BucketKey,
      opts?: {
        identityId?: string;
        attributeKey?: string;
        styleKey?: string;
        /** Preset: pre-fill amount / Add-ons (ignored when editingLogId is set). */
        amountValue?: number;
        addons?: { refId: string; refType: 'identity' | 'addon'; units: number }[];
        editingLogId?: string;
        sourceTab?: QuickLogTabKey;
        /** ⭐️ タブのピルから開くとき。ピン留め由来か自動由来かを記録時の計測に引き継ぐ。 */
        frequentSource?: FrequentSource;
        /** 検索ページから開くとき。記録したら検索の「最近」に入れる。 */
        viaSearch?: boolean;
        onDismiss?: () => void;
      }
    ) => {
      identityLogSheetOnDismissRef.current = opts?.onDismiss ?? null;
      // 記録シートはネイティブ formSheet ルート (/log-identity)。開いていなければ画面として積む。
      // 既に開いている (シート内で Identity を切り替えた等) ときは状態だけ差し替える。
      // 閉じるのは app/log-identity.tsx が visible=false を見て router.back() する (docs/SHEET_MIGRATION.md)
      if (!identityLogSheetVisibleRef.current) {
        identityLogSheetVisibleRef.current = true;
        router.push('/log-identity');
      }
      setIdentityLogSheet({
        visible: true,
        bucketKey,
        identityId: opts?.identityId,
        attributeKey: opts?.attributeKey,
        styleKey: opts?.styleKey,
        initialAmountValue: opts?.amountValue,
        initialAddons: opts?.addons,
        editingLogId: opts?.editingLogId,
        sourceTab: opts?.sourceTab,
        frequentSource: opts?.frequentSource,
        viaSearch: opts?.viaSearch,
      });
    },
    []
  );

  const closeIdentityLogSheet = useCallback(() => {
    identityLogSheetVisibleRef.current = false;
    const onDismiss = identityLogSheetOnDismissRef.current;
    identityLogSheetOnDismissRef.current = null;
    setIdentityLogSheet({ visible: false });
    onDismiss?.();
  }, []);

  /**
   * Persist a resolved IdentityLogDraft as a FoodLog. The Identity registry
   * is the source of truth — `submitIdentityLog` only handles persistence
   * and history bookkeeping.
   */
  const submitIdentityLog = useCallback(
    async (
      resolved: ResolveResult,
      opts?: {
        editingLogId?: string;
        wasShortTap?: boolean;
        sourceTab?: QuickLogTabKey;
        frequentSource?: FrequentSource;
        /** 記録した時刻 (ウィジェットで押した時刻)。指定時は表示中の日ではなく、この時刻の日に入れる */
        at?: Date;
      },
    ) => {
      identityLogSheetOnDismissRef.current = null; // save — onDismiss should not fire
      const editingLogId = opts?.editingLogId ?? identityLogSheet.editingLogId;
      const sourceTab = opts?.sourceTab ?? identityLogSheet.sourceTab;
      const viaSearch = !editingLogId && identityLogSheet.viaSearch === true;
      const frequentSource = sourceTab === 'frequent' ? (opts?.frequentSource ?? identityLogSheet.frequentSource) : undefined;

      // Edit-mode: update the existing FoodLog in place (preserve id/date/timestamp/mealSlot).
      if (editingLogId) {
        const existing = logs.find((l) => l.id === editingLogId);
        if (existing) {
          const updated = logDraftToFoodLog(resolved, {
            id: existing.id,
            date: existing.date,
            timestamp: existing.timestamp,
            mealSlot: existing.mealSlot,
            wasShortTap: existing.wasShortTap, // preserve original origin flag
          }, settings.uiLanguage);
          await replaceLog(updated);
          identityLogSheetVisibleRef.current = false;
          setIdentityLogSheet({ visible: false });
          return updated;
        }
        // Fall through to insert if the original is missing (shouldn't happen).
      }

      const now = opts?.at ?? new Date();
      const baseLog = logDraftToFoodLog(resolved, {
        id: generateId('log'),
        date: formatDateKey(now),
        timestamp: now.toISOString(),
        mealSlot: getMealSlot(now),
        wasShortTap: opts?.wasShortTap,
      }, settings.uiLanguage);
      const log = opts?.at ? baseLog : applyLoggingDate(baseLog);
      // 入口: ⭐️(ピン留め/自動) > ウィジェット (⭐️でfrequentSourceなし) > 検索 > 9ボタン
      const analyticsSource: MealLogSource = frequentSource
        ? frequentSource === 'pinned' ? 'frequent_pinned' : 'frequent_auto'
        : sourceTab === 'frequent' ? 'widget'
        : viaSearch ? 'search'
        : 'quick_tab';
      await pushLog(log, { source: analyticsSource, tab: sourceTab });

      // Record selection in history (⭐️ frequent tab, recent + frequency).
      // categoryKey/subTypeKey already mirror the legacy bucket/subcategory
      // key namespace (see identity-log-bridge.ts), so this slots directly
      // into the same QuickLogHistoryMap the legacy quick-log flows use.
      const sel: QuickLogSelection = {
        categoryKey: log.categoryKey,
        subcategoryKey: log.subTypeKey ?? log.categoryKey,
        attrKey: log.attrKey as QuickLogSelection['attrKey'],
        styleKey: log.styleKey,
        amountValue: log.amountValue ?? 1,
        amountUnit: log.amountUnit ?? 'piece',
        amountLabel: log.amountLabel,
        loggedAtISO: log.timestamp,
        mode: log.mode,
      };
      const mapKey = log.mode === 'dish' ? `dish:${log.categoryKey}` : log.categoryKey;
      const currentHistory = (settings.quickLogHistory ?? {}) as QuickLogHistoryMap;
      const nextHistory = recordSelection(currentHistory, sel, mapKey);

      // タブ実績カウント (デフォルトタブ判定用)。sourceTab が分からないケース
      // (edit / search bar 等) では更新しない。
      const nextTabUsageCounts = sourceTab
        ? recordTabUsage(settings.tabUsageCounts, sourceTab)
        : settings.tabUsageCounts;
      const nextDefaultTab = nextTabUsageCounts
        ? deriveDefaultTab(nextHistory, nextTabUsageCounts, settings.currentDefaultTab)
        : settings.currentDefaultTab;

      // ⭐️ の内訳 (ピン留め由来 / 自動由来)。tabUsageCounts.frequent と同じ記録に載せる。
      // ウィジェット経由 (frequentSource なし) は内訳に数えない。
      const nextDiagnostics = frequentSource
        ? bumpDiagnosticCounter(
            settings.diagnostics,
            frequentSource === 'pinned' ? 'frequentPinnedTapCount' : 'frequentAutoTapCount',
          )
        : settings.diagnostics;

      const nextSettings: AppSettings = {
        ...settings,
        quickLogHistory: nextHistory,
        tabUsageCounts: nextTabUsageCounts,
        currentDefaultTab: nextDefaultTab,
        diagnostics: nextDiagnostics,
        // 検索から選んで記録したものだけ「最近」に入れる (9ボタン・⭐️経由は入れない)
        searchRecents: viaSearch
          ? pushSearchRecent(settings.searchRecents, {
              kind: 'identity',
              id: log.originIdentityId ?? log.identityId ?? log.subTypeKey ?? log.categoryKey,
              atISO: log.timestamp,
            })
          : settings.searchRecents,
      };
      setSettings(nextSettings);
      persist(profile, [log, ...logs], nextSettings, weights, bodyFatEntries);

      identityLogSheetVisibleRef.current = false;
      setIdentityLogSheet({ visible: false, recorded: true });
      return log;
    },
    [identityLogSheet.editingLogId, identityLogSheet.sourceTab, identityLogSheet.frequentSource, identityLogSheet.viaSearch, logs, replaceLog, applyLoggingDate, pushLog, settings, setSettings, persist, profile, weights, bodyFatEntries]
  );

  /**
   * Tap-to-record at default amount (no detail editing).
   * Used by single-tap on a chip outside the bottom sheet.
   */
  const quickLogIdentity = useCallback(
    async (identityId: string, sourceTab?: QuickLogTabKey, opts?: { frequentSource?: FrequentSource; at?: Date }) => {
      const identity = getIdentity(identityId);
      if (!identity) {
        console.log('[app-state] quickLogIdentity: unknown identity', identityId);
        return null;
      }
      // タップは常に標準の量 (PRD §6.5.1)。人によって変わると、押した結果が予想できなくなる。
      // 「いつもの量」は長押しのシートで選べる
      const resolved = resolveLog({ originIdentityId: identityId });
      return submitIdentityLog(resolved, { sourceTab, frequentSource: opts?.frequentSource, at: opts?.at });
    },
    [submitIdentityLog]
  );

  const undoLastLog = useCallback(() => {
    if (!undoState) {
      return;
    }

    const nextLogs =
      undoState.kind === 'delete'
        ? [undoState.log, ...logs.filter((item) => item.id !== undoState.log.id)]
        : logs.filter((item) => item.id !== undoState.log.id);
    console.log('[app-state] Undoing log', undoState.log.id, undoState.kind);
    setLogs(nextLogs);
    setUndoState(null);
    persist(profile, nextLogs, settings, weights, bodyFatEntries);
  }, [bodyFatEntries, logs, persist, profile, settings, undoState, weights]);

  /** スワイプ等でユーザーが明示的にトーストを閉じたとき。取り消しはせず、表示だけ終える。 */
  const dismissUndo = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoState(null);
  }, []);

  const deleteLog = useCallback(
    (id: string) => {
      const target = logs.find((item) => item.id === id);
      const nextLogs = logs.filter((item) => item.id !== id);
      console.log('[app-state] Deleting log', id);
      setLogs(nextLogs);
      if (target) {
        triggerUndo(target, 'delete');
        track('meal_log_deleted');
      }
      persist(profile, nextLogs, settings, weights, bodyFatEntries);
    },
    [bodyFatEntries, logs, persist, profile, settings, triggerUndo, weights]
  );

  const updateProfileValues = useCallback(
    (partial: Partial<UserProfile>) => {
      const nextProfile: UserProfile = {
        ...profile,
        ...partial,
        updatedAt: new Date().toISOString(),
      };
      console.log('[app-state] Updating profile');
      setProfile(nextProfile);
      persist(nextProfile, logs, settings, weights, bodyFatEntries);
    },
    [bodyFatEntries, logs, persist, profile, settings, weights]
  );

  const updateSettingsValues = useCallback(
    (partial: Partial<AppSettings>) => {
      const nextSettings: AppSettings = {
        ...settings,
        ...partial,
      };
      console.log('[app-state] Updating settings');
      setSettings(nextSettings);
      persist(profile, logs, nextSettings, weights, bodyFatEntries);
    },
    [bodyFatEntries, logs, persist, profile, settings, weights]
  );

  // ⭐️ タブのピン留め・非表示 (PRD §6.5.3)。純ロジックは utils/frequent-pins.ts。
  /**
   * ⭐️ にピン留めする / 外す。追加は末尾。ピン留めすると「表示しない」は解く。
   * pinKey: Identity は ID、My食品は `myFoodPinKey(id)` (utils/frequent-pins.ts)
   */
  const setFrequentPinned = useCallback(
    (pinKey: string, pinned: boolean) => {
      const next = setPinned(
        { pins: settings.frequentPins, hidden: settings.frequentHidden },
        pinKey,
        pinned,
      );
      // 結果を伝える吹き出しは最初の1回だけ (シート側が、押す前のこの値を見て出すか決める)。同じ保存にまとめて書く
      updateSettingsValues({
        frequentPins: next.pins,
        frequentHidden: next.hidden,
        ...(pinned && !settings.pinNoticeSeenAtISO ? { pinNoticeSeenAtISO: new Date().toISOString() } : null),
      });
    },
    [settings.frequentHidden, settings.frequentPins, settings.pinNoticeSeenAtISO, updateSettingsValues]
  );

  /** ピン留めの並びを1つ上 / 下へ動かす。 */
  const moveFrequentPin = useCallback(
    (identityId: string, direction: 'up' | 'down') => {
      updateSettingsValues({ frequentPins: movePin(settings.frequentPins, identityId, direction) });
    },
    [settings.frequentPins, updateSettingsValues]
  );

  /** ピン留めの並びを、指定した位置へ動かす (ドラッグの確定)。 */
  const moveFrequentPinTo = useCallback(
    (identityId: string, toIndex: number) => {
      updateSettingsValues({ frequentPins: movePinTo(settings.frequentPins, identityId, toIndex) });
    },
    [settings.frequentPins, updateSettingsValues]
  );

  // ---------------------------------------------------------------------------
  // My食品 (PRD §6.5.4)。純ロジックは utils/my-foods.ts。
  // 記録 (logs) と設定を同じ保存にまとめて書く (別々に書くと、古い値で上書きし合う)。
  // ---------------------------------------------------------------------------

  /** My食品の一覧を差し替える (編集・削除・記録を伴わない保存)。削除したものは、同じ保存で⭐️のお気に入りからも外す。 */
  const setMyFoods = useCallback(
    (next: MyFood[]) => {
      updateSettingsValues({ myFoods: next, frequentPins: pruneMyFoodPins(settings.frequentPins, next) });
    },
    [settings.frequentPins, updateSettingsValues]
  );

  /**
   * 数値入力の記録 (DirectInputSheet) を保存する。名前つきで My食品へも残すときは、
   * 更新後の My食品の一覧 (utils/my-foods.ts の saveMyFood / overwriteMyFood の結果) を渡す。
   * `savedNew` / `savedLayer1`: 新規に作ったか / そのとき名前が検索の層1で DB に着地していたか (診断用)。
   */
  const recordDirectInputLog = useCallback(
    async (
      log: FoodLog,
      opts?: { myFoods?: MyFood[]; savedNew?: boolean; savedLayer1?: boolean },
    ) => {
      await pushLog(log, { source: 'direct_input' });
      if (opts?.savedNew) track('my_food_saved', { landed_layer1: opts.savedLayer1 === true });
      if (!opts?.myFoods) return;
      let diagnostics = settings.diagnostics;
      if (opts.savedNew) {
        diagnostics = bumpDiagnosticCounter(diagnostics, 'myFoodSavedCount');
        if (opts.savedLayer1) diagnostics = bumpDiagnosticCounter(diagnostics, 'myFoodSavedLayer1Count');
      }
      const nextSettings: AppSettings = { ...settings, myFoods: opts.myFoods, diagnostics };
      setSettings(nextSettings);
      persist(profile, [log, ...logs], nextSettings, weights, bodyFatEntries);
    },
    [bodyFatEntries, logs, persist, profile, pushLog, settings, setSettings, weights]
  );

  /**
   * My食品を「保存した値 × 倍率 (= %/100)」で記録する。保存値は変えず、最近使った時刻を更新する。
   * source: 'frequent' = ⭐️タブ (お気に入りのピル・その長押しの記録シート) / 'search' = 検索ページ (「最近」に入れる) / 'list' = My食品ページ
   */
  const recordMyFood = useCallback(
    async (foodId: string, multiplier: number, source: 'frequent' | 'search' | 'list') => {
      const food = (settings.myFoods ?? []).find((f) => f.id === foodId);
      if (!food) {
        console.log('[app-state] recordMyFood: unknown my food', foodId);
        return null;
      }
      const now = new Date();
      const baseLog: FoodLog = {
        id: generateId('log'),
        date: formatDateKey(now),
        timestamp: now.toISOString(),
        mealSlot: getMealSlot(now),
        mode: 'ingredient',
        categoryKey: DIRECT_INPUT_CATEGORY_KEY,
        categoryLabel: food.name,
        amountLabel: myFoodAmountLabel(multiplier),
        macro: myFoodMacro(food, multiplier),
        // 記録の編集で、保存した値に対する%で量を直せるように (My食品を後で直しても、この記録の基準は変わらない)
        myFood: { id: food.id, percent: Math.round(multiplier * 100), baseMacro: myFoodBaseMacro(food) },
      };
      const log = applyLoggingDate(baseLog);
      await pushLog(log, { source: source === 'frequent' ? 'my_food_shelf' : source === 'search' ? 'search' : 'my_food_page' });
      const nextTabUsageCounts = source === 'frequent' ? recordTabUsage(settings.tabUsageCounts, 'frequent') : settings.tabUsageCounts;
      const nextSettings: AppSettings = {
        ...settings,
        myFoods: touchMyFood(settings.myFoods, foodId, log.timestamp),
        tabUsageCounts: nextTabUsageCounts,
        currentDefaultTab:
          source === 'frequent' && nextTabUsageCounts
            ? deriveDefaultTab(settings.quickLogHistory as QuickLogHistoryMap | undefined, nextTabUsageCounts, settings.currentDefaultTab)
            : settings.currentDefaultTab,
        diagnostics: source === 'frequent' ? bumpDiagnosticCounter(settings.diagnostics, 'myFoodShelfTapCount') : settings.diagnostics,
        searchRecents:
          source === 'search'
            ? pushSearchRecent(settings.searchRecents, { kind: 'myFood', id: foodId, atISO: log.timestamp })
            : settings.searchRecents,
      };
      setSettings(nextSettings);
      persist(profile, [log, ...logs], nextSettings, weights, bodyFatEntries);
      return log;
    },
    [applyLoggingDate, bodyFatEntries, logs, persist, profile, pushLog, settings, setSettings, weights]
  );

  /** 自動分を ⭐️ に「表示しない」 / 戻す。 */
  const setFrequentHidden = useCallback(
    (identityId: string, hidden: boolean) => {
      updateSettingsValues({
        frequentHidden: hidden
          ? addHidden(settings.frequentHidden, identityId)
          : removeHidden(settings.frequentHidden, identityId),
      });
    },
    [settings.frequentHidden, updateSettingsValues]
  );

  /**
   * KPI計装 Layer 1: 診断データを更新する共通経路。
   * 呼び出しは低頻度 (シート開閉・drain 単位) を前提とするため、
   * updateSettingsValues と同じ closure ベースのパターンで足りる。
   * ウィジェット drain のような複数件処理は、呼び出し側で 1 回にまとめること。
   */
  const applyDiagnostics = useCallback(
    (mutate: (current: DiagnosticsData | undefined) => DiagnosticsData) => {
      const next: AppSettings = { ...settings, diagnostics: mutate(settings.diagnostics) };
      setSettings(next);
      persist(profile, logs, next, weights, bodyFatEntries);
    },
    [bodyFatEntries, logs, persist, profile, settings, weights]
  );

  /** 検索してヒットしなかったクエリを記録する (DB拡張順の一次ソース)。 */
  const recordSearchMissEvent = useCallback(
    (query: string, hadHints: boolean) => {
      applyDiagnostics((d) => recordSearchMiss(d, query, hadHints, new Date().toISOString()));
      track('search_missed', { had_hints: hadHints }); // 検索語は載せない
    },
    [applyDiagnostics]
  );

  /** 診断カウンタを加算する。 */
  const bumpDiagnostic = useCallback(
    (key: DiagnosticCounterKey, by = 1) => {
      applyDiagnostics((d) => bumpDiagnosticCounter(d, key, by));
      // 診断カウンタと同じ瞬間に利用状況イベントも送る (計装を 2 系統に割らない)
      if (key === 'searchOpenCount') track('search_opened');
      else if (key === 'directInputOpenCount') track('direct_input_opened');
      else if (key === 'widgetLogCount') track('widget_log_committed', { count: by });
    },
    [applyDiagnostics]
  );

  /** 診断データを初期化する (エクスポート後の手動リセット用)。 */
  const resetDiagnostics = useCallback(() => {
    applyDiagnostics(() => castDiagnostics(undefined));
  }, [applyDiagnostics]);

  /** 未ヒット語の編集・削除 (共有前に打ち間違いを整える)。 */
  const editSearchMissEvent = useCallback(
    (originalQ: string, edit: { q: string; count: number }) => {
      applyDiagnostics((d) => editSearchMiss(d, originalQ, edit));
    },
    [applyDiagnostics]
  );
  const removeSearchMissEvent = useCallback(
    (q: string) => {
      applyDiagnostics((d) => removeSearchMiss(d, q));
    },
    [applyDiagnostics]
  );

  const markIntroSeen = useCallback(
    (version: number) => {
      const next: AppSettings = { ...settings, introSeenVersion: version };
      setSettings(next);
      persist(profile, logs, next, weights, bodyFatEntries);
    },
    [bodyFatEntries, logs, persist, profile, settings, weights]
  );

  const markPaywallSeen = useCallback(() => {
    const next: AppSettings = { ...settings, paywallSeenAtISO: new Date().toISOString() };
    setSettings(next);
    persist(profile, logs, next, weights, bodyFatEntries);
  }, [bodyFatEntries, logs, persist, profile, settings, weights]);

  const markHealthConnectSeen = useCallback(() => {
    const next: AppSettings = { ...settings, healthConnectSeenAtISO: new Date().toISOString() };
    setSettings(next);
    persist(profile, logs, next, weights, bodyFatEntries);
  }, [bodyFatEntries, logs, persist, profile, settings, weights]);

  const markTrialIntroSeen = useCallback(() => {
    const next: AppSettings = { ...settings, trialIntroSeenAtISO: new Date().toISOString() };
    setSettings(next);
    persist(profile, logs, next, weights, bodyFatEntries);
  }, [bodyFatEntries, logs, persist, profile, settings, weights]);

  const markTrialReminderSeen = useCallback(() => {
    const next: AppSettings = { ...settings, trialReminderSeenAtISO: new Date().toISOString() };
    setSettings(next);
    persist(profile, logs, next, weights, bodyFatEntries);
  }, [bodyFatEntries, logs, persist, profile, settings, weights]);

  const startTrial = useCallback(() => {
    const startedAtISO = new Date().toISOString();
    const next: AppSettings = {
      ...settings,
      trialStartedAtISO: startedAtISO,
      subscriptionStatus: 'trialing',
    };
    setSettings(next);
    persist(profile, logs, next, weights, bodyFatEntries);
    console.log('[app-state] Trial started', startedAtISO);
  }, [bodyFatEntries, logs, persist, profile, settings, weights]);

  const completePurchase = useCallback(
    (info: CustomerInfo) => {
      const mapped = mapCustomerInfoToStatus(info);
      // RC のレスポンスにエンタイトルメントがまだ反映されていない場合 (遅延)、
      // 'none'/'expired' になることがある。購入直後は trialing に fallback する。
      const status: SubscriptionStatus =
        mapped === 'none' || mapped === 'expired' ? 'trialing' : mapped;
      // 'trialing' に遷移するなら開始時刻を必ず記録する (ローカル時刻ベースの満了判定に必要)。
      const nextTrialStartedAtISO =
        status === 'trialing' && !settings.trialStartedAtISO
          ? new Date().toISOString()
          : settings.trialStartedAtISO;
      const next: AppSettings = {
        ...settings,
        subscriptionStatus: status,
        paywallSeenAtISO: new Date().toISOString(),
        trialStartedAtISO: nextTrialStartedAtISO,
        trialEndsAtISO: trialEndsAtFromCustomerInfo(info) ?? settings.trialEndsAtISO ?? null,
      };
      setSettings(next);
      persist(profile, logs, next, weights, bodyFatEntries);
      console.log('[app-state] Purchase completed, status →', status, '(mapped:', mapped, ')');
    },
    [bodyFatEntries, logs, persist, profile, settings, weights]
  );

  const restorePurchase = useCallback(async () => {
    console.log('[app-state] Restoring purchases via RevenueCat');
    const info = await iapRestore();
    if (!info) return false;
    const status = mapCustomerInfoToStatus(info);
    const next: AppSettings = {
      ...settings,
      subscriptionStatus: status,
      trialEndsAtISO: trialEndsAtFromCustomerInfo(info) ?? settings.trialEndsAtISO ?? null,
    };
    setSettings(next);
    persist(profile, logs, next, weights, bodyFatEntries);
    return status === 'active' || status === 'trialing';
  }, [bodyFatEntries, logs, persist, profile, settings, weights]);

  const setOnboardingStep = useCallback(
    (step: number) => {
      const next: AppSettings = { ...settings, onboardingStep: step };
      setSettings(next);
      persist(profile, logs, next, weights, bodyFatEntries);
    },
    [bodyFatEntries, logs, persist, profile, settings, weights]
  );

  const completeOnboarding = useCallback(() => {
    const next: AppSettings = {
      ...settings,
      onboardingCompleted: true,
      onboardingStep: 0,
      onboardingCompletedAtISO: settings.onboardingCompletedAtISO ?? new Date().toISOString(),
      // 初めて登録を終えた人にだけ、ホームで操作の案内を1回出す
      homeTourPending: settings.onboardingCompleted ? settings.homeTourPending : true,
      // この版で初めて登録を終えた人だけが、ペイウォール前の案内 (ヘルス連携 → 無料期間) を通る
      onboardingFlowVersion: settings.onboardingCompleted ? settings.onboardingFlowVersion : ONBOARDING_FLOW_VERSION,
    };
    setSettings(next);
    persist(profile, logs, next, weights, bodyFatEntries);
    if (!settings.onboardingCompleted) track('onboarding_completed');
    console.log('[app-state] Onboarding complete');
  }, [bodyFatEntries, logs, persist, profile, settings, weights]);

  const resetOnboarding = useCallback(() => {
    const next: AppSettings = {
      ...settings,
      onboardingCompleted: false,
      onboardingStep: 0,
      introSeenVersion: 0,
      paywallSeenAtISO: null,
      onboardingCompletedAtISO: null,
      healthConnectSeenAtISO: null,
      onboardingFlowVersion: null,
      trialIntroSeenAtISO: null,
      trialReminderSeenAtISO: null,
      subscriptionStatus: 'none',
      trialStartedAtISO: null,
      trialEndsAtISO: null,
    };
    setSettings(next);
    persist(profile, logs, next, weights, bodyFatEntries);
  }, [bodyFatEntries, logs, persist, profile, settings, weights]);

  const addWeightEntry = useCallback(
    (
      weightKg: number,
      options?: {
        /** Default: 'manual' */
        source?: 'manual' | 'health';
        /** Stable ID from Health SDK to dedupe re-imports */
        healthSyncId?: string;
        /** ISO timestamp; default = now */
        recordedAt?: string;
      }
    ) => {
      const source = options?.source ?? 'manual';
      const now = options?.recordedAt ? new Date(options.recordedAt) : new Date();
      const dateKey = formatDateKey(now);
      // Skip duplicate Health re-imports
      if (options?.healthSyncId && weights.some((w) => w.healthSyncId === options.healthSyncId)) {
        return;
      }
      if (source === 'manual') track('weight_recorded'); // 値は載せない。ヘルス取り込みは数えない
      const nextEntry: WeightEntry = {
        id: `w-${now.getTime()}`,
        date: dateKey,
        weightKg,
        createdAt: now.toISOString(),
        source,
        healthSyncId: options?.healthSyncId,
      };
      // Same-day "後勝ち": replace any existing entry for the same date
      const nextWeights = [nextEntry, ...weights.filter((item) => item.date !== nextEntry.date)];
      setWeights(nextWeights);
      updateProfileValues({ currentWeightKg: weightKg });
      persist(profile, logs, settings, nextWeights, bodyFatEntries);
    },
    [bodyFatEntries, logs, persist, profile, settings, updateProfileValues, weights]
  );

  const addBodyFatEntry = useCallback(
    (
      bodyFatPct: number,
      options?: {
        source?: 'manual' | 'health';
        healthSyncId?: string;
        recordedAt?: string;
      }
    ) => {
      const source = options?.source ?? 'manual';
      const now = options?.recordedAt ? new Date(options.recordedAt) : new Date();
      const dateKey = formatDateKey(now);
      if (
        options?.healthSyncId &&
        bodyFatEntries.some((bf) => bf.healthSyncId === options.healthSyncId)
      ) {
        return;
      }
      if (source === 'manual') track('body_fat_recorded');
      const nextEntry: BodyFatEntry = {
        id: `bf-${now.getTime()}`,
        date: dateKey,
        bodyFatPct,
        createdAt: now.toISOString(),
        source,
        healthSyncId: options?.healthSyncId,
      };
      const nextBodyFatEntries = [nextEntry, ...bodyFatEntries.filter((item) => item.date !== nextEntry.date)];
      setBodyFatEntries(nextBodyFatEntries);
      updateProfileValues({ currentBodyFatPct: bodyFatPct });
      persist(profile, logs, settings, weights, nextBodyFatEntries);
    },
    [bodyFatEntries, logs, persist, profile, settings, updateProfileValues, weights]
  );

  const logExercise = useCallback(
    (exerciseType: string, minutes: number) => {
      const type = EXERCISE_TYPES.find((t) => t.key === exerciseType);
      if (!type) {
        console.log('[app-state] logExercise: unknown type', exerciseType);
        return;
      }
      const weightKg = profile.currentWeightKg ?? 60;
      const activityLevel = profile.activityLevel ?? 1;
      const grossKcal = calcExerciseGrossKcal(type.met, weightKg, minutes);
      const netKcal = calcExerciseNetKcal(grossKcal, activityLevel);
      const now = new Date();
      const entry: ExerciseLog = {
        id: generateId('ex'),
        date: formatDateKey(loggingDate ?? now),
        timestamp: now.toISOString(),
        exerciseType,
        exerciseLabel: type.label,
        minutes,
        grossKcal,
        netKcal,
      };
      const nextExerciseLogs = [entry, ...exerciseLogs];
      setExerciseLogs(nextExerciseLogs);
      persist(profile, logs, settings, weights, bodyFatEntries, nextExerciseLogs);
      console.log('[app-state] Exercise logged', entry);
    },
    [bodyFatEntries, exerciseLogs, logs, loggingDate, persist, profile, settings, weights]
  );

  const deleteExerciseLog = useCallback(
    (id: string) => {
      const target = exerciseLogs.find((e) => e.id === id);
      const nextExerciseLogs = exerciseLogs.filter((e) => e.id !== id);
      setExerciseLogs(nextExerciseLogs);
      // ヘルス由来は削除したことを残す。残さないと次の同期で同じワークアウトが取り込み直される
      const mark = target ? toDeletedHealthWorkout(target) : null;
      let nextSettings = settings;
      if (mark) {
        nextSettings = {
          ...settings,
          deletedHealthWorkouts: [...(settings.deletedHealthWorkouts ?? []), mark],
        };
        setSettings(nextSettings);
      }
      persist(profile, logs, nextSettings, weights, bodyFatEntries, nextExerciseLogs);
      console.log('[app-state] Exercise log deleted', id);
    },
    [bodyFatEntries, exerciseLogs, logs, persist, profile, settings, weights]
  );

  /**
   * 削除した運動ログを元に戻す (削除直後の「取り消す」用)。
   * ヘルス由来なら削除時に残した印も外す。印を残したままだと、次の同期で再び弾かれてしまう。
   */
  const restoreExerciseLog = useCallback(
    (log: ExerciseLog) => {
      if (exerciseLogs.some((e) => e.id === log.id)) return;
      const nextExerciseLogs = [log, ...exerciseLogs];
      setExerciseLogs(nextExerciseLogs);
      let nextSettings = settings;
      if (log.healthSyncId && settings.deletedHealthWorkouts?.some((d) => d.healthSyncId === log.healthSyncId)) {
        nextSettings = {
          ...settings,
          deletedHealthWorkouts: settings.deletedHealthWorkouts.filter((d) => d.healthSyncId !== log.healthSyncId),
        };
        setSettings(nextSettings);
      }
      persist(profile, logs, nextSettings, weights, bodyFatEntries, nextExerciseLogs);
      console.log('[app-state] Exercise log restored', log.id);
    },
    [bodyFatEntries, exerciseLogs, logs, persist, profile, settings, weights]
  );

  /**
   * v1.7+: Health 由来のワークアウトを ExerciseLog として取り込む。
   *   - 同 `healthSyncId` の重複保存をスキップ
   *   - 同日 × 同種別 × ±15分以内 の手動エントリは Health 側で置換 (Health 優先)
   *   - 統計 / 動的TDEE は既存ロジックがそのまま利用 (source は内部区別のみ)
   */
  const addExerciseLogFromHealth = useCallback(
    (input: {
      exerciseType: string;
      exerciseLabel: string;
      startedAt: string;
      minutes: number;
      grossKcal: number;
      healthSyncId: string;
    }) => {
      const startedAt = input.startedAt;
      const startMs = new Date(startedAt).getTime();
      if (!Number.isFinite(startMs)) return;
      // すでに同期済み、またはユーザーが削除したものならスキップ
      if (exerciseLogs.some((e) => e.healthSyncId === input.healthSyncId)) return;
      if (
        isDeletedHealthWorkout(settings.deletedHealthWorkouts ?? [], {
          healthSyncId: input.healthSyncId,
          exerciseTypeKey: input.exerciseType,
          startedAt,
          minutes: input.minutes,
        })
      ) {
        return;
      }
      const dateKey = formatDateKey(new Date(startedAt));
      const activityLevel = profile.activityLevel ?? 1;
      const netKcal = calcExerciseNetKcal(input.grossKcal, activityLevel);
      const dedupWindowMs = 15 * 60 * 1000; // ±15分
      // 同日 × 同種別 × 近い時刻 の手動エントリは Health で置換
      const filtered = exerciseLogs.filter((e) => {
        if (e.date !== dateKey) return true;
        if (e.exerciseType !== input.exerciseType) return true;
        if (e.source === 'health') return true;
        const t = new Date(e.timestamp).getTime();
        if (!Number.isFinite(t)) return true;
        return Math.abs(t - startMs) > dedupWindowMs;
      });
      const entry: ExerciseLog = {
        id: generateId('ex-h'),
        date: dateKey,
        timestamp: startedAt,
        exerciseType: input.exerciseType,
        exerciseLabel: input.exerciseLabel,
        minutes: input.minutes,
        grossKcal: input.grossKcal,
        netKcal,
        source: 'health',
        healthSyncId: input.healthSyncId,
      };
      const nextExerciseLogs = [entry, ...filtered];
      setExerciseLogs(nextExerciseLogs);
      persist(profile, logs, settings, weights, bodyFatEntries, nextExerciseLogs);
    },
    [bodyFatEntries, exerciseLogs, logs, persist, profile, settings, weights]
  );

  /**
   * v1.7+: 日次活動サマリ (歩数 + アクティブエネ) を上書き保存する。
   * 同日付のエントリは置換 (Health 取得は冪等にしたいので最新値が常に正)。
   *
   * 注: 単発の手動更新用。Health 由来のバッチ取込には `ingestHealthSyncResult` を使う。
   */
  const upsertDailyActivity = useCallback(
    (input: { date: string; steps: number; activeKcal: number; syncedAt: string }) => {
      const nextEntry: DailyActivitySummary = {
        date: input.date,
        steps: input.steps,
        activeKcal: input.activeKcal,
        source: 'health',
        syncedAt: input.syncedAt,
      };
      const next = [nextEntry, ...dailyActivities.filter((d) => d.date !== input.date)];
      setDailyActivities(next);
      // exerciseLogs を明示渡し: closure 経由の暗黙 fallback による
      // stale-state リスクを回避する。
      persist(profile, logs, settings, weights, bodyFatEntries, exerciseLogs, next);
    },
    [bodyFatEntries, dailyActivities, exerciseLogs, logs, persist, profile, settings, weights]
  );

  /**
   * v1.7+: Health 同期結果 (weights / bodyFats / workouts / dailyActivities) を
   * **1 つのトランザクションで** 全て取り込む。
   *
   * このメソッドは、useHealthSync のループ内で個別の `addExerciseLogFromHealth`
   * 等を順番に呼ぶことによる **stale closure バグ** を回避するために存在する。
   *
   * 仕様:
   *   - 全ての差分計算を closure の現在値から開始
   *   - 取込結果の同期 ID を見て既存とマージ
   *   - 同日 × 同種別 × ±15分 の手動運動は Health 側で置換 (Health 優先)
   *   - 体重/体脂肪は同日後勝ち + profile 同期更新
   *   - dailyActivities は同日付上書き
   *   - state 更新は 4 つまとめて、persist は 1 度だけ呼ぶ
   */
  const ingestHealthSyncResult = useCallback(
    (result: {
      weights: { date: string; recordedAt: string; weightKg: number; healthSyncId: string }[];
      bodyFats: { date: string; recordedAt: string; bodyFatPct: number; healthSyncId: string }[];
      workouts: {
        startedAt: string;
        exerciseTypeKey: string;
        exerciseLabel: string;
        minutes: number;
        grossKcal: number;
        healthSyncId: string;
      }[];
      dailyActivities: { date: string; steps: number; activeKcal: number }[];
      syncedAt: string;
    }) => {
      // 1) weights — 同 healthSyncId スキップ + 同日後勝ち
      const newestWeightsPerDate = (() => {
        const seen = new Set<string>();
        const out: typeof result.weights = [];
        for (const w of result.weights) {
          if (seen.has(w.date)) continue;
          seen.add(w.date);
          out.push(w);
        }
        return out;
      })();
      let nextWeights = weights;
      // 古い順から処理して today を最後に書く ("後勝ち" 一貫性)
      for (const w of [...newestWeightsPerDate].reverse()) {
        if (nextWeights.some((item) => item.healthSyncId === w.healthSyncId)) continue;
        const recordedAt = w.recordedAt;
        const entry: WeightEntry = {
          id: `w-${new Date(recordedAt).getTime()}`,
          date: w.date,
          weightKg: w.weightKg,
          createdAt: recordedAt,
          source: 'health',
          healthSyncId: w.healthSyncId,
        };
        nextWeights = [entry, ...nextWeights.filter((item) => item.date !== entry.date)];
      }

      // 2) bodyFats — 同様
      const newestBodyFatsPerDate = (() => {
        const seen = new Set<string>();
        const out: typeof result.bodyFats = [];
        for (const bf of result.bodyFats) {
          if (seen.has(bf.date)) continue;
          seen.add(bf.date);
          out.push(bf);
        }
        return out;
      })();
      let nextBodyFatEntries = bodyFatEntries;
      for (const bf of [...newestBodyFatsPerDate].reverse()) {
        if (nextBodyFatEntries.some((item) => item.healthSyncId === bf.healthSyncId)) continue;
        // 手動優先: 同日に手動エントリ (InBody 等) があれば Health 値で上書きしない。
        // 家庭用体重計の BIA より手動測定の方が正確なケースを尊重する。
        if (
          nextBodyFatEntries.some((item) => item.date === bf.date && item.source === 'manual')
        ) {
          continue;
        }
        const recordedAt = bf.recordedAt;
        const entry: BodyFatEntry = {
          id: `bf-${new Date(recordedAt).getTime()}`,
          date: bf.date,
          bodyFatPct: bf.bodyFatPct,
          createdAt: recordedAt,
          source: 'health',
          healthSyncId: bf.healthSyncId,
        };
        nextBodyFatEntries = [entry, ...nextBodyFatEntries.filter((item) => item.date !== entry.date)];
      }

      // 3) workouts — ExerciseLog として加算。同 healthSyncId スキップ + 同日同種±15分の手動置換
      // walking は同期タイミング (当日早朝で歩数/activeKcalがまだ0 等) に関わらず常にスキップする。
      //   ウォーキングは常に「歩数(ヘルス)」行に一本化する仕様のため、個別ログを一切作らない。
      //   これにより当日に見たときと翌日に見たときで消費量の計算式が変わる問題を構造的に防ぐ。
      // activeKcal > 0 の日: activeKcal が walking 以外のワークアウトカロリーも包含しているため全種スキップ。
      const allDa = [...dailyActivities, ...result.dailyActivities];
      const datesWithActiveKcal = new Set(allDa.filter((da) => da.activeKcal > 0).map((da) => da.date));
      let nextExerciseLogs = exerciseLogs;
      const activityLevel = profile.activityLevel ?? 1;
      const weightKg = profile.currentWeightKg ?? 60;
      const dedupWindowMs = 15 * 60 * 1000;
      const deletedHealthWorkouts = pruneDeletedHealthWorkouts(
        settings.deletedHealthWorkouts ?? [],
        new Date(result.syncedAt)
      );
      for (const w of result.workouts) {
        if (nextExerciseLogs.some((e) => e.healthSyncId === w.healthSyncId)) continue;
        // ユーザーが削除したワークアウトは取り込み直さない (消費カロリーに勝手に戻さない)
        if (isDeletedHealthWorkout(deletedHealthWorkouts, w)) continue;
        const startMs = new Date(w.startedAt).getTime();
        if (!Number.isFinite(startMs)) continue;
        const dateKey = formatDateKey(new Date(w.startedAt));
        // walking は常に歩数集計に一本化 (同期タイミングに依存させない)
        if (w.exerciseTypeKey === 'walking') continue;
        // activeKcal > 0 の日は全種スキップ (二重計上防止)
        if (datesWithActiveKcal.has(dateKey)) continue;
        const met = EXERCISE_TYPES.find((t) => t.key === w.exerciseTypeKey)?.met ?? 5.0;
        const grossKcal =
          w.grossKcal > 0 ? w.grossKcal : calcExerciseGrossKcal(met, weightKg, w.minutes);
        const netKcal = calcExerciseNetKcal(grossKcal, activityLevel);
        const filtered = nextExerciseLogs.filter((e) => {
          if (e.date !== dateKey) return true;
          if (e.exerciseType !== w.exerciseTypeKey) return true;
          // health ログも ±15分 ウィンドウで重複排除する。
          // healthSyncId が同期ごとにわずかに変動した場合でも同一ワークアウトを二重登録しない。
          const t = new Date(e.timestamp).getTime();
          if (!Number.isFinite(t)) return true;
          return Math.abs(t - startMs) > dedupWindowMs;
        });
        const entry: ExerciseLog = {
          id: generateId('ex-h'),
          date: dateKey,
          timestamp: w.startedAt,
          exerciseType: w.exerciseTypeKey,
          exerciseLabel: w.exerciseLabel,
          minutes: w.minutes,
          grossKcal,
          netKcal,
          source: 'health',
          healthSyncId: w.healthSyncId,
        };
        nextExerciseLogs = [entry, ...filtered];
      }

      // 4) dailyActivities — 同日付上書き
      let nextDailyActivities = dailyActivities;
      for (const da of result.dailyActivities) {
        const entry: DailyActivitySummary = {
          date: da.date,
          steps: da.steps,
          activeKcal: da.activeKcal,
          source: 'health',
          syncedAt: result.syncedAt,
        };
        nextDailyActivities = [entry, ...nextDailyActivities.filter((d) => d.date !== entry.date)];
      }

      // 4b) walking の遡及クリーンアップ (マイグレーション用):
      //     ステップ3で walking は常にスキップするようになったため新規には作られないが、
      //     旧バージョンの同期タイミング差異で既に保存されている walking health ログが
      //     残っている場合に備え、同期対象の全日付で無条件に一掃する。
      for (const da of result.dailyActivities) {
        nextExerciseLogs = nextExerciseLogs.filter(
          (e) => !(e.date === da.date && e.source === 'health' && e.exerciseType === 'walking')
        );
      }

      // 5) profile の current weight/BF% は最新の体重/体脂肪エントリと同期
      let nextProfile = profile;
      if (nextWeights.length > 0 && nextWeights[0].weightKg !== profile.currentWeightKg) {
        nextProfile = { ...nextProfile, currentWeightKg: nextWeights[0].weightKg };
      }
      // 現在体脂肪率は「最新日付・同日なら手動優先」のエントリを採用。
      // (Health バッチ取込で過去日付が先頭に並ぶ場合があるため index 0 依存にしない)
      const latestBodyFat = nextBodyFatEntries.reduce<BodyFatEntry | undefined>((best, e) => {
        if (!best) return e;
        if (e.date > best.date) return e;
        if (e.date === best.date && e.source === 'manual' && best.source !== 'manual') return e;
        return best;
      }, undefined);
      if (latestBodyFat && latestBodyFat.bodyFatPct !== profile.currentBodyFatPct) {
        nextProfile = { ...nextProfile, currentBodyFatPct: latestBodyFat.bodyFatPct };
      }

      // 6) 最終同期時刻を settings に記録 (foreground 自動再同期のスロットル判定用)
      //    削除済みワークアウトの印もここで保持期間を過ぎた分を刈る
      const nextSettings: AppSettings = {
        ...settings,
        lastHealthSyncAtISO: result.syncedAt,
        deletedHealthWorkouts: [...deletedHealthWorkouts],
      };

      // 7) state まとめて更新 + persist は 1 回 (全て明示的に渡す)
      setProfile(nextProfile);
      setWeights(nextWeights);
      setBodyFatEntries(nextBodyFatEntries);
      setExerciseLogs(nextExerciseLogs);
      setDailyActivities(nextDailyActivities);
      setSettings(nextSettings);
      persist(
        nextProfile,
        logs,
        nextSettings,
        nextWeights,
        nextBodyFatEntries,
        nextExerciseLogs,
        nextDailyActivities
      );
      console.log('[app-state] ingestHealthSyncResult', {
        weights: newestWeightsPerDate.length,
        bodyFats: newestBodyFatsPerDate.length,
        workouts: result.workouts.length,
        dailyActivities: result.dailyActivities.length,
      });
    },
    [
      bodyFatEntries,
      dailyActivities,
      exerciseLogs,
      logs,
      persist,
      profile,
      settings,
      weights,
    ]
  );

  // 「今日」をリアクティブ state にして、foreground 復帰時と深夜0時跨ぎで更新する。
  // 元は毎レンダー `formatDateKey(new Date())` だったが、再レンダーが起きなければ
  // 日付が変わっても古い today のまま (アプリ開きっぱなしで日跨ぎ→前日表示) だった。
  const [todayKey, setTodayKey] = useState<string>(() => formatDateKey(new Date()));
  const refreshToday = useCallback(() => {
    setTodayKey((prev) => {
      const next = formatDateKey(new Date());
      return prev === next ? prev : next;
    });
  }, []);
  // quickLogIdentity の最新参照を ref で保持して AppState ハンドラに渡す（stale closure 防止）
  const foodRegionRef = useRef({ foodRegion: settings.foodRegion, uiLanguage: settings.uiLanguage });
  useEffect(() => {
    foodRegionRef.current = { foodRegion: settings.foodRegion, uiLanguage: settings.uiLanguage };
  }, [settings.foodRegion, settings.uiLanguage]);
  const quickLogIdentityRef = useRef(quickLogIdentity);
  useEffect(() => { quickLogIdentityRef.current = quickLogIdentity; }, [quickLogIdentity]);
  const bumpDiagnosticRef = useRef(bumpDiagnostic);
  useEffect(() => { bumpDiagnosticRef.current = bumpDiagnostic; }, [bumpDiagnostic]);

  // ウィジェット (Android / iOS) から積まれたログを取り出して既存フローに流す。
  // 記録は必ず Identity 経由 (旧形式ログを作らない)。バケットキーはバケット先頭の Identity。
  // 押した時刻の日に入れる (アプリを開いたのが翌日でも、ホームで過去の日を表示中でも、押した日の記録にする)。
  // ただし遡って記録できるのは7日前まで (PRD §6.7.2) なので、それより古いものは今に寄せる。
  const drainWidgetQueues = useCallback(() => {
    if (!canPersistRef.current) return;
    const record = (entries: { categoryId: string; timestamp: number }[]) => {
      if (entries.length === 0) return;
      const { foodRegion, uiLanguage } = foodRegionRef.current;
      const { byBucket } = buildRegistry(foodRegion ?? 'ja', uiLanguage);
      const now = Date.now();
      const oldest = now - 7 * 24 * 60 * 60 * 1000;
      entries.forEach((entry) => {
        const identityId = resolveWidgetEntryIdentityId(entry.categoryId, byBucket);
        if (!identityId) return;
        const ts = Number(entry.timestamp);
        const at = Number.isFinite(ts) && ts >= oldest && ts <= now ? new Date(ts) : new Date(now);
        void quickLogIdentityRef.current(identityId, 'frequent', { at });
      });
      // 診断: ウィジェット経由の記録件数。drain 単位で1回だけ加算する
      // (件数ぶん個別に呼ぶと closure が stale になり取りこぼす)。
      bumpDiagnosticRef.current('widgetLogCount', entries.length);
    };
    widgetDrainPendingQueue().then(record);
    record(iosWidgetDrainPending().map((e) => ({ categoryId: e.id, timestamp: e.timestamp })));
  }, []);
  const drainWidgetQueuesRef = useRef(drainWidgetQueues);
  // 起動直後は AppState の change が来ないので、読み込みが終わった時点で1回取り出す
  useEffect(() => {
    if (isHydrated) drainWidgetQueuesRef.current();
  }, [isHydrated]);

  // ウィジェットの「アプリを開くキー」(おやつ甘飲など。1タップで記録しないバケット) を押したとき:
  // hachibu://log/<バケットキー> で開かれるので、ホームで同じキーを押したときと同じ記録シートを出す。
  // 起動し直しで開かれた場合は、読み込みとオンボーディングが済んでから。
  const openWidgetLogLinkRef = useRef<(url: string | null | undefined) => void>(() => undefined);
  openWidgetLogLinkRef.current = (url) => {
    const bucketKey = parseWidgetLogLink(url);
    if (!bucketKey || !isHydrated || !settings.onboardingCompleted) return;
    const { foodRegion, uiLanguage } = foodRegionRef.current;
    const bucket = buildRegistry(foodRegion ?? 'ja', uiLanguage).buckets.find((b) => b.key === bucketKey);
    if (!bucket) return;
    openIdentityLogSheet(bucket.key as BucketKey, { sourceTab: bucket.tab === 'dish' ? 'dish' : 'ingredient' });
  };
  const handledInitialLinkRef = useRef(false);
  useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => openWidgetLogLinkRef.current(url));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!isHydrated || !settings.onboardingCompleted || handledInitialLinkRef.current) return;
    handledInitialLinkRef.current = true;
    void Linking.getInitialURL().then((url) => openWidgetLogLinkRef.current(url));
  }, [isHydrated, settings.onboardingCompleted]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      refreshToday();
      // 読み込み前に drain すると、保存できないままキューだけが空になる。次の復帰まで残す。
      if (!canPersistRef.current) return;
      drainWidgetQueuesRef.current();
    });
    let timer: ReturnType<typeof setTimeout>;
    const scheduleMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(now);
      nextMidnight.setHours(24, 0, 0, 0); // 翌日のローカル0時
      const ms = nextMidnight.getTime() - now.getTime() + 1000; // +1s 余裕
      timer = setTimeout(() => {
        refreshToday();
        scheduleMidnight();
      }, ms);
    };
    scheduleMidnight();
    return () => {
      sub.remove();
      clearTimeout(timer);
    };
  }, [refreshToday]);

  const todayLogs = useMemo(() => logs.filter((item) => item.date === todayKey), [logs, todayKey]);
  const todayMacro = useMemo(() => sumToday(logs, todayKey), [logs, todayKey]);

  // ── 今週の収支を合わせる (PRD §6.4.5) ─────────────────────────────────────
  // その日の目標 (ベース + 活動・運動の加算, §6.4.3)。調整分は含めない。
  const dayTargetKcal = useCallback((dateKey: string) => {
    const da = dailyActivities.find((d) => d.date === dateKey);
    const measured = da
      ? da.activeKcal > 0
        ? da.activeKcal
        : stepsToActiveKcal(da.steps, profile.currentWeightKg)
      : null;
    return adjustedTargetKcal(profile.targetCalories, exerciseLogs, dateKey, {
      measuredActiveKcal: measured,
      baselineActiveKcal: calcBaselineActiveKcal(profile),
    });
  }, [dailyActivities, profile, exerciseLogs]);

  const weekKey = useMemo(() => formatDateKey(getWeekRange(new Date(todayKey + 'T00:00:00')).start), [todayKey]);

  const weeklyBalance = useMemo(() => {
    const pastDays = [];
    const cursor = new Date(weekKey + 'T00:00:00');
    while (formatDateKey(cursor) < todayKey) {
      const dk = formatDateKey(cursor);
      pastDays.push({ dateKey: dk, consumedKcal: sumToday(logs, dk).kcal, targetKcal: dayTargetKcal(dk) });
      cursor.setDate(cursor.getDate() + 1);
    }
    return computeWeeklyBalance(pastDays, 7 - pastDays.length, dayTargetKcal(todayKey), profile.targetCalories, profile.biologicalBasis);
  }, [weekKey, todayKey, logs, dayTargetKcal, profile.targetCalories, profile.biologicalBasis]);

  // 旧「帳尻調整」プラン (kcalCarryoverStartDate) が今週始まって今日も期間内なら、
  // 今週の調整として引き継ぐ。翌週には自然に切れる。
  const legacyPlanActiveThisWeek = useMemo(() => {
    const start = settings.kcalCarryoverStartDate;
    if (!start || start < weekKey) return false;
    const end = new Date(start + 'T00:00:00');
    end.setDate(end.getDate() + (settings.kcalCarryoverDaysTotal ?? 0) - 1);
    return todayKey <= formatDateKey(end);
  }, [settings.kcalCarryoverStartDate, settings.kcalCarryoverDaysTotal, weekKey, todayKey]);

  const weeklyBalanceActive = settings.kcalWeeklyBalanceWeekKey === weekKey || legacyPlanActiveThisWeek;

  /** 今日の目標への加減 (+ = ゆとり, − = 控えめ)。オプション未使用時は 0 */
  const weeklyAdjustmentKcal = weeklyBalanceActive ? weeklyBalance.todayAdjustmentKcal : 0;

  // 提案バナー: 調整しておらず、朝で、週の差が閾値超で、今日まだ閉じていないとき
  const showWeeklyBalanceProposal = useMemo(() => {
    if (weeklyBalanceActive) return false;
    const isMorning = new Date().getHours() < 12;
    return isMorning &&
      isWeeklyBalanceWorthProposing(weeklyBalance.balanceKcal, profile.targetCalories) &&
      settings.kcalCarryoverDismissedDate !== todayKey;
  }, [weeklyBalanceActive, weeklyBalance.balanceKcal, profile.targetCalories, settings.kcalCarryoverDismissedDate, todayKey]);

  // 進捗バナー: 調整中で、今日まだ閉じていないとき
  const showWeeklyBalanceProgress = weeklyBalanceActive &&
    settings.kcalCarryoverDismissedDate !== todayKey;

  const showWeeklyBalanceBanner = showWeeklyBalanceProposal || showWeeklyBalanceProgress;
  const todayExerciseLogs = useMemo(() => exerciseLogs.filter((e) => e.date === todayKey), [exerciseLogs, todayKey]);
  const todayGrossExerciseKcal = useMemo(() => todayExerciseLogs.reduce((s, e) => s + e.grossKcal, 0), [todayExerciseLogs]);
  const todayNetExerciseKcal = useMemo(() => todayExerciseLogs.reduce((s, e) => s + e.netKcal, 0), [todayExerciseLogs]);
  const todayAdjustedTargetKcal = useMemo(() => {
    const baseline = calcBaselineActiveKcal(profile);
    const da = dailyActivities.find((d) => d.date === todayKey);
    const measured = da
      ? da.activeKcal > 0
        ? da.activeKcal
        : stepsToActiveKcal(da.steps, profile.currentWeightKg)
      : null;
    const base = adjustedTargetKcal(profile.targetCalories, exerciseLogs, todayKey, {
      measuredActiveKcal: measured,
      baselineActiveKcal: baseline,
    });
    return base + weeklyAdjustmentKcal;
  }, [exerciseLogs, profile, dailyActivities, todayKey, weeklyAdjustmentKcal]);

  // ── ウィジェット: kcal 同期 ───────────────────────────────────────────────
  // todayMacro.kcal または todayAdjustedTargetKcal が変わるたびにウィジェットリングを更新。
  useEffect(() => {
    widgetUpdateKcal(todayMacro.kcal, todayAdjustedTargetKcal);
  }, [todayMacro.kcal, todayAdjustedTargetKcal]);

  // ── ウィジェット: 表示言語を同期 ─────────────────────────────────────────
  // ネイティブ Kotlin 側は RN の i18n ランタイムに乗らないため、明示的に伝える。
  useEffect(() => {
    widgetUpdateUiLanguage(settings.uiLanguage ?? 'ja');
  }, [settings.uiLanguage]);

  // ── ウィジェット: ランキングベースのカテゴリボタンを同期 ──────────────────
  // 記録のたびに quickLogHistory が変わるので、ranked top-9 をウィジェットへプッシュ。
  // 履歴 0 件の場合は Kotlin 側の defaultCategories をそのまま使う。
  useEffect(() => {
    const history = settings.quickLogHistory as QuickLogHistoryMap | undefined;
    const ranked = rankFrequentSelections(history, { nowISO: new Date().toISOString(), limit: 9 });
    if (ranked.length === 0) return;
    const categories = ranked.map((item) => {
      const bucket = getBucketDef(item.categoryKey as BucketKey);
      const identity = item.identityId ? getIdentity(item.identityId) : undefined;
      const kcal = Math.round(identity?.defaultMacro.kcal ?? WIDGET_FALLBACK_KCAL[item.categoryKey] ?? 0);
      return {
        id: item.identityId ?? item.categoryKey,
        icon: bucket?.emoji ?? '🍽️',
        name: item.label,
        recent: item.label,
        sublabel: item.amountLabel,
        kcal,
      };
    });
    widgetUpdateCategories(categories);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.quickLogHistory]);

  /**
   * v1.7+: 運動で kcal 目標が伸びたとき、PFC ターゲットも **現在比率を維持** して
   * 比例スケールさせる (MyFitnessPal 等のデフォルトと同方式)。
   * baseTarget が 0 のときは比率計算できないので base PFC をそのまま返す。
   */
  const todayAdjustedPfc = useMemo(() => {
    const base = profile.targetCalories;
    if (base <= 0) {
      return {
        protein: profile.targetProtein,
        fat: profile.targetFat,
        carbs: profile.targetCarbs,
      };
    }
    const ratio = todayAdjustedTargetKcal / base;
    return {
      protein: Math.round(profile.targetProtein * ratio),
      fat: Math.round(profile.targetFat * ratio),
      carbs: Math.round(profile.targetCarbs * ratio),
    };
  }, [
    profile.targetCalories,
    profile.targetProtein,
    profile.targetFat,
    profile.targetCarbs,
    todayAdjustedTargetKcal,
  ]);
  // ── iOS ウィジェット: 今日の値と9つのキーを同期 ─────────────────────────────
  // 中身はホームと同じ: のこり = 調整込みの今日の目標 − 食べた量、PFC も調整込みの目標。
  // キーはホームの ⭐️ と同じ並び (足りなければ食材タブ)。読み込み前の初期値は書かない。
  const iosWidgetKeys = useMemo(
    () => {
      const opts = {
        registry: buildRegistry(settings.foodRegion ?? 'ja', settings.uiLanguage),
        pins: settings.frequentPins,
        hidden: settings.frequentHidden,
        myFoods: settings.myFoods,
        nowISO: new Date().toISOString(),
      };
      const history = settings.quickLogHistory as QuickLogHistoryMap | undefined;
      return {
        favorites: buildIosWidgetKeys('favorites', history, opts),
        ingredients: buildIosWidgetKeys('ingredients', history, opts),
      };
    },
    // 記録のたびに順位が動くのは履歴の変化で拾い、日をまたいだ順位の減衰は todayKey で取り直す
    [settings.quickLogHistory, settings.frequentPins, settings.frequentHidden, settings.myFoods, settings.foodRegion, settings.uiLanguage, todayKey],
  );
  useEffect(() => {
    if (!isHydrated) return;
    iosWidgetSyncState({
      v: 1,
      dateKey: todayKey,
      consumed: toWidgetMacro(todayMacro),
      target: toWidgetMacro({ kcal: todayAdjustedTargetKcal, ...todayAdjustedPfc }),
      lang: settings.uiLanguage ?? 'ja',
      keys: iosWidgetKeys.favorites,
      keysIngredient: iosWidgetKeys.ingredients,
    });
  }, [isHydrated, todayKey, todayMacro, todayAdjustedTargetKcal, todayAdjustedPfc, settings.uiLanguage, iosWidgetKeys]);

  const todayDailyActivity = useMemo<DailyActivitySummary | null>(
    () => dailyActivities.find((d) => d.date === todayKey) ?? null,
    [dailyActivities, todayKey]
  );

  // 今週の調整を始める。日曜が終わると weekKey が変わり自動で切れる。
  const startWeeklyBalance = useCallback(() => {
    const next: AppSettings = {
      ...settings,
      kcalWeeklyBalanceWeekKey: weekKey,
      kcalCarryoverDismissedDate: todayKey,
    };
    setSettings(next);
    persist(profile, logs, next, weights, bodyFatEntries);
  }, [settings, weekKey, todayKey, profile, logs, weights, bodyFatEntries, persist]);

  // 今週の調整をやめる (旧プランのフィールドもここで掃除する)
  const stopWeeklyBalance = useCallback(() => {
    const next: AppSettings = {
      ...settings,
      kcalWeeklyBalanceWeekKey: undefined,
      kcalCarryoverStartDate: undefined,
      kcalCarryoverDailyAmount: undefined,
      kcalCarryoverDaysTotal: undefined,
      kcalCarryoverDismissedDate: todayKey,
    };
    setSettings(next);
    persist(profile, logs, next, weights, bodyFatEntries);
  }, [settings, todayKey, profile, logs, weights, bodyFatEntries, persist]);

  const dismissWeeklyBalanceBanner = useCallback(() => {
    const next: AppSettings = { ...settings, kcalCarryoverDismissedDate: todayKey };
    setSettings(next);
    persist(profile, logs, next, weights, bodyFatEntries);
  }, [settings, todayKey, profile, logs, weights, bodyFatEntries, persist]);

  return {
    profile,
    logs,
    todayKey,
    refreshToday,
    todayLogs,
    todayMacro,
    exerciseLogs,
    todayExerciseLogs,
    todayGrossExerciseKcal,
    todayNetExerciseKcal,
    todayAdjustedTargetKcal,
    todayAdjustedPfc,
    dailyActivities,
    todayDailyActivity,
    logExercise,
    deleteExerciseLog,
    restoreExerciseLog,
    addExerciseLogFromHealth,
    upsertDailyActivity,
    ingestHealthSyncResult,
    settings,
    weights,
    bodyFatEntries,
    selectedMode,
    feedback,
    undoState,
    isHydrating: !isHydrated,
    isPersisting: persistMutation.isPending,
    setSelectedMode,
    loggingDate,
    setLoggingDate,
    identityLogSheet,
    openIdentityLogSheet,
    closeIdentityLogSheet,
    submitIdentityLog,
    quickLogIdentity,
    undoLastLog,
    dismissUndo,
    deleteLog,
    updateProfileValues,
    updateSettingsValues,
    setFrequentPinned,
    moveFrequentPin,
    moveFrequentPinTo,
    setFrequentHidden,
    setMyFoods,
    recordDirectInputLog,
    recordMyFood,
    // KPI計装 Layer 1 (docs/ROADMAP.md §3.0)
    recordSearchMissEvent,
    bumpDiagnostic,
    resetDiagnostics,
    editSearchMissEvent,
    removeSearchMissEvent,
    weeklyBalance,
    weeklyBalanceActive,
    weeklyAdjustmentKcal,
    showWeeklyBalanceBanner,
    startWeeklyBalance,
    stopWeeklyBalance,
    dismissWeeklyBalanceBanner,
    addWeightEntry,
    addBodyFatEntry,
    getMealSlot,
    markIntroSeen,
    markPaywallSeen,
    markHealthConnectSeen,
    markTrialIntroSeen,
    markTrialReminderSeen,
    completePurchase,
    startTrial,
    restorePurchase,
    setOnboardingStep,
    completeOnboarding,
    resetOnboarding,
    noop,
    pushLog,
    replaceLog,
  };
});
