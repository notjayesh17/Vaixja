import { execute, queryAll, queryOne, runTransaction } from '../db';
import { nowIso } from '../../core/dates';
import { deleteLocalBlob } from '../../core/storage';
import type { AudioTrack, Playlist } from '../../domain/models';

export function listTracks(): AudioTrack[] {
  return queryAll<AudioTrack>('SELECT * FROM tracks ORDER BY created_at DESC, id DESC;');
}

export function createTrack(input: {
  title: string;
  artist?: string;
  file_name: string;
  blob_key: string;
  file_size: number;
  duration_seconds: number;
}): AudioTrack {
  const res = execute(
    `INSERT INTO tracks (title, artist, file_name, blob_key, file_size, duration_seconds, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?);`,
    [
      input.title.trim() || input.file_name,
      input.artist?.trim() ?? '',
      input.file_name,
      input.blob_key,
      input.file_size,
      Math.max(0, input.duration_seconds),
      nowIso(),
    ]
  );
  return queryOne<AudioTrack>('SELECT * FROM tracks WHERE id = ?;', [res.lastId])!;
}

export function updateTrackMetadata(id: number, title: string, artist: string): void {
  const cleanTitle = title.trim();
  if (!cleanTitle) throw new Error('Track title is required.');
  execute('UPDATE tracks SET title = ?, artist = ? WHERE id = ?;', [
    cleanTitle,
    artist.trim(),
    id,
  ]);
}

export async function deleteTrack(id: number): Promise<void> {
  const existing = queryOne<AudioTrack>('SELECT * FROM tracks WHERE id = ?;', [id]);
  execute('DELETE FROM tracks WHERE id = ?;', [id]);
  if (existing?.blob_key) {
    try {
      await deleteLocalBlob(existing.blob_key);
    } catch {
      // Ignore blob cleanup error
    }
  }
}

export function listPlaylists(): Array<Playlist & { trackCount: number }> {
  return queryAll<Playlist & { trackCount: number }>(
    `SELECT p.*, COUNT(pt.id) as trackCount
     FROM playlists p
     LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
     GROUP BY p.id
     ORDER BY p.name COLLATE NOCASE ASC;`
  );
}

export function createPlaylist(name: string, description = ''): Playlist {
  const cleanName = name.trim();
  if (!cleanName) throw new Error('Playlist name is required.');
  const dup = queryOne<{ id: number }>(
    'SELECT id FROM playlists WHERE LOWER(name) = LOWER(?);',
    [cleanName]
  );
  if (dup) throw new Error(`Playlist "${cleanName}" already exists.`);
  const now = nowIso();
  const res = execute(
    'INSERT INTO playlists (name, description, created_at, updated_at) VALUES (?, ?, ?, ?);',
    [cleanName, description.trim(), now, now]
  );
  return queryOne<Playlist>('SELECT * FROM playlists WHERE id = ?;', [res.lastId])!;
}

export function updatePlaylist(id: number, name: string, description: string): void {
  const cleanName = name.trim();
  if (!cleanName) throw new Error('Playlist name is required.');
  const dup = queryOne<{ id: number }>(
    'SELECT id FROM playlists WHERE LOWER(name) = LOWER(?) AND id != ?;',
    [cleanName, id]
  );
  if (dup) throw new Error(`Another playlist named "${cleanName}" already exists.`);
  execute('UPDATE playlists SET name = ?, description = ?, updated_at = ? WHERE id = ?;', [
    cleanName,
    description.trim(),
    nowIso(),
    id,
  ]);
}

export function deletePlaylist(id: number): void {
  execute('DELETE FROM playlists WHERE id = ?;', [id]);
}

export function listTracksInPlaylist(playlistId: number): AudioTrack[] {
  return queryAll<AudioTrack>(
    `SELECT t.* FROM tracks t
     JOIN playlist_tracks pt ON pt.track_id = t.id
     WHERE pt.playlist_id = ?
     ORDER BY pt.sort_order ASC, pt.id ASC;`,
    [playlistId]
  );
}

export function addTrackToPlaylist(playlistId: number, trackId: number): void {
  const exists = queryOne<{ id: number }>(
    'SELECT id FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?;',
    [playlistId, trackId]
  );
  if (exists) return;
  const maxOrder = queryOne<{ m: number }>(
    'SELECT COALESCE(MAX(sort_order), -1) as m FROM playlist_tracks WHERE playlist_id = ?;',
    [playlistId]
  );
  execute(
    'INSERT INTO playlist_tracks (playlist_id, track_id, sort_order) VALUES (?, ?, ?);',
    [playlistId, trackId, (maxOrder?.m ?? -1) + 1]
  );
}

export function removeTrackFromPlaylist(playlistId: number, trackId: number): void {
  execute('DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?;', [
    playlistId,
    trackId,
  ]);
}

export function reorderPlaylistTracks(playlistId: number, orderedTrackIds: number[]): void {
  runTransaction(() => {
    orderedTrackIds.forEach((trackId, idx) => {
      execute(
        'UPDATE playlist_tracks SET sort_order = ? WHERE playlist_id = ? AND track_id = ?;',
        [idx, playlistId, trackId]
      );
    });
  });
}
