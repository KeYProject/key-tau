<script lang="ts">
    import type { NodeDesc, NodeId } from "$lib/api";

    let { appState } = $props();

    // Open goals as a flat list of NodeDesc entries.
    let openGoals = $state<NodeDesc[]>([]);
    let loading   = $state(false);

    // Rerun whenever the proof tree changes (rule applied, auto-proof, etc.).
    const proofTreeWaker = appState.proofTreeChanged.subscribe();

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
            // One server call returns the full goal tree with inline children.
            const root = await appState.client.proofGoals(appState.proof, true, false);
            openGoals = collectLeaves(root);
        } catch (err) {
            console.error('GoalsPanel: failed to load goals', err);
            openGoals = [];
        } finally {
            loading = false;
        }
    }

    $effect(() => {
        $proofTreeWaker; // rerun when proof tree changes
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
                    <button class="goal-btn" onclick={() => selectGoal(g.nodeId)}>
                        <span class="goal-id">{g.nodeId.nodeId}</span>
                        {g.description || g.branchLabel || 'Open Goal'}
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
</style>
