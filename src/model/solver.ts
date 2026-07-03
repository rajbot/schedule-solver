import { CpModel, CpSolver, LinearExpr } from 'or-tools-wasm/cp-sat';
import type { BoolVar } from 'or-tools-wasm/cp-sat';
import {
  SEMESTERS,
  type ProblemInput,
  type Semester,
  type SolveResult,
  type SolveStatus,
  type ElectiveSection,
  type StudentAssignment,
  type RequiredSection,
} from './types';

export interface SolveOptions {
  /** Wall-clock cap for the solver. */
  maxTimeInSeconds?: number;
  /** CP-SAT search workers (threads). */
  numWorkers?: number;
  /** Called with solver log lines / progress text, if provided. */
  onProgress?: (message: string) => void;
}

/**
 * Reward for granting a student their (rank)-th choice (rank is 1-based).
 * Quadratic falloff: strongly prefer high picks and, crucially, avoid handing
 * anyone a bad pick while others pile up 1st choices. With up to 12 choices a
 * 1st choice is worth 144, a 12th worth 1. This is the fairness lever — swap
 * for a steeper curve (e.g. cubic) to punish low picks harder.
 */
function rankReward(rank: number, maxRank: number): number {
  const value = maxRank - (rank - 1);
  return value * value;
}

/**
 * Build and solve the joint timetabling + assignment model with CP-SAT.
 *
 * Decision variables:
 *   meets[section, period]  ∈ {0,1}  — elective section meets in that elective slot
 *   assign[student, section]∈ {0,1}  — student placed in that elective section
 *   y[student, section, period]      — helper: assigned AND meets-here (for clash)
 *
 * Required courses are already locked to periods (given), so they aren't
 * decision variables — they only constrain which periods remain and force each
 * student's electives to dodge their own required periods. But since electives
 * only ever occupy the dedicated elective periods (disjoint from required
 * periods by construction), the required courses never actually clash with
 * electives; the clash constraint operates purely among a student's electives.
 */
