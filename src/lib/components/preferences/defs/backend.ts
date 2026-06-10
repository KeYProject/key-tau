import type { Component } from 'svelte';
import type { PrefSectionDef } from '../registry';
import BackendSection from '../BackendSection.svelte';

/**
 * BackendDraft owns the JAR paths (one per backend flavor).
 * The JAR picker is shown inline next to each backend option.
 */
type BackendDraft = { flavor: string; jarPaths: Record<string, string> };

export const section: PrefSectionDef = {
    id: 'backend',
    label: 'Backend',
    icon: '◈',
    order: 10,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    component: BackendSection as Component<{ draft: any }>,
    createDraft: (p): BackendDraft => ({
        flavor: p.flavor,
        jarPaths: { ...(p.jarPaths ?? {}) },
    }),
    applyDraft: (d: BackendDraft, p) => ({
        ...p,
        flavor: d.flavor,
        jarPaths: { ...(p.jarPaths ?? {}), ...d.jarPaths },
    }),
};
