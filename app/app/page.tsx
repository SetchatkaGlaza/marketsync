import type { Metadata } from 'next'
import Link from 'next/link'
import { overview } from '@/lib/queries'
import { num, rub } from '@/lib/fmt'
import { CHANNELS, SERVICE_META, productImg, type Service } from '@/lib/types'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { Icon, type IconName } from '@/components/ui/Icon'
import { Spotlight } from '@/components/ui/Spotlight'
import { Svc } from '@/components/ui/Svc'
import { Spark } from '@/components/charts/Spark'
import { RevenueChart } from '@/components/charts/RevenueChart'
import { HourBars } from '@/components/charts/HourBars'
import { LiveFeed } from '@/components/app/LiveFeed'
import { LiveFlow } from '@/components/app/LiveFlow'
import { ServiceHealth } from '@/components/app/ServiceHealth'

export const metadata: Metadata = { title: 'Обзор' }
export const dynamic = 'force-dynamic'

function Delta({ now, prev }: { now: number; prev: number }) {
  if (!prev) return null
  const d = Math.round(((now - prev) / prev) * 100)
  return (
    <span className={`delta ${d >= 0 ? 'delta--up' : 'delta--down'}`}>
      <Icon name={d >= 0 ? 'arrowUp' : 'arrowDown'} size={12} stroke={2.4} />
      {Math.abs(d)}%
    </span>
  )
}

