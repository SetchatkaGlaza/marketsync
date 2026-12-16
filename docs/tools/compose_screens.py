"""
Сборка скриншотов MarketSync для README и Kwork из «сырых» снимков Playwright (docs/tools/shoot.py).

Десктоп: снимок 1440×900 @2x → 1280×800 + плашка с логотипом студии в правом нижнем углу.
Тёмная / светлая тема: один экран, разрезанный по диагонали.
Телефон: три экрана 390×844 в рамках на тёмном «космическом» фоне.

Запуск:  python compose_screens.py <папка_с_сырыми_снимками> <логотип_белый.png> <папка_вывода>
"""
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

RAW, LOGO, OUT = (Path(a) for a in sys.argv[1:4])
W, H = 1280, 800

DESKTOP = {
    '01_landing': 'd_landing',
    '02_overview': 'd_overview',
    '03_order': 'd_order_drawer',
    '04_marking': 'd_marking_scan',
    '05_stock': 'd_stock',
    '06_sync': 'd_sync',
    '07_settings': 'd_settings',
    '10_lighthouse': 'x_lighthouse',  # слайд из docs/cover/src/lighthouse.html
}
SPLIT = {'08_light': ('d_overview', 'l_overview')}
PHONES = {'09_mobile': ('m_overview', 'm_orders', 'm_marking')}


def badge(img):
    """Логотип студии на тёмной «стеклянной» плашке."""
    logo = Image.open(LOGO).convert('RGBA')
    lw = 96
    logo = logo.resize((lw, round(logo.height * lw / logo.width)), Image.LANCZOS)
    pad = 10
    bw, bh = lw + pad * 2, logo.height + pad * 2
    x, y = img.width - bw - 14, img.height - bh - 14
    sh = Image.new('RGBA', img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((x, y + 4, x + bw, y + bh + 4), 12, fill=(0, 0, 0, 120))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(8)))
    box = Image.new('RGBA', img.size, (0, 0, 0, 0))
    ImageDraw.Draw(box).rounded_rectangle((x, y, x + bw, y + bh), 12, fill=(12, 14, 22, 225), outline=(255, 255, 255, 38), width=1)
    img.alpha_composite(box)
    img.alpha_composite(logo, (x + pad, y + pad))
    return img


def cosmos(w=W, h=H, seed=7):
    """Тёмный фон с цветными туманностями и звёздами — как на лендинге."""
    bg = Image.new('RGBA', (w, h), (6, 7, 11, 255))
    glow = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    for cx, cy, r, col in [(0.12, 0.1, 420, (124, 58, 237, 120)), (0.92, 0.2, 380, (6, 182, 212, 90)), (0.6, 1.05, 460, (16, 185, 129, 70))]:
        d.ellipse((cx * w - r, cy * h - r, cx * w + r, cy * h + r), fill=col)
    bg.alpha_composite(glow.filter(ImageFilter.GaussianBlur(140)))
    rnd = random.Random(seed)
    st = ImageDraw.Draw(bg)
    for _ in range(170):
        x, y, a = rnd.random() * w, rnd.random() * h, rnd.randint(40, 170)
        s = rnd.choice((0.6, 0.8, 1.1, 1.5))
        st.ellipse((x - s, y - s, x + s, y + s), fill=(255, 255, 255, a))
    return bg


def desktop(name):
    return Image.open(RAW / f'{name}.png').convert('RGBA').resize((W, H), Image.LANCZOS)


def split(dark, light):
    a, b = desktop(dark), desktop(light)
    mask = Image.new('L', (W, H), 0)
    # диагональ: слева тёмная тема, справа светлая
    ImageDraw.Draw(mask).polygon([(W * 0.56, 0), (W, 0), (W, H), (W * 0.40, H)], fill=255)
    a.paste(b, (0, 0), mask)
    line = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(line).line([(W * 0.56, 0), (W * 0.40, H)], fill=(167, 139, 250, 255), width=3)
    a.alpha_composite(line.filter(ImageFilter.GaussianBlur(1)))
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).line([(W * 0.56, 0), (W * 0.40, H)], fill=(139, 92, 246, 200), width=18)
    a.alpha_composite(glow.filter(ImageFilter.GaussianBlur(12)))
    return a


def phones(names):
    img = cosmos(seed=11)
    pw, ph, gap, bez, r = 318, 688, 58, 7, 40
    x0 = (W - (pw * 3 + gap * 2)) // 2 - 50  # левее центра: справа плашка с логотипом
    y0 = (H - ph) // 2
    for i, n in enumerate(names):
        x = x0 + i * (pw + gap)
        yy = y0 + (0 if i == 1 else 18)
        sh = Image.new('RGBA', img.size, (0, 0, 0, 0))
        ImageDraw.Draw(sh).rounded_rectangle((x - bez, yy - bez + 18, x + pw + bez, yy + ph + bez + 18), r + bez, fill=(0, 0, 0, 170))
        img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(22)))
        halo = Image.new('RGBA', img.size, (0, 0, 0, 0))
        ImageDraw.Draw(halo).rounded_rectangle((x - bez, yy - bez, x + pw + bez, yy + ph + bez), r + bez, outline=(139, 92, 246, 140), width=3)
        img.alpha_composite(halo.filter(ImageFilter.GaussianBlur(10)))
        fr = Image.new('RGBA', img.size, (0, 0, 0, 0))
        ImageDraw.Draw(fr).rounded_rectangle((x - bez, yy - bez, x + pw + bez, yy + ph + bez), r + bez, fill=(22, 24, 34, 255), outline=(255, 255, 255, 40), width=1)
        img.alpha_composite(fr)
        scr = Image.open(RAW / f'{n}.png').convert('RGBA')
        scr = scr.resize((pw, round(scr.height * pw / scr.width)), Image.LANCZOS).crop((0, 0, pw, ph))
        mask = Image.new('L', (pw, ph), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, pw - 1, ph - 1), r, fill=255)
        img.paste(scr, (x, yy), mask)
    return img


OUT.mkdir(parents=True, exist_ok=True)
n = 0
for out, raw in DESKTOP.items():
    if not (RAW / f'{raw}.png').exists():
        print('пропуск', out, '— нет', raw)
        continue
    badge(desktop(raw)).convert('RGB').save(OUT / f'{out}.png', optimize=True)
    n += 1
for out, (a, b) in SPLIT.items():
    badge(split(a, b)).convert('RGB').save(OUT / f'{out}.png', optimize=True)
    n += 1
for out, names in PHONES.items():
    badge(phones(names)).convert('RGB').save(OUT / f'{out}.png', optimize=True)
    n += 1
print('ok', n)
