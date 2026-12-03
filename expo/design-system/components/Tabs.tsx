import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import { Text } from './Text';
import Reanimated, {
  Easing as ReanimatedEasing,
  interpolateColor,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { Icon } from './Icon';
import { useTheme } from '@/design-system';
import { duration, easing } from '@/design-system/tokens/primitives/motion';
import { physicalSpring } from '@/design-system/tokens/primitives/motion-physics';
import { fontScale, fontSize as fs, fontWeight } from '@/design-system/tokens/primitives/typography';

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
  /** headline のみ: 選択中の名前の前に出す絵文字 */
  emoji?: string;
}

/** headline の列の、いまの見え方。一覧との行き来 (`HeadlineMorph`) に使う */
export type HeadlineRowLayout = {
  /** 列の枠 (画面上の座標) */
  frame: { x: number; y: number; width: number; height: number };
  /** この列で選択中の項目 */
  selected: string;
  /** 選択中の項目で、絵文字が名前の前に占める幅 */
  emojiWidth: number;
  /** 項目ごとの左端 (枠の左端から) と、選ばれていないときの幅 */
  items: Record<string, { left: number; rest: number }>;
};

export type HeadlineController = {
  /**
   * `selected` が選ばれているときの列の見え方を返す。`snap` なら、その位置へ動きを付けずに寄せる
   * (列を隠している間に、選び直したあとの位置を先に作る)
   */
  rowLayout: (selected: string, snap: boolean, done: (layout: HeadlineRowLayout) => void) => void;
};

