// Wildberries Marketplace API (FBS). Документация: https://dev.wildberries.ru/openapi/orders-fbs
// Сборочное задание WB = одна штука товара. Статус приходит отдельным запросом POST /api/v3/orders/status.
// Остатки: PUT /api/v3/stocks/{warehouseId} — 204 без тела; при ошибке 409 со списком отказов.
// Маркировка: PUT /api/v3/orders/{orderId}/meta/sgtin — только для заданий на сборке (confirm), до 24 кодов.
import { request, type Ctx } from '../http'
import { chunk } from '../stock'
import type { Credentials } from '../settings'
import type { ExtOrder, ExtStatus, MarketplaceConnector, MarkingItem, StockItem, StockResult } from './types'

export const WB_BASE = 'https://marketplace-api.wildberries.ru'

export function wbStatus(supplierStatus: string, wbStatus: string): ExtStatus {
  if (supplierStatus === 'cancel' || wbStatus.startsWith('canceled') || wbStatus === 'declined_by_client' || wbStatus === 'defect') return 'cancelled'
  if (wbStatus === 'sold') return 'delivered'
  if (supplierStatus === 'complete' || wbStatus === 'sorted' || wbStatus === 'ready_for_pickup') return 'shipped'
  if (supplierStatus === 'new') return 'new'
  return 'processing'
}

interface WbOrder {
  id: number
  rid: string
  createdAt: string
  article: string
  skus: string[]
  chrtId?: number
  price: number
  convertedPrice?: number
  offices?: string[]
}

export class WbConnector implements MarketplaceConnector {
  channel = 'wb' as const
  live = true
  constructor(private c: Credentials['wb']) {}

  private req<T>(path: string, opts: { method?: 'GET' | 'POST' | 'PUT'; body?: unknown; query?: Record<string, string | number> } = {}, ctx?: Ctx) {
    return request<T>('wb', { base: WB_BASE, path, ...opts, headers: { Authorization: this.c.token }, secrets: [this.c.token] }, ctx)
  }

  async ping(ctx?: Ctx) {
    const list = await this.req<{ id: number; name: string }[]>('/api/v3/warehouses', {}, ctx)
    const wh = list.find((w) => String(w.id) === this.c.warehouseId)
    return wh ? `Склад «${wh.name}»` : `Подключено, складов: ${list.length} (склад ${this.c.warehouseId} не найден)`
  }

  private map(o: WbOrder, status: ExtStatus): ExtOrder {
    return {
      extId: String(o.id),
      number: String(o.id),
      createdAt: Date.parse(o.createdAt) || Date.now(),
      status,
      city: o.offices?.[0],
      items: [{ extItemId: String(o.id), sku: o.article, qty: 1, price: Math.round((o.convertedPrice ?? o.price) / 100) }],
    }
  }

  async fetchOrders(since: number, ctx?: Ctx): Promise<ExtOrder[]> {
    const fresh = await this.req<{ orders: WbOrder[] }>('/api/v3/orders/new', {}, ctx)
    const seen = new Set(fresh.orders.map((o) => o.id))
    const out = fresh.orders.map((o) => this.map(o, 'new'))
    // история за период (до 30 дней) — чтобы не потерять задания, принятые в кабинете вручную
    let next = 0
    const dateFrom = Math.floor(Math.max(since, Date.now() - 29 * 864e5) / 1000)
    for (let page = 0; page < 10; page++) {
      const r = await this.req<{ next: number; orders: WbOrder[] }>('/api/v3/orders', { query: { limit: 1000, next, dateFrom } }, ctx)
      for (const o of r.orders) if (!seen.has(o.id)) out.push(this.map(o, 'processing'))
      if (!r.next || r.orders.length < 1000) break
      next = r.next
    }
    return out
  }

  async fetchStatuses(extIds: string[], ctx?: Ctx) {
    const res = new Map<string, ExtStatus>()
    for (const part of chunk(extIds, 1000)) {
      const r = await this.req<{ orders: { id: number; supplierStatus: string; wbStatus: string }[] }>(
        '/api/v3/orders/status',
        { method: 'POST', body: { orders: part.map(Number) } },
        ctx,
      )
      for (const o of r.orders) res.set(String(o.id), wbStatus(o.supplierStatus, o.wbStatus))
    }
    return res
  }

  async pushStocks(items: StockItem[], ctx?: Ctx): Promise<StockResult> {
    const res: StockResult = { ok: [], failed: [] }
    for (const part of chunk(items, 1000)) {
      try {
        await this.req(
          `/api/v3/stocks/${this.c.warehouseId}`,
          { method: 'PUT', body: { stocks: part.map((i) => (i.ref ? { chrtId: Number(i.ref), amount: i.qty } : { sku: i.sku, amount: i.qty })) } },
          ctx,
        )
        res.ok.push(...part.map((i) => i.sku))
      } catch (e) {
        const err = e as { status?: number; body?: unknown; message: string }
        if (err.status !== 409) throw e
        // 409: WB называет конкретные отказы, остальные позиции приняты
        const body = (Array.isArray(err.body) ? err.body : [err.body]) as { data?: { sku?: string; chrtId?: number }[]; message?: string }[]
        const bad = new Map<string, string>()
        for (const b of body) for (const d of b?.data ?? []) bad.set(String(d.sku ?? d.chrtId), b.message ?? 'отклонено')
        for (const i of part) {
          const reason = bad.get(i.sku) ?? (i.ref ? bad.get(i.ref) : undefined)
          if (reason) res.failed.push({ sku: i.sku, error: reason })
          else res.ok.push(i.sku)
        }
      }
    }
    return res
  }

  async sendMarking(order: { extId: string }, items: MarkingItem[], ctx?: Ctx) {
    await this.req(`/api/v3/orders/${order.extId}/meta/sgtin`, { method: 'PUT', body: { sgtins: items.map((i) => i.cis).slice(0, 24) } }, ctx)
  }
}
