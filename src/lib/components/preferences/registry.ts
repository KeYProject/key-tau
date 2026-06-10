/**
 * Preference-section registry — auto-discovers every file in ./defs/.
 *
 * To add a new section:
 *   1. Create a Svelte component in this directory that accepts `{ draft }`.
 *   2. Create ./defs/my-section.ts that exports:
 *        export const section: PrefSectionDef = { id, label, icon, order,
 *            component, createDraft, applyDraft }
 *   No other file needs to change.
 */

import type { Component } from 'svelte';
import type { Preferences } from '$lib/core/preferences';

// ── Section descriptor ────────────────────────────────────────────────────

export type PrefSectionDef = {
    id: string;
    label: string;
    /** Single character / short string shown in the sidebar. */
    icon: string;
    /** Sidebar position; lower = higher up. */
    order: number;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    component: Component<{ draft: any }>;
    /** Extract a mutable working copy from the saved preferences. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    createDraft(prefs: Preferences): any;
    /** Merge the (possibly mutated) draft back into a full Preferences object. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    applyDraft(draft: any, prefs: Preferences): Preferences;
};

// ── Registry ──────────────────────────────────────────────────────────────

const modules = import.meta.glob<{ section: PrefSectionDef }>('./defs/*.ts', { eager: true });

export const PREF_SECTIONS: PrefSectionDef[] = Object.values(modules)
    .map((m) => m.section)
    .filter((s): s is PrefSectionDef => s != null)
    .sort((a, b) => a.order - b.order);
