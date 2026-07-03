// Post-build: drop WASM runtimes we never load. The app only uses CP-SAT, but
// Vite emits every or-tools-wasm runtime as an asset because they're referenced
// via static `new URL(...)` in the loader's asset map. Only CP-SAT is fetched
// at runtime, so the rest are safe to delete — this cuts the deploy from
// ~150MB to ~10MB. If you ever call another solver (MPSolver, MathOpt, …), add
// its runtime prefix to KEEP.
import { readdirSync, statSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const ASSETS = 'dist/assets';
const KEEP = ['cp_sat_runtime']; // matches cp_sat_runtime(.js/.wasm) + _asyncify variants
const RUNTIME_RE = /_runtime(_asyncify)?(-[\w-]+)?\.(wasm|js)$/;

let freed = 0;
let removed = 0;
for (const name of readdirSync(ASSETS)) {
  if (!RUNTIME_RE.test(name)) continue;
  if (KEEP.some((k) => name.startsWith(k))) continue;
  const p = join(ASSETS, name);
  freed += statSync(p).size;
  rmSync(p);
  removed++;
}
console.log(`prune-dist: removed ${removed} unused runtime files, freed ${(freed / 1048576).toFixed(1)} MB`);
