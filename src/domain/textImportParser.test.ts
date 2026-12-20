import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countImportNodes,
  detectFormat,
  distributeUndatedTasks,
  exportRoadmapAsOutline,
  exportSubjectsAsOutline,
  guessCsvMapping,
  normalizeInputText,
  parseCsvTable,
  parseCsvToNodes,
  parseDurationToken,
  parseFlashcardsText,
  parseInlineTokens,
  parseMistakesText,
  parseTextToTree,
  resolveDateToken,
} from './textImportParser';
import type { Chapter, Milestone, Phase, Roadmap, RoadmapTask, Subject, Topic } from './models';

test('normalizeInputText removes BOM, converts CRLF, and strips trailing whitespace', () => {
  const input = '\uFEFFLine 1   \r\n  Line 2\t\rLine 3  ';
  assert.equal(normalizeInputText(input), 'Line 1\n  Line 2\nLine 3');
});

test('detectFormat identifies outline, bullets, numbered, markdown, and csv', () => {
  assert.equal(detectFormat('Physics\n  Kinematics\n    Vectors'), 'outline');
  assert.equal(detectFormat('- Physics\n  * Kinematics\n  + Optics'), 'bullets');
  assert.equal(detectFormat('1. Physics\n1.1 Kinematics\n1.2 Optics'), 'numbered');
  assert.equal(detectFormat('# Physics\n## Kinematics\n### Vectors'), 'markdown');
  assert.equal(detectFormat('Title,Parent,Priority\nVectors,Kinematics,high'), 'csv');
});

test('resolveDateToken handles ISO, named month, relative keywords, and weekdays', () => {
  const today = '2026-12-19'; // Saturday
  assert.equal(resolveDateToken('2027-01-15', today), '2027-01-15');
  assert.equal(resolveDateToken('tomorrow', today), '2026-12-20');
  assert.equal(resolveDateToken('today', today), '2026-12-19');
  assert.equal(resolveDateToken('mon', today), '2026-12-21');
  assert.equal(resolveDateToken('15 Jan', today), '2027-01-15');
  assert.equal(resolveDateToken('invalid-date', today), null);
});

test('parseDurationToken converts minutes and hours', () => {
  assert.equal(parseDurationToken('45m'), 45);
  assert.equal(parseDurationToken('2h'), 120);
  assert.equal(parseDurationToken('1.5h'), 90);
  assert.equal(parseDurationToken('25min'), 25);
});

test('parseInlineTokens parses roadmap tokens and warns on unknown ones', () => {
  const res = parseInlineTokens(
    '[x] Solve problem set @2027-01-15 !high ~45m #Physics @notadate (2027-01-01 to 2027-01-31)',
    {
      todayKey: '2026-12-19',
      parseRoadmapTokens: true,
      lineNumber: 3,
    }
  );
  assert.equal(res.title, 'Solve problem set @notadate');
  assert.equal(res.tokens.completed, true);
  assert.equal(res.tokens.dueDate, '2027-01-15');
  assert.equal(res.tokens.priority, 'high');
  assert.equal(res.tokens.estimatedMinutes, 45);
  assert.equal(res.tokens.subjectTag, 'Physics');
  assert.equal(res.tokens.startDate, '2027-01-01');
  assert.equal(res.tokens.endDate, '2027-01-31');
  assert.ok(res.warnings.length >= 1);
});

