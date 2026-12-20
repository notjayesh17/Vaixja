import { execute, queryAll, queryOne, runTransaction } from '../db';
import { addDays, nowIso, toLocalDateKey } from '../../core/dates';
import type {
  ConflictMode,
  ImportHistoryRecord,
  ImportTarget,
  Subject,
} from '../../domain/models';
import type { ImportNode } from '../../domain/textImportParser';

export interface CreatedImportIds {
  subjects: number[];
  chapters: number[];
  topics: number[];
  roadmaps: number[];
  phases: number[];
  milestones: number[];
  roadmap_tasks: number[];
  flashcards: number[];
  mistakes: number[];
  exam_id?: number;
  previous_exam_syllabus?: string;
}

export interface ImportSummary {
  created: number;
  merged: number;
  skipped: number;
  counts: Record<string, number>;
}

export interface ExecuteImportOptions {
  target: ImportTarget;
  sourceFormat: string;
  sourceName?: string;
  nodes: ImportNode[];
  globalConflictMode: ConflictMode;
  contextId?: number; // subjectId, chapterId, roadmapId, phaseId, milestoneId, examId, deckId
  roadmapStartDate?: string;
  setEndDateFromLastTask?: boolean;
}

export interface ExecuteImportResult {
  historyId: number;
  summary: ImportSummary;
  createdIds: CreatedImportIds;
}

const DEFAULT_COLORS = [
  '#7C5CFF',
  '#22D3EE',
  '#34D399',
  '#FBBF24',
  '#F87171',
  '#F472B6',
  '#60A5FA',
  '#FB923C',
  '#A3E635',
  '#2DD4BF',
];

function emptyCreatedIds(): CreatedImportIds {
  return {
    subjects: [],
    chapters: [],
    topics: [],
    roadmaps: [],
    phases: [],
    milestones: [],
    roadmap_tasks: [],
    flashcards: [],
    mistakes: [],
  };
}

function resolveSubjectIdByTag(tag?: string): number | null {
  if (!tag) return null;
  const clean = tag.trim().toLowerCase();
  const subjects = queryAll<Pick<Subject, 'id' | 'name'>>('SELECT id, name FROM subjects;');
  const exact = subjects.find(
    (s) => s.name.toLowerCase() === clean || s.name.replace(/\s+/g, '').toLowerCase() === clean
  );
  if (exact) return exact.id;
  const partial = subjects.find((s) => s.name.toLowerCase().includes(clean));
  return partial ? partial.id : null;
}

