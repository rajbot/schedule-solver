import './styles.css';
import { sampleProblem } from './model/sampleData';
import { GRADES, GRADE_BLOCKS, gradeLabel, type BlockCol } from './model/grades';
import {
  parsePreferencesCsv,
  preferencesTemplate,
  timetableCsv,
  assignmentsCsv,
} from './io/csv';
import type { ProblemInput, SolveResult, Semester } from './model/types';
import { SEMESTERS } from './model/types';
import type { SolveOptions } from './model/solver';

// The admin first picks a grade (which sets the block layout + catalog), then
// uploads a preferences CSV. Students default to the sample set until a CSV is
// loaded. Switching grades rebuilds the catalog and resets to sample data.
let grade = 10;
let problem: ProblemInput = sampleProblem(undefined, grade);
let lastResult: SolveResult | null = null;
let worker: Worker | null = null;

const app = document.getElementById('app')!;

function render() {
  app.innerHTML = `
    <header>
      <h1>Schedule Solver</h1>
      <p>An in-browser tool that assigns students to electives and lays out the elective timetable, maximizing how well students' ranked preferences are met while respecting section capacities, schedule clashes, and a no-repeat rule.</p>
      <p>Everything runs client-side in the browser — the constraint solver (Google OR-Tools CP-SAT) is compiled to WebAssembly, so there's no backend to host. School administrators open the page, upload a preferences CSV, and download the resulting timetable and per-student assignments. It's designed to be run once a year.</p>
      <p><a href="https://github.com/rajbot/schedule-solver" target="_blank" rel="noopener">View the open-source repository on GitHub →</a></p>
    </header>

    <section class="panel">
      <h2><span class="step-num">1</span> Grade</h2>
      <p class="muted">Choose the grade to schedule. This sets the daily blocks and course catalog for that grade.</p>
      <div class="tabs" id="gradeTabs">
        ${GRADES.map((g) => `<button data-grade="${g}" class="${g === grade ? 'active' : ''}">${gradeLabel(g)}</button>`).join('')}
      </div>
      <div id="blockGrid">${blockGridHtml(grade)}</div>
    </section>

    <section class="panel">
      <h2><span class="step-num">2</span> Student preferences</h2>
      <p class="muted">Upload a preferences CSV, or use the built-in sample of ${problem.students.length} students to try it out.</p>
      <div class="row">
        <div id="drop" class="file-drop" style="flex:1; min-width:280px;">
          Drop preferences CSV here, or click to choose a file
          <input id="file" type="file" accept=".csv,text/csv" class="hidden" />
          <div id="fileStatus" class="file-status"></div>
        </div>
      </div>
      <div class="row" style="margin-top:12px;">
        <button id="dlTemplate" class="secondary">Download CSV template</button>
        <button id="useSample" class="ghost">Reset to sample data</button>
        <span class="spacer"></span>
        <span class="muted mono" id="catalogSummary"></span>
      </div>
      <div id="warnings"></div>
    </section>

    <section class="panel">
      <h2><span class="step-num">3</span> Solve</h2>
      <div class="row">
        <label>Time limit (s) <input id="timeLimit" type="number" min="5" max="300" value="30" style="width:70px;" /></label>
        <label>Workers <input id="workers" type="number" min="1" max="16" value="4" style="width:60px;" /></label>
        <span class="spacer"></span>
        <button id="solveBtn">Solve schedule</button>
      </div>
      <div id="solveStatus" style="margin-top:12px;"></div>
      <progress id="progress" class="hidden"></progress>
      <div id="log" class="log hidden"></div>
    </section>

    <section id="results" class="panel hidden">
      <h2><span class="step-num">4</span> Results</h2>
      <div id="resultBody"></div>
    </section>
  `;

  wireGradeTabs();
  wireStep1();
  wireStep2();
  updateCatalogSummary();
}

