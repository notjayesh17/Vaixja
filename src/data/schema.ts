import type { Database } from 'sql.js';
import { ACHIEVEMENT_DEFINITIONS } from '../domain/achievementsLogic';

export const CURRENT_SCHEMA_VERSION = 4;

interface Migration {
  version: number;
  name: string;
  apply: (db: Database, now: string) => void;
}

function tableExists(db: Database, table: string): boolean {
  const res = db.exec(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = '${table.replace(/'/g, "''")}';`
  );
  return res.length > 0 && res[0].values.length > 0;
}

function columnExists(db: Database, table: string, column: string): boolean {
  if (!tableExists(db, table)) return false;
  const res = db.exec(`PRAGMA table_info(${table});`);
  if (res.length === 0) return false;
  return res[0].values.some((row) => String(row[1]) === column);
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_vaixja_schema',
    apply: (db) => {
      db.run(`
        CREATE TABLE IF NOT EXISTS subjects (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE COLLATE NOCASE,
          color TEXT NOT NULL DEFAULT '#7C5CFF',
          icon TEXT NOT NULL DEFAULT 'book-open',
          target_hours REAL NOT NULL DEFAULT 0,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS chapters (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          subject_id INTEGER NOT NULL,
          name TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed', 'revised')),
          difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
          sort_order INTEGER NOT NULL DEFAULT 0,
          last_studied_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE(subject_id, name),
          FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS topics (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          chapter_id INTEGER NOT NULL,
          name TEXT NOT NULL,
          is_completed INTEGER NOT NULL DEFAULT 0,
          sort_order INTEGER NOT NULL DEFAULT 0,
          last_studied_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE(chapter_id, name),
          FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS tasks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          subject_id INTEGER,
          chapter_id INTEGER,
          title TEXT NOT NULL,
          notes TEXT NOT NULL DEFAULT '',
          priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
          due_date TEXT,
          due_time TEXT,
          estimated_minutes INTEGER NOT NULL DEFAULT 30,
          repeat_rule TEXT NOT NULL DEFAULT 'none' CHECK (repeat_rule IN ('none', 'daily', 'weekdays', 'weekly', 'monthly')),
          reminder_enabled INTEGER NOT NULL DEFAULT 0,
          is_completed INTEGER NOT NULL DEFAULT 0,
          completed_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
          FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS study_sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          subject_id INTEGER,
          chapter_id INTEGER,
          task_id INTEGER,
          roadmap_task_id INTEGER,
          mode TEXT NOT NULL DEFAULT 'stopwatch' CHECK (mode IN ('stopwatch', 'pomodoro')),
          started_at TEXT NOT NULL,
          ended_at TEXT NOT NULL,
          duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0),
          notes TEXT NOT NULL DEFAULT '',
          focus_rating INTEGER,
          is_manual INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
          FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL,
          FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS active_timer_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          is_running INTEGER NOT NULL DEFAULT 0,
          is_paused INTEGER NOT NULL DEFAULT 0,
          mode TEXT NOT NULL DEFAULT 'pomodoro' CHECK (mode IN ('stopwatch', 'pomodoro')),
          phase TEXT NOT NULL DEFAULT 'focus' CHECK (phase IN ('focus', 'short_break', 'long_break')),
          subject_id INTEGER,
          chapter_id INTEGER,
          task_id INTEGER,
          roadmap_task_id INTEGER,
          started_at_ms INTEGER,
          accumulated_seconds INTEGER NOT NULL DEFAULT 0,
          target_seconds INTEGER NOT NULL DEFAULT 1500,
          pomodoro_round INTEGER NOT NULL DEFAULT 1,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
          FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL,
          FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS exams (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          subject_id INTEGER,
          title TEXT NOT NULL,
          exam_date TEXT NOT NULL,
          exam_time TEXT,
          venue TEXT NOT NULL DEFAULT '',
          syllabus TEXT NOT NULL DEFAULT '',
          weightage REAL,
          reminder_days_before INTEGER NOT NULL DEFAULT 3,
          reminder_enabled INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS revisions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          subject_id INTEGER NOT NULL,
          chapter_id INTEGER NOT NULL,
          topic_id INTEGER,
          scheduled_date TEXT NOT NULL,
          interval_day INTEGER NOT NULL,
          interval_index INTEGER NOT NULL DEFAULT 0,
          is_completed INTEGER NOT NULL DEFAULT 0,
          completed_at TEXT,
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
          FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE,
          FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS tests (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          subject_id INTEGER NOT NULL,
          title TEXT NOT NULL,
          test_date TEXT NOT NULL,
          marks_obtained REAL NOT NULL,
          total_marks REAL NOT NULL CHECK (total_marks > 0),
          duration_minutes INTEGER,
          test_type TEXT NOT NULL DEFAULT 'unit_test' CHECK (test_type IN ('quiz', 'unit_test', 'mock', 'midterm', 'final', 'practice')),
          remarks TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS mistakes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          subject_id INTEGER,
          chapter_id INTEGER,
          test_id INTEGER,
          question TEXT NOT NULL,
          wrong_answer TEXT NOT NULL DEFAULT '',
          correct_answer TEXT NOT NULL DEFAULT '',
          reason TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'concept_gap' CHECK (category IN ('concept_gap', 'silly_error', 'time_pressure', 'misread', 'calculation', 'memory')),
          image_blob_key TEXT,
          is_mastered INTEGER NOT NULL DEFAULT 0,
          mastered_at TEXT,
          review_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
          FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL,
          FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS notes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          subject_id INTEGER,
          chapter_id INTEGER,
          title TEXT NOT NULL,
          body TEXT NOT NULL DEFAULT '',
          tags TEXT NOT NULL DEFAULT '',
          is_pinned INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
          FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
        );

        CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts4(
          content='notes',
          title,
          body,
          tags
        );

        CREATE TRIGGER IF NOT EXISTS notes_ai AFTER INSERT ON notes BEGIN
          INSERT INTO notes_fts(docid, title, body, tags) VALUES (new.id, new.title, new.body, new.tags);
        END;

        CREATE TRIGGER IF NOT EXISTS notes_ad AFTER DELETE ON notes BEGIN
          INSERT INTO notes_fts(notes_fts, docid, title, body, tags) VALUES('delete', old.id, old.title, old.body, old.tags);
        END;

        CREATE TRIGGER IF NOT EXISTS notes_au AFTER UPDATE ON notes BEGIN
          INSERT INTO notes_fts(notes_fts, docid, title, body, tags) VALUES('delete', old.id, old.title, old.body, old.tags);
          INSERT INTO notes_fts(docid, title, body, tags) VALUES (new.id, new.title, new.body, new.tags);
        END;

        CREATE TABLE IF NOT EXISTS pdf_documents (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          subject_id INTEGER,
          chapter_id INTEGER,
          title TEXT NOT NULL,
          file_name TEXT NOT NULL,
          blob_key TEXT NOT NULL UNIQUE,
          file_size INTEGER NOT NULL DEFAULT 0,
          page_count INTEGER NOT NULL DEFAULT 1,
          last_page INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
          FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS pdf_bookmarks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          pdf_id INTEGER NOT NULL,
          page_number INTEGER NOT NULL,
          label TEXT NOT NULL,
          created_at TEXT NOT NULL,
          FOREIGN KEY (pdf_id) REFERENCES pdf_documents(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS tracks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          artist TEXT NOT NULL DEFAULT '',
          file_name TEXT NOT NULL,
          blob_key TEXT NOT NULL UNIQUE,
          file_size INTEGER NOT NULL DEFAULT 0,
          duration_seconds REAL NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS playlists (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE COLLATE NOCASE,
          description TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS playlist_tracks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          playlist_id INTEGER NOT NULL,
          track_id INTEGER NOT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0,
          UNIQUE(playlist_id, track_id),
          FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
          FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS achievements (
          key TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT NOT NULL,
          category TEXT NOT NULL,
          threshold REAL NOT NULL,
          icon TEXT NOT NULL,
          unlocked_at TEXT
        );

        CREATE TABLE IF NOT EXISTS settings (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          theme_mode TEXT NOT NULL DEFAULT 'dark' CHECK (theme_mode IN ('light', 'dark', 'system')),
          accent_color TEXT NOT NULL DEFAULT 'violet',
          week_start_day INTEGER NOT NULL DEFAULT 1 CHECK (week_start_day IN (0, 1)),
          pomodoro_focus_minutes INTEGER NOT NULL DEFAULT 25,
          pomodoro_short_break_minutes INTEGER NOT NULL DEFAULT 5,
          pomodoro_long_break_minutes INTEGER NOT NULL DEFAULT 15,
          pomodoro_rounds_before_long INTEGER NOT NULL DEFAULT 4,
          revision_intervals TEXT NOT NULL DEFAULT '1,3,7,14,30',
          daily_study_goal_minutes INTEGER NOT NULL DEFAULT 120,
          notifications_enabled INTEGER NOT NULL DEFAULT 0,
          exam_reminders_enabled INTEGER NOT NULL DEFAULT 1,
          revision_reminders_enabled INTEGER NOT NULL DEFAULT 1,
          task_reminders_enabled INTEGER NOT NULL DEFAULT 1,
          play_music_during_focus INTEGER NOT NULL DEFAULT 0,
          default_playlist_id INTEGER,
          reduce_motion INTEGER NOT NULL DEFAULT 0,
          haptics_enabled INTEGER NOT NULL DEFAULT 1,
          app_lock_enabled INTEGER NOT NULL DEFAULT 0,
          pin_hash TEXT,
          pin_salt TEXT,
          biometric_enabled INTEGER NOT NULL DEFAULT 0,
          lock_delay_seconds INTEGER NOT NULL DEFAULT 30,
          weekly_review_day INTEGER NOT NULL DEFAULT 0,
          auto_backup_enabled INTEGER NOT NULL DEFAULT 0,
          auto_backup_frequency TEXT NOT NULL DEFAULT 'daily',
          auto_backup_keep_count INTEGER NOT NULL DEFAULT 7,
          last_backup_at TEXT,
          recent_searches TEXT NOT NULL DEFAULT '[]',
          updated_at TEXT NOT NULL,
          FOREIGN KEY (default_playlist_id) REFERENCES playlists(id) ON DELETE SET NULL
        );

        CREATE INDEX IF NOT EXISTS idx_chapters_subject ON chapters(subject_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_topics_chapter ON topics(chapter_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(due_date, is_completed);
        CREATE INDEX IF NOT EXISTS idx_tasks_subject ON tasks(subject_id);
        CREATE INDEX IF NOT EXISTS idx_sessions_started ON study_sessions(started_at);
        CREATE INDEX IF NOT EXISTS idx_sessions_subject ON study_sessions(subject_id);
        CREATE INDEX IF NOT EXISTS idx_exams_date ON exams(exam_date);
        CREATE INDEX IF NOT EXISTS idx_exams_subject ON exams(subject_id);
        CREATE INDEX IF NOT EXISTS idx_revisions_due ON revisions(scheduled_date, is_completed);
        CREATE INDEX IF NOT EXISTS idx_revisions_chapter ON revisions(chapter_id);
        CREATE INDEX IF NOT EXISTS idx_tests_subject_date ON tests(subject_id, test_date);
        CREATE INDEX IF NOT EXISTS idx_mistakes_subject ON mistakes(subject_id, is_mastered);
        CREATE INDEX IF NOT EXISTS idx_mistakes_test ON mistakes(test_id);
        CREATE INDEX IF NOT EXISTS idx_notes_subject ON notes(subject_id, is_pinned);
        CREATE INDEX IF NOT EXISTS idx_pdf_subject ON pdf_documents(subject_id);
        CREATE INDEX IF NOT EXISTS idx_pdf_bookmarks_pdf ON pdf_bookmarks(pdf_id, page_number);
        CREATE INDEX IF NOT EXISTS idx_playlist_tracks_playlist ON playlist_tracks(playlist_id, sort_order);
      `);
    },
  },
  {
    version: 2,
    name: 'roadmap_system_and_motion_preferences',
    apply: (db, now) => {
      // Safely add new columns if upgrading an existing v1 database
      if (!columnExists(db, 'settings', 'reduce_motion')) {
        db.run('ALTER TABLE settings ADD COLUMN reduce_motion INTEGER NOT NULL DEFAULT 0;');
      }
      if (!columnExists(db, 'settings', 'haptics_enabled')) {
        db.run('ALTER TABLE settings ADD COLUMN haptics_enabled INTEGER NOT NULL DEFAULT 1;');
      }
      if (!columnExists(db, 'study_sessions', 'focus_rating')) {
        db.run('ALTER TABLE study_sessions ADD COLUMN focus_rating INTEGER;');
      }
      if (!columnExists(db, 'study_sessions', 'roadmap_task_id')) {
        db.run('ALTER TABLE study_sessions ADD COLUMN roadmap_task_id INTEGER;');
      }
      if (!columnExists(db, 'active_timer_state', 'roadmap_task_id')) {
        db.run('ALTER TABLE active_timer_state ADD COLUMN roadmap_task_id INTEGER;');
      }

      db.run(`
        CREATE TABLE IF NOT EXISTS roadmaps (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          goal TEXT NOT NULL DEFAULT '',
          start_date TEXT NOT NULL,
          end_date TEXT NOT NULL,
          linked_exam_id INTEGER,
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed', 'archived')),
          cover_color TEXT NOT NULL DEFAULT '#7C5CFF',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (linked_exam_id) REFERENCES exams(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS phases (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          roadmap_id INTEGER NOT NULL,
          name TEXT NOT NULL,
          start_date TEXT NOT NULL,
          end_date TEXT NOT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0,
          color TEXT NOT NULL DEFAULT '#7C5CFF',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (roadmap_id) REFERENCES roadmaps(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS milestones (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          phase_id INTEGER NOT NULL,
          subject_id INTEGER,
          chapter_ids TEXT NOT NULL DEFAULT '[]',
          title TEXT NOT NULL,
          target_date TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed')),
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (phase_id) REFERENCES phases(id) ON DELETE CASCADE,
          FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS roadmap_tasks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          milestone_id INTEGER NOT NULL,
          subject_id INTEGER,
          chapter_id INTEGER,
          title TEXT NOT NULL,
          notes TEXT NOT NULL DEFAULT '',
          due_date TEXT,
          due_time TEXT,
          estimated_minutes INTEGER NOT NULL DEFAULT 30,
          priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
          repeat_rule TEXT NOT NULL DEFAULT 'none' CHECK (repeat_rule IN ('none', 'daily', 'weekdays', 'weekly', 'monthly')),
          reminder_enabled INTEGER NOT NULL DEFAULT 0,
          is_completed INTEGER NOT NULL DEFAULT 0,
          completed_at TEXT,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (milestone_id) REFERENCES milestones(id) ON DELETE CASCADE,
          FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
          FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS task_dependencies (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          task_id INTEGER NOT NULL,
          depends_on_task_id INTEGER NOT NULL,
          UNIQUE(task_id, depends_on_task_id),
          FOREIGN KEY (task_id) REFERENCES roadmap_tasks(id) ON DELETE CASCADE,
          FOREIGN KEY (depends_on_task_id) REFERENCES roadmap_tasks(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_roadmaps_status ON roadmaps(status);
        CREATE INDEX IF NOT EXISTS idx_phases_roadmap ON phases(roadmap_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_milestones_phase ON milestones(phase_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_milestones_target ON milestones(target_date);
        CREATE INDEX IF NOT EXISTS idx_roadmap_tasks_milestone ON roadmap_tasks(milestone_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_roadmap_tasks_due ON roadmap_tasks(due_date, is_completed);
        CREATE INDEX IF NOT EXISTS idx_roadmap_tasks_subject ON roadmap_tasks(subject_id);
        CREATE INDEX IF NOT EXISTS idx_task_deps_task ON task_dependencies(task_id);
        CREATE INDEX IF NOT EXISTS idx_task_deps_depends ON task_dependencies(depends_on_task_id);
      `);

      // Migrate any legacy v1 tasks into a default Roadmap so zero existing user data is lost
      const legacyCountRes = db.exec('SELECT COUNT(*) FROM tasks;');
      const legacyCount =
        legacyCountRes.length > 0 ? Number(legacyCountRes[0].values[0][0]) : 0;
      const existingRoadmapRes = db.exec('SELECT COUNT(*) FROM roadmaps;');
      const existingRoadmapCount =
        existingRoadmapRes.length > 0 ? Number(existingRoadmapRes[0].values[0][0]) : 0;

      if (legacyCount > 0 && existingRoadmapCount === 0) {
        const today = now.slice(0, 10);
        const endDateRes = db.exec(
          'SELECT COALESCE(MAX(due_date), ?) FROM tasks WHERE due_date IS NOT NULL;',
          [today]
        );
        const endDate =
          endDateRes.length > 0 && endDateRes[0].values[0][0]
            ? String(endDateRes[0].values[0][0])
            : today;

        db.run(
          `INSERT INTO roadmaps (title, goal, start_date, end_date, status, cover_color, created_at, updated_at)
           VALUES ('Study Roadmap', 'Migrated tasks from earlier planner', ?, ?, 'active', '#7C5CFF', ?, ?);`,
          [today, endDate >= today ? endDate : today, now, now]
        );
        const rmId = Number(db.exec('SELECT last_insert_rowid();')[0].values[0][0]);

        db.run(
          `INSERT INTO phases (roadmap_id, name, start_date, end_date, sort_order, color, created_at, updated_at)
           VALUES (?, 'Foundation', ?, ?, 0, '#7C5CFF', ?, ?);`,
          [rmId, today, endDate >= today ? endDate : today, now, now]
        );
        const phId = Number(db.exec('SELECT last_insert_rowid();')[0].values[0][0]);

        db.run(
          `INSERT INTO milestones (phase_id, subject_id, chapter_ids, title, target_date, status, sort_order, created_at, updated_at)
           VALUES (?, NULL, '[]', 'Migrated Tasks', ?, 'in_progress', 0, ?, ?);`,
          [phId, endDate >= today ? endDate : today, now, now]
        );
        const msId = Number(db.exec('SELECT last_insert_rowid();')[0].values[0][0]);

        db.run(
          `INSERT INTO roadmap_tasks (
             milestone_id, subject_id, chapter_id, title, notes, due_date, due_time,
             estimated_minutes, priority, repeat_rule, reminder_enabled, is_completed,
             completed_at, sort_order, created_at, updated_at
           )
           SELECT ?, subject_id, chapter_id, title, notes, due_date, due_time,
             estimated_minutes, priority, repeat_rule, reminder_enabled, is_completed,
             completed_at, id, created_at, updated_at
           FROM tasks;`,
          [msId]
        );
      }
    },
  },
  {
    version: 3,
    name: 'v3_flashcards_tags_goals_lock_imports_backups_reviews',
    apply: (db) => {
      if (!columnExists(db, 'study_sessions', 'is_interrupted')) {
        db.run('ALTER TABLE study_sessions ADD COLUMN is_interrupted INTEGER NOT NULL DEFAULT 0;');
      }
      if (!columnExists(db, 'settings', 'app_lock_enabled')) {
        db.run('ALTER TABLE settings ADD COLUMN app_lock_enabled INTEGER NOT NULL DEFAULT 0;');
      }
      if (!columnExists(db, 'settings', 'pin_hash')) {
        db.run('ALTER TABLE settings ADD COLUMN pin_hash TEXT;');
      }
      if (!columnExists(db, 'settings', 'pin_salt')) {
        db.run('ALTER TABLE settings ADD COLUMN pin_salt TEXT;');
      }
      if (!columnExists(db, 'settings', 'biometric_enabled')) {
        db.run('ALTER TABLE settings ADD COLUMN biometric_enabled INTEGER NOT NULL DEFAULT 0;');
      }
      if (!columnExists(db, 'settings', 'lock_delay_seconds')) {
        db.run('ALTER TABLE settings ADD COLUMN lock_delay_seconds INTEGER NOT NULL DEFAULT 30;');
      }
      if (!columnExists(db, 'settings', 'weekly_review_day')) {
        db.run('ALTER TABLE settings ADD COLUMN weekly_review_day INTEGER NOT NULL DEFAULT 0;');
      }
      if (!columnExists(db, 'settings', 'auto_backup_enabled')) {
        db.run('ALTER TABLE settings ADD COLUMN auto_backup_enabled INTEGER NOT NULL DEFAULT 0;');
      }
      if (!columnExists(db, 'settings', 'auto_backup_frequency')) {
        db.run(
          "ALTER TABLE settings ADD COLUMN auto_backup_frequency TEXT NOT NULL DEFAULT 'daily';"
        );
      }
      if (!columnExists(db, 'settings', 'auto_backup_keep_count')) {
        db.run('ALTER TABLE settings ADD COLUMN auto_backup_keep_count INTEGER NOT NULL DEFAULT 7;');
      }
      if (!columnExists(db, 'settings', 'last_backup_at')) {
        db.run('ALTER TABLE settings ADD COLUMN last_backup_at TEXT;');
      }
      if (!columnExists(db, 'settings', 'recent_searches')) {
        db.run("ALTER TABLE settings ADD COLUMN recent_searches TEXT NOT NULL DEFAULT '[]';");
      }

      db.run(`
        CREATE TABLE IF NOT EXISTS flashcard_decks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          subject_id INTEGER,
          chapter_id INTEGER,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          color TEXT NOT NULL DEFAULT '#7C5CFF',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
          FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS flashcards (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          deck_id INTEGER NOT NULL,
          front TEXT NOT NULL,
          back TEXT NOT NULL,
          image_blob_key TEXT,
          interval_days INTEGER NOT NULL DEFAULT 0,
          ease_factor REAL NOT NULL DEFAULT 2.5,
          repetitions INTEGER NOT NULL DEFAULT 0,
          due_date TEXT NOT NULL,
          last_reviewed_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (deck_id) REFERENCES flashcard_decks(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS tags (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE COLLATE NOCASE,
          color TEXT NOT NULL DEFAULT '#7C5CFF',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS taggables (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          tag_id INTEGER NOT NULL,
          entity_type TEXT NOT NULL CHECK (entity_type IN ('note', 'roadmap_task', 'task', 'mistake', 'flashcard', 'pdf')),
          entity_id INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          UNIQUE(tag_id, entity_type, entity_id),
          FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS weekly_reviews (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          week_start TEXT NOT NULL UNIQUE,
          week_end TEXT NOT NULL,
          total_minutes INTEGER NOT NULL DEFAULT 0,
          tasks_completed INTEGER NOT NULL DEFAULT 0,
          tasks_planned INTEGER NOT NULL DEFAULT 0,
          roadmap_progress_delta REAL NOT NULL DEFAULT 0,
          tests_taken INTEGER NOT NULL DEFAULT 0,
          mistakes_mastered INTEGER NOT NULL DEFAULT 0,
          best_day TEXT,
          best_day_minutes INTEGER NOT NULL DEFAULT 0,
          streak_days INTEGER NOT NULL DEFAULT 0,
          went_well TEXT NOT NULL DEFAULT '',
          to_improve TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS import_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          target TEXT NOT NULL,
          source_format TEXT NOT NULL,
          source_name TEXT NOT NULL DEFAULT 'Pasted text',
          summary_json TEXT NOT NULL,
          created_ids_json TEXT NOT NULL,
          is_undone INTEGER NOT NULL DEFAULT 0,
          undone_at TEXT,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS backups_meta (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          storage_key TEXT NOT NULL UNIQUE,
          label TEXT NOT NULL,
          file_size INTEGER NOT NULL DEFAULT 0,
          source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'auto_daily', 'auto_weekly', 'folder')),
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS goals (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          daily_minutes INTEGER NOT NULL DEFAULT 120,
          daily_tasks INTEGER NOT NULL DEFAULT 4,
          weekly_minutes INTEGER NOT NULL DEFAULT 840,
          weekly_tasks INTEGER NOT NULL DEFAULT 25,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS streak_freezes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          earned_from_key TEXT NOT NULL UNIQUE,
          earned_at TEXT NOT NULL,
          used_for_date TEXT,
          used_at TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_flashcard_decks_subject ON flashcard_decks(subject_id);
        CREATE INDEX IF NOT EXISTS idx_flashcards_deck_due ON flashcards(deck_id, due_date);
        CREATE INDEX IF NOT EXISTS idx_flashcards_due ON flashcards(due_date);
        CREATE INDEX IF NOT EXISTS idx_taggables_entity ON taggables(entity_type, entity_id);
        CREATE INDEX IF NOT EXISTS idx_taggables_tag ON taggables(tag_id);
        CREATE INDEX IF NOT EXISTS idx_weekly_reviews_week ON weekly_reviews(week_start);
        CREATE INDEX IF NOT EXISTS idx_import_history_created ON import_history(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_backups_meta_created ON backups_meta(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_streak_freezes_used ON streak_freezes(used_for_date);
      `);
    },
  },
  {
    version: 4,
    name: 'exam_system_mock_analysis_motivation_v4',
    apply: (db, now) => {
      db.run(`
        CREATE TABLE IF NOT EXISTS exam_profiles (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          exam_date TEXT NOT NULL,
          target_score REAL,
          sections_json TEXT NOT NULL DEFAULT '[]',
          marking_correct REAL NOT NULL DEFAULT 4,
          marking_negative REAL NOT NULL DEFAULT 1,
          daily_hours REAL NOT NULL DEFAULT 3,
          wake_time TEXT NOT NULL DEFAULT '06:30',
          sleep_time TEXT NOT NULL DEFAULT '23:00',
          best_focus_time TEXT NOT NULL DEFAULT '08:00',
          is_default INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS profile (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          name TEXT NOT NULL DEFAULT '',
          avatar_color TEXT NOT NULL DEFAULT '#7C5CFF',
          avatar_frame TEXT NOT NULL DEFAULT 'none',
          active_title TEXT NOT NULL DEFAULT 'Aspirant',
          onboarding_completed INTEGER NOT NULL DEFAULT 0,
          selected_exam_id INTEGER,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS capacity_snapshots (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          date_key TEXT NOT NULL,
          avg_daily_minutes INTEGER NOT NULL,
          explanation TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS readiness_snapshots (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          exam_id INTEGER,
          date_key TEXT NOT NULL,
          score INTEGER,
          details_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL,
          FOREIGN KEY (exam_id) REFERENCES exam_profiles(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS user_progress (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          xp INTEGER NOT NULL DEFAULT 0,
          level INTEGER NOT NULL DEFAULT 1,
          rank TEXT NOT NULL DEFAULT 'Aspirant',
          streak_freezes_earned INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS xp_events (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          event_type TEXT NOT NULL,
          dedup_key TEXT NOT NULL UNIQUE,
          amount INTEGER NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          date_key TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS quests (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          quest_key TEXT NOT NULL UNIQUE,
          scope TEXT NOT NULL CHECK (scope IN ('daily', 'weekly')),
          title TEXT NOT NULL,
          target_value INTEGER NOT NULL,
          current_value INTEGER NOT NULL DEFAULT 0,
          xp_reward INTEGER NOT NULL DEFAULT 0,
          is_completed INTEGER NOT NULL DEFAULT 0,
          completed_at TEXT,
          period_key TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS rewards (
          key TEXT PRIMARY KEY,
          unlocked_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS reward_vault (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          condition_type TEXT NOT NULL CHECK (condition_type IN ('level', 'discipline', 'milestones', 'streak')),
          condition_target INTEGER NOT NULL,
          is_unlocked INTEGER NOT NULL DEFAULT 0,
          is_claimed INTEGER NOT NULL DEFAULT 0,
          unlocked_at TEXT,
          claimed_at TEXT,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS rituals (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          date_key TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('morning', 'evening')),
          plan_note TEXT NOT NULL DEFAULT '',
          where_note TEXT NOT NULL DEFAULT '',
          rating INTEGER,
          created_at TEXT NOT NULL,
          UNIQUE(date_key, kind)
        );

        CREATE TABLE IF NOT EXISTS pledges (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          week_start TEXT NOT NULL UNIQUE,
          statement TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tutor_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          intent TEXT NOT NULL,
          title TEXT NOT NULL,
          body TEXT NOT NULL,
          numbers_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS mock_attempts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          exam_id INTEGER,
          test_id INTEGER,
          title TEXT NOT NULL,
          attempt_date TEXT NOT NULL,
          entry_mode TEXT NOT NULL DEFAULT 'quick' CHECK (entry_mode IN ('quick', 'detailed')),
          marks_correct REAL NOT NULL DEFAULT 4,
          marks_negative REAL NOT NULL DEFAULT 1,
          net_score REAL NOT NULL DEFAULT 0,
          max_marks REAL NOT NULL DEFAULT 0,
          percentage REAL NOT NULL DEFAULT 0,
          accuracy_percent REAL NOT NULL DEFAULT 0,
          recoverable_marks REAL NOT NULL DEFAULT 0,
          duration_minutes INTEGER NOT NULL DEFAULT 60,
          remarks TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          FOREIGN KEY (exam_id) REFERENCES exam_profiles(id) ON DELETE SET NULL,
          FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS mock_sections (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          attempt_id INTEGER NOT NULL,
          section_name TEXT NOT NULL,
          attempted INTEGER NOT NULL DEFAULT 0,
          correct INTEGER NOT NULL DEFAULT 0,
          wrong INTEGER NOT NULL DEFAULT 0,
          unattempted INTEGER NOT NULL DEFAULT 0,
          time_minutes REAL NOT NULL DEFAULT 0,
          FOREIGN KEY (attempt_id) REFERENCES mock_attempts(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS mock_question_results (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          attempt_id INTEGER NOT NULL,
          question_number INTEGER NOT NULL,
          section_name TEXT NOT NULL DEFAULT 'General',
          subject_id INTEGER,
          chapter_id INTEGER,
          topic_id INTEGER,
          result TEXT NOT NULL CHECK (result IN ('correct', 'wrong', 'unattempted')),
          time_seconds INTEGER,
          error_type TEXT CHECK (error_type IN ('concept_gap', 'silly_mistake', 'time_pressure', 'guess', 'not_studied')),
          FOREIGN KEY (attempt_id) REFERENCES mock_attempts(id) ON DELETE CASCADE,
          FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
          FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL,
          FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS import_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          history_id INTEGER NOT NULL,
          entity_type TEXT NOT NULL,
          entity_id INTEGER NOT NULL,
          FOREIGN KEY (history_id) REFERENCES import_history(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS shown_motivation (
          line_id INTEGER PRIMARY KEY,
          shown_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_xp_events_date ON xp_events(date_key);
        CREATE INDEX IF NOT EXISTS idx_quests_period ON quests(period_key);
        CREATE INDEX IF NOT EXISTS idx_mock_attempts_date ON mock_attempts(attempt_date DESC);
        CREATE INDEX IF NOT EXISTS idx_mock_questions_attempt ON mock_question_results(attempt_id);
        CREATE INDEX IF NOT EXISTS idx_import_items_history ON import_items(history_id);
        CREATE INDEX IF NOT EXISTS idx_tutor_history_created ON tutor_history(created_at DESC);
      `);

      // Safe additive columns on existing tables (zero data loss)
      if (tableExists(db, 'subjects') && !columnExists(db, 'subjects', 'exam_id')) {
        db.run('ALTER TABLE subjects ADD COLUMN exam_id INTEGER;');
      }
      if (tableExists(db, 'roadmaps') && !columnExists(db, 'roadmaps', 'exam_id')) {
        db.run('ALTER TABLE roadmaps ADD COLUMN exam_id INTEGER;');
      }
      if (tableExists(db, 'tests') && !columnExists(db, 'tests', 'exam_id')) {
        db.run('ALTER TABLE tests ADD COLUMN exam_id INTEGER;');
      }
      if (tableExists(db, 'settings') && !columnExists(db, 'settings', 'motivation_language')) {
        db.run("ALTER TABLE settings ADD COLUMN motivation_language TEXT NOT NULL DEFAULT 'both';");
      }
      if (tableExists(db, 'settings') && !columnExists(db, 'settings', 'show_pre_home_motivation')) {
        db.run('ALTER TABLE settings ADD COLUMN show_pre_home_motivation INTEGER NOT NULL DEFAULT 1;');
      }
      if (tableExists(db, 'settings') && !columnExists(db, 'settings', 'show_daily_line_card')) {
        db.run('ALTER TABLE settings ADD COLUMN show_daily_line_card INTEGER NOT NULL DEFAULT 1;');
      }
      if (tableExists(db, 'settings') && !columnExists(db, 'settings', 'notification_style')) {
        db.run("ALTER TABLE settings ADD COLUMN notification_style TEXT NOT NULL DEFAULT 'balanced';");
      }
      if (tableExists(db, 'settings') && !columnExists(db, 'settings', 'quiet_hours_start')) {
        db.run("ALTER TABLE settings ADD COLUMN quiet_hours_start TEXT NOT NULL DEFAULT '22:30';");
      }
      if (tableExists(db, 'settings') && !columnExists(db, 'settings', 'quiet_hours_end')) {
        db.run("ALTER TABLE settings ADD COLUMN quiet_hours_end TEXT NOT NULL DEFAULT '07:00';");
      }
      if (tableExists(db, 'settings') && !columnExists(db, 'settings', 'setup_prompt_dismissed')) {
        db.run('ALTER TABLE settings ADD COLUMN setup_prompt_dismissed INTEGER NOT NULL DEFAULT 0;');
      }

      // Mark existing users as having seen onboarding prompt optionally without forcing reset
      const existingSubjects = db.exec('SELECT COUNT(*) FROM subjects;');
      const hasExistingData =
        existingSubjects.length > 0 && Number(existingSubjects[0].values[0][0] ?? 0) > 0;
      db.run(
        `INSERT OR IGNORE INTO profile (id, name, avatar_color, avatar_frame, active_title, onboarding_completed, selected_exam_id, updated_at)
         VALUES (1, '', '#7C5CFF', 'none', 'Aspirant', ?, NULL, ?);`,
        [hasExistingData ? 1 : 0, now]
      );
      db.run(
        `INSERT OR IGNORE INTO user_progress (id, xp, level, rank, streak_freezes_earned, updated_at)
         VALUES (1, 0, 1, 'Aspirant', 0, ?);`,
        [now]
      );
    },
  },
];

