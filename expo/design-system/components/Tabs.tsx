import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '@/design-system';
import { duration, easing, spring } from '@/design-system/tokens/primitives/motion';
import { fontSize as fs } from '@/design-system/tokens/primitives/typography';
import { useReduceMotion } from '@/hooks/useReduceMotion';

/**
 * Material 3 "Primary tabs" 風のタブ。
 * @see https://m3.material.io/components/tabs/overview
 *
 * アニメーション仕様 (M3):
 *  - インジケーター幅 = ラベル幅
 *  - インジケーターはラベル中央下に配置
 *  - Easing: easing.standard (M3 Emphasized)、duration.medium (300ms)
 */

const INDICATOR_HEIGHT = 3;

interface TabItem<T extends string = string> {
  key: T;
  label: string;
}

interface Props<T extends string = string> {
  items: TabItem<T>[];
  value: T;
  onChange: (key: T) => void;
  style?: ViewStyle;
  testID?: string;
  /**
   * primary (既定): M3 Primary tabs。幅を等分し、行の下に区切り線、選択中の下線がスライドする。
   * compact: 小さな文字のタブを左から詰めて並べる。選択中だけ太字 + 細い下線。区切り線なし。
   *   ほかの要素 (例: ホームのキー) より主張させたくない場所用 (PRD v1.25 §6.10 のホームのタブ行)。
   */
  variant?: 'primary' | 'compact';
}

export function Tabs<T extends string = string>(props: Props<T>) {
  return props.variant === 'compact' ? <CompactTabs {...props} /> : <PrimaryTabs {...props} />;
}

/** compact の下線の基準幅。実際の幅は scaleX で合わせる (transform だけなのでネイティブ駆動にできる) */
const COMPACT_INDICATOR_BASE = 100;

