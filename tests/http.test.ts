import { afterEach, describe, expect, it } from 'vitest'
import { ApiError, newCtx, redact, request, retryDelay, setSleep } from '@/lib/http'
import { mockFetch } from './helpers'

let m: ReturnType<typeof mockFetch> | undefined
afterEach(() => m?.restore())
const slept: number[] = []
setSleep(async (ms) => void slept.push(ms))

describe('request', () => {
  it('повторяет при 429 с учётом X-Ratelimit-Retry и пишет журнал', async () => {
    slept.length = 0
    let n = 0
    m = mockFetch(() => (++n < 3 ? { status: 429, body: { message: 'too many' }, headers: { 'X-Ratelimit-Retry': '2' } } : { body: { ok: 1 } }))
    const ctx = newCtx()
    const r = await request('wb', { base: 'https://x.test', path: '/a', query: { q: 1, empty: '' } }, ctx)
    expect(r).toEqual({ ok: 1 })
    expect(slept).toEqual([2000, 2000])
    expect(ctx.calls.map((c) => c.status)).toEqual([429, 429, 200])
    expect(m.calls[0].url.search).toBe('?q=1')
  })

  it('не повторяет 400 и кидает ApiError с текстом площадки', async () => {
    m = mockFetch(() => ({ status: 400, body: { errors: [{ message: 'bad offer_id' }] } }))
    const e = (await request('ozon', { base: 'https://x.test', path: '/b', method: 'POST', body: {} }).catch((x: unknown) => x)) as ApiError
    expect(e).toBeInstanceOf(ApiError)
    expect(e.status).toBe(400)
    expect(e.message).toContain('bad offer_id')
    expect(m.calls).toHaveLength(1)
  })

  it('WB: 200 с {"error":true} — это ошибка', async () => {
    m = mockFetch(() => ({ body: { error: true, errorText: 'Склад не найден' } }))
    await expect(request('wb', { base: 'https://x.test', path: '/c', retries: 0 })).rejects.toThrow('Склад не найден')
  })

  it('сдаётся после заданного числа повторов', async () => {
    m = mockFetch(() => ({ status: 503 }))
    const ctx = newCtx()
    await expect(request('ym', { base: 'https://x.test', path: '/d', retries: 2 }, ctx)).rejects.toBeInstanceOf(ApiError)
    expect(ctx.calls).toHaveLength(3)
  })

  it('прячет токены в текстах ошибок', async () => {
    m = mockFetch(() => ({ status: 401, body: { message: 'token SECRET-123456 invalid' } }))
    const e = (await request('ms', { base: 'https://x.test', path: '/e', secrets: ['SECRET-123456'] }).catch((x: unknown) => x)) as ApiError
    expect(e.message).not.toContain('SECRET-123456')
    expect(redact('a SECRET b', ['SECRET'])).toBe('a *** b')
  })
})

it('retryDelay: экспонента без заголовков', () => {
  expect(retryDelay(null, 0)).toBeGreaterThanOrEqual(500)
  expect(retryDelay(null, 10)).toBeLessThan(8300)
  expect(retryDelay(new Response(null, { headers: { 'Retry-After': '3' } }), 0)).toBe(3000)
})
