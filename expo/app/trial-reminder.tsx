import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Body, Button, Heading, Icon, useTheme } from '@/design-system';
import { useT } from '@/hooks/useT';
import { useLocale } from '@/hooks/useLocale';
import { useAppState } from '@/providers/app-state-provider';
import { track } from '@/utils/analytics';
import { requestTrialNotificationPermission } from '@/utils/trial-notifications';

const ILLUSTRATION_SIZE = 140;

/**
 * 無料期間が終わる前のお知らせの案内 (PRD §5 / §6.1)。日数はここでは出さない。
 *
 * CTA で OS の通知許可ダイアログを出し、許可・拒否のどちらでもペイウォールへ進む。
 * 許可を求める前の説明画面なので、ボタンは許可を勧める言葉にせず「続ける」にする (App Store Guideline 5.1.1(iv))。
 * 通知の予約は、ペイウォールで購入が成功したときに行う。
 */
export default function TrialReminderRoute() {
  const router = useRouter();
  const t = useTheme();
  const tr = useT();
  const { uiLanguage } = useLocale();
  const { markTrialReminderSeen } = useAppState();
  const [busy, setBusy] = useState<boolean>(false);

  useEffect(() => {
    track('trial_reminder_viewed');
  }, []);

  const handleNext = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    track('trial_reminder_cta_tapped');
    // 結果は notification_permission_result として送られる。例外は中で握るので、必ず先へ進める
    await requestTrialNotificationPermission(uiLanguage);
    markTrialReminderSeen();
    router.replace('/paywall');
  }, [busy, markTrialReminderSeen, router, uiLanguage]);

  return (
    <>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <View style={{ flex: 1, backgroundColor: t.colors.surface.default }} testID="trial-reminder-screen">
        <LinearGradient colors={[t.colors.surface.default, t.colors.surface.sunken]} style={StyleSheet.absoluteFill} />
        <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
          {/* 見出しと説明は、ほかの登録の画面と同じく上に左寄せで置く */}
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, paddingHorizontal: t.spacing['5'], paddingTop: t.spacing['6'], paddingBottom: t.spacing['5'], gap: t.spacing['4'] }}
          >
            <Heading size="2xl">{tr('trialReminder.title')}</Heading>
            <Body tone="secondary">{tr('trialReminder.body')}</Body>
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <View
                style={{
                  width: ILLUSTRATION_SIZE,
                  height: ILLUSTRATION_SIZE,
                  borderRadius: t.radius.full,
                  backgroundColor: t.colors.action.primary.container,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="bell" size={64} color={t.colors.action.primary.default} />
              </View>
            </View>
          </ScrollView>
          <View style={{ paddingHorizontal: t.spacing['5'], paddingTop: t.spacing['2'], paddingBottom: t.spacing['3'] }}>
            <Button label={tr('trialReminder.cta')} variant="primary" size="lg" fullWidth onPress={handleNext} disabled={busy} testID="trial-reminder-cta" />
          </View>
        </SafeAreaView>
      </View>
    </>
  );
}
