// Runs the CP-SAT solve off the main thread so the UI stays responsive.
import { solve, type SolveOptions } from './model/solver';
import type { ProblemInput, SolveResult } from './model/types';

interface SolveRequest {
  type: 'solve';
  input: ProblemInput;
  options: Omit<SolveOptions, 'onProgress'>;
}

type WorkerOut =
  | { type: 'progress'; message: string }
  | { type: 'done'; result: SolveResult }
  | { type: 'error'; message: string };

self.onmessage = async (ev: MessageEvent<SolveRequest>) => {
  const msg = ev.data;
  if (msg.type !== 'solve') return;
  const post = (m: WorkerOut) => (self as unknown as Worker).postMessage(m);
  try {
    const result = await solve(msg.input, {
      ...msg.options,
      onProgress: (message) => post({ type: 'progress', message }),
    });
    post({ type: 'done', result });
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
