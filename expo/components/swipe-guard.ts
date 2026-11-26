/**
 * 指が流れたら、離したときにタップとして扱わないための共通の判定。
 * スワイプ (日送り・タブ・ログのページ) の指が、下にあるボタンを押してしまうのを防ぐ。
 */
import { createContext, useCallback, useMemo, useRef, type RefObject } from 'react';
import type { GestureResponderEvent } from 'react-native';

/** これ以上指が動いたら、タップ・長押しではなくスワイプとみなす (面が動き出す距離より小さくする) */
const TAP_SLOP_PX = 8;

/** いまの指の動きがスワイプかどうか */
export const SwipedContext = createContext<RefObject<boolean>>({ current: false });

/** handlers を、指の動きを見たい View に渡す */
export function useSwipeGuard() {
  const swiped = useRef(false);
  const start = useRef({ x: 0, y: 0 });
  const onTouchStart = useCallback((e: GestureResponderEvent) => {
    start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    swiped.current = false;
  }, []);
  const onTouchMove = useCallback((e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    if (Math.hypot(pageX - start.current.x, pageY - start.current.y) > TAP_SLOP_PX) swiped.current = true;
  }, []);
  const handlers = useMemo(() => ({ onTouchStart, onTouchMove }), [onTouchStart, onTouchMove]);
  return { swiped, handlers };
}
