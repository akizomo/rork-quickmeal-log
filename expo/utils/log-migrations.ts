/**
 * log-migrations.ts — 保存済みの記録・履歴の「量」を、DB 修正に合わせて移行する。
 *
 * なぜ要るか: FoodLog は `amountValue` (数) と `attrKey` だけを保存し、単位の解釈は
 * 「いまの DB の amount spec」に委ねている。種類の既定量・単位を入れ替える DB 修正
 * (例: ロースかつ「3個」→「1枚」) をすると、保存済みの `amountValue: 3` が 3枚 = 3倍の
 * kcal として読まれ、記録を開いて保存し直しただけで数値が壊れる。
 * そこで **値を新しい単位に換算し直す**。保存済みの macro (kcal/PFC) は変えない
 * (記録した時点の事実なので)。換算が正しければ、新しい spec で再計算しても macro は変わらない。
 *
 * 冪等性: `settings.appliedMigrations` に適用済みIDを残す。同じ移行は二度と走らない。
 *   (値の換算は「1回だけ」が前提で、二重に掛けると壊れる)
 *
 * 新しい移行の足し方:
 *   1. DB の amount spec を直す (constants/identity/*.ts)
 *   2. ここに AmountRescaleRule を持つ移行を足し、MIGRATIONS に登録する (IDは新規に)
 *   3. db-invariants.test.ts の KNOWN_ANCHOR_VIOLATIONS から該当項目を外す
 *   4. log-migrations.test.ts に「旧データ → 新データ」のケースを足す
 */
import { getBucketDef, getIdentity, resolveAddonRef } from '@/constants/identity';
import type { BucketKey } from '@/types/identity';
import type { AppSettings, FoodLog } from '@/types/nutrition';
import type { QuickLogHistoryMap, QuickLogSelection } from '@/types/quick-log';
import { buildAmountLabel } from './identity-log-bridge';
import { HISTORY_PER_CATEGORY_LIMIT } from './quick-log-history';

/** 旧い amountValue に scale を掛けると、新しい amount spec での値になる。 */
export interface AmountRescaleRule {
  identityId: string;
  /** 省略 = その食品のすべての記録 (食品全体の単位を変えたとき。例: バーガー % → 個) */
  attrKey?: string;
  /** 新しい値 = 旧い値 × scale (新既定量 / 旧既定量) */
  scale: number;
}

/**
 * 廃止した Identity や種類を、別の Identity (の種類) に回収したときの付け替え。
 * 量の単位と数値は据え置く (回収先が同じ単位・同じ既定量を持つ前提)。
 * 保存済みの macro は変えない。
 */
export interface IdentityRemapRule {
  fromIdentityId: string;
  /** 指定すると、その種類の記録だけを移す (Identity は残る)。省略 = Identity ごと */
  fromAttrKey?: string;
  toIdentityId: string;
  /** 省略 = 回収先に種類が無い */
  toAttrKey?: string;
  /**
   * 回収先で、元の料理をトッピングで表すとき (カツカレー → カレー + カツ)。記録の appliedAddons に足す。
   * 足す値はいまの DB の Add-on の値 (記録を開き直したとき、元の合計に戻るよう DB 側を合わせておく)。
   * 保存済みの合計 macro は変えない。履歴 (⭐️) はトッピングを持たないので足さない。
   */
  addAddonIds?: string[];
}

export interface DataMigration {
  id: string;
  description: string;
  amountRescale: AmountRescaleRule[];
  /** 廃止した Identity の付け替え。省略 = なし。amountRescale より先に適用する。 */
  identityRemap?: IdentityRemapRule[];
  /** ボタン (バケット) の組み替え。記録と履歴の所属を、いまの Identity のボタンに合わせる */
  rebucket?: boolean;
}

