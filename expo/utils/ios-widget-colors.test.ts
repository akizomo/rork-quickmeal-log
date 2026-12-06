/**
 * iOS ウィジェット (Swift) の色は design-system のトークンを手で写している。
 * トークンだけ変わってウィジェットが古い色のまま、を防ぐ。
 */
import { darkColors } from '@/design-system/tokens/semantic/dark';
import { lightColors } from '@/design-system/tokens/semantic/light';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { COLORS } = require('../targets/widget/expo-target.config.js') as {
  COLORS: Record<string, { token: string; light: string; dark: string }>;
};

const lookup = (root: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], root);

describe('iOS ウィジェットの色', () => {
  it.each(Object.entries(COLORS))('%s はトークンと同じ値', (_name, c) => {
    expect(String(lookup(lightColors, c.token)).toUpperCase()).toBe(c.light.toUpperCase());
    expect(String(lookup(darkColors, c.token)).toUpperCase()).toBe(c.dark.toUpperCase());
  });
});
