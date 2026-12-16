// Общие типы. Файл без серверных импортов — можно подключать и в клиентских компонентах.

export const CHANNELS = ['ozon', 'wb', 'ym'] as const
export type Channel = (typeof CHANNELS)[number]
export type Service = Channel | 'ms' | 'chz'

export const SERVICE_META: Record<Service, { name: string; short: string; color: string }> = {
  ozon: { name: 'Ozon', short: 'OZ', color: '#2f6bff' },
  wb: { name: 'Wildberries', short: 'WB', color: '#d23ce6' },
  ym: { name: 'Яндекс Маркет', short: 'ЯМ', color: '#f5c518' },
  ms: { name: 'МойСклад', short: 'МС', color: '#12b886' },
  chz: { name: 'Честный знак', short: 'ЧЗ', color: '#ff8a3d' },
}

/** Жизненный цикл заказа внутри MarketSync */
export const ORDER_STATUSES = ['new', 'reserved', 'assembly', 'ready', 'shipped', 'delivered', 'cancelled'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const STATUS_LABEL: Record<OrderStatus, string> = {
  new: 'Новый',
  reserved: 'В резерве',
  assembly: 'Сборка',
  ready: 'Собран',
  shipped: 'Отгружен',
  delivered: 'Доставлен',
  cancelled: 'Отменён',
}

/** Маркировка заказа: none — в заказе нет маркируемых товаров */
export type MarkingState = 'none' | 'waiting' | 'partial' | 'ready' | 'sent' | 'error'
export const MARKING_LABEL: Record<MarkingState, string> = {
  none: '—',
  waiting: 'Ждёт коды',
  partial: 'Частично',
  ready: 'Коды готовы',
  sent: 'Передано',
  error: 'Ошибка',
}

export type CodeStatus = 'free' | 'assigned' | 'sent' | 'sold' | 'error'
export const CODE_LABEL: Record<CodeStatus, string> = {
  free: 'Свободен',
  assigned: 'В заказе',
  sent: 'Передан',
  sold: 'Выведен из оборота',
  error: 'Ошибка',
}

export type SyncKind = 'orders' | 'ms_orders' | 'stock_pull' | 'stock_push' | 'marking' | 'status'
export const SYNC_LABEL: Record<SyncKind, string> = {
  orders: 'Загрузка заказов',
  ms_orders: 'Заказы → МойСклад',
  stock_pull: 'Остатки из МойСклад',
  stock_push: 'Остатки → площадки',
  marking: 'Коды маркировки',
  status: 'Статусы заказов',
}

export type EventType = 'order' | 'cancel' | 'stock' | 'marking' | 'error' | 'ship' | 'income' | 'sync'

export interface FeedEvent {
  id: number
  ts: number
  type: EventType
  service: Service
  title: string
  body: string
  orderId: number | null
}

/** Путь к фото товара по ключу из каталога */
export const productImg = (key: string | null | undefined) => (key ? `/img/p/${key}.webp` : null)
