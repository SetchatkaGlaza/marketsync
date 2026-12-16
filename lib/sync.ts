// Движок синхронизации. Один цикл (tick):
// 1) заказы с площадок → база, 2) новые заказы → МойСклад с резервом, 3) коды маркировки → площадки,
// 4) остатки из МойСклад → 5) только изменившиеся остатки → площадки. Каждый шаг пишет прогон в журнал.
import { getAlerts, notify } from './alerts'
import { chz as chzConn, marketplace, moysklad } from './connectors'
import { hash01 } from './connectors/sim'
import type { ExtOrder, ExtStatus, MarkingItem } from './connectors/types'
import { demoCode } from './datamatrix'
import type { DB } from './db'
import { getDb } from './db'
import { emit, touch } from './events'
import { rub } from './fmt'
import { newCtx, type Ctx } from './http'
import { initialStatus, markingState, nextStatus } from './orders'
import { getRules, getSetting, getSync, isDemo, setSetting } from './settings'
import { stockDiff } from './stock'
import { CHANNELS, SERVICE_META, type Channel, type OrderStatus, type Service, type SyncKind } from './types'

export interface RunResult {
  kind: SyncKind
  service: Service
  ok: boolean
  items: number
  error?: string
}

const g = globalThis as unknown as { __msLastEmpty?: Map<string, number>; __msErrAt?: Map<string, number>; __msLock?: boolean }
const lastEmpty = (g.__msLastEmpty ??= new Map())
const errAt = (g.__msErrAt ??= new Map())

function record(db: DB, kind: SyncKind, service: Service, ctx: Ctx, ok: boolean, items: number, error?: string) {
  const key = `${kind}:${service}`
  const now = Date.now()
  // пустые успешные прогоны пишем не чаще раза в минуту — журнал остаётся читаемым
  if (ok && items === 0) {
    if (now - (lastEmpty.get(key) ?? 0) < 60_000) return
    lastEmpty.set(key, now)
  }
  db.prepare('INSERT INTO sync_runs(kind, service, started_at, duration_ms, ok, items, calls, error) VALUES(?,?,?,?,?,?,?,?)').run(
    kind,
    service,
    ctx.startedAt,
    now - ctx.startedAt,
    ok ? 1 : 0,
    items,
    JSON.stringify(ctx.calls),
    error ?? null,
  )
}

async function step(db: DB, kind: SyncKind, service: Service, fn: (ctx: Ctx) => Promise<number>): Promise<RunResult> {
  const ctx = newCtx()
  try {
    const items = await fn(ctx)
    record(db, kind, service, ctx, true, items)
    return { kind, service, ok: true, items }
  } catch (e) {
    const error = (e as Error).message || String(e)
    record(db, kind, service, ctx, false, 0, error)
    const key = `${kind}:${service}`
    if (Date.now() - (errAt.get(key) ?? 0) > 120_000) {
      errAt.set(key, Date.now())
      emit('error', service, `Ошибка: ${SYNC_TITLE[kind]}`, error, null, db)
      if (getAlerts(db).onError) void notify(`⚠️ MarketSync: ${SERVICE_META[service].name} — ${SYNC_TITLE[kind]}\n${error}`, db)
    }
    return { kind, service, ok: false, items: 0, error }
  }
}

const SYNC_TITLE: Record<SyncKind, string> = {
  orders: 'загрузка заказов',
  ms_orders: 'передача заказа в МойСклад',
  stock_pull: 'остатки из МойСклад',
  stock_push: 'обновление остатков',
  marking: 'передача кодов маркировки',
  status: 'статусы заказов',
}

export function logOrder(db: DB, orderId: number, service: Service, text: string, ok = true) {
  db.prepare('INSERT INTO order_log(order_id, ts, service, text, ok) VALUES(?,?,?,?,?)').run(orderId, Date.now(), service, text, ok ? 1 : 0)
}

interface ProductRow {
  id: number
  sku: string
  ym_sku: string | null
  name: string
  marked: number
  ms_id: string | null
}

