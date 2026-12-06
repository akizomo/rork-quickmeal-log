/**
 * HealthExerciseIllustration — ヘルスの運動が自動で届き、今日の目標に注ぎ込まれて増える (/health-connect)。
 * 数字は例。実際の画面ではなくイラストで見せる。
 *
 * 1周: 運動のカードが落ちてくる → 「+150」に縮んで目標へ注ぎ込まれる → 目標が弾み、数字と水位が上がる
 * → しばらく見せる → 静かに薄くなって最初の数字に入れ替わる (数え下げない。「目標が減った」と見せない)。
 * 振動は最初の1周だけ。「動きを減らす」設定では、増えた状態で止める。
 */
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { useCountUp } from '@/components/motion/useCountUp';
import { Badge, Body, Caption, Icon, Label, useTheme } from '@/design-system';
import { Text } from '@/design-system/components/Text';
import { duration, easing, spring } from '@/design-system/tokens/primitives/motion';
import { numeric } from '@/design-system/tokens/primitives/typography';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useT } from '@/hooks/useT';

const BASE_TARGET = 1850;
const EXERCISE_KCAL = 150;

// 場面の進行 (ms)。画面遷移ではなく、読ませるための間合い
const ARRIVE_AT = 400;
const POUR_AT = 1500;
const ABSORB_AT = 2400;
const FADE_AT = 5600;
const RESET_AT = 6000;
const LOOP_MS = 6600;

// 舞台の寸法 (px)。カードと目標の位置関係で動きの距離が決まる
const STAGE_HEIGHT = 264;
const GOAL_TOP = 92;
const GOAL_HEIGHT = STAGE_HEIGHT - GOAL_TOP;
const WATER_LOW = 0.18;
const WATER_HIGH = 0.32;

const bezier = (points: readonly [number, number, number, number]) => Easing.bezier(...points);

function TargetNumber({ value }: { value: number }) {
  const t = useTheme();
  const shown = useCountUp(value);
  return (
    <Text style={[numeric.hero, { color: t.colors.content.primary }]} allowFontScaling={false}>
      {shown.toLocaleString()}
    </Text>
  );
}

