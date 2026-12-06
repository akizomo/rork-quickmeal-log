/**
 * iOS ホーム画面ウィジェット (WidgetKit) のターゲット定義。@bacons/apple-targets が prebuild 時に Xcode ターゲットを作る。
 *
 * 色は design-system の semantic token を写したもの (Swift から TS のトークンは読めないため)。
 * 値がずれないよう `utils/ios-widget-colors.test.ts` がトークンと突き合わせる。トークンを変えたらここも直す。
 *
 * 操作できるウィジェット (Button + App Intent) は iOS 17 から。アプリ本体の対応 OS は変えず、
 * iOS 16 ではウィジェットが一覧に出ないだけにする。
 */

/** @type {Record<string, { light: string; dark: string; token: string }>} */
const COLORS = {
  // 地とキー (レイヤーモデル: 地 = default / キー = raised)
  widgetSurface: { token: 'surface.default', light: '#F6F3EC', dark: '#1D1913' },
  widgetRaised: { token: 'surface.raised', light: '#FFFDF7', dark: '#242019' },
  widgetPrimary: { token: 'content.primary', light: '#1C1C1A', dark: '#D8D8D4' },
  widgetSecondary: { token: 'content.secondary', light: '#6E776E', dark: '#9FA09A' },
  // 目標の刻み (ホームの水の右端の刻みと同じ)
  widgetAction: { token: 'action.primary.default', light: '#355E52', dark: '#9AB594' },
  // 水 (ホームと同じ3段階: 110% まで / 130% まで / それより上)
  waterWithin: { token: 'nutrition.calorie.within.background', light: '#D6E8D2', dark: '#1F391D' },
  waterWithinLine: { token: 'nutrition.calorie.within.graphic', light: '#6D9F65', dark: '#6D9F65' },
  waterMild: { token: 'nutrition.calorie.mildExceed.background', light: '#FAE6B8', dark: '#452D07' },
  waterMildLine: { token: 'nutrition.calorie.mildExceed.graphic', light: '#D89A27', dark: '#D89A27' },
  waterSevere: { token: 'nutrition.calorie.severeExceed.background', light: '#F2D6D1', dark: '#3A1110' },
  waterSevereLine: { token: 'nutrition.calorie.severeExceed.graphic', light: '#A8645E', dark: '#A8645E' },
  // PFC の細いバー
  proteinBar: { token: 'nutrition.protein.graphic', light: '#C75A3E', dark: '#C75A3E' },
  proteinTrack: { token: 'nutrition.protein.background', light: '#F5D3C5', dark: '#41150B' },
  fatBar: { token: 'nutrition.fat.graphic', light: '#AB5B1C', dark: '#AB5B1C' },
  fatTrack: { token: 'nutrition.fat.background', light: '#F0D0AB', dark: '#321404' },
  carbsBar: { token: 'nutrition.carbs.graphic', light: '#3EAF97', dark: '#3EAF97' },
  carbsTrack: { token: 'nutrition.carbs.background', light: '#C5EFE2', dark: '#113B34' },
};

module.exports = {
  type: 'widget',
  name: 'HachibuWidget',
  displayName: 'Hachibu',
  bundleIdentifier: '.widget',
  deploymentTarget: '17.0',
  frameworks: ['SwiftUI', 'WidgetKit', 'AppIntents'],
  entitlements: {
    'com.apple.security.application-groups': ['group.app.akizony.hachibu'],
  },
  colors: Object.fromEntries(
    Object.entries(COLORS).map(([name, c]) => [name, { light: c.light, dark: c.dark }]),
  ),
  COLORS,
};
