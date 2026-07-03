import type { ProblemInput, Semester, Student, SolveResult } from '../model/types';
import { SEMESTERS } from '../model/types';

// ---- CSV parsing (minimal, RFC-4180-ish: handles quoted fields + commas) ----

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let i = 0;
  let inQuotes = false;
  const pushField = () => {
    row.push(field);
    field = '';
  };
  const pushRow = () => {
    pushField();
    rows.push(row);
    row = [];
  };
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += c;
      i++;
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      i++;
      continue;
    }
    if (c === ',') {
      pushField();
      i++;
      continue;
    }
    if (c === '\r') {
      i++;
      continue;
    }
    if (c === '\n') {
      pushRow();
      i++;
      continue;
    }
    field += c;
    i++;
  }
  // trailing field/row
  if (field.length > 0 || row.length > 0) pushRow();
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function csvCell(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function toCsv(rows: (string | number)[][]): string {
  return rows.map((r) => r.map((c) => csvCell(String(c))).join(',')).join('\n');
}

// ---- Student preferences CSV ----
//
// Expected columns (header row, case-insensitive):
//   student_id, name, math_level, lang_level,
//   fall_1..fall_12, spring_1..spring_12
//
// Ranking cells hold elective course IDs (matching the catalog), most-preferred
// first. Blank cells are skipped. This maps 1:1 to the "rank up to 12 electives
// per semester" input the school collects.

export interface PreferencesParseResult {
  students: Student[];
  warnings: string[];
}

export function parsePreferencesCsv(text: string, validCourseIds?: Set<string>): PreferencesParseResult {
  const rows = parseCsv(text);
  const warnings: string[] = [];
  if (rows.length < 2) return { students: [], warnings: ['CSV has no data rows.'] };

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const idCol = col('student_id');
  const nameCol = col('name');
  const mathCol = col('math_level');
  const langCol = col('lang_level');
  if (idCol < 0) warnings.push('Missing required column "student_id".');

  const rankCols = (sem: Semester): number[] => {
    const prefix = sem === 'FALL' ? 'fall_' : 'spring_';
    const cols: number[] = [];
    for (let k = 1; k <= 12; k++) {
      const c = col(`${prefix}${k}`);
      if (c >= 0) cols.push(c);
    }
    return cols;
  };
  const fallCols = rankCols('FALL');
  const springCols = rankCols('SPRING');

  const students: Student[] = [];
  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    const id = (cells[idCol] ?? '').trim();
    if (!id) continue;
    const rankings: Record<Semester, string[]> = { FALL: [], SPRING: [] };
    for (const sem of SEMESTERS) {
      const cols = sem === 'FALL' ? fallCols : springCols;
      for (const c of cols) {
        const v = (cells[c] ?? '').trim();
        if (!v) continue;
        if (validCourseIds && !validCourseIds.has(v)) {
          warnings.push(`Row ${r + 1} (${id}): unknown ${sem} elective "${v}" — ignored.`);
          continue;
        }
        rankings[sem].push(v);
      }
    }
    students.push({
      id,
      name: nameCol >= 0 ? (cells[nameCol] ?? '').trim() || undefined : undefined,
      levels: {
        MATH: mathCol >= 0 ? (cells[mathCol] ?? '').trim() : '',
        LANG: langCol >= 0 ? (cells[langCol] ?? '').trim() : '',
      },
      rankings,
    });
  }
  return { students, warnings };
}

/** Build a template CSV (header + one blank example row) for a given catalog. */
export function preferencesTemplate(input: ProblemInput): string {
  const header = ['student_id', 'name', 'math_level', 'lang_level'];
  for (let k = 1; k <= 12; k++) header.push(`fall_${k}`);
  for (let k = 1; k <= 12; k++) header.push(`spring_${k}`);
  const rows: string[][] = [header];
  for (const s of input.students) {
    const row = [s.id, s.name ?? '', s.levels.MATH ?? '', s.levels.LANG ?? ''];
    const pad = (arr: string[]) => {
      const out = arr.slice(0, 12);
      while (out.length < 12) out.push('');
      return out;
    };
    row.push(...pad(s.rankings.FALL), ...pad(s.rankings.SPRING));
    rows.push(row);
  }
  return toCsv(rows);
}

// ---- Result export ----

// Internal period keys are "P1".."P8"; export them as human-facing "BLOCK n".
function blockLabel(period: string): string {
  const m = /^P(\d+)$/.exec(period);
  return m ? `BLOCK ${m[1]}` : period;
}

/** Elective timetable as CSV: which slot each elective section meets in. */
export function timetableCsv(result: SolveResult): string {
  const rows: (string | number)[][] = [['semester', 'block', 'course_id', 'title', 'teacher', 'section_id']];
  const sorted = [...result.electiveTimetable].sort(
    (a, b) => a.semester.localeCompare(b.semester) || a.period.localeCompare(b.period) || a.title.localeCompare(b.title),
  );
  for (const e of sorted) rows.push([e.semester, blockLabel(e.period), e.courseId, e.title, e.teacher, e.sectionId]);
  return toCsv(rows);
}

/** Per-student assignments as CSV: one row per student, columns per block + semester. */
export function assignmentsCsv(result: SolveResult, input: ProblemInput): string {
  const periods = input.catalog.periods;
  const header: string[] = ['student_id', 'name'];
  for (const sem of SEMESTERS) for (const p of periods) header.push(`${sem.toLowerCase()}_block${p.replace(/^P/, '')}`);
  const rows: (string | number)[][] = [header];
  for (const a of result.assignments) {
    const row: (string | number)[] = [a.studentId, a.name ?? ''];
    for (const sem of SEMESTERS) {
      const byPeriod = new Map(a.schedule[sem].map((e) => [e.period, e.title]));
      for (const p of periods) row.push(byPeriod.get(p) ?? '');
    }
    rows.push(row);
  }
  return toCsv(rows);
}
