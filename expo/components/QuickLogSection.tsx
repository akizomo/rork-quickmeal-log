import * as Haptics from 'expo-haptics';
import { IDENTITY_EMOJI } from '@/constants/identity/emoji';
import { useRouter } from 'expo-router';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Text } from '@/design-system/components/Text';
import { Gesture, GestureDetector, ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import Reanimated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useT } from '@/hooks/useT';

import { Button, IconButton, useTheme } from '@/design-system';
import { duration } from '@/design-system/tokens/primitives/motion';
import { physicalSpring } from '@/design-system/tokens/primitives/motion-physics';
import { radius } from '@/design-system/tokens/primitives/radius';
import { fontScale } from '@/design-system/tokens/primitives/typography';
import { Tabs } from '@/design-system';
import { SwipedContext, useSwipeGuard } from '@/components/swipe-guard';
import { useAppState } from '@/providers/app-state-provider';
import { useLocale } from '@/hooks/useLocale';
import type { BucketDef, BucketKey } from '@/types/identity';
import { buildRegistry } from '@/constants/identity';
import { deriveDefaultTab } from '@/utils/quick-log-history';
import { homeTourTargetRef } from '@/utils/home-tour';
import { composeFrequentItems, shouldShowFrequentTab, type FrequentItem } from '@/utils/frequent-pins';
import type { QuickLogTabKey } from '@/types/quick-log';

/** キーの面の横スワイプ: この距離を超えて横に動いたらスワイプとみなす (それ未満はタップ・長押し) */
const SWIPE_START_PX = 14;
/** 面と面の間。画面の左右の余白 (16) より広くして、静止中に隣の面の影が画面の端へはみ出さないようにする */
const PAGE_GAP = 32;

export const QUICK_LOG_TOKENS = {
  sectionPaddingHorizontal: 16,
  sectionPaddingTop: 8,
  sectionPaddingBottom: 8,
  segmentHeight: 42, // 右の検索ボタン (IconButton lg = 42) と高さをそろえる
  segmentBottomSpacing: 8,
  gridColumns: 3,
  gridGap: 8,
  buttonHeightCompact: 52,
  buttonHeightDefault: 56,
  buttonHeightLarge: 68,
  buttonRadius: radius['2xl'],
  iconContainerSize: 24,
  iconContainerRadius: 12,
  iconSize: 19,
  iconLabelSpacing: 5,
  labelFontSize: 11,
  labelLineHeight: 14,
};

export function getQuickLogButtonHeight(screenWidth: number): number {
  if (screenWidth <= 360) return QUICK_LOG_TOKENS.buttonHeightCompact;
  if (screenWidth <= 414) return QUICK_LOG_TOKENS.buttonHeightDefault;
  return QUICK_LOG_TOKENS.buttonHeightLarge;
}

function getIconSize(screenWidth: number): number {
  if (screenWidth <= 360) return 15;
  if (screenWidth <= 414) return 17;
  return 19;
}

function getLabelFontSize(screenWidth: number): number {
  // Identity-first labels can run up to 7 chars, so base size is one step
  // smaller than before to keep numberOfLines: 1 honored on narrow screens.
  if (screenWidth <= 360) return 9;
  if (screenWidth <= 414) return 10;
  return 11;
}

function getIconContainerSize(screenWidth: number): number {
  if (screenWidth <= 360) return 20;
  if (screenWidth <= 414) return 20;
  return 24;
}

