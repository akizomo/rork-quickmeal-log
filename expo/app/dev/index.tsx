import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { useRouter } from 'expo-router';
import { Alert, DevSettings, Pressable, ScrollView, Text, View } from 'react-native';
import { Body, Button, Label, useTheme } from '@/design-system';
import { STORAGE_KEY, useAppState } from '@/providers/app-state-provider';
import { buildStoreDemoState } from '@/utils/store-demo-seed';
import { NavList, type NavItem } from './_shared';

const ITEMS: NavItem[] = [
  { label: 'Foundations', href: '/dev/foundations', desc: 'Color / Typography / Spacing / Radius / Elevation / Motion' },
  { label: 'Components', href: '/dev/components', desc: 'Buttons / Inputs / Data Display / Overlays' },
  { label: 'Widget Prototype', href: '/dev/widget-prototype', desc: '1×1 / 2×2 / 4×2 / 3×3 — ホーム画面ウィジェット UI 確認' },
  { label: 'Diagnostics', href: '/dev/diagnostics', desc: 'KPI計装 Layer 1 — 未ヒット検索語 / タブ利用 / ⭐️ランキング・JSONエクスポート' },
];

export default function DevHub() {
  const t = useTheme();
  const router = useRouter();
  const { settings, updateSettingsValues } = useAppState();

  return (
    <ScrollView
      style={{ backgroundColor: t.colors.surface.default }}
      contentContainerStyle={{ padding: t.spacing['6'], gap: t.spacing['3'] }}
    >
      <Text
        style={{
          color: t.colors.content.secondary,
          fontSize: t.typography.fontSize.sm,
          marginBottom: t.spacing['2'],
        }}
      >
        DEV 専用 — デザインシステムの視覚確認
      </Text>

      <View
        style={{
          backgroundColor: t.colors.surface.raised,
          borderRadius: t.radius['2xl'],
          padding: t.spacing['5'],
          gap: t.spacing['3'],
          ...t.elevation.sm,
        }}
      >
        <Text
          style={{
            color: t.colors.content.primary,
            fontSize: t.typography.fontSize.xl,
            fontWeight: t.typography.fontWeight.semibold,
            lineHeight: t.typography.lineHeight.xl,
          }}
        >
          Paywall
        </Text>
        <Text style={{ color: t.colors.content.secondary, fontSize: t.typography.fontSize.sm }}>
          現在: <Text style={{ fontWeight: 'bold' }}>{settings.subscriptionStatus}</Text>
        </Text>
        <View style={{ flexDirection: 'row', gap: t.spacing['2'] }}>
          <Pressable
            onPress={() => {
              updateSettingsValues({ subscriptionStatus: 'trialing', trialStartedAtISO: new Date().toISOString() });
              Alert.alert('Paywall スキップ', 'subscriptionStatus を trialing にセットしました。');
            }}
            style={({ pressed }) => ({
              flex: 1,
              backgroundColor: '#2d6a4f',
              borderRadius: t.radius.lg,
              padding: t.spacing['3'],
              alignItems: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: t.typography.fontSize.sm }}>
              スキップ (trialing)
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              updateSettingsValues({ subscriptionStatus: 'none' });
              Alert.alert('Paywall リセット', 'subscriptionStatus を none に戻しました。');
            }}
            style={({ pressed }) => ({
              flex: 1,
              backgroundColor: '#9b2335',
              borderRadius: t.radius.lg,
              padding: t.spacing['3'],
              alignItems: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: t.typography.fontSize.sm }}>
              リセット (none)
            </Text>
          </Pressable>
        </View>
      </View>

      <View
        style={{
          backgroundColor: t.colors.surface.raised,
          borderRadius: t.radius['2xl'],
          padding: t.spacing['5'],
          gap: t.spacing['3'],
        }}
      >
        <Label size="lg">ストア撮影用データ</Label>
        <Body size="sm" tone="secondary">
          4週間ほど続けている人の記録 (食事・体重・体脂肪率・運動) に置き換えて再起動します。今の記録は消えます。
        </Body>
        <Button
          label="US 撮影用データを入れる (英語・American・lbs)"
          variant="secondary"
          onPress={() => {
            Alert.alert('US 撮影用データを入れる', '今の記録をすべて置き換えます。', [
              { text: 'キャンセル', style: 'cancel' },
              {
                text: '置き換える',
                style: 'destructive',
                onPress: async () => {
                  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(buildStoreDemoState(new Date(), 'en-US')));
                  DevSettings.reload();
                },
              },
            ]);
          }}
        />
        <Button
          label="撮影用データを入れる"
          variant="secondary"
          onPress={() => {
            Alert.alert('撮影用データを入れる', '今の記録をすべて置き換えます。', [
              { text: 'キャンセル', style: 'cancel' },
              {
                text: '置き換える',
                style: 'destructive',
                onPress: async () => {
                  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(buildStoreDemoState()));
                  DevSettings.reload();
                },
              },
            ]);
          }}
        />
      </View>

      <Button
        label="ホームの操作案内をもう一度"
        variant="secondary"
        onPress={() => {
          updateSettingsValues({ homeTourPending: true });
          router.dismissTo('/');
        }}
      />

      <NavList t={t} items={ITEMS} />
    </ScrollView>
  );
}
