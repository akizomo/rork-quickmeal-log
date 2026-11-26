/** 横バーの塗り。割合が変わると、バネで伸び縮みする。 */
import React, { useEffect } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { physicalSpring } from '@/design-system/tokens/primitives/motion-physics';

export function SpringFill({ fraction, style }: { fraction: number; style?: StyleProp<ViewStyle> }) {
  const value = useSharedValue(fraction);
  useEffect(() => {
    value.set(withSpring(fraction, { ...physicalSpring.settle, reduceMotion: ReduceMotion.System }));
  }, [fraction, value]);
  const animated = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, value.get())) * 100}%` }));
  return <Animated.View style={[{ height: '100%' }, style, animated]} />;
}
