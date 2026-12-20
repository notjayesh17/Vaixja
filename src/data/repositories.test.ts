import test from 'node:test';
import assert from 'node:assert/strict';
import initSqlJs from 'sql.js';
import { attachDatabaseForTesting, getSchemaVersion } from './db';
import {
  createChapter,
  createSubject,
  createTopic,
  deleteSubject,
  getSubjectCascadeCounts,
  listChapters,
  listSubjectsWithStats,
  listTopics,
  toggleTopicCompleted,
} from './repositories/subjectsRepo';
import { createTask, listTasks, toggleTaskCompleted } from './repositories/tasksRepo';
import { createNote, listNotes } from './repositories/notesRepo';
import {
  completeRevision,
  listRevisions,
  scheduleRevisionsForStudy,
} from './repositories/revisionsRepo';
import { createStudySession, getActiveTimerState, saveActiveTimerState } from './repositories/sessionsRepo';
import { evaluateAndUnlockAchievements, listAchievements } from './repositories/achievementsRepo';
import { getSettings, updateSettings } from './repositories/settingsRepo';

import {
  addTaskDependency,
  createMilestone,
  createPhase,
  createRoadmap,
  createRoadmapTask,
  duplicateRoadmap,
  getRoadmapProgress,
  listMilestones,
  listPhases,
  listRoadmapTasks,
  rescheduleAllOverdueTasks,
  toggleRoadmapTaskCompleted,
} from './repositories/roadmapRepo';
import { markRevisionHard } from './repositories/revisionsRepo';
import { executeTextImport, listImportHistory, undoImport } from './repositories/importRepo';
import {
  createFlashcard,
  createFlashcardDeck,
  listDueFlashcards,
  reviewFlashcard,
} from './repositories/flashcardsRepo';
import {
  createTag,
  getEntityIdsByTag,
  getTagsForEntity,
  setTagsForEntity,
} from './repositories/tagsRepo';
import {
  earnFreezeFromAchievement,
  getAvailableStreakFreezes,
  getGoals,
  getUsedFreezeDateKeys,
  updateGoals,
  useStreakFreezeForDate,
} from './repositories/goalsRepo';
import { computeWeeklyReviewStats, upsertWeeklyReview } from './repositories/weeklyReviewRepo';
import { addRecentSearch, clearRecentSearches, getRecentSearches, globalSearch } from './repositories/searchRepo';
import { parseTextToTree } from '../domain/textImportParser';
import { calculateProtectedStreaks } from '../domain/streakProtection';
import { generatePinSalt, hashPin, verifyPin } from '../domain/pinCrypto';
import { calculateChapterProgress } from '../domain/calculations';
import { toLocalDateKey, addDays } from '../core/dates';

async function setupInMemoryDb() {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  attachDatabaseForTesting(db);
  return db;
}

test('fresh schema v4 starts empty except system settings, default goals, and achievement definitions', async () => {
  await setupInMemoryDb();
  assert.equal(getSchemaVersion(), 4);
  assert.equal(listSubjectsWithStats().length, 0);
  assert.equal(listTasks().length, 0);
  assert.equal(listNotes().length, 0);
  assert.ok(listAchievements().length >= 15);
  const s = getSettings();
  assert.equal(s.pomodoro_focus_minutes, 25);
  assert.equal(s.theme_mode, 'dark');
  assert.equal(s.accent_color, 'violet');
  assert.equal(s.reduce_motion, 0);
  assert.equal(s.haptics_enabled, 1);
});

test('subject -> chapter -> topic progress and cascade deletion work properly', async () => {
  await setupInMemoryDb();
  const subj = createSubject({ name: 'Physics', color: '#7C5CFF', icon: 'atom', target_hours: 40 });
  const ch = createChapter({ subject_id: subj.id, name: 'Kinematics', difficulty: 'medium' });
  assert.equal(calculateChapterProgress({ status: 'revised' }, []), 100);
  const t1 = createTopic(ch.id, 'Velocity');
  createTopic(ch.id, 'Acceleration');

  toggleTopicCompleted(t1.id, true);
  const stats = listSubjectsWithStats();
  assert.equal(stats[0].progressPercent, 50);

  const counts = getSubjectCascadeCounts(subj.id);
  assert.equal(counts.chapters, 1);
  assert.equal(counts.topics, 2);

  deleteSubject(subj.id);
  assert.equal(listChapters(subj.id).length, 0);
  assert.equal(listTopics(ch.id).length, 0);
});

