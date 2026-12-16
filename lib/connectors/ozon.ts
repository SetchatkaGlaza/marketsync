// Ozon Seller API (FBS). Документация: https://docs.ozon.ru/api/seller
// Заказы: POST /v3/posting/fbs/list. Остатки: POST /v2/products/stocks (до 100 пар за запрос, пара — не чаще раза в 30 с).
// Маркировка: /v6/fbs/posting/product/exemplar/create-or-get → /v6/.../set → /v5/.../status, строго до отгрузки (ship).
import { request, type Ctx } from '../http'
import { chunk } from '../stock'
import type { Credentials } from '../settings'
import type { ExtOrder, ExtStatus, MarketplaceConnector, MarkingItem, StockItem, StockResult } from './types'

export const OZON_BASE = 'https://api-seller.ozon.ru'

export function ozonStatus(s: string): ExtStatus {
  if (s === 'cancelled' || s === 'not_accepted') return 'cancelled'
  if (s === 'delivered') return 'delivered'
  if (s === 'delivering' || s === 'driver_pickup' || s === 'sent_by_seller') return 'shipped'
  if (s === 'awaiting_packaging' || s === 'awaiting_registration' || s === 'acceptance_in_progress' || s === 'awaiting_approve') return 'new'
  return 'processing' // awaiting_deliver, arbitration и т. п.
}

interface OzonPosting {
  posting_number: string
  order_number: string
  status: string
  in_process_at: string
  products: { offer_id: string; quantity: number; price: string; sku: number }[]
  analytics_data?: { city?: string } | null
}

export class OzonConnector implements MarketplaceConnector {
  channel = 'ozon' as const
  live = true
  constructor(private c: Credentials['ozon']) {}

  private req<T>(path: string, body: unknown, ctx?: Ctx) {
    return request<T>(
      'ozon',
      { base: OZON_BASE, path, method: 'POST', body, headers: { 'Client-Id': this.c.clientId, 'Api-Key': this.c.apiKey }, secrets: [this.c.apiKey] },
      ctx,
    )
  }

  async ping(ctx?: Ctx) {
    const r = await this.req<{ result: { warehouse_id: number; name: string }[] }>('/v1/warehouse/list', {}, ctx)
    const wh = r.result?.find((w) => String(w.warehouse_id) === this.c.warehouseId)
    return wh ? `Склад «${wh.name}»` : `Подключено, складов: ${r.result?.length ?? 0} (склад ${this.c.warehouseId} не найден)`
  }

  async fetchOrders(since: number, ctx?: Ctx): Promise<ExtOrder[]> {
    const out: ExtOrder[] = []
    let offset = 0
    for (let page = 0; page < 20; page++) {
      const r = await this.req<{ result: { postings: OzonPosting[]; has_next: boolean } }>(
        '/v3/posting/fbs/list',
        {
          dir: 'ASC',
          filter: { since: new Date(since).toISOString(), to: new Date(Date.now() + 864e5).toISOString() },
          limit: 1000,
          offset,
          with: { analytics_data: true },
        },
        ctx,
      )
      for (const p of r.result.postings) {
        out.push({
          extId: p.posting_number,
          number: p.posting_number,
          createdAt: Date.parse(p.in_process_at) || Date.now(),
          status: ozonStatus(p.status),
          city: p.analytics_data?.city || undefined,
          items: p.products.map((x) => ({ extItemId: String(x.sku), sku: x.offer_id, qty: x.quantity, price: Math.round(Number(x.price)) })),
        })
      }
      if (!r.result.has_next) break
      offset += 1000
    }
    return out
  }

  async pushStocks(items: StockItem[], ctx?: Ctx): Promise<StockResult> {
    const res: StockResult = { ok: [], failed: [] }
    for (const part of chunk(items, 100)) {
      const r = await this.req<{ result: { offer_id: string; updated: boolean; errors: { code: string; message: string }[] }[] }>(
        '/v2/products/stocks',
        { stocks: part.map((i) => ({ offer_id: i.sku, stock: i.qty, warehouse_id: Number(this.c.warehouseId) })) },
        ctx,
      )
      for (const x of r.result) {
        if (x.updated) res.ok.push(x.offer_id)
        else res.failed.push({ sku: x.offer_id, error: x.errors?.map((e) => e.message || e.code).join('; ') || 'не обновлено' })
      }
    }
    return res
  }

  async sendMarking(order: { extId: string }, items: MarkingItem[], ctx?: Ctx) {
    // 1. Получаем экземпляры отправления (по одному на каждую штуку товара)
    const ex = await this.req<{ products: { product_id: number; exemplars: { exemplar_id: number }[] }[] }>(
      '/v6/fbs/posting/product/exemplar/create-or-get',
      { posting_number: order.extId },
      ctx,
    )
    // 2. Раскладываем коды по экземплярам: product_id у Ozon совпадает с sku позиции
    const pool = new Map<string, MarkingItem[]>()
    for (const it of items) pool.set(it.extItemId, [...(pool.get(it.extItemId) ?? []), it])
    const products = ex.products.map((p) => ({
      product_id: p.product_id,
      exemplars: p.exemplars.map((e) => {
        const code = pool.get(String(p.product_id))?.shift()
        return {
          exemplar_id: e.exemplar_id,
          is_gtd_absent: true,
          is_rnpt_absent: true,
          marks: code ? [{ mark: code.cis, mark_type: 'mandatory_mark' }] : [],
        }
      }),
    }))
    await this.req('/v6/fbs/posting/product/exemplar/set', { posting_number: order.extId, multi_box_qty: 0, products }, ctx)
    // 3. Проверяем результат: Ozon проверяет коды в ГИС МТ, обычно до 5 секунд
    const st = await this.req<{ status: string; products?: { exemplars: { marks?: { check_status: string; error_codes?: string[] }[] }[] }[] }>(
      '/v5/fbs/posting/product/exemplar/status',
      { posting_number: order.extId },
      ctx,
    )
    const bad = st.products?.flatMap((p) => p.exemplars.flatMap((e) => e.marks ?? [])).filter((m) => m.check_status === 'failed') ?? []
    if (bad.length) throw new Error(`Ozon отклонил ${bad.length} код(а): ${bad.flatMap((b) => b.error_codes ?? []).join(', ') || 'ошибка проверки'}`)
  }
}
