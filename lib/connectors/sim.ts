// Демо-симулятор: ведёт себя как настоящие площадки, МойСклад и ГИС МТ, но живёт в той же базе.
// Включается для каждой службы, у которой не заполнены ключи (и DEMO_MODE != 0).
// Пишет в журнал вызовов те же пути API, что и настоящие коннекторы, — диаграмма запросов выглядит как в бою.
import { randomUUID } from 'node:crypto'
import { CITIES } from '../catalog'
import type { DB } from '../db'
import { ApiError, pause, type Ctx } from '../http'
import { getSetting, setSetting } from '../settings'
import type { Channel, Service } from '../types'
import type { ChzConnector, CisInfo, ExtOrder, ExtStatus, MarketplaceConnector, MarkingItem, MoySkladConnector, MsPosition, StockItem, StockResult } from './types'

/** Детерминированное «случайное» число 0..1 от строки — сроки переходов не прыгают между опросами */
export function hash01(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return ((h >>> 0) % 100000) / 100000
}

const rand = (a: number, b: number) => a + Math.random() * (b - a)

async function fake(ctx: Ctx | undefined, service: Service, method: string, path: string, opts: { min?: number; max?: number; status?: number; error?: string } = {}) {
  const t0 = Date.now()
  await pause(rand(opts.min ?? 50, opts.max ?? 220))
  const status = opts.status ?? 200
  ctx?.calls.push({ service, method, path, status, ms: Date.now() - t0, ok: status < 400, at: t0 - (ctx?.startedAt ?? t0), error: opts.error })
}

const PATHS: Record<Channel, { orders: [string, string]; stocks: [string, string]; marking: [string, string][] }> = {
  ozon: {
    orders: ['POST', '/v3/posting/fbs/list'],
    stocks: ['POST', '/v2/products/stocks'],
    marking: [
      ['POST', '/v6/fbs/posting/product/exemplar/create-or-get'],
      ['POST', '/v6/fbs/posting/product/exemplar/set'],
      ['POST', '/v5/fbs/posting/product/exemplar/status'],
    ],
  },
  wb: {
    orders: ['GET', '/api/v3/orders/new'],
    stocks: ['PUT', '/api/v3/stocks/1180042'],
    marking: [['PUT', '/api/v3/orders/{id}/meta/sgtin']],
  },
  ym: {
    orders: ['GET', '/v2/campaigns/24518301/orders'],
    stocks: ['PUT', '/v2/campaigns/24518301/offers/stocks'],
    marking: [['PUT', '/v2/campaigns/24518301/orders/{id}/identifiers']],
  },
}

/** Заказов в минуту на каждой площадке в демо */
export const SIM_RATE: Record<Channel, number> = { ozon: 0.45, wb: 0.5, ym: 0.25 }

function poisson(lambda: number): number {
  let k = 0
  let p = Math.exp(-lambda)
  let s = p
  const u = Math.random()
  while (u > s && k < 10) {
    k++
    p *= lambda / k
    s += p
  }
  return k
}

export function simNumber(ch: Channel): string {
  const d = (n: number) => String(Math.floor(Math.random() * 10 ** n)).padStart(n, '0')
  if (ch === 'ozon') return `${d(8)}-${d(4)}-1`
  if (ch === 'wb') return `3${d(9)}`
  return `5${d(8)}`
}

interface LocalOrder {
  id: number
  ext_id: string
  number: string
  status: string
  marking: string
  created_at: number
  updated_at: number
  city: string | null
}

export class SimMarketplace implements MarketplaceConnector {
  live = false
  constructor(
    public channel: Channel,
    private db: DB,
  ) {}

  async ping(ctx?: Ctx) {
    await fake(ctx, this.channel, 'GET', this.channel === 'ym' ? '/v2/campaigns/24518301' : this.channel === 'wb' ? '/api/v3/warehouses' : '/v1/warehouse/list')
    return 'Демо-режим: симулятор площадки'
  }

