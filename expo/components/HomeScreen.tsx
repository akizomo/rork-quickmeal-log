import { useFocusEffect, useRouter } from 'expo-router';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/hooks/useT';
import Reanimated, { FadeIn, ReduceMotion, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { DaySummary } from '@/components/DaySummary';
import { HomeSummaryContext } from '@/components/home-summary-context';
import { DayLogBottomSheet, FULL_RATIO, PEEK_HEIGHT_PX, type DayLogBottomSheetRef, type LogPageMode } from '@/components/DayLogBottomSheet';
import { HomeDatePager, type HomeDatePagerRef } from '@/components/HomeDatePager';
import { HomeTour } from '@/components/HomeTour';
import { HomeWater } from '@/components/HomeWater';
import { SpringFill } from '@/components/motion/SpringFill';
import { SwipedContext, useSwipeGuard } from '@/components/swipe-guard';
import { UndoToast } from '@/components/UndoToast';
import { IconButton, Label, useTheme, type Theme } from '@/design-system';
import { duration, spring } from '@/design-system/tokens/primitives/motion';
import { radius } from '@/design-system/tokens/primitives/radius';
import { fontScale, fontSize as fs } from '@/design-system/tokens/primitives/typography';
import { useDayStatus } from '@/hooks/useDayStatus';
import { useAppState } from '@/providers/app-state-provider';
import { useHealthSyncContext } from '@/providers/health-sync-provider';
import { TRIAL_DURATION_DAYS, TRIAL_REMINDER_DAYS } from '@/constants/onboarding';
import { calorieBudgetLevel, getEffectiveSubscriptionStatus, trialDaysRemaining, adjustedTargetKcal, calcBaselineActiveKcal, stepsToActiveKcal } from '@/utils/goals';
import { formatDateKey } from '@/utils/nutrition';
import { diffInDays, formatShortDay, isSameDay, sumForDate } from '@/utils/history';

/** ログを開いたとき、数値まわりを置く位置 (安全領域の下から。上端の下向き矢印の下) と、大きい数字の縮み方 */
const SUMMARY_TOP = 40;
const SUMMARY_HERO_SCALE = 0.62;

/** ホーム上部 (プロフィール・日付と週のバー・実績)。無料期間の案内の記録デモ (TrialDemo) でも使う。 */
export const HomeHeader = memo(function Header({
  viewedDate,
  today,
  logs,
  exerciseLogs,
  baseTargetKcal,
  profile,
  dailyActivities,
  weeklyAdjustmentKcal,
  onDayPress,
  dayPosition,
}: {
  dayPosition: SharedValue<number>;
  viewedDate: Date;
  today: Date;
  logs: import('@/types/nutrition').FoodLog[];
  exerciseLogs: import('@/types/nutrition').ExerciseLog[];
  baseTargetKcal: number;
  profile: import('@/types/nutrition').UserProfile;
  dailyActivities?: import('@/types/nutrition').DailyActivitySummary[];
  weeklyAdjustmentKcal: number;
  onDayPress: (dateKey: string) => void;
}) {
  const router = useRouter();
  const t = useTheme();
  const tr = useT();
  const styles = useMemo(() => makeStyles(t), [t]);
  const { settings } = useAppState();
  const avatarScale = useRef(new Animated.Value(0.88)).current;

  useEffect(() => {
    Animated.spring(avatarScale, {
      toValue: 1,
      useNativeDriver: true,
      ...spring.pop,
    }).start();
  }, [avatarScale]);

  const isToday = isSameDay(viewedDate, today);
  const dateLabel = useMemo(() => formatShortDay(viewedDate, settings.uiLanguage), [viewedDate, settings.uiLanguage]);

  const showTrialBadge = useMemo(() => {
    if (getEffectiveSubscriptionStatus(settings, TRIAL_DURATION_DAYS) !== 'trialing') return false;
    const remaining = trialDaysRemaining(settings, TRIAL_DURATION_DAYS);
    return remaining > 0 && remaining <= TRIAL_REMINDER_DAYS;
  }, [settings]);

  return (
    <View style={styles.headerRow}>
      <Animated.View style={{ transform: [{ scale: avatarScale }] }}>
        <IconButton
          icon="user"
          size="lg"
          variant="ghost"
          onPress={() => router.push('/status')}
          testID="avatar-button"
          accessibilityLabel={tr('home.a11y.profile')}
        >
          {showTrialBadge ? <View style={styles.avatarBadge} testID="avatar-trial-badge" /> : null}
        </IconButton>
      </Animated.View>
      {/* 週の7本のバーと、その上に日付。過去日は日付が太字になり「今日へ ›」が出る */}
      <View style={styles.headerCenter}>
        <View style={styles.dateRow}>
          {/* 日付は入れ替わるたびに薄れて現れる (バーの伸び縮みと同じ長さ) */}
          <Reanimated.Text
            key={dateLabel}
            entering={FadeIn.duration(duration.short).reduceMotion(ReduceMotion.System)}
            style={[styles.headerDate, !isToday && styles.headerDatePast]}
            maxFontSizeMultiplier={fontScale.chrome}
            testID="header-date-label"
          >
            {dateLabel}
          </Reanimated.Text>
          {!isToday ? (
            <Reanimated.View entering={FadeIn.duration(duration.short).reduceMotion(ReduceMotion.System)}>
              <Pressable onPress={() => onDayPress(formatDateKey(today))} hitSlop={8} accessibilityRole="button" testID="header-back-to-today">
                <Label size="sm" tone="link" maxFontSizeMultiplier={fontScale.chrome}>{tr('home.backToToday')}</Label>
              </Pressable>
            </Reanimated.View>
          ) : null}
        </View>
        <WeekBars
          dayPosition={dayPosition}
          today={today}
          viewedDate={viewedDate}
          logs={logs}
          exerciseLogs={exerciseLogs}
          baseTargetKcal={baseTargetKcal}
          profile={profile}
          dailyActivities={dailyActivities}
          weeklyAdjustmentKcal={weeklyAdjustmentKcal}
          onDayPress={onDayPress}
        />
      </View>
      <IconButton
        icon="barChart"
        size="lg"
        variant="ghost"
        onPress={() => router.push('/stats')}
        testID="stats-link"
        accessibilityLabel={tr('home.a11y.stats')}
      />
    </View>
  );
});

/**
 * 週の7本の細いバー (PRD v1.25 §6.10)。各日の水位の縮図: 目標に対して食べたぶんだけ塗る。
 * 目標を超えた日は暖色。曜日の文字は置かない。タップでその日へ。表示中の日は長く太く、ほかは薄い。
 * 太さは日送りの指に付いて、隣のバーへ連続的に移る。
 */
function WeekBars({
  dayPosition,
  today,
  viewedDate,
  logs,
  exerciseLogs,
  baseTargetKcal,
  profile,
  dailyActivities,
  weeklyAdjustmentKcal,
  onDayPress,
}: {
  dayPosition: SharedValue<number>;
  today: Date;
  viewedDate: Date;
  logs: import('@/types/nutrition').FoodLog[];
  exerciseLogs: import('@/types/nutrition').ExerciseLog[];
  baseTargetKcal: number;
  profile: import('@/types/nutrition').UserProfile;
  dailyActivities?: import('@/types/nutrition').DailyActivitySummary[];
  weeklyAdjustmentKcal: number;
  onDayPress?: (dateKey: string) => void;
}) {
  const t = useTheme();
  const tr = useT();
  const styles = useMemo(() => makeStyles(t), [t]);
  const weekDayLabels = tr('home.weekDays', { returnObjects: true }) as string[];

  const weekDays = useMemo(() => {
    const dow = today.getDay();
    const monday = new Date(today);
    monday.setDate(today.getDate() - ((dow + 6) % 7));
    monday.setHours(0, 0, 0, 0);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return d;
    });
  }, [today]);

  const todayKey = formatDateKey(today);
  const baselineActiveKcal = useMemo(() => calcBaselineActiveKcal(profile), [profile]);

  return (
    <View style={styles.weekBars}>
      {weekDays.map((day, i) => {
        const dk = formatDateKey(day);
        const isToday = dk === todayKey;
        const isFuture = dk > todayKey;
        const consumed = sumForDate(logs, dk).kcal;
        const da = (dailyActivities ?? []).find((d) => d.date === dk);
        const measuredActiveKcal = da
          ? da.activeKcal > 0
            ? da.activeKcal
            : stepsToActiveKcal(da.steps, profile.currentWeightKg)
          : null;
        const activityCtx = {
          measuredActiveKcal,
          baselineActiveKcal,
          rawActiveKcal: da?.activeKcal ?? 0,
        };
        const target = adjustedTargetKcal(baseTargetKcal, exerciseLogs, dk, activityCtx)
          + (isToday ? weeklyAdjustmentKcal : 0);

        const ratio = !isFuture && consumed > 0 && target > 0 ? consumed / target : 0;
        const fill = Math.min(ratio, 1);
        const level = calorieBudgetLevel(ratio);
        const tappable = !isFuture;
        return (
          <Pressable
            key={dk}
            style={({ pressed }) => [styles.weekBarHit, pressed && tappable && { opacity: 0.6 }]}
            onPress={tappable ? () => onDayPress?.(dk) : undefined}
            hitSlop={{ top: 16, bottom: 16, left: 3, right: 3 }}
            accessibilityRole={tappable ? 'button' : undefined}
            accessibilityLabel={tappable ? `${tr('home.a11y.dayRecord', { day: weekDayLabels[i] })}, ${Math.round(ratio * 100)}%` : undefined}
          >
            <WeekBarTrack
              dayPosition={dayPosition}
              offset={diffInDays(day, today)}
              future={isFuture}
              style={[styles.weekBarTrack, { backgroundColor: t.colors.nutrition.calorie.track }]}
            >
              <SpringFill
                fraction={fill}
                style={{
                  borderRadius: radius.full,
                  backgroundColor: t.colors.nutrition.calorie[level].graphic,
                }}
              />
            </WeekBarTrack>
          </Pressable>
        );
      })}
    </View>
  );
}

