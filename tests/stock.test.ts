import { describe, expect, it } from 'vitest'
import { channelQty, chunk, DEFAULT_RULES, stockDiff, type StockRules } from '@/lib/stock'

const rules: StockRules = { buffer: { ozon: 1, wb: 2, ym: 0 }, share: { ozon: 100, wb: 50, ym: 100 }, minFree: 2 }

describe('channelQty', () => {
  it('применяет долю и буфер', () => {
    expect(channelQty(10, 'ozon', rules)).toBe(9)
    expect(channelQty(10, 'wb', rules)).toBe(3) // 50% от 10 = 5, минус буфер 2
    expect(channelQty(10, 'ym', rules)).toBe(10)
  })
  it('ниже минимального остатка — ноль всем', () => {
    expect(channelQty(1, 'ym', rules)).toBe(0)
    expect(channelQty(0, 'ozon', DEFAULT_RULES)).toBe(0)
  })
  it('не уходит в минус и переживает мусор', () => {
    expect(channelQty(2, 'wb', rules)).toBe(0)
    expect(channelQty(-5, 'ozon', rules)).toBe(0)
    expect(channelQty(Number.NaN, 'ozon', rules)).toBe(0)
    expect(channelQty(10, 'ozon', { ...rules, share: { ...rules.share, ozon: 250 } })).toBe(9)
  })
})

describe('stockDiff', () => {
  const now = 1_000_000
  it('шлёт только изменения', () => {
    const free = new Map([[1, 10]])
    const pushed = new Map([
      ['1:ozon', { qty: 9, at: 0 }],
      ['1:wb', { qty: 1, at: 0 }],
    ])
    const { changes, deferred } = stockDiff(free, pushed, ['ozon', 'wb', 'ym'], rules, now)
    expect(deferred).toBe(0)
    expect(changes).toEqual([
      { productId: 1, channel: 'wb', from: 1, to: 3 },
      { productId: 1, channel: 'ym', from: null, to: 10 },
    ])
  })
  it('откладывает пару, отправленную меньше 30 с назад (лимит Ozon)', () => {
    const r = stockDiff(new Map([[1, 5]]), new Map([['1:ozon', { qty: 9, at: now - 10_000 }]]), ['ozon'], rules, now)
    expect(r).toEqual({ changes: [], deferred: 1 })
  })
})

it('chunk режет на пачки', () => {
  expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
  expect(chunk([], 100)).toEqual([])
})
