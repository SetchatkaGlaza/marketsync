'use client'
// Строка таблицы заказов: клик открывает карточку.
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { ReactNode } from 'react'

export function OrderRow({ id, children, fresh }: { id: number; children: ReactNode; fresh?: boolean }) {
  const router = useRouter()
  const path = usePathname()
  const sp = useSearchParams()
  const open = () => {
    const next = new URLSearchParams(sp.toString())
    next.set('open', String(id))
    router.replace(`${path}?${next}`, { scroll: false })
  }
  return (
    <tr className={`is-click${fresh ? ' is-fresh' : ''}`} onClick={open} onKeyDown={(e) => e.key === 'Enter' && open()} tabIndex={0}>
      {children}
    </tr>
  )
}