  private newOrders(): ExtOrder[] {
    const key = `sim.gen.${this.channel}`
    const now = Date.now()
    const last = getSetting<number>(key, 0, this.db)
    setSetting(key, now, this.db)
    if (!last) return []
    const minutes = Math.min(5, (now - last) / 60000)
    const n = Math.min(4, poisson(SIM_RATE[this.channel] * minutes))
    if (!n) return []
    const pool = this.db
      .prepare(
        `SELECT p.sku, p.ym_sku, p.price, p.model, p.ozon_product_id, p.wb_chrt_id, s.quantity - s.reserve AS free
         FROM products p JOIN ms_stock s ON s.product_id = p.id WHERE s.quantity - s.reserve > 0`,
      )
      .all() as { sku: string; ym_sku: string | null; price: number; model: string; ozon_product_id: string | null; wb_chrt_id: string | null; free: number }[]
    if (!pool.length) return []
    const out: ExtOrder[] = []
    for (let i = 0; i < n; i++) {
      const lines = this.channel === 'wb' ? 1 : Math.random() < 0.72 ? 1 : Math.random() < 0.8 ? 2 : 3
      const picked = new Map<string, ExtOrder['items'][number]>()
      for (let j = 0; j < lines; j++) {
        const p = pool[Math.floor(Math.random() * pool.length)]
        if (picked.has(p.sku)) continue
        const qty = this.channel !== 'wb' && p.free > 2 && Math.random() < 0.12 ? 2 : 1
        // площадки дают свою цену со скидкой — немного отличается от прайса
        const price = Math.round((p.price * rand(0.86, 1)) / 10) * 10
        const extItemId = this.channel === 'ozon' ? (p.ozon_product_id ?? p.sku) : this.channel === 'wb' ? '' : String(Math.floor(rand(1e8, 9e8)))
        picked.set(p.sku, { extItemId, sku: this.channel === 'ym' ? (p.ym_sku ?? p.sku) : p.sku, qty, price })
      }
      const number = simNumber(this.channel)
      const items = [...picked.values()].map((it) => (this.channel === 'wb' ? { ...it, extItemId: number } : it))
      out.push({ extId: number, number, createdAt: now - Math.floor(rand(0, 4000)), status: 'new', city: CITIES[Math.floor(Math.random() * CITIES.length)], items })
    }
    return out
  }

  /** Площадка двигает статусы сама: сборка → отгрузка → доставка, иногда покупатель отменяет */
  private changes(): ExtOrder[] {
    const now = Date.now()
    const rows = this.db
      .prepare(`SELECT id, ext_id, number, status, marking, created_at, updated_at, city FROM orders WHERE channel = ? AND status IN ('reserved','assembly','ready','shipped') AND created_at > ?`)
      .all(this.channel, now - 3 * 864e5) as LocalOrder[]
    const out: ExtOrder[] = []
    for (const o of rows) {
      const age = (now - o.updated_at) / 1000
      const h = hash01(`${o.ext_id}:${o.status}`)
      let st: ExtStatus | null = null
      if ((o.status === 'reserved' || o.status === 'assembly') && hash01(`${o.ext_id}:cancel`) < 0.045 && age > 25 + h * 60) st = 'cancelled'
      else if (o.status === 'reserved' && age > 12 + h * 25) st = 'processing'
      else if (o.status === 'ready' && age > 25 + h * 50) st = 'shipped'
      else if (o.status === 'shipped' && age > 150 + h * 240) st = 'delivered'
      if (!st) continue
      const items = this.db.prepare('SELECT sku, ext_item_id AS extItemId, qty, price FROM order_items WHERE order_id = ?').all(o.id) as ExtOrder['items']
      out.push({ extId: o.ext_id, number: o.number, createdAt: o.created_at, status: st, city: o.city ?? undefined, items })
    }
    return out
  }

  async fetchOrders(_since: number, ctx?: Ctx): Promise<ExtOrder[]> {
    const [m, p] = PATHS[this.channel].orders
    await fake(ctx, this.channel, m, p, { min: 90, max: 380 })
    return [...this.newOrders(), ...this.changes()]
  }

  async pushStocks(items: StockItem[], ctx?: Ctx): Promise<StockResult> {
    const [m, p] = PATHS[this.channel].stocks
    const size = this.channel === 'ozon' ? 100 : 1000
    for (let i = 0; i < items.length; i += size) {
      // время от времени площадка упирается в лимит — показываем повтор после паузы
      if (Math.random() < 0.06) await fake(ctx, this.channel, m, p, { status: this.channel === 'ym' ? 420 : 429, error: 'Too many requests', min: 20, max: 60 })
      await fake(ctx, this.channel, m, p, { status: this.channel === 'wb' ? 204 : 200, min: 70, max: 260 })
    }
    return { ok: items.map((i) => i.sku), failed: [] }
  }

  async sendMarking(order: { extId: string }, items: MarkingItem[], ctx?: Ctx) {
    for (const [m, p] of PATHS[this.channel].marking) await fake(ctx, this.channel, m, p.replace('{id}', order.extId), { min: 80, max: 300 })
    const bad = items.filter((i) => {
      const row = this.db.prepare('SELECT chz_status FROM codes WHERE cis = ?').get(i.cis) as { chz_status: string | null } | undefined
      return row?.chz_status && row.chz_status !== 'INTRODUCED'
    })
    if (bad.length) throw new ApiError(this.channel, 400, `Площадка отклонила ${bad.length} код(а): код не в обороте`)
  }
}