export const MIGRATIONS: DataMigration[] = [
  {
    id: 'amount-units-2026-10-22',
    description:
      '揚げもの・粉ものの数える単位を実物に合わせる。ロースかつ/ヒレかつ 3個→1枚、メンチカツ/コロッケ 3個→1個、たこ焼き 1枚→8個 (macro は据え置き)', // i18n-ignore: 開発者向けの説明 (UI には出さない)
    amountRescale: [
      // 旧: 既定 3個 = 1枚ぶんの macro (501kcal)。新: 既定 1枚。3個 → 1枚。
      { identityId: 'fried_main', attrKey: 'tonkatsu', scale: 1 / 3 },
      { identityId: 'fried_main', attrKey: 'tonkatsu_hire', scale: 1 / 3 },
      // 旧: 既定 3個 の macro は実は1個ぶんの値。新: 既定 1個。
      { identityId: 'fried_main', attrKey: 'menchi', scale: 1 / 3 },
      { identityId: 'fried_main', attrKey: 'korokke', scale: 1 / 3 },
      // 旧: 既定 1枚 = たこ焼き8個ぶん (418kcal)。新: 既定 8個。1枚 → 8個。
      { identityId: 'okonomi', attrKey: 'takoyaki', scale: 8 },
    ],
  },
  {
    id: 'maki-thin-cut-2026-10-24',
    description: '細巻を「本」から「切」で数える。1本 = 6切 (macro は据え置き)', // i18n-ignore: 開発者向けの説明 (UI には出さない)
    amountRescale: [{ identityId: 'maki', attrKey: 'maki_thin', scale: 6 }],
  },
  {
    id: 'fold-oden-fresh-roll-2026-11-21',
    description: '「定食・単品・汁」の一覧を整理するため、おでんを鍋もの、生春巻きを点心の種類に回収する (量・macro は据え置き)', // i18n-ignore: 開発者向けの説明 (UI には出さない)
    amountRescale: [],
    identityRemap: [
      { fromIdentityId: 'oden', toIdentityId: 'nabe', toAttrKey: 'oden' },
      { fromIdentityId: 'fresh_roll', toIdentityId: 'tenshin', toAttrKey: 'fresh_roll' },
    ],
  },
  {
    id: 'fold-negitoro-2026-11-27',
    description: 'ねぎとろ丼を牛丼系の種類から海鮮丼へ移す (量・macro は据え置き)', // i18n-ignore: 開発者向けの説明 (UI には出さない)
    amountRescale: [],
    identityRemap: [{ fromIdentityId: 'gyudon_class', fromAttrKey: 'negitoro', toIdentityId: 'kaisendon' }],
  },
  {
    id: 'move-somen-2026-11-27',
    description: 'そうめんを一皿料理から食材の麺の種類に移す。量は % からゆで麺の g へ換算し、macro は据え置き', // i18n-ignore: 開発者向けの説明 (UI には出さない)
    // 旧: 100% = 1人前 (乾麺100g)。新: ゆで 270g
    amountRescale: [{ identityId: 'noodle_udon', attrKey: 'somen', scale: 2.7 }],
    identityRemap: [{ fromIdentityId: 'somen', toIdentityId: 'noodle_udon', toAttrKey: 'somen' }],
  },
  {
    id: 'fold-tempura-yaki-udon-2026-11-27',
    description: '天ぷら麺と焼うどんを、うどん・そばの種類に移す (量・macro は据え置き)', // i18n-ignore: 開発者向けの説明 (UI には出さない)
    amountRescale: [],
    identityRemap: [
      // 種類を指定した規則を先に。最後の1件が残り (天そば・種類なし) を受ける
      { fromIdentityId: 'tempura_noodle', fromAttrKey: 'tempura_udon', toIdentityId: 'udon', toAttrKey: 'tempura' },
      { fromIdentityId: 'tempura_noodle', fromAttrKey: 'nabe_yaki', toIdentityId: 'udon', toAttrKey: 'nabe_yaki' },
      { fromIdentityId: 'tempura_noodle', toIdentityId: 'soba', toAttrKey: 'tempura' },
      { fromIdentityId: 'yaki_udon', toIdentityId: 'udon', toAttrKey: 'yaki' },
    ],
  },
  {
    id: 'rebucket-dishes-2026-11-27',
    description: 'ボタンの組み替え (パスタ・ピザの統合、定食・単品・汁の分割) と、食品の移動に所属を合わせる', // i18n-ignore: 開発者向けの説明 (UI には出さない)
    amountRescale: [],
    rebucket: true,
  },
  {
    id: 'count-units-2026-12-02',
    description: 'ふだんの数え方に量の単位を合わせる。バーガー %→個、その他の果物 個→g、梅干し g→個 (macro は据え置き)', // i18n-ignore: 開発者向けの説明 (UI には出さない)
    amountRescale: [
      // 旧: 1個 = 100%。新: 1個。
      { identityId: 'burger', scale: 1 / 100 },
      { identityId: 'burger_big', scale: 1 / 100 },
      // 旧: 1個 (60kcal)。新: 100g (55kcal)。1個 ≒ 100g とみなす。
      { identityId: 'fruit_other', scale: 100 },
      // 旧: g。新: 1個 ≒ 10g。
      { identityId: 'pickles', attrKey: 'ume', scale: 1 / 10 },
    ],
  },
  {
    id: 'fold-curry-2026-12-08',
    description:
      'カレーの見出しを「カレー」1つにまとめる。カツカレー → カレー + カツ、バターチキン → エスニック 肉系、スープカレー・グリーン → スープカレー / エスニック ココナッツ系、ドライカレー → キーマ・ドライ (量・macro は据え置き)', // i18n-ignore: 開発者向けの説明 (UI には出さない)
    amountRescale: [],
    identityRemap: [
      { fromIdentityId: 'katsu_curry', toIdentityId: 'curry_class', toAttrKey: 'curry', addAddonIds: ['katsu_add'] },
      { fromIdentityId: 'butter_chicken', toIdentityId: 'curry_class', toAttrKey: 'ethnic_meat' },
      // 種類を指定した規則を先に。残り (スープカレー・種類なし) は最後の1件が受ける
      { fromIdentityId: 'soup_curry', fromAttrKey: 'green', toIdentityId: 'curry_class', toAttrKey: 'ethnic_coconut' },
      { fromIdentityId: 'soup_curry', toIdentityId: 'curry_class', toAttrKey: 'soup' },
      { fromIdentityId: 'curry_class', fromAttrKey: 'dry', toIdentityId: 'curry_class', toAttrKey: 'keema' },
      // 旧 シチュー (curry_class/stew) は付け替えない。旧値はご飯200g込みで、汁物・スープのシチュー (ご飯別) に
      // 移すと、開き直したときにご飯ぶんが消える。記録の合計はそのまま残る (種類は既定のカレーライスとして開く)
    ],
  },
  {
    id: 'fold-name-mismatch-2026-12-08',
    description:
      '名前と中身の食い違いを直す。フォー → 独立、ロールキャベツ → 煮もの・煮込み、バインミー・ピタサンド → サンドイッチ (量・macro は据え置き)', // i18n-ignore: 開発者向けの説明 (UI には出さない)
    amountRescale: [],
    identityRemap: [
      { fromIdentityId: 'ramen_light', fromAttrKey: 'pho', toIdentityId: 'pho' },
      { fromIdentityId: 'meat_solo', fromAttrKey: 'cabbage_roll', toIdentityId: 'washoku_okazu', toAttrKey: 'cabbage_roll' },
      { fromIdentityId: 'hot_dog_pita', fromAttrKey: 'banh_mi', toIdentityId: 'cold_sand', toAttrKey: 'banh_mi' },
      { fromIdentityId: 'hot_dog_pita', fromAttrKey: 'pita', toIdentityId: 'cold_sand', toAttrKey: 'pita' },
    ],
  },
];

