// API Яндекс Маркета для продавцов. Документация: https://yandex.ru/dev/market/partner-api/doc/ru/
// Авторизация заголовком Api-Key. Превышение лимита — HTTP 420.
// Заказы: GET /v2/campaigns/{campaignId}/orders (постранично через pageToken).
// Остатки: PUT /v2/campaigns/{campaignId}/offers/stocks. Коды: PUT /v2/campaigns/{campaignId}/orders/{orderId}/identifiers.
import { request, type Ctx } from '../http'
import { chunk } from '../stock'
import type { Credentials } from '../settings'
import type { ExtOrder, ExtStatus, MarketplaceConnector, MarkingItem, StockItem, StockResult } from './types'

export const YM_BASE = 'https://api.partner.market.yandex.ru'

export function ymStatus(status: string, substatus?: string): ExtStatus {
  if (status === 'CANCELLED') return 'cancelled'
  if (status === 'DELIVERED') return 'delivered'
  if (status === 'DELIVERY' || status === 'PICKUP') return 'shipped'
  if (status === 'PROCESSING' && (substatus === 'STARTED' || !substatus)) return 'new'
  return 'processing'
}

/** Маркет присылает даты как «16-12-2026 14:05:00» (время московское) */
export function ymDate(s: string): number {
  const m = /^(\d{2})-(\d{2})-(\d{4})(?: (\d{2}):(\d{2}):(\d{2}))?$/.exec(s)
  if (!m) return Date.parse(s) || Date.now()
  return Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] ?? 0) - 3, +(m[5] ?? 0), +(m[6] ?? 0))
}

const fmtDate = (ts: number) => {
  const d = new Date(ts + 3 * 36e5)
  return `${String(d.getUTCDate()).padStart(2, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${d.getUTCFullYear()}`
}

interface YmOrder {
  id: number
  status: string
  substatus?: string
  creationDate: string
  items: { id: number; offerId: string; count: number; price?: number; buyerPrice?: number }[]
  delivery?: { region?: { name?: string } }
}

export class YmConnector implements MarketplaceConnector {
  channel = 'ym' as const
  live = true
  constructor(private c: Credentials['ym']) {}

  private req<T>(path: string, opts: { method?: 'GET' | 'PUT' | 'POST'; body?: unknown; query?: Record<string, string | number | undefined> } = {}, ctx?: Ctx) {
    return request<T>('ym', { base: YM_BASE, path, ...opts, headers: { 'Api-Key': this.c.apiKey }, secrets: [this.c.apiKey] }, ctx)
  }

  async ping(ctx?: Ctx) {
    const r = await this.req<{ campaign: { domain?: string; placementType?: string } }>(`/v2/campaigns/${this.c.campaignId}`, {}, ctx)
    return `Магазин ${r.campaign.domain ?? this.c.campaignId}${r.campaign.placementType ? ` (${r.campaign.placementType})` : ''}`
  }

  async fetchOrders(since: number, ctx?: Ctx): Promise<ExtOrder[]> {
    const out: ExtOrder[] = []
    let pageToken: string | undefined
    for (let page = 0; page < 20; page++) {
      const r = await this.req<{ orders: YmOrder[]; paging?: { nextPageToken?: string } }>(
        `/v2/campaigns/${this.c.campaignId}/orders`,
        { query: { updatedAtFrom: new Date(since).toISOString(), fromDate: fmtDate(Date.now() - 30 * 864e5), limit: 50, pageToken } },
        ctx,
      )
      for (const o of r.orders) {
        out.push({
          extId: String(o.id),
          number: String(o.id),
          createdAt: ymDate(o.creationDate),
          status: ymStatus(o.status, o.substatus),
          city: o.delivery?.region?.name,
          items: o.items.map((i) => ({ extItemId: String(i.id), sku: i.offerId, qty: i.count, price: Math.round(i.buyerPrice ?? i.price ?? 0) })),
        })
      }
      pageToken = r.paging?.nextPageToken
      if (!pageToken) break
    }
    return out
  }

  async pushStocks(items: StockItem[], ctx?: Ctx): Promise<StockResult> {
    const updatedAt = new Date().toISOString()
    for (const part of chunk(items, 2000)) {
      await this.req(`/v2/campaigns/${this.c.campaignId}/offers/stocks`, { method: 'PUT', body: { skus: part.map((i) => ({ sku: i.sku, items: [{ count: i.qty, updatedAt }] })) } }, ctx)
    }
    return { ok: items.map((i) => i.sku), failed: [] }
  }

  async sendMarking(order: { extId: string }, items: MarkingItem[], ctx?: Ctx) {
    const byItem = new Map<string, MarkingItem[]>()
    for (const it of items) byItem.set(it.extItemId, [...(byItem.get(it.extItemId) ?? []), it])
    await this.req(
      `/v2/campaigns/${this.c.campaignId}/orders/${order.extId}/identifiers`,
      { method: 'PUT', body: { items: [...byItem].map(([id, list]) => ({ id: Number(id), instances: list.map((x) => ({ cis: x.full })) })) } },
      ctx,
    )
  }
}
