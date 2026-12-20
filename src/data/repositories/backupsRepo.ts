import {
  execute,
  exportDatabaseBytes,
  importDatabaseBytes,
  queryAll,
  queryOne,
} from '../db';
import {
  deleteLocalBlob,
  generateBlobKey,
  loadLocalBlob,
  saveLocalBlob,
} from '../../core/storage';
import { nowIso, toLocalDateKey } from '../../core/dates';
import { getSettings, updateSettings } from './settingsRepo';
import type { BackupMeta } from '../../domain/models';

export function listBackups(): BackupMeta[] {
  return queryAll<BackupMeta>('SELECT * FROM backups_meta ORDER BY created_at DESC, id DESC;');
}

export async function createLocalBackupSnapshot(
  source: BackupMeta['source'] = 'manual',
  customLabel?: string
): Promise<BackupMeta> {
  const bytes = exportDatabaseBytes();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: 'application/octet-stream' });
  const storageKey = generateBlobKey('backup');
  const now = nowIso();
  const datePart = toLocalDateKey();
  const label =
    customLabel?.trim() ||
    `${source === 'manual' ? 'Manual' : source === 'auto_daily' ? 'Daily' : 'Weekly'} backup ${datePart}`;

  await saveLocalBlob(storageKey, blob);

  const res = execute(
    `INSERT INTO backups_meta (storage_key, label, file_size, source, created_at)
     VALUES (?, ?, ?, ?, ?);`,
    [storageKey, label, bytes.byteLength, source, now]
  );

  updateSettings({ last_backup_at: now });
  await enforceBackupRetention();

  return queryOne<BackupMeta>('SELECT * FROM backups_meta WHERE id = ?;', [res.lastId])!;
}

export async function enforceBackupRetention(): Promise<void> {
  const settings = getSettings();
  const keepCount = Math.max(1, settings.auto_backup_keep_count || 7);
  const all = listBackups();
  if (all.length <= keepCount) return;

  const toDelete = all.slice(keepCount);
  for (const b of toDelete) {
    await deleteLocalBlob(b.storage_key).catch(() => {});
    execute('DELETE FROM backups_meta WHERE id = ?;', [b.id]);
  }
}

export async function restoreBackupSnapshot(backupId: number): Promise<void> {
  const meta = queryOne<BackupMeta>('SELECT * FROM backups_meta WHERE id = ?;', [backupId]);
  if (!meta) throw new Error('Backup snapshot not found.');
  const blob = await loadLocalBlob(meta.storage_key);
  if (!blob) throw new Error('Local backup file is missing.');
  const buf = await blob.arrayBuffer();
  await importDatabaseBytes(new Uint8Array(buf));
}

export async function deleteBackupSnapshot(backupId: number): Promise<void> {
  const meta = queryOne<BackupMeta>('SELECT * FROM backups_meta WHERE id = ?;', [backupId]);
  if (!meta) return;
  await deleteLocalBlob(meta.storage_key).catch(() => {});
  execute('DELETE FROM backups_meta WHERE id = ?;', [backupId]);
}

export async function maybeRunScheduledBackup(): Promise<BackupMeta | null> {
  const settings = getSettings();
  if (!settings.auto_backup_enabled) return null;

  const lastMs = settings.last_backup_at ? new Date(settings.last_backup_at).getTime() : 0;
  const intervalMs =
    settings.auto_backup_frequency === 'weekly'
      ? 7 * 24 * 60 * 60 * 1000
      : 24 * 60 * 60 * 1000;

  if (Date.now() - lastMs >= intervalMs) {
    return createLocalBackupSnapshot(
      settings.auto_backup_frequency === 'weekly' ? 'auto_weekly' : 'auto_daily'
    );
  }
  return null;
}

export function supportsDirectoryBackup(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function exportBackupToChosenFolder(): Promise<string | null> {
  if (!supportsDirectoryBackup()) return null;
  const picker = (window as unknown as {
    showDirectoryPicker: () => Promise<FileSystemDirectoryHandle>;
  }).showDirectoryPicker;
  const dirHandle = await picker();
  const bytes = exportDatabaseBytes();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const fileName = `vaixja-backup-${toLocalDateKey()}.sqlite`;
  const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(copy);
  await writable.close();
  const now = nowIso();
  updateSettings({ last_backup_at: now });
  execute(
    `INSERT INTO backups_meta (storage_key, label, file_size, source, created_at)
     VALUES (?, ?, ?, 'folder', ?);`,
    [generateBlobKey('folder'), fileName, bytes.byteLength, now]
  );
  return fileName;
}
