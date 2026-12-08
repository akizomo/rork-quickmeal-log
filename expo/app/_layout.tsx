import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts, Lato_300Light } from '@expo-google-fonts/lato';
import * as ExpoInAppUpdates from 'expo-in-app-updates';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import React, { useEffect } from 'react';
import { Appearance, LogBox, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AnalyticsBridge } from '@/components/AnalyticsBridge';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ThemeProvider, darkTheme, formSheetOptions, lightTheme, tallSheetOptions, useTheme } from '@/design-system';
import { useT } from '@/hooks/useT';
import { AppStateProvider, useAppState } from '@/providers/app-state-provider';
import { HealthSyncProvider } from '@/providers/health-sync-provider';
import { initIap } from '@/utils/iap';
import { initSentry } from '@/utils/sentry';
import { installNotificationHandler } from '@/utils/trial-notifications';
import { installDemoClock } from '@/utils/demo-mode';

// エミュレータ等で課金が使えず RevenueCat のエラー toast が出続け、画面下部のボタンを覆って
// 操作できなくなるため、Metro を EXPO_PUBLIC_SILENCE_LOGBOX=1 付きで起動したときだけ LogBox を黙らせる。
// (ログ自体は Metro のターミナルに出続ける。開発ビルド以外では何もしない)
if (__DEV__ && process.env.EXPO_PUBLIC_SILENCE_LOGBOX === '1') {
  LogBox.ignoreAllLogs(true);
}

// 広告収録用の時計 (DEBUG + 起動引数のときだけ。utils/demo-mode.ts)
if (__DEV__) installDemoClock();

installNotificationHandler();

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

/**
 * settings.themePreference ('system'/'light'/'dark') を design-system の
 * ThemeProvider に橋渡しする。'system' (未設定含む) は theme prop を渡さず
 * ThemeProvider 自身の useColorScheme 検知に任せる。
 */
function ThemedApp({ children }: { children: React.ReactNode }) {
  const { settings } = useAppState();
  const pref = settings.themePreference ?? 'system';
  const forcedTheme = pref === 'light' ? lightTheme : pref === 'dark' ? darkTheme : undefined;
  // アプリのテーマを「ライト」「ダーク」に固定したとき、OS の配色と食い違うと、色を指定していないネイティブ部品
  // (ステータスバー・検索欄・キーボード・Alert・Switch など) が OS の配色のまま出る。OS がダークでアプリがライトだと、
  // ステータスバーの時刻や検索欄の文字が白で、明るい面の上に出て見えなかった (2026-10-27、Android)。
  // OS 側の配色もアプリの設定に合わせる ('auto' = OS に従う)。
  // react-native-web の Appearance には setColorScheme が無く、Web 起動時に落ちるので存在を確かめて呼ぶ。
  useEffect(() => {
    Appearance.setColorScheme?.(pref === 'system' ? 'auto' : pref);
  }, [pref]);
  return <ThemeProvider theme={forcedTheme}>{children}</ThemeProvider>;
}

