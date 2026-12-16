// Фоновый цикл синхронизации внутри процесса Next.js. Запускается один раз из instrumentation.ts.
import { getDb } from './db'
import { getSync, isConfigured, isDemo } from './settings'
import { tick } from './sync'
import { CHANNELS } from './types'

const g = globalThis as unknown as { __msTimer?: ReturnType<typeof setTimeout>; __msStarted?: boolean }

/** Интервал: в демо — каждые 5 секунд (чтобы панель жила), с настоящими ключами — из настроек (по умолчанию 20 с) */
export function nextDelay(): number {
  const db = getDb()
  const anyLive = CHANNELS.some((c) => isConfigured(c)) || isConfigured('ms')
  if (isDemo() && !anyLive) return 5000
  return Math.max(10, getSync(db).interval) * 1000
}

export function startScheduler() {
  if (g.__msStarted || process.env.SYNC_DISABLED === '1') return
  g.__msStarted = true
  const loop = async () => {
    try {
      await tick()
    } catch (e) {
      console.error('[sync]', e)
    }
    g.__msTimer = setTimeout(loop, nextDelay())
  }
  g.__msTimer = setTimeout(loop, 1500)
}

export function stopScheduler() {
  if (g.__msTimer) clearTimeout(g.__msTimer)
  g.__msStarted = false
}