function productIndex(db: DB) {
  const rows = db.prepare('SELECT id, sku, ym_sku, name, marked, ms_id FROM products').all() as ProductRow[]
  const m = new Map<string, ProductRow>()
  for (const r of rows) {
    m.set(r.sku, r)
    if (r.ym_sku) m.set(r.ym_sku, r)
  }
  return m
}

interface OrderRow {
  id: number
  channel: Channel
  ext_id: string
  number: string
  status: OrderStatus
  ms_id: string | null
  marking: string
  total: number
  city: string | null
}

// ───────────────────────── 1. Заказы с площадок ─────────────────────────

export async function syncOrders(ch: Channel, db: DB = getDb()): Promise<RunResult | null> {
  const conn = marketplace(ch, db)
  if (!conn) return null
  return step(db, 'orders', ch, async (ctx) => {
    const since = getSetting<number>(`since.${ch}`, Date.now() - 2 * 864e5, db)
    const startedAt = Date.now()
    const list = await conn.fetchOrders(since, ctx)
    if (conn.fetchStatuses) {
      const active = db.prepare(`SELECT ext_id FROM orders WHERE channel = ? AND status IN ('reserved','assembly','ready','shipped')`).all(ch) as { ext_id: string }[]
      const inList = new Set(list.map((o) => o.extId))
      const ids = active.map((a) => a.ext_id).filter((id) => !inList.has(id))
      if (ids.length) {
        const st = await conn.fetchStatuses(ids, ctx)
        for (const [extId, status] of st) list.push({ extId, number: extId, createdAt: 0, status, items: [] })
      }
    }
    let n = 0
    for (const ext of list) if (await applyExtOrder(db, ch, ext, ctx)) n++
    // окно с перекрытием 10 минут: повторно пришедшие заказы отсекаются по (channel, ext_id)
    setSetting(`since.${ch}`, startedAt - 10 * 60_000, db)
    return n
  })
}

/** Применить заказ площадки к базе. Возвращает true, если что-то изменилось. */
export async function applyExtOrder(db: DB, ch: Channel, ext: ExtOrder, ctx?: Ctx): Promise<boolean> {
  const cur = db.prepare('SELECT id, channel, ext_id, number, status, ms_id, marking, total, city FROM orders WHERE channel = ? AND ext_id = ?').get(ch, ext.extId) as OrderRow | undefined
  if (!cur) {
    const status = initialStatus(ext.status)
    if (!status || !ext.items.length) return false
    const idx = productIndex(db)
    const now = Date.now()
    const total = ext.items.reduce((s, i) => s + i.price * i.qty, 0)
    const needsMarking = status === 'new' && ext.items.some((i) => idx.get(i.sku)?.marked)
    const id = db.transaction(() => {
      const r = db
        .prepare('INSERT INTO orders(channel, ext_id, number, status, created_at, updated_at, city, total, marking) VALUES(?,?,?,?,?,?,?,?,?)')
        .run(ch, ext.extId, ext.number, status, ext.createdAt || now, now, ext.city ?? null, total, needsMarking ? 'waiting' : 'none')
      const oid = Number(r.lastInsertRowid)
      const ins = db.prepare('INSERT INTO order_items(order_id, product_id, sku, ext_item_id, qty, price) VALUES(?,?,?,?,?,?)')
      for (const it of ext.items) ins.run(oid, idx.get(it.sku)?.id ?? null, it.sku, it.extItemId, it.qty, it.price)
      logOrder(db, oid, ch, `Заказ получен: ${ext.items.length} поз. на ${rub(total)}`)
      return oid
    })()
    const first = idx.get(ext.items[0].sku)?.name ?? ext.items[0].sku
    const more = ext.items.length > 1 ? ` и ещё ${ext.items.length - 1}` : ''
    emit('order', ch, `Новый заказ · ${rub(total)}`, `${first}${more}${ext.city ? ` · ${ext.city}` : ''}`, id, db)
    const big = getAlerts(db).onBigOrder
    if (big && total >= big) void notify(`🛒 Крупный заказ ${SERVICE_META[ch].name} №${ext.number}: ${rub(total)}`, db)
    return true
  }

  const to = nextStatus(cur.status, ext.status)
  if (!to) return false
  await moveOrder(db, cur, to, ext.status, ctx)
  return true
}

