import { describe, expect, it } from 'vitest'
import { initialStatus, markingState, nextStatus } from '@/lib/orders'

describe('статусы заказа', () => {
  it('отмена до отгрузки отменяет, после — нет', () => {
    expect(nextStatus('assembly', 'cancelled')).toBe('cancelled')
    expect(nextStatus('shipped', 'cancelled')).toBeNull()
  })
  it('финальные статусы не меняются', () => {
    expect(nextStatus('delivered', 'cancelled')).toBeNull()
    expect(nextStatus('cancelled', 'delivered')).toBeNull()
  })
  it('продвижение вперёд', () => {
    expect(nextStatus('reserved', 'processing')).toBe('assembly')
    expect(nextStatus('ready', 'shipped')).toBe('shipped')
    expect(nextStatus('shipped', 'delivered')).toBe('delivered')
    expect(nextStatus('new', 'new')).toBeNull()
  })
  it('начальный статус', () => {
    expect(initialStatus('new')).toBe('new')
    expect(initialStatus('processing')).toBe('new')
    expect(initialStatus('cancelled')).toBeNull()
    expect(initialStatus('shipped')).toBe('shipped')
  })
})

describe('markingState', () => {
  it('считает по позициям', () => {
    expect(markingState([], 'none')).toBe('none')
    expect(markingState([{ need: 2, have: 0 }], 'none')).toBe('waiting')
    expect(markingState([{ need: 2, have: 1 }], 'waiting')).toBe('partial')
    expect(markingState([{ need: 2, have: 5 }, { need: 1, have: 0 }], 'partial')).toBe('partial')
    expect(markingState([{ need: 2, have: 2 }, { need: 1, have: 1 }], 'partial')).toBe('ready')
  })
  it('переданные коды не откатываются', () => {
    expect(markingState([{ need: 2, have: 0 }], 'sent')).toBe('sent')
  })
})
