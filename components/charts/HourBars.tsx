'use client'
import { shopHour } from '@/lib/fmt'
// Заказы по часам: сегодня (столбики) против среднего за 14 дней (линия).
import { motion } from 'motion/react'
import { useState } from 'react'

export function HourBars({ today, avg }: { today: number[]; avg: number[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const now = shopHour()
  const max = Math.max(1, ...today, ...avg)
  const W = 480
  const H = 150
  const bw = W / 24
  const y = (v: number) => H - 18 - (v / max) * (H - 30)
  const line = avg.map((v, i) => `${i ? 'L' : 'M'}${i * bw + bw / 2},${y(v)}`).join(' ')
  return (
    <div className="chart" onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Заказы по часам сегодня и в среднем">
        <defs>
          <linearGradient id="hb-g" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8b5cf6" />
            <stop offset="1" stopColor="#22d3ee" stopOpacity=".5" />
          </linearGradient>
        </defs>
        {today.map((v, i) => (
          <g key={i} onPointerEnter={() => setHover(i)}>
            <rect x={i * bw} y={0} width={bw} height={H} fill="transparent" />
            <motion.rect
              x={i * bw + 3}
              width={bw - 6}
              rx={4}
              fill={i > now ? 'var(--surface-3)' : 'url(#hb-g)'}
              opacity={hover === null || hover === i ? 1 : 0.45}
              initial={{ y: H - 18, height: 0 }}
              animate={{ y: y(v), height: Math.max(i > now ? 2 : 3, H - 18 - y(v)) }}
              transition={{ delay: i * 0.025, type: 'spring', stiffness: 160, damping: 20 }}
            />
            {i % 3 === 0 && (
              <text x={i * bw + bw / 2} y={H - 3} textAnchor="middle" fontSize="10.5" fill="var(--faint)">
                {i}
              </text>
            )}
          </g>
        ))}
        <motion.path d={line} fill="none" stroke="var(--text)" strokeOpacity=".55" strokeWidth={1.5} strokeDasharray="4 4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} />
      </svg>
      {hover !== null && (
        <div className="chart__tip" style={{ left: `${Math.min(80, Math.max(20, ((hover + 0.5) / 24) * 100))}%`, minWidth: 140 }}>
          <b>
            {hover}:00–{hover + 1}:00
          </b>
          <div>
            <span>Сегодня</span>
            <b style={{ margin: 0 }}>{today[hover]}</b>
          </div>
          <div>
            <span>В среднем</span>
            <span>{avg[hover].toFixed(1).replace('.', ',')}</span>
          </div>
        </div>
      )}
    </div>
  )
}
