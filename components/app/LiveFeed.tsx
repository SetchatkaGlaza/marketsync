'use client'
// Лента событий: начальные события с сервера + новые по SSE, с анимацией появления.
import { AnimatePresence, motion } from 'motion/react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ago } from '@/lib/fmt'
import type { EventType, FeedEvent } from '@/lib/types'
import { Icon, type IconName } from '../ui/Icon'
import { Svc } from '../ui/Svc'
import { useLive } from './Live'

const ICON: Record<EventType, [IconName, string]> = {
  order: ['plus', 'var(--ok)'],
  cancel: ['x', 'var(--bad)'],
  stock: ['layers', 'var(--brand-2)'],
  marking: ['scan', 'var(--c-chz)'],
  error: ['alert', 'var(--bad)'],
  ship: ['truck', 'var(--brand-text)'],
  income: ['warehouse', 'var(--c-ms)'],
  sync: ['refresh', 'var(--muted)'],
}

export function LiveFeed({ initial, limit = 30 }: { initial: FeedEvent[]; limit?: number }) {
  const { subscribe } = useLive()
  const [list, setList] = useState(initial)
  const [, setNow] = useState(0)
  useEffect(() => subscribe((e) => setList((l) => (l.some((x) => x.id === e.id) ? l : [e, ...l].slice(0, limit)))), [subscribe, limit])
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(t)
  }, [])
  if (!list.length) return <div className="empty">Событий пока нет</div>
  return (
    <div className="feed" aria-live="polite">
      <AnimatePresence initial={false}>
        {list.map((e) => {
          const [ico, col] = ICON[e.type] ?? ICON.sync
          const body = (
            <>
              <span className="feed__ico">
                <Svc s={e.service} size={30} />
                <i style={{ color: col }}>
                  <Icon name={ico} size={11} stroke={2.6} />
                </i>
              </span>
              <span style={{ minWidth: 0 }}>
                <b>{e.title}</b>
                {e.body && <p>{e.body}</p>}
              </span>
              <time dateTime={new Date(e.ts).toISOString()} suppressHydrationWarning>
                {ago(e.ts)}
              </time>
            </>
          )
          return (
            <motion.div
              key={e.id}
              layout
              initial={{ opacity: 0, height: 0, x: -12 }}
              animate={{ opacity: 1, height: 'auto', x: 0 }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              style={{ overflow: 'hidden' }}
            >
              {e.orderId ? (
                <Link href={`/app/orders?open=${e.orderId}`} className={`feed__item${e.type === 'error' ? ' is-error' : ''}`}>
                  {body}
                </Link>
              ) : (
                <div className={`feed__item${e.type === 'error' ? ' is-error' : ''}`}>{body}</div>
              )}
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
