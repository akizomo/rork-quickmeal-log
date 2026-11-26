/**
 * Reanimated (UI スレッド) 用のスプリング。motion.ts の spring は RN Animated の tension/friction なので、
 * 物理パラメータで指定する Reanimated にはこちらを使う。用途の分け方は motion.ts と同じ。
 */
export const physicalSpring = {
  /** 指を離したあとのページ送り・タブのピル: 素早く、行き過ぎない */
  snap: { damping: 30, stiffness: 240, mass: 0.9 },
  /** 数値バー: なめらかに伸びて、ごくわずかに行き過ぎる */
  settle: { damping: 16, stiffness: 120, mass: 1 },
  /** 押したキーが戻る: 軽く弾む */
  pop: { damping: 12, stiffness: 320, mass: 0.7 },
  /** 水位: 液体らしく、重くゆっくり揺り戻す */
  liquid: { damping: 11, stiffness: 55, mass: 1.1 },
} as const;
