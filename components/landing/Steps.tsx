'use client'
// Три шага подключения; линия между ними «прорисовывается» при прокрутке.
import { motion, useScroll, useSpring } from 'motion/react'
import { useRef } from 'react'

const STEPS = [
  { t: 'Вставьте ключи', d: 'Токены Ozon, WB, Маркета и МойСклад — в настройках. Ключи шифруются AES-256 и проверяются одной кнопкой.' },
  { t: 'Сопоставьте товары', d: 'Артикулы и штрихкоды связываются автоматически. Задайте буфер и долю остатка для каждой площадки.' },
  { t: 'Включите синхронизацию', d: 'Заказы, резервы, остатки и коды маркировки начинают ходить сами. Ошибки — в Telegram.' },
]

export function Steps() {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 85%', 'center 45%'] })
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 24 })
  return (
    <div className="steps" ref={ref}>
      <div className="steps__line">
        <motion.i style={{ scaleX }} />
      </div>
      {STEPS.map((s, i) => (
        <motion.div
          className="step"
          key={s.t}
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ delay: i * 0.15, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="step__n">
            <span className="grad-text">{i + 1}</span>
          </div>
          <h3>{s.t}</h3>
          <p>{s.d}</p>
        </motion.div>
      ))}
    </div>
  )
}
