import { useRouter } from 'expo-router';
import React, { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Text } from '@/design-system/components/Text';
// 一覧は標準の ScrollView を Gesture.Native で包む。gesture-handler の ScrollView は内側に別のスクロール操作を持ち、
// 下の「引いて閉じる」と同時に動かせない (一覧が画面より長いと閉じられなくなる)
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, { Easing, FadeOutLeft, LinearTransition, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BalanceFormula } from '@/components/BalanceFormula';
import { SwipeToDelete } from '@/components/SwipeToDelete';
import { Icon, IconButton, Label, MealLogCard, useTheme } from '@/design-system';
import { useT } from '@/hooks/useT';
import { duration, easing, spring } from '@/design-system/tokens/primitives/motion';
import { fontScale, fontSize as fs } from '@/design-system/tokens/primitives/typography';
import { radius } from '@/design-system/tokens/primitives/radius';
import { useDayStatus } from '@/hooks/useDayStatus';
import { useAppState } from '@/providers/app-state-provider';
import { FoodLog } from '@/types/nutrition';
import { formatShortDay, isSameDay, logsForDate } from '@/utils/history';
import { getLogDisplayInfo } from '@/utils/log-display';
import { resolveLogEditRoute } from '@/utils/log-edit-route';
import { formatDateKey } from '@/utils/nutrition';
import { calorieBudgetLevel } from '@/utils/goals';

type SnapStage = 'peek' | 'full';

export type LogPageMode = 'log' | 'balance';

/**
 * ログのページ (PRD v1.25 §6.10)。画面の一番下の peek は「︿ ログ N件」の1行だけ (ホームバーのすぐ上)。
 * 上スワイプかタップで full (画面の9割) に開き、下スワイプ・閉じるボタンで peek に戻る。
 * peek は画面サイズに依らず親指圏内で固定 (ratio ではなく固定 px)。half は廃止した (2段 = peek / full)。
 */
export const PEEK_HEIGHT_PX = 76;

/** full = 画面いっぱい。ホームはこのページに押し出されて上へ抜ける (TikTok のような縦のページ送り。HomeScreen 参照) */
export const FULL_RATIO = 1;

/** これより速ければ、はじいた向きに切り替える (px/ms) */
const FLICK_VELOCITY = 0.3;

/** 下へこれだけ動いたら、閉じる指とみなす / 横にこれだけ先に動いたら行の左スワイプに譲る */
const CLOSE_START_PX = 12;
/** 手がかりを指で引き始めたとみなす縦の移動量。これ未満はタップとして扱う */
const CUE_DRAG_START_PX = 10;

/** 上に残る数値まわりと一覧の間 */
const SUMMARY_GAP = 18;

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
  const t = useTheme();
  const tr = useT();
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
    // 左へ引いて離すと消える (ゴミ箱アイコンと同じ。取り消せる)
    <SwipeToDelete onDelete={() => deleteLog(log.id)} accessibilityLabel={tr('common.delete')} testID={`log-swipe-${log.id}`}>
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
    </SwipeToDelete>
  );
}

interface Props {
  viewedDate: Date;
  /**
   * ページの縦位置 (0 = 画面いっぱい / fullHeight - PEEK_HEIGHT_PX = 閉じた状態)。
   * HomeScreen が持ち、同じ値でホームを上へ押し出す。初期値は閉じた位置にしておくこと。
   */
  translateY?: Animated.Value;
  /** 上に残る数値まわり (HomeScreen が重ねて描く) の高さ。一覧はその下から始める */
  summaryHeight?: number;
  /** 開く / 閉じるが決まったとき */
  onOpenChange?: (open: boolean) => void;
  /** ページの中身: その日のログの一覧 / 収支の式 */
  mode?: LogPageMode;
  /** 閉じた状態の手がかりから開くとき (常にログ) */
  onOpenFromCue?: () => void;
}