export async function solve(input: ProblemInput, options: SolveOptions = {}): Promise<SolveResult> {
  const { catalog, students } = input;
  const { electivePeriods, electiveSections, electivesPerSemester } = catalog;
  const log = options.onProgress ?? (() => {});

  const model = new CpModel();

  // Index elective sections by semester and by course.
  const sectionsBySemester: Record<Semester, ElectiveSection[]> = { FALL: [], SPRING: [] };
  for (const sec of electiveSections) sectionsBySemester[sec.semester].push(sec);

  const maxRank = Math.max(
    1,
    ...students.flatMap((s) => SEMESTERS.map((sem) => s.rankings[sem].length)),
  );

  // ---- meets[section, period] : which elective slot each section occupies ----
  const meets = new Map<string, BoolVar>(); // key: `${sectionId}|${period}`
  const meetKey = (sectionId: string, period: string) => `${sectionId}|${period}`;
  for (const sec of electiveSections) {
    const slotVars: BoolVar[] = [];
    for (const p of electivePeriods) {
      const v = model.newBoolVar(`meets_${sec.sectionId}_${p}`);
      meets.set(meetKey(sec.sectionId, p), v);
      slotVars.push(v);
    }
    // Each elective section meets in exactly one elective slot.
    model.addExactlyOne(slotVars);
  }

  // A teacher can't run two elective sections in the same slot (same semester).
  for (const sem of SEMESTERS) {
    const byTeacher = new Map<string, ElectiveSection[]>();
    for (const sec of sectionsBySemester[sem]) {
      const list = byTeacher.get(sec.teacher) ?? [];
      list.push(sec);
      byTeacher.set(sec.teacher, list);
    }
    for (const [, secs] of byTeacher) {
      if (secs.length < 2) continue;
      for (const p of electivePeriods) {
        model.addAtMostOne(secs.map((sec) => meets.get(meetKey(sec.sectionId, p))!));
      }
    }
  }

  // ---- assign[student, section] : student placements ----
  // Only create a variable when the student ranked that section's course in
  // that semester — students can only be assigned electives they ranked.
  const assign = new Map<string, BoolVar>(); // key: `${studentId}|${sectionId}`
  const asgKey = (studentId: string, sectionId: string) => `${studentId}|${sectionId}`;
  // Track, per student, the reward-weighted terms for the objective.
  const objectiveTerms: Array<LinearExpr | BoolVar> = [];
  const objectiveCoeffs: number[] = [];

  for (const student of students) {
    for (const sem of SEMESTERS) {
      const ranking = student.rankings[sem];
      const rankOf = new Map<string, number>();
      ranking.forEach((courseId, i) => rankOf.set(courseId, i + 1));

      // Candidate sections this student could take this semester.
      const candidates = sectionsBySemester[sem].filter((sec) => rankOf.has(sec.courseId));
      const perStudentSemVars: BoolVar[] = [];

      for (const sec of candidates) {
        const v = model.newBoolVar(`asg_${student.id}_${sec.sectionId}`);
        assign.set(asgKey(student.id, sec.sectionId), v);
        perStudentSemVars.push(v);
        objectiveTerms.push(v);
        objectiveCoeffs.push(rankReward(rankOf.get(sec.courseId)!, maxRank));
      }

      // Exactly `electivesPerSemester` electives this semester.
      model.addEquality(LinearExpr.sum(perStudentSemVars), electivesPerSemester);
    }

    // No-repeat: for each elective course the student ranked in BOTH semesters,
    // they may take it in at most one semester across the year.
    const rankedFall = new Set(student.rankings.FALL);
    const rankedSpring = new Set(student.rankings.SPRING);
    const bothCourses = [...rankedFall].filter((c) => rankedSpring.has(c));
    for (const courseId of bothCourses) {
      const vars: BoolVar[] = [];
      for (const sem of SEMESTERS) {
        for (const sec of sectionsBySemester[sem]) {
          if (sec.courseId !== courseId) continue;
          const v = assign.get(asgKey(student.id, sec.sectionId));
          if (v) vars.push(v);
        }
      }
      if (vars.length > 1) model.addAtMostOne(vars);
    }

    // At most one section per course per semester (can't be in two sections of
    // the same elective at once) — matters when a course has multiple sections.
    for (const sem of SEMESTERS) {
      const byCourse = new Map<string, BoolVar[]>();
      for (const sec of sectionsBySemester[sem]) {
        const v = assign.get(asgKey(student.id, sec.sectionId));
        if (!v) continue;
        const list = byCourse.get(sec.courseId) ?? [];
        list.push(v);
        byCourse.set(sec.courseId, list);
      }
      for (const [, vars] of byCourse) {
        if (vars.length > 1) model.addAtMostOne(vars);
      }
    }
  }

  // ---- Capacity: at most `capacity` students per elective section ----
  for (const sec of electiveSections) {
    const vars: BoolVar[] = [];
    for (const student of students) {
      const v = assign.get(asgKey(student.id, sec.sectionId));
      if (v) vars.push(v);
    }
    if (vars.length > 0) {
      model.addLinearConstraint(LinearExpr.sum(vars), 0, sec.capacity);
    }
  }

  // ---- No-clash coupling: a student's two electives must land in different
  // slots. y[s,sec,p] = assign[s,sec] AND meets[sec,p]; sum over sections per
  // (student, semester, period) <= 1. ----
  for (const student of students) {
    for (const sem of SEMESTERS) {
      for (const p of electivePeriods) {
        const ys: BoolVar[] = [];
        for (const sec of sectionsBySemester[sem]) {
          const a = assign.get(asgKey(student.id, sec.sectionId));
          if (!a) continue;
          const m = meets.get(meetKey(sec.sectionId, p))!;
          const y = model.newBoolVar(`y_${student.id}_${sec.sectionId}_${p}`);
          // y <= a, y <= m, y >= a + m - 1  (reified AND)
          model.addImplication(y, a);
          model.addImplication(y, m);
          model.addBoolAnd([y]).onlyEnforceIf([a, m]);
          ys.push(y);
        }
        if (ys.length > 1) model.addAtMostOne(ys);
      }
    }
  }

  // ---- Objective ----
  model.maximize(LinearExpr.weightedSum(objectiveTerms, objectiveCoeffs));

  log(`Model built: ${students.length} students, ${electiveSections.length} elective sections, ${electivePeriods.length} elective slots.`);

  const solver = new CpSolver();
  const params: Record<string, unknown> = {
    maxTimeInSeconds: options.maxTimeInSeconds ?? 30,
    numWorkers: options.numWorkers ?? 4,
    logSearchProgress: false,
  };

  const rawStatus = await solver.solve(model, params as never);
  const status = normalizeStatus(solver.statusName(rawStatus));

  const result: SolveResult = {
    status,
    objectiveValue: status === 'OPTIMAL' || status === 'FEASIBLE' ? solver.objectiveValue() : 0,
    electiveTimetable: [],
    assignments: [],
    stats: {
      numStudents: students.length,
      rankHistogram: { FALL: [], SPRING: [] },
      unmetStudents: [],
      sectionFill: [],
    },
    solveLog: solver.solve_log,
  };

  if (status !== 'OPTIMAL' && status !== 'FEASIBLE') return result;

  // ---- Extract timetable ----
  const sectionPeriod = new Map<string, string>();
  for (const sec of electiveSections) {
    for (const p of electivePeriods) {
      if (solver.booleanValue(meets.get(meetKey(sec.sectionId, p))!)) {
        sectionPeriod.set(sec.sectionId, p);
        result.electiveTimetable.push({
          sectionId: sec.sectionId,
          courseId: sec.courseId,
          title: sec.title,
          semester: sec.semester,
          teacher: sec.teacher,
          period: p,
        });
        break;
      }
    }
  }

  // ---- Extract assignments + build per-student schedules ----
  const histogram: Record<Semester, number[]> = {
    FALL: new Array(maxRank).fill(0),
    SPRING: new Array(maxRank).fill(0),
  };
  const fill = new Map<string, number>();

  // Place each student into exactly ONE section of each required course.
  // Required courses sit at locked periods disjoint from the elective slots,
  // so this placement is independent of the optimization — a simple balanced
  // (least-full-first) fill spreads students across teachers within capacity.
  const requiredPlacements = placeRequiredSections(catalog, students);

  for (const student of students) {
    const schedule: StudentAssignment['schedule'] = { FALL: [], SPRING: [] };
    const electiveRanks: StudentAssignment['electiveRanks'] = { FALL: [], SPRING: [] };

    // Required courses (locked periods) apply to both semesters.
    const placed = requiredPlacements.get(student.id) ?? [];
    for (const sem of SEMESTERS) {
      for (const req of placed) {
        schedule[sem].push({ period: req.period, sectionId: req.sectionId, title: req.title, kind: 'required' });
      }
    }

    for (const sem of SEMESTERS) {
      const ranking = student.rankings[sem];
      const rankOf = new Map<string, number>();
      ranking.forEach((courseId, i) => rankOf.set(courseId, i + 1));
      for (const sec of sectionsBySemester[sem]) {
        const v = assign.get(asgKey(student.id, sec.sectionId));
        if (!v || !solver.booleanValue(v)) continue;
        const period = sectionPeriod.get(sec.sectionId)!;
        schedule[sem].push({ period, sectionId: sec.sectionId, title: sec.title, kind: 'elective' });
        const rank = rankOf.get(sec.courseId)!;
        electiveRanks[sem].push(rank);
        histogram[sem][rank - 1] += 1;
        fill.set(sec.sectionId, (fill.get(sec.sectionId) ?? 0) + 1);
      }
      schedule[sem].sort((a, b) => a.period.localeCompare(b.period));
      electiveRanks[sem].sort((a, b) => a - b);
    }

    const gotFull =
      schedule.FALL.filter((e) => e.kind === 'elective').length === electivesPerSemester &&
      schedule.SPRING.filter((e) => e.kind === 'elective').length === electivesPerSemester;
    if (!gotFull) result.stats.unmetStudents.push(student.id);

    result.assignments.push({
      studentId: student.id,
      name: student.name,
      schedule,
      electiveRanks,
    });
  }

  result.stats.rankHistogram = histogram;
  result.stats.sectionFill = electiveSections.map((sec) => ({
    sectionId: sec.sectionId,
    title: sec.title,
    semester: sec.semester,
    assigned: fill.get(sec.sectionId) ?? 0,
    capacity: sec.capacity,
  }));

  return result;
}

