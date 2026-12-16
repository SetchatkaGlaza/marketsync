'use client'
// Матрица остатков: МойСклад → площадки. Фильтрация на клиенте (SKU немного).
import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { ago, num } from '@/lib/fmt'
import type { StockRow } from '@/lib/queries'
import { CHANNELS, SERVICE_META, productImg } from '@/lib/types'
import { Icon } from '../ui/Icon'
import { Svc } from '../ui/Svc'

type Mode = 'all' | 'low' | 'pending' | 'marked'

export function StockTable({ list }: { list: StockRow[] }) {
  const [q, setQ] = useState('')
  const [mode, setMode] = useState<Mode>('all')
  const [cat, setCat] = useState('')
  const cats = useMemo(() => [...new Set(list.map((r) => r.category))], [list])
  const rows = list.filter((r) => {
    if (cat && r.category !== cat) return false
    if (q && !`${r.name} ${r.sku}`.toLowerCase().includes(q.toLowerCase())) return false
    if (mode === 'low') return r.free <= 2
    if (mode === 'pending') return CHANNELS.some((c) => r.channels[c].qty !== r.channels[c].target)
    if (mode === 'marked') return r.marked
    return true
  })
  const maxQ = Math.max(1, ...list.map((r) => r.quantity))
  const MODES: [Mode, string][] = [
    ['all', 'Все'],
    ['low', 'Заканчиваются'],
    ['pending', 'Ждут отправки'],
    ['marked', 'С маркировкой'],
  ]
  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <div className="filters" style={{ padding: '14px 16px 0', marginBottom: 12 }}>
        <div className="seg" role="group" aria-label="Фильтр">
          {MODES.map(([m, l]) => (
            <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
              {mode === m && <motion.span layoutId="stock-seg" className="seg__bg" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              {l}
            </button>
          ))}
        </div>
        <select className="select" value={cat} onChange={(e) => setCat(e.target.value)} style={{ width: 160, height: 36, fontSize: 14 }} aria-label="Категория">
          <option value="">Все категории</option>
          {cats.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <span style={{ flex: 1 }} />
        <span style={{ position: 'relative' }}>
          <Icon name="search" size={15} style={{ position: 'absolute', left: 12, top: 11, color: 'var(--faint)' }} />
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Товар или артикул" style={{ paddingLeft: 34 }} aria-label="Поиск товара" />
        </span>
      </div>
      <div className="scroll-x">
        <table className="table stock-table">
          <thead>
            <tr>
              <th>Товар</th>
              <th className="r">
                <span className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                  <Svc s="ms" size={18} title={false} /> Склад / резерв
                </span>
              </th>
              {CHANNELS.map((c) => (
                <th key={c} className="r">
                  <span className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                    <Svc s={c} size={18} title={false} /> {SERVICE_META[c].short}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <motion.tr key={r.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 20) * 0.015 }}>
                <td>
                  <div className="row st-prod" style={{ gap: 12 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="thumb" src={productImg(r.image)!} alt="" width={40} height={40} loading="lazy" />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 500 }}>{r.name}</div>
                      <div className="row" style={{ gap: 6 }}>
                        <small className="faint mono">{r.sku}</small>
                        {r.marked && (
                          <span className="pill pill--plain" style={{ height: 18, fontSize: 10.5, padding: '0 6px', background: 'color-mix(in srgb, var(--c-chz) 16%, transparent)', color: 'var(--t-chz)' }}>
                            ЧЗ
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="r" data-l="МойСклад">
                  <div className="cell">
                    <b className={r.free <= 0 ? '' : undefined} style={{ color: r.free <= 0 ? 'var(--bad)' : r.free <= 2 ? 'var(--warn)' : undefined }}>
                      {num(r.free)} <span className="faint" style={{ fontWeight: 400 }}>своб.</span>
                    </b>
                    <small>
                      {num(r.quantity)} всего · {num(r.reserve)} резерв
                    </small>
                    <span className="qty-bar">
                      <i style={{ width: `${(r.quantity / maxQ) * 100}%`, background: 'linear-gradient(90deg, var(--c-ms), var(--brand-2))' }} />
                    </span>
                  </div>
                </td>
                {CHANNELS.map((c) => {
                  const ch = r.channels[c]
                  const pending = ch.qty !== ch.target
                  return (
                    <td key={c} className="r" data-l={SERVICE_META[c].short}>
                      <div className={`cell${ch.error ? ' is-err' : pending ? ' is-pending' : ch.target === 0 ? ' is-zero' : ''}`} title={ch.error ?? undefined}>
                        <b>
                          {pending && ch.qty !== null ? (
                            <>
                              <span className="faint" style={{ textDecoration: 'line-through', fontWeight: 400 }}>
                                {ch.qty}
                              </span>{' '}
                              → {ch.target}
                            </>
                          ) : (
                            (ch.qty ?? ch.target)
                          )}
                        </b>
                        <small suppressHydrationWarning>{ch.error ? 'ошибка' : pending ? 'в очереди' : ch.at ? ago(ch.at) : '—'}</small>
                      </div>
                    </td>
                  )
                })}
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <div className="empty">Ничего не найдено</div>}
    </div>
  )
}
