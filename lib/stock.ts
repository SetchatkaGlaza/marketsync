// Расчёт остатков для площадок. Чистые функции — покрыты тестами.
import type { Channel } from './types'

export interface StockRules {
  /** Сколько штук держать «в запасе» и не показывать площадке */
  buffer: Record<Channel, number>
  /** Какую долю свободного остатка отдавать площадке, % */
  share: Record<Channel, number>
  /** Если свободно меньше — отдаём 0 всем площадкам (защита от пересорта) */
  minFree: number
}

export const DEFAULT_RULES: StockRules = {
  buffer: { ozon: 1, wb: 1, ym: 0 },
  share: { ozon: 100, wb: 100, ym: 100 },
  minFree: 1,
}

/** Остаток для одной площадки из свободного остатка МойСклад */
export function channelQty(free: number, ch: Channel, rules: StockRules): number {
  if (!Number.isFinite(free) || free < rules.minFree || free <= 0) return 0
  const shared = Math.floor((Math.max(0, free) * Math.min(100, Math.max(0, rules.share[ch]))) / 100)
  return Math.max(0, shared - Math.max(0, rules.buffer[ch]))
}

export interface StockChange {
  productId: number
  channel: Channel
  from: number | null
  to: number
}

/**
 * Что отправлять на площадки: только изменившиеся пары «товар–площадка».
 * Ozon просит не слать повтор без изменений и не чаще раза в 30 с на пару — учитываем lastPushedAt.
 */
export function stockDiff(
  free: Map<number, number>,
  pushed: Map<string, { qty: number; at: number }>,
  channels: Channel[],
  rules: StockRules,
  now = Date.now(),
  minIntervalMs = 30_000,
): { changes: StockChange[]; deferred: number } {
  const changes: StockChange[] = []
  let deferred = 0
  for (const [productId, f] of free) {
    for (const ch of channels) {
      const to = channelQty(f, ch, rules)
      const prev = pushed.get(`${productId}:${ch}`)
      if (prev && prev.qty === to) continue
      if (prev && now - prev.at < minIntervalMs) {
        deferred++
        continue
      }
      changes.push({ productId, channel: ch, from: prev ? prev.qty : null, to })
    }
  }
  return { changes, deferred }
}

/** Разбивка на пачки (Ozon — до 100 пар за запрос, WB — до 1000, Маркет — до 2000) */
export function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}
