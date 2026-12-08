/**
 * Dish-tab Identity definitions (一皿料理タブ — 47 Identities across 9 buckets).
 *
 * Spec: docs/IA-identity-spec.md §2.2, §6
 *
 * Note: §8.1 decisions applied:
 *   - burger + burger_heavy → 統合 (Attribute=[普通/こってり])
 *   - hot_sand / cold_sand → 別維持
 *   - canned_lean_fish 油漬 migration is on the ingredient side
 */

import { Identity, NutritionNote, NutritionNoteSource } from '@/types/identity';

// ---------------------------------------------------------------------------
// 豆知識 (nutritionNotes) の出典。方針: docs/US-food-db-design.md §10.14 追補 (出典必須・UI表示・知見の紹介)。
// 数値は公的な一次データを主出典にし、国内外の別系統の出典で照合する (alsoSources)。
// 照合の記録・食い違いの扱い: docs/NUTRITION_NOTES_SOURCES.md (2026-09-29 に原典で確認)。数字を変えるときは必ず原典を再確認すること。
// ---------------------------------------------------------------------------

/** 八訂 増補2023 の個別食品ページ。100gあたりの実測値。 */
const seibun = (label: string, itemNo: string): NutritionNoteSource => ({
  label: `文部科学省 日本食品標準成分表（八訂）増補2023 ${label}`,
  url: `https://fooddb.mext.go.jp/details/details.pl?ITEM_NO=${itemNo}`,
});

const SRC_USDA: NutritionNoteSource = {
  label: '米国農務省 USDA FoodData Central',
  url: 'https://fdc.nal.usda.gov/',
};

/** 市販ラーメン1食の食塩7.7〜15.4g、うちスープ3.0〜10.3g (38.0〜66.7%)、汁を飲まないと約半分 (お茶の水女子大, 2025)。 */
const SRC_RAMEN_FSTR: NutritionNoteSource = {
  label: 'お茶の水女子大学（Food Sci Technol Res 2025）',
  url: 'https://www.jstage.jst.go.jp/article/fstr/31/5/31_FSTR-D-24-00250/_article',
};

/** ラーメン1杯6.9g (無作為化クロスオーバー試験, 男子大学生36名)。 */
const SRC_RAMEN_NUTRIENTS: NutritionNoteSource = {
  label: 'Nutrients 2023（無作為化試験）',
  url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10343361/',
};

/** 汁を残すと そば 6.4→3.2g / ラーメン 8.1→4.7g。日本人間ドック学会「血圧が高い人の食生活」(2010年版)。 */
const SRC_DOCK: NutritionNoteSource = {
  label: '日本人間ドック学会パンフレット（厚労省資料）',
  url: 'https://www.mhlw.go.jp/stf/shingi/2r9852000001reju-att/2r9852000001rep8.pdf',
};

/** うどん1杯 約5.6g、食塩摂取の目標量 (男性7.5g・女性6.5g未満)。 */
const SRC_MAFF_SALT: NutritionNoteSource = {
  label: '農林水産省 食塩の取りすぎに注意',
  url: 'https://www.maff.go.jp/j/syokuiku/minna_navi/topics/topics5_04.html',
};

/** 揚げ物100gに使われた衣の粉の量と、調理による脂質の増減 (表17)。 */
const SRC_SEIBUN_FRY: NutritionNoteSource = {
  label: '文部科学省 日本食品標準成分表（揚げ物における衣の割合及び脂質量の増減）',
  url: 'https://www.mext.go.jp/component/a_menu/science/detail/__icsFiles/afieldfile/2016/11/08/1365334_1-0320r3.pdf',
};

/** 揚げ物で肉の脂質が油に置き換わる現象 (縄田ら, 栄養学雑誌 63(6), 2005)。 */
const SRC_FRY_NAWATA: NutritionNoteSource = {
  label: '栄養学雑誌 2005（フライの吸油率）',
  url: 'https://www.jstage.jst.go.jp/article/eiyogakuzashi1941/63/6/63_6_339/_article/-char/ja',
};

/** カレールウ 100gあたり 脂質34.1g・食塩相当量10.6g (八訂 増補2023)。 */
const SRC_SEIBUN_ROUX = seibun('カレールウ', '17_17051_7');

/** 米国で流通する日本製ルウの商品表示 (S&B ゴールデンカレー; 100gあたり脂質25〜35g・ナトリウム3.7〜5.0g)。 */
const SRC_USDA_ROUX: NutritionNoteSource = {
  label: 'USDA FoodData Central（S&B ゴールデンカレー）',
  url: 'https://fdc.nal.usda.gov/',
};

/** 主食・副菜・主菜の区分 (厚生労働省・農林水産省 決定、平成17年6月)。 */
const SRC_BALANCE_GUIDE: NutritionNoteSource = {
  label: '農林水産省 食事バランスガイド',
  url: 'https://www.maff.go.jp/j/syokuiku/kenzensyokuseikatsu/about_b_guide.html',
};

const SRC_BALANCE_GUIDE_MHLW: NutritionNoteSource = {
  label: '厚生労働省 e-ヘルスネット 食事バランスガイド',
  url: 'https://kennet.mhlw.go.jp/information/information/food/e-03-007.html',
};

/** 食事バランスガイド遵守度と総死亡 (JPHC研究 79,594人・追跡中央値15年・最高群 vs 最低群 HR 0.85 [0.79-0.91])。 */
const SRC_BMJ_GUIDE: NutritionNoteSource = {
  label: 'BMJ 2016（日本の成人約8万人の追跡）',
  url: 'https://doi.org/10.1136/bmj.i1209',
};

/** 野菜の目標 350g/日 と平均摂取量 (令和元年 国民健康・栄養調査: 男性約290g・女性約270g)。 */
const SRC_VEGETABLE: NutritionNoteSource = {
  label: '厚生労働省 スマート・ライフ・プロジェクト（健康日本21）',
  url: 'https://kennet.mhlw.go.jp/slp/tools/web_learning/eat.html',
};

const SRC_WHO_VEG: NutritionNoteSource = {
  label: 'WHO Healthy diet ファクトシート',
  url: 'https://www.who.int/news-room/fact-sheets/detail/healthy-diet',
};

/** くろまぐろ(天然) 赤身 脂質1.4g・115kcal / 脂身 脂質27.5g・308kcal。 */
const SRC_TUNA = seibun('くろまぐろ', '10_10254_7');

/** クロマグロの部位別: 脂質は 赤身<中トロ<大トロ (食品衛生学雑誌 51(5), 2010)。 */
const SRC_TUNA_CUTS: NutritionNoteSource = {
  label: '食品衛生学雑誌 2010（マグロの部位別）',
  url: 'https://www.jstage.jst.go.jp/article/shokueishi/51/5/51_5_258/_article/-char/ja/',
};

/** マカロニ・スパゲッティ 乾 347kcal・水分11.3g / ゆで 150kcal・水分60.0g。 */
const SRC_PASTA = seibun('マカロニ・スパゲッティ', '01_01064_6');

/** そば(ゆで) 130kcal・たんぱく質4.8g・食物繊維2.9g。 */
const SRC_SOBA = seibun('そば（ゆで）', '1_01128_7');

/** うどん(ゆで) 95kcal・水分約75%・たんぱく質2.6g・食物繊維1.3g。 */
const SRC_UDON = seibun('うどん（ゆで）', '1_01039_7');

/** 鶏もも皮(生) 脂質51.6g / ささみ(生) 脂質0.8g。 */
const SRC_CHICKEN_PARTS = seibun('にわとり 皮・ささみ', '11_11235_7');

/** 脂は 9kcal/g、たんぱく質・炭水化物は 4kcal/g (「2倍以上」)。 */
const SRC_KCAL_MEDLINE: NutritionNoteSource = {
  label: '米国国立医学図書館 MedlinePlus（脂質の解説）',
  url: 'https://medlineplus.gov/ency/patientinstructions/000104.htm',
};

const H_FIBER: NutritionNoteSource = {
  label: 'ハーバード公衆衛生大学院 The Nutrition Source（食物繊維）',
  url: 'https://nutritionsource.hsph.harvard.edu/carbohydrates/fiber/',
};

const NOTE_RAMEN: NutritionNote = {
  text: 'ラーメン1杯の塩分は、1日の目標量と同じか、それ以上あり、その4〜7割はスープです。スープを残すと、塩分は半分ほどに減るとされています。',
  source: SRC_RAMEN_FSTR,
  alsoSources: [SRC_DOCK, SRC_RAMEN_NUTRIENTS, SRC_MAFF_SALT],
};

const NOTE_TEMPURA: NutritionNote = {
  text: '天ぷらは、素材の外側に衣と揚げ油が足された料理です。きすのような脂の少ない魚も、天ぷらにすると脂がぐっと増えます（成分表の調理例）。',
  source: SRC_SEIBUN_FRY,
  alsoSources: [SRC_FRY_NAWATA],
  topics: ['fat'],
};

const NOTE_TONKATSU: NutritionNote = {
  text: '揚げると脂が増えますが、増え方は肉で違います。成分表の調理例では、脂の少ないヒレのほうが、脂身のあるロースより2倍ほど多く脂が増えています。',
  source: SRC_SEIBUN_FRY,
  alsoSources: [SRC_FRY_NAWATA],
  topics: ['fat'],
};

const NOTE_TUNA: NutritionNote = {
  text: 'まぐろは、同じ魚でも部位で脂の量が大きく違い、トロには赤身の約20倍の脂があります。脂は同じ重さで、たんぱく質の2倍以上のカロリーがあります。',
  source: SRC_TUNA,
  alsoSources: [SRC_TUNA_CUTS, SRC_KCAL_MEDLINE],
  topics: ['fat'],
};

const NOTE_PASTA: NutritionNote = {
  text: 'パスタは、ゆでると水を吸って重さが2倍以上になります。同じ「100g」でも、乾麺とゆでた後では、カロリーが2倍以上違います。',
  source: SRC_PASTA,
  alsoSources: [SRC_USDA],
  topics: ['carbs'],
};

const NOTE_CURRY_ROUX: NutritionNote = {
  text: 'カレーのルウは、重さの約3分の1が脂、約10分の1が塩分です。ルウを少なめにすると、脂も塩分もそのぶん減ります。',
  source: SRC_SEIBUN_ROUX,
  alsoSources: [SRC_USDA_ROUX],
  topics: ['fat'],
};

const NOTE_BALANCE_STUDY: NutritionNote = {
  text: 'ごはん・主菜・副菜をそろえて食べる人ほど、約15年のあいだに亡くなった人の割合が1割あまり低かったという、日本の約8万人の研究があります。ただし、食べ方が原因とまでは言い切れません。',
  source: SRC_BMJ_GUIDE,
  alsoSources: [SRC_BALANCE_GUIDE],
};

// ---------------------------------------------------------------------------
// Bucket 1: どんぶり (rice_dish) — 5 Identity
// ---------------------------------------------------------------------------

