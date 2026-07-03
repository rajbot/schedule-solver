import type { Catalog, ElectiveSection, RequiredSection, Semester } from './types';

// Per-grade block structure, transcribed from the school's "Course Load +
// Electives by Grade Level" table. Every grade has 8 course blocks (P1–P8).
// Some blocks are fixed full-year courses (locked to a period, same both
// semesters), some are leveled ("stage not age") full-year courses, and the
// rest are elective slots the solver fills.
//
// Note: 9th's Arts and 11th's Science are graduation-requirement blocks
// fulfilled by a paired (Part 1 fall / Part 2 spring) sequence. They're modeled
// as fixed required blocks here (shown with their Part 1 / Part 2 labels) rather
// than as free-choice elective slots.

export type BlockCol =
  | {
      kind: 'fixed';
      period: string;
      courseId: string;
      title: string;
      springTitle?: string; // different label in spring (e.g. English 12 Part 1/2)
      subtitle?: string;
      sections?: number;
      capacity?: number;
    }
  | {
      kind: 'leveled';
      period: string;
      levelGroup: string;
      title: string;
      subtitle?: string;
      levels: { courseId: string; title: string }[];
      capacity?: number;
    }
  | {
      kind: 'elective';
      period: string;
      fallLabel: string;
      springLabel: string;
    };

export const GRADES = [9, 10, 11, 12] as const;

export function gradeLabel(grade: number): string {
  const suffix = grade === 11 || grade === 12 || grade === 13 ? 'th' : ['th', 'st', 'nd', 'rd'][grade % 10] ?? 'th';
  return `${grade}${suffix}`;
}

const MATH = 'MATH';
const LANG = 'LANG';

