/**
 * HeadlineMorph — 横の切り替え (`Tabs variant="headline"`) と、全体の一覧を行き来する動き。
 *
 * 一覧は別の画面に差し替えるのではなく、**選択中以外の名前がボタンになりながら格子へ移動する**。
 * 選択中の名前は見出しに残る (ボタンにすると、いまどれを選んでいるのか分かりにくい)。
 * 閉じるときは、選んだものが選択中の位置へ、残りも列の位置へ戻る (PRD §6.5)。
 *
 * 使い方: 呼び出し側は `Tabs` の `controllerRef` で列の位置 (`HeadlineRowLayout`) を取り、
 * この部品を画面いっぱいに重ねる。重なっている間は元の `Tabs` を透明にする。
 *
 *   controller.current?.rowLayout(value, false, (row) => setMorph({ row, open: true }))
 *   <HeadlineMorph items={items} row={morph.row} open={morph.open} onSelect={...} onShown={...} onClosed={...} />
 */
import React, { useEffect, useRef, useState } from 'react';
import { PixelRatio, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import Reanimated, {
  interpolateColor,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '../theme';
import { duration } from '../tokens/primitives/motion';
import { Icon } from './Icon';
import { physicalSpring } from '../tokens/primitives/motion-physics';
import { fontScale, fontSize as fs, fontWeight } from '../tokens/primitives/typography';
import type { HeadlineRowLayout } from './Tabs';

export type HeadlineMorphItem<T extends string = string> = { key: T; label: string; emoji?: string };

export type HeadlineMorphProps<T extends string = string> = {
  items: HeadlineMorphItem<T>[];
  /** 列の位置。閉じるときは「選んだものを選択中にした列」を渡す (`row.selected` が選ばれているもの) */
  row: HeadlineRowLayout;
  /** true = 一覧へ広がる / false = 列へ戻る */
  open: boolean;
  onSelect: (key: T) => void;
  /** 最初の1枚を描いた (元の列を隠してよい) */
  onShown?: () => void;
  /** 列の位置へ戻った (元の列を見せてよい。このあと重なったまま薄れて消える) */
  onReveal?: () => void;
  /** 列へ戻り終わった (この部品を外してよい) */
  onClosed?: () => void;
  testID?: string;
};

const COLUMNS = 3;
const TILE_MAX_HEIGHT = 88;
/** 順に動き出す間隔 */
const STAGGER = 12;
/** 列へ戻り終わるまで待つ時間 (ばねが落ち着くまで) */
const CLOSE_MS = duration.long;
/** 名前を中心で動かすための、折り返さない幅の箱 */
const LABEL_BOX = 320;
const EMOJI_BOX = 40;
/** 見出しに残る名前の横の矢印 */
const CHEVRON = 24;

/** ある時点の見え方。名前・絵文字・ボタンの地を、中心の位置と大きさで持つ */
type Pose = {
  labelX: number;
  labelY: number;
  labelScale: number;
  labelOpacity: number;
  emojiX: number;
  emojiY: number;
  emojiScale: number;
  emojiOpacity: number;
  bgX: number;
  bgY: number;
  bgOpacity: number;
  color: 'selected' | 'rest' | 'tile';
};

type Spec = {
  /** 閉じているとき (列の中) */
  row: Pose;
  /** 開いているとき (見出しに残る選択中、または格子のボタン) */
  list: Pose;
  /** 押せる範囲 (開いているとき) と、ボタンの地の大きさ */
  hit: { x: number; y: number; width: number; height: number };
  tile: { width: number; height: number };
};

export function HeadlineMorph<T extends string = string>({ items, row, open, onSelect, onShown, onReveal, onClosed, testID }: HeadlineMorphProps<T>) {
  const t = useTheme();
  const root = useRef<React.ComponentRef<typeof Reanimated.View>>(null);
  const [box, setBox] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const backdrop = useSharedValue(0);
  /** 開いた時点で選択中のもの。一覧の間は見出しに残る */
  const [anchor] = useState(row.selected);
  /** 元の列と入れ替わった (ここから動き出す) */
  const [started, setStarted] = useState(false);

  const ready = box !== null;
  const expanded = open && started;
  useEffect(() => {
    backdrop.set(withTiming(expanded ? 1 : 0, { duration: duration.medium, reduceMotion: ReduceMotion.System }));
  }, [expanded, backdrop]);

  // 描いた次のフレームで元の列を隠し、その次のフレームから動き出す
  useEffect(() => {
    if (!ready) return;
    let frame = requestAnimationFrame(() => {
      onShown?.();
      frame = requestAnimationFrame(() => setStarted(true));
    });
    return () => cancelAnimationFrame(frame);
    // 一度だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  /** 列に入れ替わるときは、重ねたまま薄れる (文字幅のわずかな差が跳ねて見えないように) */
  const fade = useSharedValue(1);
  useEffect(() => {
    if (open) return;
    const settled = CLOSE_MS + items.length * STAGGER;
    const reveal = setTimeout(() => {
      onReveal?.();
      fade.set(withTiming(0, { duration: duration.fast, reduceMotion: ReduceMotion.System }));
    }, settled);
    const done = setTimeout(() => onClosed?.(), settled + duration.fast);
    return () => {
      clearTimeout(reveal);
      clearTimeout(done);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.get() }));
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.get() }));

  const gap = t.spacing['2'];
  const side = t.spacing['5'];
  const rowTop = box ? row.frame.y - box.y : 0;
  const rowLeft = box ? row.frame.x - box.x : 0;
  const rowY = rowTop + row.frame.height / 2;
  const gridTop = rowTop + row.frame.height + t.spacing['4'];
  const tiles = items.filter((item) => item.key !== anchor);
  const rows = Math.ceil(tiles.length / COLUMNS);
  const tileWidth = box ? (box.width - side * 2 - gap * (COLUMNS - 1)) / COLUMNS : 0;
  // 低い画面でも全部が収まる高さにする
  const tileHeight = box
    ? Math.min(TILE_MAX_HEIGHT, (box.height - gridTop - t.spacing['6'] - gap * (rows - 1)) / rows)
    : 0;
  const textScale = Math.min(PixelRatio.getFontScale(), 1.4);

  const selectedScale = fs['2xl'] / fs.lg;
  const emojiHalf = (fs.xl * textScale) / 2 + 2;

  /** 列の中で、left (枠の左端から) に置いたときの見え方 */
  const rowPose = (item: HeadlineMorphItem<T>, left: number, rest: number, selected: boolean): Pose => {
    const labelScale = selected ? selectedScale : 1;
    const emojiSpace = selected && item.emoji ? row.emojiWidth : 0;
    const x = rowLeft + left;
    // 列の枠からはみ出している分は薄くする (列では切れて見える。右の × にも重ねない)
    const width = emojiSpace + rest * labelScale;
    const visible = width > 0 ? Math.max(0, Math.min(1, (Math.min(row.frame.width, left + width) - Math.max(0, left)) / width)) : 0;
    const labelX = x + emojiSpace + (rest * labelScale) / 2;
    return {
      labelX,
      labelY: rowY,
      labelScale,
      labelOpacity: visible * visible,
      emojiX: x + emojiHalf,
      emojiY: rowY,
      emojiScale: fs.xl / fs['2xl'],
      emojiOpacity: selected ? visible : 0,
      bgX: labelX,
      bgY: rowY,
      bgOpacity: 0,
      color: selected ? 'selected' : 'rest',
    };
  };

  const specOf = (item: HeadlineMorphItem<T>): Spec => {
    const at = row.items[item.key] ?? { left: row.frame.width, rest: 0 };
    const current = rowPose(item, at.left, at.rest, item.key === row.selected);
    if (item.key === anchor) {
      // 見出しの左端 (一覧の左端と揃う位置) に残る
      const kept = rowPose(item, 0, at.rest, true);
      const width = (item.emoji ? row.emojiWidth : 0) + at.rest * selectedScale;
      return {
        row: current,
        list: kept,
        hit: { x: rowLeft, y: rowTop, width: width + CHEVRON, height: row.frame.height },
        tile: { width: tileWidth, height: tileHeight },
      };
    }
    const index = tiles.indexOf(item);
    const x = side + (index % COLUMNS) * (tileWidth + gap);
    const y = gridTop + Math.floor(index / COLUMNS) * (tileHeight + gap);
    const centerX = x + tileWidth / 2;
    return {
      row: current,
      list: {
        labelX: centerX,
        labelY: y + tileHeight * 0.74,
        labelScale: Math.min(fs.sm / fs.lg, at.rest > 0 ? (tileWidth - t.spacing['3']) / at.rest : 1),
        labelOpacity: 1,
        emojiX: centerX,
        emojiY: y + tileHeight * 0.38,
        emojiScale: 1,
        emojiOpacity: 1,
        bgX: centerX,
        bgY: y + tileHeight / 2,
        bgOpacity: 1,
        color: 'tile',
      },
      hit: { x, y, width: tileWidth, height: tileHeight },
      tile: { width: tileWidth, height: tileHeight },
    };
  };

  return (
    <Reanimated.View
      ref={root}
      collapsable={false}
      style={[StyleSheet.absoluteFill, fadeStyle]}
      pointerEvents="box-none"
      onLayout={() => root.current?.measureInWindow((x, y, width, height) => setBox({ x, y, width, height }))}
      testID={testID}
    >
      {box ? (
        <>
          {/* 見出し (右の × を含む) は隠さず、その下の中身だけを地で覆う */}
          <Reanimated.View
            pointerEvents={open ? 'auto' : 'none'}
            style={[styles.backdrop, { top: rowTop + row.frame.height, backgroundColor: t.colors.surface.default }, backdropStyle]}
          />
          {items.map((item, index) => (
            <MorphItem
              key={item.key}
              item={item}
              index={index}
              spec={specOf(item)}
              anchored={item.key === anchor}
              open={expanded}
              onPress={() => onSelect(item.key)}
              testID={testID ? `${testID}-${item.key}` : undefined}
            />
          ))}
        </>
      ) : null}
    </Reanimated.View>
  );
}

function MorphItem({
  item,
  index,
  spec,
  anchored,
  open,
  onPress,
  testID,
}: {
  item: HeadlineMorphItem;
  index: number;
  spec: Spec;
  /** 一覧の間、見出しに残る (開いた時点の選択中) */
  anchored: boolean;
  open: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const t = useTheme();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(withDelay(
      index * STAGGER,
      withSpring(open ? 1 : 0, { ...physicalSpring.snap, reduceMotion: ReduceMotion.System }),
    ));
  }, [open, index, progress]);

  const { row, list, hit, tile } = spec;
  const raised = t.colors.surface.raised;
  const primary = t.colors.content.primary;
  const colors = { selected: primary, tile: primary, rest: t.colors.content.secondary };
  const rowColor = colors[row.color];
  const listColor = colors[list.color];

  const mix = (from: number, to: number, p: number) => {
    'worklet';
    return from + (to - from) * p;
  };
  /** ばねの行き過ぎで、不透明度や色が範囲を出ないように */
  const clamp = (p: number) => {
    'worklet';
    return Math.max(0, Math.min(1, p));
  };

  // ボタンの地は名前を追いかけて、その下で広がる
  const surface = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: mix(row.bgOpacity, list.bgOpacity, clamp(p)),
      transform: [
        { translateX: mix(row.bgX, list.bgX, p) - tile.width / 2 },
        { translateY: mix(row.bgY, list.bgY, p) - tile.height / 2 },
        { scale: mix(0.4, 1, p) },
      ],
    };
  });

  const emoji = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: mix(row.emojiOpacity, list.emojiOpacity, clamp(p)),
      transform: [
        { translateX: mix(row.emojiX, list.emojiX, p) - EMOJI_BOX / 2 },
        { translateY: mix(row.emojiY, list.emojiY, p) - EMOJI_BOX / 2 },
        { scale: mix(row.emojiScale, list.emojiScale, p) },
      ],
    };
  });

  const label = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: mix(row.labelOpacity, list.labelOpacity, clamp(p)),
      transform: [
        { translateX: mix(row.labelX, list.labelX, p) - LABEL_BOX / 2 },
        { translateY: mix(row.labelY, list.labelY, p) - EMOJI_BOX / 2 },
        { scale: mix(row.labelScale, list.labelScale, p) },
      ],
    };
  });

  const labelColor = useAnimatedStyle(() => ({
    color: interpolateColor(clamp(progress.get()), [0, 1], [rowColor, listColor]),
  }));

  // 見出しに残る名前の横の「閉じる向き」の矢印
  const chevron = useAnimatedStyle(() => ({ opacity: clamp(progress.get()) }));

  return (
    <>
      {anchored ? (
        <Reanimated.View
          pointerEvents="none"
          style={[styles.origin, styles.chevron, { left: hit.x + hit.width - CHEVRON, top: hit.y + (hit.height - CHEVRON) / 2 }, chevron]}
        >
          <Icon name="chevronUp" size={CHEVRON} color={t.colors.content.secondary} />
        </Reanimated.View>
      ) : (
        <Reanimated.View
          pointerEvents="none"
          style={[styles.origin, { width: tile.width, height: tile.height, borderRadius: t.radius['2xl'], backgroundColor: raised }, surface]}
        />
      )}
      {item.emoji ? (
        <Reanimated.View pointerEvents="none" style={[styles.origin, styles.emojiBox, emoji]}>
          <Text allowFontScaling={false} style={{ fontSize: t.typography.fontSize['2xl'] }}>{item.emoji}</Text>
        </Reanimated.View>
      ) : null}
      <Reanimated.View pointerEvents="none" style={[styles.origin, styles.labelBox, label]}>
        <Reanimated.Text maxFontSizeMultiplier={fontScale.chrome} numberOfLines={1} style={[styles.label, labelColor]}>
          {item.label}
        </Reanimated.Text>
      </Reanimated.View>
      <Pressable
        onPress={onPress}
        disabled={!open}
        pointerEvents={open ? 'auto' : 'none'}
        accessibilityRole="button"
        accessibilityState={{ selected: anchored }}
        accessibilityLabel={item.label}
        testID={testID}
        style={[styles.origin, { left: hit.x, top: hit.y, width: hit.width, height: hit.height }]}
      >
        {/* 押した印は子に持たせる (Pressable 自体を透明にすると、iOS ではタップを受け取らない) */}
        {({ pressed }) => (
          <View
            style={[StyleSheet.absoluteFill, { borderRadius: t.radius['2xl'], backgroundColor: primary, opacity: pressed ? 0.08 : 0 }]}
          />
        )}
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  origin: { position: 'absolute', left: 0, top: 0 },
  chevron: { width: CHEVRON, height: CHEVRON },
  emojiBox: { width: EMOJI_BOX, height: EMOJI_BOX, alignItems: 'center', justifyContent: 'center' },
  labelBox: { width: LABEL_BOX, height: EMOJI_BOX, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: fs.lg, fontWeight: fontWeight.bold },
});
