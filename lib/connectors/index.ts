// Выбор коннектора: если ключи заполнены — настоящий API, иначе (в демо-режиме) — симулятор.
import type { DB } from '../db'
import { getDb } from '../db'
import { getCredentials, isConfigured, isDemo } from '../settings'
import type { Channel } from '../types'
import { ChzLive } from './chz'
import { MsConnector } from './moysklad'
import { OzonConnector } from './ozon'
import { SimChz, SimMarketplace, SimMs } from './sim'
import type { ChzConnector, MarketplaceConnector, MoySkladConnector } from './types'
import { WbConnector } from './wb'
import { YmConnector } from './ym'

export function marketplace(ch: Channel, db: DB = getDb()): MarketplaceConnector | null {
  const c = getCredentials(db)
  if (isConfigured(ch, c)) {
    if (ch === 'ozon') return new OzonConnector(c.ozon)
    if (ch === 'wb') return new WbConnector(c.wb)
    return new YmConnector(c.ym)
  }
  return isDemo() ? new SimMarketplace(ch, db) : null
}

export function moysklad(db: DB = getDb()): MoySkladConnector | null {
  const c = getCredentials(db)
  if (isConfigured('ms', c)) return new MsConnector(c.ms)
  return isDemo() ? new SimMs(db) : null
}

export function chz(db: DB = getDb()): ChzConnector | null {
  const c = getCredentials(db)
  if (isConfigured('chz', c)) return new ChzLive(c.chz)
  return isDemo() ? new SimChz(db) : null
}
