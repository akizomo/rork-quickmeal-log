import type { AppSettings } from '@/types/nutrition';

/** expo-localization の `getLocales()[0]` のうち、初期値の決定に使う項目。 */
export interface DeviceLocale {
  languageCode?: string | null;
  regionCode?: string | null;
  measurementSystem?: string | null;
}

export type LocaleDefaults = Required<Pick<AppSettings, 'uiLanguage' | 'foodRegion' | 'unitSystem'>>;

export function resolveLocaleDefaults(
  raw: Partial<AppSettings> | undefined,
  deviceLocale: DeviceLocale | undefined,
): LocaleDefaults {
  // 既存ユーザー: uiLanguage/foodRegion が既に設定済み
  if (raw?.uiLanguage && raw?.foodRegion) {
    const unitSystem = raw.unitSystem ?? (raw.uiLanguage === 'en-US' ? 'imperial' : 'metric');
    return { uiLanguage: raw.uiLanguage, foodRegion: raw.foodRegion, unitSystem };
  }
  // 旧 locale フィールドからの移行 (既存ユーザー)
  if (raw?.locale) {
    const unitSystem = raw.unitSystem ?? (raw.locale === 'en-US' ? 'imperial' : 'metric');
    return { uiLanguage: raw.locale, foodRegion: raw.locale, unitSystem };
  }
  // 新規ユーザー: デバイスのロケールから初期値を決定
  const uiLanguage = deviceLocale?.languageCode === 'ja' ? 'ja' : 'en-US';
  const foodRegion = deviceLocale?.regionCode === 'JP' ? 'ja' : 'en-US';
  const unitSystem = deviceLocale?.measurementSystem === 'us' ? 'imperial' : 'metric';
  return { uiLanguage, foodRegion, unitSystem };
}

/**
 * 新規インストール (保存データなし) の設定。
 * 言語・食品地域・単位は端末のロケールで決める (初回起動と2回目以降で表示が変わらないように)。
 * 保存済みの記録が無いので、これまでの移行は「適用済み」として始める。
 * 印を付けないと、新しい DB 仕様で記録した値が、次回起動で旧仕様として二重に換算される。
 */
export function freshInstallSettings(
  defaults: AppSettings,
  deviceLocale: DeviceLocale | undefined,
  migrationIds: string[],
): AppSettings {
  return {
    ...defaults,
    ...resolveLocaleDefaults(undefined, deviceLocale),
    appliedMigrations: migrationIds,
  };
}