/**
 * Assign each student to exactly one section of every required course,
 * balancing across sections (least-full-first) within capacity. Leveled
 * subjects only consider sections matching the student's placed level.
 * Returns a map of studentId -> chosen RequiredSection[].
 */
function placeRequiredSections(
  catalog: ProblemInput['catalog'],
  students: ProblemInput['students'],
): Map<string, RequiredSection[]> {
  // Group required sections by course.
  const byCourse = new Map<string, RequiredSection[]>();
  for (const req of catalog.requiredSections) {
    const list = byCourse.get(req.courseId) ?? [];
    list.push(req);
    byCourse.set(req.courseId, list);
  }

  const load = new Map<string, number>(); // sectionId -> count
  const placements = new Map<string, RequiredSection[]>();

  for (const student of students) {
    const chosen: RequiredSection[] = [];
    for (const [, sections] of byCourse) {
      // For leveled courses, a student only belongs to their placed level's
      // course; sections of other levels' courses are handled in their own
      // course group and skipped here.
      const first = sections[0];
      if (first.levelGroup) {
        if (student.levels[first.levelGroup] !== first.courseId) continue;
      }
      // Pick the least-full section (with capacity headroom) for balance.
      let best: RequiredSection | undefined;
      let bestLoad = Infinity;
      for (const sec of sections) {
        const l = load.get(sec.sectionId) ?? 0;
        if (l < sec.capacity && l < bestLoad) {
          best = sec;
          bestLoad = l;
        }
      }
      // Fall back to absolute least-full if all at capacity (over-subscribed).
      if (!best) {
        for (const sec of sections) {
          const l = load.get(sec.sectionId) ?? 0;
          if (l < bestLoad) {
            best = sec;
            bestLoad = l;
          }
        }
      }
      if (best) {
        load.set(best.sectionId, (load.get(best.sectionId) ?? 0) + 1);
        chosen.push(best);
      }
    }
    chosen.sort((a, b) => a.period.localeCompare(b.period));
    placements.set(student.id, chosen);
  }

  return placements;
}

function normalizeStatus(name: string): SolveStatus {
  switch (name) {
    case 'OPTIMAL':
    case 'FEASIBLE':
    case 'INFEASIBLE':
    case 'MODEL_INVALID':
      return name;
    default:
      return 'UNKNOWN';
  }
}
