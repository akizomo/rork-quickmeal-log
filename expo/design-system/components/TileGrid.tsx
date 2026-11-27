/**
 * TileGrid — 絵文字 + 名前のタイルを列に並べ、1つ選ぶ一覧。
 *
 * 横に流す切り替え (`Tabs variant="headline"`) の全体を一度に見せるときに使う (記録シート。PRD §6.5)。
 * 見た目はホームのキーに合わせる (白い面・大きい角丸・選択中は薄いブランド色)。
 *
 *   <TileGrid items={foods} value={id} onSelect={setId} />
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme';
import { Label } from './Typography';

export type TileGridItem<T extends string = string> = { key: T; label: string; emoji?: string };

export type TileGridProps<T extends string = string> = {
  items: TileGridItem<T>[];
  value?: T;
  onSelect: (key: T) => void;
  testID?: string;
};

const COLUMNS = 3;

export function TileGrid<T extends string = string>({ items, value, onSelect, testID }: TileGridProps<T>) {
  const t = useTheme();
  const rows: TileGridItem<T>[][] = [];
  for (let i = 0; i < items.length; i += COLUMNS) rows.push(items.slice(i, i + COLUMNS));

  return (
    <View style={{ gap: t.spacing['2'] }} testID={testID}>
      {rows.map((row) => (
        <View key={row[0]!.key} style={[styles.row, { gap: t.spacing['2'] }]}>
          {row.map((item) => {
            const selected = item.key === value;
            return (
              <Pressable
                key={item.key}
                onPress={() => onSelect(item.key)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={item.label}
                testID={testID ? `${testID}-${item.key}` : undefined}
                style={({ pressed }) => [
                  styles.tile,
                  {
                    paddingVertical: t.spacing['3'],
                    paddingHorizontal: t.spacing['2'],
                    gap: t.spacing['1'],
                    borderRadius: t.radius['2xl'],
                    backgroundColor: selected ? t.colors.action.primary.container : t.colors.surface.raised,
                    opacity: pressed ? 0.6 : 1,
                  },
                ]}
              >
                {item.emoji ? (
                  <Text allowFontScaling={false} style={{ fontSize: t.typography.fontSize['2xl'] }}>
                    {item.emoji}
                  </Text>
                ) : null}
                <Label
                  size="sm"
                  align="center"
                  numberOfLines={2}
                  style={selected ? { color: t.colors.action.primary.onContainer } : undefined}
                >
                  {item.label}
                </Label>
              </Pressable>
            );
          })}
          {/* 最後の行が欠けても、タイルの幅は揃える */}
          {Array.from({ length: COLUMNS - row.length }, (_, i) => (
            <View key={`blank-${i}`} style={styles.blank} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch' },
  tile: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  blank: { flex: 1 },
});