export default function OverviewPage() {
  const o = overview()
  const hour = new Date().getHours()
  const stats: Partial<Record<Service, string>> = {
    ozon: `${o.byChannelToday.ozon.orders} заказов сегодня`,
    wb: `${o.byChannelToday.wb.orders} заказов сегодня`,
    ym: `${o.byChannelToday.ym.orders} заказов сегодня`,
    ms: `${num(o.today.orders)} в резерве за день`,
    chz: o.waitingMarking ? `${o.waitingMarking} ждут коды` : 'очередь пуста',
  }
  const revSpark = o.days.slice(-14).map((d) => d.ozon + d.wb + d.ym)
  const ordSpark = o.days.slice(-14).map((d) => d.orders)
  const kpis: { label: string; icon: IconName; value: number; fmt: 'int' | 'rub'; foot: React.ReactNode; spark?: number[]; color?: string; href?: string }[] = [
    { label: 'Выручка сегодня', icon: 'zap', value: o.today.revenue, fmt: 'rub', spark: revSpark, color: '#8b5cf6', foot: <><Delta now={o.today.revenue} prev={o.yesterday.revenue} /> к этому времени вчера</> },
    { label: 'Заказов сегодня', icon: 'box', value: o.today.orders, fmt: 'int', spark: ordSpark, color: '#22d3ee', foot: <><Delta now={o.today.orders} prev={o.yesterday.orders} /> средний чек {rub(o.today.avg)}</> },
    { label: 'Ждут коды маркировки', icon: 'scan', value: o.waitingMarking, fmt: 'int', href: '/app/marking', foot: o.waitingMarking ? <span style={{ color: 'var(--t-chz)' }}>Отсканируйте до отгрузки →</span> : 'Все коды переданы' },
    { label: 'Ошибок API за сутки', icon: 'alert', value: o.errors24, fmt: 'int', href: '/app/sync?errors=1', foot: o.errors24 ? 'Повторы выполнены автоматически' : 'Обмен без сбоев' },
  ]
  const totalToday = CHANNELS.reduce((s, c) => s + o.byChannelToday[c].revenue, 0) || 1

  return (
    <>
      <div className="ph">
        <div>
          <h2 className="display">
            {hour < 6 ? 'Доброй ночи' : hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер'}, <span className="grad-text">NORDA</span>
          </h2>
          <p>{o.demo ? 'Демо-магазин: симулятор присылает заказы с трёх площадок каждые несколько секунд.' : 'Сводка по всем площадкам за сегодня.'}</p>
        </div>
        <Link href="/app/orders?status=active" className="btn">
          <Icon name="box" size={16} /> Активные заказы
        </Link>
      </div>

      <div className="grid g-kpi">
        {kpis.map((k) => {
          const inner = (
            <Spotlight className="kpi" style={{ height: '100%' }}>
              <div className="kpi__label">
                <span className="kpi__ico">
                  <Icon name={k.icon} size={15} />
                </span>
                {k.label}
              </div>
              <div className="kpi__val">
                <AnimatedNumber value={k.value} format={k.fmt} />
              </div>
              <div className="kpi__foot">{k.foot}</div>
              {k.spark && <Spark values={k.spark} color={k.color} id={k.icon} />}
            </Spotlight>
          )
          return k.href ? (
            <Link href={k.href} key={k.label}>
              {inner}
            </Link>
          ) : (
            <div key={k.label}>{inner}</div>
          )
        })}
      </div>

      <div className="grid g-2-1" style={{ marginTop: 16 }}>
        <section className="card card--pad" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="card__head">
            <div>
              <div className="card__title">
                <span className="live-dot" /> Потоки данных
              </div>
              <div className="card__sub">Каждая точка — реальное событие: заказ, остаток или код маркировки</div>
            </div>
          </div>
          <div style={{ flex: 1, display: 'grid', alignItems: 'center' }}>
            <LiveFlow stats={stats} />
          </div>
        </section>
        <section className="card card--pad">
          <div className="card__head">
            <div className="card__title">Сервисы</div>
            <Link href="/app/settings" className="btn btn--sm btn--ghost">
              Ключи API <Icon name="chevron" size={14} />
            </Link>
          </div>
          <ServiceHealth services={o.services} />
        </section>
      </div>

      <div className="grid g-2-1" style={{ marginTop: 16 }}>
        <section className="card card--pad">
          <div className="card__head" style={{ flexWrap: 'wrap' }}>
            <div>
              <div className="card__title">Выручка за 30 дней</div>
              <div className="card__sub">По площадкам, без отменённых заказов</div>
            </div>
            <div className="legend">
              {CHANNELS.map((c) => (
                <span key={c}>
                  <i style={{ background: `var(--c-${c})` }} />
                  {SERVICE_META[c].name}
                </span>
              ))}
            </div>
          </div>
          <RevenueChart days={o.days} />
          <div className="grid g-3" style={{ marginTop: 18, gap: 10 }}>
            {CHANNELS.map((c) => (
              <div key={c} className="row" style={{ padding: '10px 12px', borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <Svc s={c} size={30} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <b className="num">{rub(o.byChannelToday[c].revenue)}</b>
                    <small className="faint">{o.byChannelToday[c].orders} зак.</small>
                  </div>
                  <div className="bar" style={{ marginTop: 6, height: 4 }}>
                    <i style={{ width: `${(o.byChannelToday[c].revenue / totalToday) * 100}%`, background: `var(--c-${c})` }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="card card--pad">
          <div className="card__head">
            <div>
              <div className="card__title">События</div>
              <div className="card__sub">Обновляется в реальном времени</div>
            </div>
            <span className="live-dot" />
          </div>
          <LiveFeed initial={o.events} />
        </section>
      </div>

      <div className="grid g-3" style={{ marginTop: 16 }}>
        <section className="card card--pad">
          <div className="card__head">
            <div>
              <div className="card__title">Заказы по часам</div>
              <div className="card__sub">Сегодня и среднее за 2 недели (пунктир)</div>
            </div>
          </div>
          <HourBars today={o.hoursToday} avg={o.hoursAvg} />
        </section>
        <section className="card card--pad">
          <div className="card__head">
            <div className="card__title">Топ товаров за неделю</div>
          </div>
          <div className="plist">
            {o.top.map((p, i) => (
              <div className="plist__row" key={p.id}>
                <span className="row" style={{ gap: 8 }}>
                  <span className="faint num" style={{ width: 14, fontSize: 12 }}>
                    {i + 1}
                  </span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="thumb" src={productImg(p.image)!} alt="" width={40} height={40} loading="lazy" />
                </span>
                <span style={{ minWidth: 0 }}>
                  <b>{p.name}</b>
                  <small>{p.qty} шт.</small>
                </span>
                <b className="num" style={{ fontSize: 14 }}>
                  {rub(p.revenue)}
                </b>
              </div>
            ))}
          </div>
        </section>
        <section className="card card--pad">
          <div className="card__head">
            <div className="card__title">Заканчиваются</div>
            <Link href="/app/stock" className="btn btn--sm btn--ghost">
              Все остатки <Icon name="chevron" size={14} />
            </Link>
          </div>
          <div className="plist">
            {o.low.map((p) => (
              <div className="plist__row" key={p.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="thumb" src={productImg(p.image)!} alt="" width={40} height={40} loading="lazy" />
                <span style={{ minWidth: 0 }}>
                  <b>{p.name}</b>
                  <small className="mono">{p.sku}</small>
                </span>
                <span className={`pill ${p.free <= 0 ? 'pill--bad' : p.free <= 2 ? 'pill--warn' : 'pill--ok'}`}>{p.free <= 0 ? 'нет' : `${p.free} шт.`}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}
