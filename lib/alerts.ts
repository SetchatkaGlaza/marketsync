// Уведомления в Telegram: ошибки синхронизации, крупные заказы, заканчивающиеся товары.
import type { DB } from './db'
import { getDb } from './db'
import { DEFAULT_ALERTS, getSetting, type Alerts } from './settings'

export const getAlerts = (db: DB = getDb()): Alerts => ({ ...DEFAULT_ALERTS, ...getSetting<Partial<Alerts>>('alerts', {}, db) })

const sent = new Map<string, number>()

/** Отправить сообщение; одинаковые тексты не чаще раза в 10 минут */
export async function notify(text: string, db: DB = getDb()): Promise<boolean> {
  const a = getAlerts(db)
  const token = process.env.TELEGRAM_BOT_TOKEN || a.telegramToken
  const chat = process.env.TELEGRAM_CHAT_ID || a.telegramChat
  if (!token || !chat) return false
  const now = Date.now()
  if ((sent.get(text) ?? 0) > now - 600_000) return false
  sent.set(text, now)
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(8000),
    })
    return r.ok
  } catch {
    return false
  }
}
