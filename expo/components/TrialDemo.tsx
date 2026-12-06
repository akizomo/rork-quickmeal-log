/**
 * TrialDemo — 無料期間の案内 (/trial-intro) で見せる記録デモ。
 *
 * イラストではなく**実際のホームの部品** (HomeHeader / HomeWater / DaySummaryView / Tabs / 9ボタン / Toast) を、
 * 端末の画面の大きさで組んで端末の枠に入れ、丸ごと縮めて出す。目標はいま登録した本人の値、記録される量は
 * 9ボタンをタップしたときと同じ計算 (resolveLog) を通す。
 *
 * 見せるだけで、指は通さない。記録も保存もしない (app-state の書き込みは呼ばない)。
 * 「動きを減らす」設定では、記録し終えた場面で止める。
 */
import React, { memo, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Reanimated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DaySummaryView } from '@/components/DaySummary';
import { HomeHeader } from '@/components/HomeScreen';
import { HomeWater } from '@/components/HomeWater';
import { QuickLogGrid, QuickLogKeyView, useQuickLogKeyMetrics, QUICK_LOG_TOKENS, type QuickLogKeyMetrics } from '@/components/QuickLogSection';
import { buildRegistry } from '@/constants/identity';
import { Icon, IconButton, Label, Tabs, Toast, useTheme } from '@/design-system';
import { duration } from '@/design-system/tokens/primitives/motion';
import { physicalSpring } from '@/design-system/tokens/primitives/motion-physics';
import { useLocale } from '@/hooks/useLocale';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useT } from '@/hooks/useT';
import { useAppState } from '@/providers/app-state-provider';
import type { BucketDef, BucketKey } from '@/types/identity';
import { logDraftToFoodLog } from '@/utils/identity-log-bridge';
import { resolveLog } from '@/utils/identity-resolver';
import { getLogAmountSummary, getLogDisplayInfo } from '@/utils/log-display';
import { formatDateKey } from '@/utils/nutrition';

/** デモで順にタップするキー (食材タブ) */
const DEMO_TAPS: BucketKey[] = ['staple', 'fatty_protein', 'dairy_soy'];
// デモの進行 (ms)。画面遷移の motion トークンではなく、場面を読ませるための間合い
const FIRST_TAP_MS = 900;
const TAP_INTERVAL_MS = 1900;
const TOAST_MS = 1400;
const REST_MS = 2600;
// 端末の枠の寸法 (縮める前の pt)。画面そのものは使っている端末と同じ大きさ
const BEZEL = 12;
const SCREEN_RADIUS = 54;
const ISLAND = { width: 124, height: 36, top: 11 };
/** 画面上部の余白が取れない端末で使う、状態バーの高さ */
const STATUS_BAR_MIN = 54;

function DemoKey({ item, metrics, taps }: { item: BucketDef; metrics: QuickLogKeyMetrics; taps: number }) {
  const t = useTheme();
  const scale = useSharedValue(1);
  const touch = useSharedValue(0);
  useEffect(() => {
    if (taps === 0) return;
    scale.set(withSequence(
      withTiming(0.92, { duration: duration.fast }),
      withSpring(1, { ...physicalSpring.pop, reduceMotion: ReduceMotion.System }),
    ));
    // 指が触れた場所が分かるように、キーの上に丸い影を一瞬出す (デモだけ)
    touch.set(withSequence(withTiming(1, { duration: duration.fast }), withTiming(0, { duration: duration.xlong })));
  }, [taps, scale, touch]);
  const touchStyle = useAnimatedStyle(() => ({ opacity: touch.get() * 0.18, transform: [{ scale: 0.6 + touch.get() * 0.4 }] }));
  return (
    <View>
      <QuickLogKeyView item={item} metrics={metrics} scale={scale} />
      <Reanimated.View style={[styles.touch, { backgroundColor: t.colors.content.primary }, touchStyle]} />
    </View>
  );
}

