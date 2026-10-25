/**
 * 週次振り返り — 全画面ストーリー形式。直近の完了週 (月〜日) の食事記録を振り返る。
 * (旧称「週次リカップ」。プロジェクトの正式用語 docs/ROADMAP.md に合わせて統一 2026-08-06)
 *
 * デザインは design_handoff_weekly_recap (2026-08-05) の構成・トーンを踏襲しつつ、
 * コンテンツは中立トーン (PRD §9.1) の観点で調整している:
 *   - カロリーのヒーロー数字は「1日あたりの平均」のみ。目標との差分・週合計はどちらも
 *     ヒーローに据えない (差分を大きく見せるのは評価的で中立トーンに反する) 2026-08-06。
 *     目標に対する位置は、平均と目標の2本のバーで見せる (差の数字・%は出さない) 2026-11-02
 *   - 各カードの説明キャプション (「点線は目標」等) は、見れば分かることの言葉での
 *     反復だったため削除。リード文は全カード「〜のは」で統一し、見出し→数字の
 *     ストーリー的なリズムを揃えた
 *   - 食材候補は「この週の記録」ではなく「履歴優先+全カタログ補完」(macroBoost 参照)
 *   - 構成は 表紙 → カロリー (量) → PFC (配分) → アドバイス (選び方) → もと (中身) → いちばん多く → 締め
 *     の固定順。データの無いカードだけを飛ばす (PRD v1.23 §6.7.5)。記録日数はカロリーに統合
 *   - 食材の行に絵文字は出さない。食材ごとの絵文字は持っておらず、区分 (バケット) の絵文字では
 *     食材と合わないことがある (ツナ缶に🐓など) 2026-11-02
 * トークン対応:
 *   - light カード = surface.default 等の意味トークン (システムダークモードに自動追従)
 *   - deep カード  = sage-800/900 固定 (テーマに依存しないブランド演出色)
 *   - Lato は未バンドルのためシステムフォント + fontWeight:'300' で近似
 *   - ヒーロー数字 (40〜88px) は fontSize.display(44px) を超える意図的な例外
 */
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Body, Caption, IconButton, MacroChip, Overline, useTheme, type Theme } from '@/design-system';
import { useT } from '@/hooks/useT';
import { Logo } from '@/components/Logo';
import { duration, easing } from '@/design-system/tokens/primitives/motion';
import { radius } from '@/design-system/tokens/primitives/radius';
import { getIdentity } from '@/constants/identity';
import { useAppState } from '@/providers/app-state-provider';
import {
  computeWeeklyRecap,
  type WeeklyDiscovery,
  type WeeklyFoodFact,
  type WeeklyRecap,
} from '@/utils/weekly-recap';
import { calorieBudgetLevel } from '@/utils/goals';

type CardBg = 'light' | 'deep';
type Tr = (key: string, opts?: Record<string, unknown> & { returnObjects?: boolean }) => any;
interface Card {
  bg: CardBg;
  render: (t: Theme) => React.ReactNode;
}

