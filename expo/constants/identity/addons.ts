/**
 * Add-on pool — both pure Add-on IDs (調味・補強系) and references to
 * Identity-flavored cross-bucket add-ons.
 *
 * Spec: docs/IA-identity-spec.md §5
 *
 * - PURE_ADDONS: standalone Addon objects (mentaiko, shirasu, jam, etc.)
 *   that do NOT correspond to any base Identity.
 * - The "Identity流用 Add-on" half (egg/cheese/avocado/natto/etc.) is
 *   defined inline on those Identities via `asAddon`. This file only
 *   re-exports the IDs of cross-bucket capable Identities for convenience.
 */

import { Addon } from '@/types/identity';

// ---------------------------------------------------------------------------
// Pure Add-ons (Identity化しない補強・調味系)
// ---------------------------------------------------------------------------

export const PURE_ADDONS: Addon[] = [
  // コーヒー・お茶に足すもの (IA spec §1.6.2)
  {
    id: 'drink_sugar',
    label: '砂糖',
    unit: 'g',
    unitAmount: 4,
    unitLabel: '小さじ1',
    description: '1 = 小さじ1 (スティック1本ほど)',
    addedMacro: { kcal: 16, protein: 0, fat: 0, carbs: 4 },
    allowedIdentityIds: ['coffee_tea'],
  },
  {
    id: 'drink_milk',
    label: '牛乳',
    unit: 'ml',
    unitAmount: 15,
    unitLabel: '大さじ1',
    description: '1 = 大さじ1',
    addedMacro: { kcal: 9, protein: 0.5, fat: 0.6, carbs: 0.7 },
    allowedIdentityIds: ['coffee_tea'],
  },
  {
    id: 'drink_cream',
    label: 'コーヒーフレッシュ',
    unit: 'ml',
    unitAmount: 5,
    unitLabel: '1個',
    description: '1 = 1個',
    addedMacro: { kcal: 12, protein: 0.1, fat: 1.2, carbs: 0.2 },
    allowedIdentityIds: ['coffee_tea'],
  },
  {
    id: 'drink_honey',
    label: 'はちみつ',
    unit: 'g',
    unitAmount: 7,
    unitLabel: '小さじ1',
    description: '1 = 小さじ1',
    addedMacro: { kcal: 23, protein: 0, fat: 0, carbs: 5.7 },
    allowedIdentityIds: ['coffee_tea'],
  },
  // ---- Rice / breakfast toppings ----
  {
    id: 'mentaiko',
    label: '明太子・たらこ',
    unit: 'g',
    unitAmount: 18,
    unitLabel: '大さじ1',
    addedMacro: { kcal: 25, protein: 5, fat: 1.5, carbs: 0.3 },
    allowedIdentityIds: ['rice'],
  },
  {
    id: 'shirasu',
    label: 'しらす',
    unit: 'g',
    unitAmount: 15,
    unitLabel: '15g',
    addedMacro: { kcal: 25, protein: 4, fat: 0.5, carbs: 0.1 },
    allowedIdentityIds: ['rice', 'salad_raw'],
  },
  {
    id: 'salmon_flake',
    label: '鮭フレーク',
    unit: 'g',
    unitAmount: 10,
    unitLabel: '大さじ1',
    addedMacro: { kcal: 30, protein: 4.5, fat: 1.5, carbs: 0.2 },
    allowedIdentityIds: ['rice', 'oatmeal'],
  },
  {
    id: 'katsuobushi',
    label: '削り節',
    unit: 'g',
    unitAmount: 5,
    unitLabel: '5g',
    addedMacro: { kcal: 18, protein: 3.5, fat: 0.3, carbs: 0 },
    // 温野菜は外す (ユーザー指摘)。冷奴・お好み焼き・焼うどん等で活用
    allowedIdentityIds: ['rice', 'side_seasoned', 'okonomi', 'tofu', 'udon'],
  },
  {
    id: 'kinako',
    label: 'きな粉',
    unit: 'g',
    unitAmount: 7,
    unitLabel: '大さじ1',
    addedMacro: { kcal: 30, protein: 2.5, fat: 1.8, carbs: 1.5 },
    allowedIdentityIds: ['mochi', 'soy_milk', 'oatmeal', 'yogurt'],
  },
  {
    id: 'mitarashi_tare',
    label: 'みたらし',
    unit: 'g',
    unitAmount: 25,
    unitLabel: '串1本分',
    // 砂糖・醤油・片栗粉のたれ ~25g
    addedMacro: { kcal: 35, protein: 0.3, fat: 0, carbs: 8.5 },
    allowedIdentityIds: ['mochi'],
  },
  {
    id: 'anko',
    label: 'あんこ',
    unit: 'g',
    unitAmount: 40,
    unitLabel: '串1本分',
    // つぶあん ~40g (100gあたり 244kcal 換算)
    addedMacro: { kcal: 98, protein: 2.4, fat: 0.2, carbs: 21 },
    allowedIdentityIds: ['mochi'],
  },
  {
    id: 'nori_furikake',
    label: '海苔・ふりかけ',
    unit: 'g',
    unitAmount: 5,
    unitLabel: '5g',
    addedMacro: { kcal: 15, protein: 1, fat: 0.3, carbs: 2 },
    allowedIdentityIds: ['rice', 'ramen_light', 'ramen_heavy', 'ramen_jiro', 'tsukemen', 'tantanmen'],
  },

  // ---- Bread / breakfast spreads ----
  {
    id: 'jam',
    label: 'ジャム',
    unit: 'g',
    unitAmount: 18,
    unitLabel: '大さじ1',
    addedMacro: { kcal: 50, protein: 0, fat: 0, carbs: 13 },
    allowedIdentityIds: ['bread', 'oatmeal', 'yogurt'],
  },
  {
    id: 'honey',
    label: 'はちみつ',
    unit: 'g',
    unitAmount: 21,
    unitLabel: '大さじ1',
    addedMacro: { kcal: 60, protein: 0, fat: 0, carbs: 16 },
    allowedIdentityIds: ['bread', 'oatmeal', 'yogurt', 'milk'],
  },
  {
    id: 'peanut_butter',
    label: 'ピーナッツバター',
    unit: 'g',
    unitAmount: 15,
    unitLabel: '大さじ1',
    addedMacro: { kcal: 95, protein: 3.5, fat: 8, carbs: 3 },
    allowedIdentityIds: ['bread', 'oatmeal'],
  },
  {
    id: 'maple_syrup',
    label: 'メープルシロップ',
    unit: 'g',
    unitAmount: 20,
    unitLabel: '大さじ1',
    addedMacro: { kcal: 50, protein: 0, fat: 0, carbs: 13 },
    allowedIdentityIds: ['bread', 'oatmeal'],
  },
  {
    id: 'granola_top',
    label: 'グラノーラ',
    unit: 'g',
    unitAmount: 25,
    unitLabel: '大さじ2',
    addedMacro: { kcal: 120, protein: 2, fat: 5, carbs: 18 },
    allowedIdentityIds: ['yogurt', 'oatmeal', 'milk'],
  },

  // ---- Sauces / fried-food companions ----
  {
    id: 'sauce',
    label: 'ソース',
    unit: 'ml',
    unitAmount: 18,
    unitLabel: '大さじ1',
    addedMacro: { kcal: 22, protein: 0.2, fat: 0, carbs: 5.5 },
    allowedIdentityIds: ['fried_main', 'okonomi', 'fried_noodles', 'udon'],
  },
  {
    id: 'lemon_squeeze',
    label: 'レモン',
    unit: 'ml',
    unitAmount: 5,
    unitLabel: '1切',
    addedMacro: { kcal: 1, protein: 0, fat: 0, carbs: 0.4 }, // PFC低だが慣用上必要
    allowedIdentityIds: ['fried_main'],
  },
  {
    id: 'tartar',
    label: 'タルタル',
    unit: 'g',
    unitAmount: 15,
    unitLabel: '大さじ1',
    addedMacro: { kcal: 70, protein: 0.4, fat: 7, carbs: 2 },
    allowedIdentityIds: ['fried_main', 'white_fish', 'seafood_lean', 'burger', 'burger_big'],
  },
  {
    id: 'menma',
    label: 'メンマ',
    unit: 'g',
    unitAmount: 30,
    unitLabel: '30g',
    addedMacro: { kcal: 6, protein: 0.3, fat: 0.1, carbs: 1.5 }, // PFC低だがラーメンの慣用追加
    allowedIdentityIds: ['ramen_light', 'ramen_heavy', 'ramen_jiro', 'tsukemen', 'tantanmen'],
  },
  {
    id: 'seabura',
    label: '背脂',
    unit: 'g',
    unitAmount: 12,
    unitLabel: '大さじ1',
    addedMacro: { kcal: 50, protein: 0, fat: 5.5, carbs: 0 },
    allowedIdentityIds: ['ramen_light', 'ramen_heavy', 'ramen_jiro', 'tsukemen', 'tantanmen'],
  },
  {
    id: 'rayu',
    label: 'ラー油',
    unit: 'ml',
    unitAmount: 5,
    unitLabel: '小さじ1',
    addedMacro: { kcal: 35, protein: 0, fat: 4, carbs: 0 },
    allowedIdentityIds: ['ramen_light', 'ramen_heavy', 'tsukemen', 'tantanmen', 'gyudon_class', 'tenshin'],
  },
  {
    id: 'tororo',
    label: 'とろろ',
    unit: 'g',
    unitAmount: 50,
    unitLabel: '50g',
    addedMacro: { kcal: 30, protein: 2, fat: 0.2, carbs: 6.4 },
    allowedIdentityIds: ['soba', 'udon', 'gyudon_class'],
  },

  // ---- Salad-only items ----
  {
    id: 'crouton',
    label: 'クルトン',
    unit: 'g',
    unitAmount: 5,
    unitLabel: '5g',
    addedMacro: { kcal: 25, protein: 0.7, fat: 1, carbs: 4 },
    allowedIdentityIds: ['salad_raw'],
  },
  {
    id: 'corn_top',
    label: 'コーン',
    unit: 'g',
    unitAmount: 30,
    unitLabel: '30g',
    addedMacro: { kcal: 30, protein: 1, fat: 0.5, carbs: 7 },
    allowedIdentityIds: ['salad_raw', 'soup', 'ramen_heavy'], // 味噌コーンラーメン
  },

  // ---- Ramen / noodle toppings (cross-bucket capable Identities not used here) ----
  {
    id: 'seasoned_egg',
    label: '味玉',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    addedMacro: { kcal: 85, protein: 6.5, fat: 6, carbs: 1 },
    allowedIdentityIds: ['ramen_light', 'ramen_heavy', 'tsukemen', 'tantanmen', 'fried_noodles', 'cold_noodles'],
  },
  {
    id: 'chashu',
    label: 'チャーシュー',
    unit: 'g',
    unitAmount: 30,
    unitLabel: '1人前',
    addedMacro: { kcal: 120, protein: 8, fat: 9, carbs: 1 },
    allowedIdentityIds: ['ramen_light', 'ramen_heavy', 'ramen_jiro', 'tsukemen', 'tantanmen'],
  },
  {
    id: 'tempura_top',
    label: '天ぷら',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    addedMacro: { kcal: 140, protein: 4, fat: 9, carbs: 11 },
    allowedIdentityIds: ['udon', 'soba', 'gyudon_class'],
  },
  {
    id: 'kitsune_top',
    label: 'きつね',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1枚',
    addedMacro: { kcal: 110, protein: 5, fat: 7, carbs: 8 },
    allowedIdentityIds: ['udon', 'soba'],
  },

  // ---- Curry / donburi extras ----
  {
    id: 'gohan_omori',
    label: 'ご飯大盛り',
    unit: 'g',
    unitAmount: 100,
    unitLabel: '+1杯(100g)',
    addedMacro: { kcal: 168, protein: 2.5, fat: 0.3, carbs: 37 },
    allowedIdentityIds: ['kaisendon', 'gyudon_class', 'katsudon_tendon', 'teishoku'],
  },

  {
    id: 'niku_omori',
    label: '肉大盛り',
    unit: 'g',
    unitAmount: 50,
    unitLabel: '+50g',
    // 牛丼の具(牛肉+玉ねぎ甘辛煮) 50g相当 = 頭大盛りの目安
    addedMacro: { kcal: 130, protein: 9, fat: 9, carbs: 6 },
    allowedIdentityIds: ['gyudon_class'],
  },
  {
    id: 'ruu_omori',
    label: 'ルー増し',
    unit: 'g',
    unitAmount: 50,
    unitLabel: '+50g',
    // 出来上がりカレーソース 50g相当
    addedMacro: { kcal: 80, protein: 2, fat: 4, carbs: 10 },
    allowedIdentityIds: ['curry_class'],
  },

  // ---- Noodle large serving (麺大盛り) ----
  // 大盛りは麺のみ増量が実態のため、全体スケールではなく麺単体の栄養値を加算するアドオンで表現する。
  {
    id: 'men_omori',
    label: '麺大盛り',
    unit: 'g',
    unitAmount: 100,
    unitLabel: '+100g',
    // 中華麺(ゆで) 100g: 文部科学省食品成分データベース準拠
    addedMacro: { kcal: 149, protein: 5, fat: 0.5, carbs: 29 },
    allowedIdentityIds: ['ramen_light', 'ramen_heavy', 'ramen_jiro', 'tsukemen', 'tantanmen', 'fried_noodles', 'cold_noodles'],
  },
  {
    id: 'udon_omori',
    label: 'うどん大盛り',
    unit: 'g',
    unitAmount: 200,
    unitLabel: '+1玉(200g)',
    // うどん(ゆで) 200g: 文部科学省食品成分データベース準拠
    addedMacro: { kcal: 190, protein: 5, fat: 0.8, carbs: 42 },
    allowedIdentityIds: ['udon'],
  },
  {
    id: 'soba_omori',
    label: 'そば大盛り',
    unit: 'g',
    unitAmount: 200,
    unitLabel: '+1玉(200g)',
    // そば(ゆで) 200g: 文部科学省食品成分データベース準拠
    addedMacro: { kcal: 260, protein: 11, fat: 2, carbs: 49 },
    allowedIdentityIds: ['soba'],
  },
  {
    id: 'pasta_omori',
    label: '麺大盛り',
    unit: 'g',
    unitAmount: 100,
    unitLabel: '+100g(ゆで)',
    // スパゲッティ(ゆで) 100g: 日本食品標準成分表(八訂) 150kcal/P5.8/F0.9/C32.2。
    // 乾麺 約40g 分 = 店の「大盛り(+50%)」の目安。量チップの「大盛」はソースごと
    // 1.5倍になるため、麺だけ増える実態はこちらで表す (ramen の men_omori と同じ考え方)。
    addedMacro: { kcal: 150, protein: 5.8, fat: 0.9, carbs: 32 },
    allowedIdentityIds: ['pasta_tomato', 'pasta_oil', 'pasta_cream', 'pasta_meat', 'pasta_japanese'],
  },
  {
    id: 'katsu_add',
    label: 'カツ',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1枚',
    // 2026-12-08 250 → 340。カツカレーを「カレー + カツ」で記録するようにしたため、旧 カツカレー (980) と
    // カレー (640) の差に合わせた。ココイチ ロースカツカレー − ポークカレー の差 (≒415) より控えめ。
    addedMacro: { kcal: 340, protein: 15, fat: 14, carbs: 28 },
    allowedIdentityIds: ['curry_class', 'gyudon_class', 'udon'],
  },
  {
    id: 'karaage_add',
    label: '唐揚げ',
    unit: 'piece',
    unitAmount: 2,
    unitLabel: '2個',
    addedMacro: { kcal: 180, protein: 11, fat: 10, carbs: 7 },
    allowedIdentityIds: ['gyudon_class', 'curry_class'],
  },
  {
    id: 'patty_add',
    label: 'パティ',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1枚',
    // マクドナルド公式のチーズバーガー(310kcal/P15.9/F13.5/C31.0) と
    // ダブルチーズバーガー(459/P26.4/F25.1/C31.8) の実測差分 = パティ1枚分。
    // 「ダブル」「ビッグマック」等のパティ増しはこの Add-on で表現する
    // (旧 burger の「こってり」属性は P+5.9 しか増えず約14g過小計上だった)。
    addedMacro: { kcal: 150, protein: 11, fat: 12, carbs: 1 },
    allowedIdentityIds: ['burger', 'burger_big'],
  },

  // ---- Oden (おでん) items ----
  // 鍋もの (種類=おでん) の器に乗せる具。注文するときの名前で並べ、1単位 = おでんの具1個。
  // 練り物の値は `nerimono` と同じ成分表(八訂)の値を、おでんの1個の量に掛けたもの。
  // おでんは具を「− n ＋」で数えて入れる (CountedSpec、2026-12-02)。具の名前を並べると
  // 「この具が無い」が終わらないため、栄養の比率がそろう**具の種類**で5つに括る
  // (焼鳥は脂の量の1軸で括ったが、おでんは具ごとに P/F/C の比率がはっきり違うため種類で括る)。
  // 値は下の個別の具 (成分表(八訂)を具1個の量に掛けたもの) の平均の目安。照合未実施。
  {
    id: 'oden_light',
    label: '野菜・こんにゃく',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    description: '大根・しらたき・昆布など',
    // 大根1切 20 / こんにゃく・しらたき・昆布 5 (大根が多い前提で寄せる)
    addedMacro: { kcal: 15, protein: 0.5, fat: 0.1, carbs: 3 },
    allowedIdentityIds: ['nabe'],
  },
  {
    id: 'oden_nerimono',
    label: '練り物',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    description: 'ちくわ・はんぺん・さつま揚げなど',
    // ちくわ 60 / はんぺん 47 / さつま揚げ 54 (下の個別の具の平均)
    addedMacro: { kcal: 55, protein: 5.4, fat: 1, carbs: 6 },
    allowedIdentityIds: ['nabe'],
  },
  {
    id: 'oden_egg_meat',
    label: '卵・肉',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    description: 'ゆで卵・牛すじ・ウインナーなど',
    // ゆで卵 1個 75/6.2/5.1/0.2・牛すじ 62/11.3/2/0・ウインナー巻き ≒ 90
    addedMacro: { kcal: 70, protein: 8, fat: 4, carbs: 1 },
    allowedIdentityIds: ['nabe'],
  },
  {
    id: 'oden_starch',
    label: '粉もの・いも',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    description: 'ちくわぶ・じゃがいも・里芋など',
    // ちくわぶ 80/3.6/0.6/15・じゃがいも 1個 ≒ 60/1.3/0.1/13 (炭水化物が主、脂質ほぼなし)
    addedMacro: { kcal: 70, protein: 2.5, fat: 0.4, carbs: 14 },
    allowedIdentityIds: ['nabe'],
  },
  // 以下の個別の具は、数える形より前の記録の表示・編集のために残す (おでんの counted.legacyAddonMap で読み替える)。
  // 揚げ豆腐 (oden_atsuage) と餅巾着 (oden_mochikinchaku) は、そのまま数える行の1つとして使う
  // (餅巾着は 113kcal・炭水化物と脂質で、粉もの・いも (約70・脂質ほぼなし) と比率もカロリーも違うため1行に分けた)。
  {
    id: 'oden_chikuwa',
    label: 'ちくわ',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1本',
    // 焼き竹輪 50g (おでん用の太いもの)
    addedMacro: { kcal: 60, protein: 6.1, fat: 1, carbs: 6.8 },
    allowedIdentityIds: ['nabe'],
  },
  {
    id: 'oden_hanpen',
    label: 'はんぺん',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    // はんぺん 50g (1/2枚)
    addedMacro: { kcal: 47, protein: 5, fat: 0.5, carbs: 5.7 },
    allowedIdentityIds: ['nabe'],
  },
  {
    id: 'oden_satsuma',
    label: 'さつま揚げ・ごぼう天',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    // さつま揚げ 40g
    addedMacro: { kcal: 54, protein: 5, fat: 1.5, carbs: 5.6 },
    allowedIdentityIds: ['nabe'],
  },
  {
    id: 'oden_atsuage',
    label: '揚げ豆腐',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    description: '厚揚げ・がんもなど',
    // 生揚げ 60g (86/6.4/6.8/0.5) と がんもどき 50g (112/7.7/8.9/0.8) の中間
    addedMacro: { kcal: 100, protein: 7, fat: 8, carbs: 0.7 },
    allowedIdentityIds: ['nabe'],
  },
  {
    id: 'oden_gyusuji',
    label: '牛すじ',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1串',
    // 牛すじ(ゆで) 40g: 100g あたり 155/28.3/4.9/0
    addedMacro: { kcal: 62, protein: 11.3, fat: 2, carbs: 0 },
    allowedIdentityIds: ['nabe'],
  },
  {
    id: 'oden_mochikinchaku',
    label: '餅巾着',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    description: '油揚げに餅を包んだもの',
    // 油揚げ 1/2枚 15g (57/3.5/5.2/0) + 切り餅 1/2個 25g (56/1/0.2/12.7)
    addedMacro: { kcal: 113, protein: 4.5, fat: 5.4, carbs: 12.7 },
    allowedIdentityIds: ['nabe'],
  },
  {
    id: 'oden_chikuwabu',
    label: 'ちくわぶ',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    // ちくわぶ 50g: 100g あたり 160/7.1/1.2/30.0 (小麦粉が主なので練り物ではなく主食寄り)
    addedMacro: { kcal: 80, protein: 3.6, fat: 0.6, carbs: 15 },
    allowedIdentityIds: ['nabe'],
  },

  // ---- Yakitori (焼鳥・串もの) ----
  // 焼鳥は「どの串を何本」で数えて入れる (CountedSpec)。串の名前ではなく脂の量で括る:
  // 名前で並べると「この串が無い」が終わらないため。括りの基準は **1本あたりのカロリー差が30kcal以内**
  // (倍率ではなく差で見る。IA spec v1.17)。
  // 値は成分表(八訂) の生 100g あたりを、1本 30g 前後 (焼いて脂が落ちる分を見込む) に換算した目安。照合未実施。
  {
    id: 'yakitori_light',
    label: 'あっさり',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1本',
    description: 'ささみ・砂肝・レバーなど',
    // ささみ・むね・砂肝・レバー・軟骨 (1本 20〜45kcal)
    addedMacro: { kcal: 35, protein: 6, fat: 0.8, carbs: 1 },
    allowedIdentityIds: ['yakitori'],
  },
  {
    id: 'yakitori_normal',
    label: 'ふつう',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1本',
    description: 'もも・ねぎま・ハツなど',
    // もも・ねぎま・ハツ・うずら (1本 55〜65kcal)
    addedMacro: { kcal: 60, protein: 6, fat: 3.5, carbs: 1.5 },
    allowedIdentityIds: ['yakitori'],
  },
  {
    id: 'yakitori_rich',
    label: '脂やや多め',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1本',
    description: 'つくね・手羽・せせりなど',
    // つくね・手羽・せせり・豚串・牛串 (1本 80〜100kcal)。つくねはタレとつなぎの分 C が多い
    addedMacro: { kcal: 90, protein: 6.5, fat: 6, carbs: 3 },
    allowedIdentityIds: ['yakitori'],
  },
  {
    id: 'yakitori_fatty',
    label: '脂多め',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1本',
    description: '皮・ぼんじり・豚バラなど',
    // 皮・ぼんじり・豚バラ・豚トロ (1本 110〜130kcal)
    addedMacro: { kcal: 120, protein: 3.5, fat: 11.5, carbs: 1 },
    allowedIdentityIds: ['yakitori'],
  },
  {
    id: 'yakitori_veg',
    label: '野菜',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1本',
    description: 'ねぎ・ししとう・しいたけなど',
    addedMacro: { kcal: 15, protein: 0.5, fat: 0.1, carbs: 3 },
    allowedIdentityIds: ['yakitori'],
  },

  // ---- Tempura (天ぷら) ----
  // 天ぷらは「どのネタを何個」で数えて入れる (CountedSpec)。栄養の比率 (野菜=衣と油 / 魚介・肉=たんぱく質と油)
  // と1個のカロリー (小さめ / 大きめ) の両方がそろうように5つに括る。名前は総称、例はそこに入る具体名。
  // 値は1個 (衣・油込み) の目安で照合未実施。
  {
    id: 'tempura_veg',
    label: '野菜',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    description: 'なす・しいたけ・れんこんなど',
    addedMacro: { kcal: 40, protein: 0.7, fat: 2.8, carbs: 3.2 },
    allowedIdentityIds: ['fried_main'],
  },
  {
    id: 'tempura_imo',
    label: 'いも・かぼちゃ',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    description: 'さつまいも・じゃがいもなど',
    // 野菜と同じ比率 (衣と油) だが、でんぷんで1個が倍近い
    addedMacro: { kcal: 70, protein: 0.8, fat: 3.5, carbs: 9 },
    allowedIdentityIds: ['fried_main'],
  },
  {
    id: 'tempura_seafood',
    label: '小さめの魚介',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    description: 'えび・いか・きす・白身魚など',
    addedMacro: { kcal: 55, protein: 4.5, fat: 3, carbs: 2.5 },
    allowedIdentityIds: ['fried_main'],
  },
  {
    id: 'tempura_big',
    label: '大きめのネタ',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    description: 'とり天・ちくわ天・卵天など',
    // 1個 80〜110kcal、たんぱく質と油が多い
    addedMacro: { kcal: 95, protein: 6, fat: 6, carbs: 5 },
    allowedIdentityIds: ['fried_main'],
  },
  {
    id: 'tempura_anago',
    label: 'あなご',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1本',
    description: 'はもなど、1本まるごとの魚',
    // 魚介だが1本が大きく約150kcal。大きめのネタ (80〜110) とは差が30kcalを超えるため1行に分けた
    addedMacro: { kcal: 150, protein: 8, fat: 9, carbs: 9 },
    allowedIdentityIds: ['fried_main'],
  },
  {
    id: 'tempura_kakiage',
    label: 'かき揚げ',
    unit: 'piece',
    unitAmount: 1,
    unitLabel: '1個',
    description: '野菜や小えびをまとめて揚げたもの',
    addedMacro: { kcal: 220, protein: 3, fat: 15, carbs: 18 },
    allowedIdentityIds: ['fried_main'],
  },

  // ---- Yogurt / oatmeal sweet toppings ----
  {
    id: 'berry_top',
    label: 'ベリー',
    unit: 'g',
    unitAmount: 50,
    unitLabel: '50g',
    addedMacro: { kcal: 25, protein: 0.4, fat: 0.2, carbs: 6 },
    allowedIdentityIds: ['yogurt', 'oatmeal', 'cereal'],
  },
  {
    id: 'banana_slice',
    label: 'バナナ',
    unit: 'g',
    unitAmount: 50,
    unitLabel: '1/2本',
    addedMacro: { kcal: 45, protein: 0.5, fat: 0.1, carbs: 11 },
    allowedIdentityIds: ['oatmeal', 'yogurt', 'cereal'],
  },

  // ---- Cross-bucket convenience: kimchi as a pure addon ref ----
  {
    id: 'kimchi_top',
    label: 'キムチ',
    unit: 'g',
    unitAmount: 30,
    unitLabel: '30g',
    addedMacro: { kcal: 14, protein: 0.5, fat: 0.1, carbs: 2 },
    allowedIdentityIds: [
      'rice', 'gyudon_class', 'curry_class',
      'ramen_light', 'ramen_heavy', 'fried_noodles', 'cold_noodles',
      'beef_pork', 'beef_pork_fatty',
    ],
  },
];