// Renders the grade's daily block layout as a grid (Fall row / Spring row),
// mirroring the school's "blocks by grade" chart. Fixed courses span both
// semesters; elective slots show their per-semester elective labels.
function blockGridHtml(g: number): string {
  const blocks = GRADE_BLOCKS[g] ?? [];
  const cell = (b: BlockCol, sem: Semester): string => {
    if (b.kind === 'fixed') {
      const title = sem === 'SPRING' && b.springTitle ? b.springTitle : b.title;
      const sub = b.subtitle ? `<div class="block-sub">${escapeHtml(b.subtitle)}</div>` : '';
      return `<div class="block-cell fixed">${escapeHtml(title)}${sub}</div>`;
    }
    if (b.kind === 'leveled') {
      const sub = b.subtitle ? `<div class="block-sub">${escapeHtml(b.subtitle)}</div>` : '';
      return `<div class="block-cell fixed">${escapeHtml(b.title)}${sub}</div>`;
    }
    const label = sem === 'FALL' ? b.fallLabel : b.springLabel;
    return `<div class="block-cell elective">${escapeHtml(label)}</div>`;
  };

  // Fixed/leveled cells span both semester rows; electives differ per row.
  const cols = blocks
    .map((b) => {
      if (b.kind === 'elective') {
        return `<div class="block-col">
          <div class="block-period">${blockLabel(b.period)}</div>
          ${cell(b, 'FALL')}${cell(b, 'SPRING')}
        </div>`;
      }
      return `<div class="block-col">
        <div class="block-period">${blockLabel(b.period)}</div>
        <div class="block-span">${cell(b, 'FALL')}</div>
      </div>`;
    })
    .join('');

  return `
    <div class="block-grid">
      <div class="block-col label-col">
        <div class="block-period">&nbsp;</div>
        <div class="block-grade">${gradeLabel(g)}</div>
      </div>
      <div class="block-col sem-col">
        <div class="block-period">&nbsp;</div>
        <div class="block-cell sem">Fall</div>
        <div class="block-cell sem">Spring</div>
      </div>
      ${cols}
    </div>
    <p class="muted" style="margin-top:10px; font-size:0.82rem;">Grey blocks are fixed full-year courses; green blocks are elective slots the solver fills. “Stage not Age” courses are leveled — students are pre-placed.</p>
  `;
}

function wireGradeTabs() {
  const tabs = document.getElementById('gradeTabs');
  if (!tabs) return;
  tabs.querySelectorAll('button').forEach((b) =>
    b.addEventListener('click', () => {
      const g = Number((b as HTMLElement).dataset.grade);
      if (g === grade) return;
      grade = g;
      problem = sampleProblem(undefined, grade);
      lastResult = null;
      render();
    }),
  );
}

function updateCatalogSummary() {
  const el = document.getElementById('catalogSummary');
  if (!el) return;
  const c = problem.catalog;
  el.textContent = `${c.electiveSections.length} elective sections · ${c.electivePeriods.length} elective slots · ${c.electivesPerSemester}/sem`;
}

function wireStep1() {
  const drop = document.getElementById('drop')!;
  const file = document.getElementById('file') as HTMLInputElement;
  const status = document.getElementById('fileStatus')!;

  drop.addEventListener('click', () => file.click());
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('drag');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('drag');
    const f = e.dataTransfer?.files?.[0];
    if (f) loadFile(f, status);
  });
  file.addEventListener('change', () => {
    if (file.files?.[0]) loadFile(file.files[0], status);
  });

  document.getElementById('dlTemplate')!.addEventListener('click', () => {
    download('preferences_template.csv', preferencesTemplate(problem));
  });
  document.getElementById('useSample')!.addEventListener('click', () => {
    problem = sampleProblem(undefined, grade);
    status.textContent = `Using sample data (${problem.students.length} students, ${gradeLabel(grade)}).`;
    document.getElementById('warnings')!.innerHTML = '';
    updateCatalogSummary();
  });
}

async function loadFile(f: File, status: HTMLElement) {
  const text = await f.text();
  const validIds = new Set(problem.catalog.electiveSections.map((s) => s.courseId));
  const { students, warnings } = parsePreferencesCsv(text, validIds);
  if (students.length === 0) {
    status.innerHTML = `<span class="danger">No students parsed from ${escapeHtml(f.name)}.</span>`;
    renderWarnings(warnings);
    return;
  }
  problem = { catalog: problem.catalog, students };
  status.textContent = `Loaded ${students.length} students from ${f.name}.`;
  renderWarnings(warnings);
  updateCatalogSummary();
}

function renderWarnings(warnings: string[]) {
  const el = document.getElementById('warnings')!;
  if (warnings.length === 0) {
    el.innerHTML = '';
    return;
  }
  const shown = warnings.slice(0, 8);
  el.innerHTML = `<div class="warn" style="margin-top:10px; font-size:0.85rem;">
    ⚠ ${warnings.length} warning(s):<br>${shown.map(escapeHtml).join('<br>')}
    ${warnings.length > shown.length ? `<br>…and ${warnings.length - shown.length} more.` : ''}
  </div>`;
}

