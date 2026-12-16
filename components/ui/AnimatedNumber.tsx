'use client'
// Число, которое плавно «докручивается» до нового значения (пружина).
import { animate, useInView } from 'motion/react'
import { useEffect, useRef } from 'react'

const fmt = new Intl.NumberFormat('ru-RU')

export function AnimatedNumber({ value, format = 'int', duration = 1.1, from }: { value: number; format?: 'int' | 'rub' | 'pct' | 'dec'; duration?: number; from?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const prev = useRef<number>(from ?? 0)
  const inView = useInView(ref, { once: true, margin: '-40px' })
  const render = (n: number) => {
    if (format === 'pct') return `${n.toFixed(0)}%`
    if (format === 'dec') return n.toFixed(1).replace('.', ',')
    const s = fmt.format(Math.round(n)).replace(/\u00a0/g, '\u202f')
    return format === 'rub' ? `${s}\u00a0₽` : s
  }
  useEffect(() => {
    if (!inView || !ref.current) return
    const el = ref.current
    const c = animate(prev.current, value, {
      duration: prev.current === value ? 0 : duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        el.textContent = render(v)
      },
    })
    prev.current = value
    return () => c.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, inView])
  return (
    <span ref={ref} className="num">
      {render(from ?? value)}
    </span>
  )
}
