/**
 * 保存済みの記録・履歴の量の移行 (utils/log-migrations.ts)。
 * 「旧データ → 新データ」の実物のケースで、(1) macro を変えずに量だけ換算する、
 * (2) 新しい DB 仕様で再計算しても macro が変わらない (= 換算が正しい)、(3) 冪等、を検査する。
 */
import { getIdentity } from '@/constants/identity';
import type { AppSettings, FoodLog } from '@/types/nutrition';
import type { QuickLogHistoryMap } from '@/types/quick-log';
import { applyDataMigrations, MIGRATIONS, migrateHistory, migrateLog, remapHistory, remapIdList, remapLog } from './log-migrations';
import { resolveLog } from './identity-resolver';

const RULES = MIGRATIONS.flatMap((m) => m.amountRescale);

function oldLog(over: Partial<FoodLog>): FoodLog {
  return {
    id: 'l1',
    date: '2026-10-01',
    timestamp: '2026-10-01T12:00:00.000Z',
    mealSlot: 'lunch',
    mode: 'dish',
    categoryKey: 'misc_dish',
    categoryLabel: '定食・単品・汁',
    macro: { kcal: 0, protein: 0, fat: 0, carbs: 0 },
    ...over,
  } as FoodLog;
}

const settings = (over: Partial<AppSettings> = {}) => ({ ...over }) as AppSettings;

describe('量の移行 — 旧データを新しい単位に換算する', () => {
  it.each([
    // [Identity, 種類, 旧amountValue, 新amountValue, 新しいラベル]
    ['fried_main', 'tonkatsu', 3, 1, '1枚'],
    ['fried_main', 'tonkatsu', 6, 2, '2枚'],
    ['fried_main', 'tonkatsu_hire', 3, 1, '1枚'],
    ['fried_main', 'menchi', 3, 1, '1個'],
    ['fried_main', 'menchi', 9, 3, '3個'],
    ['fried_main', 'korokke', 3, 1, '1個'],
    ['okonomi', 'takoyaki', 1, 8, '8個'],
    ['okonomi', 'takoyaki', 0.5, 4, '4個'],
    ['maki', 'maki_thin', 1, 6, '6切'],
    ['maki', 'maki_thin', 2, 12, '12切'],
    ['okonomi', 'takoyaki', 2, 16, '16個'],
  ])('%s/%s: %s → %s', (identityId, attrKey, from, to, label) => {
    const migrated = migrateLog(oldLog({ identityId, attrKey, amountValue: from, amountLabel: 'OLD' }), RULES);
    expect(migrated.amountValue).toBe(to);
    expect(migrated.amountLabel).toBe(label);
  });

  it('保存済みの macro / baseMacro は変えない (記録した時点の事実)', () => {
    const macro = { kcal: 501, protein: 22, fat: 30, carbs: 18 };
    const log = oldLog({ identityId: 'fried_main', attrKey: 'tonkatsu', amountValue: 3, macro, baseMacro: macro });
    const migrated = migrateLog(log, RULES);
    expect(migrated.macro).toEqual(macro);
    expect(migrated.baseMacro).toEqual(macro);
  });

  it('換算後の値を新しい DB で再計算すると、旧い記録時の macro と一致する (換算の正しさ)', () => {
    // 旧仕様で記録された値 (旧 spec: 既定 3個 で resolver が出した値) を再現できる必要があるので、
    // 旧い「3個 × 係数」と同じ macro = 新しい「1枚」の macro であることを、macro の基準で確認する。
    for (const [identityId, attrKey, oldAmount, oldDefault] of [
      ['fried_main', 'tonkatsu', 3, 3],
      ['fried_main', 'menchi', 3, 3],
      ['fried_main', 'korokke', 3, 3],
      ['okonomi', 'takoyaki', 1, 1],
    ] as const) {
      const identity = getIdentity(identityId)!;
      const base = identity.defaultMacro;
      const attr = identity.attributes!.find((a) => a.key === attrKey)!;
      // 旧: macro = defaultMacro × factor × (旧量 / 旧既定)。旧量=旧既定のとき defaultMacro × factor
      const oldKcal = base.kcal * (attr.factor?.kcal ?? 1) * (oldAmount / oldDefault);
      const migrated = migrateLog(oldLog({ identityId, attrKey, amountValue: oldAmount }), RULES);
      const redo = resolveLog({ originIdentityId: identityId, attributeKey: attrKey, amountValue: migrated.amountValue }).baseMacro.kcal;
      expect(redo).toBeCloseTo(oldKcal, 0);
    }
  });

  it('対象外の種類・Identity・amountValue 無しのログは変えない', () => {
    const untouched = [
      oldLog({ identityId: 'fried_main', attrKey: 'karaage_momo', amountValue: 150 }),
      oldLog({ identityId: 'fried_main', attrKey: 'tonkatsu' }), // amountValue 無し = 既定量
      oldLog({ identityId: 'okonomi', attrKey: 'okonomiyaki', amountValue: 1 }),
      oldLog({ categoryKey: 'direct_input' }),
    ];
    for (const l of untouched) expect(migrateLog(l, RULES)).toBe(l);
  });

  it('履歴 (quickLogHistory) の amountValue も同じ規則で換算する', () => {
    const history: QuickLogHistoryMap = {
      'dish:misc_dish': [
        { categoryKey: 'misc_dish', subcategoryKey: 'fried_main', attrKey: 'tonkatsu' as never, amountValue: 3, amountUnit: 'piece', amountLabel: '3個', loggedAtISO: 'x', mode: 'dish' },
        { categoryKey: 'misc_dish', subcategoryKey: 'fried_main', attrKey: 'karaage_momo' as never, amountValue: 150, amountUnit: 'g', amountLabel: '150g', loggedAtISO: 'x', mode: 'dish' },
      ],
    };
    const out = migrateHistory(history, RULES);
    expect(out['dish:misc_dish'][0]).toMatchObject({ amountValue: 1, amountLabel: '1枚' });
    expect(out['dish:misc_dish'][1]).toMatchObject({ amountValue: 150, amountLabel: '150g' });
  });
});