export const ALL_EXPORTABLE_TABLES = [
  'subjects',
  'chapters',
  'topics',
  'roadmaps',
  'phases',
  'milestones',
  'roadmap_tasks',
  'task_dependencies',
  'tasks',
  'study_sessions',
  'active_timer_state',
  'exams',
  'revisions',
  'tests',
  'mistakes',
  'notes',
  'pdf_documents',
  'pdf_bookmarks',
  'tracks',
  'playlists',
  'playlist_tracks',
  'achievements',
  'flashcard_decks',
  'flashcards',
  'tags',
  'taggables',
  'weekly_reviews',
  'import_history',
  'import_items',
  'backups_meta',
  'goals',
  'streak_freezes',
  'exam_profiles',
  'profile',
  'capacity_snapshots',
  'readiness_snapshots',
  'user_progress',
  'xp_events',
  'quests',
  'rewards',
  'reward_vault',
  'rituals',
  'pledges',
  'tutor_history',
  'mock_attempts',
  'mock_sections',
  'mock_question_results',
  'shown_motivation',
  'settings',
] as const;

export function runMigrations(db: Database): void {
  db.run('PRAGMA foreign_keys = ON;');
  db.run(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const res = db.exec('SELECT MAX(version) FROM schema_migrations;');
  const currentVersion =
    res.length > 0 && res[0].values[0][0] != null ? Number(res[0].values[0][0]) : 0;

  const now = new Date().toISOString();

  for (const migration of MIGRATIONS) {
    if (migration.version > currentVersion) {
      db.run('BEGIN TRANSACTION;');
      try {
        migration.apply(db, now);
        db.run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);', [
          migration.version,
          migration.name,
          now,
        ]);
        db.run('COMMIT;');
      } catch (err) {
        db.run('ROLLBACK;');
        throw err;
      }
    }
  }

  ensureSystemDefaults(db, now);
}

