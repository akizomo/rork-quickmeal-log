/**
 * Typography primitive tokens — フォント・サイズ・行間・ウェイト。
 *
 * 設計方針:
 * - 独自スケール (xs/sm/md/lg/xl/2xl/display) で Material (MD Type Scale) と
 *   iOS HIG (Type Style) の両方に意味写像しやすい粒度にする。
 * - Plus Jakarta Sans を primary にし、iOS/Android/Web のフォールバックを用意。
 * - lineHeight は数値 (RN: number = px) で保持。letter spacing は px で保持。
 *
 * iOS HIG Dynamic Type (Large/既定) との対応:
 *   xs=Caption2(11) sm=Footnote(13) md=Subheadline(15) lg=Body/Headline(17)
 *   xl=Title3(20) 3xl=Title1(28) 4xl=LargeTitle(34)
 *   2xl(24) は見出し既定として定着済みのためHIGのTitle2(22)とは意図的に別値。
 *   display(44) はHIGに対応スタイルがない独自のヒーロー用サイズ。
 *
 * 本文域のスケールは 11 / 13 / 15 / 17 の4段 (2026-07-29 決定)。かつて存在した
 * caption1(12) と callout(16) は隣接段との差が1pxしかなく、「12と13のどちらか」を
 * 判断する基準を誰も持てないまま画面ごとにドリフトしていたため、全参照を役割ベースで
 * 寄せた上で削除した。中間サイズを再び足したくなったら、まず役割が足りているかを疑うこと。
 */

export const fontFamily = {
  display:
    'PlusJakartaSans_700Bold, "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  heading:
    'PlusJakartaSans_600SemiBold, "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  body:
    'PlusJakartaSans_400Regular, "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  mono:
    'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
} as const;

export const fontWeight = {
  /** 主役の大きい数字 (numeric) だけに使う */
  light: '300',
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export const fontSize = {
  xs: 11,
  sm: 13,
  md: 15, // body default
  lg: 17, // iOS body default
  xl: 20,
  '2xl': 24,
  '3xl': 28,
  '4xl': 34,
  display: 44,
} as const;

export const lineHeight = {
  xs: 16,
  sm: 20,
  md: 22,
  lg: 24,
  xl: 28,
  '2xl': 32,
  '3xl': 36,
  '4xl': 42,
  display: 52,
} as const;

/**
 * 主役の大きい数字。ホームの「のこり」を基準に、細字で軽く見せる (2026-11-26)。
 *   hero   = 画面の主役 1 つだけ (ホーム / ログ・収支のページ)
 *   large  = カードや画面でいちばん大きい値 (目標カロリー・期間平均・量の入力)
 *   medium = 一段下の大きい値 (体重のカード・運動の合計・量の直接入力)
 *   small  = 並べて比べる値 (内訳・目標の指標)
 * 本文の文字はこれを使わない。画面側は design-system の `Numeric` を使う (太さは変えない)。
 */
export const numeric = {
  hero:  { fontSize: 64, lineHeight: 68, fontWeight: '300', letterSpacing: -2 },
  large: { fontSize: 44, lineHeight: 50, fontWeight: '300', letterSpacing: -1 },
  medium: { fontSize: 34, lineHeight: 40, fontWeight: '300', letterSpacing: -0.8 },
  small: { fontSize: 24, lineHeight: 30, fontWeight: '300', letterSpacing: -0.3 },
} as const;

export type NumericToken = keyof typeof numeric;

export const letterSpacing = {
  tighter: -0.8,
  tight: -0.3,
  normal: 0,
  wide: 0.2,
  wider: 0.6,
} as const;

/**
 * Dynamic Type (OS の文字サイズ設定) に対する拡大の上限。`maxFontSizeMultiplier` に渡す。
 * 上限の値を画面ごとに直書きすると、同じ画面で「上限のある所」と「無い所」の大きさが
 * 倍近く離れる (AX3 は標準の約 2.3 倍)。**直書きせず、必ずこの3段から選ぶ** (2026-12-03)。
 *
 *   dense   1.2  枠が固定の所。9ボタン・タブ・数値の大見出し・進捗バー
 *   chrome  1.4  操作部品。ボタン・フッター・チップ・ヘッダー (Typography の既定)
 *   reading 2.0  スクロールで読む文章 (Body の既定)
 *
 * 標準サイズでは効かない (拡大したときだけ上限になる)。
 */
export const fontScale = {
  dense: 1.2,
  chrome: 1.4,
  reading: 2.0,
} as const;

export type FontScaleToken = keyof typeof fontScale;
export type FontFamilyToken = keyof typeof fontFamily;
export type FontWeightToken = keyof typeof fontWeight;
export type FontSizeToken = keyof typeof fontSize;
