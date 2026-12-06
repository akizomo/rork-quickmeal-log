/**
 * BodyTypeSilhouette — 体型9分類 (脂肪×筋量) のシルエット。男女 × 9 = 18体 (PRD §7)。
 *
 * 画像は黒1色の形だけを透過PNGにしたもの (assets/images/body/)。色はここで付ける:
 * 未選択はアイコンと同じ薄い色、選択中はブランドの色。同じ画面の比較になるよう、
 * 全18体は同じ大きさの枠で、足もとをそろえて切り出してある。
 */
import React, { memo } from 'react';
import { Image, type ImageSourcePropType } from 'react-native';

import { useTheme } from '@/design-system';
import type { BiologicalBasis, BodyType9 } from '@/types/nutrition';

// [筋量][脂肪]
const SILHOUETTES: Record<BiologicalBasis, readonly (readonly ImageSourcePropType[])[]> = {
  male_basis: [
    // 筋量 = 少なめ (脂肪: 少なめ → 多め)
    [
      require('@/assets/images/body/male-muscle0-fat0.png'),
      require('@/assets/images/body/male-muscle0-fat1.png'),
      require('@/assets/images/body/male-muscle0-fat2.png'),
    ],
    // 筋量 = ふつう (脂肪: 少なめ → 多め)
    [
      require('@/assets/images/body/male-muscle1-fat0.png'),
      require('@/assets/images/body/male-muscle1-fat1.png'),
      require('@/assets/images/body/male-muscle1-fat2.png'),
    ],
    // 筋量 = 多め (脂肪: 少なめ → 多め)
    [
      require('@/assets/images/body/male-muscle2-fat0.png'),
      require('@/assets/images/body/male-muscle2-fat1.png'),
      require('@/assets/images/body/male-muscle2-fat2.png'),
    ],
  ],
  female_basis: [
    // 筋量 = 少なめ (脂肪: 少なめ → 多め)
    [
      require('@/assets/images/body/female-muscle0-fat0.png'),
      require('@/assets/images/body/female-muscle0-fat1.png'),
      require('@/assets/images/body/female-muscle0-fat2.png'),
    ],
    // 筋量 = ふつう (脂肪: 少なめ → 多め)
    [
      require('@/assets/images/body/female-muscle1-fat0.png'),
      require('@/assets/images/body/female-muscle1-fat1.png'),
      require('@/assets/images/body/female-muscle1-fat2.png'),
    ],
    // 筋量 = 多め (脂肪: 少なめ → 多め)
    [
      require('@/assets/images/body/female-muscle2-fat0.png'),
      require('@/assets/images/body/female-muscle2-fat1.png'),
      require('@/assets/images/body/female-muscle2-fat2.png'),
    ],
  ],
};

/** 切り出した画像の縦横比 (幅 / 高さ) */
const ASPECT = 170 / 384;

export const BodyTypeSilhouette = memo(function BodyTypeSilhouette({
  basis,
  cell,
  active = false,
  height = 80,
  testID,
}: {
  basis: BiologicalBasis;
  cell: BodyType9;
  active?: boolean;
  height?: number;
  testID?: string;
}) {
  const t = useTheme();
  return (
    <Image
      source={SILHOUETTES[basis][cell.muscle][cell.fat]}
      style={{ height, width: height * ASPECT, tintColor: active ? t.colors.action.primary.default : t.colors.content.tertiary }}
      resizeMode="contain"
      testID={testID}
    />
  );
});
