import type { Component } from 'svelte';
import { DEFAULT_PANE_FONT, type Preferences } from '$lib/core/preferences';
import { PANES } from '$lib/panes/registry';
import type { PrefSectionDef } from '../registry';
import FontsSection from '../FontsSection.svelte';

type FontsDraft = { fonts: Preferences['fonts'] };

export const section: PrefSectionDef = {
    id: 'fonts',
    label: 'Fonts',
    icon: 'Aa',
    order: 30,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    component: FontsSection as Component<{ draft: any }>,
    createDraft: (p): FontsDraft => {
        const fonts = structuredClone(p.fonts);
        // Ensure every registered pane has an (off-by-default) override slot.
        for (const pane of PANES) {
            fonts.panes[pane.id] ??= structuredClone(DEFAULT_PANE_FONT);
        }
        return { fonts };
    },
    applyDraft: (d: FontsDraft, p) => ({ ...p, fonts: d.fonts }),
};