async function moveOrder(db: DB, o: OrderRow, to: OrderStatus, ext: ExtStatus, ctx?: Ctx) {
  const ms = moysklad(db)
  const now = Date.now()
  let error: string | null = null
  if (to === 'cancelled') {
    if (o.ms_id && ms) {
      try {
        await ms.cancelOrder(o.ms_id, ctx)
        logOrder(db, o.id, 'ms', 'Резерв снят, заказ покупателя отменён')
      } catch (e) {
        error = `МойСклад: ${(e as Error).message}`
        logOrder(db, o.id, 'ms', `Не удалось снять резерв: ${(e as Error).message}`, false)
      }
    }
    db.prepare(`UPDATE codes SET status = 'free', order_id = NULL, item_id = NULL, updated_at = ? WHERE order_id = ? AND status IN ('assigned','sent')`).run(now, o.id)
    logOrder(db, o.id, o.channel, 'Заказ отменён на площадке', false)
    emit('cancel', o.channel, `Отмена заказа №${o.number}`, `${rub(o.total)} · резерв возвращён в продажу`, o.id, db)
  } else if (to === 'shipped' || (to === 'delivered' && o.status !== 'shipped')) {
    if (o.ms_id && ms) {
      try {
        await ms.shipOrder(o.ms_id, ctx)
        logOrder(db, o.id, 'ms', 'Создана отгрузка, товар списан со склада')
      } catch (e) {
        error = `МойСклад: ${(e as Error).message}`
        logOrder(db, o.id, 'ms', `Не удалось создать отгрузку: ${(e as Error).message}`, false)
      }
    }
    logOrder(db, o.id, o.channel, 'Передан в доставку')
    if (to === 'shipped') emit('ship', o.channel, `Отгружен заказ №${o.number}`, rub(o.total), o.id, db)
  }
  if (to === 'delivered') {
    db.prepare(`UPDATE codes SET status = 'sold', updated_at = ? WHERE order_id = ? AND status IN ('sent','assigned')`).run(now, o.id)
    logOrder(db, o.id, o.channel, 'Доставлен покупателю, коды выведены из оборота')
  }
  if (to === 'assembly') logOrder(db, o.id, o.channel, ext === 'processing' ? 'Площадка передала заказ в сборку' : 'Сборка')
  db.prepare('UPDATE orders SET status = ?, updated_at = ?, error = COALESCE(?, error) WHERE id = ?').run(to, now, error, o.id)
}

// ───────────────────────── 2. Заказы → МойСклад ─────────────────────────

export async function pushOrdersToMs(db: DB = getDb()): Promise<RunResult | null> {
  const ms = moysklad(db)
  if (!ms) return null
  const sync = getSync(db)
  const rows = db
    .prepare(`SELECT id, channel, ext_id, number, status, ms_id, marking, total, city FROM orders WHERE status = 'new' AND ms_id IS NULL AND (error IS NULL OR updated_at < ?) ORDER BY id LIMIT 40`)
    .all(Date.now() - 120_000) as OrderRow[]
  if (!rows.length) return step(db, 'ms_orders', 'ms', async () => 0)
  return step(db, 'ms_orders', 'ms', async (ctx) => {
    let n = 0
    for (const o of rows) {
      const items = db
        .prepare('SELECT i.sku, i.qty, i.price, p.ms_id FROM order_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.order_id = ?')
        .all(o.id) as { sku: string; qty: number; price: number; ms_id: string | null }[]
      const missing = items.filter((i) => !i.ms_id)
      if (missing.length) {
        const msg = `Не сопоставлен с МойСклад: ${missing.map((m) => m.sku).join(', ')}`
        db.prepare('UPDATE orders SET error = ?, updated_at = ? WHERE id = ?').run(msg, Date.now(), o.id)
        logOrder(db, o.id, 'ms', msg, false)
        continue
      }
      try {
        const r = await ms.createOrder(
          {
            externalCode: `${o.channel}-${o.ext_id}`,
            name: `${sync.msPrefix[o.channel] ?? o.channel.toUpperCase()}-${o.number}`,
            channel: o.channel,
            description: `${SERVICE_META[o.channel].name}, заказ ${o.number}${o.city ? `, ${o.city}` : ''}. Создан MarketSync.`,
            positions: items.map((i) => ({ msProductId: i.ms_id!, qty: i.qty, price: i.price })),
          },
          ctx,
        )
        db.prepare(`UPDATE orders SET ms_id = ?, ms_synced_at = ?, status = 'reserved', error = NULL, updated_at = ? WHERE id = ?`).run(r.id, Date.now(), Date.now(), o.id)
        logOrder(db, o.id, 'ms', r.created ? 'Создан заказ покупателя в МойСклад, товар в резерве' : 'Заказ уже был в МойСклад — связали без дубля')
        n++
      } catch (e) {
        const msg = (e as Error).message
        db.prepare('UPDATE orders SET error = ?, updated_at = ? WHERE id = ?').run(`МойСклад: ${msg}`, Date.now(), o.id)
        logOrder(db, o.id, 'ms', `Ошибка создания заказа: ${msg}`, false)
        throw e
      }
    }
    return n
  })
}

