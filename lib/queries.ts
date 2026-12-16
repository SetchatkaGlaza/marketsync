// Выборки для страниц панели. Только чтение.
import type { DB } from './db'
import { getDb } from './db'
import { recentEvents } from './events'
import { getCredentials, getRules, getSetting, getSync, isConfigured, isDemo } from './settings'
import { channelQty } from './stock'
import { CHANNELS, type Channel, type FeedEvent, type OrderStatus, type Service, type SyncKind } from './types'

const startOfDay = (ts: number) => {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export interface ServiceState {
  service: Service
  live: boolean
  enabled: boolean
  lastAt: number | null
  lastOk: boolean | null
  lastError: string | null
  avgMs: number
  /** 24 часа × успех: 1 — всё хорошо, 0.5 — были ошибки, 0 — только ошибки, -1 — нет данных */
  hours: number[]
  calls24: number
}

export function serviceStates(db: DB = getDb(), now = Date.now()): ServiceState[] {
  const c = getCredentials(db)
  const sync = getSync(db)
  const services: Service[] = ['ozon', 'wb', 'ym', 'ms', 'chz']
  return services.map((s) => {
    const last = db.prepare('SELECT started_at, ok, error FROM sync_runs WHERE service = ? ORDER BY id DESC LIMIT 1').get(s) as
      | { started_at: number; ok: number; error: string | null }
      | undefined
    const runs = db.prepare('SELECT started_at, ok, duration_ms, calls FROM sync_runs WHERE service = ? AND started_at > ?').all(s, now - 864e5) as {
      started_at: number
      ok: number
      duration_ms: number
      calls: string
    }[]
    const hours = Array.from({ length: 24 }, () => ({ ok: 0, bad: 0 }))
    let ms = 0
    let calls = 0
    for (const r of runs) {
      const h = 23 - Math.min(23, Math.floor((now - r.started_at) / 36e5))
      if (r.ok) hours[h].ok++
      else hours[h].bad++
      ms += r.duration_ms
      calls += (JSON.parse(r.calls) as unknown[]).length
    }
    return {
      service: s,
      live: isConfigured(s, c),
      enabled: sync.enabled[s],
      lastAt: last?.started_at ?? null,
      lastOk: last ? !!last.ok : null,
      lastError: last?.error ?? null,
      avgMs: runs.length ? Math.round(ms / runs.length) : 0,
      hours: hours.map((h) => (h.ok + h.bad === 0 ? -1 : h.bad === 0 ? 1 : h.ok === 0 ? 0 : 0.5)),
      calls24: calls,
    }
  })
}

export interface Overview {
  today: { orders: number; revenue: number; avg: number; cancelled: number }
  yesterday: { orders: number; revenue: number; avg: number }
  waitingMarking: number
  errors24: number
  byChannelToday: Record<Channel, { orders: number; revenue: number }>
  days: { ts: number; ozon: number; wb: number; ym: number; orders: number }[]
  hoursToday: number[]
  hoursAvg: number[]
  top: { id: number; name: string; image: string; sku: string; qty: number; revenue: number }[]
  low: { id: number; name: string; image: string; sku: string; free: number; quantity: number }[]
  events: FeedEvent[]
  services: ServiceState[]
  lastTick: number
  demo: boolean
}

export function overview(db: DB = getDb(), now = Date.now()): Overview {
  const t0 = startOfDay(now)
  const y0 = t0 - 864e5
  const sameTimeYesterday = now - 864e5
  const agg = (from: number, to: number) =>
    db.prepare(`SELECT COUNT(*) AS orders, COALESCE(SUM(total),0) AS revenue FROM orders WHERE created_at >= ? AND created_at < ? AND status != 'cancelled'`).get(from, to) as {
      orders: number
      revenue: number
    }
  const t = agg(t0, now + 1)
  const y = agg(y0, sameTimeYesterday)
  const cancelled = (db.prepare(`SELECT COUNT(*) AS n FROM orders WHERE created_at >= ? AND status = 'cancelled'`).get(t0) as { n: number }).n

  const byCh = Object.fromEntries(CHANNELS.map((c) => [c, { orders: 0, revenue: 0 }])) as Record<Channel, { orders: number; revenue: number }>
  for (const r of db.prepare(`SELECT channel, COUNT(*) AS orders, SUM(total) AS revenue FROM orders WHERE created_at >= ? AND status != 'cancelled' GROUP BY channel`).all(t0) as {
    channel: Channel
    orders: number
    revenue: number
  }[])
    byCh[r.channel] = { orders: r.orders, revenue: r.revenue }

  const days: Overview['days'] = []
  const rows = db
    .prepare(`SELECT channel, created_at FROM orders WHERE created_at >= ? AND status != 'cancelled'`)
    .all(t0 - 29 * 864e5) as { channel: Channel; created_at: number }[]
  const rev = db.prepare(`SELECT channel, created_at, total FROM orders WHERE created_at >= ? AND status != 'cancelled'`).all(t0 - 29 * 864e5) as {
    channel: Channel
    created_at: number
    total: number
  }[]
  for (let d = 29; d >= 0; d--) days.push({ ts: t0 - d * 864e5, ozon: 0, wb: 0, ym: 0, orders: 0 })
  for (const r of rev) {
    const i = 29 - Math.floor((t0 - startOfDay(r.created_at)) / 864e5)
    if (days[i]) days[i][r.channel] += r.total
  }
  for (const r of rows) {
    const i = 29 - Math.floor((t0 - startOfDay(r.created_at)) / 864e5)
    if (days[i]) days[i].orders++
  }

  const hoursToday = Array(24).fill(0)
  const hoursAvg = Array(24).fill(0)
  for (const r of rows) {
    const h = new Date(r.created_at).getHours()
    if (r.created_at >= t0) hoursToday[h]++
    else if (r.created_at >= t0 - 14 * 864e5) hoursAvg[h] += 1 / 14
  }

  const top = db
    .prepare(
      `SELECT p.id, p.name, p.image, p.sku, SUM(i.qty) AS qty, SUM(i.qty * i.price) AS revenue
       FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id
       WHERE o.created_at >= ? AND o.status != 'cancelled' GROUP BY p.id ORDER BY revenue DESC LIMIT 5`,
    )
    .all(t0 - 6 * 864e5) as Overview['top']
  const low = db
    .prepare(
      `SELECT p.id, p.name, p.image, p.sku, s.quantity - s.reserve AS free, s.quantity FROM products p JOIN ms_stock s ON s.product_id = p.id
       ORDER BY free ASC, p.id LIMIT 5`,
    )
    .all() as Overview['low']

  return {
    today: { ...t, avg: t.orders ? t.revenue / t.orders : 0, cancelled },
    yesterday: { ...y, avg: y.orders ? y.revenue / y.orders : 0 },
    waitingMarking: (db.prepare(`SELECT COUNT(*) AS n FROM orders WHERE marking IN ('waiting','partial','error') AND status IN ('new','reserved','assembly')`).get() as { n: number }).n,
    errors24: (db.prepare('SELECT COUNT(*) AS n FROM sync_runs WHERE ok = 0 AND started_at > ?').get(now - 864e5) as { n: number }).n,
    byChannelToday: byCh,
    days,
    hoursToday,
    hoursAvg,
    top,
    low,
    events: recentEvents(24, db),
    services: serviceStates(db, now),
    lastTick: getSetting<number>('last_tick', 0, db),
    demo: isDemo(),
  }
}

// ───────────────────────── Заказы ─────────────────────────

export interface OrderRowView {
  id: number
  channel: Channel
  number: string
  status: OrderStatus
  created_at: number
  city: string | null
  total: number
  marking: string
  error: string | null
  ms_id: string | null
  items: number
  first: string
  image: string | null
}

export interface OrdersFilter {
  channel?: string
  status?: string
  q?: string
  page?: number
  problem?: boolean
}

export function ordersList(f: OrdersFilter, db: DB = getDb()) {
  const where: string[] = []
  const args: (string | number)[] = []
  if (f.channel && (CHANNELS as readonly string[]).includes(f.channel)) {
    where.push('o.channel = ?')
    args.push(f.channel)
  }
  if (f.status === 'active') where.push(`o.status IN ('new','reserved','assembly','ready')`)
  else if (f.status) {
    where.push('o.status = ?')
    args.push(f.status)
  }
  if (f.problem) where.push(`(o.error IS NOT NULL OR o.marking = 'error')`)
  if (f.q) {
    where.push('(o.number LIKE ? OR o.city LIKE ? OR EXISTS (SELECT 1 FROM order_items i2 LEFT JOIN products p2 ON p2.id = i2.product_id WHERE i2.order_id = o.id AND (i2.sku LIKE ? OR p2.name LIKE ?)))')
    const like = `%${f.q.trim()}%`
    args.push(like, like, like, like)
  }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const per = 25
  const page = Math.max(1, f.page ?? 1)
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM orders o ${w}`).get(...args) as { n: number }).n
  const rows = db
    .prepare(
      `SELECT o.id, o.channel, o.number, o.status, o.created_at, o.city, o.total, o.marking, o.error, o.ms_id,
        (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) AS items,
        (SELECT COALESCE(p.name, i.sku) FROM order_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.order_id = o.id ORDER BY i.id LIMIT 1) AS first,
        (SELECT p.image FROM order_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.order_id = o.id ORDER BY i.id LIMIT 1) AS image
       FROM orders o ${w} ORDER BY o.created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, per, (page - 1) * per) as OrderRowView[]
  const counts = Object.fromEntries(
    (db.prepare(`SELECT status, COUNT(*) AS n FROM orders o ${f.channel && (CHANNELS as readonly string[]).includes(f.channel) ? 'WHERE o.channel = ?' : ''} GROUP BY status`).all(
      ...(f.channel && (CHANNELS as readonly string[]).includes(f.channel) ? [f.channel] : []),
    ) as { status: string; n: number }[]).map((r) => [r.status, r.n]),
  ) as Record<string, number>
  const problems = (db.prepare(`SELECT COUNT(*) AS n FROM orders WHERE error IS NOT NULL OR marking = 'error'`).get() as { n: number }).n
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / per)), counts, problems }
}

