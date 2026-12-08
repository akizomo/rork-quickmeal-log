/**
 * Identity-first information architecture types.
 *
 * Spec: docs/IA-identity-spec.md (v1.1)
 *
 * Hierarchy:
 *   Tab → Bucket → Identity → Attribute → Style → Add-on
 *
 * Design principles (PRD-aligned):
 *   ① 9-button × 2-tab structure (tap = default-record, long-press = detail)
 *   ② PFC convergence axis (food tab) — same bucket = similar PFC cluster
 *   ③ Genre × style axis (dish tab) — pre-clustered for 1-tap accuracy
 *   ④ Skip zero-calorie items (water, tea, soy sauce, etc.)
 *   ⑤ Plain-language labels
 */

import { Macro } from '@/types/nutrition';

// ---------------------------------------------------------------------------
// Tab / Bucket
// ---------------------------------------------------------------------------

export type IdentityTab = 'ingredient' | 'dish';

export type IngredientBucketKey =
  | 'staple'        // ごはんパン麺
  | 'lean_protein'  // 肉魚(低脂肪)
  | 'egg'           // 卵
  | 'fatty_protein' // 脂あり肉魚
  | 'dairy_soy'     // 乳・大豆
  | 'veggies'       // 野菜・汁物
  | 'fruit'         // 果物
  | 'added_fat'     // 油・調味
  | 'snack_drink';  // おやつ甘飲

export type DishBucketKey =
  // ── JP (locale: 'ja') ──────────────────────────────────────────
  | 'rice_dish'         // どんぶり
  | 'curry'             // カレー
  | 'chinese_noodles'   // ラーメン中華麺
  | 'japanese_noodles'  // うどん蕎麦
  | 'pasta'             // パスタ・ピザ
  | 'sushi'             // 寿司
  | 'sandwich'          // サンドバーガー
  | 'misc_dish'         // おかず・単品
  | 'meal_soup'         // 定食・鍋・汁
  // ── US (locale: 'en-US') — Phase 2 data (docs/US-food-db-design.md §3) ──
  | 'burger_sandwich'   // Burgers & Subs
  | 'pizza_pasta'       // Pizza & Pasta
  | 'chicken'           // Chicken
  | 'mexican'           // Mexican
  | 'american_plate'    // American Plates
  | 'soup_stew'         // Soups, Stews & Chili
  | 'bowl_salad'        // Bowls & Salads
  | 'asian_takeout'     // Asian Takeout
  | 'breakfast';        // Breakfast

export type BucketKey = IngredientBucketKey | DishBucketKey;

export interface BucketDef {
  key: BucketKey;
  tab: IdentityTab;
  label: string;       // UI display name (JP label, or English when returned from buildRegistry('en-US'))
  shortLabel: string;  // Compact short label
  /** English display name. Used by buildRegistry('en-US') to override label on ingredient buckets. */
  labelEn?: string;
  /** English compact label. Used with labelEn. */
  shortLabelEn?: string;
  emoji: string;
  /** English-locale emoji override. Used by buildRegistry('en-US') to override emoji on shared buckets. */
  emojiEn?: string;
  /**
   * If true, tapping the bucket button does NOT instant-record. Instead, the
   * detail sheet opens so the user picks an Identity first.
   */
  quickTapDisabled?: boolean;
  /**
   * ロケール限定バケット。undefined = 全ロケールで表示。
   * buildRegistry が active locale とマッチするバケットのみを返す。
   */
  locale?: import('@/types/locale').AppLocale;
  /**
   * 1つのボタンに性格の違う料理がまとまっているとき (パスタ・ピザ) の、記録シートでの分け方。
   * 渡すと記録シートの見出し (カルーセル) にはこのまとまりが並び、その下の種類チップに
   * まとまりの中の Identity が並ぶ (2026-12-08)。Identity の粒度は変えない、見せ方だけの定義。
   */
  identityGroups?: BucketIdentityGroup[];
}

