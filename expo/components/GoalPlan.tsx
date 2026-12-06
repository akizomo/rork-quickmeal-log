/**
 * GoalPlan — 登録の最後の「この目標ではじめる」画面の中身 (PRD §5 Phase 4)。
 *
 * 目標を一文で言い切り → 見通しのグラフ (線が引かれ、目標の旗が立つと9つの点がはじける) → 1日の目安
 * → 入力した内容 → 進みかた → どんな人に向いているか → 計算の出典。ここだけは演出をしてよい (PRD §3.1)。
 * 一度きりの節目なので繰り返さない。「動きを減らす」設定では完成した状態で出す。
 *
 * 言葉の約束: 体重は約束しない (「目安」)。食べ方として八分目は勧めない。写真記録との優劣は書かない。
 */
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { useCountUp } from '@/components/motion/useCountUp';
import { SourcesLink } from '@/components/SourcesLink';
import { Body, Caption, Card, Heading, Icon, type IconName, Label, MacroCard, useTheme, type Theme } from '@/design-system';
import { Text } from '@/design-system/components/Text';
import { duration, easing, spring } from '@/design-system/tokens/primitives/motion';
import { numeric } from '@/design-system/tokens/primitives/typography';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useT } from '@/hooks/useT';
import type { GoalDirection } from '@/types/nutrition';
import { goalDate, goalTrend, type GoalTrend } from '@/utils/goal-plan';
import type { GoalRecommendation } from '@/utils/goals';
import { formatDisplayWeight, weightSuffix, type UnitSystem } from '@/utils/units';

// 場面の進行 (ms)
const LINE_AT = 500;
const LINE_MS = 1300;
const FLAG_AT = LINE_AT + LINE_MS;
const KCAL_AT = FLAG_AT + 300;

const CHART_HEIGHT = 116;
const BASELINE = CHART_HEIGHT - 6;
const POINTS: Record<GoalTrend, { from: number; to: number }> = {
  down: { from: 40, to: 92 },
  up: { from: 96, to: 66 },
  keep: { from: 78, to: 78 },
};
const BUBBLE_WIDTH = 96;
const BURST_DOTS = 9; // ロゴの9つの点
const BURST_RADIUS = 34;

const bezier = (points: readonly [number, number, number, number]) => Easing.bezier(...points);

/** 指定の時刻に true になる。「動きを減らす」設定では最初から true */
function useAfter(ms: number, skip: boolean): boolean {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDone(true), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return skip || done;
}

function Burst({ x, y, fire }: { x: number; y: number; fire: boolean }) {
  const t = useTheme();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!fire) return;
    Animated.timing(progress, { toValue: 1, duration: duration.xlong + duration.medium, easing: bezier(easing.enter), useNativeDriver: true }).start();
  }, [fire, progress]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x - 4, top: y - 4 }}>
      {Array.from({ length: BURST_DOTS }, (_, i) => {
        const angle = (i / BURST_DOTS) * Math.PI * 2;
        const r = BURST_RADIUS + (i % 3) * 10;
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              width: 8,
              height: 8,
              borderRadius: t.radius.full,
              backgroundColor: t.colors.action.primary.default,
              opacity: progress.interpolate({ inputRange: [0, 0.05, 0.6, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * r] }) },
                { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * r] }) },
              ],
            }}
          />
        );
      })}
    </View>
  );
}

