/**
 * US-locale Ingredient-tab Identity definitions.
 *
 * Spec: docs/US-food-db-design.md §4
 *
 * Same 9 bucket keys as JP (PFC axis is universal); content differs.
 * All IDs carry `us_` prefix to avoid collision with JP identity IDs.
 * Macros are USDA per-serving unless noted.
 *
 * `asAddon` entries are referenced in us-addons.ts US_IDENTITY_ADDON_REFS.
 */

import { Identity } from '@/types/identity';

// ---------------------------------------------------------------------------
// Bucket 1: Grains & Bread (staple)
// ---------------------------------------------------------------------------

const BUCKET_STAPLE: Identity[] = [
  {
    id: 'us_bread',
    label: 'Bread',
    primaryHome: { tab: 'ingredient', bucket: 'staple' },
    defaultMacro: { kcal: 160, protein: 5, fat: 2, carbs: 30 },
    amount: {
      unit: 'slice',
      default: 2,
      chips: [
        { label: '1', value: 1 },
        { label: '2', value: 2 },
        { label: '4', value: 4 },
      ],
    },
    attributes: [
      { key: 'white', label: 'White', isDefault: true },
      { key: 'whole_wheat', label: 'Whole Wheat', factor: { kcal: 1.0, protein: 1.2, carbs: 0.95 } },
      { key: 'sourdough', label: 'Sourdough', factor: { kcal: 1.05 } },
      { key: 'rye', label: 'Rye', factor: { kcal: 0.95, protein: 1.1 } },
    ],
    searchTags: ['bread', 'toast', 'slice', 'sandwich bread', 'wheat bread', 'sourdough'],
  },
  {
    id: 'us_rice_cup',
    label: 'Cooked Rice',
    primaryHome: { tab: 'ingredient', bucket: 'staple' },
    defaultMacro: { kcal: 242, protein: 5, fat: 0.5, carbs: 52 },
    amount: {
      unit: 'g',
      default: 186,
      step: 30,
      chips: [
        { label: '½ cup', value: 93 },
        { label: '1 cup', value: 186 },
        { label: '1½ cup', value: 279 },
      ],
    },
    attributes: [
      { key: 'white', label: 'White', isDefault: true },
      { key: 'brown', label: 'Brown', factor: { kcal: 1.04, protein: 1.1, fat: 2.5, carbs: 0.98 } },
    ],
    searchTags: ['rice', 'cooked rice', 'white rice', 'brown rice', 'steamed rice'],
  },
  {
    id: 'us_pasta_plain',
    label: 'Pasta (plain)',
    primaryHome: { tab: 'ingredient', bucket: 'staple' },
    defaultMacro: { kcal: 220, protein: 8, fat: 1, carbs: 43 },
    // 重さの状態 (IA spec §1.6.4): 家で量るのは乾麺 (パッケージの1食分も乾麺 2 oz) なので乾麺で開く。
    // 保存はゆでた後の重さのまま。ゆでた後 ≒ 乾麺 × 2.33 (USDA 169736 乾 371kcal / 169737 ゆで 158kcal の比は 2.35)。
    // 既定のゆで 140g がちょうど乾麺 60g になる値にした (そろえないと 1 タップの記録が「59.25g」と出る)。チップの 2 oz は 60g に丸め
    altAmount: { unit: 'g', unitLabel: 'g dry', stateLabel: 'Dry', default: 60, step: 15, gramsPerUnit: 140 / 60, preferred: true, chips: [{ label: '2 oz', value: 60 }, { label: '3 oz', value: 90 }, { label: '4 oz', value: 120 }] },
    amount: {
      unit: 'g', unitLabel: 'g cooked', stateLabel: 'Cooked',
      default: 140,
      step: 30,
      chips: [
        { label: '1 cup', value: 140 },
        { label: '1½ cup', value: 210 },
        { label: '2 cups', value: 280 },
      ],
    },
    attributes: [
      { key: 'regular', label: 'Regular', isDefault: true },
      { key: 'whole_grain', label: 'Whole Grain', factor: { kcal: 1.0, protein: 1.15, fat: 1.5, carbs: 0.92 } },
    ],
    searchTags: ['pasta', 'spaghetti', 'penne', 'fettuccine', 'noodles', 'cooked pasta'],
  },
  {
    id: 'us_potato',
    label: 'Potato',
    primaryHome: { tab: 'ingredient', bucket: 'staple' },
    defaultMacro: { kcal: 161, protein: 4, fat: 0.2, carbs: 37 },
    amount: {
      unit: 'g',
      default: 173,
      step: 30,
      chips: [
        { label: 'Small', value: 130 },
        { label: 'Medium', value: 173 },
        { label: 'Large', value: 299 },
      ],
    },
    attributes: [
      { key: 'baked', label: 'Baked', isDefault: true },
      // 値は USDA SR Legacy (2026-12-03 照合)。マッシュ = 168555 (家庭調理・牛乳とバター入り) 173g ぶん。
      // 脂質は元の値 (0.2g) が小さく倍率だと不自然なので、加算 (macroDelta) で足す
      { key: 'mashed', label: 'Mashed', factor: { kcal: 1.214, protein: 0.8, carbs: 0.787 }, macroDelta: { kcal: 0, protein: 0, fat: 7.1, carbs: 0 } },
      // フライは 170698 (fast food french fried)。ゆでる・焼く前のじゃがいも 173g とは重さが違うので、
      // 種類ごとに量を上書きする (S 71g / M 117g / L 154g は USDA の portion)。値は M の 117g ぶん
      {
        key: 'fries', label: 'Fries', factor: { kcal: 2.267, carbs: 1.311 }, macroDelta: { kcal: 0, protein: 0, fat: 17.0, carbs: 0 },
        amount: { unit: 'g', default: 117, step: 20, chips: [{ label: 'Small', value: 71 }, { label: 'Medium', value: 117 }, { label: 'Large', value: 154 }] },
      },
    ],
    searchTags: ['potato', 'sweet potato', 'fries'],
  },
  {
    id: 'us_oatmeal',
    label: 'Oatmeal',
    primaryHome: { tab: 'ingredient', bucket: 'staple' },
    defaultMacro: { kcal: 150, protein: 5, fat: 3, carbs: 27 },
    amount: {
      unit: 'g',
      default: 234,
      step: 30,
      chips: [
        { label: '1 cup cooked', value: 234 },
        { label: '1½ cup', value: 351 },
      ],
    },
    attributes: [
      { key: 'plain', label: 'Plain', isDefault: true },
      { key: 'overnight', label: 'Overnight Oats', factor: { kcal: 1.0, fat: 1.5 } },
    ],
    defaultAddonIds: ['us_berry_top', 'us_banana_slice', 'us_maple_syrup', 'us_honey'],
    allowedAddonIds: ['us_berry_top', 'us_banana_slice', 'us_maple_syrup', 'us_honey',
      'us_peanut_butter_packet', 'us_whipped_cream', 'us_jam'],
    searchTags: ['oatmeal', 'oats', 'porridge', 'overnight oats', 'rolled oats'],
  },
  {
    id: 'us_tortilla',
    label: 'Tortilla',
    primaryHome: { tab: 'ingredient', bucket: 'staple' },
    defaultMacro: { kcal: 146, protein: 4, fat: 3, carbs: 26 },
    amount: {
      unit: 'piece',
      default: 1,
      chips: [
        { label: '1', value: 1 },
        { label: '2', value: 2 },
        { label: '3', value: 3 },
      ],
    },
    attributes: [
      { key: 'flour', label: 'Flour', isDefault: true },
      { key: 'corn', label: 'Corn', factor: { kcal: 0.7, protein: 0.8, fat: 0.5, carbs: 0.75 } },
      { key: 'whole_wheat', label: 'Whole Wheat', factor: { kcal: 0.95, protein: 1.1 } },
    ],
    searchTags: ['tortilla', 'wrap'],
  },
  {
    id: 'us_bagel',
    label: 'Bagel',
    primaryHome: { tab: 'ingredient', bucket: 'staple' },
    defaultMacro: { kcal: 270, protein: 10, fat: 1.5, carbs: 53 },
    amount: {
      unit: 'piece',
      default: 1,
      chips: [
        { label: '½ bagel', value: 0.5 },
        { label: '1', value: 1 },
      ],
    },
    attributes: [
      { key: 'plain', label: 'Plain', isDefault: true },
      { key: 'everything', label: 'Everything', factor: { kcal: 1.05 } },
      { key: 'whole_grain', label: 'Whole Grain', factor: { kcal: 0.95, protein: 1.1 } },
    ],
    defaultAddonIds: ['us_cream_cheese'],
    allowedAddonIds: ['us_cream_cheese', 'us_butter_pat', 'us_jam', 'us_peanut_butter_packet'],
    searchTags: ['bagel'],
  },
  {
    id: 'us_cereal',
    label: 'Cereal',
    primaryHome: { tab: 'ingredient', bucket: 'staple' },
    defaultMacro: { kcal: 200, protein: 5, fat: 2, carbs: 43 },
    amount: {
      unit: 'g',
      default: 55,
      step: 15,
      chips: [
        { label: '1 cup', value: 55 },
        { label: '1½ cup', value: 82 },
      ],
    },
    attributes: [
      { key: 'regular', label: 'Regular', description: 'Flakes, oat rings, puffed rice and similar', isDefault: true },
      { key: 'granola', label: 'Granola', factor: { kcal: 1.158, protein: 1.16, fat: 3.2, carbs: 0.94 } }, // USDA 173892 (100% Natural Granola) 55g ぶん
      { key: 'high_fiber', label: 'High-fiber', description: 'Bran flakes and other bran cereals', factor: { kcal: 0.8, carbs: 0.7 } },
    ],
    searchTags: ['cereal', 'cornflakes', 'granola', 'muesli', 'breakfast cereal'],
  },
];

