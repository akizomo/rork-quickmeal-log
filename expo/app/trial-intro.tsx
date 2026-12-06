import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter } from 'expo-router';
import React, { useCallback, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TrialDemo } from '@/components/TrialDemo';
import { Body, Button, Heading, useTheme } from '@/design-system';
import { useT } from '@/hooks/useT';
import { useAppState } from '@/providers/app-state-provider';
import { track } from '@/utils/analytics';
import { isTrialUnavailable } from '@/utils/iap';

/**
 * 無料期間の案内 (PRD §5)。記録のしかたを実際の画面の部品で見せる。日数と金額はここでは出さない
 * (ペイウォールに集約する)。
 *
 * ストアが「この人には無料期間がない」と返したとき (使い切った人など) は、無料と言わずにペイウォールへ進む
 * (App Store 審査 3.1.2(c))。判断できないとき (オフラインなど) はそのまま出す。
 */
export default function TrialIntroRoute() {
  const router = useRouter();
  const t = useTheme();
  const tr = useT();
  const { markTrialIntroSeen } = useAppState();

  useEffect(() => {
    track('trial_intro_viewed');
  }, []);

  useEffect(() => {
    let cancelled = false;
    isTrialUnavailable().then((unavailable) => {
      if (!cancelled && unavailable) router.replace('/paywall');
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleNext = useCallback(() => {
    track('trial_intro_cta_tapped');
    markTrialIntroSeen();
    router.replace('/trial-reminder');
  }, [markTrialIntroSeen, router]);

  return (
    <>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <View style={{ flex: 1, backgroundColor: t.colors.surface.default }} testID="trial-intro-screen">
        <LinearGradient colors={[t.colors.surface.default, t.colors.surface.sunken]} style={StyleSheet.absoluteFill} />
        {/* 見出しと説明は、ほかの登録の画面と同じく上に左寄せで置く */}
        <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, paddingHorizontal: t.spacing['5'], paddingTop: t.spacing['6'], paddingBottom: t.spacing['3'], gap: t.spacing['4'] }}>
          <Heading size="2xl">{tr('trialIntro.title')}</Heading>
          <Body tone="secondary">{tr('trialIntro.body')}</Body>
          <TrialDemo />
          <Button label={tr('trialIntro.cta')} variant="primary" size="lg" fullWidth onPress={handleNext} testID="trial-intro-cta" />
        </SafeAreaView>
      </View>
    </>
  );
}
