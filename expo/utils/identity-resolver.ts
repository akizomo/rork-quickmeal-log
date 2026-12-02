/**
 * Identity-first resolver — translates a user's selection (Identity + Attribute
 * + Style + Add-ons + amount) into a final IdentityLogDraft, applying:
 *
 *   1. PFC migration (Style > Attribute priority)
 *   2. Multiplicative attribute / style factors
 *   3. Amount scaling against the recordIdentity's default
 *   4. Add-on macro accumulation (pure Addon or Identity流用 asAddon)
 *
 * Spec: docs/IA-identity-spec.md §3 (migrations), §5 (add-ons), §6 (amount)
 */

import { Macro } from '@/types/nutrition';
import {
  AppliedAddon,
  AttributeOption,
  Identity,
  IdentityLogDraft,
  MacroFactor,
  MigrationTarget,
  StyleOption,
} from '@/types/identity';
import { getIdentity, resolveAddonRef } from '@/constants/identity';
import { getCountedSpec, getEffectiveAmountSpec } from '@/utils/identity-attribute';

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface ResolveAddonInput {
  refId: string;
  refType: 'identity' | 'addon';
  units: number;
}

export interface ResolveInput {
  /** Origin Identity (the chip the user tapped). */
  originIdentityId: string;
  /** User-selected attribute key on the origin Identity, if any. */
  attributeKey?: string;
  /** User-selected style key on the origin Identity, if any. */
  styleKey?: string;
  /** Amount in the Identity's unit. Falls back to `Identity.amount.default`. */
  amountValue?: number;
  /** Add-ons stacked on top of the base. */
  addons?: ResolveAddonInput[];
}

export interface ResolveResult extends IdentityLogDraft {
  /** UI confirmation message — populated only when migration carried one. */
  confirmMessage?: string;
}

/**
 * Pure resolver. No side effects, no I/O — safe to call from `useMemo`.
 *
 * Throws when `originIdentityId` (or a migration target) is missing from the
 * registry — this signals a data-integrity bug, not a runtime user error.
 */