export function executeTextImport(options: ExecuteImportOptions): ExecuteImportResult {
  const {
    target,
    sourceFormat,
    sourceName = 'Pasted text',
    nodes,
    globalConflictMode,
    contextId,
    roadmapStartDate,
    setEndDateFromLastTask,
  } = options;

  const now = nowIso();
  const today = roadmapStartDate || toLocalDateKey();
  const createdIds = emptyCreatedIds();
  const summary: ImportSummary = { created: 0, merged: 0, skipped: 0, counts: {} };

  const bump = (key: string) => {
    summary.counts[key] = (summary.counts[key] ?? 0) + 1;
  };

  const modeFor = (node: ImportNode): ConflictMode => node.conflictMode ?? globalConflictMode;

  const historyId = runTransaction(() => {
    const insertChaptersUnderSubject = (subjectId: number, chapterNodes: ImportNode[]) => {
      let maxChOrder = Number(
        queryOne<{ m: number | null }>(
          'SELECT MAX(sort_order) as m FROM chapters WHERE subject_id = ?;',
          [subjectId]
        )?.m ?? -1
      );

      for (const chNode of chapterNodes) {
        if (!chNode.included || !chNode.title.trim()) continue;
        const chTitle = chNode.title.trim();
        const existingCh = queryOne<{ id: number }>(
          'SELECT id FROM chapters WHERE subject_id = ? AND name = ? COLLATE NOCASE;',
          [subjectId, chTitle]
        );
        let chapterId: number;

        if (existingCh) {
          const mode = modeFor(chNode);
          if (mode === 'skip') {
            summary.skipped += 1;
            continue;
          }
          if (mode === 'merge') {
            chapterId = existingCh.id;
            summary.merged += 1;
          } else {
            maxChOrder += 1;
            const uniqueName = makeUniqueName(
              chTitle,
              queryAll<{ name: string }>('SELECT name FROM chapters WHERE subject_id = ?;', [
                subjectId,
              ]).map((r) => r.name)
            );
            const res = execute(
              `INSERT INTO chapters (subject_id, name, status, difficulty, sort_order, created_at, updated_at)
               VALUES (?, ?, ?, 'medium', ?, ?, ?);`,
              [subjectId, uniqueName, chNode.tokens.completed ? 'completed' : 'not_started', maxChOrder, now, now]
            );
            chapterId = res.lastId;
            createdIds.chapters.push(chapterId);
            summary.created += 1;
            bump('chapters');
          }
        } else {
          maxChOrder += 1;
          const res = execute(
            `INSERT INTO chapters (subject_id, name, status, difficulty, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, 'medium', ?, ?, ?);`,
            [subjectId, chTitle, chNode.tokens.completed ? 'completed' : 'not_started', maxChOrder, now, now]
          );
          chapterId = res.lastId;
          createdIds.chapters.push(chapterId);
          summary.created += 1;
          bump('chapters');
        }

        insertTopicsUnderChapter(chapterId, chNode.children);
      }
    };

    const insertTopicsUnderChapter = (chapterId: number, topicNodes: ImportNode[]) => {
      let maxTOrder = Number(
        queryOne<{ m: number | null }>(
          'SELECT MAX(sort_order) as m FROM topics WHERE chapter_id = ?;',
          [chapterId]
        )?.m ?? -1
      );

      for (const tNode of topicNodes) {
        if (!tNode.included || !tNode.title.trim()) continue;
        const tTitle = tNode.title.trim();
        const existingT = queryOne<{ id: number }>(
          'SELECT id FROM topics WHERE chapter_id = ? AND name = ? COLLATE NOCASE;',
          [chapterId, tTitle]
        );

        if (existingT) {
          const mode = modeFor(tNode);
          if (mode === 'skip') {
            summary.skipped += 1;
            continue;
          }
          if (mode === 'merge') {
            if (tNode.tokens.completed) {
              execute('UPDATE topics SET is_completed = 1, updated_at = ? WHERE id = ?;', [
                now,
                existingT.id,
              ]);
            }
            summary.merged += 1;
            continue;
          }
          const uniqueName = makeUniqueName(
            tTitle,
            queryAll<{ name: string }>('SELECT name FROM topics WHERE chapter_id = ?;', [
              chapterId,
            ]).map((r) => r.name)
          );
          maxTOrder += 1;
          const res = execute(
            `INSERT INTO topics (chapter_id, name, is_completed, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?);`,
            [chapterId, uniqueName, tNode.tokens.completed ? 1 : 0, maxTOrder, now, now]
          );
          createdIds.topics.push(res.lastId);
          summary.created += 1;
          bump('topics');
        } else {
          maxTOrder += 1;
          const res = execute(
            `INSERT INTO topics (chapter_id, name, is_completed, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?);`,
            [chapterId, tTitle, tNode.tokens.completed ? 1 : 0, maxTOrder, now, now]
          );
          createdIds.topics.push(res.lastId);
          summary.created += 1;
          bump('topics');
        }
      }
    };

    const insertRoadmapTasksUnderMilestone = (
      milestoneId: number,
      taskNodes: ImportNode[],
      trackMaxDate: { value: string | null }
    ) => {
      let maxOrder = Number(
        queryOne<{ m: number | null }>(
          'SELECT MAX(sort_order) as m FROM roadmap_tasks WHERE milestone_id = ?;',
          [milestoneId]
        )?.m ?? -1
      );

      for (const node of taskNodes) {
        if (!node.included || !node.title.trim()) continue;
        const title = node.title.trim();
        const existing = queryOne<{ id: number }>(
          'SELECT id FROM roadmap_tasks WHERE milestone_id = ? AND title = ? COLLATE NOCASE;',
          [milestoneId, title]
        );
        if (existing) {
          const mode = modeFor(node);
          if (mode === 'skip') {
            summary.skipped += 1;
            continue;
          }
          if (mode === 'merge') {
            if (node.tokens.dueDate) {
              execute('UPDATE roadmap_tasks SET due_date = ?, updated_at = ? WHERE id = ?;', [
                node.tokens.dueDate,
                now,
                existing.id,
              ]);
            }
            summary.merged += 1;
            continue;
          }
        }
        maxOrder += 1;
        const dueDate = node.tokens.dueDate ?? null;
        if (dueDate && (!trackMaxDate.value || dueDate > trackMaxDate.value)) {
          trackMaxDate.value = dueDate;
        }
        const subjectId = resolveSubjectIdByTag(node.tokens.subjectTag);
        const completed = node.tokens.completed ? 1 : 0;
        const res = execute(
          `INSERT INTO roadmap_tasks (
            milestone_id, subject_id, chapter_id, title, notes, due_date, due_time,
            estimated_minutes, priority, repeat_rule, reminder_enabled, is_completed,
            completed_at, sort_order, created_at, updated_at
          ) VALUES (?, ?, NULL, ?, '', ?, NULL, ?, ?, 'none', 0, ?, ?, ?, ?, ?);`,
          [
            milestoneId,
            subjectId,
            title,
            dueDate,
            node.tokens.estimatedMinutes ?? 30,
            node.tokens.priority ?? 'medium',
            completed,
            completed ? now : null,
            maxOrder,
            now,
            now,
          ]
        );
        createdIds.roadmap_tasks.push(res.lastId);
        summary.created += 1;
        bump('tasks');
      }
    };

    const insertMilestonesUnderPhase = (
      phaseId: number,
      milestoneNodes: ImportNode[],
      defaultDate: string,
      trackMaxDate: { value: string | null }
    ) => {
      let maxOrder = Number(
        queryOne<{ m: number | null }>(
          'SELECT MAX(sort_order) as m FROM milestones WHERE phase_id = ?;',
          [phaseId]
        )?.m ?? -1
      );

      for (const msNode of milestoneNodes) {
        if (!msNode.included || !msNode.title.trim()) continue;
        const msTitle = msNode.title.trim();
        const existing = queryOne<{ id: number }>(
          'SELECT id FROM milestones WHERE phase_id = ? AND title = ? COLLATE NOCASE;',
          [phaseId, msTitle]
        );
        let milestoneId: number;
        if (existing && modeFor(msNode) === 'skip') {
          summary.skipped += 1;
          continue;
        } else if (existing && modeFor(msNode) === 'merge') {
          milestoneId = existing.id;
          summary.merged += 1;
        } else {
          maxOrder += 1;
          const targetDate = msNode.tokens.endDate ?? msNode.tokens.dueDate ?? defaultDate;
          if (!trackMaxDate.value || targetDate > trackMaxDate.value) {
            trackMaxDate.value = targetDate;
          }
          const subjectId = resolveSubjectIdByTag(msNode.tokens.subjectTag);
          const res = execute(
            `INSERT INTO milestones (phase_id, subject_id, chapter_ids, title, target_date, status, sort_order, created_at, updated_at)
             VALUES (?, ?, '[]', ?, ?, ?, ?, ?, ?);`,
            [
              phaseId,
              subjectId,
              msTitle,
              targetDate,
              msNode.tokens.completed ? 'completed' : 'not_started',
              maxOrder,
              now,
              now,
            ]
          );
          milestoneId = res.lastId;
          createdIds.milestones.push(milestoneId);
          summary.created += 1;
          bump('milestones');
        }
        insertRoadmapTasksUnderMilestone(milestoneId, msNode.children, trackMaxDate);
      }
    };

    const insertPhasesUnderRoadmap = (
      roadmapId: number,
      phaseNodes: ImportNode[],
      defaultStart: string,
      trackMaxDate: { value: string | null }
    ) => {
      let maxOrder = Number(
        queryOne<{ m: number | null }>(
          'SELECT MAX(sort_order) as m FROM phases WHERE roadmap_id = ?;',
          [roadmapId]
        )?.m ?? -1
      );

      phaseNodes.forEach((pNode, idx) => {
        if (!pNode.included || !pNode.title.trim()) return;
        const pTitle = pNode.title.trim();
        const existing = queryOne<{ id: number }>(
          'SELECT id FROM phases WHERE roadmap_id = ? AND name = ? COLLATE NOCASE;',
          [roadmapId, pTitle]
        );
        let phaseId: number;
        const pStart = pNode.tokens.startDate ?? defaultStart;
        const pEnd = pNode.tokens.endDate ?? addDays(pStart, 14);
        if (existing && modeFor(pNode) === 'skip') {
          summary.skipped += 1;
          return;
        } else if (existing && modeFor(pNode) === 'merge') {
          phaseId = existing.id;
          summary.merged += 1;
        } else {
          maxOrder += 1;
          const color = DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
          const res = execute(
            `INSERT INTO phases (roadmap_id, name, start_date, end_date, sort_order, color, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
            [roadmapId, pTitle, pStart, pEnd >= pStart ? pEnd : pStart, maxOrder, color, now, now]
          );
          phaseId = res.lastId;
          createdIds.phases.push(phaseId);
          summary.created += 1;
          bump('phases');
        }
        insertMilestonesUnderPhase(phaseId, pNode.children, pEnd, trackMaxDate);
      });
    };

    if (target === 'subjects') {
      let maxSOrder = Number(
        queryOne<{ m: number | null }>('SELECT MAX(sort_order) as m FROM subjects;')?.m ?? -1
      );
      nodes.forEach((sNode, idx) => {
        if (!sNode.included || !sNode.title.trim()) return;
        const name = sNode.title.trim();
        const existing = queryOne<{ id: number }>(
          'SELECT id FROM subjects WHERE name = ? COLLATE NOCASE;',
          [name]
        );
        let subjectId: number;
        if (existing) {
          const mode = modeFor(sNode);
          if (mode === 'skip') {
            summary.skipped += 1;
            return;
          }
          if (mode === 'merge') {
            subjectId = existing.id;
            summary.merged += 1;
          } else {
            const uniqueName = makeUniqueName(
              name,
              queryAll<{ name: string }>('SELECT name FROM subjects;').map((r) => r.name)
            );
            maxSOrder += 1;
            const res = execute(
              `INSERT INTO subjects (name, color, icon, target_hours, sort_order, created_at, updated_at)
               VALUES (?, ?, 'book-open', 0, ?, ?, ?);`,
              [uniqueName, DEFAULT_COLORS[idx % DEFAULT_COLORS.length], maxSOrder, now, now]
            );
            subjectId = res.lastId;
            createdIds.subjects.push(subjectId);
            summary.created += 1;
            bump('subjects');
          }
        } else {
          maxSOrder += 1;
          const res = execute(
            `INSERT INTO subjects (name, color, icon, target_hours, sort_order, created_at, updated_at)
             VALUES (?, ?, 'book-open', 0, ?, ?, ?);`,
            [name, DEFAULT_COLORS[idx % DEFAULT_COLORS.length], maxSOrder, now, now]
          );
          subjectId = res.lastId;
          createdIds.subjects.push(subjectId);
          summary.created += 1;
          bump('subjects');
        }
        insertChaptersUnderSubject(subjectId, sNode.children);
      });
    } else if (target === 'subject_chapters') {
      if (!contextId) throw new Error('Target subject ID is required.');
      insertChaptersUnderSubject(contextId, nodes);
    } else if (target === 'chapter_topics') {
      if (!contextId) throw new Error('Target chapter ID is required.');
      insertTopicsUnderChapter(contextId, nodes);
    } else if (target === 'roadmap') {
      const trackMaxDate: { value: string | null } = { value: null };
      nodes.forEach((rmNode, idx) => {
        if (!rmNode.included || !rmNode.title.trim()) return;
        const rmTitle = rmNode.title.trim();
        const existing = queryOne<{ id: number }>(
          'SELECT id FROM roadmaps WHERE title = ? COLLATE NOCASE;',
          [rmTitle]
        );
        let roadmapId: number;
        const rStart = rmNode.tokens.startDate ?? today;
        const rEnd = rmNode.tokens.endDate ?? addDays(rStart, 30);
        if (existing && modeFor(rmNode) === 'skip') {
          summary.skipped += 1;
          return;
        } else if (existing && modeFor(rmNode) === 'merge') {
          roadmapId = existing.id;
          summary.merged += 1;
        } else {
          const res = execute(
            `INSERT INTO roadmaps (title, goal, start_date, end_date, status, cover_color, created_at, updated_at)
             VALUES (?, '', ?, ?, 'active', ?, ?, ?);`,
            [
              rmTitle,
              rStart,
              rEnd >= rStart ? rEnd : rStart,
              DEFAULT_COLORS[idx % DEFAULT_COLORS.length],
              now,
              now,
            ]
          );
          roadmapId = res.lastId;
          createdIds.roadmaps.push(roadmapId);
          summary.created += 1;
          bump('roadmaps');
        }
        insertPhasesUnderRoadmap(roadmapId, rmNode.children, rStart, trackMaxDate);
        if (setEndDateFromLastTask && trackMaxDate.value && trackMaxDate.value >= rStart) {
          execute('UPDATE roadmaps SET end_date = ?, updated_at = ? WHERE id = ?;', [
            trackMaxDate.value,
            now,
            roadmapId,
          ]);
        }
      });
    } else if (target === 'roadmap_phase') {
      if (!contextId) throw new Error('Target roadmap ID is required.');
      const trackMaxDate: { value: string | null } = { value: null };
      insertPhasesUnderRoadmap(contextId, nodes, today, trackMaxDate);
      if (setEndDateFromLastTask && trackMaxDate.value) {
        execute('UPDATE roadmaps SET end_date = ?, updated_at = ? WHERE id = ?;', [
          trackMaxDate.value,
          now,
          contextId,
        ]);
      }
    } else if (target === 'roadmap_milestone') {
      if (!contextId) throw new Error('Target milestone ID is required.');
      const trackMaxDate: { value: string | null } = { value: null };
      insertRoadmapTasksUnderMilestone(contextId, nodes, trackMaxDate);
    } else if (target === 'exam_syllabus') {
      if (!contextId) throw new Error('Target exam ID is required.');
      const exam = queryOne<{ id: number; syllabus: string }>(
        'SELECT id, syllabus FROM exams WHERE id = ?;',
        [contextId]
      );
      if (!exam) throw new Error('Exam not found.');
      createdIds.exam_id = exam.id;
      createdIds.previous_exam_syllabus = exam.syllabus;
      const flattenLines = (list: ImportNode[], depth = 0): string[] => {
        const out: string[] = [];
        for (const n of list) {
          if (!n.included || !n.title.trim()) continue;
          const prefix = '  '.repeat(depth);
          const check = n.tokens.completed ? '[x] ' : '[ ] ';
          out.push(`${prefix}${check}${n.title.trim()}`);
          if (n.children.length > 0) {
            out.push(...flattenLines(n.children, depth + 1));
          }
          summary.created += 1;
          bump('items');
        }
        return out;
      };
      const importedLines = flattenLines(nodes);
      const nextSyllabus =
        globalConflictMode === 'merge' && exam.syllabus.trim()
          ? `${exam.syllabus.trim()}\n${importedLines.join('\n')}`
          : importedLines.join('\n');
      execute('UPDATE exams SET syllabus = ?, updated_at = ? WHERE id = ?;', [
        nextSyllabus,
        now,
        exam.id,
      ]);
    } else if (target === 'flashcards') {
      if (!contextId) throw new Error('Target flashcard deck ID is required.');
      for (const n of nodes) {
        if (!n.included || !n.title.trim() || !n.extra?.back?.trim()) continue;
        const front = n.title.trim();
        const back = n.extra.back.trim();
        const existing = queryOne<{ id: number }>(
          'SELECT id FROM flashcards WHERE deck_id = ? AND front = ? COLLATE NOCASE;',
          [contextId, front]
        );
        if (existing) {
          const mode = modeFor(n);
          if (mode === 'skip') {
            summary.skipped += 1;
            continue;
          }
          if (mode === 'merge') {
            execute('UPDATE flashcards SET back = ?, updated_at = ? WHERE id = ?;', [
              back,
              now,
              existing.id,
            ]);
            summary.merged += 1;
            continue;
          }
        }
        const res = execute(
          `INSERT INTO flashcards (deck_id, front, back, image_blob_key, interval_days, ease_factor, repetitions, due_date, created_at, updated_at)
           VALUES (?, ?, ?, NULL, 0, 2.5, 0, ?, ?, ?);`,
          [contextId, front, back, toLocalDateKey(), now, now]
        );
        createdIds.flashcards.push(res.lastId);
        summary.created += 1;
        bump('flashcards');
      }
      execute('UPDATE flashcard_decks SET updated_at = ? WHERE id = ?;', [now, contextId]);
    } else if (target === 'mistakes') {
      for (const n of nodes) {
        if (!n.included || !n.title.trim()) continue;
        const question = n.title.trim();
        const existing = queryOne<{ id: number }>(
          'SELECT id FROM mistakes WHERE question = ? COLLATE NOCASE;',
          [question]
        );
        if (existing && modeFor(n) === 'skip') {
          summary.skipped += 1;
          continue;
        }
        const subjectId = resolveSubjectIdByTag(n.tokens.subjectTag) ?? contextId ?? null;
        const res = execute(
          `INSERT INTO mistakes (
            subject_id, chapter_id, test_id, question, wrong_answer, correct_answer,
            reason, category, image_blob_key, is_mastered, mastered_at, review_count,
            created_at, updated_at
          ) VALUES (?, NULL, NULL, ?, ?, ?, ?, ?, NULL, 0, NULL, 0, ?, ?);`,
          [
            subjectId,
            question,
            n.extra?.wrongAnswer ?? '',
            n.extra?.correctAnswer ?? '',
            n.extra?.reason ?? '',
            n.extra?.category ?? 'concept_gap',
            now,
            now,
          ]
        );
        createdIds.mistakes.push(res.lastId);
        summary.created += 1;
        bump('mistakes');
      }
    }

    const histRes = execute(
      `INSERT INTO import_history (target, source_format, source_name, summary_json, created_ids_json, is_undone, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?);`,
      [
        target,
        sourceFormat,
        sourceName,
        JSON.stringify(summary),
        JSON.stringify(createdIds),
        now,
      ]
    );
    return histRes.lastId;
  });

  return { historyId, summary, createdIds };
}

function makeUniqueName(base: string, existingNames: string[]): string {
  const lowerSet = new Set(existingNames.map((n) => n.toLowerCase()));
  let i = 2;
  while (lowerSet.has(`${base} (${i})`.toLowerCase())) {
    i += 1;
  }
  return `${base} (${i})`;
}

export function listImportHistory(): ImportHistoryRecord[] {
  return queryAll<ImportHistoryRecord>(
    'SELECT * FROM import_history ORDER BY created_at DESC, id DESC;'
  );
}

export function undoImport(historyId: number): boolean {
  const record = queryOne<ImportHistoryRecord>('SELECT * FROM import_history WHERE id = ?;', [
    historyId,
  ]);
  if (!record || record.is_undone === 1) return false;

  const ids = JSON.parse(record.created_ids_json) as CreatedImportIds;
  const now = nowIso();

  runTransaction(() => {
    const delByIds = (table: string, idList?: number[]) => {
      if (!idList || idList.length === 0) return;
      const placeholders = idList.map(() => '?').join(',');
      execute(`DELETE FROM ${table} WHERE id IN (${placeholders});`, idList);
    };

    // Delete leaf entities before parents
    delByIds('roadmap_tasks', ids.roadmap_tasks);
    delByIds('milestones', ids.milestones);
    delByIds('phases', ids.phases);
    delByIds('roadmaps', ids.roadmaps);
    delByIds('topics', ids.topics);
    delByIds('chapters', ids.chapters);
    delByIds('subjects', ids.subjects);
    delByIds('flashcards', ids.flashcards);
    delByIds('mistakes', ids.mistakes);

    if (ids.exam_id !== undefined && ids.previous_exam_syllabus !== undefined) {
      execute('UPDATE exams SET syllabus = ?, updated_at = ? WHERE id = ?;', [
        ids.previous_exam_syllabus,
        now,
        ids.exam_id,
      ]);
    }

    execute('UPDATE import_history SET is_undone = 1, undone_at = ? WHERE id = ?;', [
      now,
      historyId,
    ]);
  });

  return true;
}
