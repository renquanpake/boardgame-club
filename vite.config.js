// Single source of truth is vite.config.ts — Vite resolves .js before .ts,
// so this shim re-exports instead of duplicating the config.
export { default } from './vite.config.ts'