function QuickLogButton({
  item,
  mode,
  metrics,
  tourTarget,
}: {
  item: BucketDef;
  mode: 'ingredient' | 'dish';
  metrics: QuickLogKeyMetrics;
  /** 操作の案内 (HomeTour) が指すキー */
  tourTarget?: boolean;
}) {
  const { openIdentityLogSheet, quickLogIdentity } = useAppState();
  const { foodRegion: locale, uiLanguage } = useLocale();
  // 押した手応えは UI スレッドで動かす。記録すると画面全体が描き直されて JS が一瞬忙しくなるので、
  // JS 駆動 (RN Animated) だと指を離してもキーが沈んだまま固まって見えた
  const scale = useSharedValue(1);
  const swiped = React.useContext(SwipedContext);

  const registry = useMemo(() => buildRegistry(locale, uiLanguage), [locale, uiLanguage]);
  const bucketKey = item.key;
  const bucketIdentities = registry.byBucket[bucketKey] ?? [];
  const hasIdentities = bucketIdentities.length > 0;

  const handlePressIn = () => {
    scale.set(withTiming(0.92, { duration: duration.fast }));
  };

  const handlePressOut = () => {
    // 指を離すと弾んで戻る
    scale.set(withSpring(1, { ...physicalSpring.pop, reduceMotion: ReduceMotion.System }));
  };

  const handlePress = () => {
    if (swiped.current) return;
    if (hasIdentities) {
      const first = bucketIdentities[0];
      if (item.quickTapDisabled || first?.quickTapDisabled) {
        openIdentityLogSheet(bucketKey, { sourceTab: mode });
        return;
      }
      if (first) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        // 記録は次のフレームから。戻るアニメーションと触覚を先に走らせる
        requestAnimationFrame(() => void quickLogIdentity(first.id, mode));
      }
    }
  };

  const handleLongPress = () => {
    if (swiped.current) return;
    if (hasIdentities) {
      openIdentityLogSheet(bucketKey, { sourceTab: mode });
    }
  };

  return (
    <QuickLogKeyView
      item={item}
      metrics={metrics}
      scale={scale}
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onLongPress={handleLongPress}
      tourTarget={tourTarget}
    />
  );
}

export type QuickLogKeyMetrics = {
  height: number;
  iconSize: number;
  iconContainerSize: number;
  labelFontSize: number;
};

export function useQuickLogKeyMetrics(): QuickLogKeyMetrics {
  const { width } = useWindowDimensions();
  return useMemo(
    () => ({
      height: getQuickLogButtonHeight(width),
      iconSize: getIconSize(width),
      iconContainerSize: getIconContainerSize(width),
      labelFontSize: getLabelFontSize(width),
    }),
    [width],
  );
}

/** 9ボタンのキー1つの見た目。記録の動きは持たない (ホームと、無料期間の案内の記録デモで共有する)。 */
export function QuickLogKeyView({
  item,
  metrics: { height, iconSize, iconContainerSize, labelFontSize },
  scale,
  onPress,
  onPressIn,
  onPressOut,
  onLongPress,
  tourTarget,
}: {
  item: BucketDef;
  metrics: QuickLogKeyMetrics;
  /** 押し込みの大きさ (1 = 通常) */
  scale: SharedValue<number>;
  onPress?: () => void;
  onPressIn?: () => void;
  onPressOut?: () => void;
  onLongPress?: () => void;
  tourTarget?: boolean;
}) {
  const t = useTheme();
  const tr = useT();
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Reanimated.View style={[styles.cell, { height }, pressStyle]}>
      {/* 案内が位置を測る枠 (キーと同じ大きさ。指は通す) */}
      {tourTarget ? (
        <View
          ref={(node) => { homeTourTargetRef.current = node; }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
          collapsable={false}
        />
      ) : null}
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onLongPress={onLongPress}
        delayLongPress={320}
        accessibilityRole="button"
        accessibilityLabel={tr('quicklog.a11y.addItem', { label: item.label })}
        style={[styles.button, { ...t.elevation.xs, height, backgroundColor: t.colors.surface.raised }]}
        testID={`quick-log-button-${item.key}`}
      >
        <View
          style={[
            styles.iconContainer,
            {
              width: iconContainerSize,
              height: iconContainerSize,
              borderRadius: radius.full,
            },
          ]}
        >
          <Text allowFontScaling={false} style={[styles.iconEmoji, { fontSize: iconSize, lineHeight: iconSize + 2 }]}>
            {item.emoji}
          </Text>
        </View>
        <Text maxFontSizeMultiplier={fontScale.dense} style={[styles.label, { fontSize: labelFontSize, color: t.colors.content.primary }]} numberOfLines={1}>
          {item.label}
        </Text>
      </Pressable>
    </Reanimated.View>
  );
}

