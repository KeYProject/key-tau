/**
 * Pane registry — auto-discovers every file in ./defs/.
 *
 * To add a new workspace pane:
 *   1. Create the pane component (a Svelte component taking `{ appState }`).
 *   2. Create src/lib/panes/defs/my-pane.ts that exports:
 *        export const pane: PaneDef = { id, label, order, defaultFlex, minWidth, component }
 *   No other file needs to change. The pane automatically appears in the
 *   workspace and in the Fonts preference pane.
 */
import type { PaneDef } from "./types";
export type { PaneDef } from "./types";

const modules = import.meta.glob<{ pane: PaneDef }>("./defs/*.ts", { eager: true });

export const PANES: PaneDef[] = Object.values(modules)
    .map((m) => m.pane)
    .filter((p): p is PaneDef => p != null)
    .sort((a, b) => a.order - b.order);
