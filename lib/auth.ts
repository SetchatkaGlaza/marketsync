// Вход в панель: один аккаунт из переменных окружения.
// Сессия — cookie «срок.подпись» (HMAC-SHA256), без таблицы сессий: переживает перезапуск, легко отозвать сменой ADMIN_SECRET.
import crypto from 'node:crypto'

export const COOKIE = 'ms_session'
export const SESSION_DAYS = 7

export const adminUser = () => process.env.ADMIN_USER || 'admin'

/** Пароль: ADMIN_PASSWORD, а в демо-режиме — общеизвестный demo12345. В боевом режиме без пароля вход закрыт. */
export function adminPassword(): string | null {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD
  return process.env.DEMO_MODE === '0' ? null : 'demo12345'
}

const secret = () => process.env.ADMIN_SECRET || `marketsync:${adminPassword() ?? crypto.randomUUID()}`

const hmac = (s: string) => crypto.createHmac('sha256', secret()).update(s).digest('base64url')

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

export function checkCredentials(user: string, password: string): boolean {
  const pass = adminPassword()
  if (!pass) return false
  // сравниваем оба поля, даже если логин не совпал, — время ответа не выдаёт, что именно неверно
  const u = safeEqual(user.trim().toLowerCase(), adminUser().toLowerCase())
  const p = safeEqual(password, pass)
  return u && p
}

export function createSession(now = Date.now()): string {
  const exp = String(now + SESSION_DAYS * 864e5)
  return `${exp}.${hmac(exp)}`
}

export function verifySession(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false
  const [exp, sig] = token.split('.')
  if (!exp || !sig || !/^\d+$/.test(exp)) return false
  if (Number(exp) < now) return false
  return safeEqual(sig, hmac(exp))
}

// Ограничение попыток входа: 8 за 15 минут с одного IP
const attempts = new Map<string, number[]>()
export function loginLimited(ip: string, now = Date.now()): boolean {
  const win = 15 * 60 * 1000
  const list = (attempts.get(ip) ?? []).filter((t) => now - t < win)
  list.push(now)
  attempts.set(ip, list)
  return list.length > 8
}
export const resetLoginLimit = (ip: string) => attempts.delete(ip)
