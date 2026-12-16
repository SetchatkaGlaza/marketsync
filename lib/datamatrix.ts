// Коды маркировки «Честного знака» (DataMatrix, GS1).
// Код экземпляра обуви/одежды: 01 + GTIN(14) + 21 + серийный номер(13) + GS + 91 + ключ(4) + GS + 92 + криптоподпись(44).
// Сканер отдаёт GS как символ \x1d; при ручном вводе вместо него часто встречается «\u001d», пробел или ничего.
// Площадкам и ГИС МТ обычно передают КИ — часть без криптохвоста (01…21…).

export const GS = '\x1d'

/** Контрольная цифра GTIN (GS1 mod 10) для строки без последней цифры */
export function gtinCheckDigit(body: string): number {
  let sum = 0
  for (let i = 0; i < body.length; i++) {
    const d = Number(body[body.length - 1 - i])
    sum += i % 2 === 0 ? d * 3 : d
  }
  return (10 - (sum % 10)) % 10
}

export function isValidGtin(gtin: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(gtin)) return false
  return gtinCheckDigit(gtin.slice(0, -1)) === Number(gtin.at(-1))
}

/** EAN-13 → GTIN-14 (дополнение нулём слева) */
export const toGtin14 = (code: string) => code.padStart(14, '0')

export interface ParsedCode {
  gtin: string
  serial: string
  /** КИ без криптохвоста: 01{gtin}21{serial} */
  cis: string
  key: string | null
  crypto: string | null
  /** Полный код с разделителями GS — для печати и площадок, где нужен криптохвост */
  full: string
}

export type ParseResult = { ok: true; code: ParsedCode } | { ok: false; error: string }

const SERIAL_ALLOWED = /^[\x21-\x22\x25-\x2F\x30-\x39\x3A-\x3F\x41-\x5A\x5F\x61-\x7A]+$/

/** Разбор кода из сканера или ручного ввода. Поддерживает разделитель GS, «(01)…(21)…» и код без разделителей. */
export function parseCode(raw: string): ParseResult {
  let s = raw.trim().replace(/\\u001d|\\x1d|<GS>|␝/gi, GS)
  if (s.startsWith(']d2') || s.startsWith(']C1')) s = s.slice(3)
  // формат с круглыми скобками: (01)04601234567893(21)ABC...(91)...(92)...
  // разделитель GS нужен только после полей переменной длины (21, 91, 92…); после GTIN (01, фикс. 14 цифр) — нет
  if (s.startsWith('(01)')) {
    let prev = ''
    s = s.replace(/\((\d{2})\)/g, (_m, ai: string) => {
      const out = prev === '' || prev === '01' ? ai : GS + ai
      prev = ai
      return out
    })
  }
  if (!s.startsWith('01')) return { ok: false, error: 'Код должен начинаться с 01 (GTIN)' }
  const gtin = s.slice(2, 16)
  if (!/^\d{14}$/.test(gtin)) return { ok: false, error: 'GTIN — 14 цифр после 01' }
  if (!isValidGtin(gtin)) return { ok: false, error: 'Неверная контрольная цифра GTIN' }
  if (s.slice(16, 18) !== '21') return { ok: false, error: 'После GTIN ожидается 21 (серийный номер)' }

  const rest = s.slice(18)
  let serial: string
  let tail = ''
  const gsAt = rest.indexOf(GS)
  if (gsAt >= 0) {
    serial = rest.slice(0, gsAt)
    tail = rest.slice(gsAt)
  } else {
    // без разделителей: серийный номер 13 символов (обувь, одежда) или 6 (молочка, вода)
    const m = /^(.{13}|.{6})(91.{4}92.{44})?$/.exec(rest) ?? /^(.{13})(91.+)$/.exec(rest)
    if (!m) {
      serial = rest
    } else {
      serial = m[1]
      tail = m[2] ? GS + m[2].slice(0, 6) + GS + m[2].slice(6) : ''
    }
  }
  if (serial.length !== 13 && serial.length !== 6) return { ok: false, error: `Серийный номер ${serial.length} симв., ожидается 13 или 6` }
  if (!SERIAL_ALLOWED.test(serial)) return { ok: false, error: 'Недопустимые символы в серийном номере' }

  let key: string | null = null
  let crypto: string | null = null
  for (const part of tail.split(GS).filter(Boolean)) {
    if (part.startsWith('91')) key = part.slice(2)
    else if (part.startsWith('92')) crypto = part.slice(2)
    else if (part.startsWith('93')) crypto = part.slice(2) // короткий криптохвост (молочка, вода)
  }
  if (key !== null && key.length !== 4) return { ok: false, error: 'Ключ проверки (91) — 4 символа' }

  const cis = `01${gtin}21${serial}`
  const full = cis + (key ? `${GS}91${key}` : '') + (crypto ? `${GS}92${crypto}` : '')
  return { ok: true, code: { gtin, serial, cis, key, crypto, full } }
}

/** Человекочитаемая форма: 01 04601234567893 21 AbC… */
export const prettyCis = (cis: string) => `${cis.slice(0, 2)} ${cis.slice(2, 16)} ${cis.slice(16, 18)} ${cis.slice(18)}`

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

/** Демо-генератор кодов: правдоподобная структура, детерминированно от seed */
export function demoCode(gtin14: string, seed: number): string {
  // 32-битный xorshift: целочисленная арифметика без потери точности на больших seed
  let x = (Math.imul(Math.floor(seed) | 0, 2654435761) ^ Math.floor(seed / 4294967296) ^ 0x9e3779b9) | 0 || 1
  const rnd = (alpha: string, n: number) => {
    let out = ''
    for (let i = 0; i < n; i++) {
      x ^= x << 13
      x ^= x >>> 17
      x ^= x << 5
      out += alpha[(x >>> 0) % alpha.length]
    }
    return out
  }
  return `01${gtin14}21${rnd(ALPHA, 13)}${GS}91${rnd(ALPHA, 4)}${GS}92${rnd(B64, 44)}`
}
