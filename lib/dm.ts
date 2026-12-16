// DataMatrix → SVG (серверная часть). Модули рисуются скруглёнными квадратами.
import bwipjs from 'bwip-js/node'

type Raw = { pixs: number[]; pixx: number; pixy: number }

/** 01…21…\x1d91…\x1d92… → (01)…(21)…(91)…(92)… для gs1datamatrix */
export function toGs1(code: string): string {
  const s = code.replace(/\\x1d|\\u001d/g, '\x1d')
  const m = /^01(\d{14})21([^\x1d]+)(?:\x1d91([^\x1d]+))?(?:\x1d92([^\x1d]+))?/.exec(s)
  if (!m) throw new Error('Не похоже на код маркировки')
  return `(01)${m[1]}(21)${m[2]}${m[3] ? `(91)${m[3]}` : ''}${m[4] ? `(92)${m[4]}` : ''}`
}

export function dmSvg(code: string, color = '#0b0d14'): string {
  const raw = (bwipjs as unknown as { raw: (o: object) => Raw[] }).raw({ bcid: 'gs1datamatrix', text: toGs1(code), parsefnc: true })
  const { pixs, pixx, pixy } = raw[0]
  let rects = ''
  for (let y = 0; y < pixy; y++)
    for (let x = 0; x < pixx; x++) if (pixs[y * pixx + x]) rects += `<rect x="${x + 0.06}" y="${y + 0.06}" width=".88" height=".88" rx=".22"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 ${pixx + 2} ${pixy + 2}" shape-rendering="geometricPrecision"><g fill="${color}">${rects}</g></svg>`
}
