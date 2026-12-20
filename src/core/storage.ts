const DB_NAME = 'vaixja_offline_storage';
const DB_VERSION = 1;
const SQLITE_STORE = 'sqlite_db';
const SQLITE_KEY = 'primary_database';
const FILES_STORE = 'local_files';

function openStorageDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SQLITE_STORE)) {
        db.createObjectStore(SQLITE_STORE);
      }
      if (!db.objectStoreNames.contains(FILES_STORE)) {
        db.createObjectStore(FILES_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open local storage database'));
  });
}

export async function loadSqliteBytes(): Promise<Uint8Array | null> {
  const db = await openStorageDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SQLITE_STORE, 'readonly');
    const req = tx.objectStore(SQLITE_STORE).get(SQLITE_KEY);
    req.onsuccess = () => {
      const val = req.result;
      if (val instanceof Uint8Array) resolve(val);
      else if (val instanceof ArrayBuffer) resolve(new Uint8Array(val));
      else resolve(null);
    };
    req.onerror = () => reject(req.error || new Error('Failed to read local database'));
    tx.oncomplete = () => db.close();
  });
}

export async function saveSqliteBytes(bytes: Uint8Array): Promise<void> {
  const db = await openStorageDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SQLITE_STORE, 'readwrite');
    tx.objectStore(SQLITE_STORE).put(bytes, SQLITE_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to persist local database'));
    };
  });
}

export async function clearAllLocalStorage(): Promise<void> {
  const db = await openStorageDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([SQLITE_STORE, FILES_STORE], 'readwrite');
    tx.objectStore(SQLITE_STORE).clear();
    tx.objectStore(FILES_STORE).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to clear local storage'));
    };
  });
}

export async function saveLocalBlob(key: string, blob: Blob): Promise<void> {
  const db = await openStorageDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FILES_STORE, 'readwrite');
    tx.objectStore(FILES_STORE).put(blob, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to save file locally'));
    };
  });
}

export async function loadLocalBlob(key: string): Promise<Blob | null> {
  const db = await openStorageDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FILES_STORE, 'readonly');
    const req = tx.objectStore(FILES_STORE).get(key);
    req.onsuccess = () => {
      const val = req.result;
      resolve(val instanceof Blob ? val : null);
    };
    req.onerror = () => reject(req.error || new Error('Failed to read local file'));
    tx.oncomplete = () => db.close();
  });
}

export async function deleteLocalBlob(key: string): Promise<void> {
  const db = await openStorageDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FILES_STORE, 'readwrite');
    tx.objectStore(FILES_STORE).delete(key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to delete local file'));
    };
  });
}

export function generateBlobKey(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}
