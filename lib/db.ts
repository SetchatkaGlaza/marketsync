// SQLite: одна база на инсталляцию. Создаётся сама при первом запуске; в демо-режиме заполняется каталогом и историей.
import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import { seedDemo } from './seed'

export type DB = Database.Database

// сутки и часы считаем по времени магазина (Москва), даже если сервер в UTC
process.env.TZ ||= 'Europe/Moscow'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  model TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  size TEXT,
  image TEXT,
  gtin TEXT,
  price INTEGER NOT NULL,
  cost INTEGER NOT NULL DEFAULT 0,
  marked INTEGER NOT NULL DEFAULT 0,
  ms_id TEXT,
  ozon_product_id TEXT,
  wb_chrt_id TEXT,
  wb_barcode TEXT,
  ym_sku TEXT
);
CREATE TABLE IF NOT EXISTS ms_stock (
  product_id INTEGER PRIMARY KEY REFERENCES products(id),
  quantity INTEGER NOT NULL DEFAULT 0,
  reserve INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS channel_stock (
  product_id INTEGER NOT NULL REFERENCES products(id),
  channel TEXT NOT NULL,
  qty INTEGER NOT NULL,
  pushed_at INTEGER NOT NULL,
  error TEXT,
  PRIMARY KEY (product_id, channel)
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY,
  channel TEXT NOT NULL,
  ext_id TEXT NOT NULL,
  number TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  city TEXT,
  total INTEGER NOT NULL DEFAULT 0,
  ms_id TEXT,
  ms_synced_at INTEGER,
  marking TEXT NOT NULL DEFAULT 'none',
  error TEXT,
  UNIQUE (channel, ext_id)
);
CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS orders_status ON orders(status);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  sku TEXT NOT NULL,
  ext_item_id TEXT,
  qty INTEGER NOT NULL,
  price INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS order_items_order ON order_items(order_id);
CREATE TABLE IF NOT EXISTS order_log (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  ts INTEGER NOT NULL,
  service TEXT NOT NULL,
  text TEXT NOT NULL,
  ok INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS order_log_order ON order_log(order_id);
CREATE TABLE IF NOT EXISTS codes (
  id INTEGER PRIMARY KEY,
  cis TEXT NOT NULL UNIQUE,
  full TEXT NOT NULL,
  gtin TEXT NOT NULL,
  product_id INTEGER REFERENCES products(id),
  status TEXT NOT NULL DEFAULT 'free',
  order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
  item_id INTEGER,
  updated_at INTEGER NOT NULL,
  chz_status TEXT
);
CREATE INDEX IF NOT EXISTS codes_order ON codes(order_id);
CREATE INDEX IF NOT EXISTS codes_product ON codes(product_id, status);
CREATE TABLE IF NOT EXISTS sync_runs (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,
  service TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  ok INTEGER NOT NULL,
  items INTEGER NOT NULL DEFAULT 0,
  calls TEXT NOT NULL DEFAULT '[]',
  error TEXT
);
CREATE INDEX IF NOT EXISTS sync_runs_started ON sync_runs(started_at);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY,
  ts INTEGER NOT NULL,
  type TEXT NOT NULL,
  service TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  order_id INTEGER
);
CREATE INDEX IF NOT EXISTS events_ts ON events(ts);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`

export function dataDir(): string {
  return path.resolve(process.env.DATA_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), 'data'))
}

export function openDb(file?: string): DB {
  const target = file ?? path.join(dataDir(), 'marketsync.sqlite')
  if (target !== ':memory:') fs.mkdirSync(path.dirname(target), { recursive: true })
  const db = new Database(target)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 3000')
  db.exec(SCHEMA)
  return db
}

const g = globalThis as unknown as { __msDb?: DB }

/** Общее подключение процесса. При пустой базе и DEMO_MODE != 0 — демо-каталог и история за 30 дней. */
export function getDb(): DB {
  if (!g.__msDb) {
    const db = openDb()
    const n = db.prepare('SELECT COUNT(*) AS n FROM products').get() as { n: number }
    if (!n.n && process.env.DEMO_MODE !== '0') {
      seedDemo(db)
    }
    g.__msDb = db
  }
  return g.__msDb
}

/** Для тестов: подменить общее подключение */
export function setDb(db: DB | undefined) {
  g.__msDb = db
}
