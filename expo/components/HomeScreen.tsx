import { useFocusEffect, useRouter } from 'expo-router';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '@/hooks/useT';

import { DayLogBottomSheet, FULL_RATIO, PEEK_HEIGHT_PX, type DayLogBottomSheetRef } from '@/components/DayLogBottomSheet';
import { HomeDatePager, type HomeDatePagerRef } from '@/components/HomeDatePager';
import { UndoToast } from '@/components/UndoToast';
import { IconButton, Label, useTheme, type Theme } from '@/design-system';
import { spring } from '@/design-system/tokens/primitives/motion';
import { radius } from '@/design-system/tokens/primitives/radius';
import { fontSize as fs } from '@/design-system/tokens/primitives/typography';
import { useDayStatus } from '@/hooks/useDayStatus';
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
          <Text style={[styles.headerDate, !isToday && styles.headerDatePast]} testID="header-date-label">{dateLabel}</Text>
          {!isToday ? (
            <Pressable onPress={() => onDayPress(formatDateKey(today))} hitSlop={8} accessibilityRole="button" testID="header-back-to-today">
              <Label size="sm" tone="link">{tr('home.backToToday')}</Label>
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
            hitSlop={{ top: 10, bottom: 10, left: 2, right: 2 }}
            accessibilityRole={tappable ? 'button' : undefined}
            accessibilityLabel={tappable ? tr('home.a11y.dayRecord', { day: weekDayLabels[i] }) : undefined}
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

/**
 * 画面全体の水位 (PRD v1.25 §6.10)。下から、目標に対して食べたぶんだけ満ちる。
 * 目標ちょうどで画面の8割。超えたら暖色。記録で水位が変わるときは、バネで弾むように上がって静まる。
 * 目標の位置は、画面右端の小さな刻みで示す。
 */
const HomeWater = memo(function HomeWater({ ratio, height }: { ratio: number; height: number }) {
  const t = useTheme();
  const level = Math.max(0, Math.min(1, ratio * GOAL_LEVEL));
  const [fill] = useState(() => new Animated.Value(level));
  const reduceMotion = useRef(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduceMotion.current = v; }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (reduceMotion.current) {
      fill.setValue(level);
      return;
    }
    Animated.spring(fill, { toValue: level, useNativeDriver: true, ...spring.enter }).start();
  }, [fill, level]);

  if (height <= 0) return null;
  const translateY = fill.interpolate({ inputRange: [0, 1], outputRange: [height, 0] });
  const over = ratio > 1;
  const color = over ? t.colors.nutrition.calorie.mildExceed.background : t.colors.nutrition.calorie.within.background;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="home-water">
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height, backgroundColor: color, transform: [{ translateY }] }} />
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
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 20 },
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
