'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Icon } from '../ui/Icon'
import { Logo } from '../ui/Logo'
import { ThemeToggle } from '../ui/ThemeToggle'

export function Header() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return (
    <header className={`l-head${scrolled ? ' is-scrolled' : ''}`}>
      <div className="wrap l-head__in">
        <Link href="/" aria-label="MarketSync — на главную">
          <Logo />
        </Link>
        <nav className="l-nav" aria-label="Разделы">
          <a href="#features">Возможности</a>
          <a href="#how">Как подключить</a>
          <a href="#marking">Маркировка</a>
          <a href="#api">Под капотом</a>
        </nav>
        <div className="l-head__end">
          <ThemeToggle />
          <Link href="/login" className="btn btn--primary btn--sm">
            Демо-панель <Icon name="arrowRight" size={15} />
          </Link>
        </div>
      </div>
    </header>
  )
}