export interface OrderDetail {
  order: OrderRowView & { ext_id: string; updated_at: number; ms_synced_at: number | null }
  items: { id: number; sku: string; name: string; image: string | null; qty: number; price: number; marked: boolean; gtin: string | null; codes: { cis: string; full: string; status: string }[] }[]
  log: { ts: number; service: Service; text: string; ok: number }[]
}

export function orderDetail(id: number, db: DB = getDb()): OrderDetail | null {
  const order = db
    .prepare(
      `SELECT o.*, (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) AS items, '' AS first, NULL AS image FROM orders o WHERE o.id = ?`,
    )
    .get(id) as OrderDetail['order'] | undefined
  if (!order) return null
  const items = (db
    .prepare(
      `SELECT i.id, i.sku, COALESCE(p.name, i.sku) AS name, p.image, i.qty, i.price, COALESCE(p.marked, 0) AS marked, p.gtin
       FROM order_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.order_id = ? ORDER BY i.id`,
    )
    .all(id) as (Omit<OrderDetail['items'][number], 'codes' | 'marked'> & { marked: number })[]).map((it) => ({
    ...it,
    marked: !!it.marked,
    codes: db.prepare(`SELECT cis, full, status FROM codes WHERE item_id = ? AND order_id = ? ORDER BY updated_at`).all(it.id, id) as { cis: string; full: string; status: string }[],
  }))
  const log = db.prepare('SELECT ts, service, text, ok FROM order_log WHERE order_id = ? ORDER BY ts, id').all(id) as OrderDetail['log']
  return { order, items, log }
}

