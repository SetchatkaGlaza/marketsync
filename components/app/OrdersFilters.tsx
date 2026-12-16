'use client'
// Фильтры заказов: площадка, статус, поиск. Состояние — в адресной строке.
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { CHANNELS, SERVICE_META, STATUS_LABEL, type OrderStatus } from '@/lib/types'
import { Icon } from '../ui/Icon'
import { Svc } from '../ui/Svc'

export function OrdersFilters({ counts, problems }: { counts: Record<string, number>; problems: number }) {
  const router = useRouter()
  const path = usePathname()
  const sp = useSearchParams()
  const [q, setQ] = useState(sp.get('q') ?? '')
  const [pending, start] = useTransition()

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString())
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k)
      else next.set(k, v)
    }
    next.delete('page')
    next.delete('open')
    start(() => router.replace(`${path}?${next.toString()}`, { scroll: false }))
  }
  useEffect(() => {
    const t = setTimeout(() => {
      if ((sp.get('q') ?? '') !== q) set({ q })
    }, 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const ch = sp.get('channel') ?? ''
  const st = sp.get('status') ?? ''
  const pr = sp.get('problem') === '1'
  const active = (counts.new ?? 0) + (counts.reserved ?? 0) + (counts.assembly ?? 0) + (counts.ready ?? 0)
  const statuses: (OrderStatus | 'active')[] = ['active', 'new', 'reserved', 'assembly', 'ready', 'shipped', 'delivered', 'cancelled']

  return (
    <div style={{ display: 'grid', gap: 10, marginBottom: 16 }}>
      <div className="filters" style={{ margin: 0 }}>
        <button className="chip" aria-pressed={!ch} onClick={() => set({ channel: null })}>
          Все площадки
        </button>
        {CHANNELS.map((c) => (
          <button key={c} className="chip" aria-pressed={ch === c} onClick={() => set({ channel: ch === c ? null : c })}>
            <Svc s={c} size={18} title={false} /> {SERVICE_META[c].name}
          </button>
        ))}
        <span style={{ flex: 1 }} />
        <span className="of-search" style={{ position: 'relative' }}>
          <Icon name="search" size={15} style={{ position: 'absolute', left: 12, top: 11, color: 'var(--faint)' }} />
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Номер, город, артикул…" style={{ paddingLeft: 34 }} aria-label="Поиск заказов" />
        </span>
        {pending && <Icon name="refresh" size={16} className="spin" style={{ color: 'var(--faint)' }} />}
      </div>
      <div className="filters scroll-x no-sb" style={{ margin: 0, flexWrap: 'nowrap', paddingBottom: 2 }}>
        <button className="chip" aria-pressed={!st && !pr} onClick={() => set({ status: null, problem: null })}>
          Все
        </button>
        {statuses.map((s) => (
          <button key={s} className="chip" style={{ flex: 'none' }} aria-pressed={st === s} onClick={() => set({ status: st === s ? null : s, problem: null })}>
            {s === 'active' ? 'Активные' : STATUS_LABEL[s]} <b>{s === 'active' ? active : (counts[s] ?? 0)}</b>
          </button>
        ))}
        <button className="chip" style={{ flex: 'none', color: problems ? 'var(--bad)' : undefined }} aria-pressed={pr} onClick={() => set({ problem: pr ? null : '1', status: null })}>
          <Icon name="alert" size={14} /> С ошибками <b>{problems}</b>
        </button>
      </div>
    </div>
  )
}
