/**
 * CountRow — 中身を「− n ＋」で数える行 (焼鳥の串・おでんの具など)。
 *
 *   ┌───────────────────────────────────────┐
 *   │ ふつう                     (−)  3  (＋) │
 *   │ もも・ねぎま・つくねなど                 │
 *   └───────────────────────────────────────┘
 *
 * - 行の大きさは個数に関わらず一定 (押しても並びがずれない)。CountChip はピルの幅が
 *   変わるため、同じ行に何種類も並べて数える用途には使わない
 * - 0 個のときは − を無効にし、1 個以上で選択色 (CountChip の選択中と同じ組み合わせ)
 * - 名前は Label、例は Body (sm / secondary)。例は「〜など」で1行に収める想定
 * - −/＋ は量の欄 (AmountStepperRow) と同じ IconButton outlined
 *
 *   <CountRow label="ふつう" description="もも・ねぎま・つくねなど" count={3} onChange={setN} />
 */

import React from 'react';
import { View, type TextStyle } from 'react-native';
import { Text } from './Text';
import { useTheme } from '../theme';
import { IconButton } from './IconButton';
import { Body, Label } from './Typography';

export type CountRowProps = {
  label: string;
  /** 名前の下の例 (「もも・ねぎま・つくねなど」)。 */
  description?: string;
  count: number;
  /** 上限。省略時 20。 */
  max?: number;
  onChange: (next: number) => void;
  decreaseA11yLabel: string;
  increaseA11yLabel: string;
  /** 例: 'ils-count-yakitori_normal' → -dec / -inc / -value */
  testID?: string;
};

export function CountRow({
  label,
  description,
  count,
  max = 20,
  onChange,
  decreaseA11yLabel,
  increaseA11yLabel,
  testID,
}: CountRowProps) {
  const t = useTheme();
  const selected = count > 0;
  const countStyle: TextStyle = {
    minWidth: t.spacing['6'],
    textAlign: 'center',
    fontSize: t.typography.fontSize.lg,
    fontWeight: (selected ? t.typography.fontWeight.bold : t.typography.fontWeight.regular) as TextStyle['fontWeight'],
    color: selected ? t.colors.action.primary.onContainer : t.colors.content.secondary,
    fontVariant: ['tabular-nums'],
  };

  return (
    <View
      testID={testID}
      accessibilityLabel={`${label} ${count}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.spacing['3'],
        paddingVertical: t.spacing['3'],
        paddingLeft: t.spacing['4'],
        paddingRight: t.spacing['3'],
        borderRadius: t.radius.md,
        borderWidth: 1,
        borderColor: selected ? t.colors.border.selected : 'transparent',
        backgroundColor: selected ? t.colors.action.primary.container : t.colors.surface.raised,
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Label style={selected ? { color: t.colors.action.primary.onContainer } : undefined}>{label}</Label>
        {description ? (
          <Body size="sm" tone="secondary" numberOfLines={1} style={{ marginTop: t.spacing['0.5'] }}>
            {description}
          </Body>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing['1'] }}>
        <IconButton
          icon="remove"
          variant="outlined"
          size="md"
          hitSlop={4}
          onPress={() => onChange(Math.max(count - 1, 0))}
          disabled={!selected}
          accessibilityLabel={decreaseA11yLabel}
          testID={testID ? `${testID}-dec` : undefined}
        />
        <Text style={countStyle} testID={testID ? `${testID}-value` : undefined}>
          {count}
        </Text>
        <IconButton
          icon="add"
          variant="outlined"
          size="md"
          hitSlop={4}
          onPress={() => onChange(Math.min(count + 1, max))}
          disabled={count >= max}
          accessibilityLabel={increaseA11yLabel}
          testID={testID ? `${testID}-inc` : undefined}
        />
      </View>
    </View>
  );
}
