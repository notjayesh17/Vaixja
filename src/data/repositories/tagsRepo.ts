import { execute, queryAll, queryOne, runTransaction } from '../db';
import { nowIso } from '../../core/dates';
import type { Tag, TaggableEntityType } from '../../domain/models';

export interface TagWithCount extends Tag {
  usageCount: number;
}

export function listTags(): Tag[] {
  return queryAll<Tag>('SELECT * FROM tags ORDER BY name COLLATE NOCASE ASC;');
}

export function listTagsWithCounts(): TagWithCount[] {
  const tags = listTags();
  const counts = queryAll<{ tag_id: number; cnt: number }>(
    'SELECT tag_id, COUNT(*) as cnt FROM taggables GROUP BY tag_id;'
  );
  const map = new Map(counts.map((c) => [c.tag_id, Number(c.cnt)]));
  return tags.map((t) => ({ ...t, usageCount: map.get(t.id) ?? 0 }));
}

export function createTag(name: string, color: string = '#7C5CFF'): Tag {
  const clean = name.trim().replace(/^#+/, '');
  if (!clean) throw new Error('Tag name is required.');
  const existing = queryOne<Tag>('SELECT * FROM tags WHERE name = ? COLLATE NOCASE;', [clean]);
  if (existing) return existing;
  const res = execute('INSERT INTO tags (name, color, created_at) VALUES (?, ?, ?);', [
    clean,
    color,
    nowIso(),
  ]);
  return queryOne<Tag>('SELECT * FROM tags WHERE id = ?;', [res.lastId])!;
}

export function updateTag(id: number, name: string, color: string): void {
  const clean = name.trim().replace(/^#+/, '');
  if (!clean) throw new Error('Tag name is required.');
  execute('UPDATE tags SET name = ?, color = ? WHERE id = ?;', [clean, color, id]);
}

export function deleteTag(id: number): void {
  execute('DELETE FROM tags WHERE id = ?;', [id]);
}

export function getTagsForEntity(entityType: TaggableEntityType, entityId: number): Tag[] {
  return queryAll<Tag>(
    `SELECT t.* FROM tags t
     INNER JOIN taggables tg ON tg.tag_id = t.id
     WHERE tg.entity_type = ? AND tg.entity_id = ?
     ORDER BY t.name COLLATE NOCASE ASC;`,
    [entityType, entityId]
  );
}

export function setTagsForEntity(
  entityType: TaggableEntityType,
  entityId: number,
  tagIds: number[]
): void {
  const uniqueIds = Array.from(new Set(tagIds));
  const now = nowIso();
  runTransaction(() => {
    execute('DELETE FROM taggables WHERE entity_type = ? AND entity_id = ?;', [
      entityType,
      entityId,
    ]);
    for (const tagId of uniqueIds) {
      execute(
        `INSERT OR IGNORE INTO taggables (tag_id, entity_type, entity_id, created_at)
         VALUES (?, ?, ?, ?);`,
        [tagId, entityType, entityId, now]
      );
    }
  });
}

export function getEntityIdsByTag(entityType: TaggableEntityType, tagId: number): number[] {
  return queryAll<{ entity_id: number }>(
    'SELECT entity_id FROM taggables WHERE entity_type = ? AND tag_id = ?;',
    [entityType, tagId]
  ).map((r) => Number(r.entity_id));
}

export function listEntitiesForTag(
  tagId: number
): { entity_type: TaggableEntityType; entity_id: number }[] {
  return queryAll<{ entity_type: TaggableEntityType; entity_id: number }>(
    'SELECT entity_type, entity_id FROM taggables WHERE tag_id = ? ORDER BY created_at DESC;',
    [tagId]
  );
}

export function getTagMapForType(entityType: TaggableEntityType): Map<number, Tag[]> {
  const rows = queryAll<Tag & { entity_id: number }>(
    `SELECT t.*, tg.entity_id FROM tags t
     INNER JOIN taggables tg ON tg.tag_id = t.id
     WHERE tg.entity_type = ?
     ORDER BY t.name COLLATE NOCASE ASC;`,
    [entityType]
  );
  const map = new Map<number, Tag[]>();
  for (const row of rows) {
    const { entity_id, ...tag } = row;
    const list = map.get(entity_id) ?? [];
    list.push(tag);
    map.set(entity_id, list);
  }
  return map;
}
