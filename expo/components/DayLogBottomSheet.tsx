import { useRouter } from 'expo-router';
import React, { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, IconButton, Label, MealLogCard, useTheme } from '@/design-system';
import { useT } from '@/hooks/useT';
import { spring } from '@/design-system/tokens/primitives/motion';
import { fontSize as fs } from '@/design-system/tokens/primitives/typography';
import { radius } from '@/design-system/tokens/primitives/radius';
import { useDayStatus } from '@/hooks/useDayStatus';
import { useAppState } from '@/providers/app-state-provider';
import { FoodLog } from '@/types/nutrition';
import { formatShortDay, isSameDay, logsForDate, sumForDate } from '@/utils/history';
import { getLogDisplayInfo } from '@/utils/log-display';
import { resolveLogEditRoute } from '@/utils/log-edit-route';
import { formatDateKey } from '@/utils/nutrition';

type SnapStage = 'peek' | 'full';

/**
 * ログのページ (PRD v1.25 §6.10)。画面の一番下の peek は「︿ ログ N件」の1行だけ (ホームバーのすぐ上)。
 * 上スワイプかタップで full (画面の9割) に開き、下スワイプ・閉じるボタンで peek に戻る。
 * peek は画面サイズに依らず親指圏内で固定 (ratio ではなく固定 px)。half は廃止した (2段 = peek / full)。
 */
export const PEEK_HEIGHT_PX = 76;

const FULL_RATIO = 0.92;

function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
}

function LogListItem({
  log,
  onEditNumeric,
  onEditMyFood,
}: {
  log: FoodLog;
  onEditNumeric: (log: FoodLog) => void;
  onEditMyFood: (log: FoodLog) => void;
}) {
  const { deleteLog, openIdentityLogSheet, settings } = useAppState();
  const display = getLogDisplayInfo(log, settings.uiLanguage);
  const handlePress = () => {
    // 編集の入口は resolveLogEditRoute が必ず 1 つに決める (utils/log-edit-route.ts)。
    const route = resolveLogEditRoute(log);
    if (route.kind === 'identity') {
      openIdentityLogSheet(route.bucket, { identityId: route.identityId, editingLogId: log.id });
      return;
    }
    if (route.kind === 'myFood') {
      onEditMyFood(log);
      return;
    }
    onEditNumeric(log);
  };
  return (
    <MealLogCard onPress={handlePress} testID={`log-item-${log.id}`}>
      <MealLogCard.Header
        title={display.title}
        bucket={display.bucketHint}
        kcal={log.macro.kcal}
        time={formatTime(log.timestamp)}
        onDelete={() => deleteLog(log.id)}
        deleteTestID={`log-delete-${log.id}`}
      />
      <MealLogCard.Body
        amount={display.amountText}
        subtitle={display.subtitle}
        addons={display.addonsText}
        protein={log.macro.protein}
        fat={log.macro.fat}
        carbs={log.macro.carbs}
        subtitleTestID={`log-attr-${log.id}`}
        addonsTestID={`log-topping-${log.id}`}
      />
    </MealLogCard>
  );
}

interface Props {
  viewedDate: Date;
}

export interface DayLogBottomSheetRef {
  /** half スナップを呼び出す (親からのタップで開く用途) */
  snapToFull: () => void;
}