test('duplicate subject name is rejected', async () => {
  await setupInMemoryDb();
  createSubject({ name: 'Mathematics', color: '#34D399', icon: 'calculator', target_hours: 20 });
  assert.throws(() =>
    createSubject({ name: 'mathematics', color: '#34D399', icon: 'calculator', target_hours: 10 })
  );
});

test('completing a repeating task spawns the next scheduled task', async () => {
  await setupInMemoryDb();
  const task = createTask({
    title: 'Daily Problem Set',
    due_date: '2026-12-19',
    repeat_rule: 'daily',
  });
  const spawned = toggleTaskCompleted(task.id, true);
  assert.ok(spawned);
  assert.equal(spawned.due_date, '2026-12-20');
  assert.equal(listTasks().length, 2);
});

test('notes FTS4 virtual table matches titles, bodies, and tags', async () => {
  await setupInMemoryDb();
  createNote({
    title: 'Fourier Transform Notes',
    body: 'Decomposes signals into frequency components.',
    tags: 'signals, math',
  });
  createNote({
    title: 'Organic Chemistry',
    body: 'Alkene addition reactions.',
    tags: 'chem',
  });
  const matches = listNotes({ search: 'frequency' });
  assert.equal(matches.length, 1);
  assert.equal(matches[0].title, 'Fourier Transform Notes');
});

test('spaced repetition generates, completes, and marks revisions hard', async () => {
  await setupInMemoryDb();
  updateSettings({ revision_intervals: '1,3,7' });
  const subj = createSubject({ name: 'Biology', color: '#34D399', icon: 'microscope', target_hours: 10 });
  const ch = createChapter({ subject_id: subj.id, name: 'Mitosis', difficulty: 'easy' });
  const created = scheduleRevisionsForStudy({
    subject_id: subj.id,
    chapter_id: ch.id,
    studied_date: '2026-12-19',
  });
  assert.equal(created.length, 3);
  completeRevision(created[0].id);
  const all = listRevisions();
  assert.equal(all.filter((r) => r.is_completed === 1).length, 1);

  const harder = markRevisionHard(created[2].id);
  assert.ok(harder);
  assert.equal(harder.interval_day, 3);
});

test('timer state persists roadmap_task_id, focus_rating, and unlocks achievements', async () => {
  await setupInMemoryDb();
  const rm = createRoadmap({
    title: 'Midterm Plan',
    start_date: '2026-12-01',
    end_date: '2026-12-30',
  });
  const ph = createPhase({ roadmap_id: rm.id, name: 'Core', start_date: '2026-12-01', end_date: '2026-12-15' });
  const ms = createMilestone({ phase_id: ph.id, title: 'Week 1', target_date: '2026-12-07' });
  const rt = createRoadmapTask({ milestone_id: ms.id, title: 'Read Ch 1' });

  saveActiveTimerState({
    is_running: 1,
    is_paused: 0,
    mode: 'stopwatch',
    phase: 'focus',
    subject_id: null,
    chapter_id: null,
    task_id: null,
    roadmap_task_id: rt.id,
    started_at_ms: 1700000000000,
    accumulated_seconds: 120,
    target_seconds: 0,
    pomodoro_round: 1,
  });
  assert.equal(getActiveTimerState().accumulated_seconds, 120);
  assert.equal(getActiveTimerState().roadmap_task_id, rt.id);

  const session = createStudySession({
    mode: 'stopwatch',
    roadmap_task_id: rt.id,
    started_at: '2026-12-19T08:00:00Z',
    ended_at: '2026-12-19T09:00:00Z',
    duration_seconds: 3600,
    focus_rating: 5,
  });
  assert.equal(session.focus_rating, 5);
  assert.equal(session.roadmap_task_id, rt.id);

  const newly = evaluateAndUnlockAchievements();
  assert.ok(newly.some((a) => a.key === 'first_session'));
});

