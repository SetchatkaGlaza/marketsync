'use client'
// Карточка заказа: путь заказа, состав, коды маркировки, журнал обмена.
import { AnimatePresence, motion } from 'motion/react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useState, useTransition } from 'react'
import { retryOrder, sendMarkingNow } from '@/app/app/actions'
import { rub, when } from '@/lib/fmt'
import type { OrderDetail } from '@/lib/queries'
import { MARKING_LABEL, SERVICE_META, STATUS_LABEL, productImg, type MarkingState } from '@/lib/types'
import { Icon } from '../ui/Icon'
import { Svc } from '../ui/Svc'
import { useLive } from './Live'

const PIPE = ['new', 'reserved', 'assembly', 'ready', 'shipped'] as const

export function OrderDrawer() {
  const sp = useSearchParams()
  const router = useRouter()
  const path = usePathname()
  const id = Number(sp.get('open') ?? 0)
  const [data, setData] = useState<OrderDetail | null>(null)
  const [busy, start] = useTransition()
  const { toast, subscribe } = useLive()

  const load = useCallback(() => {
    if (!id) return
    fetch(`/api/orders/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => setData(null))
  }, [id])
  useEffect(() => {
    setData(null)
    load()
  }, [load])
  useEffect(() => subscribe((e) => e.orderId === id && load()), [subscribe, id, load])

  const close = () => {
    const next = new URLSearchParams(sp.toString())
    next.delete('open')
    router.replace(`${path}${next.size ? `?${next}` : ''}`, { scroll: false })
  }
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === 'Escape' && id && close()
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  })

  const o = data?.order
  const stepIdx = o ? PIPE.indexOf(o.status as (typeof PIPE)[number]) : -1
  const done = o && (o.status === 'delivered' ? 5 : stepIdx)

  return (
    <AnimatePresence>
      {id > 0 && (
        <>
          <motion.div key="bg" className="drawer-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} />
          <motion.aside key="dr" className="drawer" role="dialog" aria-label="Заказ" initial={{ x: '105%' }} animate={{ x: 0 }} exit={{ x: '105%' }} transition={{ type: 'spring', stiffness: 340, damping: 36 }}>
            <div className="drawer__head">
              {o ? <Svc s={o.channel} size={36} /> : <span className="skeleton" style={{ width: 36, height: 36 }} />}
              <div style={{ minWidth: 0, flex: 1 }}>
                <b className="mono" style={{ fontSize: 17 }}>
                  {o?.number ?? '…'}
                </b>
                <div className="faint" style={{ fontSize: 13 }}>
                  {o ? `${SERVICE_META[o.channel].name} · ${when(o.created_at)}${o.city ? ` · ${o.city}` : ''}` : 'Загрузка'}
                </div>
              </div>
              {o && <span className={`pill st-${o.status}`}>{STATUS_LABEL[o.status]}</span>}
              <button className="btn btn--icon btn--ghost" onClick={close} aria-label="Закрыть">
                <Icon name="x" />
              </button>
            </div>
            <div className="drawer__body">
              {!data ? (
                <div className="stack" style={{ gap: 12 }}>
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className="skeleton" style={{ height: 52 }} />
                  ))}
                </div>
              ) : (
                <>
                  {o!.status === 'cancelled' ? (
                    <div className="test-res bad" style={{ margin: 0 }}>
                      <Icon name="x" size={16} /> Заказ отменён на площадке, резерв в МойСклад снят
                    </div>
                  ) : (
                    <div className="pipe">
                      {PIPE.map((s, i) => (
                        <div key={s} className={`pipe__step${i < (done ?? 0) ? ' is-done' : i === done ? ' is-done is-now' : ''}`}>
                          <i />
                          {STATUS_LABEL[s]}
                        </div>
                      ))}
                    </div>
                  )}

                  {o!.error && (
                    <div className="test-res bad" style={{ margin: 0, alignItems: 'flex-start' }}>
                      <Icon name="alert" size={16} />
                      <span style={{ flex: 1 }}>{o!.error}</span>
                      <button
                        className="btn btn--sm"
                        disabled={busy}
                        onClick={() =>
                          start(async () => {
                            const r = await retryOrder(o!.id)
                            if (r.ok) toast('ok', 'Повтор', r.msg)
                            load()
                          })
                        }
                      >
                        Повторить
                      </button>
                    </div>
                  )}

                  <div className="grid g-1-1" style={{ gap: 10 }}>
                    <div className="card" style={{ padding: 14, borderRadius: 16 }}>
                      <small className="faint">Сумма</small>
                      <div className="display num" style={{ fontSize: 22, marginTop: 4 }}>
                        {rub(o!.total)}
                      </div>
                    </div>
                    <div className="card" style={{ padding: 14, borderRadius: 16 }}>
                      <small className="faint">МойСклад</small>
                      <div style={{ marginTop: 6 }} className="row">
                        {o!.ms_id ? (
                          <>
                            <Svc s="ms" size={22} />
                            <span className="mono" style={{ fontSize: 13 }}>
                              {o!.ms_id.slice(0, 8)}…
                            </span>
                          </>
                        ) : (
                          <span className="pill pill--warn">ещё не выгружен</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4>Состав · маркировка: {MARKING_LABEL[o!.marking as MarkingState] ?? o!.marking}</h4>
                    <div className="stack" style={{ gap: 8 }}>
                      {data.items.map((it) => (
                        <div key={it.id} className="card" style={{ padding: 12, borderRadius: 16 }}>
                          <div className="row" style={{ gap: 12 }}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {it.image && <img className="thumb" src={productImg(it.image)!} alt="" width={48} height={48} style={{ ['--s' as string]: '48px' }} />}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <b style={{ fontWeight: 550 }}>{it.name}</b>
                              <div className="faint mono" style={{ fontSize: 12 }}>
                                {it.sku} · {it.qty} × {rub(it.price)}
                              </div>
                            </div>
                            {it.marked ? (
                              <span className={`pill ${it.codes.length >= it.qty ? 'pill--ok' : 'pill--warn'}`}>
                                ЧЗ {it.codes.length}/{it.qty}
                              </span>
                            ) : (
                              <span className="pill pill--plain">без маркировки</span>
                            )}
                          </div>
                          {it.codes.length > 0 && (
                            <div className="stack" style={{ gap: 6, marginTop: 10 }}>
                              {it.codes.map((c) => (
                                <div key={c.cis} className="row" style={{ gap: 10, padding: '6px 8px', borderRadius: 10, background: 'var(--surface)' }}>
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={`/api/dm?c=${encodeURIComponent(c.full)}`} alt="" width={34} height={34} style={{ background: '#fff', borderRadius: 6, padding: 2 }} />
                                  <span className="mono" style={{ fontSize: 11.5, flex: 1, wordBreak: 'break-all' }}>
                                    {c.cis}
                                  </span>
                                  <span className={`pill ${c.status === 'sold' || c.status === 'sent' ? 'pill--ok' : 'pill--info'}`} style={{ fontSize: 11 }}>
                                    {c.status === 'sold' ? 'выбыл' : c.status === 'sent' ? 'передан' : 'в заказе'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    {['waiting', 'partial', 'ready', 'error'].includes(o!.marking) && ['new', 'reserved', 'assembly'].includes(o!.status) && (
                      <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
                        <Link href={`/app/marking?order=${o!.id}`} className="btn btn--sm">
                          <Icon name="scan" size={15} /> Сканировать коды
                        </Link>
                        {o!.marking === 'ready' && (
                          <button
                            className="btn btn--sm btn--primary"
                            disabled={busy}
                            onClick={() =>
                              start(async () => {
                                const r = await sendMarkingNow(o!.id)
                                if (r.ok) toast('ok', 'Маркировка', r.msg)
                                else toast('bad', 'Маркировка', r.error)
                                load()
                              })
                            }
                          >
                            <Icon name="send" size={15} /> Передать коды
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <h4>Журнал обмена</h4>
                    <div className="tl">
                      {data.log.map((l, i) => (
                        <motion.div key={i} className={`tl__item${l.ok ? '' : ' is-bad'}`} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}>
                          <Svc s={l.service} size={24} />
                          <div>
                            <p>{l.text}</p>
                            <small>{when(l.ts)}</small>
                          </div>
                        </motion.div>
                      ))}
                      {!data.log.length && <p className="faint">Записей нет</p>}
                    </div>
                  </div>
                </>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}