/** {@link BucketDef.identityGroups} の1つ。 */
export interface BucketIdentityGroup {
  key: string;
  /** 見出しに出す名前 (食べものの国の言葉。日本の料理は日本語) */
  label: string;
  /** 英語UIでの名前 */
  labelEn?: string;
  emoji: string;
  /** このまとまりに入る Identity。並び順がそのまま種類チップの順 */
  identityIds: string[];
}

// ---------------------------------------------------------------------------
// Migration target (PFC崩壊遮断)
// ---------------------------------------------------------------------------

export interface MigrationTarget {
  /** Destination bucket. */
  bucketKey: BucketKey;
  /** Destination Identity ID inside the bucket. */
  identityKey: string;
  /** Optionally pre-set an Attribute on the destination Identity. */
  attributeKey?: string;
  /** Optional confirmation message shown to the user (e.g., "フライドポテトとして記録します"). */
  confirmMessage?: string;
  /**
   * If true, selecting this option opens the destination Identity's own sheet
   * (full Attribute/Style/Add-on choice) instead of silently recording under
   * its default Attribute. Use when the destination has multiple Attributes
   * with materially different macro/add-on profiles (e.g. 丼化 → 牛丼系 has
   * 5 Attributes spanning 0.67–1x macro and differing includedAddonIds/defaultAddonIds).
   * Most migrations don't need this — their Attribute variance is small enough
   * that recording under the default keeps PFC convergence intact (§3 in
   * docs/IA-identity-spec.md).
   */
  openTargetSheet?: boolean;
}

// ---------------------------------------------------------------------------
// Attribute / Style options
// ---------------------------------------------------------------------------

/**
 * Multiplicative factor applied to base macro per axis.
 * Missing keys default to 1 (no change).
 */
export type MacroFactor = Partial<Record<keyof Macro, number>>;

/**
 * 加算デルタ。`factor` の後・量スケールの前に足される (identity-resolver.ts)。
 *
 * `factor` は純粋な乗算なので、**ベースが 0 のマクロには何も足せない**。
 * 「たれで糖が乗る調理法」(煮つけ・味噌煮・照り焼き・蒲焼) は生魚の `carbs: 0`
 * に糖質を足す必要があり、factor では原理的に表現できない。その用途の加算枠。
 *
 * 値は Identity の**既定量1単位あたり**で書く。量スケールの前に足されるため、
 * 2切を選べば煮汁も自動で2倍になる。
 */
export type MacroDelta = Macro;

/**
 * 中身を数えて入れる食品 (焼鳥の串・おでんの具)。指定があると記録シートは「量」と
 * 「トッピング」の欄を出さず、`addonIds` の Add-on を「− n ＋」の行 (CountRow) で数える。
 * 記録は数えた中身の合計で、本体 (Identity / 種類) のマクロは使わない (0 として扱う)。
 * 量 (amountValue) には中身の合計数を入れ、単位は量の spec (本・個) をそのまま使う。
 */
export interface CountedSpec {
  /** 行のまとまりの見出し (「串」「具」)。 */
  label: string;
  /** 数える中身 (Add-on ID)。並び順がそのまま行の順。 */
  addonIds: string[];
  /** 行の下に出す一言 (「迷ったら、脂の多さで近いほうへ」など)。 */
  hint?: string;
  /**
   * この指定より前の記録 (中身を持たず、量だけで記録したもの) を編集で開いたとき、
   * その量をどの中身の数として開くか。旧ログの既定値に一番近い中身を指す。
   */
  legacyAddonId?: string;
  /**
   * 数える形より前に、個別の Add-on (ちくわ・卵…) で記録したものを編集で開いたとき、
   * どの中身として開くか (旧 Add-on ID → 中身の Add-on ID)。
   */
  legacyAddonMap?: Record<string, string>;
}

/** 種類のまとまり ({@link Identity.attributeGroups})。 */
export interface AttributeGroup {
  key: string;
  /** 1段目のチップ名 (総称)。 */
  label: string;
  /** このまとまりに入る種類の key。並び順がそのまま2段目の順。 */
  attributeKeys: string[];
}

