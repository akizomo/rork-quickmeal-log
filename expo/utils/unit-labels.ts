/**
 * Single source of truth for AmountUnit display labels by locale.
 *
 * Previously duplicated in: log-display.ts, amount-edit.ts, IdentityLogSheet.tsx
 * Any new locale or unit must be added here only.
 */

import type { AppLocale } from '@/types/locale';
import type { AmountUnit } from '@/types/identity';

export const UNIT_LABELS: Record<AppLocale, Record<AmountUnit, string>> = {
  ja: {
    g: 'g',
    ml: 'ml',
    piece: '個',
    serving: '人前',
    percent: '%',
    plate: '皿',
    slice: '切',
    cut: '切れ',
  },
  'en-US': {
    g: 'g',
    ml: 'ml',
    piece: 'pieces',
    serving: 'servings',
    percent: '%',
    plate: 'plates',
    slice: 'slices',
    cut: 'pieces',
  },
};

/** 英語で「1」のときの単数形。日本語には単複が無い。 */
const EN_SINGULAR: Partial<Record<AmountUnit, string>> = {
  piece: 'piece',
  serving: 'serving',
  plate: 'plate',
  slice: 'slice',
  cut: 'piece',
};

/** 単位の名前。value を渡すと英語は単数・複数を出し分ける (1 piece / 2 pieces)。 */
export function getUnitLabel(unit: AmountUnit, locale: AppLocale, value?: number): string {
  if (locale === 'en-US' && value === 1 && EN_SINGULAR[unit]) return EN_SINGULAR[unit]!;
  return UNIT_LABELS[locale][unit] ?? unit;
}

/** 数字と単位をつなぐ。英語の数える単位は空ける (「2 pieces」)。g / ml / % と日本語は詰める。 */
export function joinAmount(amount: string | number, suffix: string, unit: AmountUnit, locale: AppLocale): string {
  return locale === 'en-US' && EN_SINGULAR[unit] ? `${amount} ${suffix}` : `${amount}${suffix}`;
}
