import type { Catalog, ProblemInput, Student, Semester } from './types';
import { catalogForGrade, GRADE_BLOCKS } from './grades';

// Sample data generator, driven by the per-grade block layouts + shared
// elective catalog defined in grades.ts. Students are generated with levels
// valid for the chosen grade and ranked electives available in each semester.

export function sampleCatalog(grade = 10): Catalog {
  return catalogForGrade(grade);
}

// Deterministic pseudo-random so demo data is reproducible (no Date/Math.random).
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Level course IDs available for a grade, keyed by level group (MATH, LANG). */
function levelOptions(grade: number): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const block of GRADE_BLOCKS[grade] ?? []) {
    if (block.kind === 'leveled') {
      out[block.levelGroup] = block.levels.map((l) => l.courseId);
    }
  }
  return out;
}

/** Generate N sample students with realistic per-semester rankings (up to 12). */
export function sampleStudents(n: number, catalog: Catalog): Student[] {
  const rng = makeRng(42);
  const sections = catalog.electiveSections;
  const fallCourses = [...new Set(sections.filter((s) => s.semester === 'FALL').map((s) => s.courseId))];
  const springCourses = [...new Set(sections.filter((s) => s.semester === 'SPRING').map((s) => s.courseId))];
  const levels = levelOptions(catalog.grade);
  const perSem = catalog.electivesPerSemester;
  // Rank deeply enough that students can be packed into that many distinct,
  // clash-free slots. With few ranked courses and many slots (12th grade needs
  // 6 picks/semester) the packing gets tight, so rank generously — the real
  // preference form lets students rank up to 12. Cap at the courses available.
  const maxAvail = Math.min(fallCourses.length, springCourses.length);
  const rankDepth = Math.min(maxAvail, Math.max(perSem + 6, 8));

  const students: Student[] = [];
  for (let i = 0; i < n; i++) {
    const id = `S${String(i + 1).padStart(3, '0')}`;
    const studentLevels: Record<string, string> = {};
    for (const [group, options] of Object.entries(levels)) {
      studentLevels[group] = options[Math.floor(rng() * options.length)];
    }
    const fallRank = shuffle(fallCourses, rng).slice(0, rankDepth);
    const springRank = shuffle(springCourses, rng).slice(0, rankDepth);
    students.push({
      id,
      name: `Student ${i + 1}`,
      levels: studentLevels,
      rankings: { FALL: fallRank, SPRING: springRank } as Record<Semester, string[]>,
    });
  }
  return students;
}

// Default demo cohort size per grade. Grades with more free elective slots are
// a harder packing problem, so the built-in sample uses a smaller cohort that
// solves cleanly for a quick demo; uploaded real data (with deeper rankings)
// scales further. 12th grade has 6 elective slots/semester — the hardest case.
const DEFAULT_SAMPLE_SIZE: Record<number, number> = { 9: 80, 10: 60, 11: 60, 12: 40 };

export function defaultSampleSize(grade: number): number {
  return DEFAULT_SAMPLE_SIZE[grade] ?? 60;
}

export function sampleProblem(numStudents?: number, grade = 10): ProblemInput {
  const catalog = catalogForGrade(grade);
  const n = numStudents ?? defaultSampleSize(grade);
  return { catalog, students: sampleStudents(n, catalog) };
}