export interface DayLogBottomSheetRef {
  /** half スナップを呼び出す (親からのタップで開く用途) */
  snapToFull: () => void;
  /** ホームの上スワイプから、ページを指に付けて動かす */
  startDrag: () => void;
  moveDrag: (dy: number) => void;
  endDrag: (dy: number, vy: number) => void;
}

export const DayLogBottomSheet = memo(
  forwardRef<DayLogBottomSheetRef, Props>(function DayLogBottomSheet({ viewedDate, translateY: externalY, summaryHeight = 0, onOpenChange, mode = 'log', onOpenFromCue }, ref) {
  const t = useTheme();
  const tr = useT();
  const router = useRouter();
  const { logs, todayLogs, settings } = useAppState();
  const { height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { ratio } = useDayStatus(viewedDate);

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

  const day = formatShortDay(viewedDate, settings.uiLanguage);
  const titleText = mode === 'balance'
    ? (isToday ? tr('dayLog.balanceTitle') : tr('dayLog.balanceDayTitle', { day }))
    : (isToday ? tr('dayLog.todayTitle') : tr('dayLog.dayTitle', { day }));

  const peekHeight = PEEK_HEIGHT_PX;
  const fullHeight = Math.round(screenHeight * FULL_RATIO);

  const sheetMaxHeight = fullHeight;
  const [ownY] = useState(() => new Animated.Value(sheetMaxHeight - peekHeight));
  const translateY = externalY ?? ownY;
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
    (next: SnapStage, velocity = 0) => {
      setStage(next);
      onOpenChange?.(next === 'full');
      Animated.spring(translateY, {
        toValue: snapTargets[next],
        useNativeDriver: true,
        // 指を離したときの速さを引き継ぐ (離した瞬間に動きが途切れないように)
        velocity,
        ...spring.enter,
      }).start();
    },
    [snapTargets, translateY, onOpenChange]
  );

  // 指で引く。引き始めの位置を覚え、そこからの移動量で動かす (下端の手がかりと、ホームの上スワイプで共通)
  const dragOriginRef = useRef(0);
  const startDrag = useCallback(() => {
    translateY.stopAnimation((v) => {
      translateYValueRef.current = v;
    });
    dragOriginRef.current = translateYValueRef.current;
  }, [translateY]);
  const moveDrag = useCallback((dy: number) => {
    translateY.setValue(Math.max(0, Math.min(snapTargets.peek, dragOriginRef.current + dy)));
  }, [snapTargets, translateY]);
  /** vy は px/ms (下向きが正) */
  const endDrag = useCallback((dy: number, vy: number) => {
    const current = dragOriginRef.current + dy;
    // 軽くはじけば向きどおり。ゆっくりなら、引き始めから2割動いたら切り替える
    const fromFull = dragOriginRef.current < snapTargets.peek / 2;
    const moved = Math.abs(current - dragOriginRef.current) > snapTargets.peek * 0.2;
    const next: SnapStage = vy < -FLICK_VELOCITY ? 'full'
      : vy > FLICK_VELOCITY ? 'peek'
        : moved === fromFull ? 'peek' : 'full';
    animateTo(next, vy);
  }, [animateTo, snapTargets]);

  // 一覧のどこからでも下へ引いて閉じる。一覧が一番上にあるときに引き始めた指だけを使う
  const scrollTop = useRef(0);
  const closing = useRef(false);
  const listScroll = useMemo(() => Gesture.Native(), []);
  const closePan = Gesture.Pan()
    .runOnJS(true)
    .enabled(stage === 'full')
    .activeOffsetY(CLOSE_START_PX)
    .failOffsetY(-CLOSE_START_PX)
    .failOffsetX([-CLOSE_START_PX, CLOSE_START_PX])
    .simultaneousWithExternalGesture(listScroll)
    .onStart(() => {
      closing.current = scrollTop.current <= 0;
      if (closing.current) startDrag();
    })
    .onUpdate((e) => {
      if (closing.current) moveDrag(Math.max(0, e.translationY - CLOSE_START_PX));
    })
    .onFinalize((e, success) => {
      if (!closing.current) return;
      closing.current = false;
      endDrag(Math.max(0, e.translationY - CLOSE_START_PX), success ? e.velocityY / 1000 : 0);
    });

  useImperativeHandle(ref, () => ({
    snapToFull: () => animateTo('full'),
    startDrag,
    moveDrag,
    endDrag,
  }), [animateTo, startDrag, moveDrag, endDrag]);

  useEffect(() => {
    animateTo(stage);
  }, [snapTargets]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // 4px で指を取ると、押したときの僅かなぶれでタップが引く操作に化けて開かない。
        // タップの遊び (TAP_SLOP_PX) を超え、かつ縦向きのときだけ引く操作にする
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dy) > CUE_DRAG_START_PX && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderGrant: () => {
          if (stage === 'peek') onOpenFromCue?.();
          startDrag();
        },
        onPanResponderMove: (_, gesture) => moveDrag(gesture.dy),
        onPanResponderRelease: (_, gesture) => endDrag(gesture.dy, gesture.vy),
        onPanResponderTerminate: (_, gesture) => endDrag(gesture.dy, gesture.vy),
      }),
    [endDrag, moveDrag, onOpenFromCue, stage, startDrag]
  );

  // sheet 自体は fullHeight 固定で translateY で隠しているため、peek のとき ScrollView のビューポート下端が
  // 画面外 (fullHeight - 可視高さ ぶん下) に伸びる (peek では scroll しないが念のため)。末尾が閉じるボタンに隠れないよう余白も足す。
  const visibleHeight = stage === 'peek' ? peekHeight : fullHeight;
  const listBottomPad = insets.bottom + 24 + 72 + (fullHeight - visibleHeight);

  // 一覧は後半で現れる (前半はホームのキーが消えていく時間)。手がかりの矢印は両端でだけ見せる (途中は数字に重なるため)
  const range = snapTargets.peek || 1;
  const listOpacity = translateY.interpolate({ inputRange: [0, range * 0.55], outputRange: [1, 0], extrapolate: 'clamp' });
  const cueOpacity = translateY.interpolate({ inputRange: [0, range * 0.2, range * 0.8, range], outputRange: [1, 0, 0, 1], extrapolate: 'clamp' });
  const bgOpacity = translateY.interpolate({
    inputRange: [snapTargets.full, snapTargets.peek],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const handleHandlePress = () => {
    if (stage === 'peek') onOpenFromCue?.();
    animateTo(stage === 'peek' ? 'full' : 'peek');
  };

  return (
    <>
      {/* 地は別レイヤーで、ページと一緒に動かさない (動かすと上端が水の中に段差として見える)。
          閉じている間は透明で、背面の水位が見える。開くにつれて不透明になる。影・角丸・暗幕は付けない */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            // 地は水の色。ホームの水の中へ潜っていくように見せる (試作どおり)。超えた日は黄・赤。
            // 何も食べていない日は水が無いので、地も無地にする
            backgroundColor: ratio <= 0
              ? t.colors.surface.default
              : t.colors.nutrition.calorie[calorieBudgetLevel(ratio)].background,
            opacity: bgOpacity,
          },
        ]}
      />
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
        <View style={[styles.handleArea, stage === 'full' && { paddingTop: insets.top + 6 }]} {...panResponder.panHandlers}>
          {/* peek: 「︿ ログ N件」(上スワイプかタップで開く) / full: 下向きの矢印 (下スワイプかタップで戻る) */}
          <Animated.View style={{ opacity: cueOpacity }}>
            <Pressable
              onPress={handleHandlePress}
              // 見た目は小さい手がかりだが、押せる範囲は横いっぱい・上にも広げる
              hitSlop={{ top: 12, bottom: 8 }}
              style={styles.cue}
              accessibilityRole="button"
              accessibilityLabel={stage === 'peek' ? tr('dayLog.open') : tr('dayLog.close')}
              testID="sheet-stage-toggle"
            >
              <Icon name={stage === 'peek' ? 'chevronUp' : 'chevronDown'} size={20} color={t.colors.content.secondary} />
              {stage === 'peek' ? (
                <Label size="sm" tone="secondary" maxFontSizeMultiplier={fontScale.chrome}>{tr('dayLog.cue', { count: dayLogs.length })}</Label>
              ) : null}
            </Pressable>
          </Animated.View>
          {/* 数値まわりの場所を空ける。閉じている間もここは画面の外にあるので、常に置いておく (開く途中で一覧が重ならない) */}
          <View style={{ height: summaryHeight + SUMMARY_GAP }} />
          <Animated.Text style={[styles.subtitle, { color: t.colors.content.secondary, opacity: listOpacity }]}>{titleText}</Animated.Text>
        </View>
        {/* peek の間は一覧を見せない (地を透明にしているので、出したままだと画面下にカードがはみ出す) */}
        <Animated.View style={[styles.scroll, { opacity: listOpacity }]} pointerEvents={stage === 'full' ? 'auto' : 'none'}>
        <GestureDetector gesture={closePan}>
        <View style={styles.scroll} collapsable={false}>
        <GestureDetector gesture={listScroll}>
        <ScrollView
          // 一番上でさらに引いたときは一覧を弾ませず、ページを閉じる指にする
          bounces={false}
          overScrollMode="never"
          onScroll={(e) => {
            scrollTop.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: listBottomPad },
          ]}
          showsVerticalScrollIndicator={false}
          scrollEnabled={stage !== 'peek'}
        >
          {mode === 'balance' ? (
            <BalanceFormula viewedDate={viewedDate} />
          ) : dayLogs.length === 0 ? (
            <View style={[styles.emptyState, { backgroundColor: t.colors.surface.raised }]}>
              <Text style={[styles.emptyTitle, { color: t.colors.content.primary }]}>{tr('dayLog.emptyTitle')}</Text>
              <Text style={[styles.emptyText, { color: t.colors.content.secondary }]}>{tr('dayLog.emptyText')}</Text>
            </View>
          ) : (
            // 消した行は薄れて抜け、下の行が弾まずに詰まる
            dayLogs.map((log) => (
              <Reanimated.View
                key={log.id}
                exiting={FadeOutLeft.duration(duration.short).reduceMotion(ReduceMotion.System)}
                layout={LinearTransition.duration(duration.medium).easing(Easing.bezierFn(...easing.standard)).reduceMotion(ReduceMotion.System)}
              >
                <LogListItem log={log} onEditNumeric={handleEditNumeric} onEditMyFood={handleEditMyFood} />
              </Reanimated.View>
            ))
          )}
        </ScrollView>
        </GestureDetector>
        </View>
        </GestureDetector>
        </Animated.View>
        {stage === 'full' ? (
          <View style={[styles.closeWrap, { bottom: insets.bottom + 12 }]} pointerEvents="box-none">
            {/* 一覧の上に浮くボタンなので、影で地のカードと分ける */}
            <View style={[t.elevation.md, { borderRadius: t.radius.full, backgroundColor: t.colors.surface.raised }]}>
              <IconButton icon="close" size="lg" variant="filled" tone="secondary" hitSlop={16} onPress={() => animateTo('peek')} accessibilityLabel={tr('dayLog.close')} testID="sheet-close" />
            </View>
          </View>
        ) : null}
      </Animated.View>
    </>
  );
}));
DayLogBottomSheet.displayName = 'DayLogBottomSheet';

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  handleArea: {
    paddingTop: 6,
    paddingHorizontal: 20,
    paddingBottom: 4,
  },
  cue: {
    // 横いっぱいを押せる範囲にする (中身は中央)。縦は hitSlop で広げる
    // (高さを変えると、開いたときに上に残る数値と一覧の間隔がずれる)
    alignSelf: 'stretch',
    alignItems: 'center',
    paddingTop: 2,
    paddingBottom: 6,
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