export interface AttributeOption {
  key: string;
  label: string;
  /**
   * 検索結果など文脈の無い場所で、この種類を1行で出すときの名前。通常は {@link Identity.nameHead} から
   * 自動で作る (天ぷら + うどん → 天ぷらうどん) ので、その規則で不自然になるとき (ハヤシ → ハヤシライス、
   * バインミー + サンド) だけ書く。IA spec §1.7。
   */
  fullLabel?: string;
  isDefault?: boolean;
  factor?: MacroFactor;
  /** 加算デルタ (factor の後・量スケールの前)。詳細は {@link MacroDelta}。 */
  macroDelta?: MacroDelta;
  /**
   * If selected, force the entire log to be recorded under another bucket/Identity
   * (PFC崩壊遮断). Example: chicken_thigh + 皮なし → lean_protein/chicken_lean.
   */
  migration?: MigrationTarget;

  // ----- Per-attribute Add-on / Amount overrides -----
  // 「種類」によってトッピング・量チップを可変にするためのオプション群。
  // いずれも未指定なら Identity 直下の値にフォールバックする。

  /**
   * この種類を選んだときに「トッピング」欄へ既定表示する Add-on。
   * 例: 餅・団子 → 団子は みたらし/あんこ、餅は きなこ。
   * 省略時は Identity.defaultAddonIds を使う。
   */
  defaultAddonIds?: string[];
  /**
   * この種類で選択可能な Add-on のホワイトリスト上書き。
   * 省略時は Identity.allowedAddonIds を使う。
   */
  allowedAddonIds?: string[];
  /**
   * この種類の factor に既に1つ織り込まれている Add-on。例: うどん「月見」は
   * factor に卵が1個含まれる。**隠さない** — 「ダブルチーズ」「卵をもう1個」のように
   * 織り込み済みの具をさらに足すのは普通にあるので、Add-on は「織り込み済みの分に
   * 足す追加分」として表示し、シートで「含まれています」と案内する (二重計上は
   * 「ユーザーが追加を選んだ分だけ上乗せ」なので起きない)。
   * 旧名 hiddenAddonIds (非表示にして二重計上を防ぐ設計) は、チーズバーガーに
   * チーズを足せない問題を生んだため 2026-11 に置き換えた。
   */
  includedAddonIds?: string[];
  /**
   * この種類だけ量の単位・既定値・チップが異なる場合の上書き。
   * 省略時は Identity.amount を使う。
   */
  amount?: AmountSpec;
  /**
   * 主単位 (amount/Identity.amount, 通常g) とは別に、個数など別単位でも入力
   * したい場合の代替表示。例: 唐揚げは家庭調理ならg、外食なら個数で数えたい。
   * 保存・計算は常に主単位側で行い、これは入力UIの便宜のための換算レイヤーに
   * すぎない (gramsPerUnit で相互変換する)。
   */
  altAmount?: AltAmountSpec;
  /**
   * 検索キーワード (SEARCH_SPEC v0.4 §F2-0)。この種類のラベルが漢字表記の場合、
   * ひらがな読みを収録する (例: 唐揚げ(むね) → ['からあげ'])。
   * 省略時は label のみが検索対象になる。
   */
  searchTags?: string[];
  /** この種類は中身を数えて入れる ({@link CountedSpec})。Identity 側の指定より優先する。 */
  counted?: CountedSpec;
  /**
   * この種類を選んだときに種類チップの下へ出す説明。「青魚」のように総称のラベルで、
   * どんな食品を想定しているかを伝える (例: 鮭・サバ・ぶり・いわし・さんま)。
   * ラベルに例を並べず、ここに書く。
   */
  description?: string;
}

