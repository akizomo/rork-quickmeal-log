/**
 * Toast — 操作の結果を一言だけ伝える、一時的に浮いているピル (MD3 の Snackbar 相当)。
 *
 * 用途: 記録した / 削除した / お気に入りに追加した、のように「いまの操作で何が起きたか」を伝える。
 *   その場で戻せる操作 (取り消すなど) が要るときだけ `action` を1つ渡す。
 *
 * 見た目の規約:
 *   - 面は `surface.inverse` (反転面)、角丸 `radius.full`、影 `elevation.lg` (CLAUDE.md の影ルール: トースト)
 *   - 文章は1行の `Body`。何についてのトーストかを示す主語だけ `emphasis` で太字にする
 *   - 文 + 補足の2段にしたいときは `description` を渡す (下記)。`message` が見出しの文
 *     (「◯◯を記録しました」)、`description` が補足 (小さく淡く・1行)。ピルは2段になるので角丸が `radius.xl` に変わる
 *   - 操作ボタンは暗い面の上のテキストボタン色 (`action.text.onInverse`)
 *
 * description は「何が」と「どれだけ」のように、1文に詰めると折り返してしまう結果のためのもの
 * (2026-11-10 追加。記録トーストが「ごはん 150g（普通） を記録しました」と長くなり、1文だと
 * 単語の途中で折り返したため、見出し + 補足に分けた)。文章を2文に増やすためには使わない。
 *   - 画面の要素を指して補足したい → `Callout` (title + message の2段)
 *   - 読んで判断してもらう必要がある (エラー・確認) → `Alert.alert`
 *   - 2段にするとピル (radius.full) が間延びするので、description があるときだけ `radius.xl` にする
 *
 * 手で閉じる: `onDismiss` を渡すと、右端に × が付き、横に払っても閉じられる。画面の下に置くトーストは
 *   `swipeDown` で下へ払っても閉じられる (シートの中では縦に払うとシートごと閉じるので使わない)。
 *
 * 位置決めと自動で消す時間管理は呼び出し側の責務 (`style` で置き、時間が来たら visible を false にする)。
 * アプリ全体のトースト (UndoToast) はネイティブの formSheet の下に隠れるので、シートを開いたまま
 * 結果を伝えたいときは、シートの `footerAccessory` にこの部品を直接置く。
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { useTheme } from '../theme';
import { duration, easing, spring } from '../tokens/primitives/motion';
import { IconButton } from './IconButton';
import { Body, Label } from './Typography';

export type ToastAction = { label: string; onPress: () => void; testID?: string };

export type ToastProps = {
  visible: boolean;
  message: string;
  /** 見出し (`message`) の下に置く補足 (量など)。渡すと2段のトーストになる。1行に収まる短さにする (はみ出したら省略)。 */
  description?: string;
  /** スクリーンリーダーに読ませる文。見出し+補足だけでは何が起きたかが欠けるとき (「記録しました」) に渡す。 */
  accessibilityLabel?: string;
  /** `message` の中で太字にする部分 (「◯◯を削除しました」の ◯◯ など、何についてのトーストかを示す主語)。 */
  emphasis?: string;
  /** 文の右に並べる操作ボタン (取り消すなど)。 */
  action?: ToastAction;
  /** 渡すと × と横スワイプで閉じられる。閉じたときに呼ぶので、ここで visible を false にする。 */
  onDismiss?: () => void;
  /** 下へ払っても閉じる (画面の下に置くトースト) */
  swipeDown?: boolean;
  /** × の読み上げ文 */
  dismissLabel?: string;
  /** 外側 (ピルを中央に置く行) のスタイル。位置決めに使う。 */
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** 下へ払って閉じるときに落とす距離 */
const DISMISS_DROP = 120;
// スワイプで閉じる判定。距離か速度のどちらかを超えたら閉じ、届かなければ元の位置へ戻す。
const SWIPE_DISTANCE = 64;
const SWIPE_DISTANCE_DOWN = 32;
/** 短くても払ったとみなす速さ (px/s) */
const SWIPE_VELOCITY = 500;
// タップ (操作ボタン) と区別するため、この距離を動くまではジェスチャーを奪わない
const SWIPE_SLOP = 8;