test('roadmap hierarchy, dependency blocking, chapter sync, overdue spread, and duplication work', async () => {
  await setupInMemoryDb();
  const subj = createSubject({ name: 'Chemistry', color: '#22D3EE', icon: 'flask-conical', target_hours: 30 });
  const ch = createChapter({ subject_id: subj.id, name: 'Atomic Structure', difficulty: 'hard' });

  const rm = createRoadmap({
    title: 'Finals Prep',
    start_date: '2026-12-01',
    end_date: '2026-12-20',
  });
  const ph = createPhase({
    roadmap_id: rm.id,
    name: 'Foundation',
    start_date: '2026-12-01',
    end_date: '2026-12-10',
  });
  const ms = createMilestone({
    phase_id: ph.id,
    subject_id: subj.id,
    chapter_ids: [ch.id],
    title: 'Basics',
    target_date: '2026-12-08',
  });
  const yesterday = addDays(toLocalDateKey(), -2);
  const t1 = createRoadmapTask({
    milestone_id: ms.id,
    subject_id: subj.id,
    chapter_id: ch.id,
    title: 'Read notes',
    due_date: yesterday,
  });
  const t2 = createRoadmapTask({
    milestone_id: ms.id,
    subject_id: subj.id,
    chapter_id: ch.id,
    title: 'Solve problems',
    due_date: yesterday,
  });

  addTaskDependency(t2.id, t1.id);
  assert.throws(() => addTaskDependency(t1.id, t2.id));
  assert.throws(() => toggleRoadmapTaskCompleted(t2.id, true));

  toggleRoadmapTaskCompleted(t1.id, true);
  assert.equal(getRoadmapProgress(rm.id), 50);
  assert.equal(listChapters(subj.id)[0].status, 'in_progress');

  toggleRoadmapTaskCompleted(t2.id, true);
  assert.equal(getRoadmapProgress(rm.id), 100);
  assert.equal(listChapters(subj.id)[0].status, 'completed');

  // Test overdue spread
  const t3 = createRoadmapTask({ milestone_id: ms.id, title: 'Overdue A', due_date: yesterday });
  const moved = rescheduleAllOverdueTasks(rm.id, 2);
  assert.equal(moved, 1);
  const refreshedT3 = listRoadmapTasks(ms.id).find((t) => t.id === t3.id)!;
  assert.equal(refreshedT3.due_date, toLocalDateKey());

  // Test duplicate roadmap shifts dates cleanly
  const copy = duplicateRoadmap(rm.id, 'Spring Prep', '2027-01-01');
  assert.equal(copy.start_date, '2027-01-01');
  assert.equal(copy.end_date, '2027-01-20');
  assert.equal(listPhases(copy.id).length, 1);
  assert.equal(listMilestones(listPhases(copy.id)[0].id).length, 1);
  assert.equal(listRoadmapTasks(listMilestones(listPhases(copy.id)[0].id)[0].id).length, 3);
});

