/** 数値が変わったとき、前の値から数えながら移る (記録・取り消しで「どれだけ動いたか」が見える)。 */
import { useEffect, useRef, useState } from 'react';

import { duration } from '@/design-system/tokens/primitives/motion';
import { useReduceMotion } from '@/hooks/useReduceMotion';

export function useCountUp(value: number, ms: number = duration.xlong): number {
  const reduceMotion = useReduceMotion();
  const [shown, setShown] = useState(value);
  const current = useRef(value);

  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    let frame = 0;
    const start = Date.now();
    const tick = () => {
      const p = reduceMotion ? 1 : Math.min(1, (Date.now() - start) / ms);
      const next = from + (value - from) * (1 - Math.pow(1 - p, 3));
      current.current = p === 1 ? value : next;
      setShown(current.current);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, ms, reduceMotion]);

  return Math.round(shown);
}
