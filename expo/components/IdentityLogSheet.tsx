/**
 * IdentityLogSheet — Identity-first 食事入力シート (Phase 3).
 *
 * 旧 QuickIngredientSheet / DishQuickEntrySheet を統合する次世代シート。
 * バケット別 Identity 一覧 → Attribute → Style → 量 → Add-on → 合計プレビュー。
 *
 * 計算は `resolveLog()` (純粋関数) に委譲。本コンポーネントは状態管理と保存
 * トリガーのみを担う。
 */

import type { HeadlineController, HeadlineRowLayout } from '@/design-system/components/Tabs';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  View,
  StyleSheet,
} from 'react-native';
import { Text } from '@/design-system/components/Text';
import Reanimated, { FadeIn, FadeInLeft, FadeInRight, ReduceMotion } from 'react-native-reanimated';

import {
  Body,
  Caption,
  Chip,
  CountChip,
  CountRow,
  IconButton,
  Label,
  TallSheetScreen,
  useTheme,
  Tabs,
  HeadlineMorph,
  SegmentedControl,
} from '@/design-system';
import { openAmountEditor } from '@/components/AmountEditSheet';
import { buildIdentityAmountEditConfig, decrementBy, incrementBy } from '@/utils/amount-edit';
import { useAppState } from '@/providers/app-state-provider';
import { AmountStepperRow } from '@/components/AmountStepperRow';
import { LogFooterPreview, usePinNotice } from '@/components/LogSheetFooter';
import { shouldShowFrequentTab } from '@/utils/frequent-pins';
import { useLocale } from '@/hooks/useLocale';
import { useT } from '@/hooks/useT';
import {
  buildRegistry,
  getAddonLabel,
  getBucketDef,
  getIdentity,
  resolveAddonRef,
} from '@/constants/identity';
import {
  AmountChip,
  AmountSpec,
  AmountUnit,
  Identity,
} from '@/types/identity';
import {
  resolveLog,
  ResolveAddonInput,
  ResolveResult,
} from '@/utils/identity-resolver';
import { migrateAmountValueForUnit } from '@/utils/amount-migration';
import { usualAmountForIdentity } from '@/utils/usual-amount';
import { toAltAmount, toPrimaryAmount } from '@/utils/alt-amount';
import {
  getCountedSpec,
  getEffectiveAltAmountSpec,
  prefersAltAmount,
  getEffectiveAmountSpec,
  getEffectiveAllowedAddonIds,
  getEffectiveDefaultAddonIds,
  getIncludedAddonIds,
} from '@/utils/identity-attribute';
import type { AppLocale } from '@/types/locale';
import { getUnitLabel, joinAmount, UNIT_LABELS } from '@/utils/unit-labels';
import { IDENTITY_EMOJI } from '@/constants/identity/emoji';
import { duration } from '@/design-system/tokens/primitives/motion';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const NUMERIC_RE = /^\d+(\.\d+)?$/;

function chipDisplayLabel(label: string, unitLabel: string | undefined, unit: AmountUnit, locale: AppLocale): string {
  if (!NUMERIC_RE.test(label.trim())) return label;
  return joinAmount(label, unitLabel ?? getUnitLabel(unit, locale, Number(label)), unit, locale);
}

/**
 * 量チップ列に「いつもの」を量の大小順の位置へ差し込む。いつもの量が既存チップと
 * 同じ値ならそのチップが選択済みになるので、重複させない (PRD §6.5.1)。
 */
function withUsualChip(
  chips: readonly AmountChip[],
  usual: number | undefined,
): (AmountChip & { isUsual?: boolean })[] {
  if (usual === undefined || chips.some((c) => c.value === usual)) return [...chips];
  const idx = chips.findIndex((c) => c.value > usual);
  const usualChip = { label: '', value: usual, isUsual: true };
  return idx === -1 ? [...chips, usualChip] : [...chips.slice(0, idx), usualChip, ...chips.slice(idx)];
}

/** 同じトッピングを重ねられる上限。 */
const MAX_ADDON_UNITS = 4;

/**
 * 記録シートを開いたとき・種類を切り替えたときの量 (主単位)。いつもの量があればそれ (PRD §6.5.1)、
 * 無ければ既定量。ふだん代替の単位で入れる種類 (唐揚げ=個、保存は g) は、代替の単位の既定 (3個) を使い、
 * いつもの量も整数の個数にそろえる (旧ログの 100g をそのまま出すと「3.25個」になる)。
 */
function initialAmountFor(logs: Parameters<typeof usualAmountForIdentity>[0], identity: Identity, attrKey: string | undefined): number {
  const usual = usualAmountForIdentity(logs, identity, attrKey);
  const alt = prefersAltAmount(identity, attrKey) ? getEffectiveAltAmountSpec(identity, attrKey) : undefined;
  if (alt) {
    // 重さ・体積の換算 (oz) は、いつもの量を個数のように丸めない
    if (alt.anchors) return usual ?? toPrimaryAmount(alt, alt.default);
    if (usual !== undefined) return Math.max(1, Math.round(usual / alt.gramsPerUnit)) * alt.gramsPerUnit;
    return alt.default * alt.gramsPerUnit;
  }
  return usual ?? getEffectiveAmountSpec(identity, attrKey).default;
}
/** 数えて入れる中身 (焼鳥の串・おでんの具) の上限。トッピングの重ね (4) より多く食べる */
const MAX_COUNTED_UNITS = 20;

function defaultAttributeKey(identity: Identity | undefined): string | undefined {
  if (!identity?.attributes?.length) return undefined;
  return identity.attributes.find((a) => a.isDefault)?.key ?? identity.attributes[0].key;
}

function defaultStyleKey(identity: Identity | undefined): string | undefined {
  if (!identity?.styles?.length) return undefined;
  return identity.styles.find((s) => s.isDefault)?.key ?? identity.styles[0].key;
}

// ---------------------------------------------------------------------------
// Sub components
// ---------------------------------------------------------------------------

/**
 * まとまり (種類 / 調理 / 量 / トッピング)。見出しは画面に出さず、まとまりの間の余白で区切る
 * (選択肢の言葉・数字・「＋」で何の列か分かる。2026-11-27)。見出しは読み上げにだけ残す。
 */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ marginBottom: t.spacing['6'] }}>
      <Text accessibilityRole="header" style={styles.srOnly}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // 画面には出さず、読み上げでは読む
  srOnly: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0.01 },
});

