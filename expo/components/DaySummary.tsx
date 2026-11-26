/**
 * DaySummary — その日の数値まわり: 「のこり」(大) / 「食べた量 / 目標 kcal · 消費 +N ›」 / PFC (PRD v1.25 §6.10)。
 *
 * ホーム (StatusCard) と、ログのページへ移るあいだ画面に残る複製 (HomeScreen) の両方で使う。
 * ログを開くと、この部分だけが縮みながら上へ移る。heroStyle / restStyle はその動きを外から当てるためのもの
 * (大きい数字は縮め、下の行と PFC は文字を小さくせずに詰める)。
 */
import { useRouter } from 'expo-router';
import React, { memo, useCallback, useMemo } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { MiniProgressBar } from '@/components/MiniProgressBar';
import { useCountUp } from '@/components/motion/useCountUp';
import { Body, Caption, Icon, Label, useTheme, type Theme } from '@/design-system';
import { useDayStatus } from '@/hooks/useDayStatus';
import { useT } from '@/hooks/useT';
import { isPastTolerance } from '@/utils/calorie-tolerance';

type MotionStyle = Animated.WithAnimatedValue<StyleProp<ViewStyle>>;

export const DaySummary = memo(function DaySummary({
  viewedDate,
  onFoodPress,
  heroStyle,
  restStyle,
  onHeroLayout,
  passThrough,
}: {
  viewedDate?: Date;
  /** 「食べた量 / 目標」タップ時のコールバック (ログのページを開く) */
  onFoodPress?: () => void;
  heroStyle?: MotionStyle;
  restStyle?: MotionStyle;
  onHeroLayout?: (height: number) => void;
  /** ログのページに重ねるとき: 押せる場所以外の指は下のページに通す (どこからでも下へ引いて閉じられる) */
  passThrough?: boolean;
}) {
  const t = useTheme();
  const tr = useT();
  const styles = useMemo(() => makeStyles(t), [t]);
  const router = useRouter();
  const { dateKey, dayMacro, effectiveTarget, effectiveExerciseKcal, effectivePfc } = useDayStatus(viewedDate);

  const openExerciseSheet = useCallback(
    () => router.push({ pathname: '/exercise', params: { dateKey } }),
    [router, dateKey],
  );

  const remaining = effectiveTarget - Math.round(dayMacro.kcal);
  // 少しの超過は「こえた」と言わず、+N だけにする (旧リングと同じ許容幅)
  const pastTolerance = isPastTolerance(effectiveTarget > 0 ? dayMacro.kcal / effectiveTarget : 0);
  const overTarget = remaining < 0;
  // 記録・取り消し・削除のたびに、数字が前の値から数えて移る
  const shownRemaining = useCountUp(remaining);
  const shownEaten = useCountUp(Math.round(dayMacro.kcal));

  return (
    <View pointerEvents={passThrough ? 'box-none' : 'auto'}>
      <View pointerEvents={passThrough ? 'box-none' : 'auto'}>
          <Pressable
            onPress={() => router.push('/balance')}
            testID="status-ring-area"
            accessibilityRole="button"
            // ラベルは子の文字の読み上げを置き換えるので、数字も入れる
            accessibilityLabel={`${pastTolerance ? tr('home.status.over') : overTarget ? '+' : tr('home.status.remaining')} ${Math.abs(remaining)} kcal、${tr('statusCard.a11y.showBalance')}`}
            accessibilityHint={tr('statusCard.a11y.showBalanceHint')}
            style={({ pressed }) => [styles.heroPress, pressed && { opacity: 0.6 }]}
          >
            {/* 言葉は数えている途中の値に合わせる (最終値に合わせると、超えた瞬間に「こえた 200」と読める) */}
            <Caption tone="secondary">{shownRemaining >= 0 ? tr('home.status.remaining') : pastTolerance ? tr('home.status.over') : 'kcal'}</Caption>
            {/* 画面でいちばん大きい数字。アプリ最大の文字 (display 44px を超える) の意図的なヒーロー例外 (balanceHeroValue と同じ扱い) */}
            {/* 64px はもともと大きいので、文字サイズ設定による拡大は 1.2 倍まで (これ以上は横幅と下の行を壊す) */}
            {/* 縮めるのは大きい数字だけ (言葉まで縮めると読めなくなる) */}
            <Animated.View style={heroStyle} onLayout={(e) => onHeroLayout?.(e.nativeEvent.layout.height)}>
              <Text style={styles.heroValue} maxFontSizeMultiplier={1.2} testID="status-remaining-value">{shownRemaining < 0 && !pastTolerance ? '+' : ''}{Math.abs(shownRemaining).toLocaleString()}</Text>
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
              accessibilityLabel={`${Math.round(dayMacro.kcal)} ${tr('home.status.ofTarget', { kcal: effectiveTarget })}、${tr('statusCard.a11y.openMealLog')}`}
              hitSlop={{ top: 12, bottom: 12, left: 8, right: 4 }}
              accessibilityHint={tr('statusCard.a11y.openMealLogHint')}
              style={({ pressed }) => [styles.subItem, pressed && { opacity: 0.6 }]}
            >
              <Label size="sm" tone="primary">{shownEaten.toLocaleString()}</Label>
              <Body size="sm" tone="secondary">{' '}{tr('home.status.ofTarget', { kcal: effectiveTarget.toLocaleString() })}</Body>
            </Pressable>
            <Body size="sm" tone="secondary">·</Body>
            <Pressable
              onPress={openExerciseSheet}
              testID="exercise-add-button"
              accessibilityRole="button"
              accessibilityLabel={`${tr('statusCard.burned')} ${effectiveExerciseKcal} kcal、${tr('statusCard.a11y.viewExerciseDetail')}`}
              hitSlop={{ top: 12, bottom: 12, left: 4, right: 12 }}
              accessibilityHint={tr('statusCard.a11y.viewExerciseDetailHint')}
              style={({ pressed }) => [styles.subItem, pressed && { opacity: 0.6 }]}
            >
              <Body size="sm" tone="secondary">{tr('statusCard.burned')}{' '}</Body>
              <Label size="sm" tone="primary">{effectiveExerciseKcal > 0 ? `+${effectiveExerciseKcal.toLocaleString()}` : '—'}</Label>
              <Icon name="chevronRight" size={12} color={t.colors.content.secondary} />
            </Pressable>
          </View>
        {/* PFC: 「P 42/100」+ 細いバー。超えたぶんは暖色 */}
        <View style={styles.pfcMiniRow} pointerEvents={passThrough ? 'none' : 'auto'}>
          <MiniProgressBar
            compact
            letter="P"
            label={tr('common.macros.protein')}
            current={dayMacro.protein}
            target={effectivePfc.protein}
            textColor={t.colors.nutrition.protein.text}
            graphicColor={t.colors.nutrition.protein.graphic}
            trackColor={t.colors.nutrition.protein.background}
          />
          <MiniProgressBar
            compact
            letter="F"
            label={tr('common.macros.fat')}
            current={dayMacro.fat}
            target={effectivePfc.fat}
            textColor={t.colors.nutrition.fat.text}
            graphicColor={t.colors.nutrition.fat.graphic}
            trackColor={t.colors.nutrition.fat.background}
          />
          <MiniProgressBar
            compact
            letter="C"
            label={tr('common.macros.carbs')}
            current={dayMacro.carbs}
            target={effectivePfc.carbs}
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
  // 64px (display 44px を超える)。アプリで最大の文字。ホームの主役 (のこり) だけの意図的な例外。weight 300 で軽く見せる
  heroValue: {
    fontSize: 64,
    fontWeight: '300',
    color: t.colors.content.primary,
    letterSpacing: -2,
    lineHeight: 68,
  },
  // 文字を大きくしたときは折り返す (横に溢れて切れないように)
  subRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 8 },
  subItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  pfcMiniRow: { flexDirection: 'row', gap: 12, marginHorizontal: 12 },
});
