import type { Component } from "svelte";
import type { AppState } from "$lib/core/AppState.svelte.ts";

/**
 * A pane in the main workspace (rendered left-to-right with drag handles
 * in between). Panes are auto-discovered from `src/lib/panes/defs/*.ts`;
 * see registry.ts.
 */
export type PaneDef = {
    /** Unique id. Also keys the per-pane font override in preferences. */
    id: string;
    /** Human-readable name (shown e.g. in the Fonts preference pane). */
    label: string;
    /** Left-to-right position; lower = further left. */
    order: number;
    /** Initial flex weight relative to the other panes. */
    defaultFlex: number;
    /** Minimum width in px while resizing. */
    minWidth: number;
    /**
     * 'panel' (default) wraps the component in the standard Panel chrome
     * (background, border, padding). 'bare' renders the component as-is —
     * use this when the pane draws its own chrome (e.g. tabbed panes).
     */
    chrome?: "panel" | "bare";
    /** The pane content. Receives the shared AppState. */
    component: Component<{ appState: AppState }>;
};
