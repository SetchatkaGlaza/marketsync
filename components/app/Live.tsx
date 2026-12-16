'use client'
// Живое соединение с сервером (SSE) + тосты. Любое изменение данных → мягкое обновление страницы.
import { AnimatePresence, motion } from 'motion/react'
import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { FeedEvent } from '@/lib/types'
import { Icon } from '../ui/Icon'

type Toast = { id: number; kind: 'ok' | 'bad' | 'info'; title: string; body?: string }
type Ctx = {
  connected: boolean
  subscribe: (fn: (e: FeedEvent) => void) => () => void
  toast: (kind: Toast['kind'], title: string, body?: string) => void
  lastEvent: number
}
const LiveCtx = createContext<Ctx>({ connected: false, subscribe: () => () => {}, toast: () => {}, lastEvent: 0 })
export const useLive = () => useContext(LiveCtx)

export function LiveProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [connected, setConnected] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [lastEvent, setLastEvent] = useState(0)
  const subs = useRef(new Set<(e: FeedEvent) => void>())
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastRefresh = useRef(0)

  const toast = useCallback((kind: Toast['kind'], title: string, body?: string) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t.slice(-3), { id, kind, title, body }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200)
  }, [])

  useEffect(() => {
    let es: EventSource | null = null
    let retry: ReturnType<typeof setTimeout>
    const refresh = () => {
      // не чаще раза в 2,5 с и не когда вкладка скрыта
      if (document.hidden) return
      // на странице настроек живое обновление не нужно — только мешает вводу
      if (location.pathname.startsWith('/app/settings')) return
      const wait = Math.max(0, 2500 - (Date.now() - lastRefresh.current))
      if (pending.current) return
      pending.current = setTimeout(() => {
        pending.current = null
        lastRefresh.current = Date.now()
        router.refresh()
      }, wait)
    }
    const open = () => {
      es = new EventSource('/api/events')
      es.addEventListener('hello', () => setConnected(true))
      es.addEventListener('feed', (m) => {
        const e = JSON.parse((m as MessageEvent).data) as FeedEvent
        setLastEvent(Date.now())
        subs.current.forEach((fn) => fn(e))
      })
      es.addEventListener('touch', refresh)
      es.onerror = () => {
        setConnected(false)
        es?.close()
        retry = setTimeout(open, 4000)
      }
    }
    open()
    const vis = () => !document.hidden && refresh()
    document.addEventListener('visibilitychange', vis)
    return () => {
      es?.close()
      clearTimeout(retry)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [router])

  const subscribe = useCallback((fn: (e: FeedEvent) => void) => {
    subs.current.add(fn)
    return () => void subs.current.delete(fn)
  }, [])

  const value = useMemo(() => ({ connected, subscribe, toast, lastEvent }), [connected, subscribe, toast, lastEvent])
  return (
    <LiveCtx.Provider value={value}>
      {children}
      <div className="toasts" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} className="toast" layout initial={{ opacity: 0, y: 20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 40 }} transition={{ type: 'spring', stiffness: 400, damping: 30 }}>
              <span style={{ color: t.kind === 'ok' ? 'var(--ok)' : t.kind === 'bad' ? 'var(--bad)' : 'var(--brand-2)', display: 'grid', marginTop: 1 }}>
                <Icon name={t.kind === 'ok' ? 'check' : t.kind === 'bad' ? 'alert' : 'sparkles'} />
              </span>
              <div>
                <b>{t.title}</b>
                {t.body && <span>{t.body}</span>}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </LiveCtx.Provider>
  )
}
