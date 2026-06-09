/**
 * Central registry of preference sections.
 *
 * To add a new section:
 *   1. Create a new SvelteComponent in this directory that accepts `{ draft: YourDraftType }`.
 *   2. Add a PrefSectionDef entry to PREF_SECTIONS below.
 *
 * PreferencesDialog.svelte does NOT need to be touched.
 */

import type { Component } from 'svelte';
import type { Preferences } from '$lib/preferences';
import type { ConnectionConfig } from '$lib/api';

import BackendSection    from './BackendSection.svelte';
import ConnectionSection from './ConnectionSection.svelte';
import FontsSection      from './FontsSection.svelte';

// ── Section descriptor ────────────────────────────────────────────────────

export type PrefSectionDef = {
    id: string;
    label: string;
    icon: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    component: Component<{ draft: any }>;
    /** Extract a mutable working copy from the saved preferences. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    createDraft(prefs: Preferences): any;
    /** Merge the (possibly mutated) draft back into a full Preferences object. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    applyDraft(draft: any, prefs: Preferences): Preferences;
};

// ── Per-section draft shapes ──────────────────────────────────────────────

type BackendDraft    = { flavor: string };
type ConnectionDraft = { type: 'local' | 'tcp'; host: string; port: number };
type FontsDraft      = { fonts: Preferences['fonts'] };

// ── Helpers for ConnectionDraft ↔ ConnectionConfig ────────────────────────

function configToDraft(c: ConnectionConfig): ConnectionDraft {
    return c.type === 'tcp'
        ? { type: 'tcp', host: c.host, port: c.port }
        : { type: 'local', host: 'localhost', port: 6789 };
}

function draftToConfig(d: ConnectionDraft): ConnectionConfig {
    return d.type === 'tcp'
        ? { type: 'tcp', host: d.host.trim() || 'localhost', port: Number(d.port) || 6789 }
        : { type: 'local' };
}

// ── Registry ──────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const PREF_SECTIONS: PrefSectionDef[] = [
    {
        id: 'backend',
        label: 'Backend',
        icon: '◈',
        component: BackendSection as Component<{ draft: any }>,
        createDraft:  (p): BackendDraft => ({ flavor: p.flavor }),
        applyDraft:   (d: BackendDraft, p) => ({ ...p, flavor: d.flavor }),
    },
    {
        id: 'connection',
        label: 'Connection',
        icon: '⇌',
        component: ConnectionSection as Component<{ draft: any }>,
        createDraft:  (p): ConnectionDraft => configToDraft(p.connection),
        applyDraft:   (d: ConnectionDraft, p) => ({ ...p, connection: draftToConfig(d) }),
    },
    {
        id: 'fonts',
        label: 'Fonts',
        icon: 'Aa',
        component: FontsSection as Component<{ draft: any }>,
        createDraft:  (p): FontsDraft => ({ fonts: structuredClone(p.fonts) }),
        applyDraft:   (d: FontsDraft, p) => ({ ...p, fonts: d.fonts }),
    },
];
