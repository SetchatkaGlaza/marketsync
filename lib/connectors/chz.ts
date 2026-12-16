// «Честный знак», True API ГИС МТ. Документация: https://markirovka.crpt.ru/api/v3/true-api (раздел «Документация API»).
// Токен выдаётся на 10 часов после подписи случайной строки УКЭП (GET /auth/key → POST /auth/simpleSignIn).
// Подпись делает КриптоПро на стороне клиента, поэтому MarketSync принимает готовый токен (CHZ_TOKEN) —
// его может обновлять отдельный сервис подписи по расписанию.
import { request, type Ctx } from '../http'
import { chunk } from '../stock'
import type { Credentials } from '../settings'
import type { ChzConnector, CisInfo } from './types'

export const CHZ_BASE = 'https://markirovka.crpt.ru/api/v3/true-api'

export class ChzLive implements ChzConnector {
  live = true
  constructor(private c: Credentials['chz']) {}

  async ping(ctx?: Ctx) {
    // проверяем токен безобидным запросом по пустому списку
    await request('chz', { base: CHZ_BASE, path: '/cises/info', method: 'POST', body: [], headers: { Authorization: `Bearer ${this.c.token}` }, secrets: [this.c.token], retries: 0 }, ctx).catch((e) => {
      if ((e as { status?: number }).status === 401) throw new Error('Токен ГИС МТ недействителен или истёк (живёт 10 часов)')
      if ((e as { status?: number }).status !== 400) throw e
    })
    return this.c.inn ? `ИНН ${this.c.inn}` : 'Токен принят'
  }

  async checkCodes(cis: string[], ctx?: Ctx): Promise<CisInfo[]> {
    const out: CisInfo[] = []
    for (const part of chunk(cis, 1000)) {
      const r = await request<{ cisInfo?: { requestedCis: string; cis: string; status: string; ownerInn?: string; productName?: string }; errorMessage?: string }[]>(
        'chz',
        { base: CHZ_BASE, path: '/cises/info', method: 'POST', body: part, headers: { Authorization: `Bearer ${this.c.token}` }, secrets: [this.c.token] },
        ctx,
      )
      for (const x of r) {
        if (x.cisInfo) out.push({ cis: x.cisInfo.requestedCis ?? x.cisInfo.cis, status: x.cisInfo.status, ownerInn: x.cisInfo.ownerInn, productName: x.cisInfo.productName })
        else out.push({ cis: '', status: 'UNKNOWN', error: x.errorMessage ?? 'код не найден' })
      }
    }
    return out
  }
}
