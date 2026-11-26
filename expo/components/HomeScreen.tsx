import { useFocusEffect, useRouter } from 'expo-router';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useT } from '@/hooks/useT';

import { DayLogBottomSheet, FULL_RATIO, PEEK_HEIGHT_PX, type DayLogBottomSheetRef } from '@/components/DayLogBottomSheet';
import { HomeDatePager, type HomeDatePagerRef } from '@/components/HomeDatePager';
import { UndoToast } from '@/components/UndoToast';
import { IconButton, Label, useTheme, type Theme } from '@/design-system';
import { spring } from '@/design-system/tokens/primitives/motion';
import { radius } from '@/design-system/tokens/primitives/radius';
import { fontSize as fs } from '@/design-system/tokens/primitives/typography';
import { useDayStatus } from '@/hooks/useDayStatus';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useAppState } from '@/providers/app-state-provider';
import { useHealthSyncContext } from '@/providers/health-sync-provider';
import { TRIAL_DURATION_DAYS, TRIAL_REMINDER_DAYS } from '@/constants/onboarding';
import { getEffectiveSubscriptionStatus, trialDaysRemaining, adjustedTargetKcal, calcBaselineActiveKcal, stepsToActiveKcal } from '@/utils/goals';
import { formatDateKey } from '@/utils/nutrition';
import { formatShortDay, isSameDay, sumForDate } from '@/utils/history';

/** 目標ちょうどのときの水位 (画面の高さに対する割合)。腹八分目 = 8割。超えても上に2割の余白がある (PRD v1.25 §6.10) */
const GOAL_LEVEL = 0.8;

