<script lang="ts">
    import Panel from '$lib/components/Panel.svelte';
    import Sequent from '$lib/views/Sequent.svelte';
    import type { SequentColumn } from '$lib/core/sequentLayout.svelte';
    import type { AppState } from '$lib/core/AppState.svelte.ts';

    type Props = {
        column: SequentColumn;
        appState: AppState;
        /** True when there are multiple columns — enables the × column-close button. */
        showClose: boolean;
        onTabClose: (tabId: string) => void;
        onColumnClose: () => void;
        onActivate: (tabId: string) => void;
        /** Inline style forwarded to the root element (used for flex-basis sizing). */
        style?: string;
    };

    let { column, appState, showClose, onTabClose, onColumnClose, onActivate, style = '' }: Props = $props();

    const activeTab = $derived(
        column.tabs.find((t) => t.id === column.activeTabId) ?? column.tabs[0],
    );

    /**
     * A tab can be closed when doing so doesn't leave the workspace with no sequent view.
     * That means: the column must have >1 tab, OR there are other columns (showClose=true).
     */
    const canCloseTabs = $derived(column.tabs.length > 1 || showClose);
</script>

<div class="sequent-pane" {style}>
    <!-- ── Tab bar ── -->
    <div class="tab-bar">
        {#each column.tabs as tab (tab.id)}
            <button
                class="tab"
                class:active={tab.id === column.activeTabId}
                class:following={tab.nodeId === null}
                onclick={() => onActivate(tab.id)}
                title={tab.nodeId === null
                    ? 'Following active selection'
                    : `Node ${tab.nodeId.nodeId}: ${tab.label}`}
            >
                <span class="tab-label">{tab.label}</span>
                {#if canCloseTabs}
                    <!-- svelte-ignore a11y_click_events_have_key_events -->
                    <!-- svelte-ignore a11y_no_static_element_interactions -->
                    <span
                        class="tab-x"
                        onclick={(e) => {
                            e.stopPropagation();
                            onTabClose(tab.id);
                        }}
                        aria-label="Close tab"
                    >×</span>
                {/if}
            </button>
        {/each}

        {#if showClose}
            <button
                class="col-close-btn"
                onclick={onColumnClose}
                title="Close this split"
                aria-label="Close split pane"
            >✕</button>
        {/if}
    </div>

    <!-- ── Content ── -->
    <div class="tab-content">
        <Panel>
            {#if activeTab}
                <!-- Re-mount Sequent when the active tab changes so state is fresh -->
                {#key activeTab.id}
                    <Sequent
                        {appState}
                        pinnedNodeId={activeTab.nodeId}
                        nodeStatus={activeTab.nodeId
                            ? (activeTab.nodeStatus ?? null)
                            : appState.active_node_status}
                    />
                {/key}
            {/if}
        </Panel>
    </div>
</div>

<style>
    /* ── Pane shell ── */
    .sequent-pane {
        flex: 1;
        min-width: 0;
        min-height: 0;
        display: flex;
        flex-direction: column;
    }

    /* ── Tab bar ── */
    .tab-bar {
        display: flex;
        align-items: stretch;
        flex-shrink: 0;
        height: 30px;
        background: var(--c-panel-2);
        border: 1px solid var(--c-border);
        border-bottom: none;
        border-radius: 6px 6px 0 0;
        overflow: hidden;
    }

    .tab {
        display: flex;
        align-items: center;
        gap: 5px;
        padding: 0 8px 0 11px;
        background: transparent;
        border: none;
        border-right: 1px solid var(--c-border);
        color: var(--c-text);
        font-size: 12px;
        cursor: pointer;
        opacity: 0.55;
        white-space: nowrap;
        min-width: 0;
        flex-shrink: 0;
        max-width: 160px;
    }

    .tab:hover {
        opacity: 0.85;
        background: var(--c-hover-bg);
    }

    .tab.active {
        opacity: 1;
        background: var(--c-panel);
        font-weight: 550;
    }

    /* Italic label on the "following" tab */
    .tab.following .tab-label {
        font-style: italic;
    }

    .tab-label {
        overflow: hidden;
        text-overflow: ellipsis;
        flex: 1;
        min-width: 0;
    }

    .tab-x {
        flex-shrink: 0;
        width: 14px;
        height: 14px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 3px;
        font-size: 11px;
        opacity: 0.45;
        cursor: pointer;
        line-height: 1;
        user-select: none;
    }

    .tab-x:hover {
        opacity: 1;
        background: rgba(255, 255, 255, 0.15);
    }

    .col-close-btn {
        margin-left: auto;
        padding: 0 10px;
        background: transparent;
        border: none;
        border-left: 1px solid var(--c-border);
        color: var(--c-text);
        font-size: 11px;
        cursor: pointer;
        opacity: 0.35;
        flex-shrink: 0;
    }

    .col-close-btn:hover {
        opacity: 1;
        background: rgba(255, 80, 80, 0.15);
        color: #ff8080;
    }

    /* ── Content area ── */
    .tab-content {
        flex: 1;
        min-height: 0;
        overflow: hidden;
        /* Panel's height:100% resolves against this flex-grown element */
    }

    /* Round only the bottom corners of the Panel inside a SequentPane — the tab
       bar covers the top. Avoids a double-rounded gap between bar and panel. */
    .tab-content :global(.panel) {
        border-radius: 0 0 6px 6px;
        border-top: none;
    }
</style>