// ---------------------------------------------------------------------------
// Bucket 2: Lean Meat & Fish (lean_protein)
// ---------------------------------------------------------------------------

const BUCKET_LEAN_PROTEIN: Identity[] = [
  {
    id: 'us_chicken_breast',
    label: 'Chicken Breast',
    primaryHome: { tab: 'ingredient', bucket: 'lean_protein' },
    defaultMacro: { kcal: 186, protein: 35, fat: 4.1, carbs: 0 },
    amount: {
      unit: 'g',
      default: 113,
      step: 25,
      chips: [
        { label: '3 oz', value: 85 },
        { label: '4 oz', value: 113 },
        { label: '6 oz', value: 170 },
      ],
    },
    attributes: [
      { key: 'grilled', label: 'Grilled / Baked', isDefault: true },
      // Breading carbs must be *added*, not multiplied: the base is carbs: 0, so the
      // old `carbs: 15` factor evaluated to 0 × 15 = 0 and **the breading carbs were
      // silently dropped**. Same bug class as JP うなぎ蒲焼 / 厚揚げ (IA spec §3.4).
      // 15g per 100g (17g per the 113g default serving).
      { key: 'fried', label: 'Breaded & Fried', factor: { kcal: 1.7, protein: 0.8, fat: 4.5 }, macroDelta: { kcal: 0, protein: 0, fat: 0, carbs: 17 } },
    ],
    asAddon: { unit: 'g', unitAmount: 85, addedMacro: { kcal: 140, protein: 26, fat: 3, carbs: 0 }, defaultLabel: 'Grilled Chicken' },
    searchTags: ['chicken breast', 'grilled chicken', 'chicken', 'lean chicken'],
  },
  {
    id: 'us_turkey_breast',
    label: 'Turkey Breast',
    primaryHome: { tab: 'ingredient', bucket: 'lean_protein' },
    defaultMacro: { kcal: 153, protein: 33.9, fat: 1.7, carbs: 0 },
    amount: {
      unit: 'g',
      default: 113,
      step: 25,
      chips: [
        { label: '3 oz', value: 85 },
        { label: '4 oz', value: 113 },
        { label: '6 oz', value: 170 },
      ],
    },
    attributes: [
      { key: 'roasted', label: 'Roasted', isDefault: true },
      { key: 'deli', label: 'Deli-sliced', factor: { kcal: 0.85, protein: 0.95, fat: 0.8 } },
    ],
    searchTags: ['turkey', 'turkey breast', 'roast turkey', 'deli turkey'],
  },
  {
    id: 'us_white_fish',
    label: 'White Fish',
    primaryHome: { tab: 'ingredient', bucket: 'lean_protein' },
    defaultMacro: { kcal: 119, protein: 26, fat: 1.1, carbs: 0 },
    amount: {
      unit: 'g',
      default: 113,
      step: 25,
      chips: [
        { label: '3 oz', value: 85 },
        { label: '4 oz', value: 113 },
        { label: '6 oz', value: 170 },
      ],
    },
    attributes: [
      { key: 'cod', label: 'Cod', isDefault: true },
      { key: 'tilapia', label: 'Tilapia', factor: { kcal: 1.0, protein: 1.0 } },
      // Same zero-base issue as us_chicken_breast.fried above: `carbs: 10` on a
      // carbs: 0 base evaluated to 0 and lost the breading. 10g per 100g.
      { key: 'fried', label: 'Fried', factor: { kcal: 2.0, fat: 8.0 }, macroDelta: { kcal: 0, protein: 0, fat: 0, carbs: 11.3 } },
    ],
    searchTags: ['white fish', 'cod', 'tilapia', 'fish fillet', 'baked fish'],
  },
  {
    id: 'us_shrimp',
    label: 'Shrimp',
    primaryHome: { tab: 'ingredient', bucket: 'lean_protein' },
    defaultMacro: { kcal: 112, protein: 27.1, fat: 0.3, carbs: 0.2 },
    amount: {
      unit: 'g',
      default: 113,
      step: 25,
      chips: [
        { label: '3 oz', value: 85 },
        { label: '4 oz', value: 113 },
        { label: '6 oz', value: 170 },
      ],
    },
    attributes: [
      { key: 'steamed', label: 'Steamed / Grilled', isDefault: true },
      // USDA 171970 (breaded and fried) 100g を既定量 113g に換算。脂質・糖質は元が 0.3 / 0.2g なので加算で足す
      { key: 'fried', label: 'Fried / Breaded', factor: { kcal: 2.444, protein: 0.89 }, macroDelta: { kcal: 0, protein: 0, fat: 13.6, carbs: 12.8 } },
    ],
    searchTags: ['shrimp', 'prawn', 'grilled shrimp', 'fried shrimp'],
  },
  {
    id: 'us_canned_tuna',
    label: 'Canned Tuna',
    primaryHome: { tab: 'ingredient', bucket: 'lean_protein' },
    defaultMacro: { kcal: 109, protein: 25, fat: 1, carbs: 0 },
    amount: {
      unit: 'g',
      default: 113,
      chips: [
        { label: '3 oz (½ can)', value: 85 },
        { label: '4 oz (1 can)', value: 113 },
      ],
    },
    attributes: [
      { key: 'in_water', label: 'In Water', isDefault: true },
      // USDA 173708 (light, canned in oil, drained) 113g ぶん
      { key: 'in_oil', label: 'In Oil', factor: { kcal: 2.05, protein: 1.316 }, macroDelta: { kcal: 0, protein: 0, fat: 8.3, carbs: 0 } },
    ],
    searchTags: ['tuna', 'canned tuna', 'tuna fish', 'albacore'],
  },
];

// ---------------------------------------------------------------------------
// Bucket 3: Eggs (egg)
// ---------------------------------------------------------------------------