export const DayLogBottomSheet = memo(
  forwardRef<DayLogBottomSheetRef, Props>(function DayLogBottomSheet({ viewedDate }, ref) {
  const t = useTheme();
  const tr = useT();
  const router = useRouter();
  const { logs, todayLogs, todayMacro, settings } = useAppState();
  const { height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { effectiveTarget } = useDayStatus(viewedDate);

  // 数値で編集する記録は formSheet ルート (/direct-input) を編集モードで開く。
  const handleEditNumeric = useCallback(
    (log: FoodLog) => router.push({ pathname: '/direct-input', params: { editingLogId: log.id } }),
    [router],
  );
  // My食品の記録は、My食品の記録シートを編集モードで開き、%で量を直す
  const handleEditMyFood = useCallback(
    (log: FoodLog) => router.push({ pathname: '/my-food-log', params: { editingLogId: log.id } }),
    [router],
  );

  const today = useMemo(() => new Date(), []);
  const isToday = isSameDay(viewedDate, today);
  const dateKey = formatDateKey(viewedDate);

  const dayLogs = useMemo(
    () => (isToday ? todayLogs : logsForDate(logs, dateKey)),
    [isToday, todayLogs, logs, dateKey]
  );
  const dayMacro = useMemo(
    () => (isToday ? todayMacro : sumForDate(logs, dateKey)),
    [isToday, todayMacro, logs, dateKey]
  );

  const titleText = isToday ? tr('dayLog.todayTitle') : tr('dayLog.dayTitle', { day: formatShortDay(viewedDate, settings.uiLanguage) });

  const peekHeight = PEEK_HEIGHT_PX;
  const fullHeight = Math.round(screenHeight * FULL_RATIO);

  const sheetMaxHeight = fullHeight;
  const translateY = useRef(new Animated.Value(sheetMaxHeight - peekHeight)).current;
  const translateYValueRef = useRef<number>(sheetMaxHeight - peekHeight);
  const [stage, setStage] = useState<SnapStage>('peek');

  const snapTargets = useMemo(() => ({
    peek: sheetMaxHeight - peekHeight,
    full: 0,
  }), [sheetMaxHeight, peekHeight]);

  useEffect(() => {
    const id = translateY.addListener(({ value }) => {
      translateYValueRef.current = value;
    });
    return () => {
      translateY.removeListener(id);
    };
  }, [translateY]);

  const animateTo = useCallback(
    (next: SnapStage) => {
      setStage(next);
      Animated.spring(translateY, {
        toValue: snapTargets[next],
        useNativeDriver: true,
        ...spring.enter,
      }).start();
    },
    [snapTargets, translateY]
  );

  useImperativeHandle(ref, () => ({
    snapToFull: () => animateTo('full'),
  }), [animateTo]);

  useEffect(() => {
    animateTo(stage);
  }, [snapTargets]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 4,
        onPanResponderGrant: () => {
          translateY.stopAnimation((v) => {
            translateYValueRef.current = v;
          });
        },
        onPanResponderMove: (_, gesture) => {
          const next = Math.max(0, Math.min(sheetMaxHeight - peekHeight, translateYValueRef.current + gesture.dy));
          translateY.setValue(next);
        },
        onPanResponderRelease: (_, gesture) => {
          const current = translateYValueRef.current + gesture.dy;
          const velocity = gesture.vy;
          const targets: { stage: SnapStage; y: number }[] = [
            { stage: 'peek', y: snapTargets.peek },
            { stage: 'full', y: snapTargets.full },
          ];

          let chosen: SnapStage = stage;
          if (velocity > 0.9) {
            // 素早い下スワイプは peek (閉じる) へ。
            chosen = 'peek';
          } else if (velocity < -0.9) {
            // 素早い上スワイプは full (ログのページ) へ。
            chosen = 'full';
          } else {
            let minDist = Number.POSITIVE_INFINITY;
            for (const t of targets) {
              const d = Math.abs(t.y - current);
              if (d < minDist) {
                minDist = d;
                chosen = t.stage;
              }
            }
          }
          animateTo(chosen);
        },
      }),
    [animateTo, peekHeight, sheetMaxHeight, snapTargets, stage, translateY]
  );

  // sheet 自体は fullHeight 固定で translateY で隠しているため、peek のとき ScrollView のビューポート下端が
  // 画面外 (fullHeight - 可視高さ ぶん下) に伸びる (peek では scroll しないが念のため)。末尾が閉じるボタンに隠れないよう余白も足す。
  const visibleHeight = stage === 'peek' ? peekHeight : fullHeight;
  const listBottomPad = insets.bottom + 24 + 72 + (fullHeight - visibleHeight);

  const bgOpacity = translateY.interpolate({
    inputRange: [snapTargets.full, snapTargets.peek],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const overlayOpacity = translateY.interpolate({
    inputRange: [snapTargets.full, snapTargets.peek],
    outputRange: [0.35, 0],
    extrapolate: 'clamp',
  });

  const handleHandlePress = () => {
    animateTo(stage === 'peek' ? 'full' : 'peek');
  };

  return (
    <>
      <Animated.View
        pointerEvents={stage === 'full' ? 'auto' : 'none'}
        // scrim(暗幕)は常に黒固定 (Dialog.tsx/BottomSheet.tsx と同じ規約)。
        // surface.inverse を使うとdarkテーマでほぼ白(ivory[50])に反転し、
        // シートを開くと逆に背景が明転するバグだった (2026-08-07指摘)。
        style={[styles.backdrop, { backgroundColor: '#000', opacity: overlayOpacity }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={() => animateTo('peek')} />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheet,
          {
            height: sheetMaxHeight,
            transform: [{ translateY }],
          },
        ]}
        testID="day-log-sheet"
      >
        {/* 地と影は別レイヤー。peek (「︿ ログ N件」だけ見えている間) は透明にして、背面の水位が見えるようにする。
            開くにつれて不透明になる。影は上方向に出す (t.elevation.xl の shadowColor はテーマ対応済みなので上書きしない) */}
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.sheetBg,
            { ...t.elevation.xl, shadowOffset: { width: 0, height: -6 }, backgroundColor: t.colors.surface.default, opacity: bgOpacity },
          ]}
        />
        <View style={styles.handleArea} {...panResponder.panHandlers}>
          {/* peek: 「︿ ログ N件」(上スワイプかタップで開く) / full: 下向きの矢印 (下スワイプかタップで戻る) */}
          <Pressable
            onPress={handleHandlePress}
            style={styles.cue}
            accessibilityRole="button"
            accessibilityLabel={stage === 'peek' ? tr('dayLog.open') : tr('dayLog.close')}
            testID="sheet-stage-toggle"
          >
            <Icon name={stage === 'peek' ? 'chevronUp' : 'chevronDown'} size={20} color={t.colors.content.secondary} />
            {stage === 'peek' ? (
              <Label size="sm" tone="secondary">{tr('dayLog.cue', { count: dayLogs.length })}</Label>
            ) : null}
          </Pressable>
          {stage === 'full' ? (
            <View style={styles.headerRow}>
              <Text style={[styles.total, { color: t.colors.content.primary }]}>
                {Math.round(dayMacro.kcal).toLocaleString()}
                <Text style={[styles.totalTarget, { color: t.colors.content.secondary }]}> / {effectiveTarget.toLocaleString()} kcal</Text>
              </Text>
              <Text style={[styles.subtitle, { color: t.colors.content.secondary }]}>{titleText}</Text>
            </View>
          ) : null}
        </View>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: listBottomPad },
          ]}
          showsVerticalScrollIndicator={false}
          scrollEnabled={stage !== 'peek'}
        >
          {dayLogs.length === 0 ? (
            <View style={[styles.emptyState, { backgroundColor: t.colors.surface.raised }]}>
              <Text style={[styles.emptyTitle, { color: t.colors.content.primary }]}>{tr('dayLog.emptyTitle')}</Text>
              <Text style={[styles.emptyText, { color: t.colors.content.secondary }]}>{tr('dayLog.emptyText')}</Text>
            </View>
          ) : (
            dayLogs.map((log) => <LogListItem key={log.id} log={log} onEditNumeric={handleEditNumeric} onEditMyFood={handleEditMyFood} />)
          )}
        </ScrollView>
        {stage === 'full' ? (
          <View style={[styles.closeWrap, { bottom: insets.bottom + 12 }]} pointerEvents="box-none">
            <IconButton icon="close" size="lg" variant="filled" tone="secondary" onPress={() => animateTo('peek')} accessibilityLabel={tr('dayLog.close')} testID="sheet-close" />
          </View>
        ) : null}
      </Animated.View>
    </>
  );
}));
DayLogBottomSheet.displayName = 'DayLogBottomSheet';

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  sheetBg: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  handleArea: {
    paddingTop: 6,
    paddingHorizontal: 20,
    paddingBottom: 4,
  },
  cue: {
    alignSelf: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingTop: 2,
    paddingBottom: 6,
  },
  headerRow: {
    marginTop: 4,
    gap: 2,
  },
  // 48px 級の数字。ホームの「のこり」と同じ、アプリ最大級の意図的なヒーロー例外 (weight 300 で軽く見せる)
  total: {
    fontSize: fs.display,
    fontWeight: '300',
    letterSpacing: -1,
  },
  totalTarget: {
    fontSize: fs.sm,
    fontWeight: '500',
    letterSpacing: 0,
  },
  subtitle: {
    fontSize: fs.sm,
  },
  closeWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
    gap: 12,
  },
  emptyState: {
    borderRadius: radius.xl,
    padding: 20,
    gap: 8,
  },
  emptyTitle: {
    fontSize: fs.md,
    fontWeight: '700',
  },
  emptyText: {
    fontSize: fs.sm,
    lineHeight: 19,
  },
});
