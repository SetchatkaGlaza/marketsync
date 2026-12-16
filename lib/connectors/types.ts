// Единый вид данных площадок внутри MarketSync. Каждая площадка приводит свои ответы к этим типам.
import type { Ctx } from '../http'
import type { Channel } from '../types'

export interface ExtItem {
  /** Идентификатор позиции на площадке (Маркет — id позиции, Ozon — sku, WB — id сборочного задания) */
  extItemId: string
  /** Ваш артикул (offer_id / vendorCode / SKU Маркета) */
  sku: string
  qty: number
  /** Цена за штуку, ₽ */
  price: number
}

export type ExtStatus = 'new' | 'processing' | 'shipped' | 'delivered' | 'cancelled'

export interface ExtOrder {
  extId: string
  number: string
  createdAt: number
  status: ExtStatus
  city?: string
  items: ExtItem[]
}

export interface StockItem {
  sku: string
  qty: number
  /** Идентификаторы площадки, если нужны (WB chrtId, Ozon product_id) */
  ref?: string
}

export interface StockResult {
  ok: string[]
  failed: { sku: string; error: string }[]
}

export interface MarkingItem {
  extItemId: string
  sku: string
  /** КИ без криптохвоста */
  cis: string
  /** Полный код с GS — если площадке нужен криптохвост */
  full: string
}

export interface MarketplaceConnector {
  channel: Channel
  live: boolean
  ping(ctx?: Ctx): Promise<string>
  /** Заказы, созданные или изменённые после since */
  fetchOrders(since: number, ctx?: Ctx): Promise<ExtOrder[]>
  /** Текущие статусы ранее загруженных заказов (у WB статус приходит отдельным запросом) */
  fetchStatuses?(extIds: string[], ctx?: Ctx): Promise<Map<string, ExtStatus>>
  pushStocks(items: StockItem[], ctx?: Ctx): Promise<StockResult>
  sendMarking(order: { extId: string }, items: MarkingItem[], ctx?: Ctx): Promise<void>
}

export interface MsPosition {
  msProductId: string
  qty: number
  price: number
}

export interface MoySkladConnector {
  live: boolean
  ping(ctx?: Ctx): Promise<string>
  /** Свободный остаток (остаток минус резерв) по складу: msProductId → шт. */
  freeStock(ctx?: Ctx): Promise<Map<string, { quantity: number; reserve: number }>>
  /** Создать заказ покупателя с резервом. Идемпотентно по externalCode. */
  createOrder(o: { externalCode: string; name: string; channel: Channel; description: string; positions: MsPosition[] }, ctx?: Ctx): Promise<{ id: string; created: boolean }>
  cancelOrder(msId: string, ctx?: Ctx): Promise<void>
  /** Отгрузка по заказу: списывает товар со склада */
  shipOrder(msId: string, ctx?: Ctx): Promise<void>
  /** Найти товары по артикулам: sku → msProductId */
  matchProducts(skus: string[], ctx?: Ctx): Promise<Map<string, string>>
}

export interface CisInfo {
  cis: string
  status: string
  ownerInn?: string
  productName?: string
  error?: string
}

export interface ChzConnector {
  live: boolean
  ping(ctx?: Ctx): Promise<string>
  checkCodes(cis: string[], ctx?: Ctx): Promise<CisInfo[]>
}

/** Статусы ГИС МТ, при которых код можно продавать */
export const CHZ_SELLABLE = new Set(['INTRODUCED', 'В обороте'])
export const CHZ_STATUS_LABEL: Record<string, string> = {
  EMITTED: 'Эмитирован',
  APPLIED: 'Нанесён',
  INTRODUCED: 'В обороте',
  WRITTEN_OFF: 'Списан',
  RETIRED: 'Выведен из оборота',
  DISAGGREGATION: 'Расформирован',
}
