import { afterEach, describe, expect, it } from 'vitest'
import { decrypt, encrypt, getCredentials, getSetting, isConfigured, saveCredentials } from '@/lib/settings'
import { memDb } from './helpers'

afterEach(() => {
  delete process.env.WB_TOKEN
})

describe('ключи API', () => {
  it('шифрование AES-GCM туда и обратно, подделка не проходит', () => {
    const blob = encrypt('секрет')
    expect(blob.startsWith('v1:')).toBe(true)
    expect(decrypt(blob)).toBe('секрет')
    expect(decrypt(blob.slice(0, -2) + 'AA')).toBeNull()
  })

  it('секреты в базе только зашифрованы; пустое поле не затирает', () => {
    const db = memDb()
    saveCredentials('ozon', { clientId: '1', apiKey: 'top-secret', warehouseId: '2', junk: 'x' }, db)
    const raw = JSON.stringify(getSetting('credentials', {}, db))
    expect(raw).not.toContain('top-secret')
    expect(raw).not.toContain('junk')
    saveCredentials('ozon', { apiKey: '' }, db)
    const c = getCredentials(db)
    expect(c.ozon).toEqual({ clientId: '1', apiKey: 'top-secret', warehouseId: '2' })
    expect(isConfigured('ozon', c)).toBe(true)
    expect(isConfigured('wb', c)).toBe(false)
  })

  it('переменные окружения важнее базы', () => {
    const db = memDb()
    saveCredentials('wb', { token: 'from-db', warehouseId: '5' }, db)
    process.env.WB_TOKEN = 'from-env'
    expect(getCredentials(db).wb.token).toBe('from-env')
  })
})
