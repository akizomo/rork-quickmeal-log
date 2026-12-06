import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '@/design-system/components/Text';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { useTheme } from '@/design-system';
import { useT } from '@/hooks/useT';
import { duration, easing } from '@/design-system/tokens/primitives/motion';
import { fontSize, fontWeight, letterSpacing } from '@/design-system/tokens/primitives/typography';
import { CALORIE_WITHIN_RATIO, calorieBudgetLevel } from '@/utils/goals';

export type RingStatusMode = 'auto' | 'remaining' | 'over' | 'percent';

/** Controls what number is displayed large in the ring center.
 *  'consumed' (default) — shows consumed kcal (legacy behaviour).
 *  'remaining'          — shows remaining kcal (max 0); target shown as secondary. */
export type RingCenterMode = 'consumed' | 'remaining';

export interface CalorieOverflowRingProps {
  consumedKcal: number;
  targetKcal: number;

  size?: number;
  strokeWidth?: number;
  startAngle?: number;
  maxVisualLaps?: number;

  animate?: boolean;
  animationDurationMs?: number;
  numberAnimationDurationMs?: number;

  showCenterLabel?: boolean;
  showStatusText?: boolean;
  statusMode?: RingStatusMode;
  centerMode?: RingCenterMode;
  /** trueの場合、目標を超えていない(consumed <= target)ときに中央にチェックアイコンを表示する。
   *  showCenterLabelがfalseでも独立して機能する（数字なしリング向け）。 */
  showAchievedCheck?: boolean;
  /** チェックアイコンの色。デフォルトは progressColor */
  achievedCheckColor?: string;

  /** デフォルトは theme.colors.nutrition.calorie.track */
  trackColor?: string;
  /** デフォルトは theme.colors.nutrition.calorie.within */
  progressColor?: string;
  /** 許容バンド内の第2周リング色。デフォルトは 1周目より少し濃い moss[600] */
  toleranceColor?: string;
  /** 許容バンドを超えた第2周リング色。30% を超えたときの色。デフォルトは theme.colors.nutrition.calorie.severeExceed */
  overflowColor?: string;
  /** デフォルトは theme.colors.content.primary */
  centerTextColor?: string;
  /** デフォルトは theme.colors.content.secondary */
  subTextColor?: string;

  /** 許容バンド: この割合まで超過してもオーバー表示を出さない (デフォルト 0.1 = 10%)
   *  例: 目標 2000kcal → 2300kcal まではリング・ラベルが変化しない */
  toleranceFraction?: number;

  accessibilityLabel?: string;
  testID?: string;
}

const SHAPE_DEFAULTS = {
  size: 164,
  strokeWidth: 18,
  startAngle: -90,
  maxVisualLaps: 2,
  animate: true,
  animationDurationMs: duration.long,     // 450ms: プログレスリング入場
  numberAnimationDurationMs: duration.medium, // 300ms: 数値カウントアップ
  showCenterLabel: true,
  showStatusText: true,
  statusMode: 'auto' as RingStatusMode,
  centerMode: 'consumed' as RingCenterMode,
};