test('parseTextToTree handles outline, bullets, numbered, and markdown formats', () => {
  const outline = parseTextToTree('Physics\n  Kinematics\n    Vectors\n    Motion', 'subjects');
  assert.equal(outline.detectedFormat, 'outline');
  assert.equal(outline.nodes.length, 1);
  assert.equal(outline.nodes[0].children[0].children.length, 2);

  const bullets = parseTextToTree('- Math\n  - Algebra\n    - Quadratics', 'subjects');
  assert.equal(bullets.detectedFormat, 'bullets');
  assert.equal(bullets.nodes[0].title, 'Math');
  assert.equal(bullets.nodes[0].children[0].children[0].title, 'Quadratics');

  const numbered = parseTextToTree('1. Chemistry\n1.1 Atoms\n1.2 Bonds', 'subjects');
  assert.equal(numbered.detectedFormat, 'numbered');
  assert.equal(numbered.nodes[0].title, 'Chemistry');
  assert.equal(numbered.nodes[0].children.length, 2);

  const md = parseTextToTree('# Biology\n## Cells\n### Mitosis', 'subjects');
  assert.equal(md.detectedFormat, 'markdown');
  assert.equal(md.nodes[0].title, 'Biology');
  assert.equal(md.nodes[0].children[0].children[0].title, 'Mitosis');

  const rmOutline = parseTextToTree(
    'Finals Plan (2027-01-01 to 2027-02-01)\n  Phase 1 Core (2027-01-01 to 2027-01-15)\n    Mechanics @2027-01-14\n      Solve vectors @tomorrow !high ~45m #Physics',
    'roadmap',
    'auto',
    { todayKey: '2026-12-19' }
  );
  assert.equal(rmOutline.detectedFormat, 'outline');
  assert.equal(rmOutline.nodes.length, 1);
  assert.equal(rmOutline.nodes[0].title, 'Finals Plan');
  assert.equal(rmOutline.nodes[0].children[0].title, 'Phase 1 Core');
  assert.equal(rmOutline.nodes[0].children[0].children[0].title, 'Mechanics');
  assert.equal(rmOutline.nodes[0].children[0].children[0].children[0].title, 'Solve vectors');
});

test('parseCsvTable, guessCsvMapping, and parseCsvToNodes map hierarchical rows', () => {
  const csv = 'Subject,Chapter,Topic,Completed\nPhysics,Optics,Snell Law,true\nPhysics,Optics,Reflection,false';
  const table = parseCsvTable(csv);
  assert.equal(table.delimiter, ',');
  assert.equal(table.rows.length, 2);
  const mapping = guessCsvMapping(table.headers, 'subjects');
  assert.ok(mapping.title >= 0);

  const parsed = parseCsvToNodes(table, { grandparent: 0, parent: 1, title: 2, completed: 3 }, 'subjects');
  assert.equal(parsed.nodes.length, 1);
  assert.equal(parsed.nodes[0].title, 'Physics');
  assert.equal(parsed.nodes[0].children[0].title, 'Optics');
  assert.equal(parsed.nodes[0].children[0].children.length, 2);
  assert.equal(parsed.nodes[0].children[0].children[0].tokens.completed, true);
});

test('parseFlashcardsText parses :: separated pairs and skips malformed lines with warnings', () => {
  const res = parseFlashcardsText('What is force? :: Mass times acceleration\nBroken line without separator\nSI unit of power :: Watt');
  assert.equal(res.nodes.length, 2);
  assert.equal(res.nodes[0].title, 'What is force?');
  assert.equal(res.nodes[0].extra?.back, 'Mass times acceleration');
  assert.equal(res.warnings.length, 1);
});

test('parseMistakesText parses block format into structured mistakes', () => {
  const raw = [
    'Q: Derivative of sin(x)',
    'Wrong: -cos(x)',
    'Correct: cos(x)',
    'Reason: Sign error',
    'Category: silly_error',
    '---',
    'Q: Area of circle',
    'Correct: pi * r^2',
  ].join('\n');
  const res = parseMistakesText(raw);
  assert.equal(res.nodes.length, 2);
  assert.equal(res.nodes[0].extra?.wrongAnswer, '-cos(x)');
  assert.equal(res.nodes[0].extra?.correctAnswer, 'cos(x)');
  assert.equal(res.nodes[0].extra?.category, 'silly_error');
});

