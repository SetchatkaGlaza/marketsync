// Пересоздать демо-данные: npm run seed
// Ключи API и правила остатков сохраняются.
import { getDb } from '../lib/db'
import { clearData, seedDemo } from '../lib/seed'

const db = getDb()
clearData(db)
seedDemo(db)
const n = (db.prepare('SELECT COUNT(*) AS n FROM orders').get() as { n: number }).n
console.log(`Готово: демо-магазин NORDA, ${n} заказов за 30 дней.`)
