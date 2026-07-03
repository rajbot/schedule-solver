import { defineConfig } from 'vite';

// GitHub Pages serves the site under /<repo>/, so assets must be requested
// with that prefix. Overridable via BASE_PATH for local builds / other hosts.
const base = process.env.BASE_PATH ?? '/schedule-solver/';

export default defineConfig({
  base,
  optimizeDeps: {
    // protobufjs is CommonJS and must be pre-bundled; or-tools-wasm must NOT
    // be, so Vite handles its worker + .wasm URLs through the asset pipeline.
    include: ['protobufjs'],
    exclude: ['or-tools-wasm'],
  },
  worker: {
    format: 'es',
  },
  // or-tools-wasm uses WebAssembly threads, which browsers only permit on
  // cross-origin-isolated pages. These headers enable that for `vite dev` and
  // `vite preview`. GitHub Pages can't set headers, so production relies on the
  // coi-serviceworker shim loaded in index.html.
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  preview: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
});