export interface AltAmountSpec {
  unit: AmountUnit;
  /** 重さの状態の名前 (ゆで前 / ゆで後)。主単位と両方にあると、記録シートはリンクではなくトグルを出す */
  stateLabel?: string;
  /** Default amount in the alt unit (e.g. 3 個). */
  default: number;
  unitLabel?: string;
  chips?: AmountChip[];
  min?: number;
  max?: number;
  step?: number;
  /** How many of the primary AmountSpec's unit (typically g) one alt unit equals. */
  gramsPerUnit: number;
  /**
   * 記録シートを開いたとき、こちらの単位で表示する (例: 唐揚げは保存は g、ふだんは「個」で入れる)。
   * 保存・計算は常に主単位のまま。履歴・トーストの量の表示もこちらの単位にする (utils/log-display.ts)。
   */
  preferred?: boolean;
  /**
   * 代替単位の値と主単位の量の対応 (4 oz = 113g)。換算が割り切れない単位で指定し、チップの量がずれないようにする
   * (utils/alt-amount.ts)。指定があるものは、記録シートのトグルでこの単位を左に置く。
   */
  anchors?: readonly { value: number; primary: number }[];
}

export interface StyleOption {
  key: string;
  label: string;
  isDefault?: boolean;
  factor?: MacroFactor;
  /** 加算デルタ (factor の後・量スケールの前)。詳細は {@link MacroDelta}。 */
  macroDelta?: MacroDelta;
  /**
   * Style-driven migration. Example: potato + 揚げ → misc_dish/fries.
   */
  migration?: MigrationTarget;
  /** 検索キーワード。AttributeOption.searchTags と同じ意図 (SEARCH_SPEC v0.4 §F2-0)。 */
  searchTags?: string[];
}

// ---------------------------------------------------------------------------
// AmountSpec
// ---------------------------------------------------------------------------

export type AmountUnit =
  | 'g'
  | 'ml'
  | 'piece'   // 個 / 本 / パック / 枚 etc.
  | 'serving' // legacy: factor (1.0 = standard portion). Kept for backward-compat with old FoodLog entries; new content should use 'percent'.
  | 'percent' // 1人前 / 1食 = 100. Integer step (10% recommended) for foods whose physical amount varies per product.
  | 'plate'   // 皿 (sushi)
  | 'slice'   // 切 (pizza, fish)
  | 'cut';    // 切れ

export interface AmountChip {
  /** Display label, e.g. "小 100g", "並", "8皿". */
  label: string;
  /** Numeric value to set in the amount field when tapped. */
  value: number;
}

export interface BrandChip {
  /** "並盛 (吉野家)" etc. */
  label: string;
  /** Brand-specific kcal that overrides factor calculation. */
  brandKcal: number;
  /** Source of the data. */
  source: string;
}

export interface AmountSpec {
  unit: AmountUnit;
  /** 重さの状態の名前 (ゆで前 / ゆで後)。代替の単位と対でトグルに出す */
  stateLabel?: string;
  /** Default amount used when the user taps without adjusting. */
  default: number;
  /**
   * Optional override for the unit suffix shown in UI. E.g. yakitori has
   * `unit: 'piece'` but should display "本" (skewers), maki "本" (rolls),
   * sashimi "切" (slices). When undefined, fall back to default suffix mapping.
   */
  unitLabel?: string;
  /**
   * Optional shortcut chips. Pattern A (count-only) leaves this undefined.
   * Pattern B (g/ml/serving/half-units) defines 2–5 chips as shortcuts.
   */
  chips?: AmountChip[];
  /** Lower bound for direct edit. Falls back to 1 when omitted. */
  min?: number;
  /** Upper bound for direct edit. Derived from last chip × 4 when omitted. */
  max?: number;
  /**
   * +/- ステッパーの刻み。省略時は 1 (% は 10)。
   *
   * **キーボードで打てる刻みとは別物。** 入力グリッドは単位から決まり、常に
   * これと同じかより細かい (数え物 0.25 / % 1 / g・ml は step と一致)。
   * つまり「1個ずつ上下するが 1.5個 は打てる」が既定の挙動。
   * 数え物でこれを明示すると段階制 (1未満0.5刻み / 1以上1刻み) をやめ、
   * 全域をこの刻みで統一する。詳細は utils/amount-edit.ts。
   */
  step?: number;
  /** P2 future: brand/chain-store presets. */
  brandChips?: BrandChip[];
}