const round2 = (n: number): number => Math.round(n * 100) / 100;

function findRule(rules: AmountRescaleRule[], identityId: string | undefined, attrKey: string | undefined): AmountRescaleRule | undefined {
  if (!identityId) return undefined;
  // 種類を指す規則は、その種類の記録だけ。種類を省いた規則は、その食品のすべての記録
  return rules.find((r) => r.identityId === identityId && (r.attrKey === undefined || r.attrKey === attrKey));
}

function relabel(identityId: string, attrKey: string | undefined, value: number, fallback: string | undefined): string | undefined {
  const identity = getIdentity(identityId);
  // 表示ラベルは再生成する。DB に無い Identity (廃止済み等) は触らない。
  return identity ? buildAmountLabel(identity, attrKey, value, 'ja') : fallback;
}

function findRemap(remaps: IdentityRemapRule[], identityId: string | undefined, attrKey: string | undefined): IdentityRemapRule | undefined {
  if (!identityId) return undefined;
  return remaps.find((r) => r.fromIdentityId === identityId && (r.fromAttrKey === undefined || r.fromAttrKey === attrKey));
}

export function remapLog(log: FoodLog, remaps: IdentityRemapRule[]): FoodLog {
  const to = findRemap(remaps, log.identityId, log.attrKey);
  const originTo = findRemap(remaps, log.originIdentityId, log.attrKey);
  if (!to && !originTo) return log;
  const next: FoodLog = { ...log };
  if (to) {
    next.identityId = to.toIdentityId;
    next.attrKey = to.toAttrKey;
    for (const id of to.addAddonIds ?? []) {
      const ref = resolveAddonRef(id);
      if (ref?.type !== 'addon' || next.appliedAddons?.some((a) => a.refId === id)) continue;
      next.appliedAddons = [...(next.appliedAddons ?? []), { refId: id, refType: 'addon', units: 1, addedMacro: { ...ref.data.addedMacro } }];
    }
  }
  if (originTo) next.originIdentityId = originTo.toIdentityId;
  return next;
}

