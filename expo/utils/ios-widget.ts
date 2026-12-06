/**
 * ios-widget.ts
 *
 * iOS ホーム画面ウィジェット (WidgetKit, `targets/widget/`) ↔ アプリの受け渡し。
 * Android 版 (`widget-bridge.ts`) と同じ「ダムウィジェット + pending queue」:
 *   - アプリ → ウィジェット: 今日の摂取・目標・PFC と9つのキーを App Group に書き、タイムラインを読み直させる
 *   - ウィジェット → アプリ: キーを押した記録が App Group の待ち行列に積まれる。前面に来たときに取り出して空にする
 * iOS 以外では何もしない。
 */
import { Platform } from 'react-native';

import type { AppLocale } from '@/types/locale';
import type { IosWidgetKey, IosWidgetMacro } from '@/utils/ios-widget-keys';

export { toWidgetMacro } from '@/utils/ios-widget-keys';

/** `targets/widget/expo-target.config.js` と `WidgetStore.swift` と同じ値 */
export const IOS_WIDGET_APP_GROUP = 'group.app.akizony.hachibu';
const STATE_KEY = 'widgetState';
const PENDING_KEY = 'widgetPending';
const WIDGET_KIND = 'HachibuDayWidget';

export type IosWidgetState = {
  v: 1;
  dateKey: string;
  consumed: IosWidgetMacro;
  target: IosWidgetMacro;
  lang: AppLocale;
  /** お気に入り (ピン留め → 自動 → 足りなければ食材) */
  keys: IosWidgetKey[];
  /** 食材9ボタン。ウィジェットの設定で「食材」を選んだときに使う */
  keysIngredient: IosWidgetKey[];
};

export type IosWidgetPendingEntry = {
  id: string;
  name: string;
  emoji: string;
  macro: IosWidgetMacro;
  /** ミリ秒 */
  timestamp: number;
  dateKey: string;
};

type Storage = {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
};

let storage: Storage | null | undefined;
let reload: ((kind: string) => void) | undefined;

function getStorage(): Storage | null {
  if (storage !== undefined) return storage;
  storage = null;
  if (Platform.OS !== 'ios') return storage;
  try {
    // iOS 以外で native module を探しに行かないよう、ここで読み込む
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ExtensionStorage } = require('@bacons/apple-targets') as typeof import('@bacons/apple-targets');
    storage = new ExtensionStorage(IOS_WIDGET_APP_GROUP) as unknown as Storage;
    reload = (kind) => ExtensionStorage.reloadWidget(kind);
  } catch {
    storage = null;
  }
  return storage;
}

let lastWritten: string | null = null;

/** 今日の値とキーを書き、ウィジェットを描き直させる。同じ中身なら書かない (描き直しの回数には上限がある) */
export function iosWidgetSyncState(state: IosWidgetState): void {
  const s = getStorage();
  if (!s) return;
  const json = JSON.stringify(state);
  if (json === lastWritten) return;
  try {
    s.set(STATE_KEY, json);
    lastWritten = json;
    reload?.(WIDGET_KIND);
  } catch {
    // ignore
  }
}

/** 待ち行列を取り出して空にする。取り出したら、ウィジェットの「取り消す」は出なくなる */
export function iosWidgetDrainPending(): IosWidgetPendingEntry[] {
  const s = getStorage();
  if (!s) return [];
  try {
    const raw = s.get(PENDING_KEY);
    if (!raw) return [];
    s.remove(PENDING_KEY);
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as IosWidgetPendingEntry[]) : [];
  } catch {
    return [];
  }
}