export function HealthExerciseIllustration() {
  const t = useTheme();
  const tr = useT();
  const reduceMotion = useReduceMotion();
  const [added, setAdded] = useState(false);
  // 数字を数え下げずに入れ替えるため、1周ごとに数字の部品を作り直す
  const [cycle, setCycle] = useState(0);
  const felt = useRef(false);

  const [card] = useState(() => new Animated.Value(0));
  const [pour] = useState(() => new Animated.Value(0));
  const [chip] = useState(() => new Animated.Value(0));
  const [bump] = useState(() => new Animated.Value(1));
  const [water] = useState(() => new Animated.Value(0));
  const [face] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reduceMotion) {
      water.setValue(1);
      return;
    }
    let timers: ReturnType<typeof setTimeout>[] = [];
    const run = () => {
      timers = [
        setTimeout(() => {
          Animated.spring(card, { toValue: 1, ...spring.pop, useNativeDriver: true }).start();
        }, ARRIVE_AT),
        setTimeout(() => {
          Animated.parallel([
            Animated.timing(pour, { toValue: 1, duration: duration.medium, easing: bezier(easing.exit), useNativeDriver: true }),
            Animated.timing(chip, { toValue: 1, duration: ABSORB_AT - POUR_AT, easing: bezier(easing.standard), useNativeDriver: true }),
          ]).start();
        }, POUR_AT),
        setTimeout(() => {
          setAdded(true);
          if (!felt.current) {
            felt.current = true;
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
          }
          Animated.sequence([
            Animated.timing(bump, { toValue: 1.06, duration: duration.fast, easing: bezier(easing.standard), useNativeDriver: true }),
            Animated.spring(bump, { toValue: 1, ...spring.pop, useNativeDriver: true }),
          ]).start();
          Animated.spring(water, { toValue: 1, ...spring.enter, useNativeDriver: false }).start();
        }, ABSORB_AT),
        setTimeout(() => {
          Animated.parallel([
            Animated.timing(face, { toValue: 0, duration: duration.medium, easing: bezier(easing.exit), useNativeDriver: true }),
            Animated.timing(water, { toValue: 0, duration: duration.xlong, easing: bezier(easing.standard), useNativeDriver: false }),
          ]).start();
        }, FADE_AT),
        setTimeout(() => {
          card.setValue(0);
          pour.setValue(0);
          chip.setValue(0);
          setAdded(false);
          setCycle((c) => c + 1);
          Animated.timing(face, { toValue: 1, duration: duration.medium, easing: bezier(easing.enter), useNativeDriver: true }).start();
        }, RESET_AT),
        setTimeout(run, LOOP_MS),
      ];
    };
    run();
    return () => timers.forEach(clearTimeout);
  }, [reduceMotion, card, pour, chip, bump, water, face]);

  const showAdded = reduceMotion || added;
  const surface = { backgroundColor: t.colors.surface.raised, borderRadius: t.radius.xl };

  return (
    <View
      style={{ height: STAGE_HEIGHT, marginHorizontal: t.spacing['3'] }}
      accessible
      accessibilityLabel={tr('healthConnect.demo.a11y')}
      testID="health-connect-illustration"
    >
      {/* 目標のカード */}
      <Animated.View style={[styles.goal, surface, { top: GOAL_TOP, height: GOAL_HEIGHT, transform: [{ scale: bump }] }]}>
        <Animated.View
          style={[
            styles.water,
            {
              backgroundColor: t.colors.nutrition.calorie.within.background,
              height: water.interpolate({ inputRange: [0, 1], outputRange: [GOAL_HEIGHT * WATER_LOW, GOAL_HEIGHT * WATER_HIGH] }),
            },
          ]}
        />
        <Caption tone="secondary" allowFontScaling={false}>{tr('healthConnect.demo.target')}</Caption>
        <Animated.View style={{ alignItems: 'center', opacity: face }}>
          <TargetNumber key={cycle} value={showAdded ? BASE_TARGET + EXERCISE_KCAL : BASE_TARGET} />
          <Label size="sm" style={{ opacity: showAdded ? 1 : 0 }} allowFontScaling={false}>
            {tr('healthConnect.demo.added', { kcal: EXERCISE_KCAL })}
          </Label>
        </Animated.View>
      </Animated.View>

      {/* ヘルスから届く運動 */}
      {reduceMotion ? null : (
        <>
          <Animated.View
            style={[
              styles.exercise,
              surface,
              {
                gap: t.spacing['3'],
                padding: t.spacing['3'],
                borderColor: t.colors.border.subtle,
                opacity: Animated.multiply(card, pour.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })),
                transform: [
                  { translateY: card.interpolate({ inputRange: [0, 1], outputRange: [-t.spacing['8'], 0] }) },
                  { translateY: pour.interpolate({ inputRange: [0, 1], outputRange: [0, t.spacing['6']] }) },
                  { scale: pour.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }) },
                ],
              },
            ]}
          >
            <Icon name="steps" size={24} color={t.colors.action.primary.default} />
            <View style={{ flex: 1 }}>
              <Label size="sm" allowFontScaling={false}>{tr('healthConnect.demo.workout')}</Label>
              <Body size="sm" tone="secondary" allowFontScaling={false}>{`${EXERCISE_KCAL} kcal`}</Body>
            </View>
            <Badge tone="brand">{tr('exercise.sourceHealth')}</Badge>
          </Animated.View>
          <Animated.View
            style={[
              styles.chipRow,
              {
                opacity: chip.interpolate({ inputRange: [0, 0.2, 0.85, 1], outputRange: [0, 1, 1, 0] }),
                transform: [
                  { translateY: chip.interpolate({ inputRange: [0, 1], outputRange: [t.spacing['6'], GOAL_TOP + GOAL_HEIGHT / 2] }) },
                  { scale: chip.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.6, 1.15, 0.6] }) },
                ],
              },
            ]}
          >
            <View style={{ backgroundColor: t.colors.action.primary.default, borderRadius: t.radius.full, paddingHorizontal: t.spacing['4'], paddingVertical: t.spacing['2'] }}>
              <Label size="sm" tone="onAction" allowFontScaling={false}>{`+${EXERCISE_KCAL}`}</Label>
            </View>
          </Animated.View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  goal: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  water: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  exercise: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  chipRow: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
});