function TrendChart({
  trend,
  targetLabel,
  startLabel,
  endLabel,
}: {
  trend: GoalTrend;
  targetLabel: string;
  startLabel: string;
  endLabel: string;
}) {
  const t = useTheme();
  const tr = useT();
  const reduceMotion = useReduceMotion();
  const [width, setWidth] = useState(0);
  const [reveal] = useState(() => new Animated.Value(0));
  const [flag] = useState(() => new Animated.Value(0));
  const landed = useAfter(FLAG_AT, reduceMotion);

  useEffect(() => {
    if (reduceMotion || width === 0) return;
    const anim = Animated.sequence([
      Animated.delay(LINE_AT),
      Animated.timing(reveal, { toValue: 1, duration: LINE_MS, easing: bezier(easing.standard), useNativeDriver: false }),
      Animated.spring(flag, { toValue: 1, ...spring.pop, useNativeDriver: false }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [reduceMotion, width, reveal, flag]);

  useEffect(() => {
    if (landed && !reduceMotion) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  }, [landed, reduceMotion]);

  const { from, to } = POINTS[trend];
  const x0 = 8;
  const x1 = Math.max(x0, width - 20);
  const mid = (x0 + x1) / 2;
  const line = `M ${x0} ${from} C ${mid} ${from}, ${mid} ${to}, ${x1} ${to}`;
  const bubbleLeft = Math.max(0, Math.min(width - BUBBLE_WIDTH, x1 - BUBBLE_WIDTH + 20));

  return (
    <View accessible accessibilityLabel={`${startLabel}, ${endLabel}, ${tr('onboarding.preview.targetBubble')} ${targetLabel}`}>
      <View style={{ height: CHART_HEIGHT }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <>
            {/* 左から幕を開けるように線を引く */}
            <Animated.View
              style={{
                overflow: 'hidden',
                height: CHART_HEIGHT,
                width: reduceMotion ? width : reveal.interpolate({ inputRange: [0, 1], outputRange: [x0 * 2, width] }),
              }}
            >
              <Svg width={width} height={CHART_HEIGHT}>
                <Path d={`${line} L ${x1} ${BASELINE} L ${x0} ${BASELINE} Z`} fill={t.colors.action.primary.container} />
                <Path d={line} fill="none" stroke={t.colors.action.primary.default} strokeWidth={2.5} strokeLinecap="round" />
              </Svg>
            </Animated.View>
            <Svg width={width} height={CHART_HEIGHT} style={StyleSheet.absoluteFill}>
              <Line x1={x0} y1={BASELINE} x2={width} y2={BASELINE} stroke={t.colors.border.subtle} strokeWidth={1} />
              <Circle cx={x0} cy={from} r={5} fill={t.colors.surface.raised} stroke={t.colors.action.primary.default} strokeWidth={2} />
              {landed ? <Circle cx={x1} cy={to} r={7} fill={t.colors.action.primary.default} /> : null}
            </Svg>
            <Animated.View
              style={[
                styles.bubble,
                {
                  left: bubbleLeft,
                  top: to - 58,
                  width: BUBBLE_WIDTH,
                  backgroundColor: t.colors.action.primary.default,
                  borderRadius: t.radius.md,
                  paddingVertical: t.spacing['1'],
                  ...t.elevation.md,
                  opacity: reduceMotion ? 1 : flag,
                  transform: [{ translateY: reduceMotion ? 0 : flag.interpolate({ inputRange: [0, 1], outputRange: [-t.spacing['3'], 0] }) }],
                },
              ]}
            >
              <Caption tone="onAction">{tr('onboarding.preview.targetBubble')}</Caption>
              <Label size="sm" tone="onAction" maxFontSizeMultiplier={1.2}>{targetLabel}</Label>
            </Animated.View>
            {reduceMotion ? null : <Burst x={x1} y={to} fire={landed} />}
          </>
        ) : null}
      </View>
      <View style={styles.between}>
        <Caption tone="secondary">{startLabel}</Caption>
        <Caption tone="secondary">{endLabel}</Caption>
      </View>
    </View>
  );
}

function DailyKcal({ kcal }: { kcal: number }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const started = useAfter(KCAL_AT, reduceMotion);
  const shown = useCountUp(started ? kcal : 0);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: t.spacing['1'] }}>
      <Text style={[numeric.hero, { color: t.colors.content.primary }]} maxFontSizeMultiplier={1.2} testID="goal-plan-kcal">
        {shown.toLocaleString()}
      </Text>
      <Body tone="secondary">kcal</Body>
    </View>
  );
}

function IconRow({ t, icon, title, detail }: { t: Theme; icon: IconName; title: string; detail?: string }) {
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing['3'], backgroundColor: t.colors.surface.default, borderRadius: t.radius.lg, padding: t.spacing['3'] }}
    >
      <View style={[styles.iconBox, { backgroundColor: t.colors.action.primary.container, borderRadius: t.radius.md }]}>
        <Icon name={icon} size={20} color={t.colors.action.primary.default} />
      </View>
      <View style={{ flex: 1, gap: t.spacing['0.5'] }}>
        <Label size="sm">{title}</Label>
        {detail ? <Body size="sm" tone="secondary">{detail}</Body> : null}
      </View>
    </View>
  );
}

