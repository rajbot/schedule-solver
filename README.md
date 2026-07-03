# Schedule Solver

An in-browser tool that assigns students to electives **and** lays out the
elective timetable, maximizing how well students' ranked preferences are met
while respecting section capacities, schedule clashes, and a no-repeat rule.

Everything runs **client-side in the browser** — the constraint solver (Google
OR-Tools CP-SAT) is compiled to WebAssembly, so there's no backend to host.
School administrators open the page, upload a preferences CSV, and download the
resulting timetable and per-student assignments. It's designed to be run once a
year.

## The problem it solves

Modeled on a 10th-grade schedule (8 periods/day, two semesters):

- **6 required full-year courses** (English, SEL, History, Math, Language,
  Biology) are **locked to fixed periods** (P1–P6). Math and Language are
  "stage not age" — leveled, with each student pre-placed into one level.
- The **2 remaining periods** (P7, P8) are **elective slots**. Each student
  takes **2 electives per semester**.
- Students **rank up to 12 electives per semester**.
- **No-repeat rule:** a student can't take the same elective in both semesters.
- Most electives run both semesters; some are fall- or spring-only.

The solver decides, jointly:

1. **Which elective slot each elective section meets in** (the timetable), and
2. **Which students go into which electives** (the assignment),

to maximize total ranked satisfaction. Preferences shape both: the timetable is
arranged so students can actually take the electives they want without clashes,
and among feasible placements the best-ranked ones win.

## How the model works (CP-SAT)

See [`src/model/solver.ts`](src/model/solver.ts). In brief:

| Variable | Meaning |
| --- | --- |
| `meets[section, period]` | elective section meets in this elective slot (0/1) |
| `assign[student, section]` | student is placed in this elective section (0/1) |
| `y[student, section, period]` | helper: `assign AND meets` — used for clash detection |

**Objective:** maximize `Σ rankReward(rank) · assign[s, sec]`, where the reward
falls off quadratically with rank (a 1st choice is worth far more than a 5th).
This is the fairness lever — it avoids handing a few students great schedules
while others get their worst picks.

**Constraints:**

- Each elective section meets in exactly one slot.
- A teacher can't run two elective sections in the same slot.
- Each student takes exactly `electivesPerSemester` electives per semester.
- Section capacities are respected.
- A student's electives land in **distinct** slots (no self-clash) — enforced
  via the reified-AND `y` helper.
- No-repeat: at most one semester per elective course per student.

Required courses sit at locked periods disjoint from the elective slots, so
their placement (balancing students across multi-teacher sections) is a simple
independent step, not part of the optimization.

Typical performance: ~120 students solves to a high-quality feasible solution in
under 30 seconds in-browser, with the vast majority of students getting a top-2
choice each semester. (Proving strict optimality can take longer, but the
feasible solutions found early are within a few percent of the maximum.)

## Input / output format

**Preferences CSV** (upload). One row per student:

```
student_id, name, math_level, lang_level, fall_1..fall_12, spring_1..spring_12
```

Ranking cells hold elective **course IDs** (see the catalog in
[`src/model/sampleData.ts`](src/model/sampleData.ts)), most-preferred first.
Use the in-app **Download CSV template** button to get a correctly-shaped file
pre-filled with the sample students.

**Outputs** (download):

- `elective_timetable.csv` — which slot each elective section meets in.
- `student_assignments.csv` — each student's full 8-period schedule per
  semester.

## Development

```sh
npm install
npm run dev      # dev server at http://localhost:5173 (with COOP/COEP headers)
npm run build    # typecheck + production build to dist/ + prune unused WASM
npm run preview  # serve the production build locally
```

### Why the COOP/COEP headers matter

OR-Tools' WASM build uses WebAssembly **threads**, which browsers only allow on
[cross-origin-isolated](https://web.dev/coop-coep/) pages. `vite.config.ts` sets
the required `Cross-Origin-Opener-Policy: same-origin` and
`Cross-Origin-Embedder-Policy: require-corp` headers for dev and preview.

**GitHub Pages can't set custom headers**, so production loads
[`coi-serviceworker`](https://github.com/gzuidhof/coi-serviceworker)
(vendored in `public/`) which installs a service worker that adds them. This is
why the app must be loaded over HTTPS (or localhost) and may reload once on
first visit.

## Deployment (GitHub Pages)

Pushing to `main` triggers [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml),
which builds the site and publishes `dist/` to Pages. The build sets
`BASE_PATH` to `/<repo-name>/` so assets resolve correctly under
`https://<user>.github.io/<repo>/`.

To enable: in the repo's **Settings → Pages**, set **Source** to
**GitHub Actions**.

## Notes on the solver dependency

This uses [`or-tools-wasm`](https://www.npmjs.com/package/or-tools-wasm), a
community WebAssembly build of Google OR-Tools. The build prunes every solver
runtime except CP-SAT (see `scripts/prune-dist.mjs`), cutting the deploy from
~150 MB to ~20 MB. The app only downloads the ~7 MB CP-SAT runtime at solve
time.

## License

AGPL-3.0
