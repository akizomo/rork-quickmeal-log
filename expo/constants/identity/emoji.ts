/**
 * 食品 (Identity) ごとの絵文字。記録シートで、選んでいる食品の名前に添える (PRD §6.5)。
 *
 * 当てはまる絵文字が無い食品は、材料や器で近いものを当てる (豆腐 → 豆、そうめん → 流しそうめんの竹)。
 * 古い端末で表示できないことがあるので、新しすぎる絵文字は使わない。
 * Identity を足したらここにも足す (emoji.test.ts が漏れを検出する)。
 */
export const IDENTITY_EMOJI: Record<string, string> = {
  // 主食
  rice: '🍚', onigiri: '🍙', okayu: '🥣', bread: '🍞', bread_rich: '🥐', oatmeal: '🥣', cereal: '🥣', mochi: '🍡',
  potato: '🥔', sweet_potato: '🍠', noodle_udon: '🍜', noodle_pasta: '🍝', noodle_ramen: '🍜',
  // 肉魚・卵
  chicken_lean: '🐓', salad_chicken: '🍗', white_fish: '🐟', seafood_lean: '🦐', nerimono: '🍥', red_meat: '🥩',
  canned_lean_fish: '🥫', protein_drink: '🥤', jerky: '🥩', liver: '🍖', egg: '🥚',
  chicken_thigh: '🍗', beef_pork: '🥩', beef_pork_fatty: '🍖', fatty_fish: '🐟', canned_fatty_fish: '🥫', ham: '🍖',
  bacon_sausage: '🥓', protein_bar: '🍫',
  // 乳・大豆
  milk: '🥛', yogurt: '🥣', cheese: '🧀', cheese_low_fat: '🧀', soy_milk: '🥛', tofu: '🫘', aburaage: '🫘', natto: '🫘',
  edamame_soy: '🫘',
  // 野菜・果物
  salad_raw: '🥗', veg_cooked: '🥦', veg_dense: '🥬', corn: '🌽', seaweed: '🌿', side_seasoned: '🥢',
  side_creamy: '🥗', pickles: '🥒', veggie_soup: '🍲',
  banana: '🍌', apple_pear: '🍎', citrus: '🍊', ichigo: '🍓', berry: '🍇', fruit_other: '🥝',
  // 油・調味
  oil: '🫒', butter_cream: '🧈', mayo: '🥚', dressing: '🥗', avocado: '🥑', nuts: '🥜',
  // おやつ・飲み物
  chocolate: '🍫', wagashi: '🍘', cake: '🍰', pudding: '🍮', ice: '🍨', cookie: '🍪', snack: '🥨', popcorn: '🍿',
  sweet_bread: '🥐', dried_fruit: '🍇', sweet_drink: '🧃', sweet_drink_rich: '🧋', alcohol: '🍺',
  // 料理
  gyudon_class: '🥩', kaisendon: '🐟', fried_rice_omurice: '🍳', katsudon_tendon: '🍤', gapao_rice: '🌶️', bibimbap: '🥘',
  curry_class: '🍛', katsu_curry: '🍛', butter_chicken: '🍛', soup_curry: '🥘',
  ramen_light: '🍜', ramen_heavy: '🍜', ramen_jiro: '🍜', tsukemen: '🍜', tantanmen: '🌶️', fried_noodles: '🥢',
  cold_noodles: '🥒', udon: '🍜', soba: '🥢', tempura_noodle: '🍤', yaki_udon: '🥢', somen: '🎋',
  pasta_tomato: '🍅', pasta_oil: '🫒', pasta_cream: '🍝', pasta_meat: '🍝', pasta_japanese: '🍄',
  sushi_plate: '🍣', sushi_piece: '🍣', chirashi: '🍱', maki: '🍙',
  cold_sand: '🥪', hot_sand: '🥪', burger: '🍔', burger_big: '🍔', burrito_taco: '🌯', hot_dog_pita: '🌭',
  pizza_simple: '🍕', pizza_meat: '🍕', pizza_cheese: '🧀', pizza_seafood: '🦐',
  teishoku: '🍱', bento: '🍱', fried_main: '🍤', yakitori: '🍢', meat_solo: '🥩', washoku_okazu: '🥢', tenshin: '🥟',
  chuka_okazu: '🥡', nabe: '🍲', sashimi: '🐟', okonomi: '🥞', soup: '🥣',

  // US
  us_bread: '🍞', us_rice_cup: '🍚', us_pasta_plain: '🍝', us_potato: '🥔', us_oatmeal: '🥣', us_tortilla: '🫓',
  us_bagel: '🥯', us_cereal: '🥣',
  us_chicken_breast: '🍗', us_turkey_breast: '🦃', us_white_fish: '🐟', us_shrimp: '🦐', us_canned_tuna: '🥫',
  us_egg: '🥚', us_egg_whites: '🥚',
  us_ground_beef: '🍖', us_steak: '🥩', us_pork_chop: '🐖', us_bacon_strip: '🥓', us_sausage: '🌭', us_salmon: '🐟',
  us_milk: '🥛', us_cheese_slice: '🧀', us_greek_yogurt: '🥣', us_cottage_cheese: '🥣', us_tofu_us: '🫘',
  us_plant_milk: '🥛',
  us_salad_greens: '🥗', us_broccoli: '🥦', us_beans_legumes: '🫘', us_corn: '🌽', us_mixed_veg: '🥕',
  us_banana: '🍌', us_apple: '🍎', us_berries: '🫐', us_orange: '🍊', us_grapes: '🍇', us_melon: '🍈',
  us_fruit_other: '🥝',
  us_butter: '🧈', us_olive_oil: '🫒', us_mayo_tbsp: '🥚', us_ranch_tbsp: '🥗', us_peanut_butter: '🥜',
  us_nuts_mixed: '🌰', us_dip_spread: '🥣',
  us_chips: '🍟', us_cookies: '🍪', us_ice_cream: '🍨', us_soda: '🥤', us_protein_bar: '🍫', us_crackers_snack: '🍘',
  us_coffee_drink: '☕', us_energy_drink: '⚡', us_smoothie: '🥤', us_sweet_tea: '🧋', us_beer: '🍺', us_wine: '🍷',
  us_cocktail: '🍸', us_hard_seltzer: '🥂', us_pastry: '🥐', us_dessert: '🍰', us_juice: '🧃',
  us_cheeseburger: '🍔', us_hamburger: '🍔', us_chicken_sandwich: '🥪', us_deli_sub: '🥖', us_grilled_cheese: '🧀',
  us_blt: '🥓', us_hot_dog: '🌭', us_wrap: '🌯', us_pbj: '🥜',
  us_pizza_pepperoni: '🍕', us_pizza_cheese: '🍕', us_pasta_tomato: '🍅', us_pasta_alfredo: '🍝', us_pasta_meat: '🍝',
  us_mac_cheese: '🧀', us_lasagna: '🍝',
  us_fried_chicken: '🍗', us_tenders_nuggets: '🍗', us_wings: '🍗', us_rotisserie_grilled: '🍗',
  us_chicken_and_waffles: '🧇',
  us_burrito: '🌯', us_tacos: '🌮', us_quesadilla: '🫓', us_nachos: '🧀', us_burrito_bowl: '🥗', us_enchiladas: '🌯',
  us_fajitas: '🌶️',
  us_steak_potato: '🥩', us_meatloaf_mash: '🍖', us_bbq_plate: '🍖', us_roast_plate: '🍗', us_pot_pie: '🥧',
  us_casserole: '🥘', us_seafood_plate: '🦐',
  us_chili: '🌶️', us_soup_light: '🥣', us_soup_creamy: '🥣', us_stew_gumbo: '🍲',
  us_entree_salad: '🥗', us_grain_bowl: '🥗', us_poke_bowl: '🐟', us_protein_salad: '🥗',
  us_chinese_combo: '🥡', us_lo_mein_fried_rice: '🍜', us_teriyaki_bowl: '🍱', us_pad_thai: '🍜', us_sushi_roll: '🍣',
  us_ramen_pho: '🍜', us_curry_asian: '🍛',
  us_eggs_bacon: '🍳', us_pancakes_waffles: '🥞', us_breakfast_sandwich: '🥪', us_breakfast_burrito: '🌯',
  us_oatmeal_bowl: '🥣', us_avocado_toast: '🥑', us_biscuits_gravy: '🫓',
};
