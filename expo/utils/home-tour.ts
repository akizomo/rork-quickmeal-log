/**
 * 初回のホームの操作案内 (タップ / 長押し) が指すキー。PRD §6.5.2。
 * QuickLogSection が食材タブの先頭のキーを差し込み、HomeTour が位置を測る。
 */
import type React from 'react';
import type { View } from 'react-native';

export const homeTourTargetRef: { current: React.ComponentRef<typeof View> | null } = { current: null };
