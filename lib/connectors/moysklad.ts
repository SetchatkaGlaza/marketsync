// МойСклад JSON API 1.2. Документация: https://dev.moysklad.ru/doc/api/remap/1.2/
// Заказ покупателя: POST /entity/customerorder с резервом по позициям; идемпотентность — по externalCode.
// Свободный остаток: GET /report/stock/all/current?stockType=freeStock (быстрый отчёт без лишних полей).
import { request, type Ctx } from '../http'
import { chunk } from '../stock'
import type { Credentials } from '../settings'
import type { MoySkladConnector, MsPosition } from './types'

export const MS_BASE = 'https://api.moysklad.ru/api/remap/1.2'

export const msMeta = (type: string, id: string, entity = type) => ({
  meta: { href: `${MS_BASE}/entity/${entity}/${id}`, type, mediaType: 'application/json' },
})

export class MsConnector implements MoySkladConnector {
  live = true
  constructor(private c: Credentials['ms']) {}

  private req<T>(path: string, opts: { method?: 'GET' | 'POST' | 'PUT'; body?: unknown; query?: Record<string, string | number> } = {}, ctx?: Ctx) {
    return request<T>(
      'ms',
      { base: MS_BASE, path, ...opts, headers: { Authorization: `Bearer ${this.c.token}`, 'Accept-Encoding': 'gzip' }, secrets: [this.c.token] },
      ctx,
    )
  }

  async ping(ctx?: Ctx) {
    const r = await this.req<{ name: string }>(`/entity/store/${this.c.storeId}`, {}, ctx)
    return `Склад «${r.name}»`
  }

  async freeStock(ctx?: Ctx) {
    const [free, total] = await Promise.all([
      this.req<{ assortmentId: string; stock: number }[]>('/report/stock/all/current', { query: { stockType: 'freeStock', include: 'zeroLines', filter: `storeId=${this.c.storeId}` } }, ctx),
      this.req<{ assortmentId: string; stock: number }[]>('/report/stock/all/current', { query: { stockType: 'stock', include: 'zeroLines', filter: `storeId=${this.c.storeId}` } }, ctx),
    ])
    const out = new Map<string, { quantity: number; reserve: number }>()
    const t = new Map(total.map((r) => [r.assortmentId, r.stock]))
    for (const r of free) {
      const quantity = Math.max(0, Math.floor(t.get(r.assortmentId) ?? r.stock))
      out.set(r.assortmentId, { quantity, reserve: Math.max(0, quantity - Math.floor(r.stock)) })
    }
    return out
  }

  async createOrder(o: { externalCode: string; name: string; description: string; positions: MsPosition[] }, ctx?: Ctx) {
    const found = await this.req<{ rows: { id: string }[] }>('/entity/customerorder', { query: { filter: `externalCode=${o.externalCode}`, limit: 1 } }, ctx)
    if (found.rows.length) return { id: found.rows[0].id, created: false }
    const body: Record<string, unknown> = {
      name: o.name,
      externalCode: o.externalCode,
      description: o.description,
      organization: msMeta('organization', this.c.organizationId),
      agent: msMeta('counterparty', this.c.agentId),
      store: msMeta('store', this.c.storeId),
      positions: o.positions.map((p) => ({
        quantity: p.qty,
        reserve: p.qty,
        price: Math.round(p.price * 100), // МойСклад хранит цены в копейках
        assortment: msMeta('product', p.msProductId),
      })),
    }
    if (this.c.salesChannelId) body.salesChannel = msMeta('saleschannel', this.c.salesChannelId)
    const r = await this.req<{ id: string }>('/entity/customerorder', { method: 'POST', body }, ctx)
    return { id: r.id, created: true }
  }

  async cancelOrder(msId: string, ctx?: Ctx) {
    const pos = await this.req<{ rows: { id: string }[] }>(`/entity/customerorder/${msId}/positions`, { query: { limit: 1000 } }, ctx)
    for (const p of pos.rows) await this.req(`/entity/customerorder/${msId}/positions/${p.id}`, { method: 'PUT', body: { reserve: 0 } }, ctx)
    if (this.c.cancelStateId) {
      await this.req(`/entity/customerorder/${msId}`, { method: 'PUT', body: { state: { meta: { href: `${MS_BASE}/entity/customerorder/metadata/states/${this.c.cancelStateId}`, type: 'state', mediaType: 'application/json' } } } }, ctx)
    }
  }

  async shipOrder(msId: string, ctx?: Ctx) {
    // шаблон отгрузки на основании заказа: МойСклад сам перенесёт позиции, склад и контрагента
    const tpl = await this.req<Record<string, unknown>>('/entity/demand/new', { method: 'PUT', body: { customerOrder: msMeta('customerorder', msId) } }, ctx)
    await this.req('/entity/demand', { method: 'POST', body: tpl }, ctx)
  }

  async matchProducts(skus: string[], ctx?: Ctx) {
    const out = new Map<string, string>()
    for (const part of chunk(skus, 40)) {
      const r = await this.req<{ rows: { id: string; article?: string; code?: string }[] }>(
        '/entity/product',
        { query: { filter: part.map((s) => `article=${s}`).join(';'), limit: 1000 } },
        ctx,
      )
      for (const row of r.rows) if (row.article) out.set(row.article, row.id)
    }
    return out
  }
}
