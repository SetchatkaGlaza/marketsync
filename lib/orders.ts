// Переходы статусов заказа. Чистые функции — покрыты тестами.
import type { ExtStatus } from './connectors/types'
import type { OrderStatus } from './types'

/** Новый локальный статус по статусу площадки; null — ничего не меняем */
export function nextStatus(local: OrderStatus, ext: ExtStatus): OrderStatus | null {
  if (local === 'cancelled' || local === 'delivered') return null
  switch (ext) {
    case 'cancelled':
      return local === 'shipped' ? null : 'cancelled' // после отгрузки отмена — это уже возврат, его ведёт площадка
    case 'delivered':
      return 'delivered'
    case 'shipped':
      return local === 'shipped' ? null : 'shipped'
    case 'processing':
      return local === 'reserved' ? 'assembly' : null
    default:
      return null
  }
}

/** Начальный статус заказа, впервые увиденного у площадки */
export function initialStatus(ext: ExtStatus): OrderStatus | null {
  if (ext === 'cancelled') return null
  if (ext === 'shipped') return 'shipped'
  if (ext === 'delivered') return 'delivered'
  return 'new'
}

/** Состояние маркировки по позициям: сколько кодов нужно и сколько уже есть */
export function markingState(lines: { need: number; have: number }[], current: string): 'none' | 'waiting' | 'partial' | 'ready' | 'sent' | 'error' {
  if (current === 'sent') return 'sent'
  const need = lines.reduce((s, l) => s + l.need, 0)
  if (!need) return 'none'
  const have = lines.reduce((s, l) => s + Math.min(l.have, l.need), 0)
  if (have === 0) return 'waiting'
  return have >= need ? 'ready' : 'partial'
}