const Header = memo(function Header({
  viewedDate,
  today,
  logs,
  exerciseLogs,
  baseTargetKcal,
  profile,
  dailyActivities,
  weeklyAdjustmentKcal,
  onDayPress,
}: {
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
          <Text style={[styles.headerDate, !isToday && styles.headerDatePast]} maxFontSizeMultiplier={1.4} testID="header-date-label">{dateLabel}</Text>
          {!isToday ? (
            <Pressable onPress={() => onDayPress(formatDateKey(today))} hitSlop={8} accessibilityRole="button" testID="header-back-to-today">
              <Label size="sm" tone="link" maxFontSizeMultiplier={1.4}>{tr('home.backToToday')}</Label>
            </Pressable>
          ) : null}
        </View>
        <WeekBars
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
 * 目標を超えた日は暖色。曜日の文字は置かない。タップでその日へ。表示中の日は少し太い。
 */
function WeekBars({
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
  const viewedDateKey = formatDateKey(viewedDate);
  const baselineActiveKcal = useMemo(() => calcBaselineActiveKcal(profile), [profile]);

  return (
    <View style={styles.weekBars}>
      {weekDays.map((day, i) => {
        const dk = formatDateKey(day);
        const isToday = dk === todayKey;
        const isViewed = dk === viewedDateKey;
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
        const over = ratio > 1;
        const tappable = !isFuture;
        return (
          <Pressable
            key={dk}
            style={({ pressed }) => [styles.weekBarHit, pressed && tappable && { opacity: 0.6 }]}
            onPress={tappable ? () => onDayPress?.(dk) : undefined}
            hitSlop={{ top: 16, bottom: 16, left: 3, right: 3 }}
            accessibilityRole={tappable ? 'button' : undefined}
            accessibilityLabel={tappable ? `${tr('home.a11y.dayRecord', { day: weekDayLabels[i] })}、${Math.round(ratio * 100)}%` : undefined}
          >
            <View
              style={[
                styles.weekBarTrack,
                isViewed && styles.weekBarTrackViewed,
                { backgroundColor: t.colors.nutrition.calorie.track, opacity: isFuture ? 0.5 : 1 },
              ]}
            >
              <View
                style={{
                  width: `${fill * 100}%`,
                  height: '100%',
                  borderRadius: radius.full,
                  backgroundColor: over
                    ? t.colors.nutrition.calorie.mildExceed.graphic
                    : t.colors.nutrition.calorie.within.graphic,
                }}
              />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

// 水の動きの値。motion トークンは一度きりの遷移用で、繰り返す波の周期にあたる段が無いため、ここで持つ。
const WAVE_BAND = 200;           // 波の帯の高さ。中央が水面で、下半分は水の本体に重なる (縮めても本体との間に隙間が出ない深さ)
const WAVE_AMPLITUDE = 14;       // 振幅最大のときの上下 (px)
const WATER_BODY_TOP = 20;       // 水の本体の上端 (水面から下へ)。波の谷より下にして、谷が隠れないようにする
const WAVE_FRONT_MS = 4600;      // 手前の波が1波長進む時間
const WAVE_BACK_MS = 7400;       // 奥の波 (逆向き・ゆっくり。2枚がずれて重なることで液体に見える)
const SLOSH_MS = 2600;           // 記録して水位が変わったあと、大きな波が静まるまで
const AMPLITUDE_IDLE = 0.4;      // ふだんのゆらぎ (振幅最大に対する割合)。小さすぎると本体との間が詰まる

/** 2波長ぶんの波の形。translateX で1波長ずらすと継ぎ目なく繰り返す */
function wavePath(width: number): string {
  const mid = WAVE_BAND / 2;
  const q = width / 4;
  // 2次ベジェの山は制御点の高さの半分になるので、制御点は振幅の2倍の位置に置く
  const control = mid - WAVE_AMPLITUDE * 2;
  return `M0 ${mid} Q ${q} ${control} ${q * 2} ${mid} T ${width} ${mid} T ${q * 6} ${mid} T ${width * 2} ${mid} V ${WAVE_BAND} H 0 Z`;
}

/**
 * 画面全体の水位 (PRD v1.25 §6.10)。下から、目標に対して食べたぶんだけ満ちる。
 * 目標ちょうどで画面の8割。超えたら暖色。目標の位置は、画面右端の小さな刻みで示す。
 *
 * 液体らしさ: 水面は2枚の波 (向きと速さが違う) がゆっくり流れ、水位が変わると波が大きく立ってから静まる。
 * すべて transform だけのネイティブ駆動 (JS スレッドを使わない)。「動きを減らす」設定では水面は動かない。
 */
const HomeWater = memo(function HomeWater({ ratio, height }: { ratio: number; height: number }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const level = Math.max(0, Math.min(1, ratio * GOAL_LEVEL));
  const [fill] = useState(() => new Animated.Value(level));
  const [front] = useState(() => new Animated.Value(0));
  const [back] = useState(() => new Animated.Value(0));
  const [amplitude] = useState(() => new Animated.Value(AMPLITUDE_IDLE));
  const reduceMotion = useReduceMotion();
  const previousLevel = useRef(level);

  // 波の流れ (繰り返し)
  useEffect(() => {
    amplitude.setValue(AMPLITUDE_IDLE);
    if (reduceMotion) return;
    const loop = (v: Animated.Value, ms: number) =>
      Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }));
    const loops = [loop(front, WAVE_FRONT_MS), loop(back, WAVE_BACK_MS)];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [reduceMotion, front, back, amplitude]);

  // 水位の変化: バネで上下し、波が立ってから静まる
  useEffect(() => {
    const changed = Math.abs(previousLevel.current - level) > 0.001;
    previousLevel.current = level;
    if (reduceMotion) {
      fill.setValue(level);
      return;
    }
    Animated.spring(fill, { toValue: level, useNativeDriver: true, ...spring.enter }).start();
    if (changed) {
      amplitude.setValue(1);
      Animated.timing(amplitude, {
        toValue: AMPLITUDE_IDLE,
        duration: SLOSH_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
  }, [fill, amplitude, level, reduceMotion]);

  if (height <= 0) return null;
  // 水位 0 のときは波の帯ごと画面の下に隠す
  const translateY = fill.interpolate({ inputRange: [0, 1], outputRange: [height + WAVE_AMPLITUDE * 3, 0] });
  const over = ratio > 1;
  const color = over ? t.colors.nutrition.calorie.mildExceed.background : t.colors.nutrition.calorie.within.background;
  const path = wavePath(width);
  const wave = (phase: Animated.Value, range: [number, number], offsetY: number, opacity: number) => (
    <Animated.View
      style={{
        position: 'absolute',
        left: 0,
        top: -WAVE_BAND / 2 + offsetY,
        width: width * 2,
        height: WAVE_BAND,
        opacity,
        transform: [{ translateX: phase.interpolate({ inputRange: [0, 1], outputRange: range }) }, { scaleY: amplitude }],
      }}
    >
      <Svg width={width * 2} height={WAVE_BAND}>
        <Path d={path} fill={color} />
      </Svg>
    </Animated.View>
  );
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="home-water" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height, transform: [{ translateY }] }}>
        {wave(back, [-width, 0], -7, 0.55)}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: WATER_BODY_TOP, backgroundColor: color }} />
        {wave(front, [0, -width], 0, 1)}
      </Animated.View>
      <View style={{ position: 'absolute', right: 0, bottom: height * GOAL_LEVEL, width: 14, height: 2, borderTopLeftRadius: 1, borderBottomLeftRadius: 1, backgroundColor: t.colors.action.primary.default, opacity: 0.45 }} />
    </View>
  );
});

export function HomeScreen() {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);
  const [viewedDate, setViewedDate] = useState<Date>(() => new Date());
  const dayLogSheetRef = useRef<DayLogBottomSheetRef>(null);
  const homeDatePagerRef = useRef<HomeDatePagerRef>(null);
  const openDayLogSheet = useCallback(() => {
    dayLogSheetRef.current?.snapToFull();
  }, []);
  const { logs, exerciseLogs, profile, dailyActivities, weeklyAdjustmentKcal } = useAppState();
  const today = useMemo(() => new Date(), []);
  const handleDayPress = useCallback((dateKey: string) => {
    homeDatePagerRef.current?.jumpToDate(new Date(dateKey));
  }, []);

  const healthSync = useHealthSyncContext();
  useFocusEffect(
    useCallback(() => {
      healthSync.syncIfDue().catch(() => undefined);
    }, [healthSync])
  );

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

  return (
    <View style={styles.page} testID="home-screen" onLayout={onPageLayout}>
      <Animated.View style={[styles.slide, { transform: [{ translateY: homeY }] }]}>
      <HomeWater ratio={ratio} height={pageHeight} />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <View style={styles.headerWrap}>
          <Header
            viewedDate={viewedDate}
            today={today}
            logs={logs}
            exerciseLogs={exerciseLogs}
            baseTargetKcal={profile.targetCalories}
            profile={profile}
            dailyActivities={dailyActivities}
            weeklyAdjustmentKcal={weeklyAdjustmentKcal}
            onDayPress={handleDayPress}
          />
        </View>
        <HomeDatePager ref={homeDatePagerRef} onViewedDateChange={setViewedDate} onFoodPress={openDayLogSheet} />
      </SafeAreaView>
      </Animated.View>
      <DayLogBottomSheet ref={dayLogSheetRef} viewedDate={viewedDate} translateY={logPageY} />
      <UndoToast />
    </View>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  page: { flex: 1, backgroundColor: t.colors.surface.default },
  slide: { flex: 1 },
  safeArea: { flex: 1 },
  headerWrap: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  headerCenter: { flex: 1, alignItems: 'center', gap: 8 },
  // 「今日へ ›」が出る過去日でも高さが変わらないよう固定する (変わると週のバーが上下に跳ねる)
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
  headerDate: { fontSize: fs.xs, fontWeight: '500', color: t.colors.content.secondary },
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
  weekBarHit: { paddingVertical: 6 },
  weekBarTrack: { width: 20, height: 4, borderRadius: radius.full, overflow: 'hidden' },
  weekBarTrackViewed: { height: 6, width: 24 },
});