export function resolveLog(input: ResolveInput): ResolveResult {
  const origin = requireIdentity(input.originIdentityId);

  // 1. Resolve migration (Style > Attribute > none)
  const styleMigration = findMigrationOnStyle(origin, input.styleKey);
  const attributeMigration = styleMigration
    ? undefined
    : findMigrationOnAttribute(origin, input.attributeKey);
  const migration = styleMigration ?? attributeMigration;

  // 2. Determine the recordIdentity and the effective attribute/style on it
  const recordIdentity = migration ? requireIdentity(migration.identityKey) : origin;

  const effectiveAttributeKey = migration
    ? migration.attributeKey ?? defaultKeyOf(recordIdentity.attributes)
    : input.attributeKey ?? defaultKeyOf(recordIdentity.attributes);

  const effectiveStyleKey = migration
    ? defaultKeyOf(recordIdentity.styles)
    : input.styleKey ?? defaultKeyOf(recordIdentity.styles);

  // 3. Compute base macro:
  //      defaultMacro × attribute factor × style factor + macroDelta × amount factor
  //
  // macroDelta は factor の後・量スケールの前に足す。factor は純粋な乗算なので
  // carbs: 0 のベース (生魚等) に煮汁・たれの糖質を足せないため (types/identity.ts
  // の MacroDelta 参照)。量スケールの前に足すことで、2切なら煮汁も2倍になる。
  let macro: Macro = { ...recordIdentity.defaultMacro };

  const attributeOption = findOption(recordIdentity.attributes, effectiveAttributeKey);
  if (attributeOption?.factor) {
    macro = applyFactor(macro, attributeOption.factor);
  }

  const styleOption = findOption(recordIdentity.styles, effectiveStyleKey);
  if (styleOption?.factor) {
    macro = applyFactor(macro, styleOption.factor);
  }

  if (attributeOption?.macroDelta) {
    macro = addMacro(macro, attributeOption.macroDelta);
  }
  if (styleOption?.macroDelta) {
    macro = addMacro(macro, styleOption.macroDelta);
  }

  // Amount handling: callers are expected to size `amountValue` against the
  // recordIdentity's unit (e.g. once a migration routes 鶏むね→唐揚げ, the
  // caller re-bases the amount to fried_main's "piece" unit *before* calling
  // resolveLog — see IdentityLogSheet's amount-basis tracking). This function
  // just honors whatever was passed in.
  // 量は「種類(Attribute)別の実効 amount spec」の default を基準にスケールする。
  // 種類に amount 上書きが無ければ Identity.amount にフォールバックするので、
  // 既存データの計算結果は不変。種類別 default を入れたとき UI と一致する。
  const effectiveAmountSpec = getEffectiveAmountSpec(recordIdentity, effectiveAttributeKey);
  const amountValue = input.amountValue ?? effectiveAmountSpec.default;
  const amountFactor = amountValue / effectiveAmountSpec.default;
  if (amountFactor !== 1) {
    macro = multiplyMacro(macro, amountFactor);
  }

  // 中身を数えて入れる食品 (焼鳥・おでん) は、記録が中身 (Add-on) の合計そのもの。
  // 本体のマクロは「器」で、量 (amountValue) は中身の合計数の表示用なので足さない。
  const baseMacro = getCountedSpec(recordIdentity, effectiveAttributeKey)
    ? { kcal: 0, protein: 0, fat: 0, carbs: 0 }
    : roundMacro(macro);

  // 4. Add-ons
  const appliedAddons: AppliedAddon[] = (input.addons ?? [])
    .map((a) => resolveSingleAddon(a))
    .filter((x): x is AppliedAddon => x !== undefined);

  const addonsMacro = appliedAddons.reduce<Macro>(
    (acc, a) => addMacro(acc, a.addedMacro),
    { kcal: 0, protein: 0, fat: 0, carbs: 0 }
  );

  const totalMacro = roundMacro(addMacro(baseMacro, addonsMacro));

  return {
    originIdentityId: origin.id,
    recordIdentityId: recordIdentity.id,
    attributeKey: effectiveAttributeKey,
    styleKey: migration ? undefined : input.styleKey ?? effectiveStyleKey,
    amountValue,
    baseMacro,
    addons: appliedAddons.length > 0 ? appliedAddons : undefined,
    totalMacro,
    confirmMessage: migration?.confirmMessage,
  };
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function requireIdentity(id: string): Identity {
  const found = getIdentity(id);
  if (!found) {
    throw new Error(`identity-resolver: unknown Identity id "${id}"`);
  }
  return found;
}

function findMigrationOnStyle(identity: Identity, styleKey?: string): MigrationTarget | undefined {
  if (!styleKey) return undefined;
  const opt = findOption(identity.styles, styleKey);
  return opt?.migration;
}

function findMigrationOnAttribute(
  identity: Identity,
  attributeKey?: string
): MigrationTarget | undefined {
  if (!attributeKey) return undefined;
  const opt = findOption(identity.attributes, attributeKey);
  return opt?.migration;
}

function findOption<T extends AttributeOption | StyleOption>(
  options: T[] | undefined,
  key: string | undefined
): T | undefined {
  if (!options || !key) return undefined;
  return options.find((o) => o.key === key);
}

function defaultKeyOf<T extends AttributeOption | StyleOption>(options?: T[]): string | undefined {
  if (!options || options.length === 0) return undefined;
  return options.find((o) => o.isDefault)?.key ?? options[0].key;
}

function applyFactor(macro: Macro, factor: MacroFactor): Macro {
  return {
    kcal: macro.kcal * (factor.kcal ?? 1),
    protein: macro.protein * (factor.protein ?? 1),
    fat: macro.fat * (factor.fat ?? 1),
    carbs: macro.carbs * (factor.carbs ?? 1),
  };
}

function multiplyMacro(macro: Macro, k: number): Macro {
  return {
    kcal: macro.kcal * k,
    protein: macro.protein * k,
    fat: macro.fat * k,
    carbs: macro.carbs * k,
  };
}

function addMacro(a: Macro, b: Macro): Macro {
  return {
    kcal: a.kcal + b.kcal,
    protein: a.protein + b.protein,
    fat: a.fat + b.fat,
    carbs: a.carbs + b.carbs,
  };
}

function roundMacro(m: Macro): Macro {
  return {
    kcal: round1(m.kcal),
    protein: round1(m.protein),
    fat: round1(m.fat),
    carbs: round1(m.carbs),
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function resolveSingleAddon(input: ResolveAddonInput): AppliedAddon | undefined {
  const ref = resolveAddonRef(input.refId);
  if (!ref) return undefined;

  const units = Math.max(0, input.units);
  if (units === 0) return undefined;

  if (ref.type === 'addon') {
    return {
      refId: input.refId,
      refType: 'addon',
      units,
      addedMacro: roundMacro(multiplyMacro(ref.data.addedMacro, units)),
    };
  }

  // Identity-flavored asAddon
  const identity = getIdentity(ref.identityId);
  const asAddon = identity?.asAddon;
  if (!asAddon) return undefined;

  return {
    refId: input.refId,
    refType: 'identity',
    units,
    addedMacro: roundMacro(multiplyMacro(asAddon.addedMacro, units)),
  };
}