export function remapHistory(history: QuickLogHistoryMap, remaps: IdentityRemapRule[]): QuickLogHistoryMap {
  const out: QuickLogHistoryMap = {};
  for (const [key, list] of Object.entries(history)) {
    out[key] = list.map((sel: QuickLogSelection) => {
      const to = findRemap(remaps, sel.subcategoryKey, sel.attrKey);
      if (!to) return sel;
      return { ...sel, subcategoryKey: to.toIdentityId, attrKey: to.toAttrKey as QuickLogSelection['attrKey'] };
    });
  }
  return out;
}

/** ⭐️ のピン留め・非表示の Identity ID を付け替える。付け替えで重複したら先に出た方を残す。 */
export function remapIdList(ids: string[] | undefined, remaps: IdentityRemapRule[]): string[] | undefined {
  if (!ids) return ids;
  // 種類だけを移した付け替えは対象外 (元の Identity は残っている)
  const mapped = ids.map((id) => findRemap(remaps, id, undefined)?.toIdentityId ?? id);
  return mapped.filter((id, i) => mapped.indexOf(id) === i);
}

/** 廃止したボタン。ここか現行のボタンを指す記録だけを組み替える (直接入力などの独自キーは触らない) */
const RETIRED_BUCKETS = ['pizza'];

function movedBucket(identityId: string | undefined, current: string) {
  const identity = identityId ? getIdentity(identityId) : undefined;
  if (!identity) return undefined;
  if (!getBucketDef(current as BucketKey) && !RETIRED_BUCKETS.includes(current)) return undefined;
  const bucket = getBucketDef(identity.primaryHome.bucket);
  return bucket && bucket.key !== current ? bucket : undefined;
}

export function rebucketLog(log: FoodLog): FoodLog {
  const bucket = movedBucket(log.identityId, log.categoryKey);
  if (!bucket) return log;
  return { ...log, mode: bucket.tab, categoryKey: bucket.key, categoryLabel: bucket.label };
}

