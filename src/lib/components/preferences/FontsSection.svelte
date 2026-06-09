<script lang="ts">
    import { FONT_FAMILIES, type Preferences } from '$lib/preferences';

    type Draft = { fonts: Preferences['fonts'] };
    let { draft }: { draft: Draft } = $props();

    const PANES = [
        { key: 'tree'    as const, label: 'Proof Tree' },
        { key: 'sequent' as const, label: 'Sequent'    },
        { key: 'goals'   as const, label: 'Goals'      },
    ];
</script>

<h3 class="section-label">Global Font</h3>
<p class="hint">Applies to all panes unless a pane has its own override.</p>

<div class="row">
    <div class="field wide">
        <label for="gf-fam">Family</label>
        <select id="gf-fam" class="input" bind:value={draft.fonts.global.family}>
            {#each FONT_FAMILIES as f}
                <option value={f.value}>{f.label}</option>
            {/each}
        </select>
    </div>
    <div class="field narrow">
        <label for="gf-sz">Size (px)</label>
        <input
            id="gf-sz" type="number" class="input"
            bind:value={draft.fonts.global.size} min="8" max="32" step="1"
        />
    </div>
</div>

<h3 class="section-label" style="margin-top: 20px;">Per-pane Overrides</h3>
<p class="hint">Enable a pane to use a different font from the global setting.</p>

<div class="pane-list">
    {#each PANES as { key, label }}
        {@const pf = draft.fonts[key]}
        <div class="pane-card" class:on={pf.useOverride}>
            <label class="check-row">
                <input type="checkbox" bind:checked={pf.useOverride} />
                <span class="pane-name">{label}</span>
                {#if !pf.useOverride}
                    <span class="using-global">using global</span>
                {/if}
            </label>
            <div class="row" class:dim={!pf.useOverride}>
                <div class="field wide">
                    <select class="input" bind:value={pf.font.family} disabled={!pf.useOverride}>
                        {#each FONT_FAMILIES as f}
                            <option value={f.value}>{f.label}</option>
                        {/each}
                    </select>
                </div>
                <div class="field narrow">
                    <input
                        type="number" class="input"
                        bind:value={pf.font.size} min="8" max="32" step="1"
                        disabled={!pf.useOverride}
                    />
                </div>
            </div>
        </div>
    {/each}
</div>

<style>
    /* Fonts-section-specific styles. Shared utilities (.section-label, .hint,
       .options, .row, .field, .input) are provided as :global rules by
       PreferencesDialog so they are available to all sections. */

    .pane-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .pane-card {
        border: 1px solid var(--c-border);
        border-radius: 6px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        transition: border-color 80ms;
    }

    .pane-card.on { border-color: var(--c-border-hover, var(--c-active-outline)); }

    .check-row {
        display: flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
    }

    .check-row input[type="checkbox"] {
        flex-shrink: 0;
        accent-color: var(--c-active-outline);
    }

    .pane-name { font-size: 13px; font-weight: 500; }

    .using-global {
        font-size: 11px;
        opacity: 0.4;
        font-style: italic;
        margin-left: 2px;
    }

    .dim { opacity: 0.4; }
</style>
