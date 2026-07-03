// Domain model for the elective scheduler.
//
// The scheduling problem, as designed with the school:
//
//   * A grade's day has a fixed number of PERIODS (8 for 10th grade).
//   * REQUIRED full-year courses (English, SEL, History, Math, Language,
//     Biology for 10th) are LOCKED to specific periods, decided up front.
//     Leveled subjects (Math, Language — "stage not age") have several
//     course options; a student is pre-placed into exactly one level.
//   * The periods left over after required courses are ELECTIVE SLOTS. For
//     10th grade that's 2 slots per semester.
//   * There are two SEMESTERS. Required courses occupy the same locked periods
//     both semesters. Electives are chosen per semester.
//   * Each student ranks up to 12 electives per semester and must be assigned
//     `electivesPerSemester` (2) of them, in distinct elective slots.
//   * No-repeat rule: a student may take a given elective course in at most one
//     semester across the year.
//
// The solver decides (a) which elective slot each elective section meets in,
// and (b) each student's elective assignments, maximizing ranked satisfaction.

export type Semester = 'FALL' | 'SPRING';

export const SEMESTERS: Semester[] = ['FALL', 'SPRING'];

/** A period/block in the daily schedule, e.g. "P1".."P8". */
export type PeriodId = string;

/**
 * A required full-year course locked to a specific period. Multi-section
 * required courses (e.g. English 10 with three teachers) are represented as
 * several RequiredSection entries sharing a `courseId` but with distinct
 * `sectionId`, `period`, and `teacher`.
 */
export interface RequiredSection {
  courseId: string;      // e.g. "ENG10"
  sectionId: string;     // e.g. "ENG10-A"
  title: string;         // human label, e.g. "English 10"
  period: PeriodId;      // locked period, same all year
  teacher: string;
  capacity: number;
  /**
   * Level group for "stage not age" subjects (e.g. "MATH", "LANG"). Students
   * are pre-placed into one course within the group. Undefined for
   * everyone-takes-it courses like English 10.
   */
  levelGroup?: string;
}

/** A section of an elective offered in a given semester. */
export interface ElectiveSection {
  courseId: string;      // e.g. "PHOTO" — shared across semesters for no-repeat
  sectionId: string;     // e.g. "PHOTO-FALL-A"
  title: string;
  semester: Semester;
  teacher: string;
  capacity: number;
}

/** Everything about the courses/timetable, independent of students. */
export interface Catalog {
  grade: number;
  periods: PeriodId[];
  /** Periods reserved for electives (the leftover, non-required periods). */
  electivePeriods: PeriodId[];
  requiredSections: RequiredSection[];
  electiveSections: ElectiveSection[];
  /** How many electives each student takes per semester (2 for 10th grade). */
  electivesPerSemester: number;
}

/** A single student's placements and ranked elective preferences. */
export interface Student {
  id: string;
  name?: string;
  /**
   * Pre-placed level courses, keyed by level group. e.g.
   * { MATH: "ALG2", LANG: "SPANISH2" }. Each value is a RequiredSection
   * courseId within that group.
   */
  levels: Record<string, string>;
  /** Ranked elective courseIds per semester, most-preferred first (max 12). */
  rankings: Record<Semester, string[]>;
}

export interface ProblemInput {
  catalog: Catalog;
  students: Student[];
}

// ---- Solver output ----

export interface ElectiveTimetableEntry {
  sectionId: string;
  courseId: string;
  title: string;
  semester: Semester;
  teacher: string;
  period: PeriodId;
}

export interface StudentAssignment {
  studentId: string;
  name?: string;
  /** Per semester, the schedule: period -> section placed there. */
  schedule: Record<Semester, Array<{ period: PeriodId; sectionId: string; title: string; kind: 'required' | 'elective' }>>;
  /** Per semester, the rank (1-based) the student got for each elective, for reporting. */
  electiveRanks: Record<Semester, number[]>;
}

export type SolveStatus = 'OPTIMAL' | 'FEASIBLE' | 'INFEASIBLE' | 'MODEL_INVALID' | 'UNKNOWN';

export interface SolveResult {
  status: SolveStatus;
  objectiveValue: number;
  electiveTimetable: ElectiveTimetableEntry[];
  assignments: StudentAssignment[];
  /** Diagnostics for the UI: how many students got their Nth choice, unfilled seats, etc. */
  stats: SolveStats;
  solveLog?: string;
}

export interface SolveStats {
  numStudents: number;
  /** rankHistogram[semester][k] = # of electives granted that were the student's (k+1)-th choice. */
  rankHistogram: Record<Semester, number[]>;
  /** Students who could not be given a full elective load (should be 0 if feasible). */
  unmetStudents: string[];
  sectionFill: Array<{ sectionId: string; title: string; semester: Semester; assigned: number; capacity: number }>;
}
