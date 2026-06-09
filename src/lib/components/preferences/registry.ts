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

/**
 * BackendDraft owns the JAR paths (one per backend flavor).
 * The JAR picker is shown inline next to each backend option.
 */
type BackendDraft    = { flavor: string; jarPaths: Record<string, string> };
type ConnectionDraft = {
    mode: 'local-stdin' | 'local-tcp' | 'tcp';
    host: string;       // external-TCP host
    tcpPort: number;    // external-TCP port
    localPort: number;  // local-TCP server port
};
type FontsDraft      = { fonts: Preferences['fonts'] };

// ── Helpers for ConnectionDraft ↔ ConnectionConfig ────────────────────────

function configToDraft(c: ConnectionConfig): ConnectionDraft {
    if (c.type === 'tcp')
        return { mode: 'tcp',        host: c.host, tcpPort: c.port, localPort: 6789 };
    if (c.type === 'local-tcp')
        return { mode: 'local-tcp',  host: 'localhost', tcpPort: 6789, localPort: c.port };
    return     { mode: 'local-stdin', host: 'localhost', tcpPort: 6789, localPort: 6789 };
}

function draftToConfig(d: ConnectionDraft): ConnectionConfig {
    if (d.mode === 'tcp')
        return { type: 'tcp',        host: d.host.trim() || 'localhost', port: Number(d.tcpPort) || 6789 };
    if (d.mode === 'local-tcp')
        return { type: 'local-tcp',  port: Number(d.localPort) || 6789 };
    return     { type: 'local-stdin' };
}

// ── Registry ──────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const PREF_SECTIONS: PrefSectionDef[] = [
    {
        id: 'backend',
        label: 'Backend',
        icon: '◈',
        component: BackendSection as Component<{ draft: any }>,
        createDraft:  (p): BackendDraft => ({
            flavor: p.flavor,
            jarPaths: { ...(p.jarPaths ?? {}) },
        }),
        applyDraft: (d: BackendDraft, p) => ({
            ...p,
            flavor: d.flavor,
            jarPaths: { ...(p.jarPaths ?? {}), ...d.jarPaths },
        }),
    },
    {
        id: 'connection',
        label: 'Connection',
        icon: '⇌',
        component: ConnectionSection as Component<{ draft: any }>,
        createDraft:  (p): ConnectionDraft  => configToDraft(p.connection),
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
