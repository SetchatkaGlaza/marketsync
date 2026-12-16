'use client'
// Палитра команд (Ctrl/⌘+K): поиск заказа по номеру и быстрые переходы.
import { AnimatePresence, motion } from 'motion/react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { rub, when } from '@/lib/fmt'
import { STATUS_LABEL, type Channel, type OrderStatus } from '@/lib/types'
import { Icon, type IconName } from '../ui/Icon'
import { Svc } from '../ui/Svc'

type Hit = { id: number; channel: Channel; number: string; total: number; status: OrderStatus; created_at: number }
const PAGES: { label: string; href: string; icon: IconName }[] = [
  { label: 'Обзор', href: '/app', icon: 'grid' },
  { label: 'Заказы', href: '/app/orders', icon: 'box' },
  { label: 'Заказы с проблемами', href: '/app/orders?problem=1', icon: 'alert' },
  { label: 'Остатки', href: '/app/stock', icon: 'layers' },
  { label: 'Маркировка', href: '/app/marking', icon: 'scan' },
  { label: 'Журнал API', href: '/app/sync', icon: 'activity' },
  { label: 'Настройки и ключи API', href: '/app/settings', icon: 'settings' },
]

export function CommandPalette({ open, setOpen }: { open: boolean; setOpen: (v: boolean) => void }) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [sel, setSel] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(!open)
      }
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [open, setOpen])

  useEffect(() => {
    if (open) {
      setQ('')
      setSel(0)
      setTimeout(() => input.current?.focus(), 30)
    }
  }, [open])

  useEffect(() => {
    if (!q.trim()) return setHits([])
    const ctl = new AbortController()
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctl.signal })
        .then((r) => r.json())
        .then((d: Hit[]) => {
          setHits(d)
          setSel(0)
        })
        .catch(() => {})
    }, 140)
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
  }, [q])

  const pages = PAGES.filter((p) => !q.trim() || p.label.toLowerCase().includes(q.trim().toLowerCase()))
  const items: { key: string; go: string }[] = [...hits.map((h) => ({ key: `o${h.id}`, go: `/app/orders?open=${h.id}` })), ...pages.map((p) => ({ key: p.href, go: p.href }))]
  const go = (href: string) => {
    setOpen(false)
    router.push(href)
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSel((s) => Math.min(items.length - 1, s + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSel((s) => Math.max(0, s - 1))
    } else if (e.key === 'Enter' && items[sel]) go(items[sel].go)
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="cmd" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <motion.div className="cmd__box card" role="dialog" aria-label="Поиск" initial={{ opacity: 0, y: -16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.98 }} transition={{ type: 'spring', stiffness: 420, damping: 32 }}>
            <div className="cmd__in">
              <Icon name="search" />
              <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Номер заказа, например 18342, или раздел" aria-label="Поиск" />
              <span className="kbd">Esc</span>
            </div>
            <div className="cmd__list">
              {hits.length > 0 && <div className="cmd__group">Заказы</div>}
              {hits.map((h, i) => (
                <button key={h.id} className={`cmd__item${sel === i ? ' is-sel' : ''}`} onMouseEnter={() => setSel(i)} onClick={() => go(`/app/orders?open=${h.id}`)}>
                  <Svc s={h.channel} size={24} />
                  <span className="mono">{h.number}</span>
                  <span className={`pill st-${h.status}`}>{STATUS_LABEL[h.status]}</span>
                  <span className="faint" style={{ marginLeft: 'auto' }}>
                    {when(h.created_at)}
                  </span>
                  <b className="num">{rub(h.total)}</b>
                </button>
              ))}
              {pages.length > 0 && <div className="cmd__group">Перейти</div>}
              {pages.map((p, j) => {
                const i = hits.length + j
                return (
                  <button key={p.href} className={`cmd__item${sel === i ? ' is-sel' : ''}`} onMouseEnter={() => setSel(i)} onClick={() => go(p.href)}>
                    <Icon name={p.icon} size={17} />
                    {p.label}
                    <Icon name="chevron" size={15} style={{ marginLeft: 'auto', opacity: 0.5 }} />
                  </button>
                )
              })}
              {!items.length && <div className="empty">Ничего не найдено</div>}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