/** 9ボタンの 3 列の並び。キーの中身は呼び出し側が渡す。 */
export function QuickLogGrid({
  categories,
  renderKey,
}: {
  categories: BucketDef[];
  renderKey: (item: BucketDef, rowIndex: number, colIndex: number) => React.ReactNode;
}) {
  const { gridGap, gridColumns } = QUICK_LOG_TOKENS;
  const rows: BucketDef[][] = [];
  for (let i = 0; i < categories.length; i += gridColumns) {
    rows.push(categories.slice(i, i + gridColumns));
  }
  return (
    <View style={styles.grid}>
      {rows.map((row, rowIndex) => (
        <View key={`row-${rowIndex}`} style={[styles.row, rowIndex < rows.length - 1 ? { marginBottom: gridGap } : null]}>
          {row.map((item, colIndex) => (
            <View key={item.key} style={[styles.cellWrap, colIndex < row.length - 1 ? { marginRight: gridGap } : null]}>
              {renderKey(item, rowIndex, colIndex)}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const FREQUENT_TAB_OPTION = { key: 'frequent' as const, label: '⭐️' };

/**
 * ⭐️ の候補数の上限。実際に並ぶ数は「9ボタングリッドの高さに収まる行まで」で、
 * 画面幅と名前の長さで変わる (ROADMAP §3.0 2026-10-10)。
 */
const FREQUENT_PILL_CANDIDATES = 20;

const EMPTY_FREQUENT_LAYOUT = { pinned: [] as FrequentItem[], auto: [] as FrequentItem[], settingsKey: '' };

/**
 * ⭐️ タブ: ピン留め (ユーザーが決めた順) → 自動 (よく選ぶ順) を、区切りなしで続けて名前だけのピルで並べる (ピン留めかどうかは編集シートで分かる)。
 * ピン留めには Identity と My食品が混ざる (PRD v1.18。見た目は同じ。自分で名前を付けたものなので名前で分かる)。
 * 見出しは付けない。2026-10-26 に「My食品が1件以上なら2段 (上段 = ピル1行の横スクロール / 下段 = My食品のリスト)」をやめた
 * (文字だらけになり、9ボタンの高さにも収まらず、横スクロールが日付ページャーと重なったため。PROBLEMS.md P-007 Story g)。
 * 大きさは全部同じで、並び順が位置の目印 (位置を覚えて押せるように)。
 * タップ = いつもの量で記録 (My食品は1回分) / 長押し = 量シート (My食品は倍率の記録シート)。末尾の「編集」は編集ページを開く (PRD §6.5.3)。
 *
 * 高さは通常グリッドに揃えて**固定**する (お気に入りが増えても、ホームの高さは変わらない)。
 * **自動分だけ**、収まりきらない行のピルを出さない (空白も残さない)。**ピン留めは枠を超えても全部出し**
 * (自分で選んだものを隠さない)、枠を超えたぶんは**縦スクロール**で見る。
 * 横スワイプで頁を分けない: ホームの日付ページャー (横スワイプで日が変わる) と操作がぶつかるため。
 *
 * 収まる数は実測で決める: 自動分を全部並べて測り、末尾の「編集」まで収まらなければ
 * 自動分を減らして測り直す (測定中は見せない)。
 */
const FrequentPills = memo(function FrequentPills({
  pinned,
  auto,
  height,
}: {
  pinned: FrequentItem[];
  auto: FrequentItem[];
  height: number;
}) {
  const { quickLogIdentity, openIdentityLogSheet, recordMyFood } = useAppState();
  const router = useRouter();
  const t = useTheme();
  const tr = useT();
  const swiped = React.useContext(SwipedContext);
  const tap = (action: () => void) => () => { if (!swiped.current) action(); };
  // 測定の進行。親が key で作り直すので、ここでは初期値だけ持つ。
  // autoCount: いま並べている自動分の数 / pass: 測り直しの回数 (子を作り直すための key)
  const [autoCount, setAutoCount] = useState(auto.length);
  const [pass, setPass] = useState(0);
  const [settledBottom, setSettledBottom] = useState<number | null>(null);
  // 各項目の下端 (container 内の y + 高さ)。項目番号 = ピン留め → 自動 → 編集
  const bottomsRef = useRef<Record<number, number>>({});

  const total = pinned.length + autoCount + 1; // +1 は「編集」
  const editIndex = total - 1;
  const shownAuto = auto.slice(0, autoCount);

  const handleLayout = (index: number, e: LayoutChangeEvent) => {
    if (settledBottom !== null) return;
    const { y, height: h } = e.nativeEvent.layout;
    bottomsRef.current[index] = y + h;
    const measured = Object.keys(bottomsRef.current).length;
    if (measured < total) return;
    const bottoms = bottomsRef.current;
    if (bottoms[editIndex] <= height || autoCount === 0) {
      // 収まった。自動分が 0 でも収まらないのはピン留めが枠を超えているとき (縦スクロールで見る)
      setSettledBottom(bottoms[editIndex]);
      return;
    }
    // 自動分が単独で収まる数まで減らし、「編集」の分も残すため最低 1 つは減らして測り直す
    let fit = 0;
    while (fit < autoCount && bottoms[pinned.length + fit] <= height) fit += 1;
    bottomsRef.current = {};
    setAutoCount(Math.min(autoCount - 1, fit));
    setPass((p) => p + 1);
  };

  const measuring = settledBottom === null;
  const hiddenWhileMeasuring = measuring ? styles.pillMeasuring : null;

  const renderPill = (item: FrequentItem, index: number) => (
    <View
      key={item.key}
      onLayout={(e) => handleLayout(index, e)}
      // 測定中は見せない (はみ出す行が一瞬見えるのを防ぐ)
      style={[styles.pillItem, hiddenWhileMeasuring]}
      pointerEvents={measuring ? 'none' : 'auto'}
    >
      {item.kind === 'myFood' ? (
        // My食品: タップ = 1回分 ×1 で記録 / 長押し = 倍率の記録シート
        <Button
          label={item.label}
          variant="raised"
          size="sm"
          // 長い名前は1行で切る (ピルが枠の幅を超えないように)
          style={styles.pillButton}
          labelStyle={styles.pillLabel}
          onPress={tap(() => void recordMyFood(item.myFoodId, 1, 'frequent'))}
          onLongPress={tap(() => router.push({ pathname: '/my-food-log', params: { id: item.myFoodId, source: 'frequent' } }))}
          delayLongPress={320}
          testID={`frequent-pill-myfood-${item.myFoodId}`}
        />
      ) : (
        <Button
          // 食品の絵文字を名前の前に出す (記録シートの切り替えと同じもの)。読み上げは名前だけ
          label={IDENTITY_EMOJI[item.identityId] ? `${IDENTITY_EMOJI[item.identityId]} ${item.label}` : item.label}
          accessibilityLabel={item.label}
          variant="raised"
          size="sm"
          onPress={tap(() => void quickLogIdentity(item.identityId, 'frequent', { frequentSource: item.source }))}
          onLongPress={tap(() =>
            openIdentityLogSheet(item.bucketKey as BucketKey, {
              identityId: item.identityId,
              sourceTab: 'frequent',
              frequentSource: item.source,
            }))
          }
          delayLongPress={320}
          testID={`frequent-pill-${item.identityId}`}
        />
      )}
    </View>
  );

  return (
    <GestureScrollView
      disallowInterruption
      style={{ height }}
      contentContainerStyle={[styles.pillWrap, { gap: t.spacing['2'] }]}
      // 枠を超えたぶんだけ縦に動く。収まっているときは動かさない (日付ページャーの横スワイプとも干渉しない)
      scrollEnabled={settledBottom !== null && settledBottom > height}
      showsVerticalScrollIndicator={settledBottom !== null && settledBottom > height}
      nestedScrollEnabled
      testID="frequent-pills"
    >
      <React.Fragment key={pass}>
        {pinned.map((item, i) => renderPill(item, i))}
        {shownAuto.map((item, i) => renderPill(item, pinned.length + i))}
        <View
          onLayout={(e) => handleLayout(editIndex, e)}
          style={[styles.pillItem, hiddenWhileMeasuring]}
          pointerEvents={measuring ? 'none' : 'auto'}
        >
          <Button
            label={tr('quicklog.frequent.edit')}
            variant="plain"
            size="sm"
            onPress={tap(() => router.push('/frequent-edit'))}
            accessibilityLabel={tr('quicklog.frequent.editA11y')}
            testID="frequent-edit-open"
          />
        </View>
      </React.Fragment>
    </GestureScrollView>
  );
});

export const QuickLogSection = memo(function QuickLogSection() {
  const { selectedMode, setSelectedMode, settings, bumpDiagnostic } = useAppState();
  const tr = useT();
  const { foodRegion: locale, uiLanguage } = useLocale();
  const router = useRouter();

  const handleOpenSearch = useCallback(() => {
    bumpDiagnostic('searchOpenCount');
    router.push('/search');
  }, [bumpDiagnostic, router]);

  const history = settings.quickLogHistory as import('@/types/quick-log').QuickLogHistoryMap | undefined;
  const totalHistoryEntries = useMemo(() => {
    if (!history) return 0;
    return Object.values(history).reduce((sum, arr) => sum + arr.length, 0);
  }, [history]);
  // 記録が一定数たまるか、ピン留め (Identity・My食品) が1件でもあれば出す (PRD §6.5.3)。
  const showFrequentTab = shouldShowFrequentTab(totalHistoryEntries, settings.frequentPins, settings.myFoods);

  const [selectedTab, setSelectedTab] = useState<QuickLogTabKey>(() =>
    deriveDefaultTab(history, settings.tabUsageCounts, settings.currentDefaultTab)
  );

  const handleTabChange = useCallback((tab: QuickLogTabKey) => {
    setSelectedTab(tab);
    if (tab === 'ingredient' || tab === 'dish') setSelectedMode(tab);
  }, [setSelectedMode]);

  const segmentOptions = useMemo(() => {
    const base = [
      { key: 'ingredient' as const, label: tr('quicklog.tabs.ingredient') },
      { key: 'dish' as const, label: tr('quicklog.tabs.dish') },
    ];
    return showFrequentTab ? [...base, FREQUENT_TAB_OPTION] : base;
  }, [showFrequentTab, tr]);

  // ⭐️ タブに出ていなければ (ピン留めを外して 0 件になった等)、食材/一皿料理へ戻す
  // 操作の案内が出る間は、指すキーがある食材タブを出す
  const activeTab: QuickLogTabKey = settings.homeTourPending
    ? 'ingredient'
    : selectedTab === 'frequent' && !showFrequentTab ? selectedMode : selectedTab;

  // ⭐️ の並びはタブを開いたときに確定させ、表示中は固定する。
  // 記録のたびに並べ替えると、押したピルが指の下で動いてしまう。
  // 開いている間に取り直すのは ①空のとき (起動直後の settings 読み込み待ち) ②ピン留め・「表示しない」を変えたとき
  // (編集シートから戻った直後に反映する)。閉じている間は、記録のたびに取り直しておく。
  const frequentPins = settings.frequentPins;
  const frequentHidden = settings.frequentHidden;
  const myFoods = settings.myFoods;
  const [frequentLayout, setFrequentLayout] = useState<{
    pinned: FrequentItem[];
    auto: FrequentItem[];
    settingsKey: string;
  }>(EMPTY_FREQUENT_LAYOUT);
  useEffect(() => {
    if (!showFrequentTab) return;
    // My食品は、増減・名前の変更 (保存・削除・編集) のときだけ取り直す。記録して最近使った時刻が変わっても並びは動かさない
    const settingsKey = `${(frequentPins ?? []).join(',')}|${(frequentHidden ?? []).join(',')}|${(myFoods ?? []).map((f) => `${f.id}:${f.name}`).sort().join(',')}`;
    setFrequentLayout((prev) => {
      const isEmpty = prev.pinned.length + prev.auto.length === 0;
      // 開いている間は固定。閉じている間は取り直しておく (横スワイプで隣に見えるとき、もう並んでいるように)
      if (activeTab === 'frequent' && !isEmpty && prev.settingsKey === settingsKey) return prev;
      return {
        ...composeFrequentItems(history, {
          pins: frequentPins,
          hidden: frequentHidden,
          myFoods,
          nowISO: new Date().toISOString(),
          autoLimit: FREQUENT_PILL_CANDIDATES,
        }),
        settingsKey,
      };
    });
  }, [activeTab, showFrequentTab, history, frequentPins, frequentHidden, myFoods]);

  const registry = useMemo(() => buildRegistry(locale, uiLanguage), [locale, uiLanguage]);

  const { gridGap } = QUICK_LOG_TOKENS;
  const metrics = useQuickLogKeyMetrics();
  const buttonHeight = metrics.height;
  const panelHeight = buttonHeight * 3 + gridGap * 2;

  // キーの面は横に並んだページ。指に 1:1 で付いてきて、隣の面が見えたまま切り替わる (中身が消えない)。
  // タブのピルも同じ値 (position = 何ページ目か) で動く。端では重くなる。
  // この面は日付ページャーの兄弟 (上に重ねた層) なので、ここの横スワイプで日は変わらない。
  const tabIndex = Math.max(0, segmentOptions.findIndex((o) => o.key === activeTab));
  const pageCount = segmentOptions.length;
  const position = useSharedValue(tabIndex);
  const dragStart = useSharedValue(0);
  const [pageWidth, setPageWidth] = useState(0);
  const stride = pageWidth + PAGE_GAP;

  useEffect(() => {
    position.set(withSpring(tabIndex, { ...physicalSpring.snap, reduceMotion: ReduceMotion.System }));
  }, [tabIndex, position]);

  const selectPage = useCallback((index: number) => {
    const next = segmentOptions[index];
    if (!next || next.key === activeTab) return;
    Haptics.selectionAsync().catch(() => undefined);
    handleTabChange(next.key);
  }, [segmentOptions, activeTab, handleTabChange]);

  // 横に動き始めたときだけ面が受け取る (縦の動き・タップ・長押しはキーや ⭐️ の一覧に残る)
  const pan = Gesture.Pan()
    .activeOffsetX([-SWIPE_START_PX, SWIPE_START_PX])
    .failOffsetY([-SWIPE_START_PX, SWIPE_START_PX])
    .onStart(() => {
      dragStart.set(Math.round(position.get()));
    })
    .onUpdate((e) => {
      const raw = dragStart.get() - e.translationX / stride;
      const last = pageCount - 1;
      position.set(raw < 0 ? raw * 0.2 : raw > last ? last + (raw - last) * 0.2 : raw);
    })
    .onEnd((e) => {
      const from = dragStart.get();
      // 離したときの速さの少し先を見て、隣のページまでで止める
      const projected = position.get() - (e.velocityX / stride) * 0.18;
      const target = Math.max(0, Math.min(pageCount - 1, Math.max(from - 1, Math.min(from + 1, Math.round(projected)))));
      position.set(withSpring(target, { ...physicalSpring.snap, velocity: -e.velocityX / stride, reduceMotion: ReduceMotion.System }));
      scheduleOnRN(selectPage, target);
    });

  // 指が少しでも流れたら、離したときに下のキーを記録しない
  const swipeGuard = useSwipeGuard();

  const stripStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -position.get() * stride }] }), [stride]);

  const renderGrid = (mode: 'ingredient' | 'dish') => (
    <QuickLogGrid
      categories={registry.buckets.filter((b: BucketDef) => b.tab === mode)}
      renderKey={(item, rowIndex, colIndex) => (
        <QuickLogButton
          item={item}
          mode={mode}
          metrics={metrics}
          tourTarget={mode === 'ingredient' && rowIndex === 0 && colIndex === 0}
        />
      )}
    />
  );

  return (
    <View style={styles.section} testID="quick-log-section">
      <View style={styles.segmentRow}>
        {/* 小さな文字のタブ (食材 / 一皿料理 / ⭐️)。左詰め・選択中はうしろにピル (PRD v1.25 §6.10) */}
        <Tabs
          variant="compact"
          items={segmentOptions}
          value={activeTab}
          onChange={handleTabChange}
          position={position}
          style={{ flex: 1 }}
          testID="mode-tab"
        />
        {/* 検索は 9キーで届かないときの最後の砦なので、目立たせない (ghost)。2026-10-19 に枠線で目立たせたが、
            ホーム再設計 (PRD v1.25) で、ほかの要素より主張しないことを優先して ghost に戻した */}
        <IconButton
          icon="search"
          size="lg"
          variant="ghost"
          tone="secondary"
          onPress={handleOpenSearch}
          accessibilityLabel={tr('quicklog.a11y.search')}
          testID="open-search"
        />
      </View>

      <SwipedContext.Provider value={swipeGuard.swiped}>
      <GestureDetector gesture={pan}>
        <View
          {...swipeGuard.handlers}
          style={{ height: panelHeight }}
          onLayout={(e) => setPageWidth(e.nativeEvent.layout.width)}
          testID="quick-log-panel"
        >
          <Reanimated.View style={[styles.strip, stripStyle]}>
            {segmentOptions.map((option, index) => {
              const active = index === tabIndex;
              return (
                <View
                  key={option.key}
                  style={{ width: pageWidth || '100%', height: panelHeight }}
                  pointerEvents={active ? 'auto' : 'none'}
                  accessibilityElementsHidden={!active}
                  importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
                >
                  {option.key === 'frequent' ? (
                    <FrequentPills
                      key={`${frequentLayout.pinned.map((i) => i.key).join(',')}/${frequentLayout.auto.map((i) => i.key).join(',')}@${buttonHeight}`}
                      pinned={frequentLayout.pinned}
                      auto={frequentLayout.auto}
                      height={panelHeight}
                    />
                  ) : (
                    renderGrid(option.key)
                  )}
                </View>
              );
            })}
          </Reanimated.View>
        </View>
      </GestureDetector>
      </SwipedContext.Provider>
    </View>
  );
});

const styles = StyleSheet.create({
  section: {
    paddingTop: QUICK_LOG_TOKENS.sectionPaddingTop,
    paddingBottom: QUICK_LOG_TOKENS.sectionPaddingBottom,
    backgroundColor: 'transparent',
    width: '100%',
  },
  segmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: QUICK_LOG_TOKENS.segmentBottomSpacing,
    gap: 8,
  },
  strip: {
    flexDirection: 'row',
    gap: PAGE_GAP,
  },
  grid: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    width: '100%',
  },
  cellWrap: {
    flex: 1,
    minWidth: 0,
  },
  pillWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'flex-start',
    // 影 (elevation.xs) が切れないよう overflow は既定のまま。はみ出しは visibleCount で落とす
  },
  pillItem: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
  },
  pillMeasuring: {
    opacity: 0,
  },
  pillButton: {
    maxWidth: '100%',
  },
  pillLabel: {
    flexShrink: 1,
  },
  cell: {
    width: '100%',
  },
  button: {
    width: '100%',
    borderRadius: QUICK_LOG_TOKENS.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: QUICK_LOG_TOKENS.iconLabelSpacing,
  },
  iconEmoji: {
    fontSize: QUICK_LOG_TOKENS.iconSize,
    lineHeight: QUICK_LOG_TOKENS.iconSize + 2,
  },
  label: {
    lineHeight: QUICK_LOG_TOKENS.labelLineHeight,
    fontWeight: '600',
    textAlign: 'center',
  },
});
