'use client'
import { motion } from 'motion/react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, useTransition, type ReactNode } from 'react'
import { logout, syncNow } from '@/app/app/actions'
import { Icon, type IconName } from '../ui/Icon'
import { Logo, LogoMark } from '../ui/Logo'
import { ThemeToggle } from '../ui/ThemeToggle'
import { CommandPalette } from './CommandPalette'
import { LiveProvider, useLive } from './Live'

const NAV: { href: string; label: string; short: string; icon: IconName; badge?: 'marking' | 'problems' }[] = [
  { href: '/app', label: 'Обзор', short: 'Обзор', icon: 'grid' },
  { href: '/app/orders', label: 'Заказы', short: 'Заказы', icon: 'box', badge: 'problems' },
  { href: '/app/stock', label: 'Остатки', short: 'Остатки', icon: 'layers' },
  { href: '/app/marking', label: 'Маркировка', short: 'Коды', icon: 'scan', badge: 'marking' },
  { href: '/app/sync', label: 'Журнал API', short: 'Журнал', icon: 'activity' },
  { href: '/app/settings', label: 'Настройки', short: 'Ещё', icon: 'settings' },
]

export function Shell(props: { children: ReactNode; badges: { marking: number; problems: number }; demo: boolean; liveCount: number }) {
  return (
    <LiveProvider>
      <ShellInner {...props} />
    </LiveProvider>
  )
}

function ShellInner({ children, badges, demo, liveCount }: { children: ReactNode; badges: { marking: number; problems: number }; demo: boolean; liveCount: number }) {
  const path = usePathname()
  const { connected, toast } = useLive()
  const [busy, start] = useTransition()
  const [palette, setPalette] = useState(false)
  const active = (href: string) => (href === '/app' ? path === '/app' : path.startsWith(href))
  const current = NAV.find((n) => active(n.href))

  const runSync = () =>
    start(async () => {
      const r = await syncNow()
      if (r.ok) toast('ok', 'Синхронизация', r.msg)
      else toast('bad', 'Синхронизация с ошибками', r.error)
    })

  return (
    <div className="shell">
      <aside className="side">
        <Link href="/app" className="side__logo" aria-label="MarketSync">
          <Logo size={28} />
        </Link>
        <nav className="side__nav" aria-label="Разделы панели">
          {NAV.map((n) => {
            const on = active(n.href)
            const b = n.badge ? badges[n.badge] : 0
            return (
              <Link key={n.href} href={n.href} className={`side__link${on ? ' is-on' : ''}`} aria-current={on ? 'page' : undefined}>
                {on && <motion.span layoutId="side-pill" className="side__pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                <Icon name={n.icon} size={18} />
                <span>{n.label}</span>
                {b > 0 && <em className={n.badge === 'problems' ? 'is-bad' : ''}>{b}</em>}
              </Link>
            )
          })}
        </nav>
        <div className="side__foot">
          <div className="side__mode card">
            <div className="row" style={{ gap: 8 }}>
              <span className={`live-dot${connected ? '' : ' live-dot--off'}`} />
              <b>{connected ? 'Синхронизация в эфире' : 'Подключение…'}</b>
            </div>
            <p>{demo && liveCount === 0 ? 'Демо-режим: заказы генерирует симулятор. Ключи API — в настройках.' : `Подключено по API: ${liveCount} из 5 сервисов`}</p>
          </div>
          <form action={logout}>
            <button className="side__link" style={{ width: '100%' }}>
              <Icon name="logout" size={18} />
              <span>Выйти</span>
            </button>
          </form>
        </div>
      </aside>

      <div className="main">
        <header className="top">
          <Link href="/app" className="top__mlogo" aria-label="MarketSync">
            <LogoMark size={30} />
          </Link>
          <h1 className="top__title">{current?.label ?? 'Панель'}</h1>
          <button className="top__search" onClick={() => setPalette(true)} aria-label="Поиск заказа">
            <Icon name="search" size={16} />
            <span>Найти заказ…</span>
            <span className="kbd">Ctrl K</span>
          </button>
          <div className="top__end">
            <span className={`top__live${connected ? '' : ' is-off'}`} title={connected ? 'Живое соединение' : 'Нет соединения'}>
              <span className={`live-dot${connected ? '' : ' live-dot--off'}`} />
              <span>{connected ? 'Live' : 'Offline'}</span>
            </span>
            <button className="btn btn--sm" onClick={runSync} disabled={busy} aria-label="Синхронизировать сейчас">
              <Icon name="refresh" size={15} className={busy ? 'spin' : ''} />
              <span className="hide-m">Синхронизировать</span>
            </button>
            <button className="btn btn--icon btn--ghost show-m" onClick={() => setPalette(true)} aria-label="Поиск">
              <Icon name="search" />
            </button>
            <ThemeToggle />
          </div>
        </header>
        <main className="page">{children}</main>
      </div>

      <nav className="tabbar" aria-label="Разделы">
        {NAV.map((n) => {
          const on = active(n.href)
          const b = n.badge ? badges[n.badge] : 0
          return (
            <Link key={n.href} href={n.href} className={on ? 'is-on' : ''} aria-current={on ? 'page' : undefined}>
              {on && <motion.span layoutId="tab-pill" className="tabbar__pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <span className="tabbar__ico">
                <Icon name={n.icon} size={20} />
                {b > 0 && <em />}
              </span>
              <span>{n.short}</span>
            </Link>
          )
        })}
      </nav>
      <CommandPalette open={palette} setOpen={setPalette} />
    </div>
  )
}
