import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/design-system/components/Text';

import { SpringFill } from '@/components/motion/SpringFill';
import { useCountUp } from '@/components/motion/useCountUp';
import { useTheme, type Theme } from '@/design-system';
import { useLocale } from '@/hooks/useLocale';
import { radius } from '@/design-system/tokens/primitives/radius';
import { fontScale, fontSize as fs } from '@/design-system/tokens/primitives/typography';
import { CALORIE_WITHIN_RATIO } from '@/utils/goals';

export function MiniProgressBar({ letter, label, current, target, textColor, graphicColor, trackColor, compact = false }: {
  letter: string;
  label: string;
  current: number;
  target: number;
  /** P/F/C の文字色。AA コントラスト確認済みの nutrition.*.text を渡す。 */
  textColor: string;
  /** バー塗り色。nutrition.*.graphic (text より彩度高め) を渡す。 */
  graphicColor: string;
  /** 空バーの下地色。nutrition.*.background (マクロごとの薄いトーン) を渡す。 */
  trackColor: string;
  /**
   * ホーム用の細い表示 (PRD v1.25 §6.10): 「P 42/100」の1行 + 細いバーだけ。名前と g は出さない。
   * 目標を10%より超えたら、超えたぶんを暖色 (calorie.mildExceed) でバーの右端に足す。バーの幅は目標の1.5倍まで。
   */
  compact?: boolean;
}) {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);
  const counted = useCountUp(Math.round(current));
  // P/F/C の文字は日本語では通じにくいので、日本語は名前で出す (英語はこれまでどおり)
  const { uiLanguage } = useLocale();
  const named = uiLanguage === 'ja';
  const progress = target > 0 ? Math.min(current / target, 1) : 0;
  if (compact) {
    // 少しの超過は満タンのまま。許容幅を超えて初めて超過分を足す
    const over = target > 0 && current / target > CALORIE_WITHIN_RATIO;
    const scaleMax = over ? Math.min(current, target * 1.5) : target;
    const fill = over ? target / scaleMax : progress;
    const overFill = over ? 1 - fill : 0;
    return (
      <View style={styles.miniBarItem}>
        {named ? (
          <Text style={[styles.compactName, { color: textColor }]} maxFontSizeMultiplier={fontScale.chrome} numberOfLines={1} accessibilityElementsHidden importantForAccessibility="no">{label}</Text>
        ) : null}
        <Text style={styles.compactLabel} maxFontSizeMultiplier={fontScale.chrome} numberOfLines={1} accessibilityLabel={`${label} ${Math.round(current)} / ${Math.round(target)} g`}>
          {named ? null : <Text style={[styles.miniBarLetter, { color: textColor }]}>{letter}{' '}</Text>}
          <Text style={[styles.compactValue, over && { color: t.colors.nutrition.calorie.mildExceed.text }]}>{counted}</Text>
          <Text style={styles.compactTarget}>/{Math.round(target)}</Text>
        </Text>
        <View style={[styles.compactTrack, { backgroundColor: trackColor }]}>
          <SpringFill fraction={fill} style={{ backgroundColor: graphicColor, borderRadius: over ? 0 : radius.full }} />
          <SpringFill fraction={overFill} style={[styles.compactOver, { backgroundColor: t.colors.nutrition.calorie.mildExceed.graphic }]} />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.miniBarItem}>
      <Text style={styles.miniBarLabel}>
        {named ? null : <Text style={[styles.miniBarLetter, { color: textColor }]}>{letter}{' '}</Text>}
        <Text style={named ? { color: textColor } : undefined}>{label}</Text>
      </Text>
      <View style={[styles.miniBarTrack, { backgroundColor: trackColor }]}>
        <View style={[styles.miniBarFill, { width: `${progress * 100}%`, backgroundColor: graphicColor }]} />
      </View>
      <Text style={styles.miniBarValue}>
        {Math.round(current)}
        <Text style={styles.miniBarValueTarget}> / {Math.round(target)} g</Text>
      </Text>
    </View>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  miniBarItem: { flex: 1, gap: 4 },
  miniBarLabel: { fontSize: fs.sm, color: t.colors.content.secondary, fontWeight: '600' },
  miniBarLetter: { fontWeight: '700' },
  miniBarTrack: { height: 6, borderRadius: radius.full, overflow: 'hidden' },
  miniBarFill: { height: '100%', borderRadius: radius.full },
  miniBarValue: { fontSize: fs.sm, color: t.colors.content.primary, fontWeight: '600' },
  miniBarValueTarget: { color: t.colors.content.secondary, fontWeight: '600' },
  // P/F/C の量は添え物ではなく読ませる値なので 13px (11px は単位・軸ラベル用)
  compactLabel: { fontSize: fs.sm, color: t.colors.content.secondary, fontWeight: '600' },
  compactName: { fontSize: fs.xs, fontWeight: '700', marginBottom: -2 },
  compactValue: { color: t.colors.content.primary, fontWeight: '700' },
  compactTarget: { color: t.colors.content.secondary, fontWeight: '500' },
  compactTrack: { height: 4, borderRadius: radius.full, overflow: 'hidden', flexDirection: 'row' },
  compactOver: {},
});