// ───────────────────────── Остатки ─────────────────────────

export interface StockRow {
  id: number
  sku: string
  name: string
  model: string
  category: string
  image: string
  marked: boolean
  price: number
  cost: number
  quantity: number
  reserve: number
  free: number
  channels: Record<Channel, { qty: number | null; target: number; at: number | null; error: string | null }>
}

export function stockMatrix(db: DB = getDb()) {
  const rules = getRules(db)
  const rows = db
    .prepare(
      `SELECT p.id, p.sku, p.name, p.model, p.category, p.image, p.marked, p.price, p.cost, COALESCE(s.quantity,0) AS quantity, COALESCE(s.reserve,0) AS reserve
       FROM products p LEFT JOIN ms_stock s ON s.product_id = p.id ORDER BY p.id`,
    )
    .all() as (Omit<StockRow, 'channels' | 'free' | 'marked'> & { marked: number })[]
  const cs = db.prepare('SELECT product_id, channel, qty, pushed_at, error FROM channel_stock').all() as { product_id: number; channel: Channel; qty: number; pushed_at: number; error: string | null }[]
  const map = new Map(cs.map((c) => [`${c.product_id}:${c.channel}`, c]))
  const list: StockRow[] = rows.map((r) => {
    const free = Math.max(0, r.quantity - r.reserve)
    return {
      ...r,
      marked: !!r.marked,
      free,
      channels: Object.fromEntries(
        CHANNELS.map((ch) => {
          const c = map.get(`${r.id}:${ch}`)
          return [ch, { qty: c?.qty ?? null, target: channelQty(free, ch, rules), at: c?.pushed_at ?? null, error: c?.error ?? null }]
        }),
      ) as StockRow['channels'],
    }
  })
  const totals = {
    skus: list.length,
    units: list.reduce((s, r) => s + r.quantity, 0),
    reserve: list.reduce((s, r) => s + r.reserve, 0),
    value: list.reduce((s, r) => s + r.quantity * r.cost, 0),
    out: list.filter((r) => r.free === 0).length,
    pending: list.reduce((s, r) => s + CHANNELS.filter((ch) => r.channels[ch].qty !== r.channels[ch].target).length, 0),
  }
  return { list, totals, rules }
}

