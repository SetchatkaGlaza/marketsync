'use client'
// Рабочее место сборщика: очередь заказов, поле сканера (USB-сканер «печатает» код и Enter), камера, коды по позициям.
import { AnimatePresence, motion } from 'motion/react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { demoScan, scanCode, sendMarkingNow, unassignCode } from '@/app/app/actions'
import { when } from '@/lib/fmt'
import type { MarkingOrder } from '@/lib/queries'
import { MARKING_LABEL, STATUS_LABEL, productImg, type MarkingState } from '@/lib/types'
import { Icon } from '../ui/Icon'
import { Svc } from '../ui/Svc'
import { useLive } from './Live'

type BD = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> }

export function MarkingDesk({ list, demo }: { list: MarkingOrder[]; demo: boolean }) {
  const sp = useSearchParams()
  const router = useRouter()
  const path = usePathname()
  const { toast } = useLive()
  const want = Number(sp.get('order') ?? 0)
  const [selId, setSelId] = useState<number>(want || list[0]?.id || 0)
  const sel = list.find((o) => o.id === selId) ?? list[0]
  const [code, setCode] = useState('')
  const [flash, setFlash] = useState<'' | 'ok' | 'bad'>('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, start] = useTransition()
  const [cam, setCam] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (want) setSelId(want)
  }, [want])
  useEffect(() => {
    input.current?.focus()
    setMsg(null)
  }, [sel?.id])

  const pick = (id: number) => {
    setSelId(id)
    const n = new URLSearchParams(sp.toString())
    n.set('order', String(id))
    router.replace(`${path}?${n}`, { scroll: false })
  }
  const result = (ok: boolean, text: string) => {
    setMsg({ ok, text })
    setFlash(ok ? 'ok' : 'bad')
    setTimeout(() => setFlash(''), 700)
    if (ok && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(40)
  }
  const submit = (raw: string) => {
    if (!sel || !raw.trim()) return
    start(async () => {
      const r = await scanCode(sel.id, raw)
      result(r.ok, r.message)
      if (r.ok) setCode('')
      if (r.marking === 'sent') toast('ok', `Заказ ${sel.number}`, 'Коды переданы на площадку')
      input.current?.focus()
    })
  }
  const demoOne = () =>
    sel &&
    start(async () => {
      const r = await demoScan(sel.id)
      if (r.code) setCode(r.code.split('\x1d')[0])
      result(r.ok, r.message)
      setTimeout(() => setCode(''), 900)
      if (r.marking === 'sent') toast('ok', `Заказ ${sel.number}`, 'Коды переданы на площадку')
    })

  if (!list.length)
    return (
      <div className="card empty" style={{ padding: 60 }}>
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ width: 64, height: 64, borderRadius: 20, display: 'grid', placeItems: 'center', background: 'var(--ok-bg)', color: 'var(--ok)' }}>
          <Icon name="check" size={30} />
        </motion.div>
        <b style={{ fontSize: 18, color: 'var(--text)' }}>Очередь пуста</b>
        Все коды маркировки переданы. Новые заказы с маркируемыми товарами появятся здесь автоматически.
      </div>
    )

  return (
    <div className="grid" style={{ gridTemplateColumns: 'minmax(260px, 340px) minmax(0, 1fr)', alignItems: 'start' }} data-mk-grid>
      <div className="mq">
        <div className="faint" style={{ fontSize: 12.5, fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase', padding: '0 4px' }}>
          Очередь · {list.length}
        </div>
        <AnimatePresence initial={false}>
          {list.map((o) => {
            const p = o.need ? Math.round((o.have / o.need) * 100) : 0
            return (
              <motion.button
                key={o.id}
                layout
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 30, height: 0, padding: 0, margin: 0 }}
                className={`mq__order${sel?.id === o.id ? ' is-on' : ''}`}
                onClick={() => pick(o.id)}
              >
                <div className="row" style={{ gap: 12 }}>
                  <span className={`ring${p >= 100 ? ' is-full' : ''}`} style={{ ['--p' as string]: p }}>
                    <span className="num">{p >= 100 ? <Icon name="check" size={15} /> : `${o.have}/${o.need}`}</span>
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="row" style={{ gap: 8 }}>
                      <Svc s={o.channel} size={20} />
                      <b className="mono" style={{ fontSize: 13.5 }}>
                        {o.number}
                      </b>
                    </div>
                    <div className="faint" style={{ fontSize: 12.5, marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {o.lines.map((l) => l.name.replace(/,.*/, '')).join(' · ')}
                    </div>
                  </div>
                  <span className={`pill ${o.marking === 'error' ? 'pill--bad' : o.marking === 'ready' ? 'pill--info' : 'pill--warn'}`} style={{ fontSize: 11 }}>
                    {MARKING_LABEL[o.marking as MarkingState]}
                  </span>
                </div>
              </motion.button>
            )
          })}
        </AnimatePresence>
      </div>

      {sel && (
        <motion.div key={sel.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="stack" style={{ gap: 16 }}>
          <div className={`card scanbox${flash ? ` flash-${flash}` : ''}`}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <div className="row" style={{ gap: 12 }}>
                <Svc s={sel.channel} size={36} />
                <div>
                  <b className="mono" style={{ fontSize: 17 }}>
                    {sel.number}
                  </b>
                  <div className="faint" style={{ fontSize: 13 }}>
                    {STATUS_LABEL[sel.status]} · {when(sel.created_at)} · нужно кодов: {sel.need}
                  </div>
                </div>
              </div>
              <div className="row" style={{ gap: 8 }}>
                {demo && (
                  <button className="btn btn--sm" onClick={demoOne} disabled={busy || sel.have >= sel.need}>
                    <Icon name="sparkles" size={15} /> Демо-скан
                  </button>
                )}
                <button className="btn btn--sm" onClick={() => setCam(true)}>
                  <Icon name="scan" size={15} /> Камера
                </button>
              </div>
            </div>
            <form
              className="scanbox__field"
              onSubmit={(e) => {
                e.preventDefault()
                submit(code)
              }}
            >
              <Icon name="barcode" style={{ color: 'var(--c-chz)' }} />
              <input ref={input} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Отсканируйте DataMatrix или вставьте код" aria-label="Код маркировки" autoComplete="off" spellCheck={false} />
              <button className="btn btn--sm btn--primary" disabled={busy || !code.trim()}>
                {busy ? <Icon name="refresh" size={15} className="spin" /> : <Icon name="arrowRight" size={15} />}
              </button>
            </form>
            <AnimatePresence mode="wait">
              {msg && (
                <motion.div key={msg.text} className={`test-res ${msg.ok ? 'ok' : 'bad'}`} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <Icon name={msg.ok ? 'check' : 'alert'} size={16} /> {msg.text}
                </motion.div>
              )}
            </AnimatePresence>
            {sel.error && !msg && (
              <div className="test-res bad">
                <Icon name="alert" size={16} /> {sel.error}
              </div>
            )}
          </div>

          {sel.lines.map((l) => (
            <div key={l.itemId} className="card card--pad">
              <div className="row" style={{ gap: 12, marginBottom: 14 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {l.image && <img className="thumb" src={productImg(l.image)!} alt="" width={48} height={48} style={{ ['--s' as string]: '48px' }} />}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ fontWeight: 550 }}>{l.name}</b>
                  <div className="faint mono" style={{ fontSize: 12 }}>
                    GTIN {l.gtin}
                  </div>
                </div>
                <span className={`pill ${l.codes.length >= l.qty ? 'pill--ok' : 'pill--warn'}`}>
                  {l.codes.length} / {l.qty}
                </span>
              </div>
              <div className="codes">
                <AnimatePresence initial={false}>
                  {l.codes.map((c) => (
                    <motion.div key={c.cis} className="code" layout initial={{ opacity: 0, scale: 0.9, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: 'spring', stiffness: 400, damping: 28 }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/dm?c=${encodeURIComponent(c.full)}`} alt="DataMatrix" width={54} height={54} />
                      <div style={{ minWidth: 0 }}>
                        <div className="mono">
                          <span style={{ color: 'var(--t-chz)' }}>01</span>
                          {c.cis.slice(2, 16)}
                          <span style={{ color: 'var(--t-chz)' }}>21</span>
                          {c.cis.slice(18)}
                        </div>
                        <small className="faint">{c.status === 'sent' ? 'передан на площадку' : 'проверен в ГИС МТ · в обороте'}</small>
                      </div>
                      {c.status === 'assigned' ? (
                        <button
                          className="btn btn--sm btn--icon btn--ghost btn--danger"
                          aria-label="Убрать код"
                          onClick={() =>
                            start(async () => {
                              const r = await unassignCode(sel.id, c.cis)
                              result(r.ok, r.ok ? (r.msg ?? '') : r.error)
                            })
                          }
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      ) : (
                        <Icon name="check" size={16} style={{ color: 'var(--ok)' }} />
                      )}
                    </motion.div>
                  ))}
                </AnimatePresence>
                {Array.from({ length: Math.max(0, l.qty - l.codes.length) }).map((_, i) => (
                  <div key={i} className="slot">
                    Ожидает скан · экземпляр {l.codes.length + i + 1}
                  </div>
                ))}
              </div>
            </div>
          ))}

          {sel.have >= sel.need && sel.marking !== 'sent' && (
            <motion.button
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="btn btn--primary btn--lg"
              disabled={busy}
              onClick={() =>
                start(async () => {
                  const r = await sendMarkingNow(sel.id)
                  if (r.ok) toast('ok', `Заказ ${sel.number}`, r.msg)
                  else toast('bad', 'Не удалось передать', r.error)
                })
              }
            >
              <Icon name="send" size={17} /> Передать коды на площадку
            </motion.button>
          )}
        </motion.div>
      )}
      <AnimatePresence>{cam && <Camera onClose={() => setCam(false)} onCode={(c) => (setCam(false), submit(c))} />}</AnimatePresence>
    </div>
  )
}

/** Сканирование камерой через BarcodeDetector (Chrome/Edge/Android). Где API нет — подсказка. */
function Camera({ onClose, onCode }: { onClose: () => void; onCode: (c: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [err, setErr] = useState('')
  const cb = useRef(onCode)
  cb.current = onCode
  useEffect(() => {
    let stream: MediaStream | null = null
    let raf = 0
    const W = window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => BD }
    if (!W.BarcodeDetector) {
      setErr('Браузер не поддерживает распознавание DataMatrix. Используйте USB/Bluetooth-сканер или Chrome на Android.')
      return
    }
    const det = new W.BarcodeDetector({ formats: ['data_matrix'] })
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' } })
      .then((s) => {
        stream = s
        if (!video.current) return
        video.current.srcObject = s
        void video.current.play()
        const loop = async () => {
          if (video.current && video.current.readyState >= 2) {
            const r = await det.detect(video.current).catch(() => [])
            if (r[0]?.rawValue) return cb.current(r[0].rawValue)
          }
          raf = requestAnimationFrame(loop)
        }
        loop()
      })
      .catch(() => setErr('Нет доступа к камере'))
    return () => {
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])
  return (
    <motion.div className="cmd" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div className="cmd__box card" initial={{ scale: 0.95 }} animate={{ scale: 1 }} style={{ padding: 16, width: 'min(480px, 100%)' }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <b>Наведите камеру на DataMatrix</b>
          <button className="btn btn--icon btn--ghost btn--sm" onClick={onClose} aria-label="Закрыть">
            <Icon name="x" />
          </button>
        </div>
        {err ? (
          <div className="test-res bad" style={{ margin: 0 }}>
            <Icon name="alert" size={16} /> {err}
          </div>
        ) : (
          <div className="dm-cam">
            <video ref={video} playsInline muted />
            <span />
          </div>
        )}
      </motion.div>
    </motion.div>
  )
}