export default function WeeklyRecapScreen() {
  const t = useTheme();
  const tr = useT();
  const router = useRouter();
  const { logs, profile, exerciseLogs, dailyActivities, settings, updateSettingsValues } = useAppState();

  const recap = useMemo(
    () => computeWeeklyRecap(logs, profile, exerciseLogs, dailyActivities, new Date(), settings.uiLanguage),
    [logs, profile, exerciseLogs, dailyActivities, settings.uiLanguage],
  );

  // 開いた時点で「見た」とみなし、その週は teaser を再表示しない (WidgetNudgeBanner と同じ考え方)。
  useEffect(() => {
    if (recap && settings.weeklyRecapDismissedWeekKey !== recap.weekKey) {
      updateSettingsValues({ weeklyRecapDismissedWeekKey: recap.weekKey });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recap?.weekKey]);

  const styles = useMemo(() => makeStyles(t), [t]);
  const cards = useMemo<Card[]>(() => (recap ? buildCards(recap, styles, tr) : []), [recap, styles, tr]);
  const [index, setIndex] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, {
      toValue: 1,
      duration: duration.long,
      easing: Easing.bezier(...easing.enter),
      useNativeDriver: true,
    }).start();
  }, [index, fade]);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const goNext = () => setIndex((i) => Math.min(i + 1, cards.length - 1));
  const goPrev = () => setIndex((i) => Math.max(i - 1, 0));

  if (!recap || cards.length === 0) {
    // データが無い週は teaser 自体を出さない設計だが、直リンク等の防御として何もせず閉じる。
    return null;
  }

  const current = cards[index];
  const bgColor = current.bg === 'deep' ? t.tokens.colors.sage[800] : t.colors.surface.default;
  const chromeColor = current.bg === 'deep' ? t.tokens.colors.ivory[100] : t.colors.content.primary;

  return (
    <View style={[styles.root, { backgroundColor: bgColor }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={current.bg === 'deep' ? 'light' : 'dark'} />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.chrome} pointerEvents="box-none">
          <View style={styles.chromeRow}>
            <View style={styles.chromeMain}>
              <View style={styles.ticks}>
                {cards.map((_, i) => (
                  <View
                    key={i}
                    style={[
                      styles.tick,
                      { backgroundColor: chromeColor, opacity: i <= index ? 0.95 : 0.22 },
                    ]}
                  />
                ))}
              </View>
              <Caption style={[styles.weekLabel, { color: chromeColor }]}>
                {recap.weekRangeLabel}
              </Caption>
            </View>
            <IconButton
              icon="close"
              size="md"
              onPress={close}
              accessibilityLabel={tr('common.close')}
              style={{ opacity: 0.6 }}
              tone={current.bg === 'deep' ? 'inverse' : 'secondary'}
            />
          </View>
        </View>

        <View style={styles.zones} pointerEvents="box-none">
          <Pressable style={styles.zonePrev} onPress={goPrev} accessibilityRole="button" accessibilityLabel={tr('weeklyRecap.prevCard')} />
          {index < cards.length - 1 ? (
            <Pressable style={styles.zoneNext} onPress={goNext} accessibilityRole="button" accessibilityLabel={tr('weeklyRecap.nextCard')} />
          ) : (
            <View style={styles.zoneNext} pointerEvents="none" />
          )}
        </View>

        {current.bg === 'deep' ? (
          <View style={styles.logoWatermark} pointerEvents="none">
            <Logo size={300} color={t.tokens.colors.ivory[50]} />
          </View>
        ) : null}

        <Animated.View
          style={[
            styles.cardBody,
            {
              opacity: fade,
              transform: [
                {
                  translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [15, 0] }),
                },
              ],
            },
          ]}
        >
          {current.render(t)}
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

