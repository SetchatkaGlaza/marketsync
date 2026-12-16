'use server'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { checkCredentials, COOKIE, createSession, loginLimited, resetLoginLimit, SESSION_DAYS, verifySession } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { assignCode, demoNextCode, removeCode, type AssignResult } from '@/lib/marking'
import { getSetting, getSync, saveCredentials, setSetting, getRules, type Alerts, type SyncSettings } from '@/lib/settings'
import { getAlerts, notify } from '@/lib/alerts'
import { sendOrderMarking, testConnection, tick } from '@/lib/sync'
import { touch } from '@/lib/events'
import type { StockRules } from '@/lib/stock'
import { CHANNELS, type Service } from '@/lib/types'

async function guard() {
  const c = await cookies()
  if (!verifySession(c.get(COOKIE)?.value)) redirect('/login')
}
const refresh = () => revalidatePath('/app', 'layout')

export type Result = { ok: true; msg?: string } | { ok: false; error: string }
const fail = (e: unknown): Result => ({ ok: false, error: e instanceof Error ? e.message : 'Ошибка' })

export async function login(_: unknown, fd: FormData): Promise<{ error?: string }> {
  const h = await headers()
  const ip = h.get('x-forwarded-for')?.split(',')[0].trim() || 'local'
  if (loginLimited(ip)) return { error: 'Слишком много попыток. Подождите 15 минут.' }
  if (!checkCredentials(String(fd.get('user') ?? ''), String(fd.get('password') ?? ''))) return { error: 'Неверный логин или пароль' }
  resetLoginLimit(ip)
  const c = await cookies()
  c.set(COOKIE, createSession(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && (process.env.PUBLIC_URL ?? '').startsWith('https'),
    path: '/',
    maxAge: SESSION_DAYS * 86400,
  })
  const next = String(fd.get('next') ?? '')
  redirect(next.startsWith('/app') && !next.startsWith('//') ? next : '/app')
}

export async function logout() {
  ;(await cookies()).delete(COOKIE)
  redirect('/login')
}

/** Запустить цикл синхронизации вручную */
export async function syncNow(): Promise<Result> {
  await guard()
  try {
    const runs = await tick()
    refresh()
    if (!runs.length) return { ok: true, msg: 'Синхронизация уже идёт — данные обновятся через пару секунд' }
    const bad = runs.filter((r) => !r.ok)
    const items = runs.reduce((s, r) => s + r.items, 0)
    return bad.length ? { ok: false, error: `Ошибок: ${bad.length}. ${bad[0].error ?? ''}` } : { ok: true, msg: `Готово: ${runs.length} операций, ${items} объектов` }
  } catch (e) {
    return fail(e)
  }
}

export async function scanCode(orderId: number, raw: string): Promise<AssignResult> {
  await guard()
  const r = await assignCode(orderId, raw)
  refresh()
  return r
}

/** Демо: «отсканировать» следующий свободный код подходящего товара */
export async function demoScan(orderId: number): Promise<AssignResult & { code?: string }> {
  await guard()
  const code = demoNextCode(orderId)
  if (!code) return { ok: false, message: 'Все коды по заказу уже отсканированы' }
  const r = await assignCode(orderId, code)
  refresh()
  return { ...r, code }
}

export async function unassignCode(orderId: number, cis: string): Promise<Result> {
  await guard()
  const ok = removeCode(orderId, cis)
  refresh()
  return ok ? { ok: true, msg: 'Код возвращён в пул' } : { ok: false, error: 'Код уже передан на площадку' }
}

export async function sendMarkingNow(orderId: number): Promise<Result> {
  await guard()
  try {
    await sendOrderMarking(getDb(), orderId)
    refresh()
    const o = getDb().prepare('SELECT marking, error FROM orders WHERE id = ?').get(orderId) as { marking: string; error: string | null }
    return o.marking === 'sent' ? { ok: true, msg: 'Коды переданы на площадку' } : { ok: false, error: o.error ?? 'Не удалось передать коды' }
  } catch (e) {
    return fail(e)
  }
}