export const TrialDemo = memo(function TrialDemo() {
  const t = useTheme();
  const tr = useT();
  const { profile } = useAppState();
  const { foodRegion, uiLanguage } = useLocale();
  const reduceMotion = useReduceMotion();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const dayPosition = useSharedValue(0);
  const [today] = useState(() => new Date());
  const metrics = useQuickLogKeyMetrics();
  const [frame, setFrame] = useState({ width: 0, height: 0 });

  const registry = useMemo(() => buildRegistry(foodRegion, uiLanguage), [foodRegion, uiLanguage]);
  const keys = useMemo(() => registry.buckets.filter((b) => b.tab === 'ingredient'), [registry]);

  const todayKey = formatDateKey(today);
  const records = useMemo(
    () =>
      DEMO_TAPS.flatMap((bucket) => {
        const identity = registry.byBucket[bucket]?.[0];
        if (!identity) return [];
        const draft = resolveLog({ originIdentityId: identity.id });
        const log = logDraftToFoodLog(
          draft,
          { id: `demo-${bucket}`, date: todayKey, timestamp: today.toISOString(), mealSlot: 'lunch' },
          uiLanguage,
        );
        return [{ bucket, log, title: getLogDisplayInfo(log, uiLanguage).title, amount: getLogAmountSummary(log, uiLanguage) }];
      }),
    [registry, uiLanguage, today, todayKey],
  );

  // 何件目まで記録したか / いまトーストを出しているか
  const [step, setCount] = useState(0);
  const [toast, setToast] = useState(false);
  const count = reduceMotion ? records.length : step;

  useEffect(() => {
    if (reduceMotion) return;
    let timers: ReturnType<typeof setTimeout>[] = [];
    const run = () => {
      timers.forEach(clearTimeout);
      timers = [];
      setCount(0);
      setToast(false);
      records.forEach((_, i) => {
        const at = FIRST_TAP_MS + i * TAP_INTERVAL_MS;
        timers.push(setTimeout(() => { setCount(i + 1); setToast(true); }, at));
        timers.push(setTimeout(() => setToast(false), at + TOAST_MS));
      });
      timers.push(setTimeout(run, FIRST_TAP_MS + records.length * TAP_INTERVAL_MS + REST_MS));
    };
    run();
    return () => timers.forEach(clearTimeout);
  }, [records, reduceMotion]);

  const macro = records.slice(0, count).reduce(
    (sum, r) => ({
      kcal: sum.kcal + r.log.macro.kcal,
      protein: sum.protein + r.log.macro.protein,
      fat: sum.fat + r.log.macro.fat,
      carbs: sum.carbs + r.log.macro.carbs,
    }),
    { kcal: 0, protein: 0, fat: 0, carbs: 0 },
  );
  const target = profile.targetCalories;
  const last = records[Math.max(0, count - 1)];

  const outerWidth = screenWidth + BEZEL * 2;
  const outerHeight = screenHeight + BEZEL * 2;
  const fit = frame.width > 0 ? Math.min(frame.width / outerWidth, frame.height / outerHeight) : 0;
  const statusBar = Math.max(insets.top, STATUS_BAR_MIN);

  return (
    <View
      style={styles.outer}
      onLayout={(e) => setFrame({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      accessible
      accessibilityRole="image"
      accessibilityLabel={tr('trialIntro.demoA11y')}
      testID="trial-demo"
    >
      {fit > 0 ? (
        <View
          style={{ width: outerWidth * fit, height: outerHeight * fit }}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <View
            style={[
              styles.phone,
              {
                width: outerWidth,
                height: outerHeight,
                padding: BEZEL,
                borderRadius: SCREEN_RADIUS + BEZEL,
                backgroundColor: t.colors.surface.inverse,
                transform: [{ scale: fit }],
              },
            ]}
          >
            <View style={{ flex: 1, overflow: 'hidden', borderRadius: SCREEN_RADIUS, backgroundColor: t.colors.surface.default }}>
              <HomeWater ratio={target > 0 ? macro.kcal / target : 0} height={screenHeight} />
              {/* 状態バー */}
              <View style={{ height: statusBar, flexDirection: 'row', alignItems: 'center', paddingHorizontal: t.spacing['8'] }}>
                <Label maxFontSizeMultiplier={1}>9:41</Label>
              </View>
              <View style={{ paddingHorizontal: t.spacing['4'], paddingTop: t.spacing['2'] }}>
                <HomeHeader
                  viewedDate={today}
                  today={today}
                  logs={records.slice(0, count).map((r) => r.log)}
                  exerciseLogs={[]}
                  baseTargetKcal={target}
                  profile={profile}
                  weeklyAdjustmentKcal={0}
                  onDayPress={() => undefined}
                  dayPosition={dayPosition}
                />
              </View>
              <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: t.spacing['4'] }}>
                <DaySummaryView
                  macro={macro}
                  targetKcal={target}
                  exerciseKcal={0}
                  pfc={{ protein: profile.targetProtein, fat: profile.targetFat, carbs: profile.targetCarbs }}
                />
              </View>
              <View style={{ paddingHorizontal: QUICK_LOG_TOKENS.sectionPaddingHorizontal }}>
                <View style={styles.tabsRow}>
                  <Tabs
                    variant="compact"
                    items={[
                      { key: 'ingredient' as const, label: tr('quicklog.tabs.ingredient') },
                      { key: 'dish' as const, label: tr('quicklog.tabs.dish') },
                    ]}
                    value="ingredient"
                    onChange={() => undefined}
                    style={{ flex: 1 }}
                  />
                  <IconButton icon="search" size="lg" variant="ghost" tone="secondary" onPress={() => undefined} accessibilityLabel={tr('quicklog.a11y.search')} />
                </View>
                <QuickLogGrid
                  categories={keys}
                  renderKey={(item) => (
                    <DemoKey
                      item={item}
                      metrics={metrics}
                      taps={records.slice(0, count).filter((r) => r.bucket === item.key).length}
                    />
                  )}
                />
              </View>
              <View style={{ alignItems: 'center', paddingTop: t.spacing['4'], paddingBottom: Math.max(insets.bottom, t.spacing['5']) }}>
                <Icon name="chevronUp" size={20} color={t.colors.content.secondary} />
                <Label size="sm" tone="secondary">{tr('dayLog.cue', { count })}</Label>
              </View>
              <View style={styles.toast}>
                <Toast visible={toast && !reduceMotion} message={last ? tr('undoToast.recorded', { label: last.title }) : ''} emphasis={last?.title} description={last?.amount} />
              </View>
              {/* 端末の切り欠き。Android は小さなカメラ穴にする */}
              <View
                style={[
                  styles.island,
                  Platform.OS === 'ios'
                    ? { top: ISLAND.top, width: ISLAND.width, height: ISLAND.height }
                    : { top: ISLAND.top + 6, width: 18, height: 18 },
                  { borderRadius: t.radius.full, backgroundColor: t.colors.surface.inverse },
                ]}
              />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  outer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  phone: { position: 'absolute', top: 0, left: 0, transformOrigin: '0% 0%' },
  toast: { position: 'absolute', left: 20, right: 20, bottom: 24 },
  island: { position: 'absolute', alignSelf: 'center' },
  tabsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: QUICK_LOG_TOKENS.segmentBottomSpacing },
  touch: { position: 'absolute', alignSelf: 'center', top: 4, bottom: 4, aspectRatio: 1, borderRadius: 999 },
});