function RootLayoutNav() {
  const t = useTheme();
  const tr = useT();
  return (
    <>
    <AnalyticsBridge />
    <Stack
      screenOptions={{
        headerBackTitle: tr('nav.back'),
        headerStyle: { backgroundColor: t.colors.surface.default },
        headerTintColor: t.colors.content.primary,
        contentStyle: { backgroundColor: t.colors.surface.default },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="intro" options={{ headerShown: false }} />
      <Stack.Screen name="trial-intro" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="trial-reminder" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="paywall" options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen name="weekly-recap" options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="status" options={{ title: tr('nav.status') }} />
      <Stack.Screen name="stats" options={{ title: tr('nav.stats') }} />
      <Stack.Screen name="profile" options={{ title: tr('nav.profile') }} />
      <Stack.Screen name="goal-edit" options={{ title: tr('nav.goalEdit') }} />
      <Stack.Screen name="subscription" options={{ title: tr('nav.subscription') }} />
      <Stack.Screen name="about" options={{ title: tr('nav.about') }} />
      <Stack.Screen name="help" options={{ title: tr('nav.help') }} />
      <Stack.Screen name="sources" options={{ title: tr('nav.sources') }} />
      <Stack.Screen name="legal/privacy" options={{ title: tr('nav.privacy') }} />
      <Stack.Screen name="legal/terms" options={{ title: tr('nav.terms') }} />
      <Stack.Screen name="settings" options={{ title: tr('nav.settings') }} />
      <Stack.Screen name="search-misses" options={{ title: tr('nav.searchMisses') }} />
      <Stack.Screen name="data-export" options={{ title: tr('nav.dataExport') }} />
      {/* ネイティブ formSheet (docs/SHEET_MIGRATION.md 方針 B: 中身の高さで収まる小さいシートのみ) */}
      <Stack.Screen name="record-body" options={formSheetOptions(t)} />
      <Stack.Screen name="widget-guide" options={formSheetOptions(t)} />
      <Stack.Screen name="amount-edit" options={formSheetOptions(t)} />
      {/* 背の高い記録シート (SDK 58 以上が前提。docs/SHEET_MIGRATION.md §7-6) */}
      <Stack.Screen name="log-identity" options={tallSheetOptions(t)} />
      <Stack.Screen name="direct-input" options={formSheetOptions(t)} />
      <Stack.Screen name="exercise" options={tallSheetOptions(t)} />
      <Stack.Screen name="weekly-balance" options={formSheetOptions(t)} />
      <Stack.Screen name="search-miss-edit" options={formSheetOptions(t)} />
      <Stack.Screen name="search" options={{ title: tr('search.title') }} />
      <Stack.Screen name="my-foods" options={{ title: tr('nav.myFoods') }} />
      {/* ⭐️の編集 (PRD §6.5.3): つまみの縦ドラッグがシートのスワイプ閉じと重なるので、シートではなく下層ページ */}
      <Stack.Screen name="frequent-edit" options={{ title: tr('frequentEdit.title') }} />
      {/* My食品 (PRD §6.5.4): 倍率の記録シート / 編集画面。編集画面は記録シートの上に積む */}
      {/* 下部に食材の記録シートと同じボトムアクション (⭐️ + 記録) を置くため、背の高いシートの作り。中身は短いので低めに開く */}
      <Stack.Screen name="my-food-log" options={tallSheetOptions(t, [0.6, 1.0])} />
      <Stack.Screen name="my-food-edit" options={{ title: tr('myFoods.editTitle') }} />
      {__DEV__ ? <Stack.Screen name="dev" options={{ headerShown: false }} /> : null}
      {/* SHEET_MIGRATION.md Phase 0 スパイク (使い捨て)。テストビルドの設定画面からのみ導線あり */}
      <Stack.Screen name="spike/index" />
      <Stack.Screen name="spike/search" />
      <Stack.Screen
        name="spike/small-sheet"
        options={{
          presentation: 'formSheet',
          headerShown: false,
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          sheetCornerRadius: 28,
          contentStyle: { backgroundColor: t.colors.surface.default },
        }}
      />
      <Stack.Screen
        name="spike/tall-sheet"
        options={{
          presentation: 'formSheet',
          headerShown: false,
          sheetAllowedDetents: [0.5, 1.0],
          sheetInitialDetentIndex: 1,
          // 実験: シートが中の ScrollView を追跡して内容を約46pt ずらす現象の切り分け
          sheetExpandsWhenScrolledToEdge: false,
          sheetGrabberVisible: true,
          sheetCornerRadius: 28,
          contentStyle: { backgroundColor: t.colors.surface.default },
        }}
      />
    </Stack>
    </>
  );
}

export default function RootLayout() {
  // ロゴタイプ「Hachibu」専用 (app/intro.tsx の brandText)。アプリ全体のUIフォントは
  // 引き続きシステムフォント任せ (design-system の fontFamily トークンは未バンドル)。
  const [fontsLoaded, fontError] = useFonts({ Lato_300Light });

  useEffect(() => {
    initSentry(); // Crash reporting (no-op if DSN not configured)
    initIap().catch((error) => {
      console.log('[root-layout] Failed to init IAP', error);
    });
    if (!__DEV__ && Platform.OS === 'android') {
      ExpoInAppUpdates.checkForUpdate()
        .then(({ updateAvailable, flexibleAllowed }) => {
          if (updateAvailable && flexibleAllowed) {
            return ExpoInAppUpdates.startUpdate();
          }
        })
        .catch((error) => {
          console.log('[root-layout] In-app update check failed', error);
        });
    }
  }, []);

  useEffect(() => {
    if (!fontsLoaded && !fontError) return;
    SplashScreen.hideAsync().catch((error) => {
      console.log('[root-layout] Failed to hide splash screen', error);
    });
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <ErrorBoundary>
          <AppStateProvider>
            <ThemedApp>
              <StatusBar style="auto" />
              <HealthSyncProvider>
                <RootLayoutNav />
              </HealthSyncProvider>
            </ThemedApp>
          </AppStateProvider>
        </ErrorBoundary>
      </GestureHandlerRootView>
    </QueryClientProvider>
  );
}
