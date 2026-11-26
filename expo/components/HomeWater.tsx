/**
 * HomeWater — 画面全体の水位 (PRD v1.25 §6.10)。下から、今日の目標に対して食べたぶんだけ満ちる。
 * 目標ちょうどで画面の8割。許容幅 (15%) を超えたら暖色。目標の位置は、画面右端の小さな刻みで示す。
 *
 * 描画は Skia、動きは Reanimated で、すべて UI スレッドで計算する (JS スレッドを使わない)。
 * 液体らしさ:
 *   - 水面は波長と速さの違う波の重ね合わせ (同じ形が繰り返して見えない)。奥にもう1枚、薄い水面
 *   - 水位は重いバネで上下し、行き過ぎて戻る
 *   - 記録して水位が変わると、大きく波立ってから約3秒で静まる
 *   - 深いほどわずかに濃くなり、水面に細い光の線
 * 「動きを減らす」設定では波は止まり、水位はすぐ切り替わる。
 */
import { Canvas, LinearGradient, Path, vec } from '@shopify/react-native-skia';
import React, { memo, useEffect, useRef } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  Easing,
  ReduceMotion,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/design-system';
import { physicalSpring } from '@/design-system/tokens/primitives/motion-physics';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { isPastTolerance } from '@/utils/calorie-tolerance';

/** 目標ちょうどのときの水位 (画面の高さに対する割合)。腹八分目 = 8割。超えても上に2割の余白がある */
export const GOAL_LEVEL = 0.8;

// 波の形。motion トークンは一度きりの遷移用で、流れ続ける波の値は無いため、ここで持つ。
const STEP = 6;                 // 水面を折れ線にする横の刻み (px)
const IDLE_AMPLITUDE = 4;       // ふだんの波の高さ (px)
const SLOSH_AMPLITUDE = 16;     // 記録した直後に足す波の高さ (px)
const SLOSH_RISE_MS = 140;
const SLOSH_SETTLE_MS = 3000;

/** 水面の y。phase を変えると別の水面 (奥の層) になる */
function surfaceY(x: number, time: number, base: number, slosh: number, width: number, phase: number): number {
  'worklet';
  const u = (x / width) * Math.PI * 2;
  const idle = Math.sin(u * 1.1 + time * 1.25 + phase) * 0.65 + Math.sin(u * 2.3 - time * 1.9 + phase * 2) * 0.35;
  const burst = Math.sin(u * 1.6 - time * 5.2 + phase) * 0.7 + Math.sin(u * 3.1 + time * 6.6) * 0.3;
  return base + idle * IDLE_AMPLITUDE + burst * slosh * SLOSH_AMPLITUDE;
}

/** 水面から画面の下端までを閉じた SVG パス。closed=false なら水面の線だけ */
function waterPath(time: number, base: number, slosh: number, width: number, height: number, phase: number, closed: boolean): string {
  'worklet';
  let d = `M 0 ${surfaceY(0, time, base, slosh, width, phase)}`;
  for (let x = STEP; x < width + STEP; x += STEP) {
    d += ` L ${x} ${surfaceY(x, time, base, slosh, width, phase)}`;
  }
  if (closed) d += ` L ${width + STEP} ${height} L 0 ${height} Z`;
  return d;
}

export const HomeWater = memo(function HomeWater({ ratio, height }: { ratio: number; height: number }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const target = Math.max(0, Math.min(1, ratio * GOAL_LEVEL));

  const level = useSharedValue(target);
  const slosh = useSharedValue(0);
  const time = useSharedValue(0);
  const previous = useRef(target);

  const clock = useFrameCallback((frame) => {
    time.set(time.get() + (frame.timeSincePreviousFrame ?? 16) / 1000);
  });
  useEffect(() => {
    clock.setActive(!reduceMotion);
  }, [clock, reduceMotion]);

  useEffect(() => {
    const change = target - previous.current;
    previous.current = target;
    level.set(withSpring(target, { ...physicalSpring.liquid, reduceMotion: ReduceMotion.System }));
    if (Math.abs(change) < 0.001) return;
    // 大きく増えたほど大きく波立つ (小さな記録でも分かる下限つき)
    const strength = Math.min(1, 0.45 + Math.abs(change) * 4);
    slosh.set(withSequence(
      withTiming(strength, { duration: SLOSH_RISE_MS, reduceMotion: ReduceMotion.System }),
      withTiming(0, { duration: SLOSH_SETTLE_MS, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System }),
    ));
  }, [target, level, slosh]);

  // 水位 0 のときは波ごと画面の下に隠す
  const base = useDerivedValue(() => {
    const l = level.get();
    return height * (1 - l) + Math.max(0, 1 - l * 25) * 40;
  }, [height]);

  const backPath = useDerivedValue(() => waterPath(time.get() * 0.8, base.get() - 6, slosh.get(), width, height, 2.4, true), [width, height]);
  const frontPath = useDerivedValue(() => waterPath(time.get(), base.get(), slosh.get(), width, height, 0, true), [width, height]);
  const linePath = useDerivedValue(() => waterPath(time.get(), base.get(), slosh.get(), width, height, 0, false), [width, height]);
  const depthStart = useDerivedValue(() => vec(0, base.get()));

  if (height <= 0) return null;
  const tone = isPastTolerance(ratio) ? t.colors.nutrition.calorie.severeExceed : t.colors.nutrition.calorie.within;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="home-water" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Canvas style={StyleSheet.absoluteFill}>
        <Path path={backPath} color={tone.background} opacity={0.55} />
        <Path path={frontPath} color={tone.background} />
        {/* 深さ: 下ほどわずかに濃く (上に載る文字のコントラストを落としすぎない範囲) */}
        <Path path={frontPath} opacity={0.14}>
          <LinearGradient start={depthStart} end={vec(0, height)} colors={[`${tone.graphic}00`, tone.graphic]} />
        </Path>
        {/* 水面の光 */}
        <Path path={linePath} style="stroke" strokeWidth={1.5} color={tone.graphic} opacity={0.32} />
      </Canvas>
      <View style={{ position: 'absolute', right: 0, bottom: height * GOAL_LEVEL, width: 14, height: 2, borderTopLeftRadius: 1, borderBottomLeftRadius: 1, backgroundColor: t.colors.action.primary.default, opacity: 0.45 }} />
    </View>
  );
});