export function Toast({
  visible, message, description, accessibilityLabel, emphasis, action, onDismiss, swipeDown = false,
  dismissLabel = '閉じる', // i18n-ignore: 呼び出し側が訳した文を渡す
  style, testID,
}: ToastProps) {
  const t = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const [progress] = useState(() => new Animated.Value(visible ? 1 : 0));
  const [dragX] = useState(() => new Animated.Value(0));
  const [dragY] = useState(() => new Animated.Value(0));
  // 出すときはすぐ描く。消すときは退場アニメーションが終わってから外す
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible) {
      dragX.setValue(0);
      dragY.setValue(0);
      Animated.timing(progress, {
        toValue: 1,
        duration: duration.medium,
        easing: Easing.bezier(...easing.enter),
        useNativeDriver: true,
      }).start();
      return;
    }
    Animated.timing(progress, {
      toValue: 0,
      duration: duration.short,
      easing: Easing.bezier(...easing.exit),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, progress, dragX, dragY]);

  // 指の動きはホームの上下の指などと取り合わないよう、gesture-handler で受ける
  const downward = useRef(false);
  const settle = (value: Animated.Value, to: number, done?: () => void) =>
    Animated.timing(value, { toValue: to, duration: duration.short, easing: Easing.bezier(...easing.exit), useNativeDriver: true })
      .start(({ finished }) => {
        if (finished) done?.();
      });
  const snapBack = () => {
    Animated.spring(dragX, { toValue: 0, ...spring.snap, useNativeDriver: true }).start();
    Animated.spring(dragY, { toValue: 0, ...spring.snap, useNativeDriver: true }).start();
  };
  let pan = Gesture.Pan()
    .runOnJS(true)
    .enabled(!!onDismiss)
    .activeOffsetX([-SWIPE_SLOP, SWIPE_SLOP]);
  if (swipeDown) pan = pan.activeOffsetY(SWIPE_SLOP);
  pan = pan
    .onStart((e) => {
      downward.current = swipeDown && e.translationY > Math.abs(e.translationX);
    })
    .onUpdate((e) => {
      if (downward.current) dragY.setValue(Math.max(0, e.translationY));
      else dragX.setValue(e.translationX);
    })
    .onEnd((e) => {
      if (downward.current) {
        if (e.translationY > SWIPE_DISTANCE_DOWN || e.velocityY > SWIPE_VELOCITY) settle(dragY, DISMISS_DROP, onDismiss);
        else snapBack();
        return;
      }
      if (Math.abs(e.translationX) > SWIPE_DISTANCE || Math.abs(e.velocityX) > SWIPE_VELOCITY) {
        settle(dragX, (e.translationX >= 0 ? 1 : -1) * screenWidth, onDismiss);
      } else snapBack();
    });

  if (!mounted) return null;

  const at = emphasis ? message.indexOf(emphasis) : -1;
  const interactive = visible && (!!action || !!onDismiss);
  // 横に引くほど薄くなり、画面端で消える
  const swipeOpacity = Animated.multiply(
    dragX.interpolate({ inputRange: [-screenWidth, 0, screenWidth], outputRange: [0, 1, 0], extrapolate: 'clamp' }),
    dragY.interpolate({ inputRange: [0, DISMISS_DROP], outputRange: [1, 0], extrapolate: 'clamp' }),
  );
  const translateY = Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [t.spacing['2'], 0] }), dragY);

  const actionNode = action ? (
    <Pressable onPress={action.onPress} hitSlop={t.spacing['3']} accessibilityRole="button" testID={action.testID}>
      <Label style={{ color: t.colors.action.text.onInverse }}>{action.label}</Label>
    </Pressable>
  ) : null;

  return (
    <View
      style={[styles.row, style]}
      pointerEvents={interactive ? 'box-none' : 'none'}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    >
      <GestureDetector gesture={pan}>
      <Animated.View
        style={[
          t.elevation.lg,
          styles.pill,
          {
            backgroundColor: t.colors.surface.inverse,
            borderRadius: description ? t.radius.xl : t.radius.full,
            paddingLeft: t.spacing['5'],
            // × は自分の余白を持つので、右は詰める
            paddingRight: onDismiss ? t.spacing['2'] : t.spacing['5'],
            paddingVertical: t.spacing['3'],
            gap: t.spacing['4'],
            opacity: Animated.multiply(progress, swipeOpacity),
            transform: [{ translateX: dragX }, { translateY }],
          },
        ]}
        accessibilityLiveRegion="polite"
        accessibilityLabel={accessibilityLabel}
        onAccessibilityEscape={onDismiss}
        testID={testID}
      >
        {/* 文章なので Body。主語だけ太字にして、何が起きたかを一目で読めるようにする */}
        <View style={styles.message}>
          {description && at === 0 ? (
            // 2段のときは見出しを「主語 / 述語」の行にする。長い主語は1行で省略し、述語
            // (「を記録しました」) は折り返さない (文の途中で切れて「記/録しました」になるのを防ぐ)
            <View style={styles.titleRow}>
              <Body tone="inverse" weight="bold" numberOfLines={1} style={styles.titleSubject}>
                {emphasis}
              </Body>
              <Body tone="inverse" style={[styles.titlePredicate, { marginLeft: t.spacing['1'] }]}>
                {message.slice(emphasis!.length).trim()}
              </Body>
            </View>
          ) : (
          <Body tone="inverse">
            {at === -1 ? (
              message
            ) : (
              <>
                {message.slice(0, at)}
                <Body tone="inverse" weight="bold">
                  {emphasis}
                </Body>
                {message.slice(at + emphasis!.length)}
              </>
            )}
          </Body>
          )}
          {description ? (
            <Body tone="inverseSecondary" size="sm" numberOfLines={1}>
              {description}
            </Body>
          ) : null}
        </View>
        {actionNode}
        {onDismiss ? (
          <IconButton
            icon="close"
            size="sm"
            tone="inverse"
            onPress={onDismiss}
            accessibilityLabel={dismissLabel}
            style={{ marginLeft: -t.spacing['2'] }}
            testID={testID ? `${testID}-close` : undefined}
          />
        ) : null}
      </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center' },
  message: { flexShrink: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline' },
  titleSubject: { flexShrink: 1 },
  titlePredicate: { flexShrink: 0 },
});
