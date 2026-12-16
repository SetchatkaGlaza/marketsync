// Форматирование чисел и дат. Без серверных зависимостей.
const nf = new Intl.NumberFormat('ru-RU')

export const num = (n: number) => nf.format(Math.round(n)).replace(/\u00a0/g, '\u202f')
export const rub = (n: number) => `${num(n)}\u00a0₽`

export function compactRub(n: number): string {
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace('.', ',')}\u00a0млн\u00a0₽`
  if (Math.abs(n) >= 1e4) return `${Math.round(n / 1e3)}\u00a0тыс.\u00a0₽`
  return rub(n)
}

export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
  return many
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Время магазина — московское (как у площадок): одинаково на сервере и в любом браузере */
export const SHOP_TZ_OFFSET = 3 * 36e5
const shop = (ts: number) => new Date(ts + SHOP_TZ_OFFSET)
/** Час 0–23 по времени магазина */
export const shopHour = (ts = Date.now()) => shop(ts).getUTCHours()

/** «14:05», «вчера 14:05», «12 дек 14:05» относительно now */
export function when(ts: number, now = Date.now()): string {
  const d = shop(ts)
  const t = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
  const day = (x: number) => Math.floor((x + SHOP_TZ_OFFSET) / 864e5)
  const diff = day(now) - day(ts)
  if (diff === 0) return t
  if (diff === 1) return `вчера ${t}`
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${t}`
}

export function ago(ts: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ts) / 1000))
  if (s < 10) return 'только что'
  if (s < 60) return `${s} с назад`
  const m = Math.round(s / 60)
  if (m < 60) return `${m} мин назад`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} ч назад`
  return when(ts, now)
}

export const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
export const dayLabel = (ts: number) => {
  const d = shop(ts)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}
export const ms = (n: number) => (n < 1000 ? `${Math.round(n)} мс` : `${(n / 1000).toFixed(1).replace('.', ',')} с`)
