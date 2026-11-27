import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import Reanimated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';

import { useTheme } from '@/design-system';
import { duration, easing } from '@/design-system/tokens/primitives/motion';
import { physicalSpring } from '@/design-system/tokens/primitives/motion-physics';
import { fontSize as fs } from '@/design-system/tokens/primitives/typography';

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
   * compact: 小さな文字のタブを左から詰めて並べる。選択中はうしろに丸いピル (YouTube 風)。区切り線なし。
   *   ほかの要素 (例: ホームのキー) より主張させたくない場所用 (PRD v1.25 §6.10 のホームのタブ行)。
   */
  variant?: 'primary' | 'compact' | 'headline';
  /** compact のみ: ピルの位置を「何番目か」の小数で外から動かす (ページを指で送る画面と同じ値を渡すと、ピルも指に付いてくる) */
  position?: SharedValue<number>;
}

export function Tabs<T extends string = string>(props: Props<T>) {
  if (props.variant === 'headline') return <HeadlineTabs {...props} />;
  return props.variant === 'compact' ? <CompactTabs {...props} /> : <PrimaryTabs {...props} />;
}

/** 選択中を左端からこれだけ空けて見せる (前の項目が少し見えて、戻れると分かる) */
const HEADLINE_PEEK = 40;

/**
 * 見出しを兼ねる切り替え。選んだものを大きく太く、ほかは小さめの補助色で横に並べる。地や線は付けない。
 * 記録シートの食品の切り替え用 (PRD §6.5)。項目が多ければ横スクロールし、選択中が見える位置へ動く。
 */
function HeadlineTabs<T extends string = string>({ items, value, onChange, style, testID }: Props<T>) {
  const t = useTheme();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const placed = useRef(false);
  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.headlineScroll, style]}
      contentContainerStyle={styles.headlineRow}
      testID={testID}
      accessibilityRole="tablist"
    >
      {items.map((item) => {
        const selected = item.key === value;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            // 選ぶと文字が大きくなって位置が変わるので、並べ直しが終わった位置で寄せる (選ぶ前の位置だとずれる)。
            // 開いた時点 (検索や記録の編集から開いた場合) は動きを付けずに合わせる
            onLayout={(e: LayoutChangeEvent) => {
              if (item.key !== value) return;
              scroll.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - HEADLINE_PEEK), animated: placed.current });
              placed.current = true;
            }}
            style={({ pressed }) => [styles.headlineTab, pressed && { opacity: 0.6 }]}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            testID={`${testID ?? 'tabs'}-${item.key}`}
          >
            <Text
              maxFontSizeMultiplier={1.4}
              style={[
                selected ? styles.headlineSelected : styles.headlineLabel,
                { color: selected ? t.colors.content.primary : t.colors.content.secondary },
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function CompactTabs<T extends string = string>({ items, value, onChange, style, testID, position }: Props<T>) {
  const t = useTheme();
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const index = Math.max(0, items.findIndex((i) => i.key === value));
  const own = useSharedValue(index);
  const progress = position ?? own;

  useEffect(() => {
    if (!position) own.set(withSpring(index, { ...physicalSpring.snap, reduceMotion: ReduceMotion.System }));
  }, [index, own, position]);

  const lefts = items.map((i) => layouts[i.key]?.x ?? 0);
  const rights = items.map((i) => (layouts[i.key]?.x ?? 0) + (layouts[i.key]?.width ?? 0));
  // 液体が引っ張られるように: 進む側の端が先に動き、後ろの端が遅れて付いてくる (途中で伸びて、着くと次の幅に縮む)
  const indicator = useAnimatedStyle(() => {
    const last = lefts.length - 1;
    const p = Math.max(0, Math.min(last, progress.get()));
    const i = Math.floor(p);
    const j = Math.min(i + 1, last);
    const f = p - i;
    const left = lefts[i] + (lefts[j] - lefts[i]) * f * f;
    const right = rights[i] + (rights[j] - rights[i]) * (1 - (1 - f) * (1 - f));
    return { transform: [{ translateX: left }], width: Math.max(0, right - left) };
  }, [lefts.join(), rights.join()]);

  return (
    <View style={[styles.compactRow, style]} testID={testID} accessibilityRole="tablist">
      {/* ピルは文字のうしろ (先に描く)。ボタン (白い面) より下の階層に見えるよう、白ではなく地を薄く沈める。
          半透明なので、水の色の上でもなじむ */}
      <Reanimated.View pointerEvents="none" style={[styles.compactIndicator, { backgroundColor: t.colors.content.primary }, indicator]} />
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
            hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
            style={({ pressed }) => [styles.compactTab, pressed && { transform: [{ scale: 0.94 }] }]}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            testID={`${testID ?? 'tabs'}-${item.key}`}
          >
            <Text
              maxFontSizeMultiplier={1.4}
              style={[
                styles.compactLabel,
                // 太さは変えない (切り替えで幅が変わると、ピルと隣の文字が揺れる)
                { color: selected ? t.colors.content.primary : t.colors.content.secondary },
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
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
    alignItems: 'center',
    gap: 4,
  },
  compactTab: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: 14,
  },
  compactLabel: {
    fontSize: fs.sm,
    fontWeight: '600',
  },
  compactIndicator: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 9999,
    opacity: 0.08,
  },
  headlineScroll: {
    flexGrow: 0,
  },
  headlineRow: {
    alignItems: 'baseline',
    gap: 20,
    paddingRight: 16,
  },
  headlineTab: {
    minHeight: 44,
    justifyContent: 'center',
  },
  headlineSelected: {
    fontSize: fs['2xl'],
    fontWeight: '700',
  },
  headlineLabel: {
    fontSize: fs.lg,
    fontWeight: '600',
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
