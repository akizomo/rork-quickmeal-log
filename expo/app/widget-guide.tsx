/**
 * iOS ホーム画面ウィジェットの置き方 (PRD §6.11 v1.28)。設定の「ウィジェット」区分から開く formSheet。
 *
 * iOS はアプリからウィジェットを置く API が無い (Android の requestPinWidget に当たるものが無い) ので、
 * 「追加」ボタンではなく手順を見せる。表示専用なので右上は ×。
 * 上の画像は Simulator で中サイズをホーム最上段に置いた実画面を、Xcode 同梱の iPhone 17 Pro の
 * フレーム素材に重ねて上 1/3 で切ったもの。アプリの言語に合わせて日本語版 / 英語版を出し分ける。
 */
import React from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Body, Label, SheetScreen, useTheme } from '@/design-system';
import type { Theme } from '@/design-system/theme';
import { useLocale } from '@/hooks/useLocale';
import { useT } from '@/hooks/useT';

const PREVIEW = {
  ja: require('@/assets/images/widget-guide-ja.png'),
  en: require('@/assets/images/widget-guide-en.png'),
};
// 画像の縦横比 (872 x 600 で書き出し)
const PREVIEW_ASPECT = 1308 / 900;

export default function WidgetGuideScreen() {
  const tr = useT();
  const t = useTheme();
  const styles = makeStyles(t);
  const { uiLanguage } = useLocale();
  // formSheet は中身から幅を測るので width: '100%' だと画像の原寸に引っぱられる。画面幅から決める
  const { width: windowWidth } = useWindowDimensions();
  const previewWidth = windowWidth - t.spacing['5'] * 2;
  const steps: string[] = tr('widgetGuide.steps', { returnObjects: true }) ?? [];

  return (
    <SheetScreen title={tr('widgetGuide.title')} testID="widget-guide">
      <Image
        source={uiLanguage === 'ja' ? PREVIEW.ja : PREVIEW.en}
        style={[styles.preview, { width: previewWidth, height: previewWidth / PREVIEW_ASPECT }]}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
        accessible={false}
      />
      <View style={styles.steps}>
        {steps.map((step, i) => (
          <View key={i} style={styles.step}>
            <View style={styles.number}>
              <Label size="sm" tone="secondary">{i + 1}</Label>
            </View>
            <Body style={styles.stepText}>{step}</Body>
          </View>
        ))}
      </View>
      <View style={styles.notes}>
        <Body size="sm" tone="secondary">{tr('widgetGuide.keysNote')}</Body>
        <Body size="sm" tone="secondary">{tr('widgetGuide.settingNote')}</Body>
      </View>
    </SheetScreen>
  );
}

const makeStyles = (t: Theme) => StyleSheet.create({
  preview: { marginBottom: t.spacing['5'] },
  steps: { gap: t.spacing['3'] },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing['3'] },
  number: {
    width: 24,
    height: 24,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.surface.sunken,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { flex: 1 },
  notes: { gap: t.spacing['2'], marginTop: t.spacing['2'] },
});
