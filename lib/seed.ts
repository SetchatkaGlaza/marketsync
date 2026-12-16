// Демо-данные: каталог NORDA, остатки, пул кодов маркировки и история заказов за 30 дней.
import { randomUUID } from 'node:crypto'
import { catalog, CITIES } from './catalog'
import { demoCode } from './datamatrix'
import type { DB } from './db'
import { hash01, simNumber } from './connectors/sim'
import { CHANNELS, type Channel, type Service, type SyncKind } from './types'
import type { CallLog } from './http'

/** Псевдослучайный генератор с зерном — демо одинаковое при каждом пересоздании */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const SHARE: Record<Channel, number> = { ozon: 0.37, wb: 0.43, ym: 0.2 }
/** Профиль заказов по часам (МСК): ночью мало, пик вечером */
const HOURS = [0.3, 0.15, 0.1, 0.08, 0.08, 0.15, 0.35, 0.6, 0.85, 1, 1.05, 1.1, 1.15, 1.1, 1.05, 1.05, 1.1, 1.2, 1.35, 1.5, 1.6, 1.45, 1.1, 0.65]

export function seedDemo(db: DB, now = Date.now()) {
  const r = rng(20261216)
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]
  const items = catalog()

  db.transaction(() => {
    const insP = db.prepare(
      `INSERT INTO products(sku, model, name, category, size, image, gtin, price, cost, marked, ms_id, ozon_product_id, wb_chrt_id, wb_barcode, ym_sku)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    const insS = db.prepare('INSERT INTO ms_stock(product_id, quantity, reserve, updated_at) VALUES(?,?,0,?)')
    const insC = db.prepare(`INSERT OR IGNORE INTO codes(cis, full, gtin, product_id, status, order_id, item_id, updated_at, chz_status) VALUES(?,?,?,?,?,?,?,?,?)`)
    let codeSeed = 1
    const ids: number[] = []
    for (const it of items) {
      const res = insP.run(
        it.sku,
        it.model,
        it.name,
        it.category,
        it.size,
        it.image,
        it.gtin,
        it.price,
        it.cost,
        it.marked ? 1 : 0,
        randomUUID(),
        String(Math.floor(1.4e9 + r() * 4e8)),
        String(Math.floor(3.1e8 + r() * 6e8)),
        it.gtin.slice(1),
        it.sku,
      )
      const pid = Number(res.lastInsertRowid)
      ids.push(pid)
      // остатки: у большинства 6–40, у пары позиций почти закончились — чтобы было что показать
      const qty = r() < 0.12 ? Math.floor(r() * 3) : 6 + Math.floor(r() * 34)
      insS.run(pid, qty, now)
      if (it.marked) {
        for (let i = 0; i < qty + 2; i++) {
          const full = demoCode(it.gtin, codeSeed++)
          insC.run(full.slice(0, 31), full, it.gtin, pid, 'free', null, null, now, 'INTRODUCED')
        }
        // один «проблемный» код на модель: уже выведен из оборота — его отклонит проверка ГИС МТ
        if (it.size === items.find((x) => x.model === it.model)?.size) {
          const full = demoCode(it.gtin, 900000 + codeSeed++)
          insC.run(full.slice(0, 31), full, it.gtin, pid, 'free', null, null, now, 'RETIRED')
        }
      }
    }

    // история заказов
    const insO = db.prepare('INSERT INTO orders(channel, ext_id, number, status, created_at, updated_at, city, total, ms_id, ms_synced_at, marking) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    const insI = db.prepare('INSERT INTO order_items(order_id, product_id, sku, ext_item_id, qty, price) VALUES(?,?,?,?,?,?)')
    const insL = db.prepare('INSERT INTO order_log(order_id, ts, service, text, ok) VALUES(?,?,?,?,1)')
    const weights = items.map((x) => x.weight)
    const wsum = weights.reduce((a, b) => a + b, 0)
    const pickItem = () => {
      let x = r() * wsum
      for (let i = 0; i < items.length; i++) {
        x -= weights[i]
        if (x <= 0) return i
      }
      return items.length - 1
    }
    const dayStart = new Date(now)
    dayStart.setHours(0, 0, 0, 0)
    const used = new Set<string>()
    for (let d = 29; d >= 0; d--) {
      const base = dayStart.getTime() - d * 864e5
      const dow = new Date(base).getDay()
      const trend = 0.75 + (0.45 * (29 - d)) / 29
      const weekend = dow === 0 || dow === 6 ? 1.18 : 1
      const total = Math.round((140 + r() * 30) * trend * weekend)
      for (let k = 0; k < total; k++) {
        let hour = 0
        let x = r() * HOURS.reduce((a, b) => a + b, 0)
        for (let h = 0; h < 24; h++) {
          x -= HOURS[h]
          if (x <= 0) {
            hour = h
            break
          }
        }
        const ts = base + hour * 36e5 + Math.floor(r() * 36e5)
        if (ts > now - 90_000) continue
        const ch: Channel = r() < SHARE.ozon ? 'ozon' : r() < SHARE.wb / (1 - SHARE.ozon) ? 'wb' : 'ym'
        const lines = ch === 'wb' ? 1 : r() < 0.74 ? 1 : 2
        const chosen = new Set<number>()
        for (let j = 0; j < lines; j++) chosen.add(pickItem())
        const lineItems = [...chosen].map((i) => ({ i, qty: ch !== 'wb' && r() < 0.1 ? 2 : 1, price: Math.round((items[i].price * (0.86 + r() * 0.14)) / 10) * 10 }))
        const sum = lineItems.reduce((s, l) => s + l.qty * l.price, 0)
        const ageMin = (now - ts) / 60000
        // статус по возрасту: давние доставлены, свежие — в работе
        let status: string
        if (r() < 0.06 && ageMin > 30) status = 'cancelled'
        else if (ageMin > 60 * 30) status = 'delivered'
        else if (ageMin > 60 * 5) status = r() < 0.6 ? 'shipped' : 'delivered'
        else if (ageMin > 40) status = 'ready'
        else if (ageMin > 6) status = 'assembly'
        else status = 'reserved'
        const marked = lineItems.some((l) => items[l.i].marked)
        let marking = marked ? 'sent' : 'none'
        if (marked && status === 'assembly') marking = r() < 0.5 ? 'waiting' : 'sent'
        if (marked && status === 'reserved') marking = 'waiting'
        let number = simNumber(ch)
        while (used.has(`${ch}:${number}`)) number = simNumber(ch)
        used.add(`${ch}:${number}`)
        const o = insO.run(ch, number, number, status, ts, Math.min(now - 5000, ts + Math.floor(r() * 36e5)), pick(CITIES), sum, randomUUID(), ts + 4000, marking)
        const oid = Number(o.lastInsertRowid)
        insL.run(oid, ts, ch, `Заказ получен: ${lineItems.length} поз.`)
        insL.run(oid, ts + 4000, 'ms', 'Создан заказ покупателя в МойСклад, товар в резерве')
        for (const l of lineItems) {
          const it = items[l.i]
          const pid = ids[l.i]
          const res = insI.run(oid, pid, ch === 'ym' ? it.sku : it.sku, ch === 'wb' ? number : String(1e8 + l.i), l.qty, l.price)
          const itemId = Number(res.lastInsertRowid)
          if (it.marked && marking === 'sent') {
            for (let q = 0; q < l.qty; q++) {
              const full = demoCode(it.gtin, 500000 + codeSeed++)
              insC.run(full.slice(0, 31), full, it.gtin, pid, status === 'delivered' ? 'sold' : status === 'cancelled' ? 'free' : 'sent', status === 'cancelled' ? null : oid, status === 'cancelled' ? null : itemId, ts, 'INTRODUCED')
            }
          }
          // активные заказы держат резерв в МойСклад
          if (['reserved', 'assembly', 'ready'].includes(status)) db.prepare('UPDATE ms_stock SET reserve = reserve + ? WHERE product_id = ?').run(l.qty, pid)
        }
        if (status === 'delivered' || status === 'shipped') insL.run(oid, ts + 3 * 36e5, ch, 'Передан в доставку')
        if (status === 'cancelled') insL.run(oid, ts + 20 * 6e4, ch, 'Заказ отменён на площадке')
      }
    }
    // очередь сборщика: несколько свежих заказов ждут сканирования кодов (экран «Маркировка» не пустой с первой минуты)
    const markedIdx = items.map((x, i) => (x.marked ? i : -1)).filter((i) => i >= 0)
    for (let k = 0; k < 5; k++) {
      const ch: Channel = (['wb', 'ozon', 'ym', 'wb', 'ozon'] as Channel[])[k]
      let number = simNumber(ch)
      // симулятор-сборщик оставляет человеку заказы с hash > 0.5 — берём такие номера
      while (used.has(`${ch}:${number}`) || hash01(`${number}:scan`) <= 0.5) number = simNumber(ch)
      used.add(`${ch}:${number}`)
      const ts = now - (3 + k * 3) * 60_000
      const i = markedIdx[Math.floor(r() * markedIdx.length)]
      const qty = ch !== 'wb' && k === 1 ? 2 : 1
      const price = Math.round((items[i].price * 0.93) / 10) * 10
      const o = insO.run(ch, number, number, 'assembly', ts, ts + 60_000, pick(CITIES), price * qty, randomUUID(), ts + 4000, 'waiting')
      const oid = Number(o.lastInsertRowid)
      insL.run(oid, ts, ch, 'Заказ получен: 1 поз.')
      insL.run(oid, ts + 4000, 'ms', 'Создан заказ покупателя в МойСклад, товар в резерве')
      insI.run(oid, ids[i], items[i].sku, ch === 'wb' ? number : String(1e8 + i), qty, price)
      db.prepare('UPDATE ms_stock SET reserve = reserve + ? WHERE product_id = ?').run(qty, ids[i])
    }

    // резерв не может превышать остаток: досыпаем товар, если история «съела» больше
    db.prepare('UPDATE ms_stock SET quantity = reserve + 2 WHERE reserve > quantity').run()

    // текущие остатки площадок = расчёт по правилам (как будто прошлый цикл уже прошёл)
    const free = db.prepare('SELECT product_id, quantity - reserve AS free FROM ms_stock').all() as { product_id: number; free: number }[]
    const insCS = db.prepare('INSERT INTO channel_stock(product_id, channel, qty, pushed_at) VALUES(?,?,?,?)')
    const buf: Record<Channel, number> = { ozon: 1, wb: 1, ym: 0 }
    for (const f of free) for (const ch of CHANNELS) insCS.run(f.product_id, ch, Math.max(0, f.free < 1 ? 0 : f.free - buf[ch]), now - 60_000)

    // лента: последние события из истории
    const recent = db.prepare(`SELECT id, channel, number, total, city, created_at FROM orders ORDER BY created_at DESC LIMIT 14`).all() as {
      id: number
      channel: Channel
      number: string
      total: number
      city: string
      created_at: number
    }[]
    const insE = db.prepare('INSERT INTO events(ts, type, service, title, body, order_id) VALUES(?,?,?,?,?,?)')
    for (const o of recent.reverse()) {
      const first = db.prepare('SELECT p.name FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = ? LIMIT 1').get(o.id) as { name: string }
      insE.run(o.created_at, 'order', o.channel, `Новый заказ · ${o.total.toLocaleString('ru-RU').replace(/\u00a0/g, '\u202f')}\u00a0₽`, `${first.name} · ${o.city}`, o.id)
    }
    // журнал обменов за прошедшие сутки — чтобы полосы «здоровья» и журнал API не были пустыми
    const insR = db.prepare('INSERT INTO sync_runs(kind, service, started_at, duration_ms, ok, items, calls, error) VALUES(?,?,?,?,?,?,?,?)')
    const plan: [SyncKind, Service, string, string][] = [
      ['orders', 'ozon', 'POST', '/v3/posting/fbs/unfulfilled/list'],
      ['stock_push', 'ozon', 'POST', '/v2/products/stocks'],
      ['orders', 'wb', 'GET', '/api/v3/orders/new'],
      ['stock_push', 'wb', 'PUT', '/api/v3/stocks/1234567'],
      ['orders', 'ym', 'GET', '/v2/campaigns/24518301/orders'],
      ['stock_push', 'ym', 'PUT', '/v2/campaigns/24518301/offers/stocks'],
      ['stock_pull', 'ms', 'GET', '/report/stock/all/current'],
      ['ms_orders', 'ms', 'POST', '/entity/customerorder'],
      ['marking', 'chz', 'POST', '/cises/info'],
    ]
    for (let t = now - 864e5 + 60_000; t < now - 5 * 60_000; t += 20 * 60_000) {
      plan.forEach(([kind, service, method, path], k) => {
        if (kind === 'marking' && r() < 0.5) return
        const at = t + k * 9000
        const dur = Math.round(70 + r() * (service === 'ms' ? 420 : 260))
        // редкие сбои: ЯМ отвечал 420 около 14 часов назад, WB — один 429 с повтором
        const hoursAgo = (now - at) / 36e5
        const fail = service === 'ym' && hoursAgo > 13.6 && hoursAgo < 14.1 && kind === 'orders'
        const limited = service === 'wb' && kind === 'stock_push' && r() < 0.05
        const calls: CallLog[] = limited
          ? [
              { service, method, path, status: 429, ms: 40, ok: false, at: 0, error: 'Too Many Requests' },
              { service, method, path, status: 204, ms: dur, ok: true, at: 1040 },
            ]
          : [{ service, method, path, status: fail ? 420 : method === 'PUT' && service === 'wb' ? 204 : 200, ms: dur, ok: !fail, at: 0, error: fail ? 'Enhance Your Calm' : undefined }]
        const total = limited ? 1040 + dur : dur
        insR.run(kind, service, at, total, fail ? 0 : 1, fail ? 0 : Math.floor(r() * 4), JSON.stringify(calls), fail ? 'HTTP 420: превышен лимит запросов, повтор не удался' : null)
      })
    }

    db.prepare(`INSERT INTO settings(key, value) VALUES('seeded_at', ?)`).run(JSON.stringify(now))
  })()
}

/** Очистить все данные, кроме настроек (для кнопки «Сбросить демо») */
export function clearData(db: DB) {
  db.transaction(() => {
    for (const t of ['events', 'sync_runs', 'order_log', 'codes', 'order_items', 'orders', 'channel_stock', 'ms_stock', 'products']) db.prepare(`DELETE FROM ${t}`).run()
    db.prepare(`DELETE FROM settings WHERE key LIKE 'sim.%' OR key IN ('seeded_at','last_tick')`).run()
  })()
}