// ───────────────────────── 3. Маркировка ─────────────────────────

/** Пересчитать состояние маркировки заказа по назначенным кодам */
export function refreshMarking(db: DB, orderId: number): string {
  const o = db.prepare('SELECT marking FROM orders WHERE id = ?').get(orderId) as { marking: string } | undefined
  if (!o) return 'none'
  const lines = db
    .prepare(
      `SELECT i.id, i.qty AS need, (SELECT COUNT(*) FROM codes c WHERE c.item_id = i.id AND c.order_id = i.order_id AND c.status IN ('assigned','sent')) AS have
       FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = ? AND p.marked = 1`,
    )
    .all(orderId) as { need: number; have: number }[]
  const next = o.marking === 'error' && lines.every((l) => l.have >= l.need) ? 'ready' : markingState(lines, o.marking)
  if (next !== o.marking) db.prepare('UPDATE orders SET marking = ?, updated_at = updated_at WHERE id = ?').run(next, orderId)
  return next
}

export async function sendOrderMarking(db: DB, orderId: number, ctx?: Ctx): Promise<void> {
  const o = db.prepare('SELECT id, channel, ext_id, number, status, ms_id, marking, total, city FROM orders WHERE id = ?').get(orderId) as OrderRow
  const conn = marketplace(o.channel, db)
  if (!conn) throw new Error('Площадка не подключена')
  const items = db
    .prepare('SELECT i.ext_item_id AS extItemId, i.sku, c.cis, c.full FROM codes c JOIN order_items i ON i.id = c.item_id WHERE c.order_id = ? AND c.status = ?')
    .all(orderId, 'assigned') as MarkingItem[]
  try {
    await conn.sendMarking({ extId: o.ext_id }, items, ctx)
    db.prepare(`UPDATE codes SET status = 'sent', updated_at = ? WHERE order_id = ? AND status = 'assigned'`).run(Date.now(), orderId)
    db.prepare(`UPDATE orders SET marking = 'sent', error = NULL, updated_at = ? WHERE id = ?`).run(Date.now(), orderId)
    logOrder(db, orderId, o.channel, `Коды маркировки переданы площадке: ${items.length} шт.`)
    emit('marking', 'chz', `Коды переданы · №${o.number}`, `${items.length} шт. → ${SERVICE_META[o.channel].name}`, orderId, db)
  } catch (e) {
    const msg = (e as Error).message
    db.prepare(`UPDATE orders SET marking = 'error', error = ?, updated_at = ? WHERE id = ?`).run(msg, Date.now(), orderId)
    logOrder(db, orderId, o.channel, `Коды не приняты: ${msg}`, false)
    throw e
  }
}