const BUCKET_RICE_DISH: Identity[] = [
  {
    id: 'gyudon_class',
    // 2026-12-08 「牛丼系」→ 中華丼・麻婆丼・うな丼も入っていて、総称が中身と合っていなかった
    label: '牛丼・親子丼など',
    searchTags: ['ぎゅうどん', 'どんぶり'],
    primaryHome: { tab: 'dish', bucket: 'rice_dish' },
    defaultMacro: { kcal: 660, protein: 25, fat: 18, carbs: 88 },
    referenceDescription: 'ご飯200g + 主菜80g (1人前)',
    amount: {
      unit: 'percent',
      default: 100,
      chips: [
        { label: '小盛', value: 70 },
        { label: '並', value: 100 },
        { label: '大盛', value: 150 },
        { label: '特盛', value: 200 },
      ],
    },
    attributes: [
      // 牛丼 並盛: 吉野家 633/P19.6/F23.6/C88.2・松屋 687/P17.1/F28.9/C85.5 (公式)。旧 660/P25/F18 は kcal は
      // 合っていたが、たんぱく質が約3割多く脂質が約3割少なかった (チェーン公式との照合で検出)。
      { key: 'gyudon', label: '牛丼・豚丼', isDefault: true, searchTags: ['ぎゅうどん'], factor: { kcal: 0.97, protein: 0.76, fat: 1.39, carbs: 1.0 } },
      // 親子丼は卵が主菜のため egg を hidden（二重計上を避ける）
      { key: 'oyakodon', label: '親子丼', factor: { kcal: 0.94, protein: 1.12, fat: 0.82, carbs: 0.93 }, includedAddonIds: ['egg'], searchTags: ['おやこどん'] },
      // 中華丼は五目あんかけ → rayu は可・kimchi/egg は不自然
      { key: 'chuka', label: '中華丼', factor: { kcal: 0.91, protein: 0.88, fat: 0.89, carbs: 0.97 }, defaultAddonIds: ['rayu'], searchTags: ['ちゅうかどん'] },
      { key: 'mabo', label: '麻婆丼', factor: { kcal: 0.98, protein: 1, fat: 1.22, carbs: 0.93 }, searchTags: ['まーぼーどん'] },
      // うな重・うな丼: ご飯200g + 蒲焼1尾(≒120g) ≒ 700kcal/P30/F22/C90。牛丼より脂質・たんぱく質が高い (外部基準カバレッジで穴が判明)。
      { key: 'unadon', label: 'うな丼・うな重', factor: { kcal: 1.06, protein: 1.2, fat: 1.22, carbs: 1.02 }, searchTags: ['うなどん', 'うなじゅう', 'うな重', 'うな丼', 'うなぎ丼'] },
    ],
    // cheese は親子丼/中華丼/麻婆丼に合わないので default から外し allowed のみに
    defaultAddonIds: ['egg', 'kimchi_top', 'rayu', 'gohan_omori', 'niku_omori'],
    allowedAddonIds: ['egg', 'cheese', 'kimchi_top', 'rayu', 'mayo', 'katsu_add', 'gohan_omori', 'niku_omori'],
  },
  {
    id: 'kaisendon',
    label: '海鮮丼',
    // ねぎとろ丼はここに含める (旧: 牛丼系の種類。マクロがほぼ同じなので種類は分けない)
    searchTags: ['かいせんどん', 'ねぎとろ丼', 'ネギトロ丼'],
    primaryHome: { tab: 'dish', bucket: 'rice_dish' },
    defaultMacro: { kcal: 580, protein: 28, fat: 10, carbs: 88 },
    referenceDescription: 'ご飯200g + 海鮮ネタ80g',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小盛', value: 70 }, { label: '並', value: 100 }, { label: '大盛', value: 150 }] },
    defaultAddonIds: ['gohan_omori'],
    allowedAddonIds: ['gohan_omori'],
  },
  {
    id: 'fried_rice_omurice',
    label: 'チャーハン・オムライス',
    searchTags: ['やきめし', 'ケチャップライス'],
    primaryHome: { tab: 'dish', bucket: 'rice_dish' },
    defaultMacro: { kcal: 720, protein: 20, fat: 26, carbs: 94 },
    referenceDescription: 'ご飯200g + 卵2個・具',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小', value: 70 }, { label: '1人前', value: 100 }, { label: '大盛', value: 150 }] },
    attributes: [
      { key: 'chahan', label: 'チャーハン', isDefault: true },
      { key: 'omurice', label: 'オムライス', factor: { kcal: 1.13, protein: 1.22, fat: 1.17, carbs: 1.04 } },
    ],
    defaultAddonIds: ['cheese', 'kimchi_top'],
    allowedAddonIds: ['cheese', 'kimchi_top', 'egg'],
  },
  {
    id: 'katsudon_tendon',
    label: 'カツ丼・天丼',
    primaryHome: { tab: 'dish', bucket: 'rice_dish' },
    nutritionNotes: [
      NOTE_TONKATSU,
      NOTE_TEMPURA,
    ],
    defaultMacro: { kcal: 850, protein: 27, fat: 29, carbs: 109 },
    referenceDescription: 'ご飯200g + カツ/天ぷら + 卵',
    amount: { unit: 'percent', default: 100, chips: [{ label: '並', value: 100 }, { label: '大盛', value: 150 }] },
    attributes: [
      { key: 'katsudon', label: 'カツ丼', searchTags: ['かつどん'], isDefault: true },
      { key: 'tendon', label: '天丼', searchTags: ['てんどん'], factor: { kcal: 0.94, protein: 0.69, fat: 0.97, carbs: 1.09 } },
    ],
    defaultAddonIds: ['gohan_omori'],
    allowedAddonIds: ['gohan_omori'],
  },
  {
    id: 'gapao_rice',
    label: 'ガパオ・エスニック',
    primaryHome: { tab: 'dish', bucket: 'rice_dish' },
    defaultMacro: { kcal: 650, protein: 28, fat: 20, carbs: 78 },
    referenceDescription: 'ご飯200g + ガパオ炒め(肉100g+バジル)',
    amount: { unit: 'percent', default: 100, chips: [{ label: '並', value: 100 }, { label: '大盛', value: 150 }] },
    attributes: [
      { key: 'gapao', label: 'ガパオ', isDefault: true },
      { key: 'pad_krapow_pork', label: 'ガパオ(豚)', factor: { kcal: 0.97, protein: 0.96, fat: 0.95 } },
      { key: 'nasi_goreng', label: 'ナシゴレン', factor: { kcal: 1.03, fat: 1.1, carbs: 1.06 } },
    ],
    searchTags: ['ガパオライス', 'エスニックライス', 'タイ', 'エスニック', 'アジア', 'バジル'],
  },
  {
    id: 'bibimbap',
    label: 'ビビンバ',
    nameHead: 'ビビンバ',
    searchTags: ['びびんば', 'コリアン', '韓国'],
    primaryHome: { tab: 'dish', bucket: 'rice_dish' },
    defaultMacro: { kcal: 650, protein: 23, fat: 16, carbs: 95 },
    referenceDescription: 'ご飯200g + ナムル・肉80g',
    amount: { unit: 'percent', default: 100, chips: [{ label: '並', value: 100 }, { label: '大盛', value: 150 }] },
    attributes: [
      { key: 'bibimbap', label: '普通', isDefault: true },
      { key: 'stone', label: '石焼', factor: { kcal: 1.08, fat: 1.13 } },
    ],
    defaultAddonIds: ['egg', 'kimchi_top'],
    allowedAddonIds: ['egg', 'kimchi_top', 'rayu'],
  },
];

// ---------------------------------------------------------------------------
// Bucket 2: カレー (curry) — 1 Identity
// ---------------------------------------------------------------------------
// 2026-12-08 再編。旧: カレー・シチュー系 / カツカレー / バターチキン / スープカレー・グリーン の4つが見出しに並び、
// 「カレーが全部入っていそうな見出し」の隣に、その一部 (カツカレー) やトッピング違いが並んで粒度がそろっていなかった。
// 新: 見出しは「カレー」1つ。種類を 日本のカレー / スープカレー / エスニック の2段で選び、カツ・唐揚げ・チーズ等は
// トッピングにする。エスニックの中は、国 (インド / タイ) ではなく材料の系統で分ける (ピザの「肉系 / チーズ系」と同じ考え方)。
// 数値はレトルト (無印良品 1袋180g + ご飯200g) とチェーン (ココイチ) の公開値を照らした目安で、店の料理は
// クリーム・油が多い側に寄る。肉系とココナッツ系の kcal は近く、脂質の割合がココナッツ系で高い (+5pt 前後)。
// 豆系は脂質が少なく炭水化物の割合が高い。シチューは汁物・スープへ移した (ご飯は別に記録する)。

const BUCKET_CURRY: Identity[] = [
  {
    id: 'curry_class',
    label: 'カレー',
    nameHead: 'カレー',
    searchTags: ['カレー', 'カレーライス'],
    primaryHome: { tab: 'dish', bucket: 'curry' },
    nutritionNotes: [
      NOTE_CURRY_ROUX,
    ],
    // ご飯200g + ルー・具。ココイチ公式 (ライス300g を200g に補正): ポーク 545/P9/F18/C90・ビーフ 667/P15/F30/C89。
    // 旧 720kcal/P21 は kcal が上側に外れ、たんぱく質が約1.5〜2倍だった (チェーン公式との照合で検出)。
    defaultMacro: { kcal: 640, protein: 14, fat: 24, carbs: 98 },
    referenceDescription: 'ご飯200g + ルー・具',
    amount: { unit: 'percent', default: 100, chips: [{ label: '並', value: 100 }, { label: '大盛', value: 150 }, { label: '特盛', value: 200 }] },
    attributes: [
      { key: 'curry', label: 'カレーライス', isDefault: true, description: 'ポーク・ビーフ・チキン・野菜など', searchTags: ['ビーフカレー', 'ポークカレー', 'チキンカレー', '野菜カレー'] },
      { key: 'keema', label: 'キーマ・ドライ', searchTags: ['キーマ', 'キーマカレー', 'ドライカレー'], factor: { kcal: 0.93 } },
      { key: 'hashed', label: 'ハヤシ', fullLabel: 'ハヤシライス', searchTags: ['ハヤシライス', 'ハヤシ', 'ハッシュドビーフ'], factor: { kcal: 1.04 } },
      // 旧 スープカレー・グリーン (soup_curry) の値: ご飯150g + スープカレー 600/P22/F22/C74
      {
        key: 'soup',
        label: 'スープカレー',
        description: 'ご飯150g + 大きな具のスープカレー',
        searchTags: ['スープカレー'],
        factor: { kcal: 0.9375, protein: 1.571, fat: 0.917, carbs: 0.755 },
        defaultAddonIds: ['egg', 'cheese', 'gohan_omori'],
        allowedAddonIds: ['egg', 'cheese', 'gohan_omori', 'karaage_add'],
      },
      // エスニック: 一皿 (ご飯200g) の目安。レトルト ≒ 600、ココイチ バターチキン (200g補正) ≒ 763 の間。≒680/P22/F26/C92
      {
        key: 'ethnic_meat',
        label: '肉系',
        description: 'バターチキン・チキンティッカ・マトン・サグチキンなど',
        searchTags: ['バターチキン', 'バターチキンカレー', 'チキンティッカマサラ', 'ティッカマサラ', 'マトンカレー', 'マトン', 'サグチキン', 'サグカレー', 'サグ', 'インドカレー', 'ビンダルー'],
        factor: { kcal: 1.0625, protein: 1.571, fat: 1.083, carbs: 0.939 },
        defaultAddonIds: ['cheese', 'gohan_omori'],
        allowedAddonIds: ['cheese', 'egg', 'gohan_omori'],
      },
      // ココナッツミルクで脂質の割合が上がる。≒660/P16/F30/C84 (旧 スープカレー・グリーン の グリーン 648/F26 も近い)
      {
        key: 'ethnic_coconut',
        label: 'ココナッツ系',
        description: 'グリーン・レッド・マッサマン・イエローなど',
        searchTags: ['グリーンカレー', 'レッドカレー', 'マッサマンカレー', 'マッサマン', 'イエローカレー', 'タイカレー', 'ゲーンキョウワン', 'ココナッツカレー'],
        factor: { kcal: 1.031, protein: 1.143, fat: 1.25, carbs: 0.857 },
        defaultAddonIds: ['egg', 'gohan_omori'],
        allowedAddonIds: ['egg', 'gohan_omori'],
      },
      // 豆が主役で脂質が少ない。レトルト ダール一皿 ≒ 520/F7、店はギーで上がる。≒560/P17/F12/C96
      {
        key: 'ethnic_bean',
        label: '豆系',
        description: 'ダール・チャナマサラ (ひよこ豆) など',
        searchTags: ['ダール', 'ダールカレー', 'ダルカレー', '豆カレー', '豆のカレー', 'チャナマサラ', 'ひよこ豆カレー', 'レンズ豆カレー'],
        factor: { kcal: 0.875, protein: 1.214, fat: 0.5, carbs: 0.98 },
        defaultAddonIds: ['gohan_omori'],
        allowedAddonIds: ['egg', 'gohan_omori'],
      },
    ],
    // 種類の性格が3つに分かれる (日本のルーのカレー / ご飯少なめのスープカレー / エスニック) ので2段にする。
    attributeGroups: [
      { key: 'japanese', label: '日本のカレー', attributeKeys: ['curry', 'keema', 'hashed'] },
      { key: 'soup', label: 'スープカレー', attributeKeys: ['soup'] },
      { key: 'ethnic', label: 'エスニック', attributeKeys: ['ethnic_meat', 'ethnic_coconut', 'ethnic_bean'] },
    ],
    defaultAddonIds: ['katsu_add', 'karaage_add', 'cheese', 'egg', 'gohan_omori', 'ruu_omori'],
    allowedAddonIds: ['katsu_add', 'karaage_add', 'cheese', 'egg', 'kimchi_top', 'gohan_omori', 'ruu_omori'],
  },
];

// ---------------------------------------------------------------------------
// Bucket 3: ラーメン中華麺 (chinese_noodles) — 7 Identity
// ---------------------------------------------------------------------------

// 油揚げ(きつね)はラーメンには合わないため除外。代わりにメンマと海苔を追加
const RAMEN_ADDONS = ['seasoned_egg', 'chashu', 'menma', 'nori_furikake', 'seabura', 'rayu', 'men_omori'];

