/**
 * Badge — 小さなピル型ラベル。
 *
 * 用途例:
 *   <Badge tone="accent">おすすめ</Badge>       // ハイライト装飾 (lavender)
 *   <Badge tone="brand">1.0x</Badge>           // 現在値 indicator (sage)
 *   <Badge tone="success">記録済</Badge>
 *   <Badge tone="warning">残り3日</Badge>
 *   <Badge tone="neutral">optional</Badge>
 *
 * tone の使い分け:
 *   - accent  : 装飾ハイライト (おすすめ / NEW 等)
 *   - brand   : selected / active / current indicator
 *   - neutral : 補助情報 (optional 表示など)
 *   - success / warning / danger / info : status 表示
 */

import React from 'react';
import {
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Text } from './Text';
import { useTheme, type Theme } from '../theme';

export type BadgeTone =
  | 'accent'
  | 'brand'
  | 'neutral'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

export type BadgeSize = 'sm' | 'md';

export type BadgeProps = {
  children: React.ReactNode;
  tone?: BadgeTone;
  size?: BadgeSize;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Badge({
  children,
  tone = 'neutral',
  size = 'sm',
  style,
  testID,
}: BadgeProps) {
  const t = useTheme();
  const p = resolveBadgePalette(t, tone);
  const dims =
    size === 'md'
      ? {
          paddingH: t.spacing['3'],
          paddingV: t.spacing['1'],
          fontSize: t.typography.fontSize.sm,
          lineHeight: t.typography.lineHeight.sm,
        }
      : {
          paddingH: t.spacing['2'],
          paddingV: t.spacing['0.5'],
          fontSize: t.typography.fontSize.xs,
          lineHeight: t.typography.lineHeight.xs,
        };

  return (
    <View
      testID={testID}
      style={[
        {
          alignSelf: 'flex-start',
          backgroundColor: p.bg,
          paddingHorizontal: dims.paddingH,
          paddingVertical: dims.paddingV,
          borderRadius: t.radius.full,
        },
        style,
      ]}
    >
      {/* ロール的には Label (バッジが指す対象の「名前」/状態語)。<Label> を使わないのは、
          size="sm"時にfontSize.xs (Labelが持たないサイズ) まで詰める必要があり、
          かつ tone ごとに bold/色 (p.fg) を切り替える必要があるため。 */}
      <Text
        style={{
          fontSize: dims.fontSize,
          lineHeight: dims.lineHeight,
          fontWeight: t.typography.fontWeight.bold as TextStyle['fontWeight'],
          color: p.fg,
        }}
      >
        {children}
      </Text>
    </View>
  );
}

function resolveBadgePalette(t: Theme, tone: BadgeTone): { bg: string; fg: string } {
  switch (tone) {
    case 'accent':
      return { bg: t.colors.accent.subtle, fg: t.colors.accent.default };
    case 'brand':
      return {
        bg: t.colors.action.primary.container,
        fg: t.colors.action.primary.onContainer,
      };
    case 'success':
      return { bg: t.colors.status.success.container, fg: t.colors.status.success.onContainer };
    case 'warning':
      return { bg: t.colors.status.warning.container, fg: t.colors.status.warning.onContainer };
    case 'danger':
      return { bg: t.colors.status.danger.container, fg: t.colors.status.danger.onContainer };
    case 'info':
      return { bg: t.colors.status.info.container, fg: t.colors.status.info.onContainer };
    case 'neutral':
    default:
      return { bg: t.colors.surface.sunken, fg: t.colors.content.secondary };
  }
}