// ---------------------------------------------------------------------------
// Preset — 名前で探される「ベース + Add-on」の組み合わせ (IA spec §1.5 判定3)
// ---------------------------------------------------------------------------

export interface PresetAddon {
  /** Add-on の id。refType (identity/addon) は resolveAddonRef で解決するので持たない。 */
  refId: string;
  units: number;
}

/**
 * 「ガーリックトースト = フランスパン + バター」のように、料理名で探されるが
 * 既存の Identity / Attribute / Style では表現できず、ベース + Add-on で表現できる組み合わせ。
 *
 * 検索結果に1行として出て、選ぶと Attribute・Add-on・量が選択済みの状態で
 * IdentityLogSheet が開く。**マクロの数値は一切持たない** — ベースと Add-on の
 * 既存値から resolveLog が計算するので、データの二重管理にならない。
 * 記録は通常のログと同じ形で残り (ベース Identity + appliedAddons)、
 * 栄養ノートや週次リキャップにもそのまま参加する。
 */
export interface Preset {
  id: string;
  /** 検索結果に出る名前。 */
  label: string;
  /** 別表記。漢字を含む label には、かな形のタグを必ず1つ以上付けること (spec §4.1)。 */
  searchTags?: string[];
  /** ベース Identity (実在すること)。 */
  identityId: string;
  attributeKey?: string;
  styleKey?: string;
  /** 省略時はベース (Attribute 上書きを含む) の既定量。 */
  amountValue?: number;
  /** 空にしないこと — Add-on の無い組み合わせは Preset ではなく Attribute/Style の仕事。 */
  addons: PresetAddon[];
}

// ---------------------------------------------------------------------------
// Add-on cross-bucket capability
// ---------------------------------------------------------------------------

/**
 * Some Identities (egg, cheese, avocado, natto, ...) can also be used as Add-ons
 * on other Identities. This block describes the per-add-on-unit macro contribution.
 */
export interface AsAddon {
  unit: AmountUnit;
  /** Numeric amount for the single add-on unit (e.g. 1 個, 12 g, 200 ml). */
  unitAmount: number;
  /** Macro added when one unit of this add-on is layered on a base food. */
  addedMacro: Macro;
  /** UI label, e.g. "卵を追加". */
  defaultLabel: string;
}

// ---------------------------------------------------------------------------
// Identity (the core type)
// ---------------------------------------------------------------------------

export interface Identity {
  id: string;
  label: string;
  /**
   * 記録シートで同じバケットの Identity が並ぶ所 (見出し / まとまりの種類チップ) だけで使う短縮ラベル。
   * 見出しにまとまりの名前 (パスタ / ピザ) が出ているので、種類チップの「トマト系パスタ」の
   * 「パスタ」は冗長。検索結果・ログ表示など文脈の無い場所は `label` のまま。
   */
  chipLabel?: string;
  /**
   * 種類 (attributes) の名前の後ろに付けると料理名になる語 (天ぷら + うどん → 天ぷらうどん、塩 + ラーメン)。
   * 種類がトッピング・味・製法の名前で、単独では何の食品か分からない Identity にだけ書く。検索結果のように
   * 種類が Identity の見出し無しで1行に出る所で使う (IA spec §1.7)。記録シートでは見出しがあるので使わない。
   */
  nameHead?: string;

  primaryHome: {
    tab: IdentityTab;
    bucket: BucketKey;
  };

  /**
   * Macro for one default amount (= AmountSpec.default × unit).
   * For Pattern B (chips), this matches the "default chip" / "普通".
   */
  defaultMacro: Macro;
  amount: AmountSpec;

  attributes?: AttributeOption[];
  styles?: StyleOption[];
  /**
   * 種類 (attributes) を持たない食品の、量の下に出す説明。総称の名前 (「肉系ピザ」) で、どんな食品を
   * 想定しているかを伝える (例: ペペロニ・ソーセージ・ハムなど)。種類を持つ食品は {@link AttributeOption.description} を使う。
   */
  description?: string;

