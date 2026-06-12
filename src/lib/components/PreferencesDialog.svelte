<script lang="ts">
    import Modal from "$lib/components/Modal.svelte";
    import { preferences, connectionFor } from "$lib/core/preferences";
    import type { ConnectionConfig } from "$lib/core/api";
    import { getBackend } from "$lib/backends/registry";
    import { PREF_SECTIONS } from "./preferences/registry";

    type Props = {
        open: boolean;
        /**
         * Called when the active connection should change (connection edited,
         * JAR changed, or the backend switched). `backendSwitched` lets the
         * caller ask before disconnecting from a live server.
         */
        onApply: (
            config: ConnectionConfig,
            info: { backendSwitched: boolean; backendLabel: string },
        ) => void;
        onClose: () => void;
    };

    let { open, onApply, onClose }: Props = $props();

    // ── Per-section draft state ────────────────────────────────────────────
    // Each section's draft is stored under its id. Sections mutate their slice
    // directly (Svelte 5 deep proxies propagate the changes back here).

    let drafts = $state<Record<string, any>>({});
    let activeId = $state(PREF_SECTIONS[0].id);

    const activeSec = $derived(
        PREF_SECTIONS.find((s) => s.id === activeId) ?? PREF_SECTIONS[0],
    );

    // Re-initialise drafts whenever the dialog opens.
    $effect(() => {
        if (open) {
            const p = $preferences;
            const d: Record<string, any> = {};
            for (const sec of PREF_SECTIONS) {
                d[sec.id] = sec.createDraft(p);
            }
            drafts = d;
            activeId = PREF_SECTIONS[0].id;
        }
    });

    // ── Save ──────────────────────────────────────────────────────────────

    function save() {
        const prev = $preferences;
        // Apply every section's draft in order to build the new preferences.
        let p = prev;
        for (const sec of PREF_SECTIONS) {
            p = sec.applyDraft(drafts[sec.id], p);
        }
        preferences.set(p);

        // Reconnect when the backend switched, its connection changed, or its
        // JAR path changed. Each backend has its own connection settings.
        const backendSwitched = prev.flavor !== p.flavor;
        const prevConn = connectionFor(prev, p.flavor);
        const newConn = connectionFor(p);
        const connChanged = JSON.stringify(prevConn) !== JSON.stringify(newConn);
        const jarChanged =
            (prev.jarPaths?.[p.flavor] ?? "") !== (p.jarPaths?.[p.flavor] ?? "");
        if (backendSwitched || connChanged || jarChanged) {
            onApply(newConn, { backendSwitched, backendLabel: getBackend(p.flavor).label });
        }
        onClose();
    }
</script>