/** バーの大きさと濃さ: ふだん → 表示中の日。表示中の日は長く太く、ほかは薄くして差を出す */
const WEEK_BAR = { width: 16, height: 4, opacity: 0.7 };
const WEEK_BAR_VIEWED = { width: 34, height: 8, opacity: 1 };
/** これから来る日の濃さの上限 */
const WEEK_BAR_FUTURE_OPACITY = 0.5;

/** 週のバー1本の地。日送りの位置がこの日に近いほど太い */
function WeekBarTrack({ dayPosition, offset, future, style, children }: {
  dayPosition: SharedValue<number>;
  offset: number;
  future: boolean;
  style: React.ComponentProps<typeof Reanimated.View>['style'];
  children: React.ReactNode;
}) {
  const size = useAnimatedStyle(() => {
    const near = Math.max(0, 1 - Math.abs(dayPosition.get() - offset));
    return {
      width: WEEK_BAR.width + (WEEK_BAR_VIEWED.width - WEEK_BAR.width) * near,
      height: WEEK_BAR.height + (WEEK_BAR_VIEWED.height - WEEK_BAR.height) * near,
      opacity: future ? WEEK_BAR_FUTURE_OPACITY : WEEK_BAR.opacity + (WEEK_BAR_VIEWED.opacity - WEEK_BAR.opacity) * near,
    };
  });
  return <Reanimated.View style={[style, size]}>{children}</Reanimated.View>;
}

