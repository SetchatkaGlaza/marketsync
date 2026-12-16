'use client'
// Лента заказов на лендинге: каждые ~2 с сверху появляется новый заказ, «улетающий» в МойСклад.
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { rub } from '@/lib/fmt'
import type { Channel } from '@/lib/types'
import { Icon } from '../ui/Icon'
import { Svc } from '../ui/Svc'

const POOL: { ch: Channel; name: string; total: number }[] = [
  { ch: 'ozon', name: 'Кроссовки Nord Run, 42', total: 6990 },
  { ch: 'wb', name: 'Худи оверсайз Base, M', total: 3490 },
  { ch: 'ym', name: 'Пуховик Arctic, L', total: 12990 },
  { ch: 'wb', name: 'Футболка Core ×2', total: 2580 },
  { ch: 'ozon', name: 'Ботинки Taiga, 43', total: 9490 },
  { ch: 'ym', name: 'Термокружка Steel', total: 1490 },
  { ch: 'wb', name: 'Кеды Lite Canvas, 38', total: 3990 },
  { ch: 'ozon', name: 'Рюкзак Fjord 22 л', total: 4990 },
]
const pref: Record<Channel, string> = { ozon: 'OZ', wb: 'WB', ym: 'YM' }

export function MiniFeed() {
  const [rows, setRows] = useState(() => POOL.slice(0, 4).map((p, i) => ({ ...p, id: 4 - i, n: 18240 - i })))
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let k = 4
    const t = setInterval(() => {
      k++
      setRows((r) => [{ ...POOL[k % POOL.length], id: k + 1, n: 18236 + k }, ...r].slice(0, 5))
    }, 2100)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="mini-feed" aria-hidden="true">
      <AnimatePresence initial={false}>
        {rows.map((r, i) => (
          <motion.div
            key={r.id}
            layout
            className="mini-feed__row"
            initial={{ opacity: 0, y: -26, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            <Svc s={r.ch} size={24} />
            <span className="mono faint hide-s">
              {pref[r.ch]}-{r.n}
            </span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
            <b className="num hide-s">{rub(r.total)}</b>
            <span className="row" style={{ gap: 6 }}>
              <Icon name="arrowRight" size={14} className="arrow" />
              {i === 0 ? (
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5, type: 'spring' }} style={{ display: 'grid' }}>
                  <Svc s="ms" size={22} />
                </motion.span>
              ) : (
                <Svc s="ms" size={22} />
              )}
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