function ChipRow({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing['2'] }}>
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

/** 食品がこれより多いボタンでは、見出しから一覧を開ける */
const OVERVIEW_MIN_COUNT = 4;

export function IdentityLogSheet() {
  const t = useTheme();
  const tr = useT();
  const { foodRegion: locale, uiLanguage } = useLocale();
  const {
    identityLogSheet,
    openIdentityLogSheet,
    closeIdentityLogSheet,
    submitIdentityLog,
    deleteLog,
    logs,
    settings,
    setFrequentPinned,
  } = useAppState();

  const visible = identityLogSheet.visible;
  // いつもの量 (PRD §6.5.1) の学習元。シートを開いている間にログが増減しても
  // 初期化 effect を再実行させないよう ref で読む。
  const logsRef = useRef(logs);
  logsRef.current = logs;
  const bucketKey = identityLogSheet.bucketKey;
  const registry = useMemo(() => buildRegistry(locale, uiLanguage), [locale, uiLanguage]);
  const bucket = bucketKey ? (registry.buckets.find((b) => b.key === bucketKey) ?? getBucketDef(bucketKey)) : undefined;
  const identitiesInBucket = useMemo(
    () => (bucketKey ? registry.byBucket[bucketKey] ?? [] : []),
    [bucketKey, registry]
  );

  const [originIdentityId, setOriginIdentityId] = useState<string | undefined>(
    identityLogSheet.identityId
  );
  const [attributeKey, setAttributeKey] = useState<string | undefined>(undefined);
  const [styleKey, setStyleKey] = useState<string | undefined>(undefined);
  const [amountValue, setAmountValue] = useState<number>(0);
  // 量欄の表示単位切替 (例: 唐揚げ g⇔個)。保存・計算は常に amountValue (主単位)
  // で行い、これは入力の便宜のための表示モードに過ぎない。
  const [amountModeAlt, setAmountModeAlt] = useState(false);
  const [addons, setAddons] = useState<ResolveAddonInput[]>([]);

  // When in edit mode, use the existing log to pre-fill state.
  const editingLog = useMemo(() => {
    if (!identityLogSheet.editingLogId) return null;
    return logs.find((l) => l.id === identityLogSheet.editingLogId) ?? null;
  }, [identityLogSheet.editingLogId, logs]);

  // Initialize when sheet opens / target identity changes
  useEffect(() => {
    if (!visible || !bucketKey) {
      setOriginIdentityId(undefined);
      setAttributeKey(undefined);
      setStyleKey(undefined);
      setAmountValue(0);
      setAmountModeAlt(false);
      setAddons([]);
      return;
    }
    // Edit mode: pre-fill from the existing log
    if (editingLog) {
      // A migrated log (e.g. 鶏むね + 揚げ → 唐揚げ) has originIdentityId !==
      // identityId; its attrKey/styleKey/amountValue were all resolved against
      // the *record* Identity (fried_main), not the origin (chicken_lean), which
      // doesn't even define a matching Attribute. Re-open directly on the
      // record Identity so the chip state and 量 spec line up with saved data.
      const isMigratedLog =
        !!editingLog.originIdentityId &&
        !!editingLog.identityId &&
        editingLog.originIdentityId !== editingLog.identityId;
      const id = isMigratedLog
        ? editingLog.identityId
        : editingLog.originIdentityId ?? editingLog.identityId ?? identitiesInBucket[0]?.id;
      if (!id) return;
      const identity = getIdentity(id);
      const restoreAttrKey = editingLog.attrKey ?? defaultAttributeKey(identity);
      const restoreSpec = identity ? getEffectiveAmountSpec(identity, restoreAttrKey) : undefined;
      setOriginIdentityId(id);
      setAttributeKey(restoreAttrKey);
      setStyleKey(editingLog.styleKey ?? defaultStyleKey(identity));
      // Translate legacy 'serving' values when the Identity has since moved to 'percent'
      const rawAmount = editingLog.amountValue ?? restoreSpec?.default ?? 1;
      const targetUnit = restoreSpec?.unit;
      const migrated = targetUnit
        ? migrateAmountValueForUnit(rawAmount, editingLog.amountUnit, targetUnit)
        : rawAmount;
      setAmountValue(migrated);
      setAmountModeAlt(prefersAltAmount(identity, restoreAttrKey));
      const counted = identity ? getCountedSpec(identity, restoreAttrKey) : undefined;
      // 数える形より前に個別の Add-on (ちくわ・卵…) で記録したものは、括った中身として開く
      const restoredAddons: ResolveAddonInput[] = [];
      for (const a of editingLog.appliedAddons ?? []) {
        const mapped = counted?.legacyAddonMap?.[a.refId];
        const refId = mapped ?? a.refId;
        const refType = mapped ? (resolveAddonRef(mapped)?.type === 'identity' ? 'identity' : 'addon') : a.refType;
        const same = restoredAddons.find((x) => x.refId === refId);
        if (same) same.units += a.units;
        else restoredAddons.push({ refId, refType, units: a.units });
      }
      // 中身を数えて入れる食品 (焼鳥・おでん) の、それより前の記録は「量だけ」(焼鳥5本・大根1切) で
      // 中身を持たない。数えた中身の合計が量と合わないときは旧ログとみなし、量を legacyAddonId の数として開く。
      if (counted?.legacyAddonId) {
        const countedSum = restoredAddons
          .filter((a) => counted.addonIds.includes(a.refId))
          .reduce((sum, a) => sum + a.units, 0);
        if (countedSum !== migrated && migrated > 0) {
          const legacyId = counted.legacyAddonId;
          const existing = restoredAddons.find((a) => a.refId === legacyId);
          if (existing) existing.units += migrated;
          else {
            const ref = resolveAddonRef(legacyId);
            restoredAddons.push({ refId: legacyId, refType: ref?.type === 'identity' ? 'identity' : 'addon', units: migrated });
          }
        }
      }
      setAddons(restoredAddons);
      return;
    }
    // Insert mode: default state
    const initialId = identityLogSheet.identityId ?? identitiesInBucket[0]?.id;
    if (!initialId) return;
    const identity = getIdentity(initialId);
    // Search results can pre-select a specific Attribute/Style (e.g. ポテトサラダ
    // = side_creamy + potato_salad) — honor it if present and valid, otherwise fall
    // back to the Identity's own default.
    const requestedAttrKey =
      identityLogSheet.attributeKey &&
      identity?.attributes?.some((a) => a.key === identityLogSheet.attributeKey)
        ? identityLogSheet.attributeKey
        : undefined;
    const requestedStyleKey =
      identityLogSheet.styleKey &&
      identity?.styles?.some((s) => s.key === identityLogSheet.styleKey)
        ? identityLogSheet.styleKey
        : undefined;
    const initAttrKey = requestedAttrKey ?? defaultAttributeKey(identity);
    setOriginIdentityId(initialId);
    setAttributeKey(initAttrKey);
    setStyleKey(requestedStyleKey ?? defaultStyleKey(identity));
    setAmountValue(
      identityLogSheet.initialAmountValue ??
        (identity
          ? initialAmountFor(logsRef.current, identity, initAttrKey)
          : 1),
    );
    setAmountModeAlt(prefersAltAmount(identity, initAttrKey));
    // Preset (例: ガーリックトースト = フランスパン + バター) の検索結果は、組み合わせを
    // 選択済みで開く。編集時の復元 (appliedAddons) と同じ形なので、以降の処理は変わらない。
    // 種類に織り込み済みの具 (チーズバーガーのチーズ等) も追加分として通す。
    setAddons(identityLogSheet.initialAddons ?? []);
  }, [
    visible,
    bucketKey,
    identityLogSheet.identityId,
    identityLogSheet.attributeKey,
    identityLogSheet.styleKey,
    identityLogSheet.initialAmountValue,
    identityLogSheet.initialAddons,
    identitiesInBucket,
    editingLog,
  ]);

  const origin = originIdentityId ? getIdentity(originIdentityId) : undefined;

  // ⭐️ トグル (PRD §6.5.3)。いま選んでいる Identity を ⭐️ タブのピン留めに入れる / 外す。
  // ⭐️ タブ以外 (食材・料理タブ・検索) から開いたシートでも押せる。追加は末尾。
  const isPinned = !!origin && (settings.frequentPins ?? []).includes(origin.id);
  // ⭐️ に入れた結果を、シート内で伝える (components/LogSheetFooter.tsx。My食品の記録シートと共通)
  const pinNoticeState = usePinNotice('ils');
  const pinNotice = pinNoticeState.notice;
  const handleTogglePin = useCallback(() => {
    if (!origin) return;
    const adding = !isPinned;
    const historyEntries = Object.values((settings.quickLogHistory ?? {}) as Record<string, unknown[]>).reduce(
      (sum, arr) => sum + arr.length,
      0,
    );
    pinNoticeState.announce({
      adding,
      // チップと同じ言語の名前 (origin.label は辞書の既定言語)
      label: identitiesInBucket.find((i) => i.id === origin.id)?.label ?? origin.label,
      firstEver: !settings.pinNoticeSeenAtISO,
      // ⭐️ タブがまだ出ていない人は、タブが現れることも伝える
      tabWasHidden: !shouldShowFrequentTab(historyEntries, settings.frequentPins, settings.myFoods),
    });
    setFrequentPinned(origin.id, adding);
  }, [origin, isPinned, identitiesInBucket, setFrequentPinned, pinNoticeState, settings.quickLogHistory, settings.frequentPins, settings.myFoods, settings.pinNoticeSeenAtISO]);

  const handleSelectIdentity = useCallback((identity: Identity) => {
    const attrKey = defaultAttributeKey(identity);
    setOriginIdentityId(identity.id);
    setAttributeKey(attrKey);
    setStyleKey(defaultStyleKey(identity));
    setAmountValue(initialAmountFor(logsRef.current, identity, attrKey));
    setAmountModeAlt(prefersAltAmount(identity, attrKey));
    setAddons([]);
  }, []);

  // Style/Attribute の組み合わせが PFC崩壊遮断で振替を発生させる場合、量欄が
  // 見るべき基準は origin ではなく振替先 (recordIdentity) になる。
  // 例: 鶏むね(g) + 調理=揚げ → 唐揚げ(むね)(g) は同じ単位なので数値を維持できるが、
  // 振替先が piece 単位など別単位なら維持しても無意味なので既定値にリセットする。
  const resolveAmountBasis = useCallback(
    (attrKey: string | undefined, styleKeyArg: string | undefined) => {
      if (!origin) return undefined;
      const styleMigration = styleKeyArg
        ? origin.styles?.find((s) => s.key === styleKeyArg)?.migration
        : undefined;
      const migration =
        styleMigration ??
        (attrKey ? origin.attributes?.find((a) => a.key === attrKey)?.migration : undefined);
      if (!migration) return { identity: origin, attributeKey: attrKey };
      const target = getIdentity(migration.identityKey);
      if (!target) return { identity: origin, attributeKey: attrKey };
      return { identity: target, attributeKey: migration.attributeKey ?? defaultAttributeKey(target) };
    },
    [origin],
  );

  const handleSelectAttribute = useCallback((key: string) => {
    setAttributeKey((prev) => {
      if (prev === key || !origin) return prev;
      {
        const b = resolveAmountBasis(key, styleKey);
        setAmountModeAlt(prefersAltAmount(b?.identity, b?.attributeKey));
      }
      // 数えて入れる種類 (おでん) との行き来では、トッピングと数える中身が混ざらないよう空にする
      if (!!getCountedSpec(origin, prev) !== !!getCountedSpec(origin, key)) setAddons([]);
      const nextBasis = resolveAmountBasis(key, styleKey);
      if (nextBasis?.identity) {
        const nextSpec = getEffectiveAmountSpec(nextBasis.identity, nextBasis.attributeKey);
        const migratesNow = !!origin.attributes?.find((a) => a.key === key)?.migration;
        if (migratesNow) {
          // 振替時は単位が一致する限り数値を引き継ぐ (例: g→g の唐揚げ振替)。
          // 単位が変わる場合のみ振替先の既定値にリセットする。
          const prevBasis = resolveAmountBasis(prev, styleKey);
          const prevSpec = prevBasis?.identity
            ? getEffectiveAmountSpec(prevBasis.identity, prevBasis.attributeKey)
            : undefined;
          setAmountValue((cur) => (prevSpec?.unit === nextSpec.unit ? cur : nextSpec.default));
        } else {
          // 通常の種類切替は常に新しい種類の既定量にリセットする。
          // unit が同じでも default が違う (春巻=2本 vs 餃子=5個 等) ため、
          // 種類切替 = 「1人前の基準が変わった」として常にリセットするのが正しい。
          // リセット先は その種類のいつもの量 があればそれ (PRD §6.5.1)。
          setAmountValue(initialAmountFor(logsRef.current, nextBasis.identity, nextBasis.attributeKey));
        }
      }
      return key;
    });
  }, [origin, styleKey, resolveAmountBasis]);

  const handleSelectStyle = useCallback((key: string) => {
    const targetMigration = origin?.styles?.find((s) => s.key === key)?.migration;
    if (targetMigration?.openTargetSheet) {
      // 選択肢が多く既定値固定では表現しきれない振替先 (例: 丼化 → 牛丼系) は、
      // 軽い確認で済ませず移動先の通常フローをそのまま開かせる。
      openIdentityLogSheet(targetMigration.bucketKey, {
        identityId: targetMigration.identityKey,
        editingLogId: identityLogSheet.editingLogId,
        sourceTab: identityLogSheet.sourceTab,
      });
      return;
    }
    setStyleKey((prev) => {
      if (prev === key || !origin) return prev;
      const nextBasis = resolveAmountBasis(attributeKey, key);
      setAmountModeAlt(prefersAltAmount(nextBasis?.identity, nextBasis?.attributeKey));
      if (nextBasis?.identity) {
        const prevBasis = resolveAmountBasis(attributeKey, prev);
        const nextSpec = getEffectiveAmountSpec(nextBasis.identity, nextBasis.attributeKey);
        const prevSpec = prevBasis?.identity
          ? getEffectiveAmountSpec(prevBasis.identity, prevBasis.attributeKey)
          : undefined;
        setAmountValue((cur) => (prevSpec?.unit === nextSpec.unit ? cur : nextSpec.default));
      }
      return key;
    });
  }, [origin, attributeKey, resolveAmountBasis, openIdentityLogSheet, identityLogSheet.editingLogId]);

  // 種類/調理連動の実効 amount spec。振替が発生している場合は振替先 Identity の
  // spec を見る (量欄の単位・チップ・既定値を実際の計算基準と一致させるため)。
  const amountBasis = useMemo(
    () => resolveAmountBasis(attributeKey, styleKey),
    [resolveAmountBasis, attributeKey, styleKey],
  );

  // 中身を数えて入れる食品 (焼鳥・おでん)。量とトッピングの欄の代わりに「− n ＋」の行を出す
  const countedSpec = amountBasis?.identity
    ? getCountedSpec(amountBasis.identity, amountBasis.attributeKey)
    : undefined;
  const countedTotal = countedSpec
    ? addons.filter((a) => countedSpec.addonIds.includes(a.refId)).reduce((sum, a) => sum + a.units, 0)
    : 0;

  const effectiveAmount = useMemo(
    () => (amountBasis?.identity ? getEffectiveAmountSpec(amountBasis.identity, amountBasis.attributeKey) : undefined),
    [amountBasis],
  );

  // 主単位とは別の入力単位 (例: 唐揚げのg⇔個)。保存は常に主単位 (amountValue)
  // で行い、これは表示・入力の便宜レイヤーに過ぎない。
  const altAmountSpec = useMemo(
    () => (amountBasis?.identity ? getEffectiveAltAmountSpec(amountBasis.identity, amountBasis.attributeKey) : undefined),
    [amountBasis],
  );
  const isAltMode = amountModeAlt && !!altAmountSpec;

  // 画面に出す実効 spec / 値。alt モードのときだけ換算する。
  const activeAmountSpec: AmountSpec | undefined = isAltMode && altAmountSpec
    ? {
        unit: altAmountSpec.unit,
        stateLabel: altAmountSpec.stateLabel,
        default: altAmountSpec.default,
        unitLabel: altAmountSpec.unitLabel,
        chips: altAmountSpec.chips,
        min: altAmountSpec.min,
        max: altAmountSpec.max,
        step: altAmountSpec.step,
      }
    : effectiveAmount;
  const displayAmountValue = isAltMode && altAmountSpec
    ? toAltAmount(altAmountSpec, amountValue)
    : amountValue;

  // 量チップ「いつもの」(PRD §6.5.1)。主単位表示のときだけ出す (g⇔個 の表示切替中は
  // チップが別単位になるため)。編集中のログ自身は学習から外す。
  const usualAmount = useMemo(
    () =>
      amountBasis?.identity
        ? usualAmountForIdentity(logs, amountBasis.identity, amountBasis.attributeKey, editingLog?.id)
        : undefined,
    [logs, amountBasis, editingLog?.id],
  );

  const handleSelectAmountChip = useCallback((value: number) => {
    setAmountValue(isAltMode && altAmountSpec ? toPrimaryAmount(altAmountSpec, value) : value);
  }, [isAltMode, altAmountSpec]);

  const amountConfig = useMemo(
    () => (activeAmountSpec ? buildIdentityAmountEditConfig(activeAmountSpec, uiLanguage) : null),
    [activeAmountSpec, uiLanguage],
  );

  // トッピングの個数を直接セットする (0 = 外す)。CountChip の左半分=0、右半分=現在+1。
  const setAddonUnits = useCallback((refId: string, units: number) => {
    const ref = resolveAddonRef(refId);
    if (!ref) return;
    const refType: 'identity' | 'addon' = ref.type === 'addon' ? 'addon' : 'identity';
    // 上限は各 UI (CountChip=4 / CountRow=20) が持つ。ここは大きい方で守るだけ
    const next = Math.min(Math.max(units, 0), MAX_COUNTED_UNITS);
    setAddons((prev) => {
      const rest = prev.filter((a) => a.refId !== refId);
      if (next === 0) return rest;
      const idx = prev.findIndex((a) => a.refId === refId);
      if (idx < 0) return [...rest, { refId, refType, units: next }];
      return prev.map((a) => (a.refId === refId ? { ...a, units: next } : a));
    });
  }, []);

  // Compute resolved log on every change
  const resolved: ResolveResult | null = useMemo(() => {
    if (!origin) return null;
    try {
      return resolveLog({
        originIdentityId: origin.id,
        attributeKey,
        styleKey,
        // 数えて入れる食品は、量 = 中身の合計数 (保存・表示用。計算は中身の合計)
        amountValue: countedSpec ? (countedTotal > 0 ? countedTotal : undefined) : amountValue > 0 ? amountValue : undefined,
        addons,
      });
    } catch (error) {
      console.log('[IdentityLogSheet] resolveLog failed', error);
      return null;
    }
  }, [origin, attributeKey, styleKey, amountValue, addons, countedSpec, countedTotal]);

  const handleSave = useCallback(async () => {
    if (!resolved) return;
    await submitIdentityLog(resolved);
  }, [resolved, submitIdentityLog]);

  const confirmDelete = useCallback(() => {
    if (!editingLog) return;
    Alert.alert(
      tr('identityLog.deleteTitle'),
      tr('identityLog.deleteMessage'),
      [
        { text: tr('common.cancel'), style: 'cancel' },
        {
          text: tr('common.delete'),
          style: 'destructive',
          onPress: () => {
            deleteLog(editingLog.id);
            closeIdentityLogSheet();
          },
        },
      ],
    );
  }, [editingLog, deleteLog, closeIdentityLogSheet, tr]);

  // 量の直接入力は記録シートの上に積む formSheet (/amount-edit) で行う
  const openAmountSheet = useCallback(() => {
    if (!amountConfig) return;
    openAmountEditor({
      config: amountConfig,
      initialValue: displayAmountValue,
      testID: 'ils-amount-dialog',
      onDone: (next) => {
        if (next !== null) setAmountValue(isAltMode && altAmountSpec ? toPrimaryAmount(altAmountSpec, next) : next);
      },
    });
  }, [amountConfig, displayAmountValue, isAltMode, altAmountSpec]);

  // 量欄の −/＋。刻みは量入力シートのステッパーと同じ (amount-edit.ts の段階制)
  const stepAmount = useCallback((direction: 'up' | 'down') => {
    if (!amountConfig) return;
    const next = direction === 'up'
      ? incrementBy(displayAmountValue, amountConfig)
      : decrementBy(displayAmountValue, amountConfig);
    setAmountValue(isAltMode && altAmountSpec ? toPrimaryAmount(altAmountSpec, next) : next);
  }, [amountConfig, displayAmountValue, isAltMode, altAmountSpec]);
  const atAmountMin = !amountConfig || displayAmountValue <= amountConfig.min;
  const atAmountMax = !amountConfig || displayAmountValue >= amountConfig.max;

  const canSave = !!resolved && resolved.totalMacro.kcal > 0 && (!countedSpec || countedTotal > 0);

  // 種類連動のトッピング既定リスト。振替が発生している場合は振替先 Identity の
  // トッピング (例: 唐揚げ=レモン/マヨ) を表示する。選択中の Add-on は (既定外でも)
  // 常に表示し続け、編集再開時や種類切替時に選択済みチップが消えないようにする。
  //
  // default を先頭に、残りの allowed を後ろに並べて**すべて表示**する (default は
  // 並び順の優先枠であって表示の上限ではない。IA spec §5.4)。以前は allowed が UI の
  // どこにも出ず、サラダのオイル等「許可済みなのに選べない」Add-on が生じていた。
  // 「その他」で畳む案も試したが、隠れる件数は大半の Identity で 1〜3 件で、
  // 畳むチップ自体が1枠を食う上に「あるのに見えない」を再発させるため採らない。
  const visibleAddonIds = useMemo(() => {
    if (!amountBasis?.identity) return [];
    const base = getEffectiveDefaultAddonIds(amountBasis.identity, amountBasis.attributeKey);
    // 並びは選択状態に依存させない (タップでチップが跳ねないように)。
    const rest = getEffectiveAllowedAddonIds(amountBasis.identity, amountBasis.attributeKey)
      .filter((id) => !base.includes(id) && !!resolveAddonRef(id));
    const listed = [...base, ...rest];
    const selectedExtra = addons
      .map((a) => a.refId)
      .filter((id) => !listed.includes(id));
    return [...listed, ...selectedExtra];
  }, [amountBasis, addons]);

  // 種類に1つ入っている Add-on の名前 (「チーズは入っています」の案内用)。
  const includedAddonLabels = useMemo(() => {
    if (!amountBasis?.identity) return [];
    return [...getIncludedAddonIds(amountBasis.identity, amountBasis.attributeKey)]
      .filter((id) => !!resolveAddonRef(id))
      .map((id) => getAddonLabel(id));
  }, [amountBasis]);

  /** 直前の切り替えがスワイプならその向き (1 = 次へ、-1 = 前へ)。上の切り替えで選んだときは 0 */
  const [swipedFrom, setSwipedFrom] = useState<-1 | 0 | 1>(0);
  /** 食品の一覧 (見出しの列から広がる)。null = 閉じている */
  const [morph, setMorph] = useState<{ row: HeadlineRowLayout; open: boolean } | null>(null);
  const [morphShown, setMorphShown] = useState(false);
  const headline = useRef<HeadlineController | null>(null);
  // パスタ・ピザのように、ボタンの中が性格の違うまとまりに分かれているときは、見出しにまとまりを並べ、
  // まとまりの中の食品は下の種類チップで選ぶ (2026-12-08。見出しに9件が混ざって並ぶと見づらかった)
  const identityGroups = useMemo(() => {
    const defs = bucket?.identityGroups;
    if (!defs || defs.length < 2) return null;
    return defs
      .map((g) => ({
        key: g.key,
        label: uiLanguage === 'en-US' ? g.labelEn ?? g.label : g.label,
        emoji: g.emoji,
        members: g.identityIds
          .map((id) => identitiesInBucket.find((i) => i.id === id))
          .filter((i): i is Identity => !!i),
      }))
      .filter((g) => g.members.length > 0);
  }, [bucket, identitiesInBucket, uiLanguage]);
  const activeGroup = identityGroups?.find((g) => g.members.some((i) => i.id === origin?.id));
  /** 見出しの並び。まとまりがあればまとまり、なければ食品 */
  const headlineEntries = activeGroup && identityGroups
    ? identityGroups.map((g) => ({ key: g.key, label: g.label, emoji: g.emoji, first: g.members[0]! }))
    : identitiesInBucket.map((i) => ({ key: i.id, label: i.chipLabel ?? i.label, emoji: IDENTITY_EMOJI[i.id], first: i }));
  const headlineItems = headlineEntries.map(({ key, label, emoji }) => ({ key, label, emoji }));
  const headlineValue = activeGroup?.key ?? origin?.id;
  const ignoreSwipe = () => undefined;
  const handleOpenOverview = () => {
    if (!headlineValue) return;
    headline.current?.rowLayout(headlineValue, false, (row) => setMorph({ row, open: true }));
  };
  /** 選んで (いまの食品なら選び直さずに) 列へ戻す */
  const handleCloseOverview = (key: string) => {
    headline.current?.rowLayout(key, true, (row) => {
      setMorph({ row, open: false });
      const next = headlineEntries.find((e) => e.key === key);
      if (next && key !== headlineValue) {
        setSwipedFrom(0);
        handleSelectIdentity(next.first);
        Haptics.selectionAsync().catch(() => undefined);
      }
    });
  };
  const handleSwipeIdentity = (direction: 1 | -1) => {
    const count = headlineEntries.length;
    const index = headlineEntries.findIndex((e) => e.key === headlineValue);
    if (count < 2 || index < 0) return;
    setSwipedFrom(direction);
    handleSelectIdentity(headlineEntries[(index + direction + count) % count]!.first);
    Haptics.selectionAsync().catch(() => undefined);
  };

  return (
    <TallSheetScreen
      // 本文の左右スワイプで、隣の食品へ (上の切り替えと同じく端はつながる)
      onSwipeHorizontal={morph ? ignoreSwipe : handleSwipeIdentity}
      // 一覧を開いているときの × は、一覧だけを閉じる
      onClose={morph && headlineValue ? () => handleCloseOverview(headlineValue) : undefined}
      // 一覧は、見出しに並んでいる名前そのものが格子へ移動して現れる
      overlay={morph && origin ? (
        <HeadlineMorph
          items={headlineItems}
          row={morph.row}
          open={morph.open}
          onSelect={handleCloseOverview}
          onShown={() => setMorphShown(true)}
          onReveal={() => setMorphShown(false)}
          onClosed={() => {
            setMorph(null);
            setMorphShown(false);
          }}
          testID="ils-overview"
        />
      ) : undefined}
      // 見出しは食品の切り替えを兼ねる (選んでいる食品の名前が大きく出る)。バケット名は出さない
      titleNode={bucket && origin ? (
        // 一覧が重なっている間は透明にする (名前は一覧の側が描く)
        <View style={{ opacity: morphShown ? 0 : 1 }} pointerEvents={morph ? 'none' : 'auto'}>
        <Tabs
          controllerRef={headline}
          variant="headline"
          items={headlineItems}
          value={headlineValue ?? origin.id}
          // 全部が見出しに並びきらない数のときだけ、一覧を開けるようにする
          onPressSelected={headlineEntries.length > OVERVIEW_MIN_COUNT ? handleOpenOverview : undefined}
          onChange={(key) => {
            const next = headlineEntries.find((e) => e.key === key);
            if (next && key !== headlineValue) {
              setSwipedFrom(0);
              handleSelectIdentity(next.first);
            }
          }}
          testID="ils-identity"
        />
        </View>
      ) : undefined}
      primaryAction={{
        label: editingLog ? tr('identityLog.update') : tr('identityLog.save'),
        onPress: handleSave,
        disabled: !canSave,
      }}
      footerLeft={
        <LogFooterPreview
          macro={resolved?.totalMacro ?? null}
          // ⭐️ は「いま選んでいる Identity」に付く。名前と並べて、何を ⭐️ にするのかを見せる (記録の編集中は出さない)
          pin={
            origin && !editingLog
              ? {
                  // チップと同じ言語の名前を出す (origin.label は辞書の既定言語)
                  label: identitiesInBucket.find((i) => i.id === origin.id)?.label ?? origin.label,
                  pinned: isPinned,
                  onToggle: handleTogglePin,
                  onCenterX: pinNoticeState.onCenterX,
                }
              : undefined
          }
        />
      }
      footerAccessory={pinNoticeState.accessory}
      headerRight={
        <View style={{ flexDirection: 'row', gap: t.spacing['3'], alignItems: 'center' }}>
          {editingLog ? (
            <IconButton
              icon="delete"
              size="lg"
              tone="danger"
              onPress={confirmDelete}
              accessibilityLabel={tr('identityLog.deleteA11y')}
              testID="ils-delete"
            />
          ) : null}
          <IconButton
            icon="close"
            size="lg"
            onPress={closeIdentityLogSheet}
            accessibilityLabel={tr('identityLog.closeA11y')}
            testID="ils-close"
          />
        </View>
      }
      // 高さはネイティブシートの detent (app/_layout.tsx の tallSheetOptions) で固定。
      // 中身の増減でシートが上下しないよう、はみ出しは本文の ScrollView が吸収する
      testID="identity-log-sheet"
    >
      {bucket && origin ? (
        // 食品ごとに中身の行数が違うので、切り替えは薄れて現れる形にする (並びが一瞬で入れ替わると引っかかって見える)
        // スワイプで切り替えたときは、指の向きに合わせて横から現れる
        <Reanimated.View
          // まとまりの中で種類チップを選び直したときは、チップの行ごと薄れて出直さないよう、まとまり単位で切り替える
          key={activeGroup?.key ?? origin.id}
          entering={(swipedFrom > 0 ? FadeInRight : swipedFrom < 0 ? FadeInLeft : FadeIn)
            .duration(duration.medium)
            .reduceMotion(ReduceMotion.System)}
        >
          {/* Attribute。種類が多い食品 (揚げもの単品・中華おかず) は、1段目にまとまり・2段目に中身の種類 */}
          {(() => {
            const attributeChips = origin.attributes && origin.attributes.length > 0 ? (
              <>
              {origin.attributeGroups ? (
                (() => {
                  const groups = origin.attributeGroups;
                  const activeGroup = groups.find((g) => !!attributeKey && g.attributeKeys.includes(attributeKey)) ?? groups[0];
                  const members = activeGroup.attributeKeys
                    .map((k) => origin.attributes?.find((a) => a.key === k))
                    .filter((a): a is NonNullable<typeof a> => !!a);
                  return (
                    <>
                      <ChipRow>
                        {groups.map((g) => (
                          <Chip
                            key={g.key}
                            label={g.label}
                            selected={g.key === activeGroup.key}
                            // まとまりを選んだら、その先頭 (= そのまとまりの代表) の種類にする
                            onPress={() => {
                              if (g.key !== activeGroup.key) handleSelectAttribute(g.attributeKeys[0]);
                            }}
                            size="compact"
                            testID={`ils-attr-group-${g.key}`}
                          />
                        ))}
                      </ChipRow>
                      {members.length > 1 ? (
                        <View>
                          {/* 1段目 (まとまり) と2段目 (中身) の境目。装飾の線なので border.subtle の hairline */}
                          <View
                            style={{
                              height: StyleSheet.hairlineWidth,
                              backgroundColor: t.colors.border.subtle,
                              marginVertical: t.spacing['3'],
                            }}
                            testID="ils-attr-group-divider"
                          />
                          <ChipRow>
                            {members.map((opt) => (
                              <Chip
                                key={opt.key}
                                label={opt.label}
                                selected={attributeKey === opt.key}
                                onPress={() => handleSelectAttribute(opt.key)}
                                size="compact"
                                testID={`ils-attr-${opt.key}`}
                              />
                            ))}
                          </ChipRow>
                        </View>
                      ) : null}
                    </>
                  );
                })()
              ) : (
                <ChipRow>
                  {origin.attributes.map((opt) => (
                    <Chip
                      key={opt.key}
                      label={opt.label}
                      selected={attributeKey === opt.key}
                      onPress={() => handleSelectAttribute(opt.key)}
                      size="compact"
                      testID={`ils-attr-${opt.key}`}
                    />
                  ))}
                </ChipRow>
              )}
              </>
            ) : null;
            // まとまり (パスタ / ピザ) の中の種類は、見出しの下のチップで選ぶ。その食品にさらに種類 (ペペロニ等) があれば、
            // 区切りの線の下に2段目として出す (揚げもの単品の2段と同じ見せ方)
            if (activeGroup && activeGroup.members.length > 1) {
              return (
                <Section title={tr('identityLog.sections.type')}>
                  <ChipRow>
                    {activeGroup.members.map((m) => (
                      <Chip
                        key={m.id}
                        label={m.chipLabel ?? m.label}
                        selected={m.id === origin.id}
                        onPress={() => {
                          if (m.id !== origin.id) handleSelectIdentity(m);
                        }}
                        size="compact"
                        testID={`ils-group-member-${m.id}`}
                      />
                    ))}
                  </ChipRow>
                  {attributeChips ? (
                    <View>
                      <View
                        style={{
                          height: StyleSheet.hairlineWidth,
                          backgroundColor: t.colors.border.subtle,
                          marginVertical: t.spacing['3'],
                        }}
                      />
                      {attributeChips}
                    </View>
                  ) : null}
                </Section>
              );
            }
            return attributeChips ? <Section title={tr('identityLog.sections.type')}>{attributeChips}</Section> : null;
          })()}

          {/* Style */}
          {origin.styles && origin.styles.length > 0 ? (
            <Section title={tr('identityLog.sections.cooking')}>
              <ChipRow>
                {origin.styles.map((opt) => (
                  <Chip
                    key={opt.key}
                    label={opt.label}
                    trailingIcon={
                      opt.migration?.openTargetSheet
                        ? 'chevronRight'
                        : opt.migration
                          ? 'redirect'
                          : undefined
                    }
                    selected={styleKey === opt.key}
                    onPress={() => handleSelectStyle(opt.key)}
                    size="compact"
                    testID={`ils-style-${opt.key}`}
                  />
                ))}
              </ChipRow>
            </Section>
          ) : null}

          {/* 中身を数えて入れる食品 (焼鳥・おでん): 量・トッピングの代わりに「− n ＋」の行 */}
          {countedSpec ? (
            <Section title={countedSpec.label}>
              {/* 案内は行より先に置く (行が多いと、下に置いた案内はスクロールしないと見えない) */}
              {countedSpec.hint ? (
                <Body size="sm" tone="secondary" style={{ marginBottom: t.spacing['3'] }} testID="ils-count-hint">
                  {countedSpec.hint}
                </Body>
              ) : null}
              <View style={{ gap: t.spacing['2'] }}>
                {countedSpec.addonIds.map((aid) => {
                  const ref = resolveAddonRef(aid);
                  const units = addons.find((a) => a.refId === aid)?.units ?? 0;
                  return (
                    <CountRow
                      key={aid}
                      label={getAddonLabel(aid)}
                      description={ref?.type === 'addon' ? ref.data.description : undefined}
                      count={units}
                      max={MAX_COUNTED_UNITS}
                      onChange={(n) => setAddonUnits(aid, n)}
                      decreaseA11yLabel={tr('amountEdit.decreaseA11y')}
                      increaseA11yLabel={tr('amountEdit.increaseA11y')}
                      testID={`ils-count-${aid}`}
                    />
                  );
                })}
              </View>
            </Section>
          ) : null}

          {/* Amount (振替先があればその実効 spec を使う) */}
          {countedSpec ? null : (() => {
            const amt = activeAmountSpec ?? getEffectiveAmountSpec(origin, attributeKey);
            const amtUnitLabel = amt.unitLabel ?? getUnitLabel(amt.unit, uiLanguage, displayAmountValue);
            const amountRefIdentity = amountBasis?.identity ?? origin;
            const primarySpec = effectiveAmount ?? getEffectiveAmountSpec(origin, attributeKey);
            // 量の単位の切り替え (個⇔g・枚⇔g・ゆで前⇔ゆで後) は、どれも2つが並ぶ同じトグルで出す。
            // 並び: 重さの状態は「ゆで前」が左 (代替の1が主単位の1より多い = 代替がゆで前)。単位は数える単位が左、g が右
            const isStatePair = !!(altAmountSpec?.stateLabel && primarySpec.stateLabel);
            const altFirst = altAmountSpec
              ? altAmountSpec.anchors
                ? true
                : isStatePair
                ? altAmountSpec.gramsPerUnit > 1
                : altAmountSpec.unit !== 'g'
              : false;
            const unitToggle = altAmountSpec
              ? (altFirst ? (['alt', 'primary'] as const) : (['primary', 'alt'] as const)).map((key) => {
                  const spec = key === 'alt' ? altAmountSpec : primarySpec;
                  return { key, label: (isStatePair ? spec.stateLabel : undefined) ?? spec.unitLabel ?? UNIT_LABELS[uiLanguage][spec.unit] };
                })
              : null;
            // 重さの状態はトグルが示すので、数字の横の単位は g だけにする (記録の一覧は「80g ゆで前」のまま)
            const stepperUnitLabel = isStatePair ? UNIT_LABELS[uiLanguage][amt.unit] : amtUnitLabel;
            // 「いつもの」は主単位の量。oz 表示では換算して出し、押したら元の量をそのまま使う
            const visibleUsual = !isAltMode
              ? usualAmount
              : altAmountSpec?.anchors && usualAmount !== undefined
                ? toAltAmount(altAmountSpec, usualAmount)
                : undefined;
            const hasChipRow = (amt.chips && amt.chips.length > 0) || visibleUsual !== undefined || !!altAmountSpec;
            return (
          <Section title={tr('identityLog.sections.amount')}>
            {hasChipRow ? (
              <ChipRow>
                {withUsualChip(amt.chips ?? [], visibleUsual).map((c) =>
                  c.isUsual ? (
                    <Chip
                      key="usual"
                      label={tr('identityLog.usualAmount')}
                      selected={displayAmountValue === c.value}
                      onPress={() => (isAltMode && usualAmount !== undefined ? setAmountValue(usualAmount) : handleSelectAmountChip(c.value))}
                      size="compact"
                      testID="ils-amount-usual"
                    />
                  ) : (
                    <Chip
                      key={`${c.label}-${c.value}`}
                      label={chipDisplayLabel(c.label, amt.unitLabel, amt.unit, uiLanguage)}
                      selected={displayAmountValue === c.value}
                      onPress={() => handleSelectAmountChip(c.value)}
                      size="compact"
                      testID={`ils-amount-${c.value}`}
                    />
                  ),
                )}
                {/* 単位の切り替えは量のチップと同じ行の右端 (行を増やさない) */}
                {unitToggle ? (
                  <SegmentedControl
                    options={unitToggle}
                    value={isAltMode ? 'alt' : 'primary'}
                    onChange={(key) => setAmountModeAlt(key === 'alt')}
                    height={32}
                    padding={2}
                    fontSize={t.typography.fontSize.sm}
                    style={{ width: 128, marginLeft: 'auto', alignSelf: 'center' }}
                    testID="ils-amount-mode-toggle"
                  />
                ) : null}
              </ChipRow>
            ) : null}
            {/* [ 値 (タップでキーボード入力) ]  [−][＋] (My食品の記録シートと共通。components/AmountStepperRow.tsx) */}
            <AmountStepperRow
              value={displayAmountValue}
              unitLabel={stepperUnitLabel}
              onPressValue={openAmountSheet}
              onStep={stepAmount}
              atMin={atAmountMin}
              atMax={atAmountMax}
              valueA11yLabel={tr('dishEntry.a11yAmountChange', { value: displayAmountValue, unit: amtUnitLabel })}
              testIDPrefix="ils-amount"
              style={{ marginTop: hasChipRow ? t.spacing['2'] : 0 }}
            />
            {/* amount-spec: identity-level — referenceDescription は Identity 基準量の説明 (例: 1個=衣+主菜) なので、単位と数え方 (個/枚) が Identity 共通のときだけ出す */}
            {amountRefIdentity.referenceDescription && amt.unit === amountRefIdentity.amount.unit && (amt.unitLabel ?? '') === (amountRefIdentity.amount.unitLabel ?? '') ? (
              <Caption tone="tertiary" style={{ marginTop: t.spacing['2'] }} testID="ils-amount-ref">
                {tr('identityLog.amountRefPrefix')}: {amountRefIdentity.referenceDescription}
              </Caption>
            ) : null}
            {/* 種類ごとの説明 (例: 青魚 → 鮭・サバ・ぶり…)。種類を持たない食品は食品の説明 (例: 肉系ピザ → ペペロニ…)。
                量の下、上の基準量の説明と同じ位置に出す */}
            {(() => {
              const description = origin.attributes?.find((a) => a.key === attributeKey)?.description ?? origin.description;
              return description ? (
                <Body size="sm" tone="secondary" style={{ marginTop: t.spacing['2'] }} testID="ils-attr-description">
                  {description}
                </Body>
              ) : null;
            })()}
          </Section>
            );
          })()}

          {/* Add-ons */}
          {!countedSpec && visibleAddonIds.length > 0 ? (
            <Section title={tr('identityLog.sections.topping')}>
              <ChipRow>
                {visibleAddonIds.map((aid) => {
                  const units = addons.find((a) => a.refId === aid)?.units ?? 0;
                  return (
                    <CountChip
                      key={aid}
                      label={getAddonLabel(aid)}
                      count={units}
                      max={MAX_ADDON_UNITS}
                      onChange={(n) => setAddonUnits(aid, n)}
                      testID={`ils-addon-${aid}`}
                    />
                  );
                })}
              </ChipRow>
              {includedAddonLabels.length > 0 ? (
                <Caption tone="secondary" style={{ marginTop: t.spacing['2'] }} testID="ils-addon-included-note">
                  {/* i18n-ignore: 区切りの中黒のみ。次の行 */}
                  {tr('identityLog.includedAddonNote', { names: includedAddonLabels.join(uiLanguage === 'ja' ? '・' : ', ') })}
                </Caption>
              ) : null}
            </Section>
          ) : null}

          {/* Migration hint */}
          {resolved?.confirmMessage ? (
            <View
              style={{
                marginBottom: t.spacing['3'],
                padding: t.spacing['3'],
                backgroundColor: t.colors.surface.raised,
                borderRadius: t.radius.md,
              }}
            >
              <Caption tone="secondary">→ {resolved.confirmMessage}</Caption>
            </View>
          ) : null}

          {/* Macro preview (kcal + PFC) is rendered in the footer's left slot
              via `footerLeft={<FooterPreview ... />}`, EC-cart style. */}
        </Reanimated.View>
      ) : null}
    </TallSheetScreen>
  );
}
