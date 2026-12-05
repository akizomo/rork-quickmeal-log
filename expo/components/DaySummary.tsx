/**
 * DaySummary — その日の数値まわり: 「のこり」(大) / 「食べた量 / 目標 kcal · 消費 +N ›」 / PFC (PRD v1.25 §6.10)。
 *
 * ホーム (StatusCard) と、ログのページへ移るあいだ画面に残る複製 (HomeScreen) の両方で使う。
 * ログを開くと、この部分だけが縮みながら上へ移る。heroStyle / restStyle はその動きを外から当てるためのもの
 * (大きい数字は縮め、下の行と PFC は文字を小さくせずに詰める)。
 *
 * 見た目は DaySummaryView (値を受け取るだけ)。DaySummary はアプリの状態から値を読んで渡す。
 * 無料期間の案内の記録デモ (TrialDemo) は、同じ View にデモの値を渡す。
 */
import { useRouter } from 'expo-router';
import React, { memo, useCallback, useMemo } from 'react';
import { Animated, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '@/design-system/components/Text';

import { MiniProgressBar } from '@/components/MiniProgressBar';
import { SwipedContext } from '@/components/swipe-guard';
import { useCountUp } from '@/components/motion/useCountUp';
import { Body, Icon, Label, useTheme, type Theme } from '@/design-system';
import { fontScale, numeric } from '@/design-system/tokens/primitives/typography';
import { useDayStatus } from '@/hooks/useDayStatus';
import { useT } from '@/hooks/useT';

type MotionStyle = Animated.WithAnimatedValue<StyleProp<ViewStyle>>;

type SummaryViewProps = {
  onFoodPress?: () => void;
  onHeroPress?: () => void;
  onExercisePress?: () => void;
  heroStyle?: MotionStyle;
  restStyle?: MotionStyle;
  onHeroLayout?: (height: number) => void;
  passThrough?: boolean;
};

export const DaySummary = memo(function DaySummary({
  viewedDate,
  onFoodPress,
  onHeroPress,
  ...viewProps
}: Omit<SummaryViewProps, 'onExercisePress'> & {
  viewedDate?: Date;
  /** 「食べた量 / 目標」タップ時のコールバック (ログのページを開く) */
  onFoodPress?: () => void;
  /** 大きい数字タップ時のコールバック (収支の式を開く) */
  onHeroPress?: () => void;
}) {
  const router = useRouter();
  // この指がスワイプだったら押したことにしない
  const swiped = React.useContext(SwipedContext);
  const tap = (action?: () => void) => (action ? () => { if (!swiped.current) action(); } : undefined);
  const { dateKey, dayMacro, effectiveTarget, effectiveExerciseKcal, effectivePfc } = useDayStatus(viewedDate);

  const openExerciseSheet = useCallback(
    () => router.push({ pathname: '/exercise', params: { dateKey } }),
    [router, dateKey],
  );

  return (
    <DaySummaryView
      {...viewProps}
      macro={dayMacro}
      targetKcal={effectiveTarget}
      exerciseKcal={effectiveExerciseKcal}
      pfc={effectivePfc}
      onFoodPress={tap(onFoodPress)}
      onHeroPress={tap(onHeroPress)}
      onExercisePress={tap(openExerciseSheet)}
    />
  );
});

export const DaySummaryView = memo(function DaySummaryView({
  macro,
  targetKcal,
  exerciseKcal,
  pfc,
  onFoodPress,
  onHeroPress,
  onExercisePress,
  heroStyle,
  restStyle,
  onHeroLayout,
  passThrough,
}: SummaryViewProps & {
  macro: { kcal: number; protein: number; fat: number; carbs: number };
  targetKcal: number;
  exerciseKcal: number;
  pfc: { protein: number; fat: number; carbs: number };
}) {
  const t = useTheme();
  const tr = useT();
  const styles = useMemo(() => makeStyles(t), [t]);

  const remaining = targetKcal - Math.round(macro.kcal);
  const overTarget = remaining < 0;
  // 記録・取り消し・削除のたびに、数字が前の値から数えて移る
  const shownRemaining = useCountUp(remaining);
  const shownEaten = useCountUp(Math.round(macro.kcal));

  return (
    <View pointerEvents={passThrough ? 'box-none' : 'auto'}>
      <View pointerEvents={passThrough ? 'box-none' : 'auto'}>
          <Pressable
            onPress={onHeroPress}
            testID="status-ring-area"
            accessibilityRole="button"
            // ラベルは子の文字の読み上げを置き換えるので、数字も入れる
            accessibilityLabel={`${overTarget ? tr('home.status.over') : tr('home.status.remaining')} ${Math.abs(remaining)} kcal, ${tr('statusCard.a11y.showBalance')}`}
            accessibilityHint={tr('statusCard.a11y.showBalanceHint')}
            style={({ pressed }) => [styles.heroPress, pressed && { opacity: 0.6 }]}
          >
            {/* 言葉は数えている途中の値に合わせる (最終値に合わせると、超えた瞬間に「こえた 200」と読める) */}
            <Label size="sm" tone="secondary">{shownRemaining < 0 ? tr('home.status.over') : tr('home.status.remaining')}</Label>
            {/* 画面でいちばん大きい数字。アプリ最大の文字 (display 44px を超える) の意図的なヒーロー例外 (balanceHeroValue と同じ扱い) */}
            {/* 64px はもともと大きいので、文字サイズ設定による拡大は 1.2 倍まで (これ以上は横幅と下の行を壊す) */}
            {/* 縮めるのは大きい数字だけ (言葉まで縮めると読めなくなる) */}
            <Animated.View style={heroStyle} onLayout={(e) => onHeroLayout?.(e.nativeEvent.layout.height)}>
              <Text style={styles.heroValue} maxFontSizeMultiplier={fontScale.dense} testID="status-remaining-value">{Math.abs(shownRemaining).toLocaleString()}</Text>
            </Animated.View>
          </Pressable>

      </View>
      <Animated.View style={[styles.rest, restStyle]} pointerEvents={passThrough ? 'box-none' : 'auto'}>
          <View style={styles.subRow} pointerEvents={passThrough ? 'box-none' : 'auto'}>
            <Pressable
              onPress={onFoodPress}
              disabled={!onFoodPress}
              pointerEvents={onFoodPress ? 'auto' : 'none'}
              testID="status-food-area"
              accessibilityRole="button"
              accessibilityLabel={`${Math.round(macro.kcal)} ${tr('home.status.ofTarget', { kcal: targetKcal })}, ${tr('statusCard.a11y.openMealLog')}`}
              hitSlop={{ top: 12, bottom: 12, left: 8, right: 4 }}
              accessibilityHint={tr('statusCard.a11y.openMealLogHint')}
              style={({ pressed }) => [styles.subItem, pressed && { opacity: 0.6 }]}
            >
              <Icon name="meal" size={16} color={t.colors.content.secondary} />
              <Label tone="primary" style={styles.afterIcon}>{shownEaten.toLocaleString()}</Label>
              <Body tone="secondary" maxFontSizeMultiplier={fontScale.chrome}>{' '}{tr('home.status.ofTarget', { kcal: targetKcal.toLocaleString() })}</Body>
            </Pressable>
            <Body tone="secondary" maxFontSizeMultiplier={fontScale.chrome}>·</Body>
            <Pressable
              onPress={onExercisePress}
              testID="exercise-add-button"
              accessibilityRole="button"
              accessibilityLabel={`${tr('statusCard.burned')} ${exerciseKcal} kcal, ${tr('statusCard.a11y.viewExerciseDetail')}`}
              hitSlop={{ top: 12, bottom: 12, left: 4, right: 12 }}
              accessibilityHint={tr('statusCard.a11y.viewExerciseDetailHint')}
              style={({ pressed }) => [styles.subItem, pressed && { opacity: 0.6 }]}
            >
              <Icon name="burn" size={16} color={t.colors.content.secondary} />
              <Body tone="secondary" maxFontSizeMultiplier={fontScale.chrome} style={styles.afterIcon}>{tr('statusCard.burned')}{' '}</Body>
              <Label tone="primary">{exerciseKcal > 0 ? `+${exerciseKcal.toLocaleString()}` : '—'}</Label>
              <Icon name="chevronRight" size={16} color={t.colors.content.secondary} />
            </Pressable>
          </View>
        {/* PFC: 「P 42/100」+ 細いバー。超えたぶんは暖色 */}
        <View style={styles.pfcMiniRow} pointerEvents={passThrough ? 'none' : 'auto'}>
          <MiniProgressBar
            compact
            letter="P"
            label={tr('common.macros.protein')}
            current={macro.protein}
            target={pfc.protein}
            textColor={t.colors.nutrition.protein.text}
            graphicColor={t.colors.nutrition.protein.graphic}
            trackColor={t.colors.nutrition.protein.background}
          />
          <MiniProgressBar
            compact
            letter="F"
            label={tr('common.macros.fat')}
            current={macro.fat}
            target={pfc.fat}
            textColor={t.colors.nutrition.fat.text}
            graphicColor={t.colors.nutrition.fat.graphic}
            trackColor={t.colors.nutrition.fat.background}
          />
          <MiniProgressBar
            compact
            letter="C"
            label={tr('common.macros.carbs')}
            current={macro.carbs}
            target={pfc.carbs}
            textColor={t.colors.nutrition.carbs.text}
            graphicColor={t.colors.nutrition.carbs.graphic}
            trackColor={t.colors.nutrition.carbs.background}
          />
        </View>
      </Animated.View>
    </View>
  );
});

const makeStyles = (t: Theme) => StyleSheet.create({
  rest: { marginTop: 6, gap: 20 },
  heroPress: { alignItems: 'center' },
  // アプリでいちばん大きい数字 (numeric.hero)
  heroValue: { ...numeric.hero, color: t.colors.content.primary },
  // 文字を大きくしたときは折り返す (横に溢れて切れないように)
  // 食べた量と消費は区切り点でつなぎ、それぞれに絵を添えて見分ける
  subRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: t.spacing['2'] },
  afterIcon: { marginLeft: t.spacing['1'] },
  subItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  pfcMiniRow: { flexDirection: 'row', gap: 12, marginHorizontal: 12 },
});