export async function sendMarkings(db: DB = getDb()): Promise<RunResult[]> {
  if (!getSync(db).autoMarking) return []
  const rows = db.prepare(`SELECT id, channel FROM orders WHERE marking = 'ready' AND status = 'assembly' ORDER BY id LIMIT 30`).all() as { id: number; channel: Channel }[]
  const out: RunResult[] = []
  for (const ch of CHANNELS) {
    const mine = rows.filter((r) => r.channel === ch)
    if (!mine.length) continue
    out.push(
      await step(db, 'marking', ch, async (ctx) => {
        let n = 0
        let firstErr: Error | null = null
        for (const r of mine) {
          try {
            await sendOrderMarking(db, r.id, ctx)
            n++
          } catch (e) {
            firstErr ??= e as Error
          }
        }
        if (firstErr && n === 0) throw firstErr
        return n
      }),
    )
  }
  return out
}

/** Собранные заказы: маркировка не нужна или уже передана */
export function advanceAssembled(db: DB = getDb()): number {
  const rows = db.prepare(`SELECT id FROM orders WHERE status = 'assembly' AND marking IN ('none','sent') AND updated_at < ?`).all(Date.now() - 6000) as { id: number }[]
  for (const r of rows) {
    db.prepare(`UPDATE orders SET status = 'ready', updated_at = ? WHERE id = ?`).run(Date.now(), r.id)
    logOrder(db, r.id, 'ms', 'Заказ собран и упакован')
  }
  return rows.length
}

/** Демо: сборщик сам сканирует коды в части заказов, остальные ждут вас на странице «Маркировка» */
export function demoScanner(db: DB = getDb()): number {
  const rows = db
    .prepare(`SELECT id, channel, ext_id, created_at FROM orders WHERE status = 'assembly' AND marking IN ('waiting','partial') AND updated_at < ?`)
    .all(Date.now() - 8000) as { id: number; channel: Channel; ext_id: string; created_at: number }[]
  let n = 0
  for (const o of rows) {
    if (marketplace(o.channel, db)?.live) continue
    // часть заказов оставляем человеку (для демо экрана маркировки), но не дольше 20 минут — очередь не растёт бесконечно
    if (hash01(`${o.ext_id}:scan`) > 0.5 && Date.now() - o.created_at < 20 * 60_000) continue
    const lines = db
      .prepare(
        `SELECT i.id, i.product_id, i.qty - (SELECT COUNT(*) FROM codes c WHERE c.item_id = i.id AND c.status IN ('assigned','sent')) AS left
         FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = ? AND p.marked = 1`,
      )
      .all(o.id) as { id: number; product_id: number; left: number }[]
    for (const l of lines) {
      if (l.left <= 0) continue
      const free = db.prepare(`SELECT id FROM codes WHERE product_id = ? AND status = 'free' AND chz_status = 'INTRODUCED' LIMIT ?`).all(l.product_id, l.left) as { id: number }[]
      for (const c of free) db.prepare(`UPDATE codes SET status = 'assigned', order_id = ?, item_id = ?, updated_at = ? WHERE id = ?`).run(o.id, l.id, Date.now(), c.id)
    }
    const st = refreshMarking(db, o.id)
    if (st === 'ready') {
      logOrder(db, o.id, 'chz', 'Сборщик отсканировал коды маркировки')
      n++
    }
  }
  return n
}

// ───────────────────────── 4–5. Остатки ─────────────────────────