const BUCKET_EGG: Identity[] = [
  {
    id: 'us_egg',
    label: 'Egg',
    primaryHome: { tab: 'ingredient', bucket: 'egg' },
    // 既定量は 2個。defaultMacro は「既定量ぶん」の値なので 2個分 (USDA large egg 1個 ≒ 72kcal/P6.3/F4.8)。
    // 以前は 1個分 (72) が 2個の値になっており、卵が半分に記録されていた (db-invariants で検出)。
    defaultMacro: { kcal: 144, protein: 12, fat: 10, carbs: 0.8 },
    amount: {
      unit: 'piece',
      default: 2,
      chips: [
        { label: '1', value: 1 },
        { label: '2', value: 2 },
        { label: '3', value: 3 },
        { label: '4', value: 4 },
      ],
    },
    attributes: [
      { key: 'scrambled', label: 'Scrambled', isDefault: true },
      // 目玉焼き 1個 ≒ 90kcal/P6.3/F7 (USDA fried egg) = 基準 (1個 72/6/5) の kcal ×1.25・脂質 ×1.4。
      // 脂質 ×1.8 は P/F/C から逆算した kcal と食い違っていた (基準量を2個分に直したことで検出)。
      { key: 'fried', label: 'Fried', factor: { kcal: 1.25, fat: 1.4 } },
      { key: 'boiled', label: 'Hard-boiled', factor: { kcal: 0.97, fat: 0.95 } },
      { key: 'poached', label: 'Poached', factor: { kcal: 1.0, fat: 1.0 } },
    ],
    asAddon: { unit: 'piece', unitAmount: 1, addedMacro: { kcal: 90, protein: 6, fat: 7, carbs: 1 }, defaultLabel: 'Egg' },
    searchTags: ['egg', 'eggs', 'hard boiled'],
  },
  {
    id: 'us_egg_whites',
    label: 'Egg Whites',
    primaryHome: { tab: 'ingredient', bucket: 'egg' },
    defaultMacro: { kcal: 68, protein: 14.3, fat: 0.2, carbs: 1 },
    amount: {
      unit: 'g',
      default: 132,
      chips: [
        { label: '3 whites (~¼c liquid)', value: 99 },
        { label: '4 whites', value: 132 },
      ],
    },
    // 種類は置かない (IA spec §1.6.1): 値が同じか差がごく小さく、選ぶ手がかりが無い。名前は検索の別名に残す
    searchTags: ['egg whites', 'egg white', 'liquid eggs', 'whites only'],
  },
];

// ---------------------------------------------------------------------------
// Bucket 4: Fatty Meat & Fish (fatty_protein)
// ---------------------------------------------------------------------------

const BUCKET_FATTY_PROTEIN: Identity[] = [
  {
    id: 'us_ground_beef',
    label: 'Ground Beef',
    primaryHome: { tab: 'ingredient', bucket: 'fatty_protein' },
    defaultMacro: { kcal: 283, protein: 24.9, fat: 19.2, carbs: 0 },
    amount: {
      unit: 'g',
      default: 113,
      step: 25,
      chips: [
        { label: '3 oz', value: 85 },
        { label: '4 oz', value: 113 },
        { label: '6 oz', value: 170 },
      ],
    },
    attributes: [
      { key: 'regular', label: '80/20', isDefault: true },
      // USDA の patty, cooked, pan-broiled (80/20=171798, 90/10=171793, 95/5=171792) 100g ぶん
      { key: 'lean', label: '90/10', factor: { kcal: 0.816, protein: 1.146, fat: 0.627 } },
      { key: 'extra_lean', label: '95/5', factor: { kcal: 0.656, protein: 1.173, fat: 0.35 } },
    ],
    searchTags: ['ground beef', 'beef', 'hamburger meat', 'mince'],
  },
  {
    id: 'us_steak',
    label: 'Steak',
    primaryHome: { tab: 'ingredient', bucket: 'fatty_protein' },
    defaultMacro: { kcal: 485, protein: 41, fat: 36, carbs: 0 },
    amount: {
      unit: 'g',
      default: 170,
      step: 30,
      chips: [
        { label: '4 oz', value: 113 },
        { label: '6 oz', value: 170 },
        { label: '8 oz', value: 227 },
      ],
    },
    attributes: [
      { key: 'ribeye', label: 'Ribeye', isDefault: true },
      { key: 'sirloin', label: 'Sirloin', factor: { kcal: 0.85, fat: 0.65 } },
      { key: 'filet', label: 'Filet Mignon', factor: { kcal: 0.75, fat: 0.5 } },
    ],
    searchTags: ['steak', 'ribeye', 'sirloin', 'filet', 'beef steak'],
  },
  {
    id: 'us_pork_chop',
    label: 'Pork',
    primaryHome: { tab: 'ingredient', bucket: 'fatty_protein' },
    defaultMacro: { kcal: 297, protein: 36, fat: 15.7, carbs: 0 },
    amount: {
      unit: 'g',
      default: 142,
      step: 25,
      chips: [
        { label: '4 oz', value: 113 },
        { label: '5 oz', value: 142 },
        { label: '6 oz', value: 170 },
      ],
    },
    attributes: [
      { key: 'chop', label: 'Pork Chop', isDefault: true },
      { key: 'tenderloin', label: 'Tenderloin', factor: { kcal: 0.7, fat: 0.45 } },
      { key: 'ribs', label: 'Ribs', factor: { kcal: 1.4, fat: 2.0 } },
    ],
    searchTags: ['pork', 'ribs'],
  },
  {
    id: 'us_bacon_strip',
    label: 'Bacon',
    primaryHome: { tab: 'ingredient', bucket: 'fatty_protein' },
    // 2 strips ≒ 90kcal (USDA cooked bacon 1 slice 8g ≒ 43)。asAddon の 2 strips = 90 と同じ値。
    // 以前の 148 は 1 strip ≒ 74 で実物の約1.7倍だった (db-invariants の外部アンカーで検出)。
    defaultMacro: { kcal: 90, protein: 6, fat: 7, carbs: 0.2 },
    amount: {
      unit: 'piece',
      default: 2,
      chips: [
        { label: '1 strip', value: 1 },
        { label: '2 strips', value: 2 },
        { label: '3 strips', value: 3 },
        { label: '4 strips', value: 4 },
      ],
    },
    attributes: [
      { key: 'regular', label: 'Regular', isDefault: true },
      { key: 'turkey_bacon', label: 'Turkey Bacon', factor: { kcal: 0.75, fat: 0.5, protein: 0.85 } },
      { key: 'thick_cut', label: 'Thick-cut', factor: { kcal: 1.5, fat: 1.5, protein: 1.4 } },
    ],
    asAddon: { unit: 'piece', unitAmount: 2, addedMacro: { kcal: 90, protein: 6, fat: 7, carbs: 0 }, defaultLabel: 'Bacon' },
    searchTags: ['bacon', 'bacon strip', 'breakfast bacon'],
  },
  {
    id: 'us_sausage',
    label: 'Sausage',
    primaryHome: { tab: 'ingredient', bucket: 'fatty_protein' },
    defaultMacro: { kcal: 290, protein: 17, fat: 24, carbs: 2 },
    amount: {
      unit: 'piece',
      default: 2,
      chips: [
        { label: '1 link/patty', value: 1 },
        { label: '2', value: 2 },
        { label: '3', value: 3 },
      ],
    },
    attributes: [
      { key: 'pork', label: 'Pork Sausage', isDefault: true },
      { key: 'italian', label: 'Italian Sausage', factor: { kcal: 1.0, protein: 1.0 } },
      { key: 'chicken', label: 'Chicken Sausage', factor: { kcal: 0.6, fat: 0.4 } },
    ],
    asAddon: { unit: 'piece', unitAmount: 1, addedMacro: { kcal: 145, protein: 8, fat: 12, carbs: 1 }, defaultLabel: 'Sausage Patty' },
    searchTags: ['sausage', 'breakfast sausage', 'sausage link'],
  },
  {
    id: 'us_salmon',
    label: 'Salmon',
    primaryHome: { tab: 'ingredient', bucket: 'fatty_protein' },
    defaultMacro: { kcal: 350, protein: 37.4, fat: 21, carbs: 0 },
    amount: {
      unit: 'g',
      default: 170,
      step: 25,
      chips: [
        { label: '3 oz', value: 85 },
        { label: '4 oz', value: 113 },
        { label: '6 oz', value: 170 },
      ],
    },
    attributes: [
      { key: 'atlantic', label: 'Atlantic', isDefault: true },
      { key: 'wild', label: 'Wild-caught', factor: { kcal: 0.85, fat: 0.65 } },
      { key: 'smoked', label: 'Smoked (lox)', factor: { kcal: 0.568, protein: 0.83, fat: 0.35 } }, // USDA 171985
    ],
    searchTags: ['salmon', 'wild salmon'], // smoked salmon / lox は種類 (smoked) の別名 (search-aliases.us.ts)
  },
];

// ---------------------------------------------------------------------------
// Bucket 5: Dairy & Soy (dairy_soy)
// ---------------------------------------------------------------------------