function formatKcal(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

export const CalorieOverflowRing = memo(function CalorieOverflowRing(props: CalorieOverflowRingProps) {
  const t = useTheme();
  const tr = useT();
  const {
    consumedKcal,
    targetKcal,
    size = SHAPE_DEFAULTS.size,
    strokeWidth = SHAPE_DEFAULTS.strokeWidth,
    startAngle = SHAPE_DEFAULTS.startAngle,
    maxVisualLaps = SHAPE_DEFAULTS.maxVisualLaps,
    animate = SHAPE_DEFAULTS.animate,
    animationDurationMs = SHAPE_DEFAULTS.animationDurationMs,
    numberAnimationDurationMs = SHAPE_DEFAULTS.numberAnimationDurationMs,
    showCenterLabel = SHAPE_DEFAULTS.showCenterLabel,
    showStatusText = SHAPE_DEFAULTS.showStatusText,
    statusMode = SHAPE_DEFAULTS.statusMode,
    centerMode = SHAPE_DEFAULTS.centerMode,
    showAchievedCheck = false,
    trackColor = t.colors.nutrition.calorie.track,
    progressColor = t.colors.nutrition.calorie.within.graphic,
    achievedCheckColor = progressColor,
    // 目標を超えて許容バンド(toleranceFraction)内にいる区間の色。リングは
    // Weekly/MonthlyStatsViewの3段階(amberに色相を切り替える)とは設計が違い、
    // 色相はwithin(moss)のまま濃淡だけ変える2段階システム (progressはgraphic、
    // toleranceはtext)。旧実装のcolors.moss[600]固定値がdarkで機能しなかった
    // ため一度mildExceedへ変えたが、色相を変えない元の設計に戻す (2026-08-07)。
    toleranceColor = t.colors.nutrition.calorie.within.text,
    overflowColor = t.colors.nutrition.calorie.severeExceed.graphic,
    centerTextColor = t.colors.content.primary,
    subTextColor = t.colors.content.secondary,
    accessibilityLabel,
    testID,
  } = props;
  // 超過の弧は3段階 (110% まで濃い緑 / 130% まで黄 / それより上は赤)。
  // 「オーバー」ラベルは常にリング (graphic) と別に text 用の濃い段を使う。
  // overflowColor prop は誰も override していないため、ここで独立に解決してよい。
  const overflowTextColor = calorieBudgetLevel(props.consumedKcal / Math.max(props.targetKcal, 1)) === 'severeExceed'
    ? t.colors.nutrition.calorie.severeExceed.text
    : t.colors.nutrition.calorie.mildExceed.text;

  const toleranceFraction = props.toleranceFraction ?? CALORIE_WITHIN_RATIO - 1;

  const safeTarget = Math.max(targetKcal, 1);
  const safeConsumed = Math.max(consumedKcal, 0);
  const rawProgress = safeConsumed / safeTarget;

  const radius = (size - strokeWidth) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;

  // 許容バンド: tolerance を超えて初めてオーバー表示（リング色・ラベル変化）
  const isPastTolerance = safeConsumed > safeTarget * (1 + toleranceFraction);
  // 目標を少しでも超えたら中央表示を「残量」→「超過量」に切り替え
  const isAnyOver = safeConsumed > safeTarget;
  const safeRemaining = Math.max(safeTarget - safeConsumed, 0);
  const overAmount = Math.max(safeConsumed - safeTarget, 0);
  // remaining モード: 超えた瞬間から overAmount を表示（許容内は +X 形式、許容外は オーバー +X）
  const centerValue = centerMode === 'remaining'
    ? (isAnyOver ? overAmount : safeRemaining)
    : safeConsumed;

  const progressAnim = useRef(new Animated.Value(rawProgress)).current;
  const centerAnim = useRef(new Animated.Value(centerValue)).current;
  const [animatedProgress, setAnimatedProgress] = useState<number>(rawProgress);
  const [animatedCenter, setAnimatedCenter] = useState<number>(centerValue);
  // Keep consumedAnim for statusText calculation (legacy)
  const [animatedConsumed, setAnimatedConsumed] = useState<number>(safeConsumed);
  const statusOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const id = progressAnim.addListener(({ value }) => {
      setAnimatedProgress(value);
    });
    return () => {
      progressAnim.removeListener(id);
    };
  }, [progressAnim]);

  useEffect(() => {
    const id = centerAnim.addListener(({ value }) => {
      setAnimatedCenter(value);
      if (centerMode === 'consumed') setAnimatedConsumed(value);
      else setAnimatedConsumed(safeTarget - value); // remaining → consumed
    });
    return () => {
      centerAnim.removeListener(id);
    };
  }, [centerAnim, centerMode, safeTarget]);

  useEffect(() => {
    if (!animate) {
      progressAnim.setValue(rawProgress);
      centerAnim.setValue(centerValue);
      return;
    }
    Animated.timing(progressAnim, {
      toValue: rawProgress,
      duration: animationDurationMs,
      easing: Easing.bezier(...easing.enter),
      useNativeDriver: false,
    }).start();
    Animated.timing(centerAnim, {
      toValue: centerValue,
      duration: numberAnimationDurationMs,
      easing: Easing.bezier(...easing.enter),
      useNativeDriver: false,
    }).start();
    statusOpacity.setValue(0);
    Animated.timing(statusOpacity, {
      toValue: 1,
      duration: duration.short,
      useNativeDriver: true,
    }).start();
  }, [animate, animationDurationMs, centerAnim, centerValue, numberAnimationDurationMs, progressAnim, rawProgress, statusOpacity]);

  const visibleLapCount = Math.min(Math.floor(animatedProgress), maxVisualLaps);
  const firstLapProgress = Math.min(animatedProgress, 1);
  const secondLapProgress = animatedProgress > 1 ? Math.min(animatedProgress - 1, 1) : 0;

  const firstOffset = circumference * (1 - firstLapProgress);
  const secondOffset = circumference * (1 - secondLapProgress);

  const rotation = `rotate(${startAngle} ${center} ${center})`;

  const statusText = useMemo(() => {
    if (!showStatusText) return '';
    const consumedInt = Math.round(animatedConsumed);
    const targetInt = Math.round(safeTarget);
    if (statusMode === 'percent') {
      return `${Math.round((consumedInt / targetInt) * 100)}%`;
    }
    if (statusMode === 'remaining') {
      return `${Math.max(targetInt - consumedInt, 0).toLocaleString()} kcal left`;
    }
    if (statusMode === 'over') {
      return `${Math.max(consumedInt - targetInt, 0).toLocaleString()} kcal over`;
    }
    const over = consumedInt - targetInt;
    if (over <= 0) {
      return tr('calorieRing.statusRemaining', { kcal: Math.abs(over).toLocaleString() });
    }
    const overRatio = over / safeTarget;
    // tolerance 以内はソフトな表示のみ、超えたら「多め」
    if (overRatio <= toleranceFraction) {
      return tr('calorieRing.statusOverSoft', { kcal: over.toLocaleString() });
    }
    return tr('calorieRing.statusOver', { kcal: over.toLocaleString() });
  }, [animatedConsumed, safeTarget, showStatusText, statusMode, toleranceFraction]);

  return (
    <View
      style={[styles.container, { width: size, height: size }]}
      accessible
      accessibilityRole="image"
      // 既定ラベルが英語 ("of ... kilocalories") のままで、日本語 VoiceOver が
      // 英語読みしていた (2026-08-09修正)。
      accessibilityLabel={
        accessibilityLabel ?? tr('calorieRing.a11yDefault', { target: formatKcal(safeTarget), consumed: formatKcal(safeConsumed) })
      }
      testID={testID ?? 'calorie-overflow-ring'}
    >
      <Svg width={size} height={size}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {visibleLapCount >= 1 || firstLapProgress > 0 ? (
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={progressColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={firstOffset}
            transform={rotation}
          />
        ) : null}
        {secondLapProgress > 0 ? (
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={!isPastTolerance
              ? toleranceColor
              : calorieBudgetLevel(rawProgress) === 'severeExceed' ? overflowColor : t.colors.nutrition.calorie.mildExceed.graphic}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={secondOffset}
            transform={rotation}
          />
        ) : null}
      </Svg>

      {showCenterLabel ? (
        <View style={styles.centerWrap} pointerEvents="none">
          {centerMode === 'remaining' ? (
            // 目標以下:「のこり」/ 許容内超過: ラベルなし / 許容外: 「オーバー」
            !isAnyOver ? (
              <Text style={[styles.centerModeLabel, { color: subTextColor }]} numberOfLines={1}>{tr('calorieRing.remaining')}</Text>
            ) : isPastTolerance ? (
              <Text style={[styles.centerModeLabel, { color: overflowTextColor }]} numberOfLines={1}>{tr('calorieRing.over')}</Text>
            ) : null
          ) : null}
          <Text style={[styles.kcalValue, { color: centerTextColor }]} numberOfLines={1}>
            {isAnyOver && centerMode === 'remaining' ? '+' : ''}{formatKcal(animatedCenter)}
          </Text>
          <Text style={[styles.kcalTarget, { color: subTextColor }]} numberOfLines={1}>
            / {formatKcal(safeTarget)} kcal
          </Text>
          {showStatusText && centerMode === 'consumed' ? (
            <Animated.Text
              style={[styles.statusText, { color: subTextColor, opacity: statusOpacity }]}
              numberOfLines={1}
            >
              {statusText}
            </Animated.Text>
          ) : null}
        </View>
      ) : showAchievedCheck && !isAnyOver ? (
        <View style={styles.centerWrap} pointerEvents="none">
          <Svg width={Math.round(size * 0.38)} height={Math.round(size * 0.38)} viewBox="0 0 24 24">
            <Polyline
              points="4 13 9.5 18.5 20 6"
              fill="none"
              stroke={achievedCheckColor}
              strokeWidth={4.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerWrap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerModeLabel: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
    marginBottom: 1,
  },
  kcalValue: {
    fontSize: fontSize['4xl'],
    fontWeight: fontWeight.bold,
    letterSpacing: letterSpacing.tighter,
  },
  kcalTarget: {
    marginTop: 4,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
  },
  statusText: {
    marginTop: 4,
    fontSize: fontSize.xs,
    fontWeight: '600',
  },
});