export async function pullStock(db: DB = getDb()): Promise<RunResult | null> {
  const ms = moysklad(db)
  if (!ms) return null
  if (!ms.live) return null // в демо остатки МойСклад и так лежат в базе
  return step(db, 'stock_pull', 'ms', async (ctx) => {
    const free = await ms.freeStock(ctx)
    const prods = db.prepare('SELECT id, ms_id FROM products WHERE ms_id IS NOT NULL').all() as { id: number; ms_id: string }[]
    const up = db.prepare(
      `INSERT INTO ms_stock(product_id, quantity, reserve, updated_at) VALUES(?,?,?,?)
       ON CONFLICT(product_id) DO UPDATE SET quantity = excluded.quantity, reserve = excluded.reserve, updated_at = excluded.updated_at
       WHERE ms_stock.quantity != excluded.quantity OR ms_stock.reserve != excluded.reserve`,
    )
    const before = new Map((db.prepare('SELECT product_id, quantity - reserve AS free FROM ms_stock').all() as { product_id: number; free: number }[]).map((r) => [r.product_id, r.free]))
    let n = 0
    db.transaction(() => {
      for (const p of prods) {
        const s = free.get(p.ms_id) ?? { quantity: 0, reserve: 0 }
        n += up.run(p.id, s.quantity, s.reserve, Date.now()).changes
      }
    })()
    // уведомление «товар заканчивается»: только в момент пересечения порога, а не на каждом цикле
    const low = getAlerts(db).onLowStock
    if (low > 0 && n) {
      const names = new Map((db.prepare('SELECT id, name, sku FROM products').all() as { id: number; name: string; sku: string }[]).map((r) => [r.id, r]))
      for (const p of prods) {
        const s = free.get(p.ms_id) ?? { quantity: 0, reserve: 0 }
        const was = before.get(p.id)
        const now = s.quantity - s.reserve
        if (was !== undefined && was > low && now <= low) {
          const pr = names.get(p.id)
          if (pr) void notify(`📦 Заканчивается: ${pr.name} (${pr.sku}) — свободно ${Math.max(0, now)} шт.`, db)
        }
      }
    }
    return n
  })
}

export async function pushStock(db: DB = getDb(), now = Date.now()): Promise<RunResult[]> {
  const sync = getSync(db)
  const rules = getRules(db)
  const conns = CHANNELS.filter((c) => sync.enabled[c]).map((c) => marketplace(c, db)).filter((c) => c !== null)
  if (!conns.length) return []
  const freeRows = db.prepare('SELECT product_id, quantity - reserve AS free FROM ms_stock').all() as { product_id: number; free: number }[]
  const pushedRows = db.prepare('SELECT product_id, channel, qty, pushed_at FROM channel_stock WHERE error IS NULL').all() as { product_id: number; channel: string; qty: number; pushed_at: number }[]
  const free = new Map(freeRows.map((r) => [r.product_id, r.free]))
  const pushed = new Map(pushedRows.map((r) => [`${r.product_id}:${r.channel}`, { qty: r.qty, at: r.pushed_at }]))
  const { changes } = stockDiff(free, pushed, conns.map((c) => c.channel), rules, now, conns.some((c) => c.live) ? 30_000 : 4_000)
  const prods = new Map((db.prepare('SELECT id, sku, ym_sku, wb_chrt_id FROM products').all() as { id: number; sku: string; ym_sku: string | null; wb_chrt_id: string | null }[]).map((p) => [p.id, p]))
  const out: RunResult[] = []
  const summary: string[] = []
  for (const conn of conns) {
    const mine = changes.filter((c) => c.channel === conn.channel)
    if (!mine.length) {
      out.push(await step(db, 'stock_push', conn.channel, async () => 0))
      continue
    }
    out.push(
      await step(db, 'stock_push', conn.channel, async (ctx) => {
        const items = mine.map((c) => {
          const p = prods.get(c.productId)!
          return { sku: conn.channel === 'ym' ? (p.ym_sku ?? p.sku) : p.sku, qty: c.to, ref: conn.channel === 'wb' ? (p.wb_chrt_id ?? undefined) : undefined, pid: c.productId }
        })
        const res = await conn.pushStocks(items, ctx)
        const ok = new Set(res.ok)
        const failed = new Map(res.failed.map((f) => [f.sku, f.error]))
        const up = db.prepare(
          `INSERT INTO channel_stock(product_id, channel, qty, pushed_at, error) VALUES(?,?,?,?,?)
           ON CONFLICT(product_id, channel) DO UPDATE SET qty = excluded.qty, pushed_at = excluded.pushed_at, error = excluded.error`,
        )
        db.transaction(() => {
          for (const it of items) {
            if (ok.has(it.sku)) up.run(it.pid, conn.channel, it.qty, Date.now(), null)
            else if (failed.has(it.sku)) db.prepare('UPDATE channel_stock SET error = ? WHERE product_id = ? AND channel = ?').run(failed.get(it.sku)!, it.pid, conn.channel)
          }
        })()
        if (res.ok.length) summary.push(`${SERVICE_META[conn.channel].name} ${res.ok.length}`)
        if (res.failed.length) throw new Error(`Отклонено ${res.failed.length}: ${res.failed[0].sku} — ${res.failed[0].error}`)
        return res.ok.length
      }),
    )
  }
  if (summary.length) emit('stock', 'ms', 'Остатки обновлены', `${summary.join(' · ')} поз.`, null, db)
  return out
}

