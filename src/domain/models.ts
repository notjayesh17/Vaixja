export type ThemeMode = 'light' | 'dark' | 'system';

export type AccentKey =
  | 'violet'
  | 'cobalt'
  | 'emerald'
  | 'rose'
  | 'teal'
  | 'amber'
  | 'crimson'
  | 'lime';

export type ChapterStatus = 'not_started' | 'in_progress' | 'completed' | 'revised';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type RepeatRule = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export type TimerMode = 'stopwatch' | 'pomodoro';

export type PomodoroPhase = 'focus' | 'short_break' | 'long_break';

export type TestType = 'quiz' | 'unit_test' | 'mock' | 'midterm' | 'final' | 'practice';

export type MistakeCategory =
  | 'concept_gap'
  | 'silly_error'
  | 'time_pressure'
  | 'misread'
  | 'calculation'
  | 'memory';

export type RepeatAudioMode = 'off' | 'all' | 'one';

export type RoadmapStatus = 'active' | 'paused' | 'completed' | 'archived';

export type MilestoneStatus = 'not_started' | 'in_progress' | 'completed';

export type FlashcardRating = 'again' | 'hard' | 'good' | 'easy';

export type TaggableEntityType =
  | 'note'
  | 'roadmap_task'
  | 'task'
  | 'mistake'
  | 'flashcard'
  | 'pdf';

export type ImportTarget =
  | 'subjects'
  | 'subject_chapters'
  | 'chapter_topics'
  | 'roadmap'
  | 'roadmap_phase'
  | 'roadmap_milestone'
  | 'exam_syllabus'
  | 'flashcards'
  | 'mistakes';

export type ImportFormat = 'auto' | 'outline' | 'bullets' | 'numbered' | 'markdown' | 'csv';

export type ConflictMode = 'skip' | 'merge' | 'new';

export type RouteKey =
  | 'dashboard'
  | 'roadmap'
  | 'timer'
  | 'library'
  | 'tutor'
  | 'more'
  | 'subjects'
  | 'planner'
  | 'calendar'
  | 'revisions'
  | 'tests'
  | 'mock_test'
  | 'mock_analysis'
  | 'mistakes'
  | 'notes'
  | 'flashcards'
  | 'analytics'
  | 'achievements'
  | 'weekly_review'
  | 'music'
  | 'tags'
  | 'import_history'
  | 'import_center'
  | 'weak_areas'
  | 'pace_calculator'
  | 'level_rewards'
  | 'profile'
  | 'settings'
  | 'guide';

export interface Subject {
  id: number;
  name: string;
  color: string;
  icon: string;
  target_hours: number;
  sort_order: number;
  exam_id?: number | null;
  created_at: string;
  updated_at: string;
}

