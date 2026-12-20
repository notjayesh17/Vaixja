import initSqlJs, { type Database, type SqlJsStatic, type SqlValue } from 'sql.js';
import { runMigrations, ALL_EXPORTABLE_TABLES } from './schema';
import { loadSqliteBytes, saveSqliteBytes, clearAllLocalStorage } from '../core/storage';

let sqlPromise: Promise<SqlJsStatic> | null = null;
let dbInstance: Database | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let persistEnabled = true;

const listeners = new Set<() => void>();

export function subscribeDbChanges(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifyDbChanged(): void {
  listeners.forEach((fn) => fn());
}

function getSqlModule(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: (file: string) => `/wasm/${file}`,
    });
  }
  return sqlPromise;
}

export async function initDatabase(): Promise<Database> {
  if (dbInstance) return dbInstance;
  const SQL = await getSqlModule();
  const saved = await loadSqliteBytes();
  const db = saved ? new SQL.Database(saved) : new SQL.Database();
  db.run('PRAGMA foreign_keys = ON;');
  runMigrations(db);
  dbInstance = db;
  persistEnabled = true;
  if (!saved) {
    await flushDatabaseNow();
  }
  return db;
}

export function attachDatabaseForTesting(db: Database): void {
  dbInstance = db;
  persistEnabled = false;
  db.run('PRAGMA foreign_keys = ON;');
  runMigrations(db);
}

export function getDb(): Database {
  if (!dbInstance) {
    throw new Error('Database is not initialized yet.');
  }
  return dbInstance;
}

export async function flushDatabaseNow(): Promise<void> {
  if (!dbInstance || !persistEnabled) return;
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  const data = dbInstance.export();
  await saveSqliteBytes(data);
}

export function schedulePersist(): void {
  notifyDbChanged();
  if (!persistEnabled || !dbInstance) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    void flushDatabaseNow();
  }, 120);
}

export function queryAll<T>(sql: string, params: SqlValue[] = []): T[] {
  const db = getDb();
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as unknown as T);
    }
    return rows;
  } finally {
    stmt.free();
  }
}

export function queryOne<T>(sql: string, params: SqlValue[] = []): T | null {
  const rows = queryAll<T>(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export function execute(sql: string, params: SqlValue[] = []): { changes: number; lastId: number } {
  const db = getDb();
  db.run(sql, params);
  const changesRes = db.exec('SELECT changes(), last_insert_rowid();');
  const changes = changesRes.length ? Number(changesRes[0].values[0][0]) : 0;
  const lastId = changesRes.length ? Number(changesRes[0].values[0][1]) : 0;
  schedulePersist();
  return { changes, lastId };
}

export function runTransaction<T>(fn: () => T): T {
  const db = getDb();
  db.run('BEGIN TRANSACTION;');
  try {
    const result = fn();
    db.run('COMMIT;');
    schedulePersist();
    return result;
  } catch (err) {
    db.run('ROLLBACK;');
    throw err;
  }
}

export function exportDatabaseBytes(): Uint8Array {
  return getDb().export();
}

export function exportAllTablesJson(): Record<string, Record<string, unknown>[]> {
  const out: Record<string, Record<string, unknown>[]> = {};
  for (const table of ALL_EXPORTABLE_TABLES) {
    out[table] = queryAll<Record<string, unknown>>(`SELECT * FROM ${table};`);
  }
  return out;
}

export async function importDatabaseBytes(bytes: Uint8Array): Promise<void> {
  const SQL = await getSqlModule();
  const candidate = new SQL.Database(bytes);
  try {
    const check = candidate.exec(
      "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('subjects','tasks','settings');"
    );
    const found = check.length > 0 ? check[0].values.map((v) => String(v[0])) : [];
    if (!found.includes('subjects') || !found.includes('tasks') || !found.includes('settings')) {
      throw new Error('Selected file is not a valid VAIXJA SQLite backup.');
    }
    runMigrations(candidate);
    if (dbInstance) {
      dbInstance.close();
    }
    dbInstance = candidate;
    await flushDatabaseNow();
    notifyDbChanged();
  } catch (err) {
    if (dbInstance !== candidate) {
      candidate.close();
    }
    throw err;
  }
}

export async function wipeAllData(): Promise<void> {
  await clearAllLocalStorage();
  const SQL = await getSqlModule();
  if (dbInstance) {
    dbInstance.close();
  }
  const fresh = new SQL.Database();
  fresh.run('PRAGMA foreign_keys = ON;');
  runMigrations(fresh);
  dbInstance = fresh;
  await flushDatabaseNow();
  notifyDbChanged();
}

export function getSchemaVersion(): number {
  const row = queryOne<{ version: number }>('SELECT MAX(version) as version FROM schema_migrations;');
  return row?.version ?? 1;
}
