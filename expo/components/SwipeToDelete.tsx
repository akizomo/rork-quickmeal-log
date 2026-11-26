/**
 * SwipeToDelete — 行を左へ引いて離すと消す。ゴミ箱アイコンと同じ削除で、呼び出し側が取り消しを出すこと。
 * 縦の指の動きは一覧のスクロールに譲る。
 *
 * gesture-handler の ReanimatedSwipeable は、このログのページでは一度も反応しなかったため使わない
 * (2026-11-26、iOS シミュレータ)。キーの面の横送りと同じ Gesture.Pan で組む。
 */
import React, { memo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Icon, useTheme } from '@/design-system';
import { duration } from '@/design-system/tokens/primitives/motion';
import { physicalSpring } from '@/design-system/tokens/primitives/motion-physics';

/** これより左で離すと削除 */
const DELETE_THRESHOLD = 96;
/** 横にこれだけ動いたら引き始める / 縦にこれだけ先に動いたらスクロール */
const START_PX = 14;
const FAIL_PX = 12;

export const SwipeToDelete = memo(function SwipeToDelete({
  children,
  onDelete,
  accessibilityLabel,
  testID,
}: {
  children: React.ReactNode;
  onDelete: () => void;
  accessibilityLabel: string;
  testID?: string;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);

  const pan = Gesture.Pan()
    .activeOffsetX([-START_PX, START_PX])
    .failOffsetY([-FAIL_PX, FAIL_PX])
    .onUpdate((e) => {
      x.set(Math.min(0, e.translationX));
    })
    .onEnd((e) => {
      if (x.get() + e.velocityX * 0.05 < -DELETE_THRESHOLD) {
        x.set(withTiming(-width, { duration: duration.short, reduceMotion: ReduceMotion.System }, (done) => {
          if (done) scheduleOnRN(onDelete);
        }));
      } else {
        x.set(withSpring(0, { ...physicalSpring.snap, reduceMotion: ReduceMotion.System }));
      }
    });

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  // 引いていないときは下地を出さない (角のにじみで赤が見える)
  const underStyle = useAnimatedStyle(() => ({ opacity: x.get() < -1 ? 1 : 0 }));

  return (
    <View testID={testID}>
      <Reanimated.View
        style={[styles.under, { backgroundColor: t.colors.status.danger.default, borderRadius: t.radius['2xl'], paddingRight: t.spacing['8'] }, underStyle]}
        accessibilityLabel={accessibilityLabel}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Icon name="delete" size={22} color={t.colors.surface.raised} />
      </Reanimated.View>
      <GestureDetector gesture={pan}>
        <Reanimated.View style={rowStyle}>{children}</Reanimated.View>
      </GestureDetector>
    </View>
  );
});

const styles = StyleSheet.create({
  under: { ...StyleSheet.absoluteFill, alignItems: 'flex-end', justifyContent: 'center' },
});
