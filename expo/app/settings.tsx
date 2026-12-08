import { Stack, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import React from 'react';
import { Alert, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '@/hooks/useT';

import { SettingsDivider, SettingsLinkRow, SettingsListCard, SettingsSectionLabel } from '@/design-system';
import { Body, Icon, Label, Switch, useTheme } from '@/design-system';
import { useAppState } from '@/providers/app-state-provider';
import { PAYWALL_SKIP_ENABLED } from '@/constants/iap';
import { useLocale } from '@/hooks/useLocale';
import { useUnitSystem } from '@/hooks/useUnitSystem';
import { widgetRequestPin } from '@/utils/widget-bridge';
import { FEEDBACK_FORM_URL, PLAY_STORE_URLS } from '@/utils/feedback';

const THEME_OPTION_KEYS: ('system' | 'light' | 'dark')[] = ['system', 'light', 'dark'];
const LANGUAGE_OPTIONS: { key: 'ja' | 'en-US'; label: string }[] = [
  { key: 'ja', label: '日本語' }, // i18n-ignore: language option always shown in its own language
  { key: 'en-US', label: 'English (US)' },
];
// 国(住んでいる場所)ではなく「どの食事データを使うか」を選ぶ項目。
// 選択肢は料理の種類で名付け、中身(料理・一人前の量)を補足に書く。
const REGION_OPTIONS: { key: 'ja' | 'en-US'; labelKey: string; subKey: string }[] = [
  { key: 'ja', labelKey: 'settings.region.ja', subKey: 'settings.region.jaSub' },
  { key: 'en-US', labelKey: 'settings.region.enUS', subKey: 'settings.region.enUSSub' },
];

export default function SettingsRoute() {
  const router = useRouter();
  const theme = useTheme();
  const t = useT();
  const { settings, updateSettingsValues, resetOnboarding } = useAppState();
  const { uiLanguage, foodRegion, setUiLanguage, setFoodRegion } = useLocale();
  const { unitSystem, setUnitSystem } = useUnitSystem();

  const THEME_OPTIONS = THEME_OPTION_KEYS.map((key) => ({
    key,
    label: t(`settings.theme.${key}`),
  }));

  const missCount = settings.diagnostics?.searchMisses.length ?? 0;

  // 不具合・要望: 匿名の Notion フォームをアプリ内ブラウザで開く。開けなければ外部ブラウザへ
  const openFeedbackForm = async () => {
    try {
      await WebBrowser.openBrowserAsync(FEEDBACK_FORM_URL);
    } catch {
      void Linking.openURL(FEEDBACK_FORM_URL).catch(() => {});
    }
  };
  // ストアで評価: ストアアプリ → ブラウザの順。自動でお願いを出すことはしない (押したときだけ)
  const openStoreReview = async () => {
    for (const url of PLAY_STORE_URLS) {
      try {
        await Linking.openURL(url);
        return;
      } catch {
        // 次の URL を試す
      }
    }
  };

  const confirmReset = () => {
    Alert.alert(
      t('settings.data.resetTitle'),
      t('settings.data.resetMessage'),
      [
        { text: t('settings.data.resetCancel'), style: 'cancel' },
        {
          text: t('settings.data.resetConfirm'),
          style: 'destructive',
          onPress: () => {
            resetOnboarding();
            router.replace('/intro');
          },
        },
      ]
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: t('nav.settings'),
          headerStyle: { backgroundColor: theme.colors.surface.default },
          headerTintColor: theme.colors.content.primary,
          headerShadowVisible: false,
        }}
      />
      <View style={[styles.page, { backgroundColor: theme.colors.surface.default }]}>
        <SafeAreaView edges={['bottom']} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.scroll} testID="settings-screen">

            {/* §テーマ */}
            <View style={styles.section}>
              <SettingsSectionLabel>{t('settings.theme.title')}</SettingsSectionLabel>
              <SettingsListCard>
                {THEME_OPTIONS.map((option, i) => {
                  const selected = (settings.themePreference ?? 'system') === option.key;
                  return (
                    <React.Fragment key={option.key}>
                      {i > 0 ? <SettingsDivider /> : null}
                      <SettingsLinkRow
                        label={option.label}
                        showChevron={false}
                        onPress={() => updateSettingsValues({ themePreference: option.key })}
                        trailing={
                          selected ? <Icon name="check" size={18} color={theme.colors.action.text.default} /> : null
                        }
                        testID={`settings-theme-option-${option.key}`}
                      />
                    </React.Fragment>
                  );
                })}
              </SettingsListCard>
            </View>

            {/* §言語 / Language */}
            <View style={styles.section}>
              {/* 言語が分からなくても見つけられるよう英語を併記する。見出し自体が英語のときは重ねない */}
              <SettingsSectionLabel>
                {t('settings.language.title') === 'Language' ? 'Language' : `${t('settings.language.title')} / Language`}
              </SettingsSectionLabel>
              <SettingsListCard>
                {LANGUAGE_OPTIONS.map((option, i) => {
                  const selected = uiLanguage === option.key;
                  return (
                    <React.Fragment key={option.key}>
                      {i > 0 ? <SettingsDivider /> : null}
                      <SettingsLinkRow
                        label={option.label}
                        showChevron={false}
                        onPress={() => setUiLanguage(option.key)}
                        trailing={
                          selected ? <Icon name="check" size={18} color={theme.colors.action.text.default} /> : null
                        }
                        testID={`settings-language-option-${option.key}`}
                      />
                    </React.Fragment>
                  );
                })}
              </SettingsListCard>
            </View>

            {/* §食事データ / Food List */}
            <View style={styles.section}>
              <SettingsSectionLabel>{t('settings.region.title')}</SettingsSectionLabel>
              <SettingsListCard>
                {REGION_OPTIONS.map((option, i) => {
                  const selected = foodRegion === option.key;
                  return (
                    <React.Fragment key={option.key}>
                      {i > 0 ? <SettingsDivider /> : null}
                      <SettingsLinkRow
                        label={t(option.labelKey)}
                        sub={t(option.subKey)}
                        showChevron={false}
                        onPress={() => setFoodRegion(option.key)}
                        trailing={
                          selected ? <Icon name="check" size={18} color={theme.colors.action.text.default} /> : null
                        }
                        testID={`settings-region-option-${option.key}`}
                      />
                    </React.Fragment>
                  );
                })}
              </SettingsListCard>
            </View>

            {/* §単位系 */}
            <View style={styles.section}>
              <SettingsSectionLabel>{t('settings.unitSystem.title')}</SettingsSectionLabel>
              <SettingsListCard>
                {(['metric', 'imperial'] as const).map((key, i) => (
                  <React.Fragment key={key}>
                    {i > 0 ? <SettingsDivider /> : null}
                    <SettingsLinkRow
                      label={t(`settings.unitSystem.${key}`)}
                      showChevron={false}
                      onPress={() => setUnitSystem(key)}
                      trailing={
                        unitSystem === key
                          ? <Icon name="check" size={18} color={theme.colors.action.text.default} />
                          : null
                      }
                      testID={`settings-unit-option-${key}`}
                    />
                  </React.Fragment>
                ))}
              </SettingsListCard>
            </View>

            {/* §ハプティクス */}
            <View style={styles.section}>
              <SettingsSectionLabel>{t('settings.haptics.title')}</SettingsSectionLabel>
              <SettingsListCard>
                <SettingsLinkRow
                  label={t('settings.haptics.label')}
                  showChevron={false}
                  trailing={
                    <Switch
                      value={settings.hapticsEnabled}
                      onValueChange={(value) => updateSettingsValues({ hapticsEnabled: value })}
                      testID="settings-haptics-switch"
                    />
                  }
                />
              </SettingsListCard>
            </View>

            {/* §使われ方 — 匿名の利用状況 (docs/ANALYTICS.md)。既定オン、ここでいつでも止められる */}
            <View style={styles.section}>
              <SettingsSectionLabel>{t('settings.analytics.title')}</SettingsSectionLabel>
              <SettingsListCard>
                <SettingsLinkRow
                  label={t('settings.analytics.label')}
                  sub={t('settings.analytics.sub')}
                  showChevron={false}
                  trailing={
                    <Switch
                      value={settings.analyticsEnabled !== false}
                      onValueChange={(value) => updateSettingsValues({ analyticsEnabled: value })}
                      testID="settings-analytics-switch"
                    />
                  }
                />
              </SettingsListCard>
            </View>

            {/* §データ */}
            <View style={styles.section}>
              <SettingsSectionLabel>{t('settings.data.title')}</SettingsSectionLabel>
              <SettingsListCard>
                <View style={{ paddingVertical: 8, gap: 8 }}>
                  <Label>{t('settings.data.aboutLabel')}</Label>
                  <Body size="sm" tone="secondary">{t('settings.data.body1')}</Body>
                  <Body size="sm" tone="secondary">{t('settings.data.body2')}</Body>
                </View>
                <SettingsDivider />
                <SettingsLinkRow
                  label={t('settings.data.exportLabel')}
                  sub={t('settings.data.exportSub')}
                  onPress={() => router.push('/data-export')}
                  testID="settings-link-data-export"
                />
                <SettingsDivider />
                <SettingsLinkRow
                  label={t('settings.data.resetLabel')}
                  destructive
                  showChevron={false}
                  onPress={confirmReset}
                  testID="settings-reset-data"
                />
              </SettingsListCard>
            </View>

            {/* §ウィジェット。Android = OS の追加ダイアログ / iOS 17+ = 置き方の手順 (アプリから置く API が無い。PRD §6.11) */}
            {Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 17 && (
              <View style={styles.section}>
                <SettingsSectionLabel>{t('settings.widget.title')}</SettingsSectionLabel>
                <SettingsListCard>
                  <SettingsLinkRow
                    label={t('settings.widget.guideLabel')}
                    onPress={() => router.push('/widget-guide')}
                    testID="settings-link-widget-guide"
                  />
                </SettingsListCard>
              </View>
            )}
            {Platform.OS === 'android' && (
              <View style={styles.section}>
                <SettingsSectionLabel>{t('settings.widget.title')}</SettingsSectionLabel>
                <SettingsListCard>
                  <SettingsLinkRow
                    label={t('settings.widget.addLabel')}
                    showChevron={false}
                    onPress={() => { void widgetRequestPin(); }}
                  />
                </SettingsListCard>
              </View>
            )}

            {/* §フィードバック — ユーザーが自分で送るもの (PRD §6.8) */}
            <View style={styles.section}>
              <SettingsSectionLabel>{t('settings.feedback.title')}</SettingsSectionLabel>
              <SettingsListCard>
                <SettingsLinkRow
                  label={t('settings.feedback.searchMisses')}
                  sub={missCount > 0 ? t('settings.feedback.searchMissesCount', { count: missCount }) : undefined}
                  onPress={() => router.push('/search-misses')}
                  testID="settings-link-search-misses"
                />
                <SettingsDivider />
                <SettingsLinkRow
                  label={t('settings.feedback.form')}
                  sub={t('settings.feedback.formSub')}
                  onPress={() => { void openFeedbackForm(); }}
                  testID="settings-feedback-form"
                />
                {Platform.OS === 'android' && (
                  <>
                    <SettingsDivider />
                    <SettingsLinkRow
                      label={t('settings.feedback.review')}
                      onPress={() => { void openStoreReview(); }}
                      testID="settings-feedback-review"
                    />
                  </>
                )}
              </SettingsListCard>
            </View>

            {/* テストビルド限定 (testflight / preview / dev)。SHEET_MIGRATION.md Phase 0 スパイク */}
            {PAYWALL_SKIP_ENABLED ? (
              <View style={styles.section}>
                <SettingsSectionLabel>開発者向け {/* i18n-ignore: test-build only */}</SettingsSectionLabel>
                <SettingsListCard>
                  <SettingsLinkRow
                    label="Sheet spike" // i18n-ignore: test-build only
                    onPress={() => router.push('/spike')}
                    testID="settings-link-spike"
                  />
                </SettingsListCard>
              </View>
            ) : null}

            {/* §情報 */}
            <View style={styles.section}>
              <SettingsSectionLabel>{t('settings.info.title')}</SettingsSectionLabel>
              <SettingsListCard>
                <SettingsLinkRow
                  label={t('settings.info.aboutApp')}
                  onPress={() => router.push('/about')}
                  testID="settings-link-about"
                />
                <SettingsDivider />
                <SettingsLinkRow
                  label={t('settings.info.sources')}
                  onPress={() => router.push('/sources')}
                  testID="settings-link-sources"
                />
              </SettingsListCard>
            </View>

          </ScrollView>
        </SafeAreaView>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  scroll: { padding: 20, gap: 24, paddingBottom: 40 },
  section: { gap: 8 },
});
