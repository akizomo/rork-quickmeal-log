/**
 * Text — React Native の Text に、Dynamic Type の上限 (chrome 1.4) を既定で付けた薄いラッパ。
 *
 * 役割付きの文字は Heading / Body / Label / Caption / Overline を使う (Typography.tsx)。
 * 役割に当てはまらない生の文字 (独自の fontSize を持つもの) が `react-native` の Text を
 * 直接 import すると、OS の文字サイズが最大のとき上限なしで膨らみ、同じ画面の上限付きの
 * 文字と倍近く差が出る。**生の文字も必ずこの Text を使う** (2026-12-03)。
 *
 * 上限は `maxFontSizeMultiplier` で上書きできる。値は直書きせず `fontScale` から選ぶ。
 */
import React from 'react';
import { Text as RNText, type TextProps } from 'react-native';

import { fontScale } from '../tokens/primitives/typography';

export function Text({ maxFontSizeMultiplier = fontScale.chrome, ...rest }: TextProps) {
  return <RNText maxFontSizeMultiplier={maxFontSizeMultiplier} {...rest} />;
}
