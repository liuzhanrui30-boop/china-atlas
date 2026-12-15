import { openDatabaseSync } from 'expo-sqlite';

let database: ReturnType<typeof openDatabaseSync> | undefined;
function db() {
  if (!database) {
    database = openDatabaseSync('china-atlas.db');
    database.execSync('CREATE TABLE IF NOT EXISTS local_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  }
  return database;
}

export function read(key: string): string | null {
  return db().getFirstSync<{ value: string }>('SELECT value FROM local_state WHERE key = ?', key)?.value ?? null;
}

export function write(key: string, value: string): void {
  db().runSync('INSERT INTO local_state(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
}

export function removeKeys(keys: string[]): void {
  db().withTransactionSync(() => {
    for (const key of keys) db().runSync('DELETE FROM local_state WHERE key = ?', key);
  });
}