describe('applyDataMigrations — 冪等性と印', () => {
  const logs = [oldLog({ id: 'a', identityId: 'fried_main', attrKey: 'tonkatsu', amountValue: 3 })];

  it('未適用なら換算し、適用済みIDを残す (changed=true)', () => {
    const { state, changed } = applyDataMigrations({ logs, settings: settings() });
    expect(changed).toBe(true);
    expect(state.logs[0].amountValue).toBe(1);
    expect(state.settings.appliedMigrations).toEqual(MIGRATIONS.map((m) => m.id));
  });

  it('2回目は何もしない (二重に換算しない)', () => {
    const first = applyDataMigrations({ logs, settings: settings() });
    const second = applyDataMigrations(first.state);
    expect(second.changed).toBe(false);
    expect(second.state).toBe(first.state);
    expect(second.state.logs[0].amountValue).toBe(1);
  });

  it('適用済みの印がある状態 (新規インストール等) では、新仕様の値に触らない', () => {
    const fresh = { logs: [oldLog({ id: 'b', identityId: 'fried_main', attrKey: 'tonkatsu', amountValue: 1 })], settings: settings({ appliedMigrations: MIGRATIONS.map((m) => m.id) }) };
    const { state, changed } = applyDataMigrations(fresh);
    expect(changed).toBe(false);
    expect(state.logs[0].amountValue).toBe(1);
  });

  it('移行IDが重複していない', () => {
    const ids = MIGRATIONS.map((m) => m.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it('規則が指す Identity / 種類が DB に実在する (規則の腐敗防止)', () => {
    const bad = RULES.filter((r) => !getIdentity(r.identityId) || (r.attrKey !== undefined && !getIdentity(r.identityId)?.attributes?.some((a) => a.key === r.attrKey)));
    expect(bad).toEqual([]);
  });
});

describe('count-units-2026-12-02 — ふだんの数え方に量の単位を合わせる', () => {
  const m = MIGRATIONS.find((x) => x.id === 'count-units-2026-12-02')!;
  const rules = m.amountRescale;

  it('バーガーの 100% は 1個、半分 (50%) は 0.5個', () => {
    expect(migrateLog(oldLog({ identityId: 'burger', attrKey: 'cheese', amountValue: 100 }), rules).amountValue).toBe(1);
    expect(migrateLog(oldLog({ identityId: 'burger_big', attrKey: 'standard', amountValue: 50 }), rules).amountValue).toBe(0.5);
  });

  it('その他の果物の 1個 は 100g、梅干しの 10g は 1個 (他の漬物は変えない)', () => {
    expect(migrateLog(oldLog({ identityId: 'fruit_other', amountValue: 1 }), rules).amountValue).toBe(100);
    expect(migrateLog(oldLog({ identityId: 'pickles', attrKey: 'ume', amountValue: 30 }), rules).amountValue).toBe(3);
    expect(migrateLog(oldLog({ identityId: 'pickles', attrKey: 'kimchi', amountValue: 30 }), rules).amountValue).toBe(30);
  });

  it('換算後の量で再計算しても、バーガーの macro が変わらない', () => {
    const before = resolveLog({ originIdentityId: 'burger', attributeKey: 'beef', amountValue: 1 }).totalMacro;
    const after = resolveLog({ originIdentityId: 'burger', attributeKey: 'beef' }).totalMacro; // 既定 (1個)
    expect(after).toEqual(before);
  });
});

describe('Identity の回収 — おでん→鍋もの / 生春巻き→点心', () => {
  const remaps = MIGRATIONS.flatMap((m) => m.identityRemap ?? []);

  it('おでんのログは鍋もの/おでんに付け替わり、再計算しても macro が変わらない', () => {
    // 旧: Identity oden (大根1切 20kcal) + ちくわ2本 + 卵1個
    const before = resolveLogViaNew({ identity: 'nabe', attr: 'oden', amount: 3, addons: [{ refId: 'oden_chikuwa', refType: 'addon', units: 2 }, { refId: 'egg', refType: 'identity', units: 1 }] });
    const log = oldLog({ identityId: 'oden', originIdentityId: 'oden', amountValue: 3, macro: before.totalMacro });
    const out = remapLog(log, remaps);
    expect(out.identityId).toBe('nabe');
    expect(out.originIdentityId).toBe('nabe');
    expect(out.attrKey).toBe('oden');
    expect(out.macro).toEqual(before.totalMacro); // 保存済み macro は据え置き
    expect(out.amountValue).toBe(3);
  });

  it('生春巻きの既定量 (2本) は旧 Identity と同じ 130kcal になる', () => {
    const r = resolveLog({ originIdentityId: 'tenshin', attributeKey: 'fresh_roll' });
    expect(r.totalMacro.kcal).toBeCloseTo(130, 0);
    expect(r.totalMacro.protein).toBeCloseTo(7, 0);
    expect(r.totalMacro.fat).toBeCloseTo(3, 0);
    expect(r.totalMacro.carbs).toBeCloseTo(20, 0);
  });

  // 2026-12-02 からおでんは具を種類で5つに括って数える (CountedSpec)。旧の器 (大根1切 20kcal) は
  // 「大根・こんにゃく」(こんにゃく等と平均して 15kcal) の1個として開く
  it('おでんの「大根・こんにゃく」1個は旧の大根1切に近い (器は 0)', () => {
    const r = resolveLog({
      originIdentityId: 'nabe',
      attributeKey: 'oden',
      amountValue: 1,
      addons: [{ refId: 'oden_light', refType: 'addon', units: 1 }],
    });
    expect(r.baseMacro.kcal).toBe(0);
    expect(r.totalMacro.kcal).toBeGreaterThanOrEqual(10);
    expect(r.totalMacro.kcal).toBeLessThanOrEqual(20);
    expect(r.totalMacro.fat).toBeLessThan(0.3);
  });

  it('履歴・⭐️ピンも付け替わり、重複は先に出た方を残す', () => {
    const history = { k: [{ categoryKey: 'misc_dish', subcategoryKey: 'fresh_roll', amountValue: 2, amountUnit: 'piece' }] } as unknown as QuickLogHistoryMap;
    expect(remapHistory(history, remaps).k[0]).toMatchObject({ subcategoryKey: 'tenshin', attrKey: 'fresh_roll' });
    expect(remapIdList(['oden', 'rice', 'nabe'], remaps)).toEqual(['nabe', 'rice']);
  });

  it('applyDataMigrations で1回だけ適用され、冪等', () => {
    const log = oldLog({ identityId: 'fresh_roll', amountValue: 2 });
    const first = applyDataMigrations({ logs: [log], settings: settings({ frequentPins: ['fresh_roll'] }) });
    expect(first.state.logs[0].identityId).toBe('tenshin');
    expect(first.state.settings.frequentPins).toEqual(['tenshin']);
    const second = applyDataMigrations(first.state);
    expect(second.changed).toBe(false);
  });
});

describe('種類の回収 — ねぎとろ丼を牛丼系から海鮮丼へ', () => {
  it('ねぎとろ丼の記録だけが海鮮丼に移り、macro と量は変わらない', () => {
    const macro = { kcal: 600, protein: 25, fat: 12, carbs: 85 };
    const log = oldLog({ identityId: 'gyudon_class', originIdentityId: 'gyudon_class', attrKey: 'negitoro', amountValue: 100, macro });
    const { state } = applyDataMigrations({ logs: [log], settings: settings() });
    expect(state.logs[0]).toMatchObject({ identityId: 'kaisendon', originIdentityId: 'kaisendon', amountValue: 100, macro });
    expect(state.logs[0].attrKey).toBeUndefined();
  });

  it('牛丼の記録と⭐️の牛丼系はそのまま', () => {
    const log = oldLog({ identityId: 'gyudon_class', originIdentityId: 'gyudon_class', attrKey: 'gyudon' });
    const { state } = applyDataMigrations({ logs: [log], settings: settings({ frequentPins: ['gyudon_class'] }) });
    expect(state.logs[0]).toMatchObject({ identityId: 'gyudon_class', attrKey: 'gyudon' });
    expect(state.settings.frequentPins).toEqual(['gyudon_class']);
  });
});

describe('Identity の回収 — 天ぷら麺・焼うどん→うどん・そば', () => {
  const cases: [string, string | undefined, string, string, { kcal: number; protein: number; fat: number; carbs: number }][] = [
    ['tempura_noodle', 'tempura_soba', 'soba', 'tempura', { kcal: 665, protein: 22, fat: 17, carbs: 98 }],
    ['tempura_noodle', undefined, 'soba', 'tempura', { kcal: 665, protein: 22, fat: 17, carbs: 98 }],
    ['tempura_noodle', 'tempura_udon', 'udon', 'tempura', { kcal: 665, protein: 22, fat: 17, carbs: 98 }],
    ['tempura_noodle', 'nabe_yaki', 'udon', 'nabe_yaki', { kcal: 732, protein: 26, fat: 20, carbs: 103 }],
    ['yaki_udon', undefined, 'udon', 'yaki', { kcal: 560, protein: 18, fat: 16, carbs: 86 }],
  ];

  it.each(cases)('%s/%s は %s/%s に移り、再計算しても値がほぼ変わらない', (from, fromAttr, to, toAttr, macro) => {
    const { state } = applyDataMigrations({ logs: [oldLog({ identityId: from, originIdentityId: from, attrKey: fromAttr, macro })], settings: settings() });
    expect(state.logs[0]).toMatchObject({ identityId: to, originIdentityId: to, attrKey: toAttr, macro });
    const r = resolveLog({ originIdentityId: to, attributeKey: toAttr }).baseMacro;
    for (const k of ['kcal', 'protein', 'fat', 'carbs'] as const) expect(Math.abs(r[k] - macro[k])).toBeLessThanOrEqual(1);
  });

  it('⭐️ピンはうどん・そばに付け替わる', () => {
    const { state } = applyDataMigrations({ logs: [], settings: settings({ frequentPins: ['yaki_udon', 'tempura_noodle', 'udon'] }) });
    expect(state.settings.frequentPins).toEqual(['udon', 'soba']);
  });
});

describe('カレーの見出しを1つに — カツカレー・バターチキン・スープカレーを カレー の種類とトッピングへ', () => {
  const curryLog = (identityId: string, attrKey: string | undefined, macro: FoodLog['macro']) =>
    oldLog({ identityId, originIdentityId: identityId, attrKey, amountValue: 100, macro, categoryKey: 'curry', categoryLabel: 'カレー' });

  it('カツカレーは カレーライス + カツ になり、開き直しても旧値 (980) に戻る', () => {
    const macro = { kcal: 980, protein: 29, fat: 38, carbs: 126 };
    const { state } = applyDataMigrations({ logs: [curryLog('katsu_curry', undefined, macro)], settings: settings() });
    const log = state.logs[0];
    expect(log).toMatchObject({ identityId: 'curry_class', originIdentityId: 'curry_class', attrKey: 'curry', macro });
    expect(log.appliedAddons?.map((a) => a.refId)).toEqual(['katsu_add']);
    const r = resolveLog({ originIdentityId: 'curry_class', attributeKey: 'curry', addons: [{ refId: 'katsu_add', refType: 'addon', units: 1 }] }).totalMacro;
    for (const k of ['kcal', 'protein', 'fat', 'carbs'] as const) expect(Math.abs(r[k] - macro[k])).toBeLessThanOrEqual(1);
  });

  const cases: [string, string | undefined, string][] = [
    ['butter_chicken', undefined, 'ethnic_meat'],
    ['soup_curry', 'green', 'ethnic_coconut'],
    ['soup_curry', 'soup', 'soup'],
    ['soup_curry', undefined, 'soup'],
    ['curry_class', 'dry', 'keema'],
  ];
  it.each(cases)('%s/%s は カレー/%s に移り、記録の値は変わらない', (from, fromAttr, toAttr) => {
    const macro = { kcal: 700, protein: 20, fat: 30, carbs: 85 };
    const { state } = applyDataMigrations({ logs: [curryLog(from, fromAttr, macro)], settings: settings() });
    expect(state.logs[0]).toMatchObject({ identityId: 'curry_class', attrKey: toAttr, macro });
    expect(state.logs[0].appliedAddons).toBeUndefined();
  });

  it('旧 スープカレーの値 (ご飯150g 600kcal) は、新しい スープカレー の種類と同じ', () => {
    const r = resolveLog({ originIdentityId: 'curry_class', attributeKey: 'soup' }).baseMacro;
    const old = { kcal: 600, protein: 22, fat: 22, carbs: 74 };
    for (const k of ['kcal', 'protein', 'fat', 'carbs'] as const) expect(Math.abs(r[k] - old[k])).toBeLessThanOrEqual(1);
  });

  it('旧 シチュー (ご飯込み) の記録は付け替えない', () => {
    const { state } = applyDataMigrations({ logs: [curryLog('curry_class', 'stew', { kcal: 621, protein: 14, fat: 24, carbs: 98 })], settings: settings() });
    expect(state.logs[0]).toMatchObject({ identityId: 'curry_class', attrKey: 'stew' });
  });

  it('⭐️ピンはカレーにまとまる', () => {
    const { state } = applyDataMigrations({ logs: [], settings: settings({ frequentPins: ['katsu_curry', 'curry_class', 'butter_chicken', 'soup_curry'] }) });
    expect(state.settings.frequentPins).toEqual(['curry_class']);
  });
});

describe('名前と中身の食い違いの修正 — 種類を合う食品へ移す', () => {
  const cases: [string, string, string, string | undefined, number, string][] = [
    ['ramen_light', 'pho', 'pho', undefined, 100, 'chinese_noodles'],
    ['meat_solo', 'cabbage_roll', 'washoku_okazu', 'cabbage_roll', 2, 'misc_dish'],
    ['hot_dog_pita', 'banh_mi', 'cold_sand', 'banh_mi', 1, 'sandwich'],
    ['hot_dog_pita', 'pita', 'cold_sand', 'pita', 1, 'sandwich'],
  ];
  it.each(cases)('%s/%s は %s/%s に移り、再計算しても旧値とほぼ同じ', (from, fromAttr, to, toAttr, amount, bucket) => {
    const before = resolveLog({ originIdentityId: to, attributeKey: toAttr, amountValue: amount }).baseMacro;
    const macro = { ...before };
    const { state } = applyDataMigrations({ logs: [oldLog({ identityId: from, originIdentityId: from, attrKey: fromAttr, amountValue: amount, macro, categoryKey: bucket })], settings: settings() });
    expect(state.logs[0]).toMatchObject({ identityId: to, originIdentityId: to, attrKey: toAttr, amountValue: amount, macro });
  });

  // 旧 DB の値 (移す前の factor で計算した値) と、移した先の値がそろっていること
  it.each([
    ['pho', undefined, 100, { kcal: 400, protein: 20, fat: 8, carbs: 60 }],
    ['washoku_okazu', 'cabbage_roll', 2, { kcal: 300, protein: 16, fat: 16, carbs: 20 }],
    ['cold_sand', 'banh_mi', 1, { kcal: 401, protein: 17, fat: 15, carbs: 40 }],
    ['cold_sand', 'pita', 1, { kcal: 349, protein: 15, fat: 15, carbs: 40 }],
  ] as const)('%s/%s の値は移す前と同じ', (id, attr, amount, old) => {
    const r = resolveLog({ originIdentityId: id, attributeKey: attr, amountValue: amount }).baseMacro;
    for (const k of ['kcal', 'protein', 'fat', 'carbs'] as const) expect(Math.abs(r[k] - old[k])).toBeLessThanOrEqual(1);
  });
});

describe('そうめんを食材の麺へ', () => {
  it('% の記録はゆで麺の g に換算し、macro は変えない', () => {
    const macro = { kcal: 600, protein: 15, fat: 2, carbs: 117 };
    const log = oldLog({ identityId: 'somen', originIdentityId: 'somen', amountValue: 150, macro });
    const { state } = applyDataMigrations({ logs: [log], settings: settings({ frequentPins: ['somen'] }) });
    expect(state.logs[0]).toMatchObject({ identityId: 'noodle_udon', originIdentityId: 'noodle_udon', attrKey: 'somen', amountValue: 405, macro });
    expect(state.settings.frequentPins).toEqual(['noodle_udon']);
  });
});

describe('ボタンの組み替え', () => {
  const sel = (categoryKey: string, subcategoryKey: string, loggedAtISO: string) => ({ categoryKey, subcategoryKey, loggedAtISO, amountValue: 100, amountUnit: 'g' });

  it('記録と履歴の所属が新しいボタンになり、macro は変えない', () => {
    const macro = { kcal: 150, protein: 6, fat: 6, carbs: 18 };
    const logs = [
      oldLog({ id: 'p', identityId: 'pizza_meat', categoryKey: 'pizza', macro }),
      oldLog({ id: 't', identityId: 'teishoku', categoryKey: 'misc_dish', macro }),
      oldLog({ id: 'd', categoryKey: 'direct_input', macro }),
    ];
    const history = {
      'dish:pizza': [sel('pizza', 'pizza_meat', '2026-11-02')],
      'dish:pasta': [sel('pasta', 'pasta_tomato', '2026-11-01')],
      'dish:misc_dish': [sel('misc_dish', 'teishoku', '2026-11-03'), sel('misc_dish', 'fried_main', '2026-11-04')],
    };
    const { state } = applyDataMigrations({ logs, settings: settings({ quickLogHistory: history as unknown as QuickLogHistoryMap }) });
    expect(state.logs.map((l) => l.categoryKey)).toEqual(['pasta', 'meal_soup', 'direct_input']);
    expect(state.logs[1]).toMatchObject({ categoryLabel: '定食・鍋・汁', macro });
    const out = state.settings.quickLogHistory as unknown as QuickLogHistoryMap;
    expect(out['dish:pasta'].map((s) => s.subcategoryKey)).toEqual(['pizza_meat', 'pasta_tomato']);
    expect(out['dish:meal_soup'].map((s) => s.subcategoryKey)).toEqual(['teishoku']);
    expect(out['dish:misc_dish'].map((s) => s.subcategoryKey)).toEqual(['fried_main']);
    expect(out['dish:pizza']).toBeUndefined();
  });
});

function resolveLogViaNew(a: { identity: string; attr: string; amount: number; addons: { refId: string; refType: 'identity' | 'addon'; units: number }[] }) {
  return resolveLog({ originIdentityId: a.identity, attributeKey: a.attr, amountValue: a.amount, addons: a.addons });
}