function buildCards(recap: WeeklyRecap, styles: Styles, tr: Tr): Card[] {
  const cards: Card[] = [];
  // 見出しの通し番号は、発見スライドの有無で枚数が変わるため動的に振る。
  // render は遅延実行なので、番号はここで先に確定させる。
  let sectionNum = 0;
  const section = (label: string) =>
    tr('weeklyRecap.sectionLabel', { num: String(++sectionNum).padStart(2, '0'), label });

  // 1. 表紙 (deep) — 統計なし
  cards.push({
    bg: 'deep',
    render: (t) => (
      <>
        <Overline style={{ color: t.tokens.colors.ivory[200], opacity: 0.7 }}>Weekly Recap</Overline>
        <View style={styles.spacer} />
        <Body
          weight="regular"
          style={{
            color: t.tokens.colors.ivory[50],
            fontSize: 48,
            lineHeight: 56,
            letterSpacing: -1,
            fontWeight: '300',
          }}
        >
          {tr('weeklyRecap.cover.lead')}
        </Body>
        <Body size="sm" style={{ color: t.tokens.colors.ivory[100], opacity: 0.8, marginTop: t.spacing['6'] }}>
          {recap.weekRangeLabel}
        </Body>
        <View style={styles.spacer} />
        <Overline style={{ color: t.tokens.colors.ivory[200], opacity: 0.45, textAlign: 'center' }}>
          {tr('weeklyRecap.cover.tapHint')}
        </Overline>
      </>
    ),
  });

  // 2. カロリー (量) — ヒーロー数字は「1日あたりの平均」。目標に対する位置は平均と目標の2本のバーで見せる
  // (差の数字や%は出さない。差分を大きく見せるのは中立トーンに反する)。何日分の記録かを添える (旧「記録日数」カード)。
  // 「いつも」(前4週) との差は補足行に小さく添える。日ごとの棒は傾向として下に置く (記録のない日は棒を出さない)。
  const kcalLabel = section(tr('weeklyRecap.kcal.label'));
  cards.push({
    bg: 'light',
    render: (t) => (
      <>
        <Overline tone="secondary">{kcalLabel}</Overline>
        <View style={{ marginTop: t.spacing['6'] }}>
          <Body size="lg" style={{ lineHeight: 26 }}>{tr('weeklyRecap.kcal.lead')}</Body>
          <View style={[styles.heroRow, { marginTop: t.spacing['5'] }]}>
            <Body style={heroTextStyle(t, 60)}>{recap.avgKcal.toLocaleString('ja-JP')}</Body>
            <Body style={[heroUnitStyle(t), { marginLeft: t.spacing['2'] }]}>kcal</Body>
          </View>
          <Body size="sm" tone="secondary" style={{ marginTop: t.spacing['2'] }}>
            {tr('weeklyRecap.kcal.basis', { days: recap.daysLogged })}
          </Body>
          {recap.avgTargetKcal > 0 ? (
            <View style={{ gap: t.spacing['4'], marginTop: t.spacing['5'] }}>
              <MacroBar
                label={tr('weeklyRecap.kcal.barActual')}
                value={recap.avgKcal}
                unit="kcal"
                max={Math.max(recap.avgKcal, recap.avgTargetKcal)}
                color={t.colors.content.primary}
                t={t}
                styles={styles}
              />
              <MacroBar
                label={tr('weeklyRecap.kcal.barTarget')}
                value={recap.avgTargetKcal}
                unit="kcal"
                max={Math.max(recap.avgKcal, recap.avgTargetKcal)}
                color={t.colors.border.default}
                t={t}
                styles={styles}
                muted
              />
            </View>
          ) : null}
          {recap.baselineAvgKcal ? (
            <Body size="sm" tone="secondary" style={{ marginTop: t.spacing['4'] }}>
              {tr('weeklyRecap.kcal.baseline', { kcal: recap.baselineAvgKcal.toLocaleString('ja-JP') })}
              {recap.kcalVsUsual ? (
                <Body size="sm" weight="medium">
                  {'  '}
                  {recap.kcalVsUsual === 'more' ? tr('weeklyRecap.kcal.usualMore') : tr('weeklyRecap.kcal.usualLess')}
                </Body>
              ) : null}
            </Body>
          ) : null}
        </View>
        <View style={[styles.spacer, { justifyContent: 'center' }]}>
          <DailyKcalChart recap={recap} t={t} />
        </View>
      </>
    ),
  });

  // 3〜. 配分 (PFC+アドバイス) → 中身 (もと) → いちばん多く (PRD v1.23 §6.7.5)。順番は computeWeeklyRecap が決める
  for (const d of recap.discoveries) {
    pushDiscoveryCards(d);
  }

  function pushDiscoveryCards(d: WeeklyDiscovery) {
    if (d.kind === 'topFood') {
      const label = section(tr('weeklyRecap.topFood.label'));
      cards.push({
        bg: 'light',
        render: (t) => (
          <>
            <Overline tone="secondary">{label}</Overline>
            <Body size="lg" style={{ marginTop: t.spacing['6'], lineHeight: 26 }}>{tr('weeklyRecap.topFood.lead')}</Body>
            <Body style={[heroTextStyle(t, 40), { marginTop: t.spacing['5'] }]}>{d.item.label}</Body>
            <Body size="lg" tone="secondary" style={{ marginTop: t.spacing['3'] }}>
              {tr('weeklyRecap.topFood.count', { count: d.count })}
            </Body>
            <View style={styles.spacer} />
            {renderNote(t, d.note, tr)}
          </>
        ),
      });
      return;
    }

    if (d.kind === 'macroSources') {
      const macroName = tr(`common.macros.${d.axis}`);
      const label = section(tr('weeklyRecap.macroSources.label', { macro: macroName }));
      const max = Math.max(1, ...d.sources.map((x) => x.sharePct));
      cards.push({
        bg: 'light',
        render: (t) => {
          const nutri = t.colors.nutrition[d.axis];
          return (
            <>
              <Overline tone="secondary">{label}</Overline>
              <Body size="lg" style={{ marginTop: t.spacing['6'], lineHeight: 26 }}>
                {tr('weeklyRecap.macroSources.lead', { macro: macroName })}
              </Body>
              <View style={[styles.spacer, { justifyContent: 'center' }]}>
                <View style={{ gap: t.spacing['5'] }}>
                  {d.sources.map((src) => (
                    <View key={src.identityId ?? src.label}>
                      <View style={styles.barCaptionRow}>
                        <Body weight="medium" style={{ flex: 1, color: t.colors.content.primary }}>
                          {src.label}
                        </Body>
                        <Body tone="secondary">{tr('weeklyRecap.macroSources.share', { pct: src.sharePct })}</Body>
                      </View>
                      <View style={[styles.track, { backgroundColor: t.colors.surface.sunken, marginTop: t.spacing['2'] }]}>
                        <View style={[styles.trackFill, { width: `${Math.max(4, Math.round((src.sharePct / max) * 100))}%`, backgroundColor: nutri.graphic }]} />
                      </View>
                    </View>
                  ))}
                </View>
              </View>
              {/* その栄養素の中身・取り方の話だけを添える (PRD §6.7.5「各カードの役割」)。 */}
              {renderNote(t, d.note, tr)}
            </>
          );
        },
      });
      return;
    }

    if (d.kind !== 'macro') return;

    // 3. PFCインサイト (配分)
    {
      const insight = d.insight;
      const macroName = tr(`common.macros.${insight.axis}`);
      const insightLabel = section(tr('weeklyRecap.insight.label', { macro: macroName }));
      // 3週続いた週は「3週続けて」と一度だけ言う (VOICE.md の例文。休ませる週は選抜側で除外済み)。
      const pillText = d.streakWeeks >= 2
        ? tr(insight.direction === 'less' ? 'weeklyRecap.insight.streakLess' : 'weeklyRecap.insight.streakMore', { weeks: d.streakWeeks })
        : tr(insight.direction === 'less' ? 'weeklyRecap.insight.less' : 'weeklyRecap.insight.more');
      const max = Math.max(insight.actualSharePct, insight.targetSharePct) || 1;
      cards.push({
        bg: 'light',
        render: (t) => {
          const nutri = t.colors.nutrition[insight.axis];
          return (
            <>
              <Overline tone="secondary">{insightLabel}</Overline>
              <Body size="lg" style={{ marginTop: t.spacing['6'], lineHeight: 26 }}>
                {tr('weeklyRecap.insight.lead')}
              </Body>
              <Body
                style={{
                  marginTop: t.spacing['5'],
                  fontSize: 40,
                  lineHeight: 46,
                  fontWeight: '300',
                  color: nutri.text,
                }}
              >
                {macroName}
              </Body>
              <View
                style={[
                  styles.pill,
                  { backgroundColor: nutri.background, marginTop: t.spacing['4'] },
                ]}
              >
                <Body size="sm" weight="medium" style={{ color: nutri.text }}>
                  {pillText}
                </Body>
              </View>
              <View style={[styles.spacer, { justifyContent: 'center' }]}>
                <View style={{ gap: t.spacing['4'] }}>
                  <MacroBar label={tr('weeklyRecap.insight.barActual')} value={insight.actualSharePct} max={max} color={nutri.graphic} t={t} styles={styles} />
                  <MacroBar label={tr('weeklyRecap.insight.barTarget')} value={insight.targetSharePct} max={max} color={t.colors.border.default} t={t} styles={styles} muted />
                </View>
              </View>
            </>
          );
        },
      });
    }

    // 4. アドバイス+豆知識 (選び方。direction='less' = 増やす候補 / 'more' = 置き換え表)
    if (d.boost) {
      const boost = d.boost;
      const adviceLabel = section(tr('weeklyRecap.advice.label'));
      const boostMacroName = tr(`common.macros.${boost.axis}`);
      cards.push({
        bg: 'light',
        render: (t) => (
          <>
            <Overline tone="secondary">{adviceLabel}</Overline>
            <Body size="lg" style={{ marginTop: t.spacing['6'], lineHeight: 26 }}>
              {boost.direction === 'less'
                ? tr('weeklyRecap.advice.leadMore', { macro: boostMacroName })
                : boost.axis === 'carbs'
                  ? tr('weeklyRecap.advice.leadSwapStaple')
                  : tr('weeklyRecap.advice.leadLess', { macro: boostMacroName })}
            </Body>
            <View style={[styles.spacer, { justifyContent: 'center' }]}>
              <View style={{ gap: t.spacing['3'] }}>
                {boost.candidates.map((c) => {
                  const identity = getIdentity(c.identityId);
                  const axisGrams = c.axisGrams ?? identity?.defaultMacro[boost.axis] ?? 0;
                  return (
                    <View
                      key={c.identityId}
                      style={[styles.candidateCard, { backgroundColor: t.colors.surface.raised }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Body weight="medium" style={{ color: t.colors.content.primary }}>
                          {c.label}
                        </Body>
                        {/* 置き換え候補は、先週食べていたもののかわりであることを添える。 */}
                        {c.replaces ? (
                          <Body size="sm" tone="secondary">
                            {tr('weeklyRecap.advice.replaces', { label: c.replaces })}
                          </Body>
                        ) : null}
                      </View>
                      <MacroChip kind={boost.axis} value={axisGrams} size="sm" />
                    </View>
                  );
                })}
              </View>
            </View>
            {renderNote(t, boost.note, tr)}
          </>
        ),
      });
    }
  }

  // 最後. アウトロ (deep)
  cards.push({
    bg: 'deep',
    render: (t) => (
      <>
        <Overline style={{ color: t.tokens.colors.ivory[200], opacity: 0.7 }}>Weekly Recap</Overline>
        <View style={styles.spacer} />
        <Body
          style={{
            color: t.tokens.colors.ivory[50],
            fontSize: 36,
            lineHeight: 48,
            letterSpacing: -0.5,
            fontWeight: '300',
          }}
        >
          {tr('weeklyRecap.outro.lead')}
        </Body>
        <Body size="sm" style={{ color: t.tokens.colors.ivory[100], opacity: 0.75, marginTop: t.spacing['5'] }}>
          {tr('weeklyRecap.outro.nextWeek')}
        </Body>
        <View style={styles.spacer} />
        <ExportButton t={t} styles={styles} tr={tr} weekKey={recap.weekKey} />
        <OutroButton t={t} styles={styles} tr={tr} />
      </>
    ),
  });

  return cards;
}

/** 豆知識ブロック。出典表示は必須 (§10.14 追補-1: 栄養素の働きまで書ける条件が「出典を持ち UI に出すこと」)。 */
function renderNote(t: Theme, fact: WeeklyFoodFact | null, tr: Tr): React.ReactNode {
  if (!fact) return null;
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: t.colors.border.default, paddingTop: t.spacing['4'] }}>
      <Overline tone="tertiary">{tr('weeklyRecap.nutritionNote', { label: fact.identityLabel })}</Overline>
      <Body size="sm" tone="secondary" style={{ marginTop: t.spacing['2'], lineHeight: 22 }}>
        {fact.note.text}
      </Body>
      <Caption tone="tertiary" style={{ marginTop: t.spacing['2'] }}>
        {tr('weeklyRecap.advice.sourcePrefix')}{[fact.note.source, ...(fact.note.alsoSources ?? [])].map((x) => x.label).join(' / ')}
      </Caption>
    </View>
  );
}

