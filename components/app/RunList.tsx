'use client'
// Журнал прогонов синхронизации: строка-водопад, по клику — все HTTP-вызовы с таймингом.
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { ms, when } from '@/lib/fmt'
import type { RunView } from '@/lib/queries'
import { SYNC_LABEL } from '@/lib/types'
import { Icon } from '../ui/Icon'
import { Svc } from '../ui/Svc'

const MCOL: Record<string, string> = { GET: '#60a5fa', POST: '#a78bfa', PUT: '#22d3ee', DELETE: '#fb7185' }

export function RunList({ rows }: { rows: RunView[] }) {
  const [open, setOpen] = useState<number | null>(rows.find((r) => !r.ok)?.id ?? null)
  if (!rows.length) return <div className="empty">Прогонов пока нет</div>
  return (
    <div className="runs">
      {rows.map((r) => {
        const span = Math.max(1, r.duration_ms, ...r.calls.map((c) => c.at + c.ms))
        const isOpen = open === r.id
        return (
          <div key={r.id} className="run">
            <button className="run__head" onClick={() => setOpen(isOpen ? null : r.id)} aria-expanded={isOpen}>
              <span style={{ color: r.ok ? 'var(--ok)' : 'var(--bad)', display: 'grid' }}>
                <Icon name={r.ok ? 'check' : 'alert'} size={17} />
              </span>
              <Svc s={r.service} size={26} />
              <span style={{ minWidth: 0 }}>
                <b style={{ fontWeight: 550, display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{SYNC_LABEL[r.kind]}</b>
                <small className="faint" suppressHydrationWarning>
                  {when(r.started_at)} · {r.items} об.{r.error ? ` · ${r.error}` : ''}
                </small>
              </span>
              <span className="run__wf hide-t" aria-hidden="true">
                {r.calls.map((c, i) => (
                  <i key={i} style={{ left: `${(c.at / span) * 100}%`, width: `${(c.ms / span) * 100}%`, background: c.ok ? `var(--c-${c.service})` : 'var(--bad)', opacity: c.ok ? 0.85 : 1 }} />
                ))}
              </span>
              <span className="faint num hide-t" style={{ fontSize: 13 }}>
                {r.calls.length} выз.
              </span>
              <span className="num" style={{ fontSize: 13, textAlign: 'right' }}>
                {ms(r.duration_ms)}
              </span>
              <Icon name="chevronDown" size={16} style={{ transform: isOpen ? 'rotate(180deg)' : undefined, transition: 'transform .25s', color: 'var(--faint)' }} />
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} style={{ overflow: 'hidden' }}>
                  <div className="run__body">
                    {r.calls.map((c, i) => (
                      <div className="call mono" key={i} title={c.error}>
                        <b style={{ color: MCOL[c.method] ?? 'var(--text)' }}>{c.method}</b>
                        <span className="p">{c.path}</span>
                        <span style={{ color: c.ok ? 'var(--ok)' : c.status === 429 || c.status === 420 ? 'var(--warn)' : 'var(--bad)' }}>{c.status || 'ERR'}</span>
                        <span className="faint">{ms(c.ms)}</span>
                        <span className="call__track">
                          <motion.i
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{ delay: i * 0.05, duration: 0.4 }}
                            style={{ left: `${(c.at / span) * 100}%`, width: `${Math.max(1, (c.ms / span) * 100)}%`, background: c.ok ? `var(--c-${c.service})` : 'var(--bad)', transformOrigin: 'left' }}
                          />
                        </span>
                      </div>
                    ))}
                    {!r.calls.length && <span className="faint">Без HTTP-вызовов (нечего отправлять)</span>}
                    {r.error && (
                      <div className="test-res bad" style={{ marginTop: 6 }}>
                        <Icon name="alert" size={15} /> {r.error}
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )
      })}
    </div>
  )
}
