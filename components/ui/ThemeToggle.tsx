'use client'
// Переключатель темы с анимацией «солнце ↔ луна». Тема хранится в localStorage, по умолчанию тёмная.
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Icon } from './Icon'

export function useTheme() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  useEffect(() => {
    setTheme((document.documentElement.dataset.theme as 'dark' | 'light') || 'dark')
    const on = () => setTheme((document.documentElement.dataset.theme as 'dark' | 'light') || 'dark')
    window.addEventListener('themechange', on)
    return () => window.removeEventListener('themechange', on)
  }, [])
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    const apply = () => {
      document.documentElement.dataset.theme = next
      localStorage.setItem('theme', next)
      window.dispatchEvent(new Event('themechange'))
    }
    // плавная смена через View Transitions, где поддерживается
    const d = document as Document & { startViewTransition?: (cb: () => void) => void }
    if (d.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) d.startViewTransition(apply)
    else apply()
  }
  return { theme, toggle }
}

export function ThemeToggle({ className = 'btn btn--icon btn--ghost' }: { className?: string }) {
  const { theme, toggle } = useTheme()
  return (
    <button type="button" className={className} onClick={toggle} aria-label={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'} title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={theme} initial={{ rotate: -90, scale: 0.4, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={{ rotate: 90, scale: 0.4, opacity: 0 }} transition={{ duration: 0.25 }} style={{ display: 'grid' }}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </motion.span>
      </AnimatePresence>
    </button>
  )
}

/** Скрипт до отрисовки: ставит тему без мигания */
export const THEME_SCRIPT = `try{var t=localStorage.getItem('theme');document.documentElement.dataset.theme=t==='light'?'light':'dark'}catch(e){document.documentElement.dataset.theme='dark'}`
