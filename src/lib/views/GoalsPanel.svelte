<script lang="ts">
    import type { NodeDesc, NodeId } from "$lib/core/api";
    import type { AppState } from "$lib/core/AppState.svelte.ts";

    let { appState }: { appState: AppState } = $props();

    // Open goals as a flat list of NodeDesc entries.
    let openGoals = $state<NodeDesc[]>([]);
    let loading   = $state(false);
    // Abbreviated one-line sequent per goal, keyed by node id.
    let goalTexts = $state<Record<string, string>>({});

    const ABBREV_LEN = 80;

    /** Collapse the printed sequent to one abbreviated line. */
    function abbreviate(sequent: string): string {
        const oneLine = sequent.replace(/\s+/g, " ").trim();
        return oneLine.length > ABBREV_LEN ? oneLine.slice(0, ABBREV_LEN - 1) + "…" : oneLine;
    }

    /** Fetch abbreviated sequents for the listed goals (best-effort). */
    async function loadGoalTexts(goals: NodeDesc[]) {
        const texts: Record<string, string> = {};
        for (const g of goals) {
            try {
                const print = await appState.client.goalPrint(g.nodeId, {
                    unicode: false, width: 10000, indentation: 0, pure: true, termLabels: false,
                });
                texts[g.nodeId.nodeId] = abbreviate(print.sequent);
                // The print-out is only needed for its text; release it server-side.
                appState.client.goalFreePrint(print.id).catch(() => {});
            } catch {
                // leave fallback label
            }
        }
        goalTexts = texts;
    }

    /**
     * Collect all leaf nodes from the NodeDesc tree returned by proofGoals.
     * When called with onlyOpened=true the server already filters to open goals,
     * so leaves of the returned tree are the actual open proof goals.
     */
    function collectLeaves(node: NodeDesc): NodeDesc[] {
        if (node.children.length === 0) return [node];
        return node.children.flatMap(collectLeaves);
    }

    async function reload() {
        if (!appState.proof) { openGoals = []; return; }
        loading = true;
        try {
            // One server call returns the open goals (a list; children inline when present).
            const roots = await appState.client.proofGoals(appState.proof, true, false);
            openGoals = roots.flatMap(collectLeaves);
            loadGoalTexts(openGoals);
        } catch (err) {
            console.error('GoalsPanel: failed to load goals', err);
            openGoals = [];
        } finally {
            loading = false;
        }
    }

    $effect(() => {
        appState.proofTreeChanged.count; // re-run whenever notify() is called
        reload();
    });

    function selectGoal(id: NodeId) {
        appState.active_node = id;
    }
</script>

<h3>Goals</h3>

{#if loading}
    <div class="loading">Loading…</div>
{:else}
    <div class="summary">Open goals: {openGoals.length}</div>

    {#if openGoals.length === 0}
        <div class="empty">No open goals found.</div>
    {:else}
        <ul class="goal-list">
            {#each openGoals as g}
                <li>
                    <button
                        class="goal-btn"
                        onclick={() => selectGoal(g.nodeId)}
                        title={goalTexts[g.nodeId.nodeId] ?? ''}
                    >
                        <span class="goal-id">#{g.nodeId.nodeId}</span>
                        <span class="goal-text">{goalTexts[g.nodeId.nodeId] || 'Open Goal'}</span>
                    </button>
                </li>
            {/each}
        </ul>
    {/if}
{/if}

<style>
    h3 {
        margin: 0 0 8px;
        font-size: 1em;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.4px;
        opacity: 0.7;
    }

    .summary {
        font-size: 0.85em;
        opacity: 0.5;
        margin-bottom: 6px;
    }

    .loading, .empty {
        font-size: 0.9em;
        opacity: 0.5;
        font-style: italic;
        margin-top: 8px;
    }

    .goal-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .goal-btn {
        display: flex;
        align-items: baseline;
        gap: 6px;
        width: 100%;
        padding: 4px 6px;
        background: transparent;
        border: none;
        border-radius: 4px;
        color: var(--c-text);
        font: inherit;
        font-size: 0.88em;
        text-align: left;
        cursor: pointer;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .goal-btn:hover {
        background: var(--c-hover-bg);
    }

    .goal-id {
        font-variant-numeric: tabular-nums;
        opacity: 0.35;
        font-size: 0.85em;
        flex-shrink: 0;
    }

    .goal-text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
    }
</style>
