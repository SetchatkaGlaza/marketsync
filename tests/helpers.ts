import { openDb, setDb, type DB } from '@/lib/db'
import { setSleep } from '@/lib/http'
import { seedDemo } from '@/lib/seed'

/** Чистая база в памяти; по желанию — с демо-магазином */
export function memDb(seed = false): DB {
  const db = openDb(':memory:')
  setDb(db)
  setSleep(async () => {})
  if (seed) seedDemo(db)
  return db
}

type Handler = (url: URL, init: RequestInit & { json?: unknown }) => { status?: number; body?: unknown; headers?: Record<string, string> }

/** Подмена fetch: обработчик получает URL и тело запроса, возвращает ответ. Все вызовы сохраняются. */
export function mockFetch(handler: Handler) {
  const calls: { url: URL; method: string; headers: Record<string, string>; json?: unknown }[] = []
  const orig = globalThis.fetch
  globalThis.fetch = (async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input))
    const json = init.body ? JSON.parse(String(init.body)) : undefined
    calls.push({ url, method: init.method ?? 'GET', headers: init.headers as Record<string, string>, json })
    const r = handler(url, { ...init, json })
    const status = r.status ?? 200
    return new Response(r.body === undefined || status === 204 ? null : typeof r.body === 'string' ? r.body : JSON.stringify(r.body), { status, headers: r.headers })
  }) as typeof fetch
  return { calls, restore: () => void (globalThis.fetch = orig) }
}
