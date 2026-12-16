// Лента событий: пишется в базу и сразу рассылается подписчикам SSE (/api/events).
import { EventEmitter } from 'node:events'
import type { DB } from './db'
import { getDb } from './db'
import type { EventType, FeedEvent, Service } from './types'

const g = globalThis as unknown as { __msBus?: EventEmitter }
export const bus: EventEmitter = g.__msBus ?? (g.__msBus = new EventEmitter().setMaxListeners(200))

export function emit(type: EventType, service: Service, title: string, body = '', orderId: number | null = null, db: DB = getDb()): FeedEvent {
  const ts = Date.now()
  const r = db.prepare('INSERT INTO events(ts, type, service, title, body, order_id) VALUES(?,?,?,?,?,?)').run(ts, type, service, title, body, orderId)
  const ev: FeedEvent = { id: Number(r.lastInsertRowid), ts, type, service, title, body, orderId }
  bus.emit('event', ev)
  return ev
}

/** Сигнал «данные изменились» без записи в ленту — панель перечитает цифры */
export const touch = (what: string) => bus.emit('touch', what)

export function recentEvents(limit = 30, db: DB = getDb()): FeedEvent[] {
  return (db.prepare('SELECT id, ts, type, service, title, body, order_id AS orderId FROM events ORDER BY id DESC LIMIT ?').all(limit) as FeedEvent[])
}