  // ----- Cross-bucket Add-on capability -----
  asAddon?: AsAddon;

  // ----- Allowed Add-ons when this Identity is the BASE -----
  /** Default add-ons rendered first (4–6 typical). */
  defaultAddonIds?: string[];
  /** Full whitelist of add-ons selectable for this Identity. */
  allowedAddonIds?: string[];

  // ----- Multi-entrance search -----
  /** Buckets that can also surface this Identity via search. */
  searchableFrom?: BucketKey[];
  /** Search keywords (Japanese tags). */
  searchTags?: string[];

  /**
   * If true, this Identity should not be instant-recorded via bucket tap when
   * it is the bucket's default. Tap should open the detail sheet so the user
   * picks an Attribute first.
   * Mark for Identities whose Attribute span is too wide for the default
   * Attribute to represent the typical case (e.g., teishoku 焼魚 vs トンカツ).
   */
  quickTapDisabled?: boolean;

  /** 中身を数えて入れる ({@link CountedSpec})。種類側に指定があればそちらを使う。 */
  counted?: CountedSpec;

  /**
   * 種類を持たない食品の代替の量単位 (クッキーの「枚」)。種類があるときは AttributeOption.altAmount を使う。
   * 種類が量を上書きしている (amount を持つ) ときは、その種類には効かない。
   */
  altAmount?: AltAmountSpec;

  /**
   * 種類が多い食品 (揚げもの単品) の、種類のまとまり。指定があると記録シートは
   * 1段目にまとまり (鶏の揚げもの / カツ・コロッケ…)、その下の2段目に中身の種類を出す。
   * 見せ方だけの層で、記録・計算・検索は従来どおり種類 (attrKey) 単位。
   * すべての種類がちょうど1つのまとまりに入る (bucket-config.test.ts で検査)。
   */
  attributeGroups?: AttributeGroup[];

  /**
   * Human-readable hint shown near the amount input describing what the
   * default amount represents (e.g., "1人前 ≒ 麺250g + トマトソース").
   * Helps users understand what a "1人前" / "1切" / "5本" etc. assumes.
   */
  referenceDescription?: string;

  /**
   * 週次リカップ「豆知識」用のノート (US-food-db-design.md §10.14 観点A)。
   *
   * 1食材が複数のノートを持てる。週ごとに出し分けるので、同じ食材に再会するたび
   * 違う角度が出る (選択ロジックは utils/weekly-recap.ts の pickNutritionNote)。
   *
   * 執筆ルール (§10.14「追補(2026-08-09)」で改定。それ以前の「組成の事実のみ」は撤回):
   *   - 各ノートは**単独で成立し、必ず食材から入る**。「カルシウムは〜」ではなく
   *     「さば缶に多く含まれるカルシウムは〜」。UIや前後の文脈に依存させない
   *   - 「**だから何?**」に答えるまで書く。機序で書き終えたものは未完成
   *     (a)栄養素の働き / (b)選び方・量の判断が変わる / (c)仕組みが腑に落ちる
   *   - 栄養素の働きは**栄養機能食品の定型文**(食品表示基準 別表第11)を第一候補に
   *   - 食事の知識が浅い人が読んでわかる言葉で書く (docs/VOICE.md「豆知識の書き方」)。
   *     EPA・一価不飽和脂肪酸などの用語をいきなり出さない。用語は「体の中では作れない「オメガ3」という脂」のように、何なのかがわかる形で。
   *     「何にいいのか」を必ず書く。細かいグラム数は出さず「約2倍」「1切れで1日の目安くらい」に置きかえる。120字以内 (テストで担保)
   *   - 断定でなく知見の紹介にする (薬機法配慮)。
   *     ❌「心臓病のリスクを下げます」 ⭕️「〜という追跡研究があります」
   *
   * 未設定の Identity ではリカップにこのスライドが出ない (無理に何も言わない)。
   */
  nutritionNotes?: NutritionNote[];
}

