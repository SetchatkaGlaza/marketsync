'use client'
// Водопад API-запросов одного цикла синхронизации.
import { motion } from 'motion/react'

const ROWS = [
  { s: 'Ozon', c: 'var(--c-ozon)', l: 0, w: 22, t: 'POST /v3/posting/fbs/list · 212 мс' },
  { s: 'WB', c: 'var(--c-wb)', l: 2, w: 16, t: 'GET /api/v3/orders/new · 164 мс' },
  { s: 'ЯМ', c: 'var(--c-ym)', l: 4, w: 20, t: '429 → повтор', bad: true },
  { s: 'ЯМ', c: 'var(--c-ym)', l: 30, w: 19, t: 'GET /orders · 198 мс' },
  { s: 'МС', c: 'var(--c-ms)', l: 52, w: 24, t: 'POST /entity/customerorder · 241 мс' },
  { s: 'МС', c: 'var(--c-ms)', l: 78, w: 14, t: 'GET /report/stock' },
]

export function Waterfall() {
  return (
    <div className="wf" aria-hidden="true">
      {ROWS.map((r, i) => (
        <div className="wf__row" key={i}>
          <span className="faint mono">{r.s}</span>
          <div className="wf__track">
            <motion.div
              className={`wf__bar${r.bad ? ' is-bad' : ''}`}
              style={{ left: `${r.l}%`, width: `${r.w + 18}%`, ['--c' as string]: r.c }}
              initial={{ scaleX: 0, opacity: 0 }}
              whileInView={{ scaleX: 1, opacity: 1 }}
              viewport={{ once: true }}
              transition={{ delay: 0.15 + i * 0.12, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className="mono">{r.t}</span>
            </motion.div>
          </div>
        </div>
      ))}
    </div>
  )
}
