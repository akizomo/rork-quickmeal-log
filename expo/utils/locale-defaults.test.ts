import { freshInstallSettings, resolveLocaleDefaults } from './locale-defaults';
import { defaultSettings } from '@/constants/nutrition-data';

const enUS = { languageCode: 'en', regionCode: 'US', measurementSystem: 'us' };
const enJP = { languageCode: 'en', regionCode: 'JP', measurementSystem: 'metric' };
const jaJP = { languageCode: 'ja', regionCode: 'JP', measurementSystem: 'metric' };

describe('freshInstallSettings', () => {
  it.each([
    ['en-US 端末', enUS, { uiLanguage: 'en-US', foodRegion: 'en-US', unitSystem: 'imperial' }],
    ['en-JP 端末', enJP, { uiLanguage: 'en-US', foodRegion: 'ja', unitSystem: 'metric' }],
    ['ja-JP 端末', jaJP, { uiLanguage: 'ja', foodRegion: 'ja', unitSystem: 'metric' }],
  ])('%s は初回起動から端末のロケールになる', (_, device, expected) => {
    expect(freshInstallSettings(defaultSettings, device, [])).toMatchObject(expected);
  });

  it('これまでの移行はすべて適用済みになる', () => {
    expect(freshInstallSettings(defaultSettings, enUS, ['a', 'b']).appliedMigrations).toEqual(['a', 'b']);
  });

  it('保存して読み直しても言語・地域・単位は変わらない', () => {
    const first = freshInstallSettings(defaultSettings, enJP, []);
    expect(resolveLocaleDefaults(first, jaJP)).toEqual({
      uiLanguage: 'en-US',
      foodRegion: 'ja',
      unitSystem: 'metric',
    });
  });
});

describe('resolveLocaleDefaults', () => {
  it('旧 locale フィールドは端末のロケールより優先する', () => {
    expect(resolveLocaleDefaults({ locale: 'ja' }, enUS)).toEqual({
      uiLanguage: 'ja',
      foodRegion: 'ja',
      unitSystem: 'metric',
    });
  });
});