/** 履歴はボタンごと (料理は `dish:<key>`) に持つので、移った分を新しいキーへ入れ直す */
export function rebucketHistory(history: QuickLogHistoryMap): QuickLogHistoryMap {
  const out: QuickLogHistoryMap = {};
  const received = new Set<string>();
  for (const [key, list] of Object.entries(history)) {
    for (const sel of list) {
      const bucket = movedBucket(sel.subcategoryKey, sel.categoryKey);
      const to = bucket ? (bucket.tab === 'dish' ? `dish:${bucket.key}` : bucket.key) : key;
      (out[to] ??= []).push(bucket ? { ...sel, categoryKey: bucket.key } : sel);
      if (bucket) received.add(to);
    }
  }
  // 合流した並びは新しい順に直し、件数の上限をそろえる
  for (const key of received) {
    out[key] = [...out[key]!]
      .sort((a, b) => String(b.loggedAtISO ?? '').localeCompare(String(a.loggedAtISO ?? '')))
      .slice(0, HISTORY_PER_CATEGORY_LIMIT);
  }
  return out;
}

export function migrateLog(log: FoodLog, rules: AmountRescaleRule[]): FoodLog {
  const rule = findRule(rules, log.identityId, log.attrKey);
  // amountValue 無し = 既定量で記録した古いログ。既定量は新 spec の既定と同じ macro を指すので換算不要。
  if (!rule || log.amountValue === undefined) return log;
  const value = round2(log.amountValue * rule.scale);
  return { ...log, amountValue: value, amountLabel: relabel(rule.identityId, log.attrKey, value, log.amountLabel) };
}

export function migrateHistory(history: QuickLogHistoryMap, rules: AmountRescaleRule[]): QuickLogHistoryMap {
  const out: QuickLogHistoryMap = {};
  for (const [key, list] of Object.entries(history)) {
    out[key] = list.map((sel: QuickLogSelection) => {
      // Identity-first 由来のエントリは subcategoryKey = recordIdentity.id
      const rule = findRule(rules, sel.subcategoryKey, sel.attrKey);
      if (!rule) return sel;
      const value = round2(sel.amountValue * rule.scale);
      return { ...sel, amountValue: value, amountLabel: relabel(rule.identityId, sel.attrKey, value, sel.amountLabel) };
    });
  }
  return out;
}

export interface MigratableState {
  logs: FoodLog[];
  settings: AppSettings;
}

/**
 * 未適用の移行を順に適用する。1つも適用しなければ入力をそのまま返し、changed=false。
 * changed=true のときは、呼び出し側が**直ちに永続化**すること (永続化前に落ちると、次回起動で
 * 同じ換算を二重に掛ける)。
 */
export function applyDataMigrations<T extends MigratableState>(state: T, migrations: DataMigration[] = MIGRATIONS): { state: T; changed: boolean } {
  const applied = new Set(state.settings.appliedMigrations ?? []);
  const pending = migrations.filter((m) => !applied.has(m.id));
  if (pending.length === 0) return { state, changed: false };

  let logs = state.logs;
  let history = (state.settings.quickLogHistory ?? {}) as QuickLogHistoryMap;
  let pins = state.settings.frequentPins;
  let hidden = state.settings.frequentHidden;
  for (const m of pending) {
    const remaps = m.identityRemap ?? [];
    if (remaps.length > 0) {
      logs = logs.map((l) => remapLog(l, remaps));
      history = remapHistory(history, remaps);
      pins = remapIdList(pins, remaps);
      hidden = remapIdList(hidden, remaps);
    }
    logs = logs.map((l) => migrateLog(l, m.amountRescale));
    history = migrateHistory(history, m.amountRescale);
    if (m.rebucket) {
      logs = logs.map(rebucketLog);
      history = rebucketHistory(history);
    }
    applied.add(m.id);
  }
  return {
    state: {
      ...state,
      logs,
      settings: {
        ...state.settings,
        quickLogHistory: history,
        frequentPins: pins,
        frequentHidden: hidden,
        appliedMigrations: [...applied],
      },
    },
    changed: true,
  };
}
