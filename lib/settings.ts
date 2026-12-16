// Настройки и ключи доступа. Токены хранятся в базе зашифрованными (AES-256-GCM, ключ из ADMIN_SECRET),
// переменные окружения имеют приоритет — удобно для Docker/Amvera.
import crypto from 'node:crypto'
import type { DB } from './db'
import { getDb } from './db'
import { DEFAULT_RULES, type StockRules } from './stock'
import type { Service } from './types'

export interface Credentials {
  ozon: { clientId: string; apiKey: string; warehouseId: string }
  wb: { token: string; warehouseId: string }
  ym: { apiKey: string; campaignId: string }
  ms: { token: string; organizationId: string; storeId: string; agentId: string; salesChannelId: string; cancelStateId: string }
  chz: { token: string; inn: string }
}

export const EMPTY_CREDENTIALS: Credentials = {
  ozon: { clientId: '', apiKey: '', warehouseId: '' },
  wb: { token: '', warehouseId: '' },
  ym: { apiKey: '', campaignId: '' },
  ms: { token: '', organizationId: '', storeId: '', agentId: '', salesChannelId: '', cancelStateId: '' },
  chz: { token: '', inn: '' },
}

/** Поля, которые считаются секретами: в интерфейсе показываются маской */
export const SECRET_FIELDS: Record<Service, string[]> = {
  ozon: ['apiKey'],
  wb: ['token'],
  ym: ['apiKey'],
  ms: ['token'],
  chz: ['token'],
}

const ENV: Record<string, string> = {
  'ozon.clientId': 'OZON_CLIENT_ID',
  'ozon.apiKey': 'OZON_API_KEY',
  'ozon.warehouseId': 'OZON_WAREHOUSE_ID',
  'wb.token': 'WB_TOKEN',
  'wb.warehouseId': 'WB_WAREHOUSE_ID',
  'ym.apiKey': 'YM_API_KEY',
  'ym.campaignId': 'YM_CAMPAIGN_ID',
  'ms.token': 'MS_TOKEN',
  'ms.organizationId': 'MS_ORGANIZATION_ID',
  'ms.storeId': 'MS_STORE_ID',
  'ms.agentId': 'MS_AGENT_ID',
  'ms.salesChannelId': 'MS_SALES_CHANNEL_ID',
  'ms.cancelStateId': 'MS_CANCEL_STATE_ID',
  'chz.token': 'CHZ_TOKEN',
  'chz.inn': 'CHZ_INN',
}
export const envName = (service: Service, field: string) => ENV[`${service}.${field}`]

function key(): Buffer {
  const secret = process.env.ADMIN_SECRET || process.env.ADMIN_PASSWORD || 'marketsync-demo-secret'
  return crypto.createHash('sha256').update(`marketsync:settings:${secret}`).digest()
}

export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv)
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return `v1:${iv.toString('base64url')}:${c.getAuthTag().toString('base64url')}:${enc.toString('base64url')}`
}

export function decrypt(blob: string): string | null {
  try {
    const [v, iv, tag, data] = blob.split(':')
    if (v !== 'v1') return null
    const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'))
    d.setAuthTag(Buffer.from(tag, 'base64url'))
    return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8')
  } catch {
    return null // ключ сменился — секрет нужно ввести заново
  }
}

export function getSetting<T>(name: string, fallback: T, db: DB = getDb()): T {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(name) as { value: string } | undefined
  if (!row) return fallback
  try {
    return JSON.parse(row.value) as T
  } catch {
    return fallback
  }
}

export function setSetting(name: string, value: unknown, db: DB = getDb()) {
  db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(name, JSON.stringify(value))
}

export function getCredentials(db: DB = getDb()): Credentials {
  const stored = getSetting<Record<string, Record<string, string>>>('credentials', {}, db)
  const out = structuredClone(EMPTY_CREDENTIALS) as unknown as Record<string, Record<string, string>>
  for (const [svc, fields] of Object.entries(out)) {
    for (const f of Object.keys(fields)) {
      const env = process.env[ENV[`${svc}.${f}`] ?? '']
      let v = stored[svc]?.[f] ?? ''
      if (v && SECRET_FIELDS[svc as Service].includes(f)) v = decrypt(v) ?? ''
      fields[f] = env || v
    }
  }
  return out as unknown as Credentials
}

/** Сохранить поля одной службы. Пустая строка в секретном поле = «не менять». */
export function saveCredentials(service: Service, values: Record<string, string>, db: DB = getDb()) {
  const stored = getSetting<Record<string, Record<string, string>>>('credentials', {}, db)
  const cur = { ...(stored[service] ?? {}) }
  const allowed = Object.keys(EMPTY_CREDENTIALS[service])
  for (const [f, raw] of Object.entries(values)) {
    if (!allowed.includes(f)) continue
    const v = raw.trim()
    if (SECRET_FIELDS[service].includes(f)) {
      if (v === '') continue
      cur[f] = v === '-' ? '' : encrypt(v)
    } else cur[f] = v
  }
  stored[service] = cur
  setSetting('credentials', stored, db)
}

/** Служба подключена по-настоящему (иначе работает демо-симулятор) */
export function isConfigured(service: Service, c: Credentials = getCredentials()): boolean {
  switch (service) {
    case 'ozon':
      return !!(c.ozon.clientId && c.ozon.apiKey && c.ozon.warehouseId)
    case 'wb':
      return !!(c.wb.token && c.wb.warehouseId)
    case 'ym':
      return !!(c.ym.apiKey && c.ym.campaignId)
    case 'ms':
      return !!(c.ms.token && c.ms.organizationId && c.ms.storeId && c.ms.agentId)
    case 'chz':
      return !!c.chz.token
  }
}

export const isDemo = () => process.env.DEMO_MODE !== '0'

export interface SyncSettings {
  enabled: Record<Service, boolean>
  /** Интервал цикла синхронизации, секунд */
  interval: number
  /** Автоматически передавать коды маркировки, как только все коды по заказу отсканированы */
  autoMarking: boolean
  /** Префикс номера заказа в МойСклад */
  msPrefix: Record<string, string>
}

export const DEFAULT_SYNC: SyncSettings = {
  enabled: { ozon: true, wb: true, ym: true, ms: true, chz: true },
  interval: 20,
  autoMarking: true,
  msPrefix: { ozon: 'OZ', wb: 'WB', ym: 'YM' },
}

export const getSync = (db: DB = getDb()): SyncSettings => ({ ...DEFAULT_SYNC, ...getSetting<Partial<SyncSettings>>('sync', {}, db) })
export const getRules = (db: DB = getDb()): StockRules => {
  const r = getSetting<Partial<StockRules>>('rules', {}, db)
  return { buffer: { ...DEFAULT_RULES.buffer, ...r.buffer }, share: { ...DEFAULT_RULES.share, ...r.share }, minFree: r.minFree ?? DEFAULT_RULES.minFree }
}

export interface Alerts {
  telegramToken: string
  telegramChat: string
  onError: boolean
  onBigOrder: number
  onLowStock: number
}
export const DEFAULT_ALERTS: Alerts = { telegramToken: '', telegramChat: '', onError: true, onBigOrder: 20000, onLowStock: 2 }