// ---------------------------------------------------------------------------
// Identity流用 Add-on の ID 一覧 (asAddon を持つ Identity)
// ---------------------------------------------------------------------------

export const IDENTITY_ADDON_REFS: string[] = [
  'egg',
  'cheese',
  'cheese_low_fat',
  'edamame_soy',
  'mayo',
  'butter_cream',
  'natto',
  'avocado',
  'nuts',
  'salad_chicken',
  'canned_lean_fish',
  'ham',
  'bacon_sausage',
  'oil',
  'dressing',
  'apple_pear',
  'banana',
  'berry',
  'milk',
];

// ---------------------------------------------------------------------------
// Lookup helpers
// ---------------------------------------------------------------------------

export const PURE_ADDONS_BY_ID: Record<string, Addon> = PURE_ADDONS.reduce(
  (acc, a) => {
    acc[a.id] = a;
    return acc;
  },
  {} as Record<string, Addon>
);

/**
 * Look up an add-on ID. Returns either a pure Addon (with its own macro)
 * or 'identity' if the ID corresponds to an Identity-flavored Add-on
 * (whose macro lives on the Identity's `asAddon` field).
 */
export function resolveAddonRef(id: string): { type: 'addon'; data: Addon } | { type: 'identity'; identityId: string } | undefined {
  if (PURE_ADDONS_BY_ID[id]) {
    return { type: 'addon', data: PURE_ADDONS_BY_ID[id] };
  }
  if (IDENTITY_ADDON_REFS.includes(id)) {
    return { type: 'identity', identityId: id };
  }
  return undefined;
}