export function GoalPlan({
  recommendation,
  direction,
  currentWeightKg,
  currentBodyFatPct,
  activityLabel,
  paceLabel,
  unitSystem,
  locale,
}: {
  recommendation: GoalRecommendation;
  direction: GoalDirection;
  currentWeightKg: number;
  currentBodyFatPct: number | null;
  activityLabel: string | null;
  paceLabel: string | null;
  unitSystem: UnitSystem;
  locale: string;
}) {
  const t = useTheme();
  const tr = useT();
  const reduceMotion = useReduceMotion();
  const [pop] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, ...spring.pop, useNativeDriver: true }).start();
  }, [pop]);

  const weight = (kg: number) => `${formatDisplayWeight(kg, unitSystem)} ${weightSuffix(unitSystem)}`;
  const date = goalDate(new Date()).toLocaleDateString(locale === 'ja' ? 'ja-JP' : 'en-US', { month: 'long', day: 'numeric' });
  const trend = goalTrend(currentWeightKg, recommendation.targetWeightKg);
  const delta = `${formatDisplayWeight(Math.abs(recommendation.targetWeightKg - currentWeightKg), unitSystem)}${weightSuffix(unitSystem)}`;
  const headline = tr(`onboarding.preview.headline.${trend}`, { date, delta });
  const withFat = (kg: number, pct: number | null) =>
    pct ? `${weight(kg)}${tr('onboarding.preview.bodyFat', { pct })}` : weight(kg);

  const card = { gap: t.spacing['2'] };

  return (
    <View style={{ gap: t.spacing['3'] }}>
      <View style={{ alignItems: 'center', gap: t.spacing['3'], paddingBottom: t.spacing['2'] }}>
        <Animated.View
          style={[
            styles.check,
            { backgroundColor: t.colors.action.primary.default, borderRadius: t.radius.full, transform: [{ scale: reduceMotion ? 1 : pop }] },
          ]}
        >
          <Icon name="check" size={24} color={t.colors.content.onAction} />
        </Animated.View>
        <Heading size="2xl" align="center" testID="goal-plan-headline">{headline}</Heading>
      </View>

      <Card variant="raised" style={card}>
        <Label>{tr('onboarding.preview.outlookTitle')}</Label>
        <Body size="sm" tone="secondary">{tr('onboarding.preview.outlookNote')}</Body>
        <TrendChart
          trend={trend}
          targetLabel={weight(recommendation.targetWeightKg)}
          startLabel={tr('onboarding.preview.today', { weight: weight(currentWeightKg) })}
          endLabel={date}
        />
      </Card>

      <Card variant="raised" style={card}>
        <Label>{tr('onboarding.preview.dailyGoal')}</Label>
        <Body size="sm" tone="secondary">{tr('onboarding.preview.dailyNote')}</Body>
        <DailyKcal kcal={recommendation.targetKcal} />
        <View style={{ flexDirection: 'row', gap: t.spacing['2'] }}>
          <MacroCard kind="protein" value={recommendation.proteinG} />
          <MacroCard kind="fat" value={recommendation.fatG} />
          <MacroCard kind="carbs" value={recommendation.carbsG} />
        </View>
        {recommendation.note ? (
          <Body size="sm" weight="semibold" style={{ color: t.colors.status.warning.default }}>{recommendation.note}</Body>
        ) : null}
      </Card>

      <Card variant="raised" style={card}>
        <Label>{tr('onboarding.preview.yoursTitle')}</Label>
        <Body size="sm" tone="secondary">{tr('onboarding.preview.yoursNote')}</Body>
        <IconRow t={t} icon="user" title={tr('onboarding.preview.nowRow', { value: withFat(currentWeightKg, currentBodyFatPct) })} />
        <IconRow t={t} icon="flag" title={tr('onboarding.preview.goalRow', { value: withFat(recommendation.targetWeightKg, recommendation.targetBodyFatPct) })} />
        {activityLabel ? <IconRow t={t} icon="steps" title={tr('onboarding.preview.activityRow', { value: activityLabel })} /> : null}
        {paceLabel ? <IconRow t={t} icon="levelMid" title={tr('onboarding.preview.paceLabel', { pace: paceLabel })} /> : null}
      </Card>

      <Card variant="raised" style={card}>
        <Label>{tr('onboarding.preview.pathTitle')}</Label>
        <IconRow t={t} icon="touch" title={tr('onboarding.preview.path.log.title')} detail={tr('onboarding.preview.path.log.body')} />
        <IconRow t={t} icon="pie" title={tr('onboarding.preview.path.pfc.title')} detail={tr(`onboarding.preview.path.pfc.${direction}`)} />
        <IconRow t={t} icon="calendar" title={tr('onboarding.preview.path.review.title')} detail={tr('onboarding.preview.path.review.body')} />
      </Card>

      <Card variant="raised" style={card}>
        <Heading size="xl">{tr('onboarding.preview.fits.title')}</Heading>
        <Body size="sm" tone="secondary">{tr('onboarding.preview.fits.lead')}</Body>
        <IconRow t={t} icon="touch" title={tr('onboarding.preview.fits.lazy.title')} detail={tr('onboarding.preview.fits.lazy.body')} />
        <IconRow t={t} icon="noPhoto" title={tr('onboarding.preview.fits.forget.title')} detail={tr('onboarding.preview.fits.forget.body')} />
        <IconRow t={t} icon="balance" title={tr('onboarding.preview.fits.rough.title')} detail={tr('onboarding.preview.fits.rough.body')} />
      </Card>

      <SourcesLink testID="onboarding-preview-sources-link" />
    </View>
  );
}

const styles = StyleSheet.create({
  check: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  bubble: { position: 'absolute', alignItems: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  iconBox: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