const BUCKET_DAIRY_SOY: Identity[] = [
  {
    id: 'us_milk',
    label: 'Milk',
    primaryHome: { tab: 'ingredient', bucket: 'dairy_soy' },
    defaultMacro: { kcal: 122, protein: 8, fat: 4.8, carbs: 12 },
    amount: {
      unit: 'ml',
      default: 240,
      step: 60,
      chips: [
        { label: '8 fl oz', value: 240 },
        { label: '12 fl oz', value: 355 },
        { label: '16 fl oz', value: 480 },
      ],
    },
    attributes: [
      { key: 'whole', label: 'Whole', isDefault: true },
      { key: '2pct', label: '2%', factor: { kcal: 0.82, fat: 0.5 } },
      { key: 'skim', label: 'Skim', factor: { kcal: 0.68, fat: 0.1 } },
    ],
    searchTags: ['milk', 'dairy milk'],
  },
  {
    id: 'us_cheese_slice',
    label: 'Cheese',
    primaryHome: { tab: 'ingredient', bucket: 'dairy_soy' },
    defaultMacro: { kcal: 113, protein: 7, fat: 9, carbs: 0.4 },
    amount: {
      unit: 'piece',
      default: 1,
      chips: [
        { label: '1 slice (1oz)', value: 1 },
        { label: '2 slices', value: 2 },
        { label: '¼ cup shredded', value: 0.7 },
      ],
    },
    attributes: [
      { key: 'cheddar', label: 'Cheddar', isDefault: true },
      { key: 'american', label: 'American', factor: { kcal: 0.95, fat: 0.95 } },
      { key: 'mozzarella', label: 'Mozzarella', factor: { kcal: 0.85, fat: 0.75 } },
      { key: 'swiss', label: 'Swiss', factor: { kcal: 1.05, protein: 1.1 } },
    ],
    asAddon: { unit: 'piece', unitAmount: 1, addedMacro: { kcal: 100, protein: 6, fat: 8, carbs: 1 }, defaultLabel: 'Cheese (1 slice)' },
    searchTags: ['cheese', 'cheddar', 'mozzarella', 'swiss', 'shredded cheese'],
  },
  {
    id: 'us_greek_yogurt',
    label: 'Greek Yogurt',
    primaryHome: { tab: 'ingredient', bucket: 'dairy_soy' },
    defaultMacro: { kcal: 100, protein: 17, fat: 0.7, carbs: 6 },
    amount: {
      unit: 'g',
      default: 170,
      chips: [
        { label: '6 oz', value: 170 },
        { label: '8 oz', value: 227 },
      ],
    },
    attributes: [
      { key: 'nonfat', label: 'Nonfat', isDefault: true },
      { key: '2pct', label: '2%', factor: { kcal: 1.3, fat: 6.0 } },
      { key: 'whole', label: 'Whole', factor: { kcal: 1.6, fat: 12.0 } },
    ],
    searchTags: ['greek yogurt', 'yogurt', 'protein yogurt'],
  },
  {
    id: 'us_cottage_cheese',
    label: 'Cottage Cheese',
    primaryHome: { tab: 'ingredient', bucket: 'dairy_soy' },
    defaultMacro: { kcal: 206, protein: 25, fat: 9, carbs: 8 },
    amount: {
      unit: 'g',
      default: 226,
      chips: [
        { label: '½ cup', value: 113 },
        { label: '1 cup', value: 226 },
      ],
    },
    attributes: [
      { key: '4pct', label: '4% Milkfat', isDefault: true },
      { key: 'lowfat', label: 'Lowfat (2%)', factor: { kcal: 0.75, fat: 0.4 } },
    ],
    searchTags: ['cottage cheese', 'cottage', 'protein cottage cheese'],
  },
  {
    id: 'us_tofu_us',
    label: 'Tofu',
    primaryHome: { tab: 'ingredient', bucket: 'dairy_soy' },
    defaultMacro: { kcal: 109, protein: 12.7, fat: 5.8, carbs: 4 },
    amount: {
      unit: 'g',
      default: 140,
      step: 30,
      chips: [
        { label: '3 oz', value: 85 },
        { label: '5 oz', value: 140 },
        { label: '7 oz', value: 200 },
      ],
    },
    attributes: [
      { key: 'firm', label: 'Firm', isDefault: true },
      { key: 'silken', label: 'Silken', factor: { kcal: 0.7, protein: 0.75, fat: 0.6 } },
      { key: 'extra_firm', label: 'Extra Firm', factor: { kcal: 1.1, protein: 1.1, fat: 1.05 } },
    ],
    searchTags: ['tofu', 'soy'],
  },
  {
    id: 'us_plant_milk',
    label: 'Plant Milk',
    primaryHome: { tab: 'ingredient', bucket: 'dairy_soy' },
    defaultMacro: { kcal: 60, protein: 2, fat: 2.5, carbs: 8 },
    amount: {
      unit: 'ml',
      default: 240,
      step: 60,
      chips: [
        { label: '8 fl oz', value: 240 },
        { label: '12 fl oz', value: 355 },
      ],
    },
    attributes: [
      { key: 'oat', label: 'Oat Milk', isDefault: true },
      { key: 'almond', label: 'Almond Milk', factor: { kcal: 0.6, protein: 0.6, carbs: 0.5 } },
      { key: 'soy', label: 'Soy Milk', factor: { kcal: 1.35, protein: 3.5, fat: 1.6 } },
    ],
    searchTags: ['plant milk', 'oat milk', 'almond milk', 'soy milk', 'dairy-free milk'],
  },
];

// ---------------------------------------------------------------------------
// Bucket 6: Vegetables (veggies)
// ---------------------------------------------------------------------------

const BUCKET_VEGGIES: Identity[] = [
  {
    id: 'us_salad_greens',
    label: 'Salad Greens',
    primaryHome: { tab: 'ingredient', bucket: 'veggies' },
    defaultMacro: { kcal: 21, protein: 2.1, fat: 0.3, carbs: 3.2 },
    amount: {
      unit: 'g',
      default: 90,
      step: 20,
      chips: [
        { label: '2 cups', value: 60 },
        { label: '3 cups', value: 90 },
        { label: '4 cups', value: 120 },
      ],
    },
    attributes: [
      { key: 'mixed', label: 'Mixed Greens', isDefault: true },
      { key: 'romaine', label: 'Romaine', factor: { kcal: 1.0, protein: 1.0 } },
      { key: 'spinach', label: 'Spinach', factor: { kcal: 0.85, protein: 1.1 } },
    ],
    searchTags: ['salad greens', 'mixed greens', 'romaine', 'spinach', 'lettuce', 'spring mix'],
  },
  {
    id: 'us_broccoli',
    label: 'Broccoli',
    primaryHome: { tab: 'ingredient', bucket: 'veggies' },
    defaultMacro: { kcal: 28, protein: 2.7, fat: 0.3, carbs: 5.5 },
    amount: {
      unit: 'g',
      default: 91,
      step: 25,
      chips: [
        { label: '1 cup', value: 91 },
        { label: '2 cups', value: 182 },
      ],
    },
    attributes: [
      { key: 'raw', label: 'Raw', isDefault: true },
      { key: 'steamed', label: 'Steamed', factor: { kcal: 1.0 } },
      { key: 'roasted', label: 'Roasted', factor: { kcal: 1.3, fat: 3.0 } },
    ],
    searchTags: ['broccoli'],
  },
  {
    id: 'us_beans_legumes',
    label: 'Beans / Legumes',
    primaryHome: { tab: 'ingredient', bucket: 'veggies' },
    defaultMacro: { kcal: 225, protein: 15, fat: 1, carbs: 40 },
    amount: {
      unit: 'g',
      default: 172,
      chips: [
        { label: '½ cup', value: 86 },
        { label: '1 cup', value: 172 },
      ],
    },
    attributes: [
      { key: 'black_beans', label: 'Black Beans', isDefault: true },
      { key: 'chickpeas', label: 'Chickpeas', factor: { kcal: 1.13, protein: 0.97, fat: 2.5, carbs: 1.05 } },
      { key: 'lentils', label: 'Lentils', factor: { kcal: 1.0, protein: 1.1, carbs: 0.98 } },
      { key: 'pinto', label: 'Pinto Beans', factor: { kcal: 0.98, protein: 0.97 } },
    ],
    searchTags: ['beans', 'black beans', 'chickpeas', 'lentils', 'pinto beans', 'legumes'],
  },
  {
    id: 'us_corn',
    label: 'Corn',
    primaryHome: { tab: 'ingredient', bucket: 'veggies' },
    defaultMacro: { kcal: 148, protein: 5.2, fat: 2.3, carbs: 32.3 }, // USDA 169999 (boiled, drained) 154g ぶん
    amount: {
      unit: 'g',
      default: 154,
      chips: [
        { label: '1 cup', value: 154 },
        { label: '1 ear', value: 90 },
      ],
    },
    attributes: [
      { key: 'cooked', label: 'Cooked', isDefault: true },
      { key: 'on_cob', label: 'On the Cob', factor: { kcal: 0.518, protein: 0.577, fat: 0.78, carbs: 0.52 } }, // 芯つきの重さを含む。値は以前のまま (基準を USDA に直したぶん倍率を取り直した)
    ],
    searchTags: ['corn', 'sweet corn', 'kernel corn'],
  },
  {
    id: 'us_mixed_veg',
    label: 'Mixed Vegetables',
    primaryHome: { tab: 'ingredient', bucket: 'veggies' },
    defaultMacro: { kcal: 118, protein: 5.2, fat: 0.3, carbs: 24 },
    amount: {
      unit: 'g',
      default: 182,
      chips: [
        { label: '1 cup', value: 182 },
        { label: '1½ cup', value: 273 },
      ],
    },
    // 種類は置かない (IA spec §1.6.1): 値が同じか差がごく小さく、選ぶ手がかりが無い。名前は検索の別名に残す
    searchTags: ['mixed vegetables', 'mixed veg', 'frozen vegetables', 'stir fry veg'],
  },
];