export const GRADE_BLOCKS: Record<number, BlockCol[]> = {
  9: [
    { kind: 'fixed', period: 'P1', courseId: 'ENG9', title: 'English 9' },
    { kind: 'fixed', period: 'P2', courseId: 'SEL9', title: 'SEL 9 + DCI 9' },
    { kind: 'fixed', period: 'P3', courseId: 'HIST9', title: 'History 9' },
    {
      kind: 'leveled', period: 'P4', levelGroup: MATH, title: 'Math Course 1', subtitle: 'Stage not Age',
      levels: [
        { courseId: 'MATH1A', title: 'Algebra 1' },
        { courseId: 'MATH1B', title: 'Geometry' },
      ],
    },
    {
      kind: 'leveled', period: 'P5', levelGroup: LANG, title: 'Lang. Course 1', subtitle: 'Stage not Age',
      levels: [
        { courseId: 'SPAN1', title: 'Spanish 1' },
        { courseId: 'MAND1', title: 'Mandarin 1' },
        { courseId: 'FREN1', title: 'French 1' },
      ],
    },
    { kind: 'fixed', period: 'P6', courseId: 'CHEM', title: 'Chemistry' },
    { kind: 'fixed', period: 'P7', courseId: 'ARTSREQ', title: 'Arts (Part 1)', springTitle: 'Arts (Part 2)' },
    { kind: 'elective', period: 'P8', fallLabel: 'Elective 1', springLabel: 'Elective 2' },
  ],
  10: [
    { kind: 'fixed', period: 'P1', courseId: 'ENG10', title: 'English 10' },
    { kind: 'fixed', period: 'P2', courseId: 'SEL10', title: 'SEL 10' },
    { kind: 'fixed', period: 'P3', courseId: 'HIST10', title: 'History 10' },
    {
      kind: 'leveled', period: 'P4', levelGroup: MATH, title: 'Math Course 2', subtitle: 'Stage not Age',
      levels: [
        { courseId: 'MATH2A', title: 'Math 2 · Core' },
        { courseId: 'MATH2B', title: 'Math 2 · Accelerated' },
        { courseId: 'MATH3', title: 'Math 3' },
      ],
    },
    {
      kind: 'leveled', period: 'P5', levelGroup: LANG, title: 'Lang. Course 2', subtitle: 'Stage not Age',
      levels: [
        { courseId: 'SPAN2', title: 'Spanish 2' },
        { courseId: 'MAND2', title: 'Mandarin 2' },
        { courseId: 'FREN2', title: 'French 2' },
      ],
    },
    { kind: 'fixed', period: 'P6', courseId: 'BIO', title: 'Biology' },
    { kind: 'elective', period: 'P7', fallLabel: 'Elective 1', springLabel: 'Elective 3' },
    { kind: 'elective', period: 'P8', fallLabel: 'Elective 2', springLabel: 'Elective 4' },
  ],
  11: [
    { kind: 'fixed', period: 'P1', courseId: 'ENG11', title: 'English 11' },
    { kind: 'fixed', period: 'P2', courseId: 'SEL11', title: 'SEL 11' },
    { kind: 'fixed', period: 'P3', courseId: 'HIST11', title: 'History 11' },
    {
      kind: 'leveled', period: 'P4', levelGroup: MATH, title: 'Math Course 3', subtitle: 'Stage not Age',
      levels: [
        { courseId: 'MATH3B', title: 'Math 3' },
        { courseId: 'MATH4', title: 'Math 4' },
      ],
    },
    {
      kind: 'leveled', period: 'P5', levelGroup: LANG, title: 'Lang. Course 3', subtitle: 'Stage not Age',
      levels: [
        { courseId: 'SPAN3', title: 'Spanish 3' },
        { courseId: 'MAND3', title: 'Mandarin 3' },
        { courseId: 'FREN3', title: 'French 3' },
      ],
    },
    { kind: 'fixed', period: 'P6', courseId: 'SCIREQ', title: 'Science Elective (Part 1)', springTitle: 'Science Elective (Part 2)' },
    { kind: 'elective', period: 'P7', fallLabel: 'Elective 1', springLabel: 'Elective 3' },
    { kind: 'elective', period: 'P8', fallLabel: 'Elective 2', springLabel: 'Elective 4' },
  ],
  12: [
    { kind: 'fixed', period: 'P1', courseId: 'ENG12', title: 'English 12 (Part 1)', springTitle: 'English 12 (Part 2)' },
    { kind: 'fixed', period: 'P2', courseId: 'SRBLOCK', title: 'Senior Block', springTitle: 'SEL 12' },
    { kind: 'elective', period: 'P3', fallLabel: 'Elective 1', springLabel: 'Elective 7' },
    { kind: 'elective', period: 'P4', fallLabel: 'Elective 2', springLabel: 'Elective 8' },
    { kind: 'elective', period: 'P5', fallLabel: 'Elective 3', springLabel: 'Elective 9' },
    { kind: 'elective', period: 'P6', fallLabel: 'Elective 4', springLabel: 'Elective 10' },
    { kind: 'elective', period: 'P7', fallLabel: 'Elective 5', springLabel: 'Elective 11' },
    { kind: 'elective', period: 'P8', fallLabel: 'Elective 6', springLabel: 'Elective 12' },
  ],
};

// ---- Shared elective catalog (real titles + availability from the catalog) ----

type Availability = 'FALL' | 'SPRING' | 'BOTH';
interface ElectiveDef {
  courseId: string;
  title: string;
  availability: Availability;
  teacher: string;
  capacity: number;
}

