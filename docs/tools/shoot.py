"""
Сырые снимки MarketSync через Playwright (сервер на http://localhost:3000, демо-режим).
Запуск: python shoot.py <папка_вывода>
Переменные: BASE_URL (по умолчанию http://localhost:3000), CHROME_PATH, MS_DB (путь к marketsync.sqlite для выбора заказа в карточке).
"""
import os, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get('BASE_URL', 'http://localhost:3000')
CHROME = os.environ.get('CHROME_PATH')  # необязательно: путь к своему Chromium


def login(ctx):
    p = ctx.new_page()
    p.goto(BASE + '/login')
    p.fill('input[name=user]', 'admin')
    p.fill('input[name=password]', 'demo12345')
    p.click('form button:has-text("Войти")')
    p.wait_for_url('**/app', timeout=20000)
    p.close()


def shot(page, url, name, wait=2.5, full=False, before=None):
    page.goto(BASE + url, timeout=30000)
    page.wait_for_load_state('load')
    time.sleep(wait)
    if before:
        before(page)
    page.screenshot(path=str(OUT / f'{name}.png'), full_page=full)
    print('ok', name)


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox']) if CHROME else pw.chromium.launch()
    for theme in ('dark', 'light'):
        ctx = b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=2, locale='ru-RU', timezone_id='Europe/Moscow')
        ctx.add_init_script(f"localStorage.setItem('theme', '{theme}')")
        login(ctx)
        p = ctx.new_page()
        t = theme[0]
        if theme == 'dark':
            shot(p, '/', f'{t}_landing', 3)
            def scroll_all(pg):
                for _ in range(14):
                    pg.mouse.wheel(0, 700)
                    time.sleep(.35)
                pg.evaluate('window.scrollTo(0,0)')
                time.sleep(.8)
            shot(p, '/', f'{t}_landing_full', 2, full=True, before=scroll_all)
            shot(p, '/app', f'{t}_overview', 4)
            shot(p, '/app/orders', f'{t}_orders', 2.5)
            # карточка заказа: свежий заказ с маркировкой (база демо-сервера — DATA_DIR=/tmp/msprod)
            import sqlite3
            con = sqlite3.connect(os.environ.get('MS_DB', '/tmp/msprod/marketsync.sqlite'))
            row = con.execute("SELECT o.id FROM orders o WHERE o.marking IN ('sent','ready','partial') AND o.status NOT IN ('cancelled','delivered') ORDER BY o.created_at DESC LIMIT 1").fetchone()
            con.close()
            if row:
                shot(p, f'/app/orders?open={row[0]}', f'{t}_order_drawer', 3)
            shot(p, '/app/stock', f'{t}_stock', 2.5)
            shot(p, '/app/marking', f'{t}_marking', 2.5)
            def set_auto(on):
                import json, sqlite3
                con = sqlite3.connect(os.environ.get('MS_DB', '/tmp/msprod/marketsync.sqlite'))
                row = con.execute("SELECT value FROM settings WHERE key = 'sync'").fetchone()
                cur = json.loads(row[0]) if row else {}
                cur['autoMarking'] = on
                con.execute("INSERT INTO settings(key, value) VALUES('sync', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (json.dumps(cur),))
                con.commit(); con.close()

            def demo_scan(pg):
                set_auto(False)
                two = pg.locator('.mq__order', has_text='0/2')
                if two.count():
                    two.first.click()
                    time.sleep(1.2)
                pg.get_by_role('button', name='Демо-скан').click()
                time.sleep(1.4)
            shot(p, '/app/marking', f'{t}_marking_scan', 2.0, before=demo_scan)
            set_auto(True)
            shot(p, '/app/sync', f'{t}_sync', 2.5, before=lambda pg: (pg.locator('.run__head').nth(3).click(), time.sleep(.8)))
            shot(p, '/app/settings', f'{t}_settings', 2)
        else:
            shot(p, '/', f'{t}_landing', 3)
            shot(p, '/app', f'{t}_overview', 4)
            shot(p, '/app/orders', f'{t}_orders', 2.5)
            shot(p, '/app/marking', f'{t}_marking', 2.5)
            shot(p, '/app/stock', f'{t}_stock', 2.5)
        ctx.close()
    # телефон
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True, locale='ru-RU', timezone_id='Europe/Moscow')
    ctx.add_init_script("localStorage.setItem('theme', 'dark')")
    login(ctx)
    p = ctx.new_page()
    shot(p, '/', 'm_landing', 3)
    shot(p, '/app', 'm_overview', 4)
    shot(p, '/app/orders', 'm_orders', 2.5)
    shot(p, '/app/marking', 'm_marking', 2.5)
    shot(p, '/app/stock', 'm_stock', 2.5)
    shot(p, '/app/sync', 'm_sync', 2.5)
    ctx.close()
    b.close()
