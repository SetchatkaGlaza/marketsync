'use client'
// Настройки: ключи API по сервисам с проверкой подключения, параметры синхронизации, уведомления.
import { AnimatePresence, motion } from 'motion/react'
import { useState, useTransition } from 'react'
import { resetDemo, saveAlerts, saveCreds, saveSync, testAlert, testConn, toggleService } from '@/app/app/actions'
import { ms } from '@/lib/fmt'
import { SERVICE_META, type Service } from '@/lib/types'
import { Icon } from '../ui/Icon'
import { Svc } from '../ui/Svc'
import { useLive } from './Live'

export type FieldView = { key: string; label: string; hint?: string; secret: boolean; value: string; masked: string; env: string | null; full?: boolean }
export type ServiceView = { service: Service; live: boolean; enabled: boolean; fields: FieldView[]; docs: string; about: string }

function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => onChange(!on)} disabled={disabled} />
}

export function ServiceCard({ v }: { v: ServiceView }) {
  const { toast } = useLive()
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(v.fields.map((f) => [f.key, f.secret ? '' : f.value])))
  const [res, setRes] = useState<{ ok: boolean; message: string; ms: number; live: boolean } | null>(null)
  const [enabled, setEnabled] = useState(v.enabled)
  const [busy, start] = useTransition()
  const [testing, startTest] = useTransition()
  const dirty = v.fields.some((f) => (f.secret ? vals[f.key] !== '' : vals[f.key] !== f.value))
  return (
    <motion.div layout className="card svc-card">
      <div className="svc-card__head">
        <Svc s={v.service} size={38} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row" style={{ gap: 8 }}>
            <b>{SERVICE_META[v.service].name}</b>
            <span className={`pill ${v.live ? 'pill--ok' : 'pill--brand'}`} style={{ height: 22, fontSize: 11.5 }}>
              {v.live ? 'подключено по API' : 'демо-симулятор'}
            </span>
          </div>
          <small className="muted">{v.about}</small>
        </div>
        <Switch
          on={enabled}
          label={`Синхронизация ${SERVICE_META[v.service].name}`}
          onChange={(x) => {
            setEnabled(x)
            start(async () => {
              const r = await toggleService(v.service, x)
              if (r.ok) toast('ok', SERVICE_META[v.service].name, r.msg)
            })
          }}
        />
      </div>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault()
          start(async () => {
            const r = await saveCreds(v.service, vals)
            if (r.ok) {
              toast('ok', SERVICE_META[v.service].name, r.msg)
              setVals((s) => Object.fromEntries(Object.entries(s).map(([k, x]) => [k, v.fields.find((f) => f.key === k)?.secret ? '' : x])))
            } else toast('bad', 'Ошибка', r.error)
          })
        }}
      >
        {v.fields.map((f) => (
          <label key={f.key} className={`label${f.full ? ' full' : ''}`}>
            <span className="row" style={{ justifyContent: 'space-between' }}>
              {f.label}
              {f.env && (
                <span className="mono faint" style={{ fontSize: 11 }} title="Значение задано переменной окружения">
                  ENV {f.env}
                </span>
              )}
            </span>
            <input
              className="input mono"
              type={f.secret ? 'password' : 'text'}
              value={vals[f.key]}
              disabled={!!f.env}
              autoComplete="off"
              placeholder={f.secret ? (f.masked ? `сохранён ${f.masked} — оставьте пустым` : 'не задан') : f.hint}
              onChange={(e) => setVals((s) => ({ ...s, [f.key]: e.target.value }))}
            />
          </label>
        ))}
        <div className="full row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn--sm btn--primary" disabled={!dirty || busy}>
            <Icon name="check" size={15} /> Сохранить
          </button>
          <button
            type="button"
            className="btn btn--sm"
            disabled={testing}
            onClick={() =>
              startTest(async () => {
                setRes(null)
                setRes(await testConn(v.service))
              })
            }
          >
            <Icon name={testing ? 'refresh' : 'zap'} size={15} className={testing ? 'spin' : ''} /> Проверить подключение
          </button>
          <a className="btn btn--sm btn--ghost" href={v.docs} target="_blank" rel="noopener">
            Где взять ключи <Icon name="arrowUp" size={13} />
          </a>
        </div>
      </form>
      <AnimatePresence>
        {res && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <div className={`test-res ${res.ok ? 'ok' : 'bad'}`}>
              <Icon name={res.ok ? 'check' : 'alert'} size={16} />
              <span style={{ flex: 1 }}>
                {res.message}
              </span>
              {res.ms > 0 && <span className="num">{ms(res.ms)}</span>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export function SyncForm({ interval, autoMarking, demo }: { interval: number; autoMarking: boolean; demo: boolean }) {
  const { toast } = useLive()
  const [iv, setIv] = useState(interval)
  const [am, setAm] = useState(autoMarking)
  const [busy, start] = useTransition()
  const save = (patch: { interval?: number; autoMarking?: boolean }) =>
    start(async () => {
      const r = await saveSync(patch)
      if (r.ok) toast('ok', 'Синхронизация', r.msg)
    })
  return (
    <div className="card card--pad">
      <div className="card__head">
        <div className="card__title">
          <Icon name="refresh" size={16} /> Синхронизация
        </div>
      </div>
      <div className="set-row">
        <div>
          <b>Интервал цикла</b>
          <small>{demo ? 'В демо-режиме без ключей — каждые 5 секунд' : 'Секунд между проверками заказов и остатков'}</small>
        </div>
        <span className="row" style={{ gap: 8 }}>
          <input className="input num-in" type="number" min={10} max={3600} value={iv} onChange={(e) => setIv(Number(e.target.value))} aria-label="Интервал, секунд" />
          <button className="btn btn--sm" disabled={busy || iv === interval} onClick={() => save({ interval: iv })}>
            OK
          </button>
        </span>
      </div>
      <div className="set-row">
        <div>
          <b>Передавать коды автоматически</b>
          <small>Как только по заказу отсканированы все коды</small>
        </div>
        <Switch
          on={am}
          label="Автопередача кодов"
          onChange={(x) => {
            setAm(x)
            save({ autoMarking: x })
          }}
        />
      </div>
    </div>
  )
}

export function AlertsForm({ chat, hasToken, onError, onBigOrder, onLowStock }: { chat: string; hasToken: boolean; onError: boolean; onBigOrder: number; onLowStock: number }) {
  const { toast } = useLive()
  const [a, setA] = useState({ telegramToken: '', telegramChat: chat, onError, onBigOrder, onLowStock })
  const [busy, start] = useTransition()
  return (
    <div className="card card--pad">
      <div className="card__head">
        <div className="card__title">
          <Icon name="telegram" size={16} /> Уведомления в Telegram
        </div>
      </div>
      <div className="form-grid" style={{ marginTop: 0 }}>
        <label className="label">
          Токен бота
          <input className="input mono" type="password" value={a.telegramToken} placeholder={hasToken ? 'сохранён — оставьте пустым' : '123456:ABC…'} onChange={(e) => setA({ ...a, telegramToken: e.target.value })} autoComplete="off" />
        </label>
        <label className="label">
          Chat ID
          <input className="input mono" value={a.telegramChat} placeholder="-100…" onChange={(e) => setA({ ...a, telegramChat: e.target.value })} />
        </label>
      </div>
      <div className="set-row" style={{ marginTop: 8 }}>
        <div>
          <b>Ошибки API</b>
          <small>Сбой обмена после всех повторов</small>
        </div>
        <Switch on={a.onError} label="Ошибки API" onChange={(x) => setA({ ...a, onError: x })} />
      </div>
      <div className="set-row">
        <div>
          <b>Крупный заказ</b>
          <small>Сумма от, ₽ (0 — выключено)</small>
        </div>
        <input className="input num-in" style={{ width: '110px !important' }} type="number" min={0} value={a.onBigOrder} onChange={(e) => setA({ ...a, onBigOrder: Number(e.target.value) })} aria-label="Сумма крупного заказа" />
      </div>
      <div className="set-row">
        <div>
          <b>Товар заканчивается</b>
          <small>Свободный остаток не больше, шт.</small>
        </div>
        <input className="input num-in" type="number" min={0} value={a.onLowStock} onChange={(e) => setA({ ...a, onLowStock: Number(e.target.value) })} aria-label="Порог остатка" />
      </div>
      <div className="row" style={{ gap: 8, marginTop: 14 }}>
        <button
          className="btn btn--sm btn--primary"
          disabled={busy}
          onClick={() =>
            start(async () => {
              const r = await saveAlerts(a)
              if (r.ok) toast('ok', 'Уведомления', r.msg)
              setA((s) => ({ ...s, telegramToken: '' }))
            })
          }
        >
          <Icon name="check" size={15} /> Сохранить
        </button>
        <button
          className="btn btn--sm"
          disabled={busy}
          onClick={() =>
            start(async () => {
              const r = await testAlert()
              if (r.ok) toast('ok', 'Telegram', r.msg)
              else toast('bad', 'Telegram', r.error)
            })
          }
        >
          <Icon name="send" size={15} /> Тестовое сообщение
        </button>
      </div>
    </div>
  )
}

export function DemoReset() {
  const { toast } = useLive()
  const [busy, start] = useTransition()
  const [sure, setSure] = useState(false)
  return (
    <div className="card card--pad">
      <div className="card__head">
        <div className="card__title">
          <Icon name="sparkles" size={16} /> Демо-данные
        </div>
      </div>
      <p className="muted" style={{ fontSize: 14 }}>
        Пересоздать магазин NORDA: 30 дней заказов, остатки, коды маркировки и журнал. Ключи API и правила остатков сохранятся.
      </p>
      <button
        className={`btn btn--sm ${sure ? 'btn--danger' : ''}`}
        style={{ marginTop: 14 }}
        disabled={busy}
        onClick={() => {
          if (!sure) return setSure(true)
          start(async () => {
            const r = await resetDemo()
            setSure(false)
            if (r.ok) toast('ok', 'Демо', r.msg)
            else toast('bad', 'Демо', r.error)
          })
        }}
      >
        <Icon name={busy ? 'refresh' : 'trash'} size={15} className={busy ? 'spin' : ''} /> {sure ? 'Точно пересоздать?' : 'Сбросить демо'}
      </button>
    </div>
  )
}