interface Props<T extends string = string> {
  items: TabItem<T>[];
  value: T;
  onChange: (key: T) => void;
  /** headline のみ: 渡すと選択中の名前に「⌄」が付き、押すと呼ぶ (全体の一覧を開く) */
  onPressSelected?: () => void;
  /** headline のみ: 列の位置を外から読むための参照 */
  controllerRef?: React.MutableRefObject<HeadlineController | null>;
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
/** 見出し型の2つの大きさ (選択中 / ほか)。タイポのトークンをそのまま使う */
const HEADLINE_SELECTED = fs['2xl'];
const HEADLINE_REST = fs.lg;
/** 絵文字と名前との間を合わせた幅 */
const HEADLINE_EMOJI_WIDTH = 32;
/** 一覧を開く矢印の幅 */
const HEADLINE_CHEVRON_WIDTH = 24;

/** 見出し型の見た目の高さ */
const HEADLINE_HEIGHT = 44;
/** 押せる高さ。見た目より高い分は上下の余白に重ねるので、配置は変わらない */
const HEADLINE_TOUCH_HEIGHT = 56;
const HEADLINE_TOUCH_OUTSET = (HEADLINE_TOUCH_HEIGHT - HEADLINE_HEIGHT) / 2;

/** ループするときに並べる組の数 (前 / 中央 / 後ろ) */
const HEADLINE_COPIES = 3;

/**
 * 見出しを兼ねる切り替え。選んだものを大きく太く、ほかは小さめの補助色で横に並べる。地や線は付けない。
 * 記録シートの食品の切り替え用 (PRD §6.5)。選ぶと、選んだものが見える位置へ動く。
 *
 * - 文字の大きさと色は UI スレッドで徐々に変え、同時に、変化が終わったあとの位置へ横に寄せる
 *   (大きさを一瞬で変えてから寄せると、2段に跳ねて見える)。
 * - 横幅に収まらないときは**端がなくつながる** (最後の右には最初が出る。端まで行って戻らなくてよい)。
 *   同じ並びを3組置き、動きが止まるたびに中央の組の同じ位置へ置き直す。どの組も同じ見た目
 *   (選択中はどの組でも大きい) なので、置き直しは目に見えない。
 */
function HeadlineTabs<T extends string = string>({ items, value, onChange, onPressSelected, controllerRef, style, testID }: Props<T>) {
  const wrapper = useRef<React.ComponentRef<typeof View>>(null);
  const t = useTheme();
  const gap = t.spacing['5'];
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  /** 各項目の「選ばれていないとき」の幅。寄せる先を、並べ直しを待たずに計算するため */
  const restWidths = useRef<Record<string, number>>({});
  const placed = useRef(false);
  /** 開いた時点で左へ寄せる項目 (中央の組の選択中) の位置と、測ったときの組 */
  const homeAt = useRef<{ copy: number; x: number } | null>(null);
  /** 直前に押された組。同じ組の位置へ寄せる (押したものがそのまま左へ来る) */
  const pressedCopy = useRef<number | null>(null);
  const viewport = useRef(0);
  const content = useRef(0);
  /** いまの横位置。外から選び直されたとき、近いほうの組へ寄せるため */
  const offset = useRef(0);
  const [loop, setLoop] = useState(false);
  const copies = loop ? HEADLINE_COPIES : 1;
  const home = loop ? 1 : 0;

  // 収まらないと分かった時点でループにする (収まる数なら、同じものが2つ見えないように1組のまま)
  const decideLoop = () => {
    if (!loop && viewport.current > 0 && content.current > viewport.current + 1) {
      placed.current = false;
      setLoop(true);
    }
  };

  /**
   * 開いた時点 (検索や記録の編集から開いた場合も) は、動きを付けずに選択中へ合わせる。
   * 中身の幅がそこまで広がる前に寄せると端で止められるので、位置と幅の両方がそろってから寄せる
   */
  const place = () => {
    if (placed.current || homeAt.current?.copy !== home || viewport.current === 0) return;
    // ループに切り替わる前の1組は、位置合わせに使わない
    if (!loop && content.current > viewport.current + 1) return;
    const x = Math.max(0, homeAt.current.x - HEADLINE_PEEK);
    if (content.current < x + viewport.current) return;
    placed.current = true;
    requestAnimationFrame(() => scroll.current?.scrollTo({ x, animated: false }));
  };

  /** 選択中の項目だけに付くもの (絵文字・一覧の矢印) の幅 */
  const selectedExtra = (item: TabItem<T>) =>
    (item.emoji ? HEADLINE_EMOJI_WIDTH : 0) + (onPressSelected ? HEADLINE_CHEVRON_WIDTH : 0);

  /** `selected` が選ばれているときの、項目1つの幅 (省略 = いまの値) */
  const widthOf = (item: TabItem<T>, selected: string = value) => {
    const rest = restWidths.current[item.key] ?? 0;
    return item.key === selected
      ? rest * (HEADLINE_SELECTED / HEADLINE_REST) + selectedExtra(item)
      : rest;
  };
  const setWidth = (selected: string = value) => items.reduce((sum, item) => sum + widthOf(item, selected) + gap, 0);
  /** 1組の中での、項目の左端 */
  const leftWithin = (key: string, selected: string) => {
    let x = 0;
    for (const item of items) {
      if (item.key === key) break;
      x += widthOf(item, selected) + gap;
    }
    return x;
  };

  useEffect(() => {
    if (!placed.current) return;
    let within = 0;
    for (const item of items) {
      if (item.key === value) break;
      within += widthOf(item) + gap;
    }
    const targetIn = (copy: number) => Math.max(0, copy * setWidth() + within - HEADLINE_PEEK);
    // 押したときはその組へ。外から選び直されたとき (本文のスワイプ) は、いまの位置に近い組へ
    // (最後の次が最初のとき、並び全体を逆に流さない)
    const x = pressedCopy.current !== null
      ? targetIn(pressedCopy.current)
      : Array.from({ length: copies }, (_, copy) => targetIn(copy))
          .reduce((best, next) => (Math.abs(next - offset.current) < Math.abs(best - offset.current) ? next : best));
    pressedCopy.current = null;
    scroll.current?.scrollTo({ x, animated: true });
    // 寄せるのは選び直したときだけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  /** 動きが止まったら、中央の組の同じ見た目の位置へ置き直す */
  const recenter = (x: number) => {
    if (!loop) return;
    const set = setWidth();
    if (x < set * 0.5) scroll.current?.scrollTo({ x: x + set, animated: false });
    else if (x >= set * 1.5) scroll.current?.scrollTo({ x: x - set, animated: false });
  };

  useEffect(() => {
    if (!controllerRef) return;
    controllerRef.current = {
      rowLayout: (selected, snap, done) => {
        const set = setWidth(selected);
        let x = offset.current;
        if (snap) {
          // 収まる列は動かない。ループする列は、いまの位置に近い組の同じ見え方へ
          x = !loop ? 0 : Array.from({ length: copies }, (_, copy) => Math.max(0, copy * set + leftWithin(selected, selected) - HEADLINE_PEEK))
            .reduce((best, next) => (Math.abs(next - offset.current) < Math.abs(best - offset.current) ? next : best));
          offset.current = x;
          scroll.current?.scrollTo({ x, animated: false });
        }
        const view = viewport.current;
        const layout: HeadlineRowLayout['items'] = {};
        for (const item of items) {
          const width = widthOf(item, selected);
          // 同じ項目が複数の組にあるので、いちばん見えている (近い) ものを使う
          const score = (left: number) =>
            Math.max(0, Math.min(view, left + width) - Math.max(0, left)) * 10000 - Math.abs(left + width / 2 - view / 2);
          const left = Array.from({ length: copies }, (_, copy) => copy * set + leftWithin(item.key, selected) - x)
            .reduce((best, next) => (score(next) > score(best) ? next : best));
          layout[item.key] = { left, rest: restWidths.current[item.key] ?? 0 };
        }
        // 一覧へ渡す枠は見た目の高さ (押せる範囲の広がりは含めない)
        wrapper.current?.measureInWindow((wx, wy, width, height) =>
          done({
            frame: { x: wx, y: wy + HEADLINE_TOUCH_OUTSET, width, height: height - HEADLINE_TOUCH_OUTSET * 2 },
            selected,
            emojiWidth: HEADLINE_EMOJI_WIDTH,
            items: layout,
          }));
      },
    };
    return () => {
      controllerRef.current = null;
    };
  });

  return (
    <View ref={wrapper} collapsable={false} style={[styles.headlineOutset, style]}>
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.headlineScroll}
      contentContainerStyle={[styles.headlineRow, { gap, paddingRight: loop ? 0 : t.spacing['4'] }]}
      onLayout={(e) => { viewport.current = e.nativeEvent.layout.width; decideLoop(); place(); }}
      onContentSizeChange={(w) => { content.current = w; decideLoop(); place(); }}
      onScroll={(e) => { offset.current = e.nativeEvent.contentOffset.x; }}
      scrollEventThrottle={16}
      onMomentumScrollEnd={(e) => recenter(e.nativeEvent.contentOffset.x)}
      onScrollEndDrag={(e) => {
        // 勢いがあるうちは置き直さない (流れが止まる)。止めて離したときだけここで置き直す
        if (Math.abs(e.nativeEvent.velocity?.x ?? 0) < 0.05) recenter(e.nativeEvent.contentOffset.x);
      }}
      testID={testID}
      accessibilityRole="tablist"
    >
      {Array.from({ length: copies }, (_, copy) =>
        items.map((item) => {
          const selected = item.key === value;
          const isHome = copy === home;
          return (
            <Pressable
              key={`${copy}-${item.key}`}
              onPress={() => {
                if (selected && onPressSelected) {
                  onPressSelected();
                  return;
                }
                pressedCopy.current = copy;
                onChange(item.key);
              }}
              onLayout={(e: LayoutChangeEvent) => {
                const { x, width } = e.nativeEvent.layout;
                if (!selected) {
                  restWidths.current[item.key] = width;
                  return;
                }
                restWidths.current[item.key] ??=
                  (width - selectedExtra(item)) * (HEADLINE_REST / HEADLINE_SELECTED);
                if (isHome) {
                  homeAt.current = { copy, x };
                  place();
                }
              }}
              style={({ pressed }) => [styles.headlineTab, pressed && { opacity: 0.6 }]}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              // 読み上げは中央の1組だけ
              accessibilityElementsHidden={!isHome}
              importantForAccessibility={isHome ? 'auto' : 'no-hide-descendants'}
              testID={isHome ? `${testID ?? 'tabs'}-${item.key}` : undefined}
            >
              <HeadlineLabel label={item.label} emoji={item.emoji} selected={selected} expandable={!!onPressSelected} />
            </Pressable>
          );
        }),
      )}
    </ScrollView>
    </View>
  );
}

function HeadlineLabel({ label, emoji, selected, expandable }: { label: string; emoji?: string; selected: boolean; expandable: boolean }) {
  const t = useTheme();
  const progress = useSharedValue(selected ? 1 : 0);
  const rest = t.colors.content.secondary;
  const active = t.colors.content.primary;

  useEffect(() => {
    progress.set(withTiming(selected ? 1 : 0, {
      duration: duration.medium,
      easing: ReanimatedEasing.bezier(...easing.standard),
      reduceMotion: ReduceMotion.System,
    }));
  }, [selected, progress]);

  const animated = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      fontSize: HEADLINE_REST + (HEADLINE_SELECTED - HEADLINE_REST) * p,
      color: interpolateColor(p, [0, 1], [rest, active]),
    };
  }, [rest, active]);

  // 絵文字は幅ごと開いて現れる (急に差し込むと、後ろの項目が跳ねる)
  const emojiSlot = useAnimatedStyle(() => ({ width: HEADLINE_EMOJI_WIDTH * progress.get(), opacity: progress.get() }));

  // 一覧を開ける矢印も、選択中の項目にだけ幅ごと開いて現れる
  const chevronSlot = useAnimatedStyle(() => ({ width: HEADLINE_CHEVRON_WIDTH * progress.get(), opacity: progress.get() }));

  return (
    <View style={styles.headlineItem}>
      {emoji ? (
        <Reanimated.View style={[styles.headlineEmojiSlot, emojiSlot]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text allowFontScaling={false} style={styles.headlineEmoji}>{emoji}</Text>
        </Reanimated.View>
      ) : null}
      <Reanimated.Text maxFontSizeMultiplier={fontScale.chrome} style={[styles.headlineLabel, animated]}>
        {label}
      </Reanimated.Text>
      {expandable ? (
        <Reanimated.View style={[styles.headlineChevronSlot, chevronSlot]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={styles.headlineChevron}>
            <Icon name="chevronDown" size={HEADLINE_CHEVRON_WIDTH} color={t.colors.content.secondary} />
          </View>
        </Reanimated.View>
      ) : null}
    </View>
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
              maxFontSizeMultiplier={fontScale.chrome}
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
  // 'baseline' にしない。項目の位置はそろわず、行の下に余分な高さだけが付いて、右の × とずれる
  headlineRow: {
    alignItems: 'flex-start',
  },
  headlineOutset: {
    marginVertical: -HEADLINE_TOUCH_OUTSET,
  },
  headlineTab: {
    minHeight: HEADLINE_TOUCH_HEIGHT,
    justifyContent: 'center',
  },
  // 太さは選択で変えない (太さは徐々に変えられず、切り替えの瞬間に幅が跳ねる)
  headlineLabel: {
    fontWeight: fontWeight.bold,
  },
  headlineItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headlineEmojiSlot: {
    overflow: 'hidden',
  },
  headlineChevronSlot: {
    overflow: 'hidden',
  },
  headlineChevron: {
    width: HEADLINE_CHEVRON_WIDTH,
  },
  headlineEmoji: {
    fontSize: fs.xl,
    width: HEADLINE_EMOJI_WIDTH,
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
