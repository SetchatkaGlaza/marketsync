// HTTP-клиент для API площадок: таймаут, повторы с паузой, учёт лимитов, журнал вызовов.
// Ozon и WB отвечают на превышение лимита 429, Яндекс Маркет — 420. WB иногда отвечает 200 с {"error": true}.
import type { Service } from './types'

export interface CallLog {
  service: Service
  method: string
  path: string
  status: number
  ms: number
  ok: boolean
  /** Смещение начала вызова от старта прогона, мс — для диаграммы-водопада */
  at: number
  error?: string
}

export class ApiError extends Error {
  constructor(
    public service: Service,
    public status: number,
    message: string,
    public body?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export interface Ctx {
  calls: CallLog[]
  startedAt: number
}
export const newCtx = (): Ctx => ({ calls: [], startedAt: Date.now() })

export interface RequestOpts {
  base: string
  path: string
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
  headers?: Record<string, string>
  query?: Record<string, string | number | undefined>
  body?: unknown
  timeoutMs?: number
  retries?: number
  /** Секреты, которые надо вырезать из текста ошибок перед записью в журнал */
  secrets?: string[]
}

type Sleep = (ms: number) => Promise<void>
let sleepImpl: Sleep = (ms) => new Promise((r) => setTimeout(r, ms))
/** Для тестов: мгновенные паузы */
export const setSleep = (fn: Sleep) => {
  sleepImpl = fn
}

const RETRY_STATUS = new Set([420, 429, 500, 502, 503, 504])

export function retryDelay(res: Response | null, attempt: number): number {
  const h = res?.headers
  const ra = h?.get('retry-after') ?? h?.get('x-ratelimit-retry') ?? h?.get('x-ratelimit-reset')
  if (ra && /^\d+(\.\d+)?$/.test(ra)) return Math.min(30_000, Number(ra) * 1000)
  return Math.min(8000, 500 * 2 ** attempt) + Math.floor(Math.random() * 200)
}

export function redact(text: string, secrets: string[] = []): string {
  let t = text
  for (const s of secrets) if (s && s.length > 4) t = t.split(s).join('***')
  return t.slice(0, 500)
}

export async function request<T = unknown>(service: Service, o: RequestOpts, ctx?: Ctx): Promise<T> {
  const method = o.method ?? 'GET'
  const url = new URL(o.base.replace(/\/$/, '') + o.path)
  for (const [k, v] of Object.entries(o.query ?? {})) if (v !== undefined && v !== '') url.searchParams.set(k, String(v))
  const retries = o.retries ?? 3
  let attempt = 0
  for (;;) {
    const t0 = Date.now()
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), o.timeoutMs ?? 20_000)
    let res: Response | null = null
    let status = 0
    let errText = ''
    try {
      res = await fetch(url, {
        method,
        headers: { Accept: 'application/json', ...(o.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...o.headers },
        body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
        signal: ac.signal,
      })
      status = res.status
      const raw = await res.text()
      let data: unknown = undefined
      if (raw) {
        try {
          data = JSON.parse(raw)
        } catch {
          data = raw
        }
      }
      const wbEnvelope = typeof data === 'object' && data !== null && (data as { error?: unknown }).error === true
      if (res.ok && !wbEnvelope) {
        ctx?.calls.push({ service, method, path: url.pathname, status, ms: Date.now() - t0, ok: true, at: t0 - (ctx?.startedAt ?? t0) })
        return data as T
      }
      errText = redact(extractMessage(data) || res.statusText || `HTTP ${status}`, o.secrets)
      ctx?.calls.push({ service, method, path: url.pathname, status, ms: Date.now() - t0, ok: false, at: t0 - (ctx?.startedAt ?? t0), error: errText })
      if (!RETRY_STATUS.has(status) || attempt >= retries) throw new ApiError(service, status, errText, data)
    } catch (e) {
      if (e instanceof ApiError) throw e
      errText = ac.signal.aborted ? 'Таймаут запроса' : redact(String((e as Error).message ?? e), o.secrets)
      ctx?.calls.push({ service, method, path: url.pathname, status: 0, ms: Date.now() - t0, ok: false, at: t0 - (ctx?.startedAt ?? t0), error: errText })
      if (attempt >= retries) throw new ApiError(service, 0, errText)
    } finally {
      clearTimeout(timer)
    }
    await sleepImpl(retryDelay(res, attempt))
    attempt++
  }
}

function extractMessage(data: unknown): string {
  if (!data) return ''
  if (typeof data === 'string') return data
  const d = data as Record<string, unknown>
  if (typeof d.message === 'string') return d.message
  if (typeof d.errorText === 'string') return d.errorText
  if (typeof d.detail === 'string') return d.detail
  if (Array.isArray(d.errors) && d.errors.length) {
    const e = d.errors[0] as Record<string, unknown>
    return String(e.error ?? e.message ?? JSON.stringify(e))
  }
  return JSON.stringify(data).slice(0, 300)
}

/** Пауза через подменяемый таймер (в тестах — мгновенная) */
export const pause = (ms: number) => sleepImpl(ms)
