<script lang="ts">
    import SequentPane from "$lib/views/SequentPane.svelte";
    import ResizeHandle from "$lib/components/ResizeHandle.svelte";
    import { sequents } from "$lib/core/sequentLayout.svelte";
    import type { AppState } from "$lib/core/AppState.svelte.ts";

    let { appState }: { appState: AppState } = $props();

    let areaEl: HTMLDivElement | null = $state(null);
</script>

<!-- One or more side-by-side sequent columns, each with its own tab bar. -->
<div class="sequent-area" bind:this={areaEl}>
    {#each sequents.columns as col, i (col.id)}
        {#if i > 0}
            <ResizeHandle onDrag={(dx) => sequents.resizeColumns(i - 1, dx, areaEl?.clientWidth ?? 0)} />
        {/if}
        <SequentPane
            column={col}
            {appState}
            showClose={sequents.columns.length > 1}
            onTabClose={(tabId) => sequents.closeTab(col.id, tabId)}
            onColumnClose={() => sequents.closeColumn(col.id)}
            onActivate={(tabId) => sequents.setActiveTab(col.id, tabId)}
            style="flex: {col.flex} 1 0; min-width: 150px;"
        />
    {/each}
</div>

<style>
    .sequent-area {
        display: flex;
        gap: 0;
        height: 100%;
        min-width: 0;
        min-height: 0;
    }
</style>