function wireStep2() {
  document.getElementById('solveBtn')!.addEventListener('click', runSolve);
}

function runSolve() {
  const btn = document.getElementById('solveBtn') as HTMLButtonElement;
  const status = document.getElementById('solveStatus')!;
  const progress = document.getElementById('progress')!;
  const log = document.getElementById('log')!;
  const timeLimit = Number((document.getElementById('timeLimit') as HTMLInputElement).value) || 30;
  const workers = Number((document.getElementById('workers') as HTMLInputElement).value) || 4;

  btn.disabled = true;
  status.innerHTML = `<span class="muted">Solving… (this runs entirely in your browser)</span>`;
  progress.classList.remove('hidden');
  log.classList.remove('hidden');
  log.textContent = '';

  worker?.terminate();
  worker = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });

  const t0 = performance.now();
  worker.onmessage = (ev: MessageEvent) => {
    const msg = ev.data;
    if (msg.type === 'progress') {
      log.textContent += msg.message + '\n';
      log.scrollTop = log.scrollHeight;
    } else if (msg.type === 'done') {
      const secs = ((performance.now() - t0) / 1000).toFixed(1);
      lastResult = msg.result as SolveResult;
      btn.disabled = false;
      progress.classList.add('hidden');
      renderStatus(status, lastResult, secs);
      renderResults(lastResult);
    } else if (msg.type === 'error') {
      btn.disabled = false;
      progress.classList.add('hidden');
      status.innerHTML = `<span class="danger">Solver error: ${escapeHtml(msg.message)}</span>`;
    }
  };

  const options: Omit<SolveOptions, 'onProgress'> = { maxTimeInSeconds: timeLimit, numWorkers: workers };
  worker.postMessage({ type: 'solve', input: problem, options });
}

function renderStatus(el: HTMLElement, result: SolveResult, secs: string) {
  const feasible = result.status === 'OPTIMAL' || result.status === 'FEASIBLE';
  const pill = feasible
    ? `<span class="pill ok">${result.status}</span>`
    : `<span class="pill bad">${result.status}</span>`;
  el.innerHTML = `${pill} <span class="muted">solved in ${secs}s.</span>` +
    (result.status === 'INFEASIBLE'
      ? ` <span class="danger">No valid schedule exists — check capacities vs. demand.</span>`
      : '');
}

// ---- Results rendering ----

let activeTab: 'summary' | 'timetable' | 'students' = 'summary';

function renderResults(result: SolveResult) {
  const section = document.getElementById('results')!;
  const body = document.getElementById('resultBody')!;
  if (result.status !== 'OPTIMAL' && result.status !== 'FEASIBLE') {
    section.classList.remove('hidden');
    body.innerHTML = `<p class="muted">No assignment produced.</p>`;
    return;
  }
  section.classList.remove('hidden');
  body.innerHTML = `
    <div class="row" style="margin-bottom:12px;">
      <button id="dlTimetable" class="secondary">⬇ Timetable CSV</button>
      <button id="dlAssignments" class="secondary">⬇ Assignments CSV</button>
    </div>
    <div class="tabs">
      <button data-tab="summary" class="${activeTab === 'summary' ? 'active' : ''}">Summary</button>
      <button data-tab="timetable" class="${activeTab === 'timetable' ? 'active' : ''}">Timetable</button>
      <button data-tab="students" class="${activeTab === 'students' ? 'active' : ''}">Students</button>
    </div>
    <div id="tabBody"></div>
  `;
  document.getElementById('dlTimetable')!.addEventListener('click', () => download('elective_timetable.csv', timetableCsv(result)));
  document.getElementById('dlAssignments')!.addEventListener('click', () => download('student_assignments.csv', assignmentsCsv(result, problem)));
  body.querySelectorAll('.tabs button').forEach((b) =>
    b.addEventListener('click', () => {
      activeTab = (b as HTMLElement).dataset.tab as typeof activeTab;
      renderResults(result);
    }),
  );
  renderTab(result);
}

function renderTab(result: SolveResult) {
  const el = document.getElementById('tabBody')!;
  if (activeTab === 'summary') el.innerHTML = summaryHtml(result);
  else if (activeTab === 'timetable') el.innerHTML = timetableHtml(result);
  else el.innerHTML = studentsHtml(result);
}