// ───────────────────────── Маркировка ─────────────────────────

export interface MarkingOrder {
  id: number
  channel: Channel
  number: string
  status: OrderStatus
  marking: string
  created_at: number
  error: string | null
  need: number
  have: number
  lines: { itemId: number; name: string; image: string | null; gtin: string; qty: number; codes: { cis: string; full: string; status: string }[] }[]
}

export function markingQueue(db: DB = getDb()) {
  const orders = db
    .prepare(
      `SELECT id, channel, number, status, marking, created_at, error FROM orders
       WHERE marking IN ('waiting','partial','ready','error') AND status IN ('new','reserved','assembly') ORDER BY (marking = 'error') DESC, created_at ASC LIMIT 60`,
    )
    .all() as Omit<MarkingOrder, 'need' | 'have' | 'lines'>[]
  const list: MarkingOrder[] = orders.map((o) => {
    const lines = (db
      .prepare(`SELECT i.id AS itemId, p.name, p.image, p.gtin, i.qty FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = ? AND p.marked = 1 ORDER BY i.id`)
      .all(o.id) as Omit<MarkingOrder['lines'][number], 'codes'>[]).map((l) => ({
      ...l,
      codes: db.prepare(`SELECT cis, full, status FROM codes WHERE item_id = ? AND order_id = ? AND status IN ('assigned','sent')`).all(l.itemId, o.id) as { cis: string; full: string; status: string }[],
    }))
    return { ...o, lines, need: lines.reduce((s, l) => s + l.qty, 0), have: lines.reduce((s, l) => s + Math.min(l.qty, l.codes.length), 0) }
  })
  const pool = db
    .prepare(
      `SELECT p.model, MIN(p.name) AS name, MIN(p.image) AS image,
        SUM(c.status = 'free' AND c.chz_status = 'INTRODUCED') AS free, SUM(c.status = 'assigned') AS assigned, SUM(c.status = 'sent') AS sent, SUM(c.status = 'sold') AS sold,
        SUM(c.chz_status != 'INTRODUCED') AS bad
       FROM codes c JOIN products p ON p.id = c.product_id GROUP BY p.model ORDER BY MIN(p.id)`,
    )
    .all() as { model: string; name: string; image: string; free: number; assigned: number; sent: number; sold: number; bad: number }[]
  const stats = db.prepare(`SELECT status, COUNT(*) AS n FROM codes GROUP BY status`).all() as { status: string; n: number }[]
  const sentToday = (db.prepare(`SELECT COUNT(*) AS n FROM order_log WHERE text LIKE 'Коды маркировки переданы%' AND ts > ?`).get(startOfDay(Date.now())) as { n: number }).n
  return { list, pool: pool.map((p) => ({ ...p, name: p.name.replace(/, (р\. )?[^,]+$/, '') })), stats: Object.fromEntries(stats.map((s) => [s.status, s.n])) as Record<string, number>, sentToday, chzLive: isConfigured('chz') }
}