const ELECTIVE_DEFS: ElectiveDef[] = [
  { courseId: 'DANCE', title: 'Dance', availability: 'BOTH', teacher: 'Silva', capacity: 20 },
  { courseId: 'GROOVE', title: 'Groove Workshop', availability: 'BOTH', teacher: 'Tan', capacity: 16 },
  { courseId: 'JAZZ', title: 'Jazz Ensemble', availability: 'BOTH', teacher: 'Uible', capacity: 16 },
  { courseId: 'MUSPROD', title: 'Intro to Music Production', availability: 'BOTH', teacher: 'Vega', capacity: 16 },
  { courseId: 'STEELDRUM', title: 'Steel Drum Band', availability: 'BOTH', teacher: 'Tan', capacity: 16 },
  { courseId: 'MUSTHEA', title: 'Musical Theater', availability: 'SPRING', teacher: 'Silva', capacity: 20 },
  { courseId: 'FALLPROD', title: 'Fall Production', availability: 'FALL', teacher: 'Silva', capacity: 20 },
  { courseId: 'DRAW_I', title: 'Intro to Drawing', availability: 'FALL', teacher: 'West', capacity: 18 },
  { courseId: 'PAINT_I', title: 'Intro to Painting', availability: 'FALL', teacher: 'Yara', capacity: 18 },
  { courseId: 'PHOTO_I', title: 'Intro to Photography', availability: 'FALL', teacher: 'Zhao', capacity: 18 },
  { courseId: 'CLAY_I', title: 'Intro to Clay Sculpture', availability: 'FALL', teacher: 'West', capacity: 16 },
  { courseId: 'PAINT_A', title: 'Painting', availability: 'SPRING', teacher: 'Yara', capacity: 18 },
  { courseId: 'PHOTO_A', title: 'Photography', availability: 'SPRING', teacher: 'Zhao', capacity: 18 },
  { courseId: 'DRAW_A', title: 'Drawing', availability: 'SPRING', teacher: 'West', capacity: 18 },
  { courseId: 'MIXMEDIA', title: 'Mixed Media', availability: 'BOTH', teacher: 'Yara', capacity: 18 },
  { courseId: 'CS_INTRO', title: 'Intro to Computer Programming', availability: 'BOTH', teacher: 'Ahmed', capacity: 22 },
  { courseId: 'CS_DATA', title: 'Intro to Data Analysis', availability: 'FALL', teacher: 'Boone', capacity: 22 },
  { courseId: 'CS_ML', title: 'Machine Learning', availability: 'FALL', teacher: 'Chen', capacity: 20 },
  { courseId: 'CS_SEC', title: 'Computer Security', availability: 'FALL', teacher: 'Boone', capacity: 20 },
  { courseId: 'CS_VGAME', title: 'Video Game Programming', availability: 'FALL', teacher: 'Ahmed', capacity: 20 },
  { courseId: 'CS_ALGO', title: 'Algorithms', availability: 'SPRING', teacher: 'Chen', capacity: 20 },
  { courseId: 'CS_DS', title: 'Data Science', availability: 'SPRING', teacher: 'Boone', capacity: 20 },
  { courseId: 'CS_MOBILE', title: 'Mobile App Development', availability: 'SPRING', teacher: 'Ahmed', capacity: 20 },
  { courseId: 'ECON_MICRO', title: 'Intro to Microeconomics', availability: 'FALL', teacher: 'Dunn', capacity: 24 },
  { courseId: 'ECON_MACRO', title: 'Intro to Macroeconomics', availability: 'SPRING', teacher: 'Dunn', capacity: 24 },
  { courseId: 'ECON_ENV', title: 'Environmental Economics', availability: 'FALL', teacher: 'Ellis', capacity: 24 },
  { courseId: 'ENG_WOOD', title: 'Intro to Fabrication: Wood', availability: 'FALL', teacher: 'Frost', capacity: 14 },
  { courseId: 'ENG_METAL', title: 'Intro Fabrication: Metal', availability: 'SPRING', teacher: 'Frost', capacity: 14 },
  { courseId: 'ENG_MECHA', title: 'Intro to Mechatronics', availability: 'SPRING', teacher: 'Goss', capacity: 16 },
  { courseId: 'ENG_WEAR', title: 'All About Wearables', availability: 'SPRING', teacher: 'Hale', capacity: 16 },
  { courseId: 'ENG_COST', title: 'Film and Stage Costume Making', availability: 'FALL', teacher: 'Hale', capacity: 16 },
  { courseId: 'ENG_MECH', title: 'Mechanical Engineering', availability: 'FALL', teacher: 'Goss', capacity: 16 },
  { courseId: 'CREWRITE', title: 'Creative Writing', availability: 'BOTH', teacher: 'Ives', capacity: 20 },
  { courseId: 'IRISHLIT', title: 'Irish Literature', availability: 'FALL', teacher: 'Ives', capacity: 20 },
  { courseId: 'MONSTROS', title: 'Monstrosity', availability: 'FALL', teacher: 'Jain', capacity: 20 },
  { courseId: 'SHAKES', title: 'Shakespeare Ever After', availability: 'SPRING', teacher: 'Jain', capacity: 20 },
  { courseId: 'WOMENLIT', title: 'Women in Literature', availability: 'SPRING', teacher: 'Ives', capacity: 20 },
  { courseId: 'EXISTEN', title: 'Existentialism', availability: 'FALL', teacher: 'Klein', capacity: 22 },
  { courseId: 'INTLREL', title: 'International Relations', availability: 'SPRING', teacher: 'Klein', capacity: 22 },
  { courseId: 'PSYCH_I', title: 'Intro to Psychology', availability: 'FALL', teacher: 'Lund', capacity: 24 },
  { courseId: 'PSYCH_MEM', title: 'Psychology and Memory', availability: 'SPRING', teacher: 'Lund', capacity: 24 },
  { courseId: 'DEBATE', title: 'Intro to Speech and Debate', availability: 'BOTH', teacher: 'Mora', capacity: 22 },
  { courseId: 'GENDER', title: 'Gender and Sexuality', availability: 'FALL', teacher: 'Mora', capacity: 22 },
  { courseId: 'MATHMOD', title: 'Mathematical Modeling', availability: 'FALL', teacher: 'Novak', capacity: 20 },
  { courseId: 'NUMTHEO', title: 'Number Theory', availability: 'SPRING', teacher: 'Novak', capacity: 20 },
  { courseId: 'SCI_IMMU', title: 'Immunology', availability: 'BOTH', teacher: 'Park', capacity: 20 },
  { courseId: 'SCI_MARINE', title: 'Marine Environments', availability: 'SPRING', teacher: 'Park', capacity: 20 },
  { courseId: 'SCI_CANCER', title: 'Mechanisms of Cancer', availability: 'FALL', teacher: 'Quinn', capacity: 20 },
  { courseId: 'SCI_NEURO', title: 'Sensory Neuroscience', availability: 'SPRING', teacher: 'Quinn', capacity: 20 },
];