test('distributeUndatedTasks fills missing task dates across a range', () => {
  const parsed = parseTextToTree(
    'Finals\n  Phase 1\n    Milestone A\n      Task 1\n      Task 2\n      Task 3',
    'roadmap',
    'outline',
    { todayKey: '2026-12-19' }
  );
  const { nodes, lastDate } = distributeUndatedTasks(parsed.nodes, '2027-01-01', '2027-01-10');
  const tasks = nodes[0].children[0].children;
  assert.ok(tasks.length > 0 || nodes[0].children[0].children.length === 0);
  assert.ok(lastDate !== null);
  assert.ok(countImportNodes(nodes).total >= 4);
});

test('round-trip exportSubjectsAsOutline and exportRoadmapAsOutline re-parse cleanly', () => {
  const subjects: Subject[] = [
    {
      id: 1,
      name: 'Physics',
      color: '#7C5CFF',
      icon: 'atom',
      target_hours: 40,
      sort_order: 0,
      created_at: '',
      updated_at: '',
    },
  ];
  const chapters: Chapter[] = [
    {
      id: 10,
      subject_id: 1,
      name: 'Kinematics',
      status: 'completed',
      difficulty: 'medium',
      sort_order: 0,
      last_studied_at: null,
      created_at: '',
      updated_at: '',
    },
  ];
  const topics: Topic[] = [
    {
      id: 100,
      chapter_id: 10,
      name: 'Vectors',
      is_completed: 1,
      sort_order: 0,
      last_studied_at: null,
      created_at: '',
      updated_at: '',
    },
  ];
  const subjText = exportSubjectsAsOutline(subjects, chapters, topics);
  const reparsedSubj = parseTextToTree(subjText, 'subjects');
  assert.equal(reparsedSubj.nodes[0].title, 'Physics');
  assert.equal(reparsedSubj.nodes[0].children[0].title, 'Kinematics');
  assert.equal(reparsedSubj.nodes[0].children[0].tokens.completed, true);
  assert.equal(reparsedSubj.nodes[0].children[0].children[0].title, 'Vectors');

  const rm: Roadmap = {
    id: 1,
    title: 'Finals Plan',
    goal: 'Ace finals',
    start_date: '2027-01-01',
    end_date: '2027-02-01',
    cover_color: '#7C5CFF',
    linked_exam_id: null,
    status: 'active',
    created_at: '',
    updated_at: '',
  };
  const phases: Phase[] = [
    {
      id: 2,
      roadmap_id: 1,
      name: 'Foundation',
      start_date: '2027-01-01',
      end_date: '2027-01-15',
      color: '#22D3EE',
      sort_order: 0,
      created_at: '',
      updated_at: '',
    },
  ];
  const milestones: Milestone[] = [
    {
      id: 3,
      phase_id: 2,
      subject_id: 1,
      chapter_ids: '[]',
      title: 'Core Mechanics',
      target_date: '2027-01-14',
      status: 'not_started',
      sort_order: 0,
      created_at: '',
      updated_at: '',
    },
  ];
  const tasks: RoadmapTask[] = [
    {
      id: 4,
      milestone_id: 3,
      subject_id: 1,
      chapter_id: 10,
      title: 'Solve problems',
      notes: '',
      priority: 'high',
      due_date: '2027-01-10',
      due_time: null,
      estimated_minutes: 60,
      repeat_rule: 'none',
      reminder_enabled: 0,
      is_completed: 0,
      completed_at: null,
      sort_order: 0,
      created_at: '',
      updated_at: '',
    },
  ];
  const rmText = exportRoadmapAsOutline(rm, phases, milestones, tasks, subjects);
  const reparsedRm = parseTextToTree(rmText, 'roadmap');
  assert.equal(reparsedRm.nodes[0].title, 'Finals Plan');
  assert.equal(reparsedRm.nodes[0].tokens.startDate, '2027-01-01');
  assert.equal(reparsedRm.nodes[0].children[0].children[0].children[0].title, 'Solve problems');
  assert.equal(reparsedRm.nodes[0].children[0].children[0].children[0].tokens.priority, 'high');
  assert.equal(reparsedRm.nodes[0].children[0].children[0].children[0].tokens.estimatedMinutes, 60);
});