// ---------------------------------------------------------------------------
// Bucket 7: Fruit (fruit)
// ---------------------------------------------------------------------------

const BUCKET_FRUIT: Identity[] = [
  {
    id: 'us_banana',
    label: 'Banana',
    primaryHome: { tab: 'ingredient', bucket: 'fruit' },
    defaultMacro: { kcal: 105, protein: 1.3, fat: 0.4, carbs: 27 },
    amount: {
      unit: 'piece',
      default: 1,
      chips: [
        { label: '½', value: 0.5 },
        { label: '1 medium', value: 1 },
        { label: '1 large', value: 1.3 },
      ],
    },
    searchTags: ['banana', 'bananas'],
  },
  {
    id: 'us_apple',
    label: 'Apple',
    primaryHome: { tab: 'ingredient', bucket: 'fruit' },
    defaultMacro: { kcal: 95, protein: 0.5, fat: 0.3, carbs: 25 },
    amount: {
      unit: 'piece',
      default: 1,
      chips: [
        { label: '1 small', value: 0.7 },
        { label: '1 medium', value: 1 },
        { label: '1 large', value: 1.3 },
      ],
    },
    searchTags: ['apple', 'apples', 'fuji', 'gala', 'honeycrisp'],
  },
  {
    id: 'us_berries',
    label: 'Berries',
    primaryHome: { tab: 'ingredient', bucket: 'fruit' },
    defaultMacro: { kcal: 38, protein: 0.5, fat: 0.2, carbs: 9 },
    amount: {
      unit: 'g',
      default: 75,
      step: 25,
      chips: [
        { label: '½ cup', value: 75 },
        { label: '1 cup', value: 150 },
      ],
    },
    attributes: [
      { key: 'mixed', label: 'Mixed Berries', isDefault: true },
      { key: 'strawberry', label: 'Strawberries', factor: { kcal: 0.64, carbs: 0.75 } },
      { key: 'blueberry', label: 'Blueberries', factor: { kcal: 1.14, carbs: 1.17 } },
    ],
    searchTags: ['berries', 'strawberry', 'blueberry', 'raspberries'],
  },
  {
    id: 'us_orange',
    label: 'Orange',
    primaryHome: { tab: 'ingredient', bucket: 'fruit' },
    defaultMacro: { kcal: 62, protein: 1.2, fat: 0.2, carbs: 15 },
    amount: {
      unit: 'piece',
      default: 1,
      chips: [
        { label: '1 small', value: 0.75 },
        { label: '1 medium', value: 1 },
        { label: '1 large', value: 1.3 },
      ],
    },
    searchTags: ['orange', 'clementine', 'mandarin', 'tangerine'],
  },
  {
    id: 'us_grapes',
    label: 'Grapes',
    primaryHome: { tab: 'ingredient', bucket: 'fruit' },
    defaultMacro: { kcal: 62, protein: 0.6, fat: 0.2, carbs: 16 },
    amount: {
      unit: 'g',
      default: 92,
      step: 30,
      chips: [
        { label: '~15 grapes', value: 92 },
        { label: '~30 grapes', value: 184 },
      ],
    },
    searchTags: ['grapes', 'red grapes', 'green grapes'],
  },
  {
    id: 'us_melon',
    label: 'Melon',
    primaryHome: { tab: 'ingredient', bucket: 'fruit' },
    defaultMacro: { kcal: 46, protein: 1.1, fat: 0.2, carbs: 11 },
    amount: {
      unit: 'g',
      default: 160,
      step: 30,
      chips: [
        { label: '1 cup', value: 160 },
        { label: '2 cups', value: 320 },
      ],
    },
    attributes: [
      { key: 'watermelon', label: 'Watermelon', isDefault: true },
      { key: 'cantaloupe', label: 'Cantaloupe', factor: { kcal: 1.13, protein: 1.27, carbs: 1.0 } },
      { key: 'honeydew', label: 'Honeydew', factor: { kcal: 1.28, carbs: 1.27 } },
    ],
    searchTags: ['melon', 'watermelon', 'cantaloupe', 'honeydew'],
  },
  {
    id: 'us_fruit_other',
    label: 'Other Fruit',
    primaryHome: { tab: 'ingredient', bucket: 'fruit' },
    defaultMacro: { kcal: 75, protein: 0.8, fat: 0.2, carbs: 20 },
    amount: {
      unit: 'g',
      default: 150,
      step: 30,
      chips: [
        { label: '1 cup', value: 150 },
        { label: '2 cups', value: 300 },
      ],
    },
    attributes: [
      { key: 'pineapple', label: 'Pineapple', isDefault: true }, // USDA SR 169124 Pineapple, raw, 150g
      { key: 'mango', label: 'Mango', factor: { kcal: 1.2, protein: 1.52, fat: 3.17, carbs: 1.14 } }, // USDA SR 169910 Mangos, raw
      { key: 'peach', label: 'Peach', factor: { kcal: 0.78, protein: 1.69, fat: 2.08, carbs: 0.73 } }, // USDA SR 169928 Peaches, yellow, raw
      { key: 'pear', label: 'Pear', factor: { kcal: 1.14, protein: 0.67, fat: 1.17, carbs: 1.16 } }, // USDA SR 169118 Pears, raw
      { key: 'kiwi', label: 'Kiwi', factor: { kcal: 1.22, protein: 2.11, fat: 4.33, carbs: 1.12 } }, // USDA SR 168153 Kiwifruit, green, raw
      { key: 'cherries', label: 'Cherries', factor: { kcal: 1.26, protein: 1.96, fat: 1.67, carbs: 1.22 } }, // USDA SR 171719 Cherries, sweet, raw
      { key: 'plum', label: 'Plum', factor: { kcal: 0.92, protein: 1.3, fat: 2.33, carbs: 0.87 } }, // USDA SR 169949 Plums, raw
    ],
    searchTags: ['fruit', 'pineapple', 'mango', 'peach', 'pear', 'kiwi', 'cherries', 'cherry', 'plum', 'nectarine'],
  },
];

// ---------------------------------------------------------------------------
// Bucket 8: Fats & Sauces (added_fat)
// ---------------------------------------------------------------------------

