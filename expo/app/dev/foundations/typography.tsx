/**
 * Typography scale (primitive fontSize) — DEV 専用。
 * 役割別コンポーネント (Heading/Body/Label/Caption/Overline) と使い分けの判定表は
 * `/dev/components/data-display` 参照。**実装時に選ぶのはサイズではなく役割**。
 */

import { Stack } from 'expo-router';
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useTheme, type Theme } from '@/design-system';
import { numeric } from '@/design-system/tokens/primitives/typography';
import { Section } from '../_shared';

export default function TypographyScreen() {
  const t = useTheme();
  return (
    <>
      <Stack.Screen options={{ title: 'Typography' }} />
      <ScrollView
        style={{ backgroundColor: t.colors.surface.default }}
        contentContainerStyle={{ padding: t.spacing['5'], gap: t.spacing['8'] }}
      >
        <TypographyScale t={t} />
        <Section title="Typography — numeric (主役の大きい数字)" t={t}>
          {(Object.keys(numeric) as (keyof typeof numeric)[]).map((k) => (
            <View key={k}>
              <Text style={[numeric[k], { color: t.colors.content.primary }]}>1,820</Text>
              <Text style={{ fontSize: t.typography.fontSize.xs, color: t.colors.content.secondary }}>
                numeric.{k} — {numeric[k].fontSize}px / weight {numeric[k].fontWeight}
              </Text>
            </View>
          ))}
        </Section>
      </ScrollView>
    </>
  );
}

function TypographyScale({ t }: { t: Theme }) {
  const sizes = Object.entries(t.typography.fontSize) as [string, number][];
  return (
    <Section title="Typography — fontSize" t={t}>
      {sizes.map(([k, v]) => (
        <View key={k} style={{ gap: 2 }}>
          <Text style={{ fontSize: v, color: t.colors.content.primary }}>
            {k} — あいうAa 123
          </Text>
          <Text style={{ fontSize: t.typography.fontSize.xs, color: t.colors.content.tertiary }}>
            {v}px / line {t.typography.lineHeight[k as keyof typeof t.typography.lineHeight]}px
          </Text>
        </View>
      ))}
    </Section>
  );
}