function ensureSystemDefaults(db: Database, now: string): void {
  db.run(
    `INSERT OR IGNORE INTO settings (
      id, theme_mode, accent_color, week_start_day,
      pomodoro_focus_minutes, pomodoro_short_break_minutes,
      pomodoro_long_break_minutes, pomodoro_rounds_before_long,
      revision_intervals, daily_study_goal_minutes,
      notifications_enabled, exam_reminders_enabled,
      revision_reminders_enabled, task_reminders_enabled,
      play_music_during_focus, default_playlist_id,
      reduce_motion, haptics_enabled,
      app_lock_enabled, pin_hash, pin_salt, biometric_enabled, lock_delay_seconds,
      weekly_review_day, auto_backup_enabled, auto_backup_frequency,
      auto_backup_keep_count, last_backup_at, recent_searches, updated_at
    ) VALUES (1, 'dark', 'violet', 1, 25, 5, 15, 4, '1,3,7,14,30', 120, 0, 1, 1, 1, 0, NULL, 0, 1, 0, NULL, NULL, 0, 30, 0, 0, 'daily', 7, NULL, '[]', ?);`,
    [now]
  );

  db.run(
    `INSERT OR IGNORE INTO goals (
      id, daily_minutes, daily_tasks, weekly_minutes, weekly_tasks, updated_at
    ) VALUES (1, 120, 4, 840, 25, ?);`,
    [now]
  );

  db.run(
    `INSERT OR IGNORE INTO active_timer_state (
      id, is_running, is_paused, mode, phase,
      subject_id, chapter_id, task_id, roadmap_task_id, started_at_ms,
      accumulated_seconds, target_seconds, pomodoro_round, updated_at
    ) VALUES (1, 0, 0, 'pomodoro', 'focus', NULL, NULL, NULL, NULL, NULL, 0, 1500, 1, ?);`,
    [now]
  );

  db.run(
    `INSERT OR IGNORE INTO profile (id, name, avatar_color, avatar_frame, active_title, onboarding_completed, selected_exam_id, updated_at)
     VALUES (1, '', '#7C5CFF', 'none', 'Aspirant', 0, NULL, ?);`,
    [now]
  );

  db.run(
    `INSERT OR IGNORE INTO user_progress (id, xp, level, rank, streak_freezes_earned, updated_at)
     VALUES (1, 0, 1, 'Aspirant', 0, ?);`,
    [now]
  );

  const stmt = db.prepare(`
    INSERT OR IGNORE INTO achievements (key, title, description, category, threshold, icon, unlocked_at)
    VALUES (?, ?, ?, ?, ?, ?, NULL);
  `);
  try {
    for (const def of ACHIEVEMENT_DEFINITIONS) {
      stmt.run([def.key, def.title, def.description, def.category, def.threshold, def.icon]);
    }
  } finally {
    stmt.free();
  }
}