const BUCKET_ADDED_FAT: Identity[] = [
  {
    id: 'us_butter',
    label: 'Butter',
    primaryHome: { tab: 'ingredient', bucket: 'added_fat' },
    defaultMacro: { kcal: 102, protein: 0.1, fat: 11.5, carbs: 0 },
    amount: {
      unit: 'g',
      default: 14,
      step: 7,
      chips: [
        { label: '1 tsp', value: 5 },
        { label: '1 tbsp', value: 14 },
        { label: '2 tbsp', value: 28 },
      ],
    },
    // 種類は置かない (IA spec §1.6.1): 値が同じか差がごく小さく、選ぶ手がかりが無い。名前は検索の別名に残す
    asAddon: { unit: 'g', unitAmount: 14, addedMacro: { kcal: 100, protein: 0, fat: 11, carbs: 0 }, defaultLabel: 'Butter (1 tbsp)' },
    searchTags: ['butter'],
  },
  {
    id: 'us_olive_oil',
    label: 'Olive Oil',
    primaryHome: { tab: 'ingredient', bucket: 'added_fat' },
    defaultMacro: { kcal: 119, protein: 0, fat: 13.5, carbs: 0 },
    amount: {
      unit: 'ml',
      default: 14,
      step: 7,
      chips: [
        { label: '1 tsp', value: 5 },
        { label: '1 tbsp', value: 14 },
        { label: '2 tbsp', value: 28 },
      ],
    },
    searchTags: ['olive oil', 'EVOO', 'extra virgin olive oil', 'oil'],
  },
  {
    id: 'us_mayo_tbsp',
    label: 'Mayo',
    primaryHome: { tab: 'ingredient', bucket: 'added_fat' },
    defaultMacro: { kcal: 94, protein: 0.1, fat: 10, carbs: 0.4 },
    amount: {
      unit: 'g',
      default: 14,
      step: 7,
      chips: [
        { label: '1 tbsp', value: 14 },
        { label: '2 tbsp', value: 28 },
        { label: '3 tbsp', value: 42 },
      ],
    },
    attributes: [
      { key: 'regular', label: 'Regular', isDefault: true },
      { key: 'light', label: 'Light Mayo', factor: { kcal: 0.4, fat: 0.35 } },
    ],
    searchTags: ['mayo', 'mayonnaise'],
  },
  {
    id: 'us_ranch_tbsp',
    label: 'Ranch Dressing',
    primaryHome: { tab: 'ingredient', bucket: 'added_fat' },
    defaultMacro: { kcal: 65, protein: 0.3, fat: 7, carbs: 1 },
    amount: {
      unit: 'ml',
      default: 15,
      step: 15,
      chips: [
        { label: '1 tbsp', value: 15 },
        { label: '2 tbsp', value: 30 },
        { label: '3 tbsp', value: 45 },
      ],
    },
    attributes: [
      { key: 'regular', label: 'Regular', isDefault: true },
      { key: 'light', label: 'Light', factor: { kcal: 0.5, fat: 0.4 } },
    ],
    searchTags: ['ranch', 'ranch dressing', 'ranch dip', 'creamy dressing'],
  },
  {
    id: 'us_peanut_butter',
    label: 'Peanut Butter',
    primaryHome: { tab: 'ingredient', bucket: 'added_fat' },
    defaultMacro: { kcal: 190, protein: 7, fat: 16, carbs: 7 },
    amount: {
      unit: 'g',
      default: 32,
      step: 16,
      chips: [
        { label: '1 tbsp', value: 16 },
        { label: '2 tbsp', value: 32 },
        { label: '3 tbsp', value: 48 },
      ],
    },
    attributes: [
      { key: 'regular', label: 'Regular', isDefault: true },
      { key: 'powdered', label: 'Powdered PB', factor: { kcal: 0.3, fat: 0.12, carbs: 0.8 } },
    ],
    searchTags: ['peanut butter', 'PB', 'natural peanut butter', 'almond butter'],
  },
  {
    id: 'us_nuts_mixed',
    label: 'Nuts',
    primaryHome: { tab: 'ingredient', bucket: 'added_fat' },
    defaultMacro: { kcal: 172, protein: 5, fat: 15, carbs: 6 },
    amount: {
      unit: 'g',
      default: 28,
      step: 14,
      chips: [
        { label: '1 oz', value: 28 },
        { label: '1.5 oz', value: 42 },
      ],
    },
    attributes: [
      { key: 'mixed', label: 'Mixed Nuts', isDefault: true },
      { key: 'almonds', label: 'Almonds', factor: { kcal: 1.0, protein: 1.2, fat: 1.0 } },
      { key: 'cashews', label: 'Cashews', factor: { kcal: 0.9, protein: 1.02, fat: 0.82, carbs: 1.41 } }, // USDA 170162 (raw) 28g ぶん
      { key: 'walnuts', label: 'Walnuts', factor: { kcal: 1.1, fat: 1.1, carbs: 0.65 } },
    ],
    asAddon: { unit: 'g', unitAmount: 28, addedMacro: { kcal: 90, protein: 3, fat: 8, carbs: 3 }, defaultLabel: 'Nuts (1 oz)' },
    searchTags: ['nuts', 'almonds', 'walnuts', 'cashews', 'trail mix'],
  },
  {
    id: 'us_dip_spread',
    label: 'Dips & Spreads',
    primaryHome: { tab: 'ingredient', bucket: 'added_fat' },
    defaultMacro: { kcal: 71, protein: 2.3, fat: 5.3, carbs: 4.5 },
    referenceDescription: '2 tbsp',
    amount: {
      unit: 'g',
      default: 30,
      step: 15,
      chips: [
        { label: '2 tbsp', value: 30 },
        { label: '¼ cup', value: 60 },
      ],
    },
    attributes: [
      { key: 'hummus', label: 'Hummus', isDefault: true }, // USDA SR 174289 Hummus, commercial, 2 tbsp 30g
      { key: 'guacamole', label: 'Guacamole', factor: { kcal: 0.56, protein: 0.2, fat: 0.69, carbs: 0.59 } }, // avocado (USDA SR 171706) 80% + 玉ねぎ・ライム等 20% の仮定。USDA SR に guacamole が無い
      { key: 'cream_cheese', label: 'Cream Cheese', factor: { kcal: 1.43, protein: 0.76, fat: 1.87, carbs: 0.36 } }, // USDA SR 173418 Cheese, cream, 2 tbsp 29g
    ],
    searchTags: ['hummus', 'guacamole', 'cream cheese', 'dip', 'spread'],
  },
];

// ---------------------------------------------------------------------------
// Bucket 9: Snacks & Drinks (snack_drink)  [quickTapDisabled on bucket]
// ---------------------------------------------------------------------------

