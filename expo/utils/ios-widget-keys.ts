/**
 * iOS ウィジェットの9つのキー。ウィジェットの設定で2種類から選ぶ (どちらも書き出し、ウィジェットが選ぶ):
 *   - `favorites` (お気に入り): ホームの ⭐️ タブと同じ並び (ピン留め → 自動) を先に置き、
 *     9つに足りないぶんは「食材」タブのキー (バケット) で埋める
 *   - `ingredients` (食材): 「食材」タブのキー (バケット) 9つ。ホームの9ボタンと同じ位置・名前
 *
 * - My食品は入れない (待ち行列は Identity かバケットしか記録できない)
 * - 1タップで記録しないバケット (`quickTapDisabled`、「おやつ甘飲」) は `opensApp` のキーにする (押すとアプリが開いて記録シートが出る。ホームと同じ)
 * - 量はホームのタップと同じ標準の量。ここで渡す値は、ウィジェットが押した直後の表示にだけ使う
 */
import { getIdentity } from '@/constants/identity';
import { IDENTITY_EMOJI } from '@/constants/identity/emoji';
import type { IdentityRegistry } from '@/types/identity';
import type { MyFood } from '@/types/my-food';
import type { QuickLogHistoryMap } from '@/types/quick-log';
import { composeFrequentItems, shouldShowFrequentTab } from '@/utils/frequent-pins';

// react-native を読まない (jest で素の node から読める) よう、型と変換はこちらに置く
export type IosWidgetMacro = { kcal: number; p: number; f: number; c: number };

export type IosWidgetKey = {
  /** Identity ID か、バケットキー (取り込み時に先頭の Identity へ解決する) */
  id: string;
  emoji: string;
  name: string;
  /** 標準の量の値。ウィジェットが押した直後の表示を先に進めるためだけに使う */
  macro: IosWidgetMacro;
  /** true = 押すと記録せずアプリを開いて記録シートを出す (1タップで記録しないバケット)。`hachibu://log/<id>` */
  opensApp?: boolean;
};

const round1 = (n: number) => Math.round(n * 10) / 10;
export const toWidgetMacro = (m: { kcal: number; protein: number; fat: number; carbs: number }): IosWidgetMacro => ({
  kcal: Math.round(m.kcal),
  p: round1(m.protein),
  f: round1(m.fat),
  c: round1(m.carbs),
});

export const IOS_WIDGET_KEY_COUNT = 9;

export type IosWidgetKeySource = 'favorites' | 'ingredients';

export function buildIosWidgetKeys(
  source: IosWidgetKeySource,
  history: QuickLogHistoryMap | undefined,
  opts: {
    registry: IdentityRegistry;
    pins?: readonly string[];
    hidden?: readonly string[];
    myFoods?: readonly MyFood[];
    nowISO: string;
  },
): IosWidgetKey[] {
  const keys: IosWidgetKey[] = [];
  const usedIdentityIds = new Set<string>();

  const totalHistoryEntries = Object.values(history ?? {}).reduce((n, list) => n + list.length, 0);
  if (source === 'favorites' && shouldShowFrequentTab(totalHistoryEntries, opts.pins, opts.myFoods)) {
    const { pinned, auto } = composeFrequentItems(history, {
      pins: opts.pins,
      hidden: opts.hidden,
      myFoods: opts.myFoods,
      nowISO: opts.nowISO,
      autoLimit: IOS_WIDGET_KEY_COUNT,
    });
    for (const item of [...pinned, ...auto]) {
      if (keys.length >= IOS_WIDGET_KEY_COUNT) break;
      if (item.kind !== 'identity') continue;
      const identity = getIdentity(item.identityId);
      if (!identity || usedIdentityIds.has(identity.id)) continue;
      const bucket = opts.registry.buckets.find((b) => b.key === identity.primaryHome.bucket);
      usedIdentityIds.add(identity.id);
      keys.push({
        id: identity.id,
        emoji: IDENTITY_EMOJI[identity.id] ?? bucket?.emoji ?? '🍽️',
        name: item.label,
        macro: toWidgetMacro(identity.defaultMacro),
      });
    }
  }

  for (const bucket of opts.registry.buckets) {
    if (keys.length >= IOS_WIDGET_KEY_COUNT) break;
    if (bucket.tab !== 'ingredient') continue;
    const first = opts.registry.byBucket[bucket.key]?.[0];
    if (!first) continue;
    // 1タップで記録しないバケット (「おやつ甘飲」) は、押すとアプリが開く (ホームと同じ)。標準の量が決まらないので値は持たない
    if (bucket.quickTapDisabled || first.quickTapDisabled) {
      keys.push({ id: bucket.key, emoji: bucket.emoji, name: bucket.label, macro: { kcal: 0, p: 0, f: 0, c: 0 }, opensApp: true });
      continue;
    }
    if (usedIdentityIds.has(first.id)) continue;
    usedIdentityIds.add(first.id);
    keys.push({
      id: bucket.key,
      emoji: bucket.emoji,
      // ホームの食材タブのキーと同じ名前
      name: bucket.label,
      macro: toWidgetMacro(first.defaultMacro),
    });
  }

  return keys;
}
