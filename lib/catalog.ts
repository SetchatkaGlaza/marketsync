// Демо-каталог: магазин обуви и одежды «NORDA». Обувь и одежда подлежат маркировке «Честного знака», рюкзак и термокружка — нет.
import { gtinCheckDigit } from './datamatrix'

export interface Model {
  code: string
  name: string
  category: string
  image: string
  price: number
  cost: number
  marked: boolean
  sizes: string[]
  /** Популярность для генератора заказов */
  weight: number
}

export const MODELS: Model[] = [
  { code: 'RUN', name: 'Кроссовки беговые Nord Run', category: 'Обувь', image: 'run', price: 6990, cost: 3100, marked: true, sizes: ['40', '41', '42', '43', '44'], weight: 10 },
  { code: 'TAI', name: 'Ботинки зимние Taiga', category: 'Обувь', image: 'taiga', price: 9490, cost: 4300, marked: true, sizes: ['41', '42', '43', '44'], weight: 7 },
  { code: 'LIT', name: 'Кеды Lite Canvas', category: 'Обувь', image: 'lite', price: 3990, cost: 1500, marked: true, sizes: ['37', '38', '39', '40', '41'], weight: 8 },
  { code: 'KID', name: 'Кроссовки детские Mini', category: 'Обувь', image: 'mini', price: 3290, cost: 1300, marked: true, sizes: ['30', '32', '34'], weight: 5 },
  { code: 'ARC', name: 'Пуховик Arctic', category: 'Одежда', image: 'arctic', price: 12990, cost: 5900, marked: true, sizes: ['S', 'M', 'L', 'XL'], weight: 6 },
  { code: 'HOO', name: 'Худи оверсайз Base', category: 'Одежда', image: 'hoodie', price: 3490, cost: 1200, marked: true, sizes: ['S', 'M', 'L'], weight: 9 },
  { code: 'TEE', name: 'Футболка хлопок Core', category: 'Одежда', image: 'tee', price: 1290, cost: 420, marked: true, sizes: ['S', 'M', 'L', 'XL'], weight: 9 },
  { code: 'BAG', name: 'Рюкзак городской Fjord 22 л', category: 'Аксессуары', image: 'bag', price: 4990, cost: 2100, marked: false, sizes: [''], weight: 5 },
  { code: 'MUG', name: 'Термокружка Steel 450 мл', category: 'Аксессуары', image: 'mug', price: 1490, cost: 520, marked: false, sizes: [''], weight: 6 },
]

export interface CatalogItem {
  sku: string
  model: string
  name: string
  category: string
  size: string
  image: string
  gtin: string
  price: number
  cost: number
  marked: boolean
  weight: number
}

/** GTIN-14 из префикса 0460 (EAN-13 «46…» — Россия) */
export function makeGtin(n: number): string {
  const body = `0460700${String(10000 + n).padStart(6, '0')}`
  return body + gtinCheckDigit(body)
}

export function catalog(): CatalogItem[] {
  const out: CatalogItem[] = []
  let n = 0
  for (const m of MODELS) {
    for (const size of m.sizes) {
      n++
      out.push({
        sku: size ? `NR-${m.code}-${size}` : `NR-${m.code}`,
        model: m.code,
        name: size ? `${m.name}, ${/^\d+$/.test(size) ? `р. ${size}` : size}` : m.name,
        category: m.category,
        size,
        image: m.image,
        gtin: makeGtin(n),
        price: m.price,
        cost: m.cost,
        marked: m.marked,
        weight: m.weight / m.sizes.length,
      })
    }
  }
  return out
}

export const CITIES = [
  'Москва', 'Санкт-Петербург', 'Вологда', 'Казань', 'Екатеринбург', 'Новосибирск', 'Нижний Новгород', 'Ярославль', 'Краснодар',
  'Самара', 'Пермь', 'Череповец', 'Тюмень', 'Воронеж', 'Уфа', 'Ростов-на-Дону', 'Архангельск', 'Мурманск',
]