export class SimMs implements MoySkladConnector {
  live = false
  constructor(private db: DB) {}

  async ping(ctx?: Ctx) {
    await fake(ctx, 'ms', 'GET', '/entity/store/demo')
    return 'Демо-режим: склад «Основной»'
  }

  async freeStock(ctx?: Ctx) {
    await fake(ctx, 'ms', 'GET', '/report/stock/all/current', { min: 120, max: 340 })
    const rows = this.db.prepare('SELECT p.ms_id, s.quantity, s.reserve FROM ms_stock s JOIN products p ON p.id = s.product_id WHERE p.ms_id IS NOT NULL').all() as {
      ms_id: string
      quantity: number
      reserve: number
    }[]
    return new Map(rows.map((r) => [r.ms_id, { quantity: r.quantity, reserve: r.reserve }]))
  }

  private adjust(positions: { msProductId: string; qty: number }[], dq: number, dr: number) {
    const upd = this.db.prepare(
      `UPDATE ms_stock SET quantity = MAX(0, quantity + ? * ?), reserve = MAX(0, reserve + ? * ?), updated_at = ? WHERE product_id = (SELECT id FROM products WHERE ms_id = ?)`,
    )
    for (const p of positions) upd.run(dq, p.qty, dr, p.qty, Date.now(), p.msProductId)
  }

  private positions(msId: string) {
    const row = this.db.prepare('SELECT id FROM orders WHERE ms_id = ?').get(msId) as { id: number } | undefined
    if (!row) return []
    return this.db
      .prepare('SELECT p.ms_id AS msProductId, i.qty FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = ? AND p.ms_id IS NOT NULL')
      .all(row.id) as { msProductId: string; qty: number }[]
  }

  async createOrder(o: { externalCode: string; name: string; positions: MsPosition[] }, ctx?: Ctx) {
    await fake(ctx, 'ms', 'GET', '/entity/customerorder', { min: 60, max: 160 })
    await fake(ctx, 'ms', 'POST', '/entity/customerorder', { min: 140, max: 420 })
    this.adjust(o.positions, 0, 1)
    return { id: randomUUID(), created: true }
  }

  async cancelOrder(msId: string, ctx?: Ctx) {
    await fake(ctx, 'ms', 'GET', `/entity/customerorder/${msId.slice(0, 8)}…/positions`)
    await fake(ctx, 'ms', 'PUT', `/entity/customerorder/${msId.slice(0, 8)}…`)
    this.adjust(this.positions(msId), 0, -1)
  }

  async shipOrder(msId: string, ctx?: Ctx) {
    await fake(ctx, 'ms', 'PUT', '/entity/demand/new')
    await fake(ctx, 'ms', 'POST', '/entity/demand', { min: 150, max: 380 })
    this.adjust(this.positions(msId), -1, -1)
  }

  async matchProducts(skus: string[], ctx?: Ctx) {
    await fake(ctx, 'ms', 'GET', '/entity/product')
    const rows = this.db.prepare(`SELECT sku, ms_id FROM products WHERE ms_id IS NOT NULL`).all() as { sku: string; ms_id: string }[]
    const want = new Set(skus)
    return new Map(rows.filter((r) => want.has(r.sku)).map((r) => [r.sku, r.ms_id]))
  }
}

export class SimChz implements ChzConnector {
  live = false
  constructor(private db: DB) {}

  async ping(ctx?: Ctx) {
    await fake(ctx, 'chz', 'POST', '/cises/info')
    return 'Демо-режим: проверка кодов по базе'
  }

  async checkCodes(cis: string[], ctx?: Ctx): Promise<CisInfo[]> {
    await fake(ctx, 'chz', 'POST', '/cises/info', { min: 120, max: 420 })
    return cis.map((c) => {
      const row = this.db.prepare('SELECT chz_status FROM codes WHERE cis = ?').get(c) as { chz_status: string | null } | undefined
      if (row) return { cis: c, status: row.chz_status ?? 'INTRODUCED', ownerInn: '3525000000' }
      // незнакомый код с правильным GTIN нашего товара считаем введённым в оборот — так можно сканировать свои коды в демо
      const known = this.db.prepare('SELECT 1 FROM products WHERE gtin = ?').get(c.slice(2, 16))
      return known ? { cis: c, status: 'INTRODUCED', ownerInn: '3525000000' } : { cis: c, status: 'UNKNOWN', error: 'Код не найден в ГИС МТ' }
    })
  }
}
