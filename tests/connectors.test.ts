import { afterEach, describe, expect, it } from 'vitest'
import { OzonConnector, ozonStatus } from '@/lib/connectors/ozon'
import { WbConnector, wbStatus } from '@/lib/connectors/wb'
import { YmConnector, ymDate, ymStatus } from '@/lib/connectors/ym'
import { setSleep } from '@/lib/http'
import { mockFetch } from './helpers'

setSleep(async () => {})
let m: ReturnType<typeof mockFetch> | undefined
afterEach(() => m?.restore())

describe('статусы площадок → единые', () => {
  it('Ozon', () => {
    expect(ozonStatus('awaiting_packaging')).toBe('new')
    expect(ozonStatus('awaiting_deliver')).toBe('processing')
    expect(ozonStatus('delivering')).toBe('shipped')
    expect(ozonStatus('cancelled')).toBe('cancelled')
  })
  it('Wildberries', () => {
    expect(wbStatus('new', 'waiting')).toBe('new')
    expect(wbStatus('confirm', 'waiting')).toBe('processing')
    expect(wbStatus('complete', 'sorted')).toBe('shipped')
    expect(wbStatus('complete', 'sold')).toBe('delivered')
    expect(wbStatus('cancel', 'waiting')).toBe('cancelled')
    expect(wbStatus('confirm', 'canceled_by_client')).toBe('cancelled')
  })
  it('Яндекс Маркет', () => {
    expect(ymStatus('PROCESSING', 'STARTED')).toBe('new')
    expect(ymStatus('PROCESSING', 'READY_TO_SHIP')).toBe('processing')
    expect(ymStatus('DELIVERY')).toBe('shipped')
    expect(ymStatus('CANCELLED', 'USER_CHANGED_MIND')).toBe('cancelled')
  })
  it('даты Маркета — московское время', () => {
    expect(new Date(ymDate('16-12-2026 14:05:00')).toISOString()).toBe('2026-12-16T11:05:00.000Z')
  })
})

describe('Ozon', () => {
  const oz = new OzonConnector({ clientId: '111', apiKey: 'key-abcdef', warehouseId: '22' })

  it('заказы: авторизация, маппинг, постраничность', async () => {
    let page = 0
    m = mockFetch(() => ({
      body: {
        result: {
          has_next: page++ === 0,
          postings: [{ posting_number: `P-${page}`, order_number: 'O', status: 'awaiting_packaging', in_process_at: '2026-12-16T10:00:00Z', products: [{ offer_id: 'NR-40', quantity: 2, price: '5990.0000', sku: 777 }], analytics_data: { city: 'Вологда' } }],
        },
      },
    }))
    const list = await oz.fetchOrders(0)
    expect(list).toHaveLength(2)
    expect(list[0]).toMatchObject({ extId: 'P-1', status: 'new', city: 'Вологда', items: [{ extItemId: '777', sku: 'NR-40', qty: 2, price: 5990 }] })
    expect(m.calls[0].headers).toMatchObject({ 'Client-Id': '111', 'Api-Key': 'key-abcdef' })
    expect(m.calls[1].json).toMatchObject({ offset: 1000 })
  })

  it('остатки: пачки по 100 и разбор отказов', async () => {
    m = mockFetch((_u, i) => {
      const stocks = (i.json as { stocks: { offer_id: string }[] }).stocks
      return { body: { result: stocks.map((s, k) => ({ offer_id: s.offer_id, updated: k !== 0, errors: k === 0 ? [{ code: 'TOO_MANY_REQUESTS', message: '' }] : [] })) } }
    })
    const items = Array.from({ length: 150 }, (_, i) => ({ sku: `S${i}`, qty: i }))
    const r = await oz.pushStocks(items)
    expect(m.calls).toHaveLength(2)
    expect(m.calls[0].json).toMatchObject({ stocks: expect.arrayContaining([{ offer_id: 'S1', stock: 1, warehouse_id: 22 }]) })
    expect(r.failed).toEqual([
      { sku: 'S0', error: 'TOO_MANY_REQUESTS' },
      { sku: 'S100', error: 'TOO_MANY_REQUESTS' },
    ])
    expect(r.ok).toHaveLength(148)
  })

  it('маркировка: раскладывает коды по экземплярам', async () => {
    m = mockFetch((u) => {
      if (u.pathname.endsWith('create-or-get')) return { body: { products: [{ product_id: 777, exemplars: [{ exemplar_id: 1 }, { exemplar_id: 2 }] }] } }
      if (u.pathname.endsWith('/set')) return { body: { result: true } }
      return { body: { status: 'ship_available', products: [] } }
    })
    await oz.sendMarking({ extId: 'P-1' }, [
      { extItemId: '777', sku: 'NR-40', cis: 'CIS-A', full: 'A' },
      { extItemId: '777', sku: 'NR-40', cis: 'CIS-B', full: 'B' },
    ])
    const set = m.calls.find((c) => c.url.pathname.endsWith('/set'))!.json as { products: { exemplars: { marks: { mark: string }[] }[] }[] }
    expect(set.products[0].exemplars.map((e) => e.marks[0].mark)).toEqual(['CIS-A', 'CIS-B'])
  })
})