/**
 * この週の食事データを書き出す入口 (PRD §6.9)。ふり返りを読んだ直後に、記録を AI などへ渡せるようにする。
 * 押したときだけ書き出し画面へ進み、期間はこの週 (月〜日) に固定される。
 */
function ExportButton({ t, styles, tr, weekKey }: { t: Theme; styles: Styles; tr: Tr; weekKey: string }) {
  const router = useRouter();
  const [y, m, d] = weekKey.split('-').map(Number);
  const end = new Date(y, m - 1, d + 6);
  const to = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/data-export', params: { from: weekKey, to } })}
      style={({ pressed }) => [
        styles.outroBtn,
        {
          borderColor: t.tokens.colors.ivory[100],
          backgroundColor: pressed ? `${t.tokens.colors.ivory[100]}1A` : 'transparent',
          marginBottom: t.spacing['3'],
        },
      ]}
      accessibilityRole="button"
      testID="weekly-recap-export"
    >
      <Body style={{ color: t.tokens.colors.ivory[100] }}>{tr('weeklyRecap.outro.export')}</Body>
    </Pressable>
  );
}

function OutroButton({ t, styles, tr }: { t: Theme; styles: Styles; tr: Tr }) {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/');
      }}
      style={({ pressed }) => [
        styles.outroBtn,
        {
          // このボタンは常に固定の sage[800] 背景 (deep カード、テーマ非依存) の上にある。
          // border.inverse はテーマ相対 (light⇔dark反転) なため、light テーマだと
          // ivory[800](暗色)になりsage800と同化してほぼ見えなかった (CR1.54、2026-08-07指摘)。
          // 同じカードの他要素と同様、固定の ivory[100] を直接使う。
          borderColor: t.tokens.colors.ivory[100],
          // ivory[100] を10%不透明度で。トークン値+αサフィックスで raw rgba を避ける。
          backgroundColor: pressed ? `${t.tokens.colors.ivory[100]}1A` : 'transparent',
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={tr('weeklyRecap.close')}
    >
      <Body style={{ color: t.tokens.colors.ivory[100] }}>{tr('weeklyRecap.close')}</Body>
    </Pressable>
  );
}

function MacroBar({
  label,
  value,
  max,
  color,
  t,
  styles,
  muted,
  unit = '%',
}: {
  label: string;
  value: number;
  unit?: string;
  max: number;
  color: string;
  t: Theme;
  styles: Styles;
  muted?: boolean;
}) {
  const pct = Math.max(4, Math.round((value / max) * 100));
  return (
    <View>
      <View style={styles.barCaptionRow}>
        <Body size="sm" tone="secondary">{label}</Body>
        <Body weight="regular" style={{ fontSize: 17, color: muted ? t.colors.content.secondary : t.colors.content.primary }}>
          {unit === '%' ? `${value}%` : `${value.toLocaleString('ja-JP')} ${unit}`}
        </Body>
      </View>
      <View style={[styles.track, { backgroundColor: t.colors.surface.sunken, marginTop: t.spacing['1'] }]}>
        <View style={[styles.trackFill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

/**
 * WeeklyStatsView (components/WeeklyStatsView.tsx) と同じ描画ルールを踏襲:
 *   - バー幅 = スロット幅 × 0.55、角丸 radius.xs
 *   - 色は kcal/当日目標比 の3段階 (within/mildExceed/severeExceed、nutrition.calorie.*)
 *   - 目標線は日ごとの値を結ぶ Polyline (運動による当日拡大を反映)、破線+点
 *   - 未記録日はバー無し (h=0)、ラベルのみ残す — 「0kcal」に見せない
 */
function DailyKcalChart({ recap, t }: { recap: WeeklyRecap; t: Theme }) {
  const W = 320;
  const H = 150;
  const PT = 10;
  const PB = 26;
  const pad = 4;
  const inner = H - PT - PB;
  const slot = (W - pad * 2) / 7;
  const bw = slot * 0.55;
  const maxVal = Math.max(1, ...recap.days.map((d) => d.targetKcal), ...recap.days.map((d) => d.kcal)) * 1.1;

  const barColor = (kcal: number, dayTarget: number) => {
    if (kcal <= 0) return t.colors.nutrition.calorie.track;
    if (dayTarget <= 0) return t.colors.nutrition.calorie.within.graphic;
    const ratio = kcal / dayTarget;
    return t.colors.nutrition.calorie[calorieBudgetLevel(ratio)].graphic;
  };

  const hasTarget = recap.days.some((d) => d.targetKcal > 0);
  const targetPoints = recap.days.map((d, i) => ({
    x: pad + i * slot + slot / 2,
    y: PT + inner * (1 - d.targetKcal / maxVal),
  }));

  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
      {recap.days.map((d, i) => {
        const cx = pad + i * slot + slot / 2;
        const x = cx - bw / 2;
        const h = Math.max(0, (d.kcal / maxVal) * inner);
        const y = PT + inner - h;
        const dateNum = new Date(d.dateKey + 'T00:00:00').getDate();
        return (
          <React.Fragment key={d.dateKey}>
            <Rect
              x={x}
              y={y}
              width={bw}
              height={h}
              rx={radius.xs}
              fill={barColor(d.kcal, d.targetKcal)}
              opacity={d.kcal > 0 ? 0.55 : 1}
            />
            <SvgText x={cx} y={H - 16} fontSize={10} fill={t.colors.content.secondary} textAnchor="middle">
              {d.weekdayLabel}
            </SvgText>
            <SvgText x={cx} y={H - 5} fontSize={10} fontWeight="600" fill={t.colors.content.primary} textAnchor="middle">
              {dateNum}
            </SvgText>
          </React.Fragment>
        );
      })}
      {hasTarget ? (
        <>
          <Polyline
            points={targetPoints.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={t.colors.content.secondary}
            strokeDasharray="4 4"
            strokeWidth={1.5}
          />
          {targetPoints.map((p, i) => (
            <Circle key={i} cx={p.x} cy={p.y} r={2.5} fill={t.colors.content.secondary} />
          ))}
        </>
      ) : null}
    </Svg>
  );
}

function heroTextStyle(t: Theme, size: number) {
  return {
    fontSize: size,
    lineHeight: size * 1.02,
    fontWeight: '300' as const,
    letterSpacing: -size * 0.02,
    color: t.colors.content.primary,
  };
}
function heroUnitStyle(t: Theme) {
  // 18px は細字にしない (HIG: 小さめの文字に Light は避ける)。大きい数値 (hero) だけ細字
  return { fontSize: 18, fontWeight: '400' as const, color: t.colors.content.secondary };
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    root: { flex: 1 },
    safe: { flex: 1 },
    // chrome は SafeAreaView の通常フローに置き、上端の余白は SafeAreaView の実測インセットに任せる。
    // absolute + useSafeAreaInsets().top で置くと、iOS のページシート (presentation: 'modal') 内でも
    // ルートの値 (端末の上部安全領域 ~62pt) が足されて chrome が下にずれ、カード見出しに重なっていた。
    // シート内では上部インセットが 0 になりシートの角丸に近づくため、上余白は spacing.4 とする。
    chrome: { paddingHorizontal: t.spacing['5'], paddingTop: t.spacing['4'], zIndex: 30 },
    chromeRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing['2'] },
    chromeMain: { flex: 1 },
    ticks: { flexDirection: 'row', gap: t.spacing['1'] },
    tick: { flex: 1, height: 2.5, borderRadius: radius.full },
    weekLabel: { marginTop: t.spacing['3'], letterSpacing: 1.2, textTransform: 'uppercase', opacity: 0.6, fontSize: t.typography.fontSize.xs },
    zones: { ...StyleSheet.absoluteFill, flexDirection: 'row', zIndex: 25 },
    // ロゴ (3×3ドット・8割の主張) を deep カードの背景に薄く配置。表紙/アウトロ限定。
    logoWatermark: { position: 'absolute', bottom: -10, right: -30, opacity: 0.07, zIndex: 5 },
    zonePrev: { width: '35%', height: '100%' },
    zoneNext: { width: '65%', height: '100%' },
    // paddingTop は chrome (paddingTop 16 + IconButton md 36 = 52) の下の間隔。旧 absolute 配置時の
    // 見出し位置 (安全領域から 64 = spacing.16) と同じになる。
    cardBody: { flex: 1, paddingHorizontal: t.spacing['6'], paddingTop: t.spacing['3'], paddingBottom: t.spacing['8'], zIndex: 20 },
    spacer: { flex: 1 },
    heroRow: { flexDirection: 'row', alignItems: 'flex-end' },
    pill: { alignSelf: 'flex-start', borderRadius: radius.full, paddingVertical: t.spacing['2'], paddingHorizontal: t.spacing['4'] },
    track: { height: 10, borderRadius: radius.full, overflow: 'hidden' },
    trackFill: { height: '100%', borderRadius: radius.full },
    barCaptionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    candidateCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: t.spacing['3'],
      borderRadius: radius.lg,
      paddingVertical: t.spacing['4'],
      paddingHorizontal: t.spacing['4'],
    },
    outroBtn: { borderWidth: 1, borderRadius: radius.full, paddingVertical: t.spacing['4'], alignItems: 'center' },
  });
}
type Styles = ReturnType<typeof makeStyles>;