/** Повторить выгрузку заказа в МойСклад (сбросить ошибку) */
export async function retryOrder(orderId: number): Promise<Result> {
  await guard()
  getDb().prepare(`UPDATE orders SET error = NULL, marking = CASE WHEN marking = 'error' THEN 'ready' ELSE marking END, updated_at = ? WHERE id = ?`).run(Date.now(), orderId)
  touch('orders')
  refresh()
  return { ok: true, msg: 'Заказ поставлен в очередь, уйдёт в следующем цикле' }
}

export async function saveCreds(service: Service, values: Record<string, string>): Promise<Result> {
  await guard()
  try {
    saveCredentials(service, values)
    refresh()
    return { ok: true, msg: 'Ключи сохранены' }
  } catch (e) {
    return fail(e)
  }
}

export async function testConn(service: Service): Promise<{ ok: boolean; message: string; ms: number; live: boolean }> {
  await guard()
  return testConnection(service)
}

export async function toggleService(service: Service, enabled: boolean): Promise<Result> {
  await guard()
  const s = getSync()
  setSetting('sync', { ...s, enabled: { ...s.enabled, [service]: enabled } })
  refresh()
  return { ok: true, msg: enabled ? 'Синхронизация включена' : 'Синхронизация на паузе' }
}

export async function saveSync(patch: Partial<Pick<SyncSettings, 'interval' | 'autoMarking' | 'msPrefix'>>): Promise<Result> {
  await guard()
  const s = getSync()
  const interval = patch.interval === undefined ? s.interval : Math.min(3600, Math.max(10, Math.round(patch.interval)))
  setSetting('sync', { ...s, ...patch, interval })
  refresh()
  return { ok: true, msg: 'Настройки синхронизации сохранены' }
}

export async function saveRules(rules: StockRules): Promise<Result> {
  await guard()
  const clean: StockRules = {
    buffer: Object.fromEntries(CHANNELS.map((c) => [c, Math.max(0, Math.min(999, Math.round(Number(rules.buffer[c]) || 0)))])) as StockRules['buffer'],
    share: Object.fromEntries(CHANNELS.map((c) => [c, Math.max(0, Math.min(100, Math.round(Number(rules.share[c]) || 0)))])) as StockRules['share'],
    minFree: Math.max(0, Math.min(999, Math.round(Number(rules.minFree) || 0))),
  }
  setSetting('rules', clean)
  // пересчитать «целевые» остатки — уйдут в следующем цикле
  touch('stock')
  refresh()
  return { ok: true, msg: 'Правила остатков сохранены' }
}

export async function saveAlerts(a: Alerts): Promise<Result> {
  await guard()
  const cur = getAlerts()
  setSetting('alerts', {
    ...cur,
    ...a,
    telegramToken: a.telegramToken === '' ? cur.telegramToken : a.telegramToken === '-' ? '' : a.telegramToken.trim(),
    onBigOrder: Math.max(0, Number(a.onBigOrder) || 0),
    onLowStock: Math.max(0, Number(a.onLowStock) || 0),
  })
  refresh()
  return { ok: true, msg: 'Уведомления сохранены' }
}

export async function testAlert(): Promise<Result> {
  await guard()
  const ok = await notify('✅ MarketSync: тестовое уведомление. Всё настроено.')
  return ok ? { ok: true, msg: 'Сообщение отправлено в Telegram' } : { ok: false, error: 'Не отправлено: проверьте токен бота и chat id' }
}

/** Только для демо: вернуть базу к исходному состоянию */
export async function resetDemo(): Promise<Result> {
  await guard()
  if (process.env.DEMO_MODE === '0') return { ok: false, error: 'Недоступно в боевом режиме' }
  const { seedDemo, clearData } = await import('@/lib/seed')
  const db = getDb()
  const keep = getSetting('credentials', {}, db)
  const rules = getRules(db)
  clearData(db)
  seedDemo(db)
  setSetting('credentials', keep, db)
  setSetting('rules', rules, db)
  touch('reset')
  refresh()
  return { ok: true, msg: 'Демо-данные пересозданы' }
}
