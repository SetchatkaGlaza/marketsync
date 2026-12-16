"""
Рендер обложек Kwork, OG-картинки и слайда Lighthouse из docs/cover/src/*.html.

Запуск (из корня проекта, после shoot.py):
  python docs/tools/render_covers.py <папка_с_сырыми_снимками>
"""
import os
import sys
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

RAW = Path(sys.argv[1])
SRC = Path('docs/cover/src')
OUT = Path('docs/cover')

# снимки, которые используют обложки (уменьшаем, чтобы не раздувать репозиторий)
for n in ['d_overview', 'd_marking_scan', 'd_stock', 'm_orders', 'm_marking', 'm_stock']:
    im = Image.open(RAW / f'{n}.png').convert('RGB')
    w = 1440 if n.startswith('d_') else 600
    im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(SRC / f'{n}.png', optimize=True)

COVERS = {'cover1': 'cover_1_overview', 'cover2': 'cover_2_marking', 'cover3': 'cover_3_stock'}
with sync_playwright() as pw:
    chrome = os.environ.get('CHROME_PATH')  # необязательно: свой Chromium
    b = pw.chromium.launch(executable_path=chrome, args=['--no-sandbox']) if chrome else pw.chromium.launch()
    def render(html, size, out):
        p = b.new_page(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=2)
        p.goto((SRC / f'{html}.html').resolve().as_uri())
        p.evaluate('document.fonts.ready')
        p.wait_for_timeout(400)
        p.screenshot(path=str(out))
        p.close()
        im = Image.open(out).convert('RGB').resize(size, Image.LANCZOS)
        im.save(out, optimize=True)
        return im
    for html, name in COVERS.items():
        im = render(html, (1200, 800), OUT / f'{name}.png')
        im.resize((660, 440), Image.LANCZOS).save(OUT / f'{name}_660.jpg', quality=90)
    render('og', (1200, 630), Path('public/og.png'))
    # слайд Lighthouse кладём к сырым снимкам — compose_screens.py возьмёт его как x_lighthouse
    p = b.new_page(viewport={'width': 1280, 'height': 800}, device_scale_factor=2)
    p.goto((SRC / 'lighthouse.html').resolve().as_uri())
    p.evaluate('document.fonts.ready')
    p.wait_for_timeout(400)
    p.screenshot(path=str(RAW / 'x_lighthouse.png'))
    b.close()
print('ok')