/** Демо: время от времени на склад приходит поставка — с новыми кодами маркировки */
export function demoIncome(db: DB = getDb(), now = Date.now()): number {
  const ms = moysklad(db)
  if (!ms || ms.live) return 0
  const last = getSetting<number>('sim.income', 0, db)
  if (now - last < 75_000) return 0
  setSetting('sim.income', now, db)
  const low = db
    .prepare(`SELECT p.id, p.name, p.gtin, p.marked, s.quantity - s.reserve AS free FROM products p JOIN ms_stock s ON s.product_id = p.id ORDER BY free ASC, RANDOM() LIMIT 3`)
    .all() as { id: number; name: string; gtin: string; marked: number; free: number }[]
  const p = low[Math.floor(Math.random() * low.length)]
  if (!p || p.free > 6) return 0
  const qty = 6 + Math.floor(Math.random() * 14)
  db.prepare('UPDATE ms_stock SET quantity = quantity + ?, updated_at = ? WHERE product_id = ?').run(qty, now, p.id)
  if (p.marked) {
    const ins = db.prepare(`INSERT OR IGNORE INTO codes(cis, full, gtin, product_id, status, updated_at, chz_status) VALUES(?,?,?,?, 'free', ?, 'INTRODUCED')`)
    for (let i = 0; i < qty; i++) {
      const full = demoCode(p.gtin, now + i * 7919 + p.id)
      ins.run(full.slice(0, 31), full, p.gtin, p.id, now)
    }
  }
  emit('income', 'ms', `Приёмка на склад · +${qty} шт.`, p.name, null, db)
  return qty
}

// ───────────────────────── Цикл ─────────────────────────

export function prune(db: DB = getDb(), now = Date.now()) {
  db.prepare('DELETE FROM sync_runs WHERE started_at < ?').run(now - 7 * 864e5)
  db.prepare('DELETE FROM events WHERE ts < ?').run(now - 14 * 864e5)
}

export async function tick(db: DB = getDb()): Promise<RunResult[]> {
  if (g.__msLock) return []
  g.__msLock = true
  const out: RunResult[] = []
  const push = (r: RunResult | RunResult[] | null) => {
    if (Array.isArray(r)) out.push(...r)
    else if (r) out.push(r)
  }
  try {
    const sync = getSync(db)
    for (const ch of CHANNELS) if (sync.enabled[ch]) push(await syncOrders(ch, db))
    if (sync.enabled.ms) push(await pushOrdersToMs(db))
    if (isDemo()) demoScanner(db)
    push(await sendMarkings(db))
    advanceAssembled(db)
    if (sync.enabled.ms) push(await pullStock(db))
    if (isDemo()) demoIncome(db)
    push(await pushStock(db))
    if (Math.random() < 0.02) prune(db)
    setSetting('last_tick', Date.now(), db)
  } finally {
    g.__msLock = false
    touch('tick')
  }
  return out
}

/** Проверка подключения к службе (кнопка в настройках) */
export async function testConnection(service: Service, db: DB = getDb()): Promise<{ ok: boolean; message: string; ms: number; live: boolean }> {
  const ctx = newCtx()
  const t0 = Date.now()
  try {
    const conn = service === 'ms' ? moysklad(db) : service === 'chz' ? chzConn(db) : marketplace(service, db)
    if (!conn) return { ok: false, message: 'Ключи не заданы', ms: 0, live: false }
    const message = await conn.ping(ctx)
    return { ok: true, message, ms: Date.now() - t0, live: conn.live }
  } catch (e) {
    return { ok: false, message: (e as Error).message, ms: Date.now() - t0, live: true }
  }
}