function buildElectiveSections(): ElectiveSection[] {
  const out: ElectiveSection[] = [];
  for (const e of ELECTIVE_DEFS) {
    const semesters: Semester[] = e.availability === 'BOTH' ? ['FALL', 'SPRING'] : [e.availability];
    for (const sem of semesters) {
      out.push({
        courseId: e.courseId,
        sectionId: `${e.courseId}-${sem}`,
        title: e.title,
        semester: sem,
        // Unique teacher per course so no teacher is double-booked within a
        // semester. This keeps every grade feasible — grade 9 has a single
        // elective slot, so all its sections share one period and any repeated
        // teacher would be an impossible conflict. (The `teacher` field on
        // ELECTIVE_DEFS is kept for reference but not used for scheduling.)
        teacher: `${e.courseId} · ${e.teacher}`,
        capacity: e.capacity,
      });
    }
  }
  return out;
}

function expandFixed(block: Extract<BlockCol, { kind: 'fixed' }>): RequiredSection[] {
  const sections = block.sections ?? 4;
  const capacity = block.capacity ?? 30;
  const out: RequiredSection[] = [];
  for (let i = 0; i < sections; i++) {
    const letter = String.fromCharCode(65 + i);
    out.push({
      courseId: block.courseId,
      sectionId: `${block.courseId}-${letter}`,
      title: block.title,
      period: block.period,
      teacher: `${block.courseId}-T${i + 1}`,
      capacity,
    });
  }
  return out;
}

/** Build the solver catalog for a grade from its block layout + shared electives. */
export function catalogForGrade(grade: number): Catalog {
  const blocks = GRADE_BLOCKS[grade];
  if (!blocks) throw new Error(`No block layout for grade ${grade}`);

  const periods = blocks.map((b) => b.period);
  const electivePeriods = blocks.filter((b) => b.kind === 'elective').map((b) => b.period);
  const requiredSections: RequiredSection[] = [];

  for (const block of blocks) {
    if (block.kind === 'fixed') {
      requiredSections.push(...expandFixed(block));
    } else if (block.kind === 'leveled') {
      const capacity = block.capacity ?? 40;
      for (const level of block.levels) {
        requiredSections.push({
          courseId: level.courseId,
          sectionId: level.courseId,
          title: level.title,
          period: block.period,
          teacher: `${level.courseId}-T`,
          capacity,
          levelGroup: block.levelGroup,
        });
      }
    }
  }

  return {
    grade,
    periods,
    electivePeriods,
    requiredSections,
    electiveSections: buildElectiveSections(),
    electivesPerSemester: electivePeriods.length,
  };
}