export interface Chapter {
  id: number;
  subject_id: number;
  name: string;
  status: ChapterStatus;
  difficulty: Difficulty;
  sort_order: number;
  last_studied_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Topic {
  id: number;
  chapter_id: number;
  name: string;
  is_completed: number;
  sort_order: number;
  last_studied_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SubjectWithStats extends Subject {
  chapterCount: number;
  completedChapters: number;
  topicCount: number;
  completedTopics: number;
  progressPercent: number;
  loggedMinutes: number;
}

export interface Task {
  id: number;
  subject_id: number | null;
  chapter_id: number | null;
  title: string;
  notes: string;
  priority: TaskPriority;
  due_date: string | null;
  due_time: string | null;
  estimated_minutes: number;
  repeat_rule: RepeatRule;
  reminder_enabled: number;
  is_completed: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Roadmap {
  id: number;
  title: string;
  goal: string;
  start_date: string;
  end_date: string;
  linked_exam_id: number | null;
  exam_id?: number | null;
  status: RoadmapStatus;
  cover_color: string;
  created_at: string;
  updated_at: string;
}

export interface Phase {
  id: number;
  roadmap_id: number;
  name: string;
  start_date: string;
  end_date: string;
  sort_order: number;
  color: string;
  created_at: string;
  updated_at: string;
}

export interface Milestone {
  id: number;
  phase_id: number;
  subject_id: number | null;
  chapter_ids: string;
  title: string;
  target_date: string;
  status: MilestoneStatus;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface RoadmapTask {
  id: number;
  milestone_id: number;
  subject_id: number | null;
  chapter_id: number | null;
  title: string;
  notes: string;
  due_date: string | null;
  due_time: string | null;
  estimated_minutes: number;
  priority: TaskPriority;
  repeat_rule: RepeatRule;
  reminder_enabled: number;
  is_completed: number;
  completed_at: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface TaskDependency {
  id: number;
  task_id: number;
  depends_on_task_id: number;
}

export interface StudySession {
  id: number;
  subject_id: number | null;
  chapter_id: number | null;
  task_id: number | null;
  roadmap_task_id: number | null;
  mode: TimerMode;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  notes: string;
  focus_rating: number | null;
  is_manual: number;
  is_interrupted: number;
  created_at: string;
  updated_at: string;
}

export interface ActiveTimerState {
  id: number;
  is_running: number;
  is_paused: number;
  mode: TimerMode;
  phase: PomodoroPhase;
  subject_id: number | null;
  chapter_id: number | null;
  task_id: number | null;
  roadmap_task_id: number | null;
  started_at_ms: number | null;
  accumulated_seconds: number;
  target_seconds: number;
  pomodoro_round: number;
  updated_at: string;
}

export interface Exam {
  id: number;
  subject_id: number | null;
  title: string;
  exam_date: string;
  exam_time: string | null;
  venue: string;
  syllabus: string;
  weightage: number | null;
  reminder_days_before: number;
  reminder_enabled: number;
  created_at: string;
  updated_at: string;
}

export interface Revision {
  id: number;
  subject_id: number;
  chapter_id: number;
  topic_id: number | null;
  scheduled_date: string;
  interval_day: number;
  interval_index: number;
  is_completed: number;
  completed_at: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface TestRecord {
  id: number;
  subject_id: number;
  title: string;
  test_date: string;
  marks_obtained: number;
  total_marks: number;
  duration_minutes: number | null;
  test_type: TestType;
  remarks: string;
  exam_id?: number | null;
  created_at: string;
  updated_at: string;
}

export interface Mistake {
  id: number;
  subject_id: number | null;
  chapter_id: number | null;
  test_id: number | null;
  question: string;
  wrong_answer: string;
  correct_answer: string;
  reason: string;
  category: MistakeCategory;
  image_blob_key: string | null;
  is_mastered: number;
  mastered_at: string | null;
  review_count: number;
  created_at: string;
  updated_at: string;
}

export interface Note {
  id: number;
  subject_id: number | null;
  chapter_id: number | null;
  title: string;
  body: string;
  tags: string;
  is_pinned: number;
  created_at: string;
  updated_at: string;
}

export interface PdfDocument {
  id: number;
  subject_id: number | null;
  chapter_id: number | null;
  title: string;
  file_name: string;
  blob_key: string;
  file_size: number;
  page_count: number;
  last_page: number;
  created_at: string;
  updated_at: string;
}

export interface PdfBookmark {
  id: number;
  pdf_id: number;
  page_number: number;
  label: string;
  created_at: string;
}

export interface AudioTrack {
  id: number;
  title: string;
  artist: string;
  file_name: string;
  blob_key: string;
  file_size: number;
  duration_seconds: number;
  created_at: string;
}

export interface Playlist {
  id: number;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface PlaylistTrack {
  id: number;
  playlist_id: number;
  track_id: number;
  sort_order: number;
}

export interface Achievement {
  key: string;
  title: string;
  description: string;
  category: string;
  threshold: number;
  icon: string;
  unlocked_at: string | null;
}

export interface FlashcardDeck {
  id: number;
  subject_id: number | null;
  chapter_id: number | null;
  name: string;
  description: string;
  color: string;
  created_at: string;
  updated_at: string;
}

export interface Flashcard {
  id: number;
  deck_id: number;
  front: string;
  back: string;
  image_blob_key: string | null;
  interval_days: number;
  ease_factor: number;
  repetitions: number;
  due_date: string;
  last_reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Tag {
  id: number;
  name: string;
  color: string;
  created_at: string;
}

export interface Taggable {
  id: number;
  tag_id: number;
  entity_type: TaggableEntityType;
  entity_id: number;
  created_at: string;
}

export interface WeeklyReview {
  id: number;
  week_start: string;
  week_end: string;
  total_minutes: number;
  tasks_completed: number;
  tasks_planned: number;
  roadmap_progress_delta: number;
  tests_taken: number;
  mistakes_mastered: number;
  best_day: string | null;
  best_day_minutes: number;
  streak_days: number;
  went_well: string;
  to_improve: string;
  created_at: string;
  updated_at: string;
}

export interface ImportHistoryRecord {
  id: number;
  target: ImportTarget;
  source_format: string;
  source_name: string;
  summary_json: string;
  created_ids_json: string;
  is_undone: number;
  undone_at: string | null;
  created_at: string;
}

export interface BackupMeta {
  id: number;
  storage_key: string;
  label: string;
  file_size: number;
  source: 'manual' | 'auto_daily' | 'auto_weekly' | 'folder';
  created_at: string;
}

export interface GoalsRecord {
  id: number;
  daily_minutes: number;
  daily_tasks: number;
  weekly_minutes: number;
  weekly_tasks: number;
  updated_at: string;
}

export interface StreakFreeze {
  id: number;
  earned_from_key: string;
  earned_at: string;
  used_for_date: string | null;
  used_at: string | null;
}

export interface Settings {
  id: number;
  theme_mode: ThemeMode;
  accent_color: AccentKey;
  week_start_day: number;
  pomodoro_focus_minutes: number;
  pomodoro_short_break_minutes: number;
  pomodoro_long_break_minutes: number;
  pomodoro_rounds_before_long: number;
  revision_intervals: string;
  daily_study_goal_minutes: number;
  notifications_enabled: number;
  exam_reminders_enabled: number;
  revision_reminders_enabled: number;
  task_reminders_enabled: number;
  play_music_during_focus: number;
  default_playlist_id: number | null;
  reduce_motion: number;
  haptics_enabled: number;
  app_lock_enabled: number;
  pin_hash: string | null;
  pin_salt: string | null;
  biometric_enabled: number;
  lock_delay_seconds: number;
  weekly_review_day: number;
  auto_backup_enabled: number;
  auto_backup_frequency: 'daily' | 'weekly';
  auto_backup_keep_count: number;
  last_backup_at: string | null;
  recent_searches: string;
  motivation_language?: 'en' | 'hinglish' | 'both';
  show_pre_home_motivation?: number;
  show_daily_line_card?: number;
  notification_style?: 'few' | 'balanced' | 'none';
  quiet_hours_start?: string;
  quiet_hours_end?: string;
  setup_prompt_dismissed?: number;
  updated_at: string;
}

export interface ExamProfile {
  id: number;
  name: string;
  exam_date: string;
  target_score: number | null;
  sections_json: string;
  marking_correct: number;
  marking_negative: number;
  daily_hours: number;
  wake_time: string;
  sleep_time: string;
  best_focus_time: string;
  is_default: number;
  created_at: string;
  updated_at: string;
}

export interface UserProfile {
  id: number;
  name: string;
  avatar_color: string;
  avatar_frame: string;
  active_title: string;
  onboarding_completed: number;
  selected_exam_id: number | null;
  updated_at: string;
}

export interface UserProgress {
  id: number;
  xp: number;
  level: number;
  rank: string;
  streak_freezes_earned: number;
  updated_at: string;
}

export interface XpEvent {
  id: number;
  event_type: string;
  dedup_key: string;
  amount: number;
  description: string;
  date_key: string;
  created_at: string;
}

export interface QuestRecord {
  id: number;
  quest_key: string;
  scope: 'daily' | 'weekly';
  title: string;
  target_value: number;
  current_value: number;
  xp_reward: number;
  is_completed: number;
  completed_at: string | null;
  period_key: string;
}

export interface RewardVaultItem {
  id: number;
  title: string;
  condition_type: 'level' | 'discipline' | 'milestones' | 'streak';
  condition_target: number;
  is_unlocked: number;
  is_claimed: number;
  unlocked_at: string | null;
  claimed_at: string | null;
  created_at: string;
}

export interface RitualRecord {
  id: number;
  date_key: string;
  kind: 'morning' | 'evening';
  plan_note: string;
  where_note: string;
  rating: number | null;
  created_at: string;
}

export interface PledgeRecord {
  id: number;
  week_start: string;
  statement: string;
  created_at: string;
  updated_at: string;
}

export interface TutorHistoryRecord {
  id: number;
  intent: string;
  title: string;
  body: string;
  numbers_json: string;
  created_at: string;
}

export interface MockAttemptRecord {
  id: number;
  exam_id: number | null;
  test_id: number | null;
  title: string;
  attempt_date: string;
  entry_mode: 'quick' | 'detailed';
  marks_correct: number;
  marks_negative: number;
  net_score: number;
  max_marks: number;
  percentage: number;
  accuracy_percent: number;
  recoverable_marks: number;
  duration_minutes: number;
  remarks: string;
  created_at: string;
}

export interface MockSectionRecord {
  id: number;
  attempt_id: number;
  section_name: string;
  attempted: number;
  correct: number;
  wrong: number;
  unattempted: number;
  time_minutes: number;
}

export interface MockQuestionRecord {
  id: number;
  attempt_id: number;
  question_number: number;
  section_name: string;
  subject_id: number | null;
  chapter_id: number | null;
  topic_id: number | null;
  result: 'correct' | 'wrong' | 'unattempted';
  time_seconds: number | null;
  error_type: 'concept_gap' | 'silly_mistake' | 'time_pressure' | 'guess' | 'not_studied' | null;
}
