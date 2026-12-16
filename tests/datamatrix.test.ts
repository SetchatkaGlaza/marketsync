import { describe, expect, it } from 'vitest'
import { demoCode, GS, gtinCheckDigit, isValidGtin, parseCode, prettyCis } from '@/lib/datamatrix'
import { toGs1 } from '@/lib/dm'

const GTIN = '04607000100141'

describe('GTIN', () => {
  it('считает контрольную цифру', () => {
    expect(gtinCheckDigit('0460700010014')).toBe(1)
    expect(isValidGtin(GTIN)).toBe(true)
    expect(isValidGtin('04607000100142')).toBe(false)
  })
})

describe('parseCode', () => {
  const full = demoCode(GTIN, 42)

  it('разбирает код с разделителями GS', () => {
    const r = parseCode(full)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.code.gtin).toBe(GTIN)
    expect(r.code.serial).toHaveLength(13)
    expect(r.code.cis).toBe(full.slice(0, 31))
    expect(r.code.key).toHaveLength(4)
    expect(r.code.crypto).toHaveLength(44)
    expect(r.code.full).toBe(full)
  })

  it('понимает код без разделителей (сканер без GS)', () => {
    const r = parseCode(full.split(GS).join(''))
    expect(r.ok && r.code.full).toBe(full)
  })

  it('понимает формат со скобками и префикс сканера ]d2', () => {
    const [, key] = full.split(GS)
    const crypto = full.split(GS)[2]
    const r = parseCode(`(01)${GTIN}(21)${full.slice(18, 31)}(${key.slice(0, 2)})${key.slice(2)}(92)${crypto.slice(2)}`)
    expect(r.ok && r.code.full).toBe(full)
    expect(parseCode(']d2' + full).ok).toBe(true)
  })

  it('понимает текстовые обозначения GS из буфера обмена', () => {
    expect(parseCode(full.split(GS).join('<GS>')).ok).toBe(true)
    expect(parseCode(full.split(GS).join('\\u001d')).ok).toBe(true)
  })

  it('отклоняет мусор с понятной ошибкой', () => {
    expect(parseCode('hello')).toEqual({ ok: false, error: 'Код должен начинаться с 01 (GTIN)' })
    expect(parseCode('0104607000100142' + '21ABCDEFGHIJKLM')).toMatchObject({ ok: false, error: 'Неверная контрольная цифра GTIN' })
    expect(parseCode(`01${GTIN}10ABC`)).toMatchObject({ ok: false })
    expect(parseCode(`01${GTIN}21ABC`)).toMatchObject({ ok: false, error: expect.stringContaining('Серийный номер') })
  })

  it('короткий серийный номер (6 символов) допустим', () => {
    const r = parseCode(`01${GTIN}21ABC123`)
    expect(r.ok && r.code.serial).toBe('ABC123')
  })
})

describe('вспомогательное', () => {
  it('prettyCis разбивает код на группы', () => {
    expect(prettyCis(`01${GTIN}21ABCDEFGHJKLMN`)).toBe(`01 ${GTIN} 21 ABCDEFGHJKLMN`)
  })
  it('demoCode детерминирован и уникален по seed', () => {
    expect(demoCode(GTIN, 1)).toBe(demoCode(GTIN, 1))
    expect(demoCode(GTIN, 1)).not.toBe(demoCode(GTIN, 2))
  })
  it('toGs1 готовит строку для генератора DataMatrix', () => {
    const full = demoCode(GTIN, 7)
    const [, k, c] = full.split(GS)
    expect(toGs1(full)).toBe(`(01)${GTIN}(21)${full.slice(18, 31)}(91)${k.slice(2)}(92)${c.slice(2)}`)
    expect(() => toGs1('nope')).toThrow()
  })
})