const BUCKET_SNACK_DRINK: Identity[] = [
  {
    id: 'us_chips',
    label: 'Chips',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 155, protein: 2, fat: 10, carbs: 15 },
    amount: {
      unit: 'g',
      default: 28,
      step: 14,
      chips: [
        { label: '1 oz (sm bag)', value: 28 },
        { label: '2 oz', value: 56 },
      ],
    },
    attributes: [
      { key: 'potato', label: 'Potato Chips', isDefault: true },
      { key: 'tortilla', label: 'Tortilla Chips', factor: { kcal: 0.9, fat: 0.75, carbs: 1.07 } },
      { key: 'baked', label: 'Baked', factor: { kcal: 0.6, fat: 0.28, carbs: 1.07 } },
      { key: 'popcorn', label: 'Popcorn (air-popped)', factor: { kcal: 0.7, protein: 1.81, fat: 0.13, carbs: 1.45 } }, // USDA SR 167959 Snacks, popcorn, air-popped, 28g
      { key: 'pretzels', label: 'Pretzels', factor: { kcal: 0.69, protein: 1.41, fat: 0.08, carbs: 1.5 } }, // USDA SR 167555 Snacks, pretzels, hard, plain, salted, 28g
    ],
    searchTags: ['chips', 'Lays', 'popcorn', 'pretzels'], // Doritos / Fritos は種類 (tortilla) の別名
  },
  {
    id: 'us_cookies',
    label: 'Cookies',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 210, protein: 2.5, fat: 10, carbs: 30 },
    amount: {
      unit: 'piece',
      default: 2,
      chips: [
        { label: '1', value: 1 },
        { label: '2', value: 2 },
        { label: '3', value: 3 },
      ],
    },
    attributes: [
      { key: 'chocolate_chip', label: 'Chocolate Chip', isDefault: true },
      // USDA 172718 (chocolate sandwich, regular)。1枚 12g なので 3枚 (36g = USDA の portion) を既定にする
      {
        key: 'oreo', label: 'Sandwich Cookie', factor: { kcal: 0.795, protein: 0.75, fat: 0.69, carbs: 0.853 },
        amount: { unit: 'piece', default: 3, chips: [{ label: '1', value: 1 }, { label: '3', value: 3 }, { label: '5', value: 5 }] },
      },
    ],
    searchTags: ['cookies', 'biscuit'], // Oreos は種類 (oreo) の別名
  },
  {
    id: 'us_ice_cream',
    label: 'Ice Cream',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 267, protein: 4.5, fat: 14, carbs: 32 },
    amount: {
      unit: 'g',
      default: 132,
      chips: [
        { label: '½ cup', value: 66 },
        { label: '1 cup', value: 132 },
        { label: '1.5 cup', value: 198 },
      ],
    },
    attributes: [
      { key: 'regular', label: 'Regular', isDefault: true },
      { key: 'low_fat', label: 'Low-fat / Light', factor: { kcal: 0.65, fat: 0.35 } },
    ],
    searchTags: ['ice cream', 'frozen yogurt', 'gelato', 'soft serve'],
  },
  {
    id: 'us_soda',
    label: 'Soda / Soft Drink',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 155, protein: 0, fat: 0, carbs: 40 },
    amount: {
      unit: 'ml',
      default: 355,
      chips: [
        { label: '12 fl oz can', value: 355 },
        { label: '20 fl oz', value: 591 },
      ],
    },
    attributes: [
      { key: 'regular', label: 'Regular', isDefault: true },
      { key: 'diet', label: 'Diet / Zero', factor: { kcal: 0, protein: 0, fat: 0, carbs: 0 } },
    ],
    searchTags: ['soda', 'cola', 'Coke', 'Pepsi', 'soft drink', 'pop'],
  },
  {
    id: 'us_protein_bar',
    label: 'Protein Bar',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 220, protein: 20, fat: 7, carbs: 24 },
    amount: {
      unit: 'piece',
      default: 1,
      chips: [
        { label: '1 bar', value: 1 },
        { label: '½ bar', value: 0.5 },
      ],
    },
    attributes: [
      { key: 'regular', label: 'Standard', isDefault: true },
      { key: 'quest', label: 'Fiber-rich', description: 'High-fiber, lower-sugar bars', factor: { kcal: 0.88, protein: 1.0, carbs: 0.67 } },
    ],
    searchTags: ['protein bar', 'Quest bar', 'Kind bar', 'RXBAR', 'energy bar'],
  },
  {
    id: 'us_crackers_snack',
    label: 'Crackers',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 153, protein: 2, fat: 7.9, carbs: 18.4 },
    amount: {
      unit: 'g',
      default: 30,
      step: 15,
      chips: [
        { label: '~10 crackers', value: 30 },
        { label: '~20 crackers', value: 60 },
      ],
    },
    attributes: [
      { key: 'ritz', label: 'Butter Crackers', isDefault: true },
      { key: 'wheat', label: 'Wheat Crackers', factor: { kcal: 1.0, protein: 1.2, fat: 0.95 } },
    ],
    searchTags: ['crackers', 'Ritz', 'saltines', 'graham crackers', 'Wheat Thins'],
  },
  // Black coffee and plain tea are not logged; this one records only what you add (IA spec §1.6.2).
  // The base is 0 kcal and the log is the sum of the counted items. Values are approximate (not yet checked against USDA).
  {
    id: 'us_coffee_tea',
    label: 'Coffee / Tea',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 0, protein: 0, fat: 0, carbs: 0 },
    amount: { unit: 'piece', default: 1, unitLabel: 'add-ins' },
    quickTapDisabled: true,
    counted: {
      label: 'Add-ins',
      addonIds: ['us_drink_sugar', 'us_drink_milk', 'us_drink_half_half', 'us_drink_creamer'],
      hint: 'Black coffee or plain tea? No need to log it.',
    },
    allowedAddonIds: ['us_drink_sugar', 'us_drink_milk', 'us_drink_half_half', 'us_drink_creamer'],
    searchTags: ['coffee', 'tea', 'hot tea', 'green tea', 'black tea', 'herbal tea', 'coffee with cream', 'coffee with sugar'],
  },
  {
    id: 'us_coffee_drink',
    label: 'Specialty Coffee',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 250, protein: 10, fat: 6, carbs: 40 },
    amount: {
      unit: 'ml',
      default: 473,
      chips: [
        { label: 'Medium (16oz)', value: 473 },
        { label: 'Large (20oz)', value: 591 },
      ],
    },
    attributes: [
      { key: 'latte', label: 'Latte', isDefault: true },
      { key: 'frappuccino', label: 'Frozen Blended', description: 'Coffee drinks blended with ice', factor: { kcal: 1.3, fat: 1.6, carbs: 1.4 } },
      { key: 'iced_coffee', label: 'Iced Coffee', factor: { kcal: 0.3, protein: 0.4, fat: 0.35, carbs: 0.35 } },
      // ブラックコーヒー (砂糖・ミルクなし)。ラテの 2% の 5 kcal。飲み物のログで「ほぼ 0 kcal」を選べる
    ],
    // frappuccino は種類 (Frozen Blended) の別名に置く — ここに置くと種類より先に着地する
    searchTags: ['coffee', 'latte', 'iced latte', 'specialty coffee', 'Starbucks'],
  },
  {
    id: 'us_energy_drink',
    label: 'Energy Drink',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 212, protein: 2, fat: 0, carbs: 50 },
    amount: {
      unit: 'ml',
      default: 473,
      chips: [
        { label: '12 oz', value: 355 },
        { label: '16 oz', value: 473 },
      ],
    },
    attributes: [
      { key: 'regular', label: 'Regular', isDefault: true },
      { key: 'sugar_free', label: 'Sugar-free / Zero', factor: { kcal: 0.09, carbs: 0.04 } },
    ],
    searchTags: ['energy drink', 'Red Bull', 'Monster', 'Celsius', 'Bang', 'G Fuel'],
  },
  {
    id: 'us_smoothie',
    label: 'Smoothie',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 330, protein: 8, fat: 5, carbs: 64 },
    amount: {
      unit: 'ml',
      default: 473,
      chips: [
        { label: 'Small (16oz)', value: 473 },
        { label: 'Large (24oz)', value: 710 },
      ],
    },
    attributes: [
      { key: 'fruit_blend', label: 'Fruit Blend', description: 'Mostly fruit and juice', isDefault: true },
      { key: 'protein', label: 'Protein Smoothie', description: 'Blended with protein powder or yogurt', factor: { kcal: 1.1, protein: 2.5, fat: 1.2 } },
      // USDA に該当が無い。果物 + 葉物の構成から P/F/C を見積もり、kcal は P/F/C からの計算値にそろえた (照合は未実施)
      { key: 'green', label: 'Green Smoothie', description: 'Greens blended with fruit', factor: { kcal: 0.82, protein: 1.1, carbs: 0.75 } },
    ],
    searchTags: ['smoothie', 'fruit smoothie', 'Jamba Juice'],
  },
  {
    id: 'us_sweet_tea',
    label: 'Sweet Tea',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 165, protein: 0, fat: 0, carbs: 40 },
    amount: {
      unit: 'ml',
      default: 355,
      chips: [
        { label: '12 oz', value: 355 },
        { label: '20 oz', value: 591 },
        { label: '32 oz', value: 946 },
      ],
    },
    attributes: [
      { key: 'sweet', label: 'Sweet', isDefault: true },
      { key: 'half_half', label: 'Half & Half', factor: { kcal: 0.5, carbs: 0.5 } },
      { key: 'unsweet', label: 'Unsweetened', factor: { kcal: 0.02, carbs: 0.0 } },
    ],
    searchTags: ['iced tea', 'Southern sweet tea', 'unsweet tea'],
  },
  // ── Alcohol cluster (§4.1) ─────────────────────────────────────────────
  {
    id: 'us_beer',
    label: 'Beer',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    // kcal is the independent anchor (§4.1 / §8.6); 4P+9F+4C ≠ kcal for alcohol.
    defaultMacro: { kcal: 153, protein: 2, fat: 0, carbs: 13 },
    amount: {
      unit: 'ml',
      default: 355,
      chips: [
        { label: '12 oz can/bottle', value: 355 },
        { label: '16 oz pint', value: 473 },
      ],
    },
    attributes: [
      { key: 'regular', label: 'Regular (~5% ABV)', isDefault: true },
      { key: 'light', label: 'Light Beer', factor: { kcal: 0.65, protein: 0.75, carbs: 0.54 } },
      { key: 'ipa', label: 'IPA (~7% ABV)', factor: { kcal: 1.25, protein: 1.2, carbs: 1.2 } },
    ],
    searchTags: ['beer', 'lager', 'IPA', 'craft beer', 'ale'],
  },
  {
    id: 'us_wine',
    label: 'Wine',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 125, protein: 0.1, fat: 0, carbs: 4 },
    amount: {
      unit: 'ml',
      default: 148,
      chips: [
        { label: '5 oz glass', value: 148 },
        { label: '9 oz pour', value: 266 },
      ],
    },
    attributes: [
      { key: 'red', label: 'Red Wine', isDefault: true },
      { key: 'white', label: 'White Wine', factor: { kcal: 0.99, carbs: 0.975 } },
      { key: 'rosé', label: 'Rosé', factor: { kcal: 0.96, carbs: 0.875 } },
      { key: 'sweet', label: 'Sweet / Dessert', description: 'Moscato, port, sherry and similar', factor: { kcal: 1.5, carbs: 4.5 } },
    ],
    searchTags: ['wine', 'rosé', 'pinot', 'cabernet'],
  },
  {
    id: 'us_cocktail',
    label: 'Cocktail',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 220, protein: 0, fat: 0, carbs: 22 },
    amount: {
      unit: 'ml',
      default: 200,
      chips: [
        { label: '1 cocktail', value: 200 },
        { label: '1.5× strong pour', value: 300 },
      ],
    },
    attributes: [
      { key: 'margarita', label: 'Margarita', isDefault: true },
      { key: 'gin_tonic', label: 'Gin & Tonic', factor: { kcal: 0.59, carbs: 0.36 } },
      { key: 'whiskey_soda', label: 'Whiskey & Soda', factor: { kcal: 0.5, carbs: 0.0 } },
      { key: 'shot', label: 'Shot (1.5 oz spirits)', factor: { kcal: 0.44, carbs: 0.0 } },
    ],
    searchTags: ['cocktail', 'margarita', 'gin tonic', 'whiskey', 'vodka', 'mojito', 'shot'],
  },
  {
    id: 'us_hard_seltzer',
    label: 'Hard Seltzer',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 100, protein: 0, fat: 0, carbs: 2 },
    amount: {
      unit: 'ml',
      default: 355,
      chips: [
        { label: '12 oz can', value: 355 },
        { label: '16 oz', value: 473 },
      ],
    },
    // 種類は置かない (IA spec §1.6.1): 値が同じか差がごく小さく、選ぶ手がかりが無い。名前は検索の別名に残す
    searchTags: ['hard seltzer', 'White Claw', 'Truly', 'Bud Light seltzer', 'seltzer'],
  },
  {
    id: 'us_pastry',
    label: 'Pastries',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 231, protein: 4.7, fat: 12, carbs: 26 },
    referenceDescription: '1 pastry (croissant / donut / muffin / danish)',
    amount: {
      unit: 'piece',
      default: 1,
      chips: [
        { label: '1', value: 1 },
        { label: '2', value: 2 },
      ],
    },
    attributes: [
      { key: 'croissant', label: 'Croissant', isDefault: true }, // USDA SR 174987 Croissants, butter, medium 57g
      { key: 'donut', label: 'Donut (glazed)', factor: { kcal: 1.04, protein: 0.82, fat: 1.14, carbs: 1.02 } }, // USDA SR 175062 Doughnuts, yeast-leavened, glazed, medium 60g
      { key: 'muffin', label: 'Muffin', factor: { kcal: 1.83, protein: 1.09, fat: 1.52, carbs: 2.29 } }, // USDA SR 172765 Muffins, blueberry, commercially prepared, medium 113g
      { key: 'danish', label: 'Danish / Cinnamon Roll', factor: { kcal: 1.13, protein: 0.97, fat: 1.22, carbs: 1.11 } }, // USDA SR 172753 Danish pastry, cinnamon, 65g
    ],
    searchTags: ['pastry', 'croissant', 'donut', 'doughnut', 'muffin', 'danish', 'cinnamon roll', 'scone', 'bakery'],
  },
  {
    id: 'us_dessert',
    label: 'Cake & Sweets',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 379, protein: 3.2, fat: 18, carbs: 55 },
    referenceDescription: '1 slice / 1 piece of cake, cheesecake, pie or a brownie',
    amount: {
      unit: 'piece',
      default: 1,
      chips: [
        { label: '1', value: 1 },
        { label: '2', value: 2 },
      ],
    },
    attributes: [
      { key: 'cake', label: 'Cake Slice', isDefault: true }, // USDA SR 174944 Cake, yellow, with chocolate frosting, 100g slice
      { key: 'cheesecake', label: 'Cheesecake', factor: { kcal: 1.06, protein: 2.18, fat: 1.58, carbs: 0.58 } }, // USDA SR 172711 Cake, cheesecake, 1 NLEA piece 125g
      { key: 'pie', label: 'Pie Slice', factor: { kcal: 0.78, protein: 0.75, fat: 0.77, carbs: 0.77 } }, // USDA SR 175011 Pie, apple, commercially prepared, 1/8 of 9" 125g
      { key: 'brownie', label: 'Brownie', factor: { kcal: 0.6, protein: 0.85, fat: 0.51, carbs: 0.65 } }, // USDA SR 172713 Cookies, brownies, commercially prepared, large square 56g
    ],
    searchTags: ['cake', 'cheesecake', 'pie', 'brownie', 'cupcake', 'dessert', 'sweets'],
  },
  {
    id: 'us_juice',
    label: 'Juice',
    primaryHome: { tab: 'ingredient', bucket: 'snack_drink' },
    defaultMacro: { kcal: 112, protein: 1.7, fat: 0.5, carbs: 26 },
    referenceDescription: '1 cup (8 oz) of juice',
    amount: {
      unit: 'ml',
      default: 240,
      step: 60,
      chips: [
        { label: '8 oz', value: 240 },
        { label: '12 oz', value: 355 },
        { label: '16 oz', value: 473 },
      ],
    },
    attributes: [
      { key: 'orange', label: 'Orange Juice', isDefault: true }, // USDA SR 169098 Orange juice, raw, 1 cup 248g
      { key: 'apple', label: 'Apple Juice', factor: { kcal: 1.02, protein: 0.14, fat: 0.65, carbs: 1.09 } }, // USDA SR 173933 Apple juice, canned or bottled, unsweetened, 1 cup 248g
      { key: 'cranberry', label: 'Cranberry Juice Cocktail', factor: { kcal: 1.22, protein: 0.0, fat: 0.51, carbs: 1.33 } }, // USDA SR 171903 Cranberry juice cocktail, bottled, 1 cup 253g
    ],
    searchTags: ['juice', 'cranberry juice', 'OJ'],
  },
];

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