const BUCKET_CHINESE_NOODLES: Identity[] = [
  {
    id: 'ramen_light',
    label: 'ラーメン (あっさり)',
    nameHead: 'ラーメン',
    searchTags: ['らーめん', 'ラーメン'],
    primaryHome: { tab: 'dish', bucket: 'chinese_noodles' },
    nutritionNotes: [
      NOTE_RAMEN,
    ],
    defaultMacro: { kcal: 560, protein: 25, fat: 10, carbs: 100 },
    referenceDescription: '麺150g + スープ・基本具 (汁残し前提)',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小さめ', value: 75 }, { label: '普通', value: 100 }, { label: '大盛', value: 150 }] },
    attributes: [
      { key: 'shoyu', label: '醤油', isDefault: true },
      { key: 'shio', label: '塩', factor: { kcal: 0.91 } },
    ],
    styles: [
      { key: 'no_soup', label: '汁残し', isDefault: true },
      { key: 'all_soup', label: '汁全飲み', factor: { kcal: 1.18, fat: 1.30 } },
    ],
    defaultAddonIds: [...RAMEN_ADDONS.slice(0, 4), 'men_omori'],
    allowedAddonIds: RAMEN_ADDONS,
  },
  {
    id: 'ramen_heavy',
    label: 'ラーメン (こってり)',
    nameHead: 'ラーメン',
    searchTags: ['らーめん', 'ラーメン'],
    primaryHome: { tab: 'dish', bucket: 'chinese_noodles' },
    nutritionNotes: [
      NOTE_RAMEN,
    ],
    // 既定は家系 (こってりの中で最も多く食べられる)。以前は味噌 (820kcal) が基準だったが、
    // 基準を家系に置き直し、味噌・とんこつは家系に対する factor で表す。
    // 保存済みの記録は attrKey を持つので、味噌 = 927×0.8846 ≒ 820 など各種類の値は変わらない。
    defaultMacro: { kcal: 927, protein: 32, fat: 41, carbs: 99 },
    referenceDescription: '麺150g + こってりスープ・チャーシュー (汁残し前提)',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小さめ', value: 75 }, { label: '普通', value: 100 }, { label: '大盛', value: 150 }] },
    attributes: [
      // 家系は背脂(seabura)が定番トッピング → default に含める (Identity 直下の default と同じ)
      { key: 'iekei', label: '家系', isDefault: true },
      // 旧基準 (味噌 820/32/29/99) との比。とんこつは旧 0.88/0.94 × 味噌 = 722kcal/F27
      {
        key: 'tonkotsu',
        label: 'とんこつ',
        factor: { kcal: 0.7784, fat: 0.6649 },
        defaultAddonIds: ['seasoned_egg', 'chashu', 'menma', 'nori_furikake', 'seabura'],
      },
      {
        key: 'miso',
        label: '味噌',
        factor: { kcal: 0.8846, fat: 0.7073 },
        defaultAddonIds: [...RAMEN_ADDONS.slice(0, 4), 'men_omori'],
      },
    ],
    styles: [
      { key: 'no_soup', label: '汁残し', isDefault: true },
      { key: 'all_soup', label: '汁全飲み', factor: { kcal: 1.24, fat: 1.34 } },
    ],
    defaultAddonIds: ['seasoned_egg', 'chashu', 'nori_furikake', 'seabura'],
    allowedAddonIds: RAMEN_ADDONS,
  },
  {
    id: 'ramen_jiro',
    label: '二郎系',
    searchTags: ['じろうけい', 'じろう'],
    primaryHome: { tab: 'dish', bucket: 'chinese_noodles' },
    nutritionNotes: [
      NOTE_RAMEN,
    ],
    defaultMacro: { kcal: 1500, protein: 55, fat: 75, carbs: 150 },
    referenceDescription: '麺300g + 大量野菜+豚 (1人前=小)',
    amount: { unit: 'percent', default: 100, chips: [{ label: '麺少', value: 75 }, { label: '小', value: 100 }, { label: '大', value: 150 }] },
    defaultAddonIds: ['chashu', 'seabura', 'men_omori'],
    allowedAddonIds: RAMEN_ADDONS,
  },
  {
    id: 'tsukemen',
    label: 'つけ麺・まぜそば',
    searchTags: ['つけめん'],
    primaryHome: { tab: 'dish', bucket: 'chinese_noodles' },
    defaultMacro: { kcal: 925, protein: 32, fat: 33, carbs: 121 },
    referenceDescription: '麺200g + つけ汁',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小さめ', value: 75 }, { label: '普通', value: 100 }, { label: '大盛', value: 150 }] },
    attributes: [
      { key: 'tsukemen', label: 'つけ麺', isDefault: true },
      { key: 'mazesoba', label: 'まぜそば', factor: { kcal: 1.06, fat: 1.36 } },
    ],
    defaultAddonIds: ['seasoned_egg', 'chashu', 'men_omori'],
  },
  {
    id: 'tantanmen',
    label: '担々麺',
    searchTags: ['たんたんめん'],
    primaryHome: { tab: 'dish', bucket: 'chinese_noodles' },
    defaultMacro: { kcal: 780, protein: 25, fat: 30, carbs: 90 },
    referenceDescription: '麺150g + 担々スープ',
    amount: { unit: 'percent', default: 100, chips: [{ label: '普通', value: 100 }, { label: '大盛', value: 150 }] },
    defaultAddonIds: ['seasoned_egg', 'chashu', 'menma', 'rayu', 'men_omori'],
    allowedAddonIds: ['seasoned_egg', 'chashu', 'menma', 'rayu', 'seabura', 'nori_furikake', 'men_omori'],
  },
  {
    id: 'fried_noodles',
    label: '焼そば',
    searchTags: ['やきそば'],
    primaryHome: { tab: 'dish', bucket: 'chinese_noodles' },
    defaultMacro: { kcal: 820, protein: 24, fat: 30, carbs: 112 },
    referenceDescription: '麺150g + 具炒め+ソース',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小', value: 75 }, { label: '1人前', value: 100 }, { label: '大盛', value: 150 }] },
    defaultAddonIds: ['sauce', 'egg', 'men_omori'],
    allowedAddonIds: ['sauce', 'egg', 'katsuobushi', 'men_omori'],
  },
  {
    id: 'cold_noodles',
    label: '冷やし中華・冷麺',
    searchTags: ['ひやしちゅうか', 'れいめん'],
    primaryHome: { tab: 'dish', bucket: 'chinese_noodles' },
    defaultMacro: { kcal: 660, protein: 23, fat: 13, carbs: 106 },
    referenceDescription: '麺150g + 具+冷スープ',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小', value: 75 }, { label: '1人前', value: 100 }, { label: '大盛', value: 150 }] },
    attributes: [
      { key: 'hiyashi_chuka', label: '冷やし中華', isDefault: true },
      { key: 'reimen', label: '韓国冷麺', factor: { kcal: 0.91 } },
    ],
    defaultAddonIds: ['egg', 'ham', 'men_omori'],
    allowedAddonIds: ['egg', 'ham', 'rayu', 'men_omori'],
  },
  // 2026-12-08 ラーメン (あっさり) の種類から独立させた。米粉の麺で、ラーメンと呼ぶと嘘になる (IA spec §1.6.1 c)。
  // 1杯 ≒ 400kcal/P20/F8/C60 の目安 (ゆで米麺200g + 牛肉 or 鶏肉50g + スープ、照合未実施)。
  // 以前は「フォー」がチーズ系ピザ (フォルマッジ) に誤着地していた。
  {
    id: 'pho',
    label: 'フォー',
    description: 'フォー・クイッティオなど、米の麺の汁麺',
    searchTags: ['ふぉー', 'フォーボー', 'フォーガー', 'クイッティオ', 'くいってぃお', '米粉麺', 'ライスヌードル'],
    primaryHome: { tab: 'dish', bucket: 'chinese_noodles' },
    defaultMacro: { kcal: 400, protein: 20, fat: 8, carbs: 60 },
    referenceDescription: '米の麺200g (ゆで) + 肉・スープ',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小さめ', value: 75 }, { label: '普通', value: 100 }, { label: '大盛', value: 150 }] },
    allowedAddonIds: ['egg'],
  },
];

// ---------------------------------------------------------------------------
// Bucket 4: うどん蕎麦 (japanese_noodles) — 5 Identity
// ---------------------------------------------------------------------------

const BUCKET_JAPANESE_NOODLES: Identity[] = [
  {
    id: 'udon',
    label: 'うどん',
    nameHead: 'うどん',
    primaryHome: { tab: 'dish', bucket: 'japanese_noodles' },
    nutritionNotes: [
      {
        text: 'うどん1杯の塩分は、1日の目標量の8割ほどにあたるという資料があります。塩分のとりすぎは高血圧に関わるため、つゆを残すのもひとつの手です。',
        source: SRC_MAFF_SALT,
        alsoSources: [SRC_DOCK, SRC_RAMEN_FSTR],
      },
      {
        text: 'ゆでたうどんは、重さの約4分の3が水分です。そのぶん、同じ重さのゆでたそばより、カロリーは少なめです。',
        source: SRC_UDON,
        alsoSources: [SRC_SOBA],
        topics: ['carbs'],
      },
    ],
    // 1人前 = ゆで麺 270g + かけつゆ。成分表(八訂) 01039 うどん ゆで 95kcal/P2.6/F0.4/C21.6 per 100g → 256/7/1.1/58 + つゆ
    // (出汁・しょうゆ・みりん・ねぎ) 約 40kcal/C6 ≒ 300/P9/F1.5/C64。はなまるうどん かけ(小=1玉) 273〜292kcal (公式ページ) とも整合。
    // 旧 430kcal/C85 は、ゆで麺 約390g (生麺なら約150g) 相当で、チェーンの1玉 (はなまる かけ 273〜292kcal、
    // なか卯 並 C55〜60) の約1.5倍だった。説明の「麺250g」とも合わず、同じゆで250gなら成分表ではうどん (C54) より
    // そば (C65) の炭水化物が多いのに DB は うどん C85 > そば C79 と逆だった (照合で検出)。
    // 量の意味は「1人前」のままなので、保存済みログの移行は不要。
    defaultMacro: { kcal: 300, protein: 9, fat: 1.5, carbs: 64 },
    referenceDescription: 'ゆで麺270g + 出汁 (トッピングはアドオンで追加)',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小', value: 50 }, { label: '1人前', value: 100 }, { label: '大盛', value: 150 }, { label: '特盛', value: 200 }] },
    attributes: [
      { key: 'kake', label: 'かけ', isDefault: true },
      { key: 'bukkake', label: 'ぶっかけ' },
      // きつね/月見は具を factor に織り込み済みなので、二重計上になる
      // トッピングを隠す (きつね=油揚げ, 月見=卵)。
      // きつね = かけ + 油揚げ (甘煮 約30g ≒ 95kcal/P4/F7/C8) → 395/P13/F8.5/C72。月見 = かけ + 卵1個 (≒75kcal/P6/F5)
      // → 375/P15/F6.5/C64。油揚げ・卵の脂質が抜けて kcal と PFC が食い違っていた (旧 F2.7/F2.2)。
      // なか卯公式の きつね 並 505/P23.5/F17.8、月見 並 413/F11.4 は揚げ玉・具が多く、成分表の積み上げより大きい
      // (KNOWN_DISH_DEVIATIONS で凍結)。
      { key: 'kitsune', label: 'きつね', searchTags: ['きつねうどん'], factor: { kcal: 1.317, protein: 1.444, fat: 5.667, carbs: 1.125 }, includedAddonIds: ['kitsune_top'] },
      { key: 'tsukimi', label: '月見', searchTags: ['つきみうどん'], factor: { kcal: 1.25, protein: 1.667, fat: 4.333 }, includedAddonIds: ['egg'] },
      { key: 'kamaage', label: '釜揚げ', searchTags: ['かまあげうどん'], factor: { kcal: 0.91, fat: 0.78 } },
      // 天ぷらうどん・鍋焼きうどん・焼うどんは、2026-11-27 に独立した Identity から種類へ移した (値は移す前のまま)。
      // 天ぷら: 665/P22/F17/C98 (麺 + 天ぷら2-3個)。鍋焼き: その約1.1倍。焼き: 560/P18/F16/C86 (麺250g + 具炒め)。
      { key: 'tempura', label: '天ぷら', searchTags: ['天ぷらうどん', 'てんぷらうどん', '天うどん'], factor: { kcal: 2.217, protein: 2.444, fat: 11.333, carbs: 1.531 }, includedAddonIds: ['tempura_top'] },
      { key: 'nabe_yaki', label: '鍋焼き', searchTags: ['鍋焼きうどん', 'なべやきうどん'], factor: { kcal: 2.438, protein: 2.933, fat: 13.033, carbs: 1.608 }, includedAddonIds: ['tempura_top'] },
      {
        key: 'yaki', label: '焼うどん', searchTags: ['焼きうどん', 'やきうどん'], factor: { kcal: 1.867, protein: 2.0, fat: 10.667, carbs: 1.344 },
        defaultAddonIds: ['katsuobushi', 'sauce', 'udon_omori'],
        allowedAddonIds: ['katsuobushi', 'sauce', 'egg', 'udon_omori'],
      },
    ],
    defaultAddonIds: ['egg', 'tempura_top', 'tororo', 'udon_omori'],
    allowedAddonIds: ['egg', 'tempura_top', 'kitsune_top', 'tororo', 'udon_omori'],
  },
  {
    id: 'soba',
    label: 'そば',
    nameHead: 'そば',
    primaryHome: { tab: 'dish', bucket: 'japanese_noodles' },
    nutritionNotes: [
      {
        text: 'そばは、うどんと比べて、たんぱく質も食物繊維も約2倍ある麺です。食物繊維は、血糖や空腹感をゆるやかに保つのを助けます。',
        source: SRC_SOBA,
        alsoSources: [SRC_UDON, SRC_USDA, H_FIBER],
        topics: ['protein', 'carbs'],
      },
    ],
    defaultMacro: { kcal: 410, protein: 15, fat: 2.5, carbs: 79 },
    referenceDescription: '麺250g (生1玉) + つゆ (トッピングはアドオンで追加)',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小', value: 50 }, { label: '1人前', value: 100 }, { label: '大盛', value: 150 }, { label: '特盛', value: 200 }] },
    attributes: [
      { key: 'kake', label: 'かけ', isDefault: true },
      { key: 'zaru', label: 'ざる', searchTags: ['ざるそば'], factor: { kcal: 0.89 } },
      // 山かけ = とろろを factor に織り込み済みなので tororo トッピングを隠す
      { key: 'yamakake', label: '山かけ', searchTags: ['やまかけそば'], factor: { kcal: 1.06, protein: 1.06 }, includedAddonIds: ['tororo'] },
      // 天そば: 2026-11-27 に「天ぷら麺」から移した (665/P22/F17/C98。値は移す前のまま)
      { key: 'tempura', label: '天ぷら', searchTags: ['天そば', '天ぷらそば', 'てんぷらそば', '天ぷら蕎麦', '天ぷらソバ', 'てんそば'], factor: { kcal: 1.622, protein: 1.467, fat: 6.8, carbs: 1.241 }, includedAddonIds: ['tempura_top'] },
    ],
    defaultAddonIds: ['egg', 'tempura_top', 'tororo', 'soba_omori'],
    allowedAddonIds: ['egg', 'tempura_top', 'kitsune_top', 'tororo', 'soba_omori'],
  },
];

// ---------------------------------------------------------------------------
// Bucket 5: パスタ (pasta) — 5 Identity
// ---------------------------------------------------------------------------

const BUCKET_PASTA: Identity[] = [
  {
    id: 'pasta_tomato',
    label: 'トマト系パスタ',
    chipLabel: 'トマト系',
    searchTags: ['トマトパスタ', 'アラビアータ'],
    primaryHome: { tab: 'dish', bucket: 'pasta' },
    nutritionNotes: [
      NOTE_PASTA,
    ],
    defaultMacro: { kcal: 680, protein: 22, fat: 19, carbs: 102 },
    referenceDescription: '麺250g (茹で) + トマトソース・基本具',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小', value: 50 }, { label: '1皿', value: 100 }, { label: '大盛', value: 150 }, { label: '特盛', value: 200 }] },
    defaultAddonIds: ['pasta_omori', 'cheese', 'bacon_sausage'],
    allowedAddonIds: ['pasta_omori', 'cheese', 'bacon_sausage', 'egg'],
  },
  {
    id: 'pasta_oil',
    label: 'オイル系パスタ',
    chipLabel: 'オイル系',
    searchTags: ['ペペロンチーノ'],
    primaryHome: { tab: 'dish', bucket: 'pasta' },
    nutritionNotes: [
      NOTE_PASTA,
    ],
    defaultMacro: { kcal: 700, protein: 20, fat: 28, carbs: 88 },
    referenceDescription: '麺250g + オイル+ガーリック・少量具',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小', value: 50 }, { label: '1皿', value: 100 }, { label: '大盛', value: 150 }, { label: '特盛', value: 200 }] },
    defaultAddonIds: ['pasta_omori', 'cheese'], // oil 重複は冗長なので allowed のみに
    allowedAddonIds: ['pasta_omori', 'cheese', 'oil', 'bacon_sausage'],
  },
  {
    id: 'pasta_cream',
    label: 'クリーム系パスタ',
    chipLabel: 'クリーム系',
    searchTags: ['カルボナーラ', 'クリームパスタ'],
    primaryHome: { tab: 'dish', bucket: 'pasta' },
    nutritionNotes: [
      NOTE_PASTA,
    ],
    defaultMacro: { kcal: 780, protein: 24, fat: 36, carbs: 86 },
    referenceDescription: '麺250g + クリームソース・チーズ',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小', value: 50 }, { label: '1皿', value: 100 }, { label: '大盛', value: 150 }, { label: '特盛', value: 200 }] },
    defaultAddonIds: ['pasta_omori', 'cheese', 'bacon_sausage'],
    allowedAddonIds: ['pasta_omori', 'cheese', 'bacon_sausage', 'egg'],
  },
  {
    id: 'pasta_meat',
    label: 'ミート系パスタ',
    chipLabel: 'ミート系',
    searchTags: ['ミートソース', 'ボロネーゼ'],
    primaryHome: { tab: 'dish', bucket: 'pasta' },
    nutritionNotes: [
      NOTE_PASTA,
    ],
    defaultMacro: { kcal: 690, protein: 26, fat: 22, carbs: 96 },
    referenceDescription: '麺250g + ミートソース',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小', value: 50 }, { label: '1皿', value: 100 }, { label: '大盛', value: 150 }, { label: '特盛', value: 200 }] },
    defaultAddonIds: ['pasta_omori', 'cheese'],
    allowedAddonIds: ['pasta_omori', 'cheese', 'bacon_sausage', 'egg'],
  },
  {
    id: 'pasta_japanese',
    label: '和風パスタ',
    chipLabel: '和風',
    searchTags: ['わふうぱすた', 'たらこぱすた', 'めんたいこぱすた'],
    primaryHome: { tab: 'dish', bucket: 'pasta' },
    nutritionNotes: [
      NOTE_PASTA,
    ],
    defaultMacro: { kcal: 620, protein: 20, fat: 20, carbs: 88 },
    referenceDescription: '麺250g + 醤油・和風具',
    amount: { unit: 'percent', default: 100, chips: [{ label: '小', value: 50 }, { label: '1皿', value: 100 }, { label: '大盛', value: 150 }, { label: '特盛', value: 200 }] },
    defaultAddonIds: ['pasta_omori', 'egg', 'nori_furikake'],
    allowedAddonIds: ['pasta_omori', 'egg', 'nori_furikake', 'cheese'],
  },
];

