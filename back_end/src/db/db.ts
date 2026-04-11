// oura/back_end/src/db/db.ts
// Loads the SQLite database into sql.js (WASM, no native compilation).
// Exports: getDb() — call once at startup and pass db to routes.

import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import initSqlJs from 'sql.js';
import type { Database } from 'sql.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = resolve(__dirname, '../../../data/oura.db');

let _db: Database | null = null;

export async function getDb(): Promise<Database> {
  if (_db) return _db;
  const SQL = await initSqlJs();
  const fileBuffer = readFileSync(DB_PATH);
  _db = new SQL.Database(fileBuffer);
  return _db;
}

// Convert sql.js columnar result [{columns, values}] into an array of plain objects.
export function toRows<T = Record<string, unknown>>(
  result: ReturnType<Database['exec']>
): T[] {
  if (!result || result.length === 0) return [];
  const { columns, values } = result[0];
  return values.map(row => {
    const obj: Record<string, unknown> = {};
    columns.forEach((col, i) => { obj[col] = row[i] ?? null; });
    return obj as T;
  });
}
