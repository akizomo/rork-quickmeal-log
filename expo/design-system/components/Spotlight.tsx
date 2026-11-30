/**
 * Spotlight — 画面を暗くして、1か所だけを明るく残す幕 (操作の案内用)。
 *
 * 指はすべて受け止めて、下の画面へ通さない (明るい場所は「ここのこと」と示すだけ)。
 * 説明の吹き出し (`Callout`) は `children` として幕の上に置く (位置決めは呼び出し側)。
 *
 * 見た目の規約:
 *   - 幕は `surface.inverse` を半透明に敷く (新しい色は足さない)
 *   - 穴のふちは `surface.raised` の細い輪。角は指す対象と同じ丸みにする
 *
 * 座標は、この部品の左上を原点にする。画面全体に重ねて使う (親は全画面)。
 */
import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '../theme';
import { duration, easing } from '../tokens/primitives/motion';

export type SpotlightRect = { x: number; y: number; width: number; height: number };

export type SpotlightProps = {
  /** 明るく残す場所。 */
  hole: SpotlightRect;
  /** 穴の角の丸み。 */
  holeRadius?: number;
  children?: React.ReactNode;
  testID?: string;
};

const SCRIM_OPACITY = 0.6;
const RING_WIDTH = 2;

/** 角丸の四角を1周する SVG パス。外枠と合わせて evenodd で塗ると、ここだけが抜ける。 */
function roundedRectPath({ x, y, width, height }: SpotlightRect, radius: number): string {
  const r = Math.min(radius, width / 2, height / 2);
  return [
    `M${x + r} ${y}`,
    `H${x + width - r}`,
    `A${r} ${r} 0 0 1 ${x + width} ${y + r}`,
    `V${y + height - r}`,
    `A${r} ${r} 0 0 1 ${x + width - r} ${y + height}`,
    `H${x + r}`,
    `A${r} ${r} 0 0 1 ${x} ${y + height - r}`,
    `V${y + r}`,
    `A${r} ${r} 0 0 1 ${x + r} ${y}`,
    'Z',
  ].join(' ');
}

export function Spotlight({ hole, holeRadius = 0, children, testID }: SpotlightProps) {
  const t = useTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
  };

  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(opacity, {
      toValue: 1,
      duration: duration.medium,
      easing: Easing.bezier(...easing.enter),
      useNativeDriver: true,
    }).start();
  }, [opacity]);

  const path = `M0 0H${size.width}V${size.height}H0Z ${roundedRectPath(hole, holeRadius)}`;

  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} testID={testID}>
      {/* 指を受け止める面 (見た目は下の幕が持つ) */}
      <View style={StyleSheet.absoluteFill} onStartShouldSetResponder={() => true} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none">
        {size.width > 0 ? (
          <Svg width={size.width} height={size.height}>
            <Path d={path} fill={t.colors.surface.inverse} fillOpacity={SCRIM_OPACITY} fillRule="evenodd" />
          </Svg>
        ) : null}
        <View
          style={{
            position: 'absolute',
            left: hole.x - RING_WIDTH,
            top: hole.y - RING_WIDTH,
            width: hole.width + RING_WIDTH * 2,
            height: hole.height + RING_WIDTH * 2,
            borderRadius: holeRadius + RING_WIDTH,
            borderWidth: RING_WIDTH,
            borderColor: t.colors.surface.raised,
          }}
        />
      </Animated.View>
      {children}
    </View>
  );
}
