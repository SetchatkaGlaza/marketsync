// Назначение кодов маркировки на заказ: разбор DataMatrix, проверка GTIN и статуса в ГИС МТ, учёт по позициям.
import { chz } from './connectors'
import { CHZ_STATUS_LABEL } from './connectors/types'
import { parseCode, prettyCis } from './datamatrix'
import type { DB } from './db'
import { getDb } from './db'
import { touch } from './events'
import { newCtx } from './http'
import { getSync } from './settings'
import { logOrder, refreshMarking, sendOrderMarking } from './sync'

export interface AssignResult {
  ok: boolean
  message: string
  marking?: string
  product?: string
  cis?: string
}

export async function assignCode(orderId: number, raw: string, db: DB = getDb()): Promise<AssignResult> {
  const p = parseCode(raw)
  if (!p.ok) return { ok: false, message: p.error }
  const { code } = p
  const order = db.prepare('SELECT id, number, status, marking, channel FROM orders WHERE id = ?').get(orderId) as
    | { id: number; number: string; status: string; marking: string; channel: string }
    | undefined
  if (!order) return { ok: false, message: 'Заказ не найден' }
  if (!['new', 'reserved', 'assembly'].includes(order.status)) return { ok: false, message: 'Коды можно добавить только до отгрузки' }
  if (order.marking === 'sent') return { ok: false, message: 'Коды по заказу уже переданы площадке' }

  const line = db
    .prepare(
      `SELECT i.id, p.id AS pid, p.name, i.qty, (SELECT COUNT(*) FROM codes c WHERE c.item_id = i.id AND c.status IN ('assigned','sent')) AS have
       FROM order_items i JOIN products p ON p.id = i.product_id
       WHERE i.order_id = ? AND p.marked = 1 AND p.gtin = ? ORDER BY have ASC LIMIT 1`,
    )
    .get(orderId, code.gtin) as { id: number; pid: number; name: string; qty: number; have: number } | undefined
  if (!line) return { ok: false, message: `GTIN ${code.gtin} не относится к товарам этого заказа` }
  if (line.have >= line.qty) return { ok: false, message: `Для «${line.name}» все коды уже отсканированы` }

  const used = db.prepare('SELECT c.status, c.order_id, o.number FROM codes c LEFT JOIN orders o ON o.id = c.order_id WHERE c.cis = ?').get(code.cis) as
    | { status: string; order_id: number | null; number: string | null }
    | undefined
  if (used && used.order_id === orderId && used.status !== 'free') return { ok: false, message: 'Этот код уже в заказе' }
  if (used && used.status !== 'free') return { ok: false, message: used.number ? `Код уже использован в заказе №${used.number}` : 'Код уже выведен из оборота' }

  const conn = chz(db)
  if (conn) {
    const [info] = await conn.checkCodes([code.cis], newCtx())
    if (info.error) return { ok: false, message: `ГИС МТ: ${info.error}` }
    if (info.status !== 'INTRODUCED') return { ok: false, message: `ГИС МТ: код в статусе «${CHZ_STATUS_LABEL[info.status] ?? info.status}», продавать нельзя` }
  }

  const now = Date.now()
  db.prepare(
    `INSERT INTO codes(cis, full, gtin, product_id, status, order_id, item_id, updated_at, chz_status) VALUES(?,?,?,?, 'assigned', ?, ?, ?, 'INTRODUCED')
     ON CONFLICT(cis) DO UPDATE SET status = 'assigned', order_id = excluded.order_id, item_id = excluded.item_id, updated_at = excluded.updated_at`,
  ).run(code.cis, code.full, code.gtin, line.pid, orderId, line.id, now)
  logOrder(db, orderId, 'chz', `Отсканирован код ${prettyCis(code.cis).slice(0, 22)}…`)
  const marking = refreshMarking(db, orderId)
  touch('marking')

  if (marking === 'ready' && order.status === 'assembly' && getSync(db).autoMarking) {
    try {
      await sendOrderMarking(db, orderId, newCtx())
      return { ok: true, message: 'Все коды на месте — переданы площадке', marking: 'sent', product: line.name, cis: code.cis }
    } catch (e) {
      return { ok: true, message: `Коды собраны, но площадка ответила ошибкой: ${(e as Error).message}`, marking: 'error', product: line.name, cis: code.cis }
    }
  }
  return { ok: true, message: marking === 'ready' ? 'Все коды собраны' : `Код принят: ${line.name}`, marking, product: line.name, cis: code.cis }
}

export function removeCode(orderId: number, cis: string, db: DB = getDb()): boolean {
  const r = db.prepare(`UPDATE codes SET status = 'free', order_id = NULL, item_id = NULL, updated_at = ? WHERE cis = ? AND order_id = ? AND status = 'assigned'`).run(Date.now(), cis, orderId)
  if (r.changes) {
    const o = db.prepare('SELECT marking FROM orders WHERE id = ?').get(orderId) as { marking: string }
    if (o.marking === 'error') db.prepare(`UPDATE orders SET marking = 'partial' WHERE id = ?`).run(orderId)
    refreshMarking(db, orderId)
    logOrder(db, orderId, 'chz', 'Код убран из заказа')
    touch('marking')
  }
  return r.changes > 0
}

/** Демо: взять свободный код со склада для подсказки «отсканировать» */
export function demoNextCode(orderId: number, db: DB = getDb()): string | null {
  const row = db
    .prepare(
      `SELECT c.full FROM order_items i JOIN products p ON p.id = i.product_id JOIN codes c ON c.product_id = p.id AND c.status = 'free'
       WHERE i.order_id = ? AND p.marked = 1 AND i.qty > (SELECT COUNT(*) FROM codes x WHERE x.item_id = i.id AND x.status IN ('assigned','sent'))
       ORDER BY (c.chz_status = 'INTRODUCED') DESC, c.id LIMIT 1`,
    )
    .get(orderId) as { full: string } | undefined
  return row?.full ?? null
}
