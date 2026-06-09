/**
 * Backend registry — auto-discovers every file in ./defs/.
 *
 * To add a new backend:
 *   Create src/lib/backends/defs/my-backend.ts that exports:
 *     export const backend: BackendDef = { id, label, description, capabilities }
 *   No other file needs to change.
 */

import type { BackendDef } from './types';
export type { BackendDef, BackendCapabilities } from './types';

/**
 * Semantic alias kept for compatibility with existing code.
 * Now an open string rather than a closed union.
 */
export type BackendFlavor = string;

// Vite eagerly imports every definition file and we collect the `backend` export.
const modules = import.meta.glob<{ backend: BackendDef }>('./defs/*.ts', { eager: true });

export const BACKENDS: BackendDef[] = Object.values(modules)
    .map((m) => m.backend)
    .filter((b): b is BackendDef => b != null)
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

/** Look up a backend by id, falling back to the first registered backend. */
export function getBackend(id: string): BackendDef {
    return BACKENDS.find((b) => b.id === id) ?? BACKENDS[0];
}
