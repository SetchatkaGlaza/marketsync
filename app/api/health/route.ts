// Проверка живости для Docker/Amvera: база открывается, последний цикл синхронизации — когда был.
import { getDb } from '@/lib/db'
import { getSetting } from '@/lib/settings'

export const dynamic = 'force-dynamic'

export function GET() {
  try {
    const db = getDb()
    const lastTick = getSetting<number>('last_tick', 0, db)
    return Response.json({ ok: true, lastTick: lastTick ? new Date(lastTick).toISOString() : null })
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 500 })
  }
}