function summaryHtml(result: SolveResult): string {
  const s = result.stats;
  const granted = (sem: Semester) => s.rankHistogram[sem].reduce((a, b) => a + b, 0);
  const topN = (sem: Semester, n: number) => s.rankHistogram[sem].slice(0, n).reduce((a, b) => a + b, 0);

  const stats = `
    <div class="stat-grid" style="margin-bottom:16px;">
      <div class="stat"><div class="value">${s.numStudents}</div><div class="label">students</div></div>
      <div class="stat"><div class="value">${result.objectiveValue.toLocaleString()}</div><div class="label">objective (higher = better)</div></div>
      <div class="stat"><div class="value">${s.unmetStudents.length}</div><div class="label">students missing electives</div></div>
      <div class="stat"><div class="value">${pct(topN('FALL', 2) + topN('SPRING', 2), granted('FALL') + granted('SPRING'))}</div><div class="label">granted a top-2 choice</div></div>
    </div>`;

  const hist = SEMESTERS.map((sem) => {
    const h = s.rankHistogram[sem];
    const max = Math.max(1, ...h);
    const rows = h
      .map((n, i) => (n > 0 ? `<div class="bar-row"><span class="k">choice ${i + 1}</span><span class="track"><span class="fill" style="width:${(n / max) * 100}%"></span></span><span class="n">${n}</span></div>` : ''))
      .join('');
    return `<div style="flex:1; min-width:260px;"><strong>${sem}</strong> — electives granted by rank${rows}</div>`;
  }).join('');

  return stats + `<div class="row" style="align-items:flex-start; gap:24px;">${hist}</div>`;
}

function timetableHtml(result: SolveResult): string {
  const periods = problem.catalog.electivePeriods;
  const bySemPeriod = new Map<string, typeof result.electiveTimetable>();
  for (const e of result.electiveTimetable) {
    const key = `${e.semester}|${e.period}`;
    const list = bySemPeriod.get(key) ?? [];
    list.push(e);
    bySemPeriod.set(key, list);
  }
  const cols = SEMESTERS.map((sem) => {
    const blocks = periods
      .map((p) => {
        const items = (bySemPeriod.get(`${sem}|${p}`) ?? []).sort((a, b) => a.title.localeCompare(b.title));
        const lis = items.map((e) => `<tr><td>${escapeHtml(e.title)}</td><td class="muted">${escapeHtml(e.teacher)}</td></tr>`).join('');
        return `<div style="margin-bottom:14px;"><strong>${blockLabel(p)}</strong> <span class="muted">(${items.length} sections)</span><table>${lis}</table></div>`;
      })
      .join('');
    return `<div style="flex:1; min-width:280px;"><h3 style="margin:0 0 8px;">${sem}</h3>${blocks}</div>`;
  }).join('');
  return `<div class="row" style="align-items:flex-start; gap:24px;">${cols}</div>`;
}

function studentsHtml(result: SolveResult): string {
  const rows = result.assignments
    .slice(0, 200)
    .map((a) => {
      const cell = (sem: Semester) =>
        a.schedule[sem]
          .filter((e) => e.kind === 'elective')
          .map((e) => escapeHtml(e.title))
          .join(', ');
      const ranks = (sem: Semester) => a.electiveRanks[sem].join(', ');
      return `<tr>
        <td class="mono">${escapeHtml(a.studentId)}</td>
        <td>${escapeHtml(a.name ?? '')}</td>
        <td>${cell('FALL')} <span class="muted">(#${ranks('FALL')})</span></td>
        <td>${cell('SPRING')} <span class="muted">(#${ranks('SPRING')})</span></td>
      </tr>`;
    })
    .join('');
  const note = result.assignments.length > 200 ? `<p class="muted">Showing first 200 of ${result.assignments.length}. Download the CSV for all.</p>` : '';
  return `${note}<table>
    <thead><tr><th>ID</th><th>Name</th><th>Fall electives (rank)</th><th>Spring electives (rank)</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}

// ---- helpers ----

// Internal period keys are "P1".."P8"; display them as "BLOCK 1".."BLOCK 8".
function blockLabel(period: string): string {
  const m = /^P(\d+)$/.exec(period);
  return m ? `BLOCK ${m[1]}` : period;
}

function pct(num: number, den: number): string {
  if (den === 0) return '—';
  return `${Math.round((num / den) * 100)}%`;
}

function download(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

render();