// ---------------------------------------------------------------------------
// Bucket 6: 寿司 (sushi) — 4 Identity
// ---------------------------------------------------------------------------

const BUCKET_SUSHI: Identity[] = [
  {
    id: 'sushi_plate',
    label: '回転寿司 (皿)',
    searchTags: ['かいてんずし', 'すし', 'おすし'],
    primaryHome: { tab: 'dish', bucket: 'sushi' },
    nutritionNotes: [
      NOTE_TUNA,
    ],
    defaultMacro: { kcal: 1040, protein: 56, fat: 32, carbs: 131 }, // 8皿分合計 (1皿=130kcal)
    referenceDescription: '1皿=2貫 (シャリ40g+ネタ20g/皿)',
    amount: { unit: 'plate', default: 8 },
  },
  {
    id: 'sushi_piece',
    label: 'セット寿司 (貫)',
    searchTags: ['せっとずし', 'にぎり'],
    primaryHome: { tab: 'dish', bucket: 'sushi' },
    nutritionNotes: [
      NOTE_TUNA,
    ],
    defaultMacro: { kcal: 650, protein: 35, fat: 20, carbs: 82 }, // 10貫分合計 (1貫=65kcal)
    referenceDescription: '1貫=シャリ20g+ネタ10g',
    amount: { unit: 'piece', default: 10, unitLabel: '貫' },
  },
  {
    id: 'chirashi',
    label: 'ちらし寿司',
    searchTags: ['ちらしずし'],
    primaryHome: { tab: 'dish', bucket: 'sushi' },
    defaultMacro: { kcal: 600, protein: 28, fat: 14, carbs: 90 },
    referenceDescription: 'ご飯200g + 海鮮5切+錦糸卵',
    amount: { unit: 'percent', default: 100, chips: [{ label: '並', value: 100 }, { label: '大盛', value: 150 }] },
  },
  {
    id: 'maki',
    label: '巻き・いなり・手巻き',
    nameHead: '寿司',
    primaryHome: { tab: 'dish', bucket: 'sushi' },
    defaultMacro: { kcal: 180, protein: 5, fat: 2, carbs: 38 },
    referenceDescription: '細巻 1本=6切 (米80g+具)',
    amount: { unit: 'piece', default: 1, unitLabel: '本' }, // 基準: 細巻=1本=180kcal
    attributes: [
      // 細巻は1本のまま食べることがほぼ無い (回転寿司・スーパーとも切って売られる) ため「切」で数える。
      // 1本 = 6切 = 180kcal (Identity の defaultMacro と同じ量)。旧ログの「本」は log-migrations で ×6。
      {
        key: 'maki_thin',
        label: '細巻',
        isDefault: true,
        searchTags: ['ほそまき'],
        amount: { unit: 'piece', default: 6, unitLabel: '切', chips: [{ label: '3切', value: 3 }, { label: '6切', value: 6 }] },
      },
      // 太巻きは「切」単位で売られる。factor は細巻1本に対する、既定量 (3切) 分の比率。
      // 1切 ≒ 79kcal/P2/F0.8/C16 (以前は倍率の書き漏れで 1切が P5/F2 = 細巻1本分になっていた)。
      // P/F/C は2系統の間にあることを確認 (2026-12-04、MACRO_SOURCES.md §3.7): 市販品の表示と、
      // 成分表の具材の積み上げ。3切ぶん (238kcal) に直すと P5.9〜7.0 / F2.0〜3.7 / C45〜51。1切の重さは目安。
      // chips で「6切」「8切」を用意し、購入単位に合わせやすくする。
      {
        key: 'maki_thick',
        label: '太巻き',
        searchTags: ['ふとまき', 'まきずし'],
        factor: { kcal: 1.32, protein: 1.2, fat: 1.2, carbs: 1.26 },
        amount: { unit: 'piece', default: 3, unitLabel: '切', chips: [{ label: '3切', value: 3 }, { label: '6切', value: 6 }, { label: '8切', value: 8 }] },
      },
      {
        key: 'inari',
        label: 'いなり',
        searchTags: ['いなりずし'],
        factor: { kcal: 0.67, fat: 1.0, carbs: 0.63 },
        amount: { unit: 'piece', default: 1, unitLabel: '個', chips: [{ label: '1個', value: 1 }, { label: '2個', value: 2 }, { label: '3個', value: 3 }] },
      },
      {
        key: 'temaki',
        label: '手巻き',
        searchTags: ['てまきずし'],
        factor: { kcal: 1.0, protein: 1.4, fat: 2.0, carbs: 0.79 },
        amount: { unit: 'piece', default: 1, unitLabel: '個', chips: [{ label: '1個', value: 1 }, { label: '2個', value: 2 }] },
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Bucket 7: サンドバーガー (sandwich) — 5 Identity (burger merged)
// ---------------------------------------------------------------------------

const BUCKET_SANDWICH: Identity[] = [
  {
    id: 'cold_sand',
    label: 'サンドイッチ',
    nameHead: 'サンド',
    searchTags: ['さんどいっち', 'サンド', 'たまごサンド', 'ツナサンド', 'コンビニサンド'],
    primaryHome: { tab: 'dish', bucket: 'sandwich' },
    defaultMacro: { kcal: 345, protein: 13, fat: 18, carbs: 30 },
    referenceDescription: 'パン2枚 + 具',
    amount: { unit: 'piece', default: 1 },
    attributes: [
      { key: 'egg', label: 'たまご', isDefault: true },
      { key: 'tuna', label: 'ツナ', factor: { kcal: 1.04, protein: 1.08, fat: 1.11 } },
      { key: 'ham_blt', label: 'ハム・BLT', factor: { kcal: 0.96, protein: 1.08, fat: 0.89, carbs: 1.03 } },
      // コンビニ実測 (セブン チキンカツ422/P17.2/F22/C39.8・ハムカツ369/P9.3/F18.3/C43.1、
      // 一般的なカツサンド160g 400/P16.4/F20.8/C38.9) の平均から逆算。
      { key: 'katsu', label: 'カツサンド', searchTags: ['かつさんど', 'コンビニカツサンド'], factor: { kcal: 1.16, protein: 1.1, fat: 1.13, carbs: 1.35 } },
      // 2026-12-08 ホットドッグ系から移した。値は据え置き (バインミー ≒401/P17/F15/C40、ピタ ≒349/P15/F15/C40)
      { key: 'banh_mi', label: 'バインミー', fullLabel: 'バインミー', searchTags: ['ばいんみー'], factor: { kcal: 1.163, protein: 1.308, fat: 0.833, carbs: 1.333 } },
      { key: 'pita', label: 'ピタサンド', searchTags: ['ぴたさんど', 'ピタパン'], factor: { kcal: 1.012, protein: 1.154, fat: 0.833, carbs: 1.333 } },
    ],
    defaultAddonIds: ['cheese', 'bacon_sausage', 'avocado'],
  },
  {
    id: 'hot_sand',
    label: 'ホットサンド',
    searchTags: ['ほっとさんど', 'ホットサンド', 'グリルドチーズ', 'パニーニ'],
    primaryHome: { tab: 'dish', bucket: 'sandwich' },
    defaultMacro: { kcal: 420, protein: 18, fat: 22, carbs: 36 },
    referenceDescription: 'パン2枚 + 具・チーズ・トースト',
    amount: { unit: 'piece', default: 1 },
    defaultAddonIds: ['cheese', 'bacon_sausage'],
  },
  {
    // チェーン定番帯。マック/モスの主力商品11点が 330-425kcal に密集しており、
    // base はその中心 (モスバーガー 372/15.2/17.0/40.0 相当) に置く。
    // 旧 base は 460kcal で、実際にはダブルチーズ(459)・チキンフィレオ(479)の帯に
    // あたり、素で「バーガー」を選ぶと恒常的に過大計上していた。
    // 「ダブル/ビッグマック」等のパティ増しは属性ではなく patty_add で表現する。
    id: 'burger',
    label: 'バーガー',
    nameHead: 'バーガー',
    searchTags: ['はんばーがー', 'ハンバーガー', 'マック', 'マクドナルド', 'モス', 'モスバーガー', 'ロッテリア', 'フレッシュネス', 'ファストフード'],
    primaryHome: { tab: 'dish', bucket: 'sandwich' },
    defaultMacro: { kcal: 380, protein: 15, fat: 18, carbs: 40 },
    referenceDescription: 'バンズ+パティ+野菜 1個 (チェーン定番サイズ)',
    // 小=マックのハンバーガー(259)/チーズバーガー(310) 帯、大=ビッグマック(524) 帯。
    // 「個」で数え、半分だけ食べる場合も入れられる (2026-12-02、旧: %)。旧ログの % は log-migrations.ts で個に換算
    amount: { unit: 'piece', default: 1, step: 0.5, unitLabel: '個', chips: [{ label: '半分', value: 0.5 }, { label: '1個', value: 1 }] },
    // factor はマクドナルド・モスバーガー公式栄養成分の実測値から逆算 (同種商品は平均)。
    attributes: [
      { key: 'beef', label: 'ビーフ', isDefault: true },
      // モスチーズバーガー 425/18.2/21.4/40.4
      // factor にスライスチーズ1枚が織り込み済み。cheese Add-on は「もう1枚」の追加分として出す。
      { key: 'cheese', label: 'チーズ', factor: { kcal: 1.12, protein: 1.21, fat: 1.19, carbs: 1.01 }, includedAddonIds: ['cheese'] },
      // フィレオフィッシュ 338/15.1/14.2/37.4・モスフィッシュ 381/16.2/18.8/37.0
      // フィレオフィッシュ等はタルタル込みの実測値。tartar は追加分として出す。
      { key: 'fish', label: 'フィッシュ', searchTags: ['フィレオフィッシュ', 'さかな'], factor: { kcal: 0.95, protein: 1.04, fat: 0.92, carbs: 0.93 }, includedAddonIds: ['tartar'] },
      // マックチキン 386/13.5/19.6/39.5・モスチキン 386/15.0/18.5/40.0
      { key: 'chicken', label: 'チキン', searchTags: ['とり', 'チキンフィレオ'], factor: { kcal: 1.02, protein: 0.95, fat: 1.06, carbs: 0.99 } },
      // てりやきは脂質が突出しタンパク質が低い (マックてりやき 485/P14.2/F31.3)。
      // 旧「こってり」ではこのPFCの偏りを表現できなかったため独立させる。
      // マック/モスのてりやきはマヨ込みの実測値。mayo は追加分として出す。
      { key: 'teriyaki', label: 'てりやき', searchTags: ['テリヤキ', '照り焼き'], factor: { kcal: 1.14, protein: 0.95, fat: 1.38, carbs: 0.98 }, includedAddonIds: ['mayo'] },
      // モスロースカツ 410/16.6/16.3/49.7・えびフィレオ 408/11.4/18.6/49.5
      { key: 'katsu', label: 'カツ・エビカツ', searchTags: ['かつばーがー', 'えびかつ'], factor: { kcal: 1.08, protein: 0.93, fat: 0.97, carbs: 1.24 } },
    ],
    // 中身の再現性のため、1単位で kcal/脂質が大きく動くものを default に出す (§5.4)。
    // 目玉焼き (月見・ロコモコ系) とマヨ/タルタル (ソースで脂質が大きく動く) が無く、
    // 「食べたバーガーの中身を再現できない」指摘を受けて拡充 (IA spec v1.7)。
    // トマト・レタス・ピクルス等は ±3g 未満で Add-on 対象外 (§5.5)。
    defaultAddonIds: ['cheese', 'patty_add', 'bacon_sausage', 'egg', 'avocado', 'mayo'],
    allowedAddonIds: ['cheese', 'patty_add', 'bacon_sausage', 'egg', 'avocado', 'mayo', 'tartar', 'ham'],
  },
  {
    // 専門店・大型バーガー帯。ワッパー(672)・ぜいたくモスチーズ(685)・
    // グルメバーガー(757)・BBQステーキワッパー(811) はチェーン定番帯の約2倍あり、
    // ラーメンを ramen_light / ramen_heavy に分けているのと同じ理由で Identity を分ける。
    id: 'burger_big',
    label: 'バーガー (大きめ・専門店)',
    nameHead: 'バーガー',
    chipLabel: '大きめバーガー',
    searchTags: ['ぐるめばーがー', 'グルメバーガー', 'ワッパー', 'バーガーキング', 'クラフトバーガー', 'ぜいたく'],
    primaryHome: { tab: 'dish', bucket: 'sandwich' },
    defaultMacro: { kcal: 700, protein: 29, fat: 40, carbs: 51 },
    referenceDescription: 'ワッパー・ぜいたく系・専門店バーガー 1個',
    // 「個」で数え、半分だけ食べる場合も入れられる (2026-12-02、旧: %)。旧ログの % は log-migrations.ts で個に換算
    amount: { unit: 'piece', default: 1, step: 0.5, unitLabel: '個', chips: [{ label: '半分', value: 0.5 }, { label: '1個', value: 1 }] },
    attributes: [
      { key: 'standard', label: '定番', isDefault: true, description: 'ワッパー・ビッグマックなど、大きめの定番' },
      // グルメ系アボカドチーズバーガー 約757kcal
      { key: 'gourmet', label: 'グルメ・専門店', factor: { kcal: 1.08 }, description: 'アボカドチーズなど、専門店のバーガー' },
      // BBQステーキワッパー 811/33.3/52.6/51.9
      { key: 'heavy', label: '特盛・BBQ系', description: 'パティ2枚・ベーコン入り・BBQソースなど', factor: { kcal: 1.16, protein: 1.15, fat: 1.32, carbs: 1.02 } },
    ],
    defaultAddonIds: ['cheese', 'patty_add', 'bacon_sausage', 'egg', 'avocado', 'mayo'],
    allowedAddonIds: ['cheese', 'patty_add', 'bacon_sausage', 'egg', 'avocado', 'mayo', 'tartar', 'ham'],
  },
  {
    id: 'burrito_taco',
    label: 'ブリトー・タコス',
    primaryHome: { tab: 'dish', bucket: 'sandwich' },
    quickTapDisabled: true,
    defaultMacro: { kcal: 500, protein: 25, fat: 18, carbs: 55 },
    referenceDescription: 'トルティーヤ1枚 + 肉・野菜・チーズ',
    amount: { unit: 'piece', default: 1 },
    attributes: [
      { key: 'burrito', label: 'ブリトー', isDefault: true },
      {
        key: 'taco',
        label: 'タコス',
        // factor は「2個」基準 (500kcal×0.76=380kcal)。個数入力を実数に合わせるため
        // amount を上書き (Identity既定の piece=1個 だと「1個」表示なのに実際は2個分になっていた)。
        factor: { kcal: 0.76, protein: 0.88, fat: 0.83, carbs: 0.76 },
        amount: {
          unit: 'piece',
          default: 2,
          unitLabel: '個',
          chips: [
            { label: '1', value: 1 },
            { label: '2', value: 2 },
            { label: '3', value: 3 },
            { label: '4', value: 4 },
          ],
        },
      },
      { key: 'bowl', label: 'ブリトーボウル', factor: { kcal: 0.84, fat: 0.78, carbs: 0.8 } },
    ],
    searchTags: ['メキシコ', 'メキシカン', 'トルティーヤ', 'ラップ'],
  },
  {
    id: 'hot_dog_pita',
    // 2026-12-08 「ホットドッグ系」→ バインミー・ピタサンドはサンドイッチへ移した (id は過去の記録のため据え置き)
    label: 'ホットドッグ',
    searchTags: ['ほっとどっぐ'],
    primaryHome: { tab: 'dish', bucket: 'sandwich' },
    defaultMacro: { kcal: 375, protein: 15, fat: 15, carbs: 40 },
    referenceDescription: 'パン1個 + 具',
    amount: { unit: 'piece', default: 1 },
    attributes: [
      { key: 'hot_dog', label: 'ホットドッグ', isDefault: true },
      // 衣で揚げる衣物のため脂質特性が別物 (セブン アメリカンドッグ358/P10/F28.3/C17.1、
      // ビッグアメリカンドッグ324/P6/F17.3/C37.7 の平均から逆算)。パン系の他属性と違い
      // 高脂質・低たんぱくにシフトする。
      { key: 'corn_dog', label: 'アメリカンドッグ', searchTags: ['あめりかんどっぐ', 'コーンドッグ'], factor: { kcal: 0.91, protein: 0.53, fat: 1.52, carbs: 0.69 } },
    ],
    defaultAddonIds: ['cheese'],
    allowedAddonIds: ['cheese', 'bacon_sausage'],
  },
];

// ---------------------------------------------------------------------------
// ピザ — 4 Identity (種類別に分類)。ボタンはパスタと共通の「パスタ・ピザ」(pasta)
// ---------------------------------------------------------------------------

const BUCKET_PIZZA: Identity[] = [
  // 種類 (ペペロニ・BBQ 等) は 2026-12-08 に外した: 1切あたりの差がどれも 30kcal 未満で (IA spec §1.6.1 a に当たらない)、
  // 「肉系ピザ」と記録しても嘘にならない。名前は searchTags と description に置く
  {
    id: 'pizza_simple',
    label: 'マルゲリータ系',
    searchTags: ['ピザ', 'マルゲリータ', 'マルゲリータピザ', 'マリナーラ'],
    description: 'マリナーラなど、具の少ないもの',
    primaryHome: { tab: 'dish', bucket: 'pasta' },
    defaultMacro: { kcal: 210, protein: 9, fat: 7, carbs: 26 }, // 2切=210kcal
    referenceDescription: '1切=生地30g+トマトソース+モッツァレラ',
    amount: { unit: 'slice', default: 2 },
    defaultAddonIds: ['cheese'],
  },
  {
    id: 'pizza_meat',
    label: '肉系ピザ',
    chipLabel: '肉系',
    searchTags: ['にくピザ', 'ペパロニ', 'ペペロニ', 'ペパロニピザ', 'ペペロニピザ', 'てりやきピザ', 'テリヤキチキンピザ', 'BBQピザ', 'ハムピザ', 'ベーコンピザ', 'ソーセージピザ'],
    description: 'ペペロニ・ソーセージ・ハム・てりやきチキンなど',
    primaryHome: { tab: 'dish', bucket: 'pasta' },
    defaultMacro: { kcal: 350, protein: 16, fat: 16, carbs: 36 }, // 2切=350kcal
    referenceDescription: '1切=生地30g+ソース+チーズ+肉具',
    amount: { unit: 'slice', default: 2 },
    defaultAddonIds: ['cheese', 'bacon_sausage'],
  },
  {
    id: 'pizza_cheese',
    label: 'チーズ系ピザ',
    chipLabel: 'チーズ系',
    searchTags: ['ちーずピザ', 'クアトロフォルマッジ', 'クアトロ・フォルマッジ', 'ゴルゴンゾーラ', 'ゴルゴンゾーラピザ'],
    description: 'クアトロ・フォルマッジ・ゴルゴンゾーラなど',
    primaryHome: { tab: 'dish', bucket: 'pasta' },
    defaultMacro: { kcal: 440, protein: 22, fat: 24, carbs: 34 }, // 2切=440kcal
    referenceDescription: '1切=生地30g+チーズ多め',
    amount: { unit: 'slice', default: 2 },
    defaultAddonIds: ['cheese', 'honey'],
  },
  {
    id: 'pizza_seafood',
    label: 'シーフード系ピザ',
    chipLabel: 'シーフード系',
    searchTags: ['しーふーどピザ', 'エビピザ', 'えびピザ', 'アンチョビピザ'],
    description: 'えび・いか・アンチョビなど',
    primaryHome: { tab: 'dish', bucket: 'pasta' },
    defaultMacro: { kcal: 300, protein: 16, fat: 12, carbs: 34 }, // 2切=300kcal
    referenceDescription: '1切=生地30g+ソース+海鮮',
    amount: { unit: 'slice', default: 2 },
    defaultAddonIds: ['cheese'],
  },
];

// ---------------------------------------------------------------------------
// Bucket 8・9: おかず・単品 (misc_dish) / 定食・鍋・汁 (meal_soup)。2026-11-27 に「定食・単品・汁」を2つに分けた
// (並びは1つの配列のまま、primaryHome で振り分ける)
// (Note: teishoku/bento are placed first as the most frequent daily entries.)
// (v1.2: miso_soup / tonjiru / soup_western / soup_creamy を veggies から移送。
//        「スープ=料理」観点で素材ベース食品から分離。本バケットは quickTapDisabled
//        なので汁物単独ログは長押しシートで Identity を選ぶ運用。)
// ---------------------------------------------------------------------------

// misc_dish は「主食で分類されないもの」の受け皿になるため、識別しやすいよう
// テーマ順に並べる: 定食類 → 主菜単品 → 中華 → 鍋 → 生もの → 粉もの → 汁物。
const BUCKET_MISC_DISH: Identity[] = [
  {
    id: 'teishoku',
    label: '定食',
    searchTags: ['ていしょく'],
    primaryHome: { tab: 'dish', bucket: 'meal_soup' },
    nutritionNotes: [
      {
        text: '定食は、ごはん（主食）、肉や魚のおかず（主菜）、野菜のおかず（副菜）がそろいやすい形です。国の「食事バランスガイド」も、この3つをそろえる食べ方をすすめています。',
        source: SRC_BALANCE_GUIDE,
        alsoSources: [SRC_BALANCE_GUIDE_MHLW],
      },
      NOTE_BALANCE_STUDY,
    ],
    quickTapDisabled: true, // Attribute 焼魚/焼肉/唐揚げ/トンカツ/生姜焼き/ハンバーグ: kcal 700-1003, F 18-40
    defaultMacro: { kcal: 850, protein: 32, fat: 30, carbs: 108 },
    referenceDescription: 'ご飯200g+主菜+副菜+味噌汁',
    amount: {
      unit: 'percent',
      default: 100,
      chips: [
        { label: '軽め', value: 70 },
        { label: '1食', value: 100 },
        { label: 'しっかり', value: 150 },
      ],
    },
    attributes: [
      // 焼魚定食: 吉野家 焼魚定食(鮭) 478/P17.8/F8.2/C84.8・さんま定食 507/P23.1/F8.5/C87.7 (公式)、成分表の積み上げ
      // (ご飯200g + 焼き鮭80g + 味噌汁 + 小鉢) ≒ 560/P28/F16/C83。旧 697kcal は約3割多く、脂質が約2倍だった。
      { key: 'yakizakana', label: '焼魚定食', isDefault: true, factor: { kcal: 0.659, protein: 0.8125, fat: 0.467, carbs: 0.787 }, searchTags: ['やきざかな'] },
      { key: 'yakiniku', label: '焼肉定食', factor: { kcal: 1.06, protein: 1.09, fat: 1.07 }, searchTags: ['やきにく'] },
      { key: 'karaage', label: '唐揚げ定食', factor: { kcal: 1.05, protein: 1.06, fat: 1.13, carbs: 0.97 }, searchTags: ['からあげていしょく', 'からあげ定食'] },
      { key: 'tonkatsu', label: 'トンカツ定食', factor: { kcal: 1.18, protein: 1.09, fat: 1.33, carbs: 1.02 }, searchTags: ['とんかつていしょく', 'とんかつ定食'] },
      { key: 'shogayaki', label: '生姜焼き定食', factor: { kcal: 0.96, protein: 1.06, fat: 0.90, carbs: 0.96 }, searchTags: ['しょうがやきていしょく', 'しょうが焼き定食'] },
      { key: 'hamburg', label: 'ハンバーグ定食', factor: { kcal: 1.0, protein: 1.0, fat: 1.07, carbs: 0.91 } },
    ],
    defaultAddonIds: ['gohan_omori'],
    allowedAddonIds: ['gohan_omori'],
  },
  {
    id: 'bento',
    label: '弁当',
    searchTags: ['べんとう'],
    primaryHome: { tab: 'dish', bucket: 'meal_soup' },
    nutritionNotes: [
      {
        text: 'お弁当は、ごはんに、肉や魚のおかず（主菜）と野菜のおかず（副菜）を詰めた形です。野菜のおかずが少ないときは、サラダを足すとそろいます。',
        source: SRC_BALANCE_GUIDE,
        alsoSources: [SRC_BALANCE_GUIDE_MHLW],
      },
      NOTE_BALANCE_STUDY,
    ],
    defaultMacro: { kcal: 700, protein: 23, fat: 20, carbs: 98 },
    referenceDescription: 'ご飯+主菜+副菜 (お弁当箱1食)',
    amount: {
      unit: 'percent',
      default: 100,
      chips: [
        { label: '軽め', value: 70 },
        { label: '1食', value: 100 },
        { label: 'しっかり', value: 150 },
      ],
    },
    // 主菜タイプで Attribute 分け (旧 コンビニ/手作り/幕の内/駅弁 はPFC収束しないので廃止)
    attributes: [
      // のり弁: ほっともっと 697〜770kcal・セブン海苔弁当 885・ローソン だしご飯の海苔弁当 836 (各社公式)。
      // 旧 553kcal は公式の範囲より約2〜3割低かった (チェーン公式との照合で検出)。ほっともっと 770/P22.5/F23.6/C116.9 に合わせた。
      { key: 'noriben', label: 'のり弁', isDefault: true, factor: { kcal: 1.1, protein: 0.957, fat: 1.2, carbs: 1.17 }, searchTags: ['のりべん'] }, // ~770kcal
      { key: 'sake', label: '鮭弁', factor: { kcal: 0.93, protein: 0.96, fat: 0.85, carbs: 0.96 }, searchTags: ['さけべん', 'しゃけべん'] }, // ~650
      { key: 'karaage', label: '唐揚げ弁当', factor: { kcal: 1.21, protein: 1.22, fat: 1.4, carbs: 1.0 }, searchTags: ['からあげべんとう'] }, // ~850
      { key: 'tonkatsu', label: 'とんかつ弁当', factor: { kcal: 1.29, protein: 1.13, fat: 1.5, carbs: 1.07 } }, // ~900
      { key: 'yakiniku', label: '焼肉弁当', factor: { kcal: 1.21, protein: 1.3, fat: 1.4, carbs: 0.92 }, searchTags: ['やきにくべんとう'] }, // ~850
      { key: 'chuka', label: '中華弁当', factor: { kcal: 1.07, protein: 1.04, fat: 1.0, carbs: 1.04 }, searchTags: ['ちゅうかべんとう'] }, // ~750
      { key: 'makunouchi', label: '幕の内弁当', factor: { kcal: 1.0, protein: 1.04, fat: 1.0, carbs: 0.98 }, searchTags: ['まくのうち'] }, // ~700 (balance)
      { key: 'salad_bowl', label: 'サラダボウル系', factor: { kcal: 0.64, protein: 1.04, fat: 0.85, carbs: 0.46 } }, // ~450 (高P低C)
    ],
  },
  {
    id: 'fried_main',
    label: '揚げもの単品',
    searchTags: ['からあげ', 'あげもの'],
    primaryHome: { tab: 'dish', bucket: 'misc_dish' },
    nutritionNotes: [
      NOTE_TEMPURA,
      {
        text: 'から揚げは、皮つきだと肉の脂が油に溶け出すので、揚げても脂はあまり増えません。皮なしの肉のほうが、揚げると脂が増えます（成分表の調理例）。',
        source: SRC_SEIBUN_FRY,
        alsoSources: [SRC_FRY_NAWATA],
        topics: ['fat'],
      },
    ],
    quickTapDisabled: true, // Attribute 唐揚げ/とんかつ/エビフライ/コロッケ/ナゲット/フライドチキン/フライドポテト: kcal 200-500, F 12-30
    defaultMacro: { kcal: 350, protein: 18, fat: 20, carbs: 18 },
    referenceDescription: '1個=衣+主菜',
    amount: { unit: 'piece', default: 3 },
    // 種類ごとに定番の調味料が異なる (唐揚げ=レモン/マヨ, とんかつ=ソース,
    // エビフライ/魚介=タルタル 等)。allowedAddonIds 既定の4種から出し分ける。
    attributes: [
      // 唐揚げはむね/もも(手羽含む)で脂質が大きく異なるため部位別に分離。
      // 食材タブの鶏むね(揚げ)・鶏もも(揚げ)からの振替もここに着地する。
      // amount は振替元の g 表記をそのまま引き継げるよう g 単位で上書き
      // (Identity 既定は piece=3個)。数値は日本食品標準成分表ベースの目安 (100gあたり)。
      {
        key: 'karaage_momo',
        label: '唐揚げ(もも)',
        isDefault: true,
        searchTags: ['からあげ'],
        factor: { kcal: 0.857, protein: 1.111, fat: 0.95, carbs: 0.556 }, // ≒300kcal/P20/F19/C10 per 100g
        defaultAddonIds: ['lemon_squeeze', 'mayo'],
        amount: { unit: 'g', default: 100, step: 10, chips: [{ label: '100', value: 100 }, { label: '150', value: 150 }, { label: '200', value: 200 }] },
        // ふだんは「個」で入れる (preferred)。保存は g のまま (食材タブの鶏もも + 揚げ からの振替が g で来るため、
        // 過去の記録も g で保存されている)。1個≒30g相当
        altAmount: { unit: 'piece', default: 3, unitLabel: '個', gramsPerUnit: 30, preferred: true, chips: [{ label: '3個', value: 3 }, { label: '5個', value: 5 }, { label: '8個', value: 8 }] },
      },
      {
        key: 'karaage_mune',
        label: '唐揚げ(むね)',
        factor: { kcal: 0.629, protein: 1.444, fat: 0.4, carbs: 0.5 }, // ≒220kcal/P26/F8/C9 per 100g
        defaultAddonIds: ['lemon_squeeze', 'mayo'],
        amount: { unit: 'g', default: 100, step: 10, chips: [{ label: '100', value: 100 }, { label: '150', value: 150 }, { label: '200', value: 200 }] },
        altAmount: { unit: 'piece', default: 3, unitLabel: '個', gramsPerUnit: 30, preferred: true, chips: [{ label: '3個', value: 3 }, { label: '5個', value: 5 }, { label: '8個', value: 8 }] },
      },
      // 数える単位を実物に合わせる (2026-10-22、log-migrations.ts の移行とセット)。
      // とんかつは「枚」(ロース 1枚 150g ≒ 500kcal)、メンチカツ・コロッケは「個」(1個 ≒ 200-280kcal)。
      // factor は既定量ぶんの macro なので据え置き。旧: 既定 3個 → 新: 既定 1枚 / 1個。
      // カツは自炊・惣菜で g が分かることも多いので g でも入れられる (alt)。1枚の重さはロース150g / ヒレ120g の目安。
      // gramsPerUnit は「g 1つが何枚か」(主単位が枚のため 1/150)。
      { key: 'tonkatsu', label: 'ロースかつ', searchTags: ['とんかつ', 'トンカツ'], factor: { kcal: 1.43, protein: 1.22, fat: 1.5 }, defaultAddonIds: ['sauce', 'mayo'], amount: { unit: 'piece', default: 1, unitLabel: '枚', step: 0.5, chips: [{ label: '半分', value: 0.5 }, { label: '1枚', value: 1 }, { label: '2枚', value: 2 }] } , altAmount: { unit: 'g', default: 150, step: 10, unitLabel: 'g', chips: [{ label: '100', value: 100 }, { label: '150', value: 150 }, { label: '200', value: 200 }], gramsPerUnit: 1 / 150 } },
      { key: 'tonkatsu_hire', label: 'ヒレかつ', factor: { kcal: 1.1, protein: 1.45, fat: 1.25, carbs: 0.83 }, defaultAddonIds: ['sauce', 'mayo'], amount: { unit: 'piece', default: 1, unitLabel: '枚', step: 0.5, chips: [{ label: '半分', value: 0.5 }, { label: '1枚', value: 1 }, { label: '2枚', value: 2 }] } , altAmount: { unit: 'g', default: 120, step: 10, unitLabel: 'g', chips: [{ label: '100', value: 100 }, { label: '120', value: 120 }, { label: '150', value: 150 }], gramsPerUnit: 1 / 120 } },
      { key: 'menchi', label: 'メンチカツ', factor: { kcal: 0.8, protein: 0.5, fat: 0.85 }, defaultAddonIds: ['sauce', 'mayo'], amount: { unit: 'piece', default: 1, unitLabel: '個', chips: [{ label: '1個', value: 1 }, { label: '2個', value: 2 }, { label: '3個', value: 3 }] } },
      // エビフライは「本」で数える (3本 ≒ 280kcal、1本 ≒ 93)。既定量・計算値は不変で表示の単位だけ直す。
      { key: 'ebi_fry', label: 'エビフライ', factor: { kcal: 0.8, protein: 0.83, fat: 0.75 }, defaultAddonIds: ['tartar', 'lemon_squeeze'], amount: { unit: 'piece', default: 3, unitLabel: '本' } },
      // 魚介フライは1個の大きさで2つに分ける (2026-12-02)。旧「魚介フライ」1個 ≒ 93kcal は、アジフライ1枚 (約160) と
      // カキフライ1個 (約55) を同じ値で数えていた (差30kcalの基準を大きく超える)。値は目安で照合未実施。
      // アジフライ 1枚 (可食60g、成分表 あじ フライ 270kcal/100g) ≒ 162kcal/P12/F11/C5
      {
        key: 'fish_fry',
        label: 'アジ・白身フライ',
        description: 'アジフライ・白身フライ・サーモンフライなど',
        searchTags: ['ぎょかいあげ', '魚介揚げ', 'ぎょかいふらい', '魚介フライ', 'あじふらい'],
        factor: { kcal: 0.463, protein: 0.667, fat: 0.55, carbs: 0.278 },
        defaultAddonIds: ['tartar', 'lemon_squeeze'],
        amount: { unit: 'piece', default: 1, unitLabel: '枚', chips: [{ label: '1枚', value: 1 }, { label: '2枚', value: 2 }] },
      },
      // カキフライ・イカフライ 3個 ≒ 165kcal/P7.5/F10.5/C10.5 (1個 約55)
      {
        key: 'small_fry',
        label: 'カキ・イカフライ',
        description: 'カキフライ・イカフライ・ホタテフライなど',
        searchTags: ['かきふらい', 'いかふらい'],
        factor: { kcal: 0.471, protein: 0.417, fat: 0.525, carbs: 0.583 },
        defaultAddonIds: ['tartar', 'lemon_squeeze'],
        amount: { unit: 'piece', default: 3, unitLabel: '個', chips: [{ label: '3個', value: 3 }, { label: '5個', value: 5 }] },
      },
      { key: 'korokke', label: 'コロッケ', factor: { kcal: 0.57, protein: 0.22, fat: 0.6 }, defaultAddonIds: ['sauce'], amount: { unit: 'piece', default: 1, unitLabel: '個', chips: [{ label: '1個', value: 1 }, { label: '2個', value: 2 }, { label: '3個', value: 3 }] } },
      // チェーンの定番品はg表示が無く「何ピース」で数えるため、個数単位で上書きする。
      // factor は種類の既定量 (ナゲット5個 / フライドチキン2ピース) での値に合わせてある。
      {
        key: 'nugget',
        label: 'チキンナゲット',
        // マックナゲット5ピース ≒ 263kcal/P15.3/F16/C14.3 (fatsecret 掲載値)
        searchTags: ['なげっと', 'ちきんなげっと', 'ナゲット', 'マックナゲット'],
        factor: { kcal: 0.751, protein: 0.833, fat: 0.8, carbs: 0.778 }, // ≒263kcal/P15/F16/C14 (5個)
        defaultAddonIds: ['sauce'],
        amount: { unit: 'piece', default: 5, unitLabel: '個', chips: [{ label: '5個', value: 5 }, { label: '10個', value: 10 }, { label: '15個', value: 15 }] },
      },
      {
        key: 'fried_chicken',
        label: 'フライドチキン',
        // 骨付き1ピース(可食部87g) ≒ 218〜237kcal/F12.8/C9.1 (ケンタッキー公表値の報道)。P は残差から ≒17g
        searchTags: ['ふらいどちきん', 'ケンタッキー', 'けんたっきー', 'ほねつきちきん'],
        factor: { kcal: 1.314, protein: 1.889, fat: 1.4, carbs: 1.0 }, // ≒460kcal/P34/F28/C18 (2ピース)
        defaultAddonIds: [],
        amount: { unit: 'piece', default: 2, unitLabel: 'ピース', chips: [{ label: '1ピース', value: 1 }, { label: '2ピース', value: 2 }, { label: '3ピース', value: 3 }] },
      },
      // 天ぷらは「どのネタを何個」で数えて入れる (2026-12-02、焼鳥・おでんと同じ CountedSpec)。
      // 記録はネタの合計で、上の factor (旧: 天ぷら盛 1個 ≒ 93kcal) は使わない。旧ログの n 個は「大きめのネタ」に近い。
      {
        key: 'tempura',
        label: '天ぷら',
        searchTags: ['てんぷら', '天ぷら盛'],
        factor: { kcal: 0.8, protein: 0.28, fat: 0.9, carbs: 1.22 },
        counted: {
          label: 'ネタ',
          addonIds: ['tempura_veg', 'tempura_imo', 'tempura_seafood', 'tempura_big', 'tempura_anago', 'tempura_kakiage'],
          hint: '迷ったら、近いネタでだいたいで大丈夫です。',
          legacyAddonId: 'tempura_big',
        },
        allowedAddonIds: ['tempura_veg', 'tempura_imo', 'tempura_seafood', 'tempura_big', 'tempura_anago', 'tempura_kakiage'],
      },
      {
        key: 'fries',
        label: 'フライドポテト',
        // ポテトは個数で数えるものではないため S/M/L のサイズチップにする
        // (Identity 既定の piece=3個 は上書き)。数値は目安 (M=120g≒336kcal)。
        factor: { kcal: 0.96, protein: 0.24, fat: 0.81, carbs: 2.47 },
        defaultAddonIds: ['mayo'],
        amount: { unit: 'g', default: 120, step: 10, chips: [{ label: 'S', value: 70 }, { label: 'M', value: 120 }, { label: 'L', value: 160 }] },
      },
    ],
    defaultAddonIds: ['sauce', 'mayo', 'tartar', 'lemon_squeeze'],
    allowedAddonIds: ['sauce', 'mayo', 'tartar', 'lemon_squeeze'],
    // 種類が12あり1列のチップでは探しにくいため、1段目にまとまり・2段目に中身を出す (2026-12-02)。
    // 中身の種類は1個のカロリー差が大きく (ナゲット1個 53 〜 ロースかつ1枚 500) 括れないので、種類はそのまま残し
    // 見せ方だけまとめる。先頭がそのまとまりを選んだときの種類。
    attributeGroups: [
      { key: 'chicken', label: '鶏の揚げもの', attributeKeys: ['karaage_momo', 'karaage_mune', 'nugget', 'fried_chicken'] },
      { key: 'katsu', label: 'カツ・コロッケ', attributeKeys: ['tonkatsu', 'tonkatsu_hire', 'menchi', 'korokke'] },
      { key: 'seafood', label: '魚介のフライ', attributeKeys: ['ebi_fry', 'fish_fry', 'small_fry'] },
      { key: 'tempura', label: '天ぷら', attributeKeys: ['tempura'] },
      { key: 'fries', label: 'フライドポテト', attributeKeys: ['fries'] },
    ],
  },
  {
    id: 'yakitori',
    label: '焼鳥・串もの',
    searchTags: ['やきとり', 'くしもの', 'くしやき'],
    primaryHome: { tab: 'dish', bucket: 'misc_dish' },
    nutritionNotes: [
      {
        text: '焼鳥は、串の部位で脂の量が大きく違います。鶏皮には、ささみやむね肉の10倍以上の脂があります（日本と米国のデータ）。',
        source: SRC_CHICKEN_PARTS,
        alsoSources: [SRC_USDA],
        topics: ['fat'],
      },
    ],
    defaultMacro: { kcal: 350, protein: 32, fat: 16, carbs: 8 }, // 5本=350kcal
    amount: { unit: 'piece', default: 5, unitLabel: '本' },
    // どの串を何本で数えて入れる (2026-12-02)。串の名前ではなく脂の量で4つに括った Add-on を
    // 「− n ＋」で数え、記録はその合計 (defaultMacro は検索結果などの目安表示にだけ使う)。
    // 内訳を選ばないと記録の中身が決まらないので、カテゴリ画面の短押しでも即記録しない。
    quickTapDisabled: true,
    counted: {
      label: '串',
      addonIds: ['yakitori_light', 'yakitori_normal', 'yakitori_rich', 'yakitori_fatty', 'yakitori_veg'],
      hint: '迷ったら、脂の多さで近いほうへ。だいたいで大丈夫です。',
      // 旧ログ (5本=350kcal、1本70) に一番近い「ふつう」(60) として開く
      legacyAddonId: 'yakitori_normal',
    },
    allowedAddonIds: ['yakitori_light', 'yakitori_normal', 'yakitori_rich', 'yakitori_fatty', 'yakitori_veg'],
  },
  {
    id: 'meat_solo',
    // 2026-12-08 「ハンバーグ・ステーキ」→ 生姜焼き・トンテキ・チキンステーキも入っているため、焼いた肉の総称にした。
    // 煮込みのロールキャベツは「煮もの・煮込み」へ移した
    label: '肉の焼きもの',
    searchTags: ['ハンバーグ', 'ステーキ'],
    primaryHome: { tab: 'dish', bucket: 'misc_dish' },
    defaultMacro: { kcal: 420, protein: 27, fat: 28, carbs: 12 },
    referenceDescription: '主菜のみ (ご飯/副菜なし)',
    amount: { unit: 'g', default: 150, step: 10, chips: [{ label: '100', value: 100 }, { label: '150', value: 150 }, { label: '200', value: 200 }] },
    // ステーキは肉の種類・部位で脂質が数倍ちがう (成分表: 牛サーロイン脂身つき
    // F≒24〜28g/100g、牛ヒレ赤肉 F≒5〜11g/100g)。脂質の段差がある群ごとに分ける
    // (IA spec §1.5)。値は 150g (焼く前の重さ) + 焼き油・ソース少々の目安。
    attributes: [
      // ハンバーグは g が主。1食に何個も食べないので個数で開く必要はないが、外食では g が分からないため「1個 (150g)」にも切り替えられる
      { key: 'hamburg', label: 'ハンバーグ', isDefault: true, factor: { kcal: 0.9, fat: 0.79, carbs: 1.5 }, altAmount: { unit: 'piece', default: 1, unitLabel: '個', step: 0.5, gramsPerUnit: 150, chips: [{ label: '半分', value: 0.5 }, { label: '1個', value: 1 }] } },
      // 既存ログ互換のため key は 'steak' のまま (= 霜降り・脂のある部位)。
      // 括弧内は検索対象外 (labelParts) なので、どちらも「ステーキ」の完全一致で着地する。
      // 豚ロース薄切り 120g + 焼き油・たれ ≒ 380kcal/P22/F27/C8 (成分表(八訂)の豚ロース 100g ≒ 263kcal/F19 から換算、照合未実施)。
      // 家庭・定食の「1人前」の重さで数えるため、既定量を 120g に上書き。
      {
        key: 'shogayaki',
        label: '生姜焼き',
        searchTags: ['しょうがやき', 'しょうが焼き'],
        factor: { kcal: 0.905, protein: 0.815, fat: 0.964, carbs: 0.667 },
        amount: { unit: 'g', default: 120, step: 10, chips: [{ label: '100', value: 100 }, { label: '120', value: 120 }, { label: '150', value: 150 }] },
      },
      { key: 'steak', label: 'ステーキ (サーロイン等)', searchTags: ['さーろいん', 'りぶろーす', 'ビーフステーキ', 'ぎゅうすてーき'], factor: { kcal: 1.0, protein: 1.19, fat: 1.07, carbs: 0.17 } }, // ≒420kcal/P32/F30/C2
      { key: 'steak_lean', label: 'ステーキ (ヒレ・赤身)', searchTags: ['ヒレステーキ', 'ひれすてーき', 'あかみすてーき', 'らんぷすてーき'], factor: { kcal: 0.619, protein: 1.222, fat: 0.464, carbs: 0.167 } }, // ≒260kcal/P33/F13/C2
      // 豚ロース脂身つき150g (≒370kcal/F29) + 甘辛だれ
      { key: 'pork_steak', label: 'トンテキ・ポークソテー', searchTags: ['とんてき', 'ぽーくそてー', 'ぶたすてーき'], factor: { kcal: 1.0, protein: 1.074, fat: 1.071, carbs: 0.833 } }, // ≒420kcal/P29/F30/C10
      // 鶏もも皮つき150g (≒285kcal/F21) + 焼き油
      { key: 'chicken_steak', label: 'チキンステーキ', searchTags: ['ちきんすてーき', 'チキンソテー', 'ちきんそてー'], factor: { kcal: 0.762, protein: 0.926, fat: 0.821, carbs: 0.25 } }, // ≒320kcal/P25/F23/C3
    ],
  },
  {
    id: 'washoku_okazu',
    // 2026-12-08 「和風おかず」→ ロールキャベツ (洋風の煮込み) を受けるため、調理の総称にした
    label: '煮もの・煮込み',
    // label が漢字なのでタグ側はひらがな形 (IA spec §4.1)。
    searchTags: ['わふうおかず', '和風おかず', 'にもの', 'にこみ'],
    primaryHome: { tab: 'dish', bucket: 'misc_dish' },
    // 「1素材 + 調理法」に分解できない和風の複合煮物だけを置く (spec v1.3)。
    // 煮魚・さばの味噌煮・ぶり大根・焼き魚は fatty_fish / white_fish の Attribute +
    // 「煮つけ」「焼き」Style で表現できるため、ここには**重複させない**
    // (同じ食べ物が2タブで別マクロになるのを避ける / spec §1.3 primary Home 原則)。
    // 副菜スケール (かぼちゃ煮・切り干し・ひじき・きんぴら・筑前煮) も 50g 小鉢の
    // veggies/side_seasoned 側に残す。
    quickTapDisabled: true,
    // 基準は肉じゃが 1人前≒250g (じゃがいも120g + 豚こま50g + 玉ねぎ/にんじん + 煮汁)。
    // 日本食品標準成分表 八訂の素材値からの積み上げ。
    // 内訳の整合: P12×4 + F12×9 + C30×4 = 276 ≒ kcal 280。
    defaultMacro: { kcal: 280, protein: 12, fat: 12, carbs: 30 },
    referenceDescription: '主菜のみ (ご飯なし)。100% = 1人前',
    amount: { unit: 'percent', default: 100, chips: [{ label: '軽め', value: 70 }, { label: '1人前', value: 100 }, { label: 'しっかり', value: 150 }] },
    attributes: [
      { key: 'nikujaga', label: '肉じゃが', isDefault: true, searchTags: ['にくじゃが'] },
      // 芋が豆腐に置き換わる分 C が下がり P/F が上がる。
      { key: 'niku_dofu', label: '肉豆腐', searchTags: ['にくどうふ'], factor: { kcal: 1.0, protein: 1.5, fat: 1.417, carbs: 0.4 } }, // ≒280kcal/P18/F17/C12
      // 2026-12-08 肉の焼きもの (旧 ハンバーグ・ステーキ) から移した。値は据え置き。
      // ロールキャベツ 2個 (スープ込み) ≒ 300kcal/P16/F16/C20 の目安 (照合未実施)。個数で数える。
      // 以前は「ロールキャベツ」が生野菜サラダに誤着地していた。
      {
        key: 'cabbage_roll',
        label: 'ロールキャベツ',
        searchTags: ['ろーるきゃべつ'],
        factor: { kcal: 1.071, protein: 1.333, fat: 1.333, carbs: 0.667 },
        amount: { unit: 'piece', default: 2, unitLabel: '個', chips: [{ label: '1個', value: 1 }, { label: '2個', value: 2 }, { label: '3個', value: 3 }] },
      },
    ],
  },
  {
    id: 'tenshin',
    label: '点心・春巻き類',
    searchTags: ['ちゅうかてんしん', 'ぎょうざ'],
    primaryHome: { tab: 'dish', bucket: 'misc_dish' },
    defaultMacro: { kcal: 250, protein: 10, fat: 10, carbs: 28 },
    referenceDescription: '餃子=5個 / 春巻=1本≒140kcal / 小籠包=5個',
    amount: { unit: 'piece', default: 5 },
    attributes: [
      { key: 'gyoza', label: '餃子(焼き)', isDefault: true, searchTags: ['ぎょうざ', 'やきぎょうざ'] },
      { key: 'gyoza_water', label: '水餃子', factor: { kcal: 0.82, fat: 0.58 }, searchTags: ['すいぎょうざ'] },
      { key: 'shumai', label: 'シューマイ', factor: { kcal: 0.88, fat: 0.83 } },
      // 春巻きは1本が大きい。2本デフォルトに設定 (factor は5個換算済み → 2本で280kcal≒1本140kcal)。
      {
        key: 'harumaki',
        label: '春巻',
        searchTags: ['はるまき'],
        factor: { kcal: 1.12, fat: 1.17 },
        amount: { unit: 'piece', default: 2, unitLabel: '本', chips: [{ label: '1本', value: 1 }, { label: '2本', value: 2 }, { label: '3本', value: 3 }] },
      },
      { key: 'xiaolongbao', label: '小籠包', factor: { kcal: 1.0, fat: 0.75, carbs: 1.14 }, searchTags: ['しょうろんぽう'] },
      // 生春巻き (旧 Identity `fresh_roll`, 1本=ライスペーパー+エビ/鶏+野菜 ≒65kcal)。
      // 春巻と同じく factor は既定量(2本=130kcal/P7/F3/C20)に換算済み (基準は餃子5個 250/10/10/28)。
      // 揚げない春巻きなので脂質が低く、ラー油は付けない。
      {
        key: 'fresh_roll',
        label: '生春巻き',
        factor: { kcal: 0.52, protein: 0.7, fat: 0.3, carbs: 0.714 },
        searchTags: ['なまはるまき', 'ベトナム', 'ライスペーパー'],
        defaultAddonIds: [],
        amount: { unit: 'piece', default: 2, unitLabel: '本', chips: [{ label: '1本', value: 1 }, { label: '2本', value: 2 }, { label: '3本', value: 3 }] },
      },
      // 中華まんは1個で数える (コンビニ・蒸籠の定番)。餃子5個≒250kcal の基準から、1個ぶんの値を直接持つ。
      // 肉まん・ピザまん 1個 ≒ 230kcal/P8.5/F6/C35、あんまん 1個 ≒ 280kcal/P6/F6.5/C50。
      {
        key: 'nikuman',
        label: '肉まん・ピザまん',
        factor: { kcal: 0.92, protein: 0.85, fat: 0.6, carbs: 1.25 },
        searchTags: ['にくまん', 'ぴざまん', '中華まん', 'ちゅうかまん', 'カレーまん'],
        defaultAddonIds: [], // ラー油は餃子・シューマイ向け。中華まんには付けない
        amount: { unit: 'piece', default: 1, unitLabel: '個', chips: [{ label: '1個', value: 1 }, { label: '2個', value: 2 }] },
      },
      {
        key: 'anman',
        label: 'あんまん',
        factor: { kcal: 1.12, protein: 0.6, fat: 0.65, carbs: 1.786 },
        searchTags: ['あんまん', 'こしあんまん'],
        defaultAddonIds: [], // ラー油は餃子・シューマイ向け。中華まんには付けない
        amount: { unit: 'piece', default: 1, unitLabel: '個', chips: [{ label: '1個', value: 1 }, { label: '2個', value: 2 }] },
      },
    ],
    defaultAddonIds: ['rayu'],
  },
  {
    id: 'chuka_okazu',
    label: '中華おかず',
    searchTags: ['ちゅうかおかず'],
    primaryHome: { tab: 'dish', bucket: 'misc_dish' },
    // 中華の主菜おかず (炒め・麻婆・あん・揚げ) を1バケットに集約。種類でPFCが
    // 大きく変わるため即記録は無効化。数値は「公式PFC比 (文科省食品成分DB 八訂) ×
    // チェーン店1人前kcal (大阪王将/バーミヤン/日高屋)」ハイブリッド。
    // percent 単位で 100% = 外食1人前 (料理ごとにグラムは異なる)。
    quickTapDisabled: true,
    // 基準は麻婆豆腐 (大阪王将 542kcal/1人前、PFC比は文科省 麻婆豆腐)。
    defaultMacro: { kcal: 542, protein: 27, fat: 38, carbs: 22 },
    referenceDescription: '主菜のみ (ご飯なし)。100% = 外食1人前',
    amount: { unit: 'percent', default: 100, chips: [{ label: '軽め', value: 70 }, { label: '1人前', value: 100 }, { label: 'しっかり', value: 150 }] },
    attributes: [
      { key: 'mapo_tofu', label: '麻婆豆腐', isDefault: true, searchTags: ['まーぼーどうふ', 'まぼどうふ', 'マーボー豆腐'] },
      { key: 'mapo_nasu', label: '麻婆茄子', searchTags: ['まーぼーなす', 'まぼなす'], factor: { kcal: 0.895, protein: 0.556, fat: 0.974, carbs: 1.045 } }, // ≒485kcal/P15/F37/C23
      // 炒め物系 (旧 stir_fry_meat を統合)。レバニラ=日高屋482kcal 基準。
      { key: 'reba_nira', label: 'レバニラ', factor: { kcal: 0.889, protein: 0.889, fat: 0.782, carbs: 1.591 } }, // ≒482kcal/P24/F30/C35
      { key: 'pork_vegetable', label: '豚肉野菜炒め', searchTags: ['やさいいため'], factor: { kcal: 0.952, protein: 0.667, fat: 1.079, carbs: 0.818 } }, // ≒516kcal/P18/F41/C18
      { key: 'twice_cooked_pork', label: '回鍋肉', searchTags: ['ほいこーろー'], factor: { kcal: 0.738, protein: 0.519, fat: 0.842, carbs: 0.636 } }, // ≒400kcal/P14/F32/C14
      { key: 'chinjao', label: '青椒肉絲', searchTags: ['ちんじゃおろーすー'], factor: { kcal: 0.823, protein: 0.852, fat: 0.789, carbs: 0.955 } }, // ≒446kcal/P23/F30/C21
      { key: 'happosai', label: '八宝菜', searchTags: ['はっぽうさい'], factor: { kcal: 0.627, protein: 0.667, fat: 0.553, carbs: 0.864 } }, // ≒340kcal/P18/F21/C19
      { key: 'yurinchi', label: '油淋鶏', searchTags: ['ゆーりんちー'], factor: { kcal: 1.087, protein: 1.222, fat: 1.079, carbs: 1.0 } }, // ≒589kcal/P33/F41/C22
      { key: 'subuta', label: '酢豚', searchTags: ['すぶた'], factor: { kcal: 1.194, protein: 1.111, fat: 0.816, carbs: 2.818 } }, // ≒647kcal/P30/F31/C62 (甘酢でC高)
      { key: 'ebi_chili', label: 'エビチリ', factor: { kcal: 1.103, protein: 1.185, fat: 0.789, carbs: 2.273 } }, // ≒598kcal/P32/F30/C50
      { key: 'ebi_mayo', label: 'エビマヨ', factor: { kcal: 1.122, protein: 0.926, fat: 1.158, carbs: 1.273 } }, // ≒608kcal/P25/F44/C28 (マヨでF高)
    ],
    // 種類が11あり1列のチップでは探しにくいため、1段目にまとまり・2段目に中身を出す (2026-12-02、揚げもの単品と同じ)。
    // 見せ方だけの層で、記録・計算・検索は種類単位のまま。
    attributeGroups: [
      { key: 'mapo', label: '麻婆', attributeKeys: ['mapo_tofu', 'mapo_nasu'] },
      { key: 'stirfry', label: '肉の炒めもの', attributeKeys: ['pork_vegetable', 'twice_cooked_pork', 'chinjao', 'reba_nira'] },
      { key: 'fried_sweet', label: '揚げ・甘酢', attributeKeys: ['yurinchi', 'subuta'] },
      { key: 'ebi', label: 'エビ', attributeKeys: ['ebi_chili', 'ebi_mayo'] },
      { key: 'happosai', label: '八宝菜', attributeKeys: ['happosai'] },
    ],
    allowedAddonIds: ['rayu'],
  },
  {
    id: 'nabe',
    label: '鍋もの',
    searchTags: ['なべもの', 'なべ'],
    primaryHome: { tab: 'dish', bucket: 'meal_soup' },
    nutritionNotes: [
      {
        text: '国の目標は、野菜を1日350g（野菜のおかず5〜6皿分）以上です。ふだんの平均はあと1皿分ほど足りず、鍋の野菜もこの量に入ります。',
        source: SRC_VEGETABLE,
        alsoSources: [SRC_WHO_VEG],
      },
    ],
    // こってり系(すき焼き/しゃぶしゃぶ)とあっさり系(寄せ鍋/水炊き/豆乳鍋)を統合。
    // 基準はすき焼き (旧 nabe_heavy)。おでんは具のばらつきが大きすぎるため平均値にせず、
    // 「大根+つゆの器 + 具を Add-on で選ぶ」種類 (`oden`) で表す。v1.8 では別 Identity だったが、
    // 「鍋・汁」の仲間として一覧に1枠で並ぶのを避け、v1.16 でこの種類に回収した。
    quickTapDisabled: true,
    defaultMacro: { kcal: 700, protein: 33, fat: 35, carbs: 41 },
    referenceDescription: '肉150g+野菜+つゆ (1人前)',
    amount: { unit: 'percent', default: 100, chips: [{ label: '軽め', value: 70 }, { label: '1人前', value: 100 }, { label: 'しっかり', value: 150 }] },
    attributes: [
      { key: 'sukiyaki', label: 'すき焼き', isDefault: true, searchTags: ['すきやき'] },
      { key: 'shabu', label: 'しゃぶしゃぶ', factor: { kcal: 0.93, fat: 0.86 } },
      // 旧 nabe_light (寄せ鍋=450kcal 基準) を新基準(700kcal)に対する factor に換算。
      { key: 'yose', label: '寄せ鍋', searchTags: ['よせなべ'], factor: { kcal: 0.643, protein: 0.848, fat: 0.4, carbs: 1.024 } },
      { key: 'mizutaki', label: '水炊き', searchTags: ['みずたき'], factor: { kcal: 0.611, protein: 0.848, fat: 0.4, carbs: 1.024 } },
      { key: 'tonyu_nabe', label: '豆乳鍋', searchTags: ['とうにゅうなべ'], factor: { kcal: 0.675, protein: 0.848, fat: 0.4, carbs: 1.024 } },
      // おでん: 具の組み合わせがすべての「ほぼ空の器 + Add-on」(salad_raw と同型)。
      // base = 大根1切 + しみたつゆ (大根(ゆで)100g 15/0.5/0.1/3.4 + つゆ少量 = 20/0.8/0.1/4)。
      // 他の種類と桁が35倍違うので factor は桁を落とす係数 (700kcal → 20kcal)。量・トッピングはこの種類だけ上書きする。
      // こんにゃく・昆布・しらたきは1個で P/F/C が ±3g 動かないため Add-on にしない (§5.5)。
      {
        key: 'oden',
        label: 'おでん',
        searchTags: ['かんとうだき', '関東煮'],
        factor: { kcal: 0.0286, protein: 0.0242, fat: 0.0029, carbs: 0.0976 },
        amount: { unit: 'piece', default: 1, unitLabel: '個' },
        // 具を「− n ＋」で数えて入れる (2026-12-02、焼鳥と同じ形)。記録は具の合計で、
        // 上の factor (旧: 器 = 大根1切) は使わない。具は種類で5つに括る (addons.ts のおでんの項)。
        counted: {
          label: '具',
          addonIds: ['oden_light', 'oden_nerimono', 'oden_egg_meat', 'oden_atsuage', 'oden_starch', 'oden_mochikinchaku'],
          hint: '迷ったら、近い具でだいたいで大丈夫です。',
          // 旧ログの量は「大根 n切」
          legacyAddonId: 'oden_light',
          legacyAddonMap: {
            egg: 'oden_egg_meat',
            oden_chikuwa: 'oden_nerimono',
            oden_hanpen: 'oden_nerimono',
            oden_satsuma: 'oden_nerimono',
            oden_gyusuji: 'oden_egg_meat',
            oden_chikuwabu: 'oden_starch',
          },
        },
        allowedAddonIds: ['oden_light', 'oden_nerimono', 'oden_egg_meat', 'oden_atsuage', 'oden_starch', 'oden_mochikinchaku'],
      },
    ],
  },
  {
    id: 'sashimi',
    label: '刺身',
    searchTags: ['刺身盛り', 'さしみ', '刺身', 'おさしみ', 'お刺身'],
    primaryHome: { tab: 'dish', bucket: 'misc_dish' },
    nutritionNotes: [
      NOTE_TUNA,
    ],
    quickTapDisabled: true, // Attribute 魚種で kcal/F が大きく振れる
    defaultMacro: { kcal: 250, protein: 30, fat: 8, carbs: 4 }, // 5切=250kcal
    referenceDescription: '1切=魚30g',
    amount: { unit: 'piece', default: 5, unitLabel: '切' },
    attributes: [
      { key: 'mixed', label: '盛り合わせ', fullLabel: '刺身の盛り合わせ', isDefault: true }, // 平均値
      { key: 'maguro_lean', label: 'まぐろ赤身', factor: { kcal: 0.9, fat: 0.5 } },
      { key: 'maguro_chu', label: 'まぐろ中トロ', factor: { kcal: 1.6, fat: 4.0 } },
      { key: 'salmon', label: 'サーモン', factor: { kcal: 1.5, fat: 3.0 } },
      { key: 'buri_hamachi', label: 'ハマチ・ぶり', factor: { kcal: 1.4, fat: 2.5 } },
      { key: 'white_fish', label: '白身魚', searchTags: ['しろみざかな'], factor: { kcal: 0.7, fat: 0.3 } },
      { key: 'ika_tako', label: 'イカ・タコ', factor: { kcal: 0.6, fat: 0.2 } },
    ],
  },
  {
    id: 'okonomi',
    label: '粉もの',
    searchTags: ['こなもの', 'おこのみやき'],
    primaryHome: { tab: 'dish', bucket: 'misc_dish' },
    quickTapDisabled: true, // Attribute お好み焼き/広島/もんじゃ/たこ焼き: kcal 420-852
    defaultMacro: { kcal: 580, protein: 20, fat: 24, carbs: 70 },
    referenceDescription: '1枚=生地+具+卵 (お好み焼き相当)',
    amount: { unit: 'piece', default: 1, unitLabel: '枚', step: 0.5, chips: [{ label: '半分', value: 0.5 }, { label: '1枚', value: 1 }, { label: '2枚', value: 2 }] },
    attributes: [
      // お好み焼き・広島: sauce/mayo/削り節が定番。卵は具に入ることが多いが追加もあり。
      { key: 'okonomiyaki', label: 'お好み焼き', isDefault: true, searchTags: ['おこのみやき'] },
      { key: 'hiroshima', label: '広島お好み焼き', searchTags: ['ひろしまおこのみやき'], factor: { kcal: 1.47, protein: 1.6, fat: 1.33, carbs: 1.54 } },
      { key: 'monjayaki', label: 'もんじゃ', factor: { kcal: 0.72, protein: 0.9, fat: 0.63, carbs: 0.74 } },
      // たこ焼きは sauce(ソース)が定番。mayo は任意、cheese/卵は一般的でない。
      {
        key: 'takoyaki',
        label: 'たこ焼き',
        searchTags: ['たこやき'],
        factor: { kcal: 0.72, protein: 0.6, fat: 0.75, carbs: 0.71 },
        // たこ焼きは「個」で数える (8個 ≒ 418kcal = 1人前)。旧: 既定 1枚 → 新: 既定 8個 (log-migrations.ts で保存済みを換算)。
        amount: { unit: 'piece', default: 8, unitLabel: '個', chips: [{ label: '6個', value: 6 }, { label: '8個', value: 8 }, { label: '12個', value: 12 }, { label: '16個', value: 16 }] },
        defaultAddonIds: ['sauce'],
        allowedAddonIds: ['sauce', 'mayo', 'katsuobushi'],
      },
    ],
    defaultAddonIds: ['sauce', 'mayo', 'katsuobushi', 'egg'],
    allowedAddonIds: ['sauce', 'mayo', 'katsuobushi', 'egg', 'cheese'],
  },
  // ---- v1.2: 汁物 (旧 veggies bucket から移送)。v1.9 で 4 Identity → 1 に統合 ----
  {
    id: 'soup',
    label: '汁物・スープ',
    searchTags: ['しるもの', 'みそしる'],
    primaryHome: { tab: 'dish', bucket: 'meal_soup' },
    // 和風(味噌汁/豚汁)と洋風(コンソメ/クリーム)を統合。基準は味噌汁(具薄)。
    quickTapDisabled: true,
    defaultMacro: { kcal: 40, protein: 2.5, fat: 1, carbs: 4 },
    referenceDescription: '1杯=200ml相当',
    amount: { unit: 'piece', default: 1, unitLabel: '杯', chips: [{ label: '1杯', value: 1 }, { label: '大', value: 2 }] },
    attributes: [
      { key: 'miso_light', label: '味噌汁・お吸い物', isDefault: true, searchTags: ['みそしる', 'おすいもの'] },
      { key: 'miso_rich', label: '味噌汁(具沢山)', factor: { kcal: 2.0, protein: 2.0, fat: 3.0, carbs: 2.0 } },
      { key: 'tonjiru', label: '豚汁・けんちん汁', factor: { kcal: 4.125, protein: 3.2, fat: 8.0, carbs: 3.75 }, searchTags: ['とんじる', 'ぶたじる', 'けんちんじる'] },
      // たまごスープ。検索は soup に着地するが種類が無く、記録が「味噌汁」で残っていた。
      // 1杯200ml = 卵1/2個 25g (八訂 全卵生: 36/3.1/2.6/0.1) + 片栗粉 3g + 顆粒だし
      // → 50/3.3/2.6/3.2。かきたま汁 (だし) も卵と片栗粉が主で同じ値に寄る。
      {
        key: 'egg',
        label: 'たまごスープ・中華スープ',
        searchTags: ['たまごすーぷ', 'たまごスープ', '卵スープ', '玉子スープ', 'エッグスープ', 'ちゅうかすーぷ', '中華スープ', 'かきたまじる', 'かきたま汁', 'かき玉汁', 'かきたま'],
        factor: { kcal: 1.25, protein: 1.32, fat: 2.6, carbs: 0.8 },
      },
      {
        key: 'western',
        label: '洋風スープ',
        description: 'コンソメ・ミネストローネ・オニオンスープ・ポトフなど',
        searchTags: ['ようふうすーぷ', 'コンソメスープ', 'コンソメ', 'ミネストローネ', 'オニオンスープ', 'ポトフ'],
        factor: { kcal: 1.25, protein: 0.8, fat: 1.4, carbs: 2.0 },
        defaultAddonIds: ['cheese', 'crouton'],
        allowedAddonIds: ['cheese', 'crouton', 'corn_top'],
      },
      {
        key: 'creamy',
        label: 'クリームスープ',
        description: 'ポタージュ・コーンスープ・クラムチャウダーなど',
        searchTags: ['ポタージュ', 'コーンスープ', 'コーンポタージュ', 'かぼちゃスープ', 'パンプキンスープ', 'ヴィシソワーズ', 'クラムチャウダー', 'チャウダー'],
        factor: { kcal: 3.5, protein: 1.2, fat: 6.0, carbs: 4.5 },
        defaultAddonIds: ['crouton', 'cheese'],
        allowedAddonIds: ['crouton', 'cheese', 'corn_top'],
      },
      // 2026-12-08 カレーから移した (旧 カレー・シチュー系 の シチュー は ご飯200g込みの値 621kcal で、
      // シチューだけ食べた記録と合わなかった)。ご飯200g (八訂 炊飯 312kcal) を引いた ≒300/P12/F17/C24。
      // ご飯やパンは、主食のボタンで別に記録する。
      {
        key: 'stew',
        label: 'シチュー',
        description: 'クリームシチュー・ビーフシチューなど (ご飯やパンは別)',
        searchTags: ['しちゅー', 'シチュー', 'クリームシチュー', 'ビーフシチュー', 'ホワイトシチュー'],
        factor: { kcal: 7.5, protein: 4.8, fat: 17, carbs: 6.0 },
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Aggregate
// ---------------------------------------------------------------------------

export const DISH_IDENTITIES: Identity[] = [
  ...BUCKET_RICE_DISH,
  ...BUCKET_CURRY,
  ...BUCKET_CHINESE_NOODLES,
  ...BUCKET_JAPANESE_NOODLES,
  ...BUCKET_PASTA,
  ...BUCKET_SUSHI,
  ...BUCKET_SANDWICH,
  ...BUCKET_PIZZA,
  ...BUCKET_MISC_DISH,
];

export const DISH_IDENTITIES_BY_BUCKET = {
  rice_dish: BUCKET_RICE_DISH,
  curry: BUCKET_CURRY,
  chinese_noodles: BUCKET_CHINESE_NOODLES,
  japanese_noodles: BUCKET_JAPANESE_NOODLES,
  pasta: [...BUCKET_PASTA, ...BUCKET_PIZZA],
  sushi: BUCKET_SUSHI,
  sandwich: BUCKET_SANDWICH,
  misc_dish: BUCKET_MISC_DISH.filter((i) => i.primaryHome.bucket === 'misc_dish'),
  meal_soup: BUCKET_MISC_DISH.filter((i) => i.primaryHome.bucket === 'meal_soup'),
} as const;