function CompactTabs<T extends string = string>({ items, value, onChange, style, testID }: Props<T>) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const [center] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0));
  const previous = useRef<{ center: number; width: number } | null>(null);
  const active = layouts[value];

  useEffect(() => {
    if (!active) return;
    const next = { center: active.x + active.width / 2, width: active.width };
    const from = previous.current;
    previous.current = next;
    if (!from || reduceMotion) {
      center.setValue(next.center - COMPACT_INDICATOR_BASE / 2);
      scale.setValue(next.width / COMPACT_INDICATOR_BASE);
      return;
    }
    // 液体が引っ張られるように: 動き出しで移動距離のぶん伸び、着地しながら次のタブの幅に縮む
    const stretched = (Math.abs(next.center - from.center) * 0.7 + next.width) / COMPACT_INDICATOR_BASE;
    Animated.parallel([
      Animated.spring(center, { toValue: next.center - COMPACT_INDICATOR_BASE / 2, useNativeDriver: true, ...spring.snap }),
      Animated.sequence([
        Animated.timing(scale, { toValue: stretched, duration: duration.fast, easing: Easing.bezier(...easing.standard), useNativeDriver: true }),
        Animated.spring(scale, { toValue: next.width / COMPACT_INDICATOR_BASE, useNativeDriver: true, ...spring.pop }),
      ]),
    ]).start();
  }, [active?.x, active?.width, reduceMotion, center, scale]);

  return (
    <View style={[styles.compactRow, style]} testID={testID} accessibilityRole="tablist">
      {items.map((item) => {
        const selected = item.key === value;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            onLayout={(e: LayoutChangeEvent) => {
              const { x, width } = e.nativeEvent.layout;
              setLayouts((prev) =>
                prev[item.key]?.x === x && prev[item.key]?.width === width ? prev : { ...prev, [item.key]: { x, width } });
            }}
            hitSlop={{ top: 12, bottom: 8, left: 10, right: 10 }}
            style={({ pressed }) => [styles.compactTab, pressed && { transform: [{ scale: 0.94 }] }]}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            testID={`${testID ?? 'tabs'}-${item.key}`}
          >
            <Text
              maxFontSizeMultiplier={1.4}
              style={[
                styles.compactLabel,
                { color: selected ? t.colors.content.primary : t.colors.content.secondary, fontWeight: selected ? '700' : '500' },
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.compactIndicator,
          { backgroundColor: t.colors.content.primary, transform: [{ translateX: center }, { scaleX: scale }] },
        ]}
      />
    </View>
  );
}

function PrimaryTabs<T extends string = string>({
  items,
  value,
  onChange,
  style,
  testID,
}: Props<T>) {
  const t = useTheme();
  const [containerWidth, setContainerWidth] = useState(0);
  const [labelWidths, setLabelWidths] = useState<number[]>(() => items.map(() => 0));

  const tabWidth = containerWidth > 0 ? containerWidth / items.length : 0;
  const activeIndex = items.findIndex((i) => i.key === value);

  // indicatorX (translateX) / indicatorW (width) はどちらも JS ドライバ。
  // width は native 非対応なので、同一ノード上で混在させずドライバを揃える。
  const indicatorX = useRef(new Animated.Value(0)).current;
  const indicatorW = useRef(new Animated.Value(0)).current;

  const getTargetX = (index: number, lw: number) =>
    index * tabWidth + tabWidth / 2 - lw / 2;

  useEffect(() => {
    const lw = labelWidths[activeIndex] ?? 0;
    if (tabWidth <= 0 || lw <= 0) return;

    // translateX と width を同一 Animated.View 上で別ドライバにすると
    // "moved to native" クラッシュを起こすため、両方 JS ドライバに統一する。
    Animated.timing(indicatorX, {
      toValue: getTargetX(activeIndex, lw),
      duration: duration.medium,
      easing: Easing.bezier(...easing.standard),
      useNativeDriver: false,
    }).start();

    Animated.timing(indicatorW, {
      toValue: lw,
      duration: duration.medium,
      easing: Easing.bezier(...easing.standard),
      useNativeDriver: false,
    }).start();
  }, [activeIndex, labelWidths, tabWidth]);

  const initialized = useRef(false);
  useEffect(() => {
    if (tabWidth <= 0) return;
    const lw = labelWidths[activeIndex] ?? 0;
    if (lw <= 0) return;
    if (!initialized.current) {
      indicatorX.setValue(getTargetX(activeIndex, lw));
      indicatorW.setValue(lw);
      initialized.current = true;
    }
  }, [tabWidth, labelWidths]);

  const handleContainerLayout = (e: LayoutChangeEvent) => {
    setContainerWidth(e.nativeEvent.layout.width);
  };

  const handleLabelLayout = (index: number) => (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setLabelWidths((prev) => {
      if (prev[index] === w) return prev;
      const next = [...prev];
      next[index] = w;
      return next;
    });
  };

  return (
    <View style={[styles.container, { borderBottomColor: t.colors.border.default }, style]} testID={testID}>
      <View style={styles.row} onLayout={handleContainerLayout}>
        {items.map((item, index) => {
          const active = item.key === value;
          return (
            <Pressable
              key={item.key}
              style={styles.tab}
              onPress={() => onChange(item.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              testID={`${testID ?? 'tabs'}-${item.key}`}
            >
              <Text
                style={[styles.label, { color: active ? t.colors.action.text.default : t.colors.content.secondary }]}
                onLayout={handleLabelLayout(index)}
              >
                {item.label}
              </Text>
              <View style={styles.indicatorSlot} />
            </Pressable>
          );
        })}

        {/* スライドするインジケーター */}
        <Animated.View
          style={[
            styles.indicator,
            { backgroundColor: t.colors.action.primary.default, width: indicatorW, transform: [{ translateX: indicatorX }] },
          ]}
        />
      </View>
    </View>
  );
}

export type TabsProps<T extends string = string> = Props<T>;

const styles = StyleSheet.create({
  container: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    position: 'relative',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 12,
  },
  label: {
    fontSize: fs.md,
    fontWeight: '700',
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  indicatorSlot: {
    height: INDICATOR_HEIGHT,
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 20,
  },
  compactTab: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 8,
  },
  compactLabel: {
    fontSize: fs.sm,
  },
  compactIndicator: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: COMPACT_INDICATOR_BASE,
    height: 2,
    borderRadius: 1,
  },
  indicator: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    height: INDICATOR_HEIGHT,
    borderTopLeftRadius: INDICATOR_HEIGHT,
    borderTopRightRadius: INDICATOR_HEIGHT,
  },
});
