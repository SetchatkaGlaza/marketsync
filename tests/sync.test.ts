import { describe, expect, it } from 'vitest'
import { assignCode, demoNextCode, removeCode } from '@/lib/marking'
import { clearData } from '@/lib/seed'
import { setSetting } from '@/lib/settings'
import { tick } from '@/lib/sync'
import { CHANNELS } from '@/lib/types'
import { memDb } from './helpers'

const count = (db: ReturnType<typeof memDb>, sql: string, ...a: unknown[]) => (db.prepare(sql).get(...a) as { n: number }).n

describe('демо-магазин', () => {
  it('seedDemo наполняет базу согласованными данными', () => {
    const db = memDb(true)
    expect(count(db, 'SELECT COUNT(*) n FROM products')).toBe(30)
    expect(count(db, 'SELECT COUNT(*) n FROM orders')).toBeGreaterThan(2000)
    expect(count(db, 'SELECT COUNT(*) n FROM ms_stock WHERE reserve > quantity')).toBe(0)
    expect(count(db, `SELECT COUNT(*) n FROM codes WHERE status = 'free'`)).toBeGreaterThan(100)
    expect(count(db, 'SELECT COUNT(*) n FROM sync_runs')).toBeGreaterThan(100)
  })

  it('clearData + seedDemo — повторный сброс без ошибок', async () => {
    const { seedDemo } = await import('@/lib/seed')
    const db = memDb(true)
    setSetting('rules', { keep: 1 }, db)
    clearData(db)
    expect(count(db, 'SELECT COUNT(*) n FROM orders')).toBe(0)
    expect(count(db, `SELECT COUNT(*) n FROM settings WHERE key = 'rules'`)).toBe(1)
    seedDemo(db)
    expect(count(db, 'SELECT COUNT(*) n FROM products')).toBe(30)
  })
})

describe('цикл синхронизации (симулятор)', () => {
  it('новые заказы попадают в МойСклад с резервом, остатки уходят на площадки', async () => {
    const db = memDb(true)
    for (const ch of CHANNELS) setSetting(`sim.gen.${ch}`, Date.now() - 5 * 60_000, db)
    const before = count(db, 'SELECT COUNT(*) n FROM orders')
    const runs = await tick(db)
    expect(runs.length).toBeGreaterThan(0)
    expect(runs.every((r) => typeof r.ok === 'boolean')).toBe(true)
    const kinds = new Set(runs.map((r) => r.kind))
    expect(kinds.has('orders')).toBe(true)
    // новые заказы появились и (почти все) получили ms_id
    const after = count(db, 'SELECT COUNT(*) n FROM orders')
    expect(after).toBeGreaterThanOrEqual(before)
    expect(count(db, `SELECT COUNT(*) n FROM orders WHERE status NOT IN ('cancelled') AND ms_id IS NULL AND created_at < ?`, Date.now() - 60_000)).toBe(0)
    // журнал обменов пишется
    expect(count(db, 'SELECT COUNT(*) n FROM sync_runs WHERE started_at > ?', Date.now() - 60_000)).toBeGreaterThan(0)
  })
})

describe('маркировка', () => {
  /** Свой заказ «в сборке» с двумя маркируемыми товарами — не зависим от случайной истории демо */
  const pickOrder = (db: ReturnType<typeof memDb>) => {
    const p = db.prepare(`SELECT p.id, p.sku, p.price FROM products p WHERE p.marked = 1 AND (SELECT COUNT(*) FROM codes c WHERE c.product_id = p.id AND c.status = 'free') >= 3 LIMIT 1`).get() as { id: number; sku: string; price: number }
    const now = Date.now()
    const id = Number(
      db
        .prepare(`INSERT INTO orders(channel, ext_id, number, status, created_at, updated_at, city, total, ms_id, ms_synced_at, marking) VALUES('wb', 'T-1', 'T-1', 'assembly', ?, ?, 'Вологда', ?, 'ms-1', ?, 'waiting')`)
        .run(now, now, p.price * 2, now).lastInsertRowid,
    )
    db.prepare('INSERT INTO order_items(order_id, product_id, sku, ext_item_id, qty, price) VALUES(?,?,?,?,2,?)').run(id, p.id, p.sku, 'X1', p.price)
    return { id }
  }

  it('скан кода: проверки, повтор, чужой GTIN, снятие', async () => {
    const db = memDb(true)
    setSetting('sync', { autoMarking: false }, db)
    const o = pickOrder(db)
    expect(o).toBeTruthy()
    if (!o) return
    const code = demoNextCode(o.id, db)!
    expect(code).toBeTruthy()

    const r = await assignCode(o.id, code, db)
    expect(r.ok).toBe(true)
    expect(['partial', 'ready']).toContain(r.marking)

    const again = await assignCode(o.id, code, db)
    expect(again.ok).toBe(false)

    expect((await assignCode(o.id, 'garbage', db)).ok).toBe(false)
    expect((await assignCode(o.id, '010460123456789721ABCDEFGHJKLMN', db)).message).toMatch(/контрольная|не относится/)

    expect(removeCode(o.id, code.slice(0, 31), db)).toBe(true)
    expect(count(db, `SELECT COUNT(*) n FROM codes WHERE cis = ? AND status = 'free'`, code.slice(0, 31))).toBe(1)
  })

  it('код из другого заказа не принимается', async () => {
    const db = memDb(true)
    setSetting('sync', { autoMarking: false }, db)
    const used = db.prepare(`SELECT c.full, c.gtin FROM codes c WHERE c.status = 'sent' LIMIT 1`).get() as { full: string; gtin: string } | undefined
    const o = pickOrder(db)
    if (!used || !o) return
    const r = await assignCode(o.id, used.full, db)
    expect(r.ok).toBe(false)
  })
})