<Modal {open} onclose={onClose} closeOnBackdrop={false}>
    <div class="pref">
        <h2 class="pref-title">Preferences</h2>

        <div class="pref-body">
            <!-- ── Sidebar: one button per registered section ── -->
            <nav class="sidebar">
                {#each PREF_SECTIONS as sec}
                    <button
                        class="tab"
                        class:active={activeId === sec.id}
                        onclick={() => (activeId = sec.id)}
                    >
                        <span class="icon">{sec.icon}</span>
                        {sec.label}
                    </button>
                {/each}
            </nav>

            <!-- ── Content: render the active section component ── -->
            <div class="content">
                {#if drafts[activeId]}
                    {@const C = activeSec.component}
                    <C draft={drafts[activeId]} />
                {/if}
            </div>
        </div>

        <div class="actions">
            <button class="btn-cancel" onclick={onClose}>Cancel</button>
            <button class="btn-save" onclick={save}>Save</button>
        </div>
    </div>
</Modal>

<style>
    .pref {
        width: 560px;
    }

    .pref-title {
        margin: 0 0 14px;
        font-size: 15px;
        font-weight: 600;
        padding-right: 28px; /* room for Modal's × button */
    }

    /* ── Layout ── */
    .pref-body {
        display: flex;
        border: 1px solid var(--c-border);
        border-radius: 8px;
        overflow: hidden;
        /* Fixed height prevents the dialog from resizing when switching sections.
           Content areas scroll internally if needed. */
        height: 360px;
    }

    .sidebar {
        width: 120px;
        flex-shrink: 0;
        background: var(--c-panel-2);
        border-right: 1px solid var(--c-border);
        padding: 8px;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .tab {
        display: flex;
        align-items: center;
        gap: 7px;
        padding: 7px 8px;
        background: transparent;
        border: none;
        border-radius: 5px;
        color: var(--c-text);
        font-size: 13px;
        font-family: inherit;
        cursor: pointer;
        opacity: 0.65;
        width: 100%;
        text-align: left;
    }

    .tab:hover  { opacity: 0.9; background: var(--c-hover-bg); }
    .tab.active { opacity: 1;   background: var(--c-hover-bg); font-weight: 500; }

    .icon {
        display: inline-block;
        width: 18px;
        text-align: center;
    }

    .content {
        flex: 1;
        padding: 16px 20px;
        overflow-y: auto;
    }

    /* ── Shared utility classes injected into section components ─────────────
       Sections use these class names without redefining them.  Adding a new
       class here makes it available to every section automatically.         */

    .content :global(.section-label) {
        margin: 0 0 8px;
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        opacity: 0.45;
    }

    .content :global(.hint) {
        margin: 0 0 12px;
        font-size: 12px;
        opacity: 0.5;
        line-height: 1.4;
    }

    .content :global(.options) {
        display: flex;
        flex-direction: column;
        gap: 7px;
        margin-bottom: 16px;
    }

    .content :global(.option) {
        display: flex;
        align-items: flex-start;
        gap: 9px;
        padding: 9px 11px;
        border: 1px solid var(--c-border);
        border-radius: 6px;
        cursor: pointer;
        transition: background 80ms;
    }

    .content :global(.option:has(input:checked)) {
        border-color: var(--c-active-outline);
        background: rgba(80, 200, 120, 0.06);
    }

    .content :global(.option input[type="radio"]) {
        margin-top: 3px;
        flex-shrink: 0;
        accent-color: var(--c-active-outline);
    }

    .content :global(.opt-body) {
        display: flex;
        flex-direction: column;
        gap: 2px;
        /* Fill the card and allow shrinking: without min-width:0 a long
           unbreakable child (e.g. a JAR filename) inflates the card's
           min-content width and the rows overflow instead of ellipsizing. */
        flex: 1;
        min-width: 0;
    }

    .content :global(.opt-name) { font-size: 13px; font-weight: 500; }
    .content :global(.opt-desc) { font-size: 12px; opacity: 0.5; line-height: 1.35; }

    .content :global(.row) {
        display: flex;
        gap: 10px;
        margin-bottom: 10px;
        align-items: flex-end;
    }

    .content :global(.field) {
        display: flex;
        flex-direction: column;
        gap: 4px;
        flex: 1;
    }

    .content :global(.field.wide)   { flex: 2; }
    .content :global(.field.narrow) { flex: 0 0 80px; }

    .content :global(.field > label) {
        font-size: 11px;
        opacity: 0.55;
        font-weight: 500;
    }

    .content :global(.input) {
        padding: 5px 8px;
        background: var(--c-hover-bg);
        border: 1px solid var(--c-border);
        border-radius: 5px;
        color: var(--c-text);
        font-family: inherit;
        font-size: 13px;
        width: 100%;
        box-sizing: border-box;
    }

    .content :global(.input:focus)    { outline: none; border-color: var(--c-active-outline); }
    .content :global(.input:disabled) { opacity: 0.35; cursor: not-allowed; }

    /* ── Footer ── */
    .actions {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 14px;
        padding-top: 12px;
        border-top: 1px solid var(--c-border);
    }

    .btn-cancel,
    .btn-save {
        padding: 6px 18px;
        border-radius: 5px;
        font-size: 13px;
        cursor: pointer;
        font-family: inherit;
    }

    .btn-cancel {
        background: transparent;
        border: 1px solid var(--c-border);
        color: var(--c-text);
    }

    .btn-cancel:hover { background: var(--c-hover-bg); }

    .btn-save {
        background: var(--c-active-outline);
        border: 1px solid transparent;
        color: #000;
        font-weight: 500;
    }

    .btn-save:hover { filter: brightness(1.1); }
</style>