test('v1 database with legacy tasks upgrades to v2 and preserves tasks in default roadmap', async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  db.run(`
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL);
    INSERT INTO schema_migrations VALUES (1, 'initial_vaixja_schema', '2026-12-01T00:00:00Z');
    CREATE TABLE subjects (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, color TEXT NOT NULL, icon TEXT NOT NULL, target_hours REAL NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE chapters (id INTEGER PRIMARY KEY AUTOINCREMENT, subject_id INTEGER NOT NULL, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'not_started', difficulty TEXT NOT NULL DEFAULT 'medium', sort_order INTEGER NOT NULL DEFAULT 0, last_studied_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE topics (id INTEGER PRIMARY KEY AUTOINCREMENT, chapter_id INTEGER NOT NULL, name TEXT NOT NULL, is_completed INTEGER NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL DEFAULT 0, last_studied_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, subject_id INTEGER, chapter_id INTEGER, title TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', priority TEXT NOT NULL DEFAULT 'medium', due_date TEXT, due_time TEXT, estimated_minutes INTEGER NOT NULL DEFAULT 30, repeat_rule TEXT NOT NULL DEFAULT 'none', reminder_enabled INTEGER NOT NULL DEFAULT 0, is_completed INTEGER NOT NULL DEFAULT 0, completed_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE exams (id INTEGER PRIMARY KEY AUTOINCREMENT, subject_id INTEGER, title TEXT NOT NULL, exam_date TEXT NOT NULL, exam_time TEXT, venue TEXT NOT NULL DEFAULT '', syllabus TEXT NOT NULL DEFAULT '', weightage REAL, reminder_days_before INTEGER NOT NULL DEFAULT 3, reminder_enabled INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE study_sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, subject_id INTEGER, chapter_id INTEGER, task_id INTEGER, mode TEXT NOT NULL DEFAULT 'stopwatch', started_at TEXT NOT NULL, ended_at TEXT NOT NULL, duration_seconds INTEGER NOT NULL DEFAULT 0, notes TEXT NOT NULL DEFAULT '', is_manual INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE active_timer_state (id INTEGER PRIMARY KEY CHECK (id = 1), is_running INTEGER NOT NULL DEFAULT 0, is_paused INTEGER NOT NULL DEFAULT 0, mode TEXT NOT NULL DEFAULT 'pomodoro', phase TEXT NOT NULL DEFAULT 'focus', subject_id INTEGER, chapter_id INTEGER, task_id INTEGER, started_at_ms INTEGER, accumulated_seconds INTEGER NOT NULL DEFAULT 0, target_seconds INTEGER NOT NULL DEFAULT 1500, pomodoro_round INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
    CREATE TABLE achievements (key TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, threshold REAL NOT NULL, icon TEXT NOT NULL, unlocked_at TEXT);
    CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), theme_mode TEXT NOT NULL DEFAULT 'dark', accent_color TEXT NOT NULL DEFAULT 'violet', week_start_day INTEGER NOT NULL DEFAULT 1, pomodoro_focus_minutes INTEGER NOT NULL DEFAULT 25, pomodoro_short_break_minutes INTEGER NOT NULL DEFAULT 5, pomodoro_long_break_minutes INTEGER NOT NULL DEFAULT 15, pomodoro_rounds_before_long INTEGER NOT NULL DEFAULT 4, revision_intervals TEXT NOT NULL DEFAULT '1,3,7,14,30', daily_study_goal_minutes INTEGER NOT NULL DEFAULT 120, notifications_enabled INTEGER NOT NULL DEFAULT 0, exam_reminders_enabled INTEGER NOT NULL DEFAULT 1, revision_reminders_enabled INTEGER NOT NULL DEFAULT 1, task_reminders_enabled INTEGER NOT NULL DEFAULT 1, play_music_during_focus INTEGER NOT NULL DEFAULT 0, default_playlist_id INTEGER, updated_at TEXT NOT NULL);
    INSERT INTO tasks (title, notes, priority, due_date, estimated_minutes, repeat_rule, reminder_enabled, is_completed, created_at, updated_at)
    VALUES ('Legacy Task 1', 'Keep me', 'high', '2026-12-25', 45, 'none', 0, 0, '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z');
  `);
  attachDatabaseForTesting(db);
  assert.equal(getSchemaVersion(), 4);
  const migratedTasks = listRoadmapTasks();
  assert.equal(migratedTasks.length, 1);
  assert.equal(migratedTasks[0].title, 'Legacy Task 1');
  assert.equal(migratedTasks[0].due_date, '2026-12-25');
  assert.equal(getSettings().reduce_motion, 0);
  assert.equal(getSettings().haptics_enabled, 1);
  assert.equal(getGoals().daily_minutes, 120);
});

