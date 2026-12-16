'use client'
// Карточка с подсветкой под курсором и лёгким 3D-наклоном.
import { useRef, type CSSProperties, type ReactNode } from 'react'

export function Spotlight({ children, className = '', tilt = 0, style, as: Tag = 'div' }: { children: ReactNode; className?: string; tilt?: number; style?: CSSProperties; as?: 'div' | 'article' | 'section' }) {
  const ref = useRef<HTMLDivElement>(null)
  const move = (e: React.PointerEvent) => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const x = e.clientX - r.left
    const y = e.clientY - r.top
    el.style.setProperty('--mx', `${x}px`)
    el.style.setProperty('--my', `${y}px`)
    if (tilt) el.style.transform = `perspective(900px) rotateX(${((y / r.height - 0.5) * -tilt).toFixed(2)}deg) rotateY(${((x / r.width - 0.5) * tilt).toFixed(2)}deg)`
  }
  const leave = () => {
    if (tilt && ref.current) ref.current.style.transform = ''
  }
  return (
    <Tag ref={ref as never} className={`card spot ${className}`} style={{ transition: 'transform .4s cubic-bezier(.22,1,.36,1)', ...style }} onPointerMove={move} onPointerLeave={leave}>
      {children}
    </Tag>
  )
}