describe('Wildberries', () => {
  const wb = new WbConnector({ token: 'wb-token-xyz', warehouseId: '555' })
  it('409 по остаткам: принятые и отклонённые позиции', async () => {
    m = mockFetch(() => ({ status: 409, body: [{ code: 'NotFound', message: 'Карточка не найдена', data: [{ sku: 'B2' }] }] }))
    const r = await wb.pushStocks([
      { sku: 'B1', qty: 3 },
      { sku: 'B2', qty: 1 },
    ])
    expect(m.calls[0].method).toBe('PUT')
    expect(m.calls[0].url.pathname).toBe('/api/v3/stocks/555')
    expect(m.calls[0].headers).toMatchObject({ Authorization: 'wb-token-xyz' })
    expect(r).toEqual({ ok: ['B1'], failed: [{ sku: 'B2', error: 'Карточка не найдена' }] })
  })
  it('SGTIN: не больше 24 кодов', async () => {
    m = mockFetch(() => ({ status: 204 }))
    await wb.sendMarking({ extId: '42' }, Array.from({ length: 30 }, (_, i) => ({ extItemId: '42', sku: 's', cis: `C${i}`, full: '' })))
    expect((m.calls[0].json as { sgtins: string[] }).sgtins).toHaveLength(24)
  })
})

describe('Яндекс Маркет', () => {
  const ym = new YmConnector({ apiKey: 'ym-key-123', campaignId: '900' })
  it('остатки и идентификаторы — формат тела', async () => {
    m = mockFetch(() => ({ body: { status: 'OK' } }))
    await ym.pushStocks([{ sku: 'NR-40', qty: 4 }])
    expect(m.calls[0].url.pathname).toBe('/v2/campaigns/900/offers/stocks')
    expect(m.calls[0].json).toMatchObject({ skus: [{ sku: 'NR-40', items: [{ count: 4 }] }] })
    await ym.sendMarking({ extId: '77' }, [
      { extItemId: '5', sku: 'a', cis: 'c1', full: 'F1' },
      { extItemId: '5', sku: 'a', cis: 'c2', full: 'F2' },
    ])
    expect(m.calls[1].json).toEqual({ items: [{ id: 5, instances: [{ cis: 'F1' }, { cis: 'F2' }] }] })
    expect(m.calls[1].headers).toMatchObject({ 'Api-Key': 'ym-key-123' })
  })
  it('Маркет отвечает 420 при превышении лимита — повторяем', async () => {
    let n = 0
    m = mockFetch(() => (n++ === 0 ? { status: 420 } : { body: { orders: [] } }))
    expect(await ym.fetchOrders(0)).toEqual([])
    expect(m.calls).toHaveLength(2)
  })
})
