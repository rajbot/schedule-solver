import type { Catalog, ProblemInput, RequiredSection, ElectiveSection, Student, Semester } from './types';

// Sample data modeled on Nueva Upper School's 2026–2027 catalog, 10th grade.
//
// 10th grade day = 8 periods. Six are locked to full-year required courses
// (P1–P6); the remaining two (P7, P8) are the elective slots each semester.
// Math and Language are "stage not age" — several levels, student pre-placed
// into one. Elective course titles and their semester availability are taken
// from the real catalog.

const ELECTIVE_PERIODS = ['P7', 'P8'];

// --- Required full-year courses, locked to periods P1..P6 ---
// English 10, SEL 10, History 10, Biology: everyone takes these (multi-section
// where noted). Math + Language: leveled, student placed into one course.
const requiredSections: RequiredSection[] = [
  // English 10 — 3 sections, all at P1 (a student takes one; sections give capacity + teacher spread)
  { courseId: 'ENG10', sectionId: 'ENG10-A', title: 'English 10', period: 'P1', teacher: 'Adams', capacity: 24 },
  { courseId: 'ENG10', sectionId: 'ENG10-B', title: 'English 10', period: 'P1', teacher: 'Brooks', capacity: 24 },
  { courseId: 'ENG10', sectionId: 'ENG10-C', title: 'English 10', period: 'P1', teacher: 'Cole', capacity: 24 },
  // SEL 10 — 1x/week, treat as a P2 block
  { courseId: 'SEL10', sectionId: 'SEL10-A', title: 'SEL 10', period: 'P2', teacher: 'Diaz', capacity: 36 },
  { courseId: 'SEL10', sectionId: 'SEL10-B', title: 'SEL 10', period: 'P2', teacher: 'Evans', capacity: 36 },
  // History 10 — 3 sections at P3
  { courseId: 'HIST10', sectionId: 'HIST10-A', title: 'History 10', period: 'P3', teacher: 'Ford', capacity: 24 },
  { courseId: 'HIST10', sectionId: 'HIST10-B', title: 'History 10', period: 'P3', teacher: 'Gray', capacity: 24 },
  { courseId: 'HIST10', sectionId: 'HIST10-C', title: 'History 10', period: 'P3', teacher: 'Hill', capacity: 24 },
  // Biology — 3 sections at P6
  { courseId: 'BIO', sectionId: 'BIO-A', title: 'Biology', period: 'P6', teacher: 'Ito', capacity: 24 },
  { courseId: 'BIO', sectionId: 'BIO-B', title: 'Biology', period: 'P6', teacher: 'Jones', capacity: 24 },
  { courseId: 'BIO', sectionId: 'BIO-C', title: 'Biology', period: 'P6', teacher: 'Kim', capacity: 24 },

  // Math (leveled) — locked to P4. Student placed into exactly one level.
  { courseId: 'MATH2A', sectionId: 'MATH2A', title: 'Math 2 · Core', period: 'P4', teacher: 'Lee', capacity: 28, levelGroup: 'MATH' },
  { courseId: 'MATH2B', sectionId: 'MATH2B', title: 'Math 2 · Accelerated', period: 'P4', teacher: 'Moore', capacity: 28, levelGroup: 'MATH' },
  { courseId: 'MATH3', sectionId: 'MATH3', title: 'Math 3', period: 'P4', teacher: 'Nash', capacity: 28, levelGroup: 'MATH' },

  // Language (leveled) — locked to P5. Student placed into exactly one.
  { courseId: 'SPAN2', sectionId: 'SPAN2', title: 'Spanish 2', period: 'P5', teacher: 'Ortiz', capacity: 26, levelGroup: 'LANG' },
  { courseId: 'MAND2', sectionId: 'MAND2', title: 'Mandarin 2', period: 'P5', teacher: 'Pan', capacity: 26, levelGroup: 'LANG' },
  { courseId: 'FREN2', sectionId: 'FREN2', title: 'French 2', period: 'P5', teacher: 'Rossi', capacity: 26, levelGroup: 'LANG' },
];

// --- Elective catalog (real titles + availability from the catalog) ---
// availability: 'BOTH' means offered both semesters (subject to no-repeat).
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
    const semesters: Semester[] =
      e.availability === 'BOTH' ? ['FALL', 'SPRING'] : [e.availability];
    for (const sem of semesters) {
      out.push({
        courseId: e.courseId,
        sectionId: `${e.courseId}-${sem}`,
        title: e.title,
        semester: sem,
        teacher: e.teacher,
        capacity: e.capacity,
      });
    }
  }
  return out;
}

export function sampleCatalog(): Catalog {
  return {
    grade: 10,
    periods: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'],
    electivePeriods: ELECTIVE_PERIODS,
    requiredSections,
    electiveSections: buildElectiveSections(),
    electivesPerSemester: 2,
  };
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

const MATH_LEVELS = ['MATH2A', 'MATH2B', 'MATH3'];
const LANG_LEVELS = ['SPAN2', 'MAND2', 'FREN2'];

/** Generate N sample students with realistic per-semester rankings (up to 12). */
export function sampleStudents(n = 60): Student[] {
  const rng = makeRng(42);
  const defs = ELECTIVE_DEFS;
  const fallCourses = defs.filter((e) => e.availability !== 'SPRING').map((e) => e.courseId);
  const springCourses = defs.filter((e) => e.availability !== 'FALL').map((e) => e.courseId);

  const students: Student[] = [];
  for (let i = 0; i < n; i++) {
    const id = `S${String(i + 1).padStart(3, '0')}`;
    const math = MATH_LEVELS[Math.floor(rng() * MATH_LEVELS.length)];
    const lang = LANG_LEVELS[Math.floor(rng() * LANG_LEVELS.length)];
    const fallRank = shuffle(fallCourses, rng).slice(0, 12);
    const springRank = shuffle(springCourses, rng).slice(0, 12);
    students.push({
      id,
      name: `Student ${i + 1}`,
      levels: { MATH: math, LANG: lang },
      rankings: { FALL: fallRank, SPRING: springRank },
    });
  }
  return students;
}

export function sampleProblem(numStudents = 60): ProblemInput {
  return { catalog: sampleCatalog(), students: sampleStudents(numStudents) };
}
