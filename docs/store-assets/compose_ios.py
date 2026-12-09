#!/usr/bin/env python3
"""App Store のスクリーンショットを合成する (緑の地 + 白い見出し + iPhone の枠)。

入力は iPhone 17 Pro Max シミュレーターの生スクショ (1320×2868、`simctl io screenshot --mask=black`)。
出力は 6.9インチ (1320×2868 の png / jpg) と 6.1・6.3インチ (1206×2622 の jpg)。どちらもアルファ無し。
型 (色・枠の寸法・見出しの位置) は 2026-10-27 に提出した画像から測ったもの。

    python3 docs/store-assets/compose_ios.py <生スクショのフォルダ> <出力フォルダ> [ja|en]

英語の見出しは Lato Bold (expo/node_modules の @expo-google-fonts/lato)。
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

SIZE = (1320, 2868)
SMALL = (1206, 2622)
BACKGROUND = (64, 92, 83)
FRAME_EDGE = (95, 97, 97)
FRAME = (13, 13, 13)
SCREEN_X, SCREEN_Y = 95, 720
SCREEN_WIDTH = SIZE[0] - SCREEN_X * 2
SCREEN_RADIUS = 160
BEZEL = 26
EDGE = 4
LATO = Path(__file__).resolve().parents[2] / "expo/node_modules/@expo-google-fonts/lato/700Bold/Lato_700Bold.ttf"
FONTS = {
    "ja": ("/System/Library/Fonts/ヒラギノ角ゴシック W7.ttc", 108),
    "en": (str(LATO), 123),
}
LINE_CENTERS = (296, 452)
SCALE = 4  # 角の丸みをなめらかにするための拡大率

# 出力名 → (生スクショ, 見出し)。生スクショ名は言語で共通
RAW = {"1-quicklog": "01-home.png", "2-detail": "02-detail.png", "3-trends": "05-stats-meal.png"}
HEADLINES = {
    "ja": {
        "1-quicklog": ("9つのボタンで、", "ざっくり記録。"),
        "2-detail": ("急ぐときはタップ、", "くわしくは長押し。"),
        "3-trends": ("食べ方の傾向が、", "ひと目でわかる。"),
    },
    "en": {
        "1-quicklog": ("Nine buttons.", "Log it roughly."),
        "2-detail": ("Tap when rushed.", "Hold for detail."),
        "3-trends": ("See your eating", "trends at a glance."),
    },
}


def rounded(draw, box, radius, fill):
    draw.rounded_rectangle([v * SCALE for v in box], radius=radius * SCALE, fill=fill)


def compose(raw: Path, headline, lang: str) -> Image.Image:
    big = Image.new("RGB", (SIZE[0] * SCALE, SIZE[1] * SCALE), BACKGROUND)
    draw = ImageDraw.Draw(big)
    # 枠 (下端は画面の外へ抜ける)
    for grow, color in ((BEZEL, FRAME_EDGE), (BEZEL - EDGE, FRAME)):
        rounded(draw, (SCREEN_X - grow, SCREEN_Y - grow, SIZE[0] - SCREEN_X + grow, SIZE[1] + 400), SCREEN_RADIUS + grow, color)
    canvas = big.resize(SIZE, Image.LANCZOS)

    screen = Image.open(raw).convert("RGB")
    height = round(screen.height * SCREEN_WIDTH / screen.width)
    screen = screen.resize((SCREEN_WIDTH, height), Image.LANCZOS)
    mask = Image.new("L", (SCREEN_WIDTH * SCALE, height * SCALE), 0)
    rounded(ImageDraw.Draw(mask), (0, 0, SCREEN_WIDTH, height), SCREEN_RADIUS, 255)
    canvas.paste(screen, (SCREEN_X, SCREEN_Y), mask.resize((SCREEN_WIDTH, height), Image.LANCZOS))

    draw = ImageDraw.Draw(canvas)
    path, size = FONTS[lang]
    font = ImageFont.truetype(path, size)
    for line, y in zip(headline, LINE_CENTERS):
        # 句読点の右の空きで中央がずれて見えるぶんを、半分だけ戻す
        shift = size // 4 if line[-1] in "、。" else 0
        draw.text((SIZE[0] // 2 + shift, y), line, font=font, fill=(255, 255, 255), anchor="mm")
    return canvas


def main() -> None:
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    source, out = Path(sys.argv[1]), Path(sys.argv[2])
    lang = sys.argv[3] if len(sys.argv) == 4 else "ja"
    out.mkdir(parents=True, exist_ok=True)
    for name, headline in HEADLINES[lang].items():
        image = compose(source / RAW[name], headline, lang)
        image.save(out / f"{name}.png")
        image.save(out / f"{name}.jpg", quality=94)
        image.resize(SMALL, Image.LANCZOS).save(out / f"{name}-6.1.jpg", quality=94)
        print(name)


if __name__ == "__main__":
    main()