/**
 * 豆知識1件。`source` は UI に表示する前提で持つ (§10.14 追補-1)。
 * 出典の採用階層は公的機関・大学の公衆衛生機関・系統的レビューまで。
 * 企業のPRコラムや単一の小規模研究は採用しない (§10.14 追補-3)。
 */
export interface NutritionNote {
  text: string;
  source: NutritionNoteSource;
  /**
   * 同じ主張を独立に裏づける追加の出典 (国内外の公的機関・査読論文)。UI では source と並べて表示する。
   * 数値は公的な一次データ (成分表など) を主出典にし、別系統の出典で照合する。
   * 出典どうしで数値が食い違うときは、範囲で書くか、どの出典の値かを本文に明記する。
   * 照合の記録は docs/NUTRITION_NOTES_SOURCES.md。
   */
  alsoSources?: NutritionNoteSource[];
  /**
   * このノートが、その食材の「どの栄養素の中身・取り方」の話か (PRD §6.7.5「各カードの役割」)。
   * 週次振り返りの「もと」カード (例: 脂質はどの食べものから) は、話題が一致するノートだけを添える。
   * 脂質なら脂の種類や量の変わり方、たんぱく質なら質や一緒にとれるもの、炭水化物なら食物繊維や水分など。
   * ビタミン・ミネラルだけの話には付けない (未設定なら「もと」カードには出ない)。
   */
  topics?: NutritionNoteTopic[];
  /**
   * このノートが特定の種類 (Attribute) だけの話なら、その key (例: 玄米 'brown' / 白米 'white')。
   * 週次振り返りの置き換えアドバイス (例: 白米→玄米) で、勧める種類と違う話を添えないために使う。
   */
  attr?: string;
}

export type NutritionNoteTopic = 'protein' | 'fat' | 'carbs';

export interface NutritionNoteSource {
  /** UI に出す短い表記 (例: 「消費者庁 食品表示基準」「Harvard T.H. Chan School of Public Health」)。 */
  label: string;
  url?: string;
}

// ---------------------------------------------------------------------------
// Add-on (Identity化しない補強・調味系)
// ---------------------------------------------------------------------------

export interface Addon {
  id: string;
  label: string;
  unit: AmountUnit;
  unitAmount: number;
  /** UI shorthand, e.g. "大さじ1", "5g". */
  unitLabel: string;
  addedMacro: Macro;
  /** 数える行 (CountedSpec) で名前の下に出す例 (「もも・ねぎま・つくねなど」)。 */
  description?: string;
  /** Whitelist of Identity IDs that allow this Addon. */
  allowedIdentityIds: string[];
}

// ---------------------------------------------------------------------------
// Logging draft (replaces FoodLog inputs in Phase 2)
// ---------------------------------------------------------------------------

export interface IdentityLogDraft {
  /** The original (entry-point) Identity the user picked. */
  originIdentityId: string;
  /** The Identity actually used for storage (after Style/Attribute migration). */
  recordIdentityId: string;
  /** Selected Attribute key, if applicable. */
  attributeKey?: string;
  /** Selected Style key, if applicable. */
  styleKey?: string;
  /** Numeric amount value, in the Identity's unit. */
  amountValue: number;
  /** Computed macro for the base portion (excluding add-ons). */
  baseMacro: Macro;
  /** Selected add-on entries (each is an Identity-flavored Addon ref or pure Addon). */
  addons?: AppliedAddon[];
  /** Total macro = baseMacro + sum(addons.addedMacro). */
  totalMacro: Macro;
}

export interface AppliedAddon {
  /** Either an Identity ID (if Identity流用) or an Addon ID. */
  refId: string;
  refType: 'identity' | 'addon';
  /** Number of units (default 1). */
  units: number;
  /** Macro contribution of (units × addedMacro). */
  addedMacro: Macro;
}

// ---------------------------------------------------------------------------
// Lookup helpers (return types only — implementation in constants/identity/index.ts)
// ---------------------------------------------------------------------------

export interface IdentityRegistry {
  byId: Record<string, Identity>;
  byBucket: Record<BucketKey, Identity[]>;
  buckets: BucketDef[];
  addons: Record<string, Addon>;
}
