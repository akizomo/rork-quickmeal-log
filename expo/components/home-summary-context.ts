/** ホームの数値まわりが「どこにあるか」を HomeScreen に伝え、ログを開いている間は本物を隠すための文脈 */
import { createContext, type RefObject } from 'react';
import type { Animated, View } from 'react-native';

export const HomeSummaryContext = createContext<{
  originalOpacity: Animated.AnimatedInterpolation<number> | number;
  /** 収支の式のページを開く (「のこり」を押したとき) */
  openBalance: () => void;
  /**
   * 位置を測る基準 (ログを開くと押し出されるホームの根)。画面座標ではなくこれに対する位置で測るので、
   * 動いている途中に測っても「閉じているときの位置」になる
   */
  rootRef: RefObject<React.ComponentRef<typeof View> | null>;
  /** その日の数値まわりの位置と高さ */
  report: (dateKey: string, y: number, height: number) => void;
}>({ originalOpacity: 1, openBalance: () => undefined, rootRef: { current: null }, report: () => undefined });