// ───────────────────────── Журнал ─────────────────────────

export interface RunView {
  id: number
  kind: SyncKind
  service: Service
  started_at: number
  duration_ms: number
  ok: number
  items: number
  calls: { service: Service; method: string; path: string; status: number; ms: number; ok: boolean; at: number; error?: string }[]
  error: string | null
}

export function syncRuns(f: { service?: string; errors?: boolean; page?: number }, db: DB = getDb(), now = Date.now()) {
  const where: string[] = []
  const args: (string | number)[] = []
  if (f.service) {
    where.push('service = ?')
    args.push(f.service)
  }
  if (f.errors) where.push('ok = 0')
  const w = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const per = 40
  const page = Math.max(1, f.page ?? 1)
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM sync_runs ${w}`).get(...args) as { n: number }).n
  const rows = (db.prepare(`SELECT * FROM sync_runs ${w} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...args, per, (page - 1) * per) as (Omit<RunView, 'calls'> & { calls: string })[]).map(
    (r) => ({ ...r, calls: JSON.parse(r.calls) as RunView['calls'] }),
  )
  const day = db.prepare('SELECT ok, duration_ms, calls FROM sync_runs WHERE started_at > ?').all(now - 864e5) as { ok: number; duration_ms: number; calls: string }[]
  let calls = 0
  let retries = 0
  let callMs = 0
  for (const r of day) {
    const list = JSON.parse(r.calls) as { status: number; ms: number }[]
    calls += list.length
    retries += list.filter((c) => c.status === 429 || c.status === 420).length
    callMs += list.reduce((s, c) => s + c.ms, 0)
  }
  return {
    rows,
    total,
    page,
    pages: Math.max(1, Math.ceil(total / per)),
    stats: {
      runs: day.length,
      okRate: day.length ? day.filter((r) => r.ok).length / day.length : 1,
      calls,
      retries,
      avgCall: calls ? Math.round(callMs / calls) : 0,
    },
    services: serviceStates(db, now),
  }
}

export function searchOrders(q: string, db: DB = getDb()) {
  if (!q.trim()) return []
  return db
    .prepare(`SELECT id, channel, number, total, status, created_at FROM orders WHERE number LIKE ? ORDER BY created_at DESC LIMIT 8`)
    .all(`%${q.trim()}%`) as { id: number; channel: Channel; number: string; total: number; status: OrderStatus; created_at: number }[]
}