test('transactional text import handles conflict modes and undo cleanly', async () => {
  await setupInMemoryDb();
  const parsed = parseTextToTree('Physics\n  Kinematics\n    Vectors\n    Velocity', 'subjects');
  const first = executeTextImport({
    target: 'subjects',
    sourceFormat: 'outline',
    sourceName: 'Test import',
    nodes: parsed.nodes,
    globalConflictMode: 'skip',
  });
  assert.equal(first.summary.created, 4);
  assert.equal(listSubjectsWithStats().length, 1);
  assert.equal(listChapters().length, 1);
  assert.equal(listTopics().length, 2);

  // Skip conflict mode avoids duplicating existing Physics subject
  const skipRun = executeTextImport({
    target: 'subjects',
    sourceFormat: 'outline',
    nodes: parsed.nodes,
    globalConflictMode: 'skip',
  });
  assert.equal(skipRun.summary.created, 0);
  assert.equal(skipRun.summary.skipped, 1);

  // Undo first import removes created records atomically
  assert.equal(listImportHistory().length, 2);
  const undone = undoImport(first.historyId);
  assert.equal(undone, true);
  assert.equal(listSubjectsWithStats().length, 0);
  assert.equal(listChapters().length, 0);
  assert.equal(listTopics().length, 0);
});

test('flashcards SM-2 scheduling, tags, goals, streak protection, weekly review, and search work', async () => {
  await setupInMemoryDb();
  const deck = createFlashcardDeck({ name: 'Physics Deck', color: '#7C5CFF' });
  const card = createFlashcard({
    deck_id: deck.id,
    front: 'Force formula',
    back: 'F = m * a',
    due_date: '2026-12-19',
  });
  assert.equal(listDueFlashcards(deck.id, '2026-12-19').length, 1);
  const reviewed = reviewFlashcard(card.id, 'good', '2026-12-19');
  assert.ok(reviewed.interval_days >= 1);
  assert.ok(reviewed.due_date > '2026-12-19');

  const tag = createTag('HighYield', '#22D3EE');
  setTagsForEntity('flashcard', card.id, [tag.id]);
  assert.equal(getTagsForEntity('flashcard', card.id).length, 1);
  assert.deepEqual(getEntityIdsByTag('flashcard', tag.id), [card.id]);

  updateGoals({ daily_minutes: 90, daily_tasks: 3, weekly_minutes: 600, weekly_tasks: 18 });
  assert.equal(getGoals().daily_minutes, 90);
  assert.equal(getSettings().daily_study_goal_minutes, 90);

  earnFreezeFromAchievement('ach_first_session');
  assert.equal(getAvailableStreakFreezes().length, 1);
  useStreakFreezeForDate('2026-12-18');
  assert.equal(getAvailableStreakFreezes().length, 0);
  const streaks = calculateProtectedStreaks(
    ['2026-12-17T10:00:00Z', '2026-12-19T10:00:00Z'],
    getUsedFreezeDateKeys(),
    '2026-12-19'
  );
  assert.equal(streaks.currentStreak, 3);

  createStudySession({
    mode: 'pomodoro',
    started_at: '2026-12-19T10:00:00Z',
    ended_at: '2026-12-19T10:30:00Z',
    duration_seconds: 1800,
    focus_rating: 4,
    is_interrupted: true,
  });
  const stats = computeWeeklyReviewStats('2026-12-14', '2026-12-19');
  assert.equal(stats.total_minutes, 30);
  const savedReview = upsertWeeklyReview({
    weekStart: '2026-12-14',
    went_well: 'Focused sessions',
    to_improve: 'Earlier start',
  });
  assert.equal(savedReview.went_well, 'Focused sessions');

  createNote({ title: 'Optics Summary', body: 'Snell law and refraction', tags: 'optics' });
  const results = globalSearch('refraction');
  assert.ok(results.note.some((r) => r.type === 'note' && r.title === 'Optics Summary'));
  addRecentSearch('refraction');
  assert.equal(getRecentSearches()[0], 'refraction');
  clearRecentSearches();
  assert.equal(getRecentSearches().length, 0);
});

test('pinCrypto produces salted PBKDF2-SHA256 hash and verifies accurately', async () => {
  const salt1 = generatePinSalt();
  const salt2 = generatePinSalt();
  assert.notEqual(salt1, salt2);
  const hash1 = await hashPin('1234', salt1);
  const hash2 = await hashPin('1234', salt2);
  assert.notEqual(hash1, hash2);
  assert.equal(await verifyPin('1234', salt1, hash1), true);
  assert.equal(await verifyPin('9999', salt1, hash1), false);
});