/** これだけ縦に動いたら、上下のスワイプとして扱う */
const VERTICAL_START_PX = 12;
/** 縦の動きが横のこの倍を超えたら縦とみなす (1 = 45°で二分) */
const VERTICAL_DOMINANCE = 1;
/** これだけ下に引いて離すと更新する */
const PULL_REFRESH_PX = 90;

export function HomeScreen() {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);
  const [viewedDate, setViewedDate] = useState<Date>(() => new Date());
  const dayLogSheetRef = useRef<DayLogBottomSheetRef>(null);
  const homeDatePagerRef = useRef<HomeDatePagerRef>(null);
  // ログと収支は同じページの中身違い。「のこり」を押すと収支、手がかりと「食べた量」はログ
  const [pageMode, setPageMode] = useState<LogPageMode>('log');
  const showLogMode = useCallback(() => setPageMode('log'), []);
  const openDayLogSheet = useCallback(() => {
    setPageMode('log');
    dayLogSheetRef.current?.snapToFull();
  }, []);
  const { logs, exerciseLogs, profile, dailyActivities, weeklyAdjustmentKcal, refreshToday, todayKey } = useAppState();
  // 日付が変わったら今日も進める (週のバーの位置は今日からの日数で合わせる)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const today = useMemo(() => new Date(), [todayKey]);
  const dayPosition = useSharedValue(0);
  const handleDayPress = useCallback((dateKey: string) => {
    homeDatePagerRef.current?.jumpToDate(new Date(dateKey));
  }, []);

  const healthSync = useHealthSyncContext();
  useFocusEffect(
    useCallback(() => {
      healthSync.syncIfDue().catch(() => undefined);
    }, [healthSync])
  );

  // ホームの上下の指: 上 = ログのページを引き出す (指に付いてくる) / 下 = 引いて更新 (日付の繰り上げ + ヘルス同期)。
  // 横の動きは日送り・タブの切り替えに譲る
  const [pull, setPull] = useState(0);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const refreshing = manualRefreshing || healthSync.syncing;
  const onRefresh = useCallback(async () => {
    setManualRefreshing(true);
    try {
      refreshToday();
      if (healthSync.supported && healthSync.status === 'authorized') {
        await healthSync.syncNow();
      }
    } finally {
      setManualRefreshing(false);
    }
  }, [healthSync, refreshToday]);
  const directionRef = useRef<'up' | 'down'>('up');
  // 縦か横かは、指が VERTICAL_START_PX 動いた時点の向きで一度だけ決める。
  // 以前は「縦12px」と「横12px」のどちらに先に届くかの競争で、斜めの指が逆に取られやすかった。
  // さらに横の日送り (ネイティブのスクロール) は別に動くので、縦に決まったら日送りを止める
  const touchStartRef = useRef({ x: 0, y: 0 });
  const verticalActiveRef = useRef(false);
  const verticalPan = Gesture.Pan()
    .runOnJS(true)
    .manualActivation(true)
    .onTouchesDown((e) => {
      const touch = e.allTouches[0];
      if (touch) touchStartRef.current = { x: touch.absoluteX, y: touch.absoluteY };
    })
    .onTouchesMove((e, manager) => {
      const touch = e.allTouches[0];
      if (!touch) return;
      const dx = touch.absoluteX - touchStartRef.current.x;
      const dy = touch.absoluteY - touchStartRef.current.y;
      if (Math.hypot(dx, dy) < VERTICAL_START_PX) return;
      if (Math.abs(dy) > Math.abs(dx) * VERTICAL_DOMINANCE) {
        // 向きもここで決める (manualActivation では onStart の translationY が 0 で届くため)
        directionRef.current = dy < 0 ? 'up' : 'down';
        manager.activate();
      } else {
        manager.fail();
      }
    })
    .onStart(() => {
      verticalActiveRef.current = true;
      homeDatePagerRef.current?.setScrollLocked(true);
      if (directionRef.current === 'up') {
        setPageMode('log');
        dayLogSheetRef.current?.startDrag();
      }
    })
    // 移動量は指を置いた位置から測る (manualActivation の translation は判定前の動きを含まず、指より遅れて付いてくる)
    .onUpdate((e) => {
      const dy = e.absoluteY - touchStartRef.current.y;
      if (directionRef.current === 'up') dayLogSheetRef.current?.moveDrag(dy);
      else setPull(Math.max(0, Math.min(1, dy / PULL_REFRESH_PX)));
    })
    .onFinalize((e, success) => {
      // 横に決まった指 (始まらずに終わった) は何もしない
      if (!verticalActiveRef.current) return;
      verticalActiveRef.current = false;
      const dy = e.absoluteY - touchStartRef.current.y;
      if (directionRef.current === 'up') {
        if (dy < 0) dayLogSheetRef.current?.endDrag(dy, success ? e.velocityY / 1000 : 0);
      } else {
        if (success && dy >= PULL_REFRESH_PX) void onRefresh();
        setPull(0);
      }
      directionRef.current = 'up';
      homeDatePagerRef.current?.setScrollLocked(false);
    });
  const swipeGuard = useSwipeGuard();

  // ログのページで上に残る数値まわりを下へ引いても閉じる (ここはページの外に重ねて描いている)
  const summaryPan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetY(VERTICAL_START_PX)
    .failOffsetX([-VERTICAL_START_PX, VERTICAL_START_PX])
    .onStart(() => dayLogSheetRef.current?.startDrag())
    .onUpdate((e) => dayLogSheetRef.current?.moveDrag(Math.max(0, e.translationY - VERTICAL_START_PX)))
    .onFinalize((e, success) => {
      if (e.translationY > 0) {
        dayLogSheetRef.current?.endDrag(Math.max(0, e.translationY - VERTICAL_START_PX), success ? e.velocityY / 1000 : 0);
      }
    });

  // 画面全体の水位 (表示中の日の 食べた量 ÷ 目標)
  const { ratio } = useDayStatus(viewedDate);
  const [pageHeight, setPageHeight] = useState(0);
  const onPageLayout = useCallback((e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    setPageHeight((prev) => (Math.abs(prev - h) > 0.5 ? h : prev));
  }, []);

  // ログのページの縦位置。ページと同じ値でホームを上へ押し出す (TikTok のような縦のページ送り。PRD v1.25 §6.10)
  const { height: screenHeight } = useWindowDimensions();
  const closedY = Math.round(screenHeight * FULL_RATIO) - PEEK_HEIGHT_PX;
  const [logPageY] = useState(() => new Animated.Value(closedY));
  const homeY = logPageY.interpolate({ inputRange: [0, closedY], outputRange: [-closedY, 0], extrapolate: 'clamp' });

  // ログを開くとき、数値まわりだけは画面に残り、縮みながら上へ移る。
  // 本物は押し出されるホームの中にあるので隠し、同じ値 (logPageY) で動く複製をページの上に重ねる。指に付いてくる。
  const insets = useSafeAreaInsets();
  const [anchors, setAnchors] = useState<Record<string, { y: number; height: number }>>({});
  const [heroHeight, setHeroHeight] = useState(0);
  const [logOpen, setLogOpen] = useState(false);
  const slideRef = useRef<React.ComponentRef<typeof View>>(null);
  const openBalance = useCallback(() => { setPageMode('balance'); dayLogSheetRef.current?.snapToFull(); }, []);
  const reportSummary = useCallback((dateKey: string, y: number, height: number) => {
    if (height <= 0) return;
    setAnchors((prev) => (prev[dateKey]?.y === y && prev[dateKey]?.height === height ? prev : { ...prev, [dateKey]: { y, height } }));
  }, []);
  const anchor = anchors[formatDateKey(viewedDate)];
  const moving = logPageY.interpolate({ inputRange: [closedY - 1, closedY], outputRange: [1, 0], extrapolate: 'clamp' });
  const still = logPageY.interpolate({ inputRange: [closedY - 1, closedY], outputRange: [0, 1], extrapolate: 'clamp' });
  const hasAnchor = anchor != null;
  const summaryContext = useMemo(
    () => ({ originalOpacity: hasAnchor ? still : 1, rootRef: slideRef, report: reportSummary, openBalance }),
    // still は logPageY と closedY だけで決まる
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasAnchor, closedY, reportSummary, openBalance],
  );
  const progressRange = { inputRange: [0, closedY], extrapolate: 'clamp' as const };
  // ログのページに残らないもの (ヘッダー・お知らせ・タブ・キー) は、開き始めで消え、閉じる終わりに現れる。
  // 上へ寄る数値とキーが重なって見えないよう、3割動くまでに消し切る
  const contentFade = logPageY.interpolate({ inputRange: [closedY * 0.7, closedY], outputRange: [0, 1], extrapolate: 'clamp' });
  const heroShrink = heroHeight * (1 - SUMMARY_HERO_SCALE);
  const compactHeight = anchor ? anchor.height - heroShrink : 0;

  return (
    <HomeSummaryContext.Provider value={summaryContext}>
    <View style={styles.page} testID="home-screen" onLayout={onPageLayout}>
      {/* 水は動かさない。ページの地として残り、ログのページの地の色へそのまま重なる (途中に段差を作らない) */}
      <HomeWater ratio={ratio} height={pageHeight} />
      <Animated.View style={[styles.slide, { transform: [{ translateY: homeY }] }]}>
      <View ref={slideRef} style={styles.slide} collapsable={false}>
      <Animated.View style={[styles.safeArea, { opacity: contentFade }]}>
      <GestureDetector gesture={verticalPan}>
      <View style={styles.safeArea} collapsable={false} {...swipeGuard.handlers}>
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <View style={styles.headerWrap}>
          <HomeHeader
            viewedDate={viewedDate}
            today={today}
            logs={logs}
            exerciseLogs={exerciseLogs}
            baseTargetKcal={profile.targetCalories}
            profile={profile}
            dailyActivities={dailyActivities}
            weeklyAdjustmentKcal={weeklyAdjustmentKcal}
            onDayPress={handleDayPress}
            dayPosition={dayPosition}
          />
        </View>
        {pull > 0 || refreshing ? (
          <View pointerEvents="none" style={styles.refreshSpot} testID="home-refresh">
            <ActivityIndicator color={t.colors.action.primary.default} animating={refreshing || pull >= 1} hidesWhenStopped={false} style={{ opacity: refreshing ? 1 : pull }} />
          </View>
        ) : null}
        <SwipedContext.Provider value={swipeGuard.swiped}>
          <HomeDatePager ref={homeDatePagerRef} position={dayPosition} onViewedDateChange={setViewedDate} onFoodPress={openDayLogSheet} />
        </SwipedContext.Provider>
      </SafeAreaView>
      </View>
      </GestureDetector>
      </Animated.View>
      </View>
      </Animated.View>
      <DayLogBottomSheet
        ref={dayLogSheetRef}
        viewedDate={viewedDate}
        translateY={logPageY}
        summaryHeight={compactHeight}
        onOpenChange={setLogOpen}
        mode={pageMode}
        onOpenFromCue={showLogMode}
      />
      {anchor ? (
        // 画面に残る複製。ログが開いている間は数字と消費を押せる。それ以外の指は下のページに通す
        <GestureDetector gesture={summaryPan}>
        <Animated.View
          pointerEvents={logOpen ? 'box-none' : 'none'}
          accessibilityElementsHidden={!logOpen}
          style={[
            styles.floatingSummary,
            {
              opacity: moving,
              transform: [{ translateY: logPageY.interpolate({ ...progressRange, outputRange: [insets.top + SUMMARY_TOP, anchor.y] }) }],
            },
          ]}
          testID="floating-summary"
        >
          <DaySummary
            viewedDate={viewedDate}
            passThrough
            onHeroPress={() => setPageMode('balance')}
            onFoodPress={pageMode === 'balance' ? showLogMode : undefined}
            onHeroLayout={setHeroHeight}
            heroStyle={{ transformOrigin: '50% 0%', transform: [{ scale: logPageY.interpolate({ ...progressRange, outputRange: [SUMMARY_HERO_SCALE, 1] }) }] }}
            restStyle={{ transform: [{ translateY: logPageY.interpolate({ ...progressRange, outputRange: [-heroShrink, 0] }) }] }}
          />
        </Animated.View>
        </GestureDetector>
      ) : null}
      <UndoToast />
      <HomeTour />
    </View>
    </HomeSummaryContext.Provider>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  page: { flex: 1, backgroundColor: t.colors.surface.default },
  slide: { flex: 1 },
  floatingSummary: { position: 'absolute', top: 0, left: 16, right: 16 },
  safeArea: { flex: 1 },
  // 下に引いて更新する印。ヘッダーのすぐ下に重ねる (中身は動かさない)
  refreshSpot: { height: 0, alignItems: 'center', zIndex: 1 },
  headerWrap: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  headerCenter: { flex: 1, alignItems: 'center', gap: 8 },
  // 「今日へ ›」が出る過去日でも高さが変わらないよう固定する (変わると週のバーが上下に跳ねる)
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
  headerDate: { fontSize: fs.sm, fontWeight: '500', color: t.colors.content.secondary },
  headerDatePast: { fontWeight: '700', color: t.colors.content.primary },
  avatarBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 11,
    height: 11,
    borderRadius: radius.full,
    backgroundColor: t.colors.status.danger.default,
    borderWidth: 2,
    borderColor: t.colors.surface.default,
  },
  weekBars: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  // 高さは太いバーに合わせて固定する (太さが変わっても、上下の並びが動かない)
  weekBarHit: { height: 20, justifyContent: 'center' },
  weekBarTrack: { borderRadius: radius.full, overflow: 'hidden' },
});