/**
 * 量のチップがすべてオンス表記の食材は、オンスで入れられるようにする (g / ml はトグルで切り替える)。
 * 保存と計算は g / ml のまま。チップの量は書いてある値をそのまま使う (anchors)。
 */
function withOunces(identity: Identity): Identity {
  const { unit, chips, default: amountDefault } = identity.amount;
  if (identity.altAmount || (unit !== 'g' && unit !== 'ml') || !chips?.length) return identity;
  const ounces = chips.map((c) => ({ label: c.label, value: Number(/([\d.]+)\s*(?:fl )?oz/.exec(c.label)?.[1]), primary: c.value }));
  const base = ounces.find((o) => o.primary === amountDefault);
  if (!base || ounces.some((o) => Number.isNaN(o.value))) return identity;
  const fluid = unit === 'ml';
  return {
    ...identity,
    altAmount: {
      unit,
      unitLabel: fluid ? 'fl oz' : 'oz',
      default: base.value,
      step: fluid ? 1 : 0.5,
      gramsPerUnit: fluid ? 29.5735 : 28.3495,
      preferred: true,
      chips: ounces.map(({ label, value }) => ({ label, value })),
      anchors: ounces.map(({ value, primary }) => ({ value, primary })),
    },
  };
}

export const US_INGREDIENT_IDENTITIES: Identity[] = [
  ...BUCKET_STAPLE,
  ...BUCKET_LEAN_PROTEIN,
  ...BUCKET_EGG,
  ...BUCKET_FATTY_PROTEIN,
  ...BUCKET_DAIRY_SOY,
  ...BUCKET_VEGGIES,
  ...BUCKET_FRUIT,
  ...BUCKET_ADDED_FAT,
  ...BUCKET_SNACK_DRINK,
].map(withOunces);

export const US_INGREDIENT_IDENTITIES_BY_BUCKET = Object.fromEntries(
  US_INGREDIENT_IDENTITIES.reduce<Map<string, Identity[]>>((map, id) => {
    const key = id.primaryHome.bucket;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(id);
    return map;
  }, new Map()),
) as Partial<Record<string, Identity[]>>;
