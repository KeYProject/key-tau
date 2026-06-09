<script lang="ts">
    import { onMount, onDestroy } from "svelte";
    import { listen, type UnlistenFn } from "@tauri-apps/api/event";
    import Header from "$lib/components/header/Header.svelte";
    import StatusBar from "$lib/components/StatusBar.svelte";
    import { Client, type ConnectionConfig, type NodeId, type NodeStatus } from "$lib/api";
    import ProofTree from "$lib/main/ProofTree.svelte";
    import GoalsPanel from "$lib/main/GoalsPanel.svelte";
    import Panel from "$lib/main/Panel.svelte";
    import Modal from "$lib/Modal.svelte";
    import AutoProofButton from "$lib/AutoProofButton.svelte";
    import PreferencesDialog from "$lib/components/PreferencesDialog.svelte";
    import SequentPane from "$lib/components/SequentPane.svelte";
    import ResizeHandle from "$lib/components/ResizeHandle.svelte";
    import type { AppState } from "$lib/AppState.svelte.ts";
    import { ReactiveSignal } from "$lib/reactive.svelte";
    import { preferences, effectiveFont } from "$lib/preferences";
    import { getBackend } from "$lib/backends/registry";
    import {
        makeDefaultColumns,
        type SequentColumn,
        type SequentTab,
    } from "$lib/sequentTabs";

    const client = new Client();

    let appState: AppState = $state({
        client,
        proof: null,
        active_node: null,
        active_node_status: null,
        serverStatus: "disconnected",
        proofTreeChanged: new ReactiveSignal(),
        capabilities: getBackend($preferences.flavor).capabilities,
    });

    // Keep serverStatus in sync whenever the Client connection state changes.
    client.onStatusChange = (status) => { appState.serverStatus = status; };

    let errorState: string | null = $state(null);
    let showPreferencesDialog = $state(false);

    // ── Main-pane flex sizes (tree | sequent | goals) ────────────────────────
    let treeFlex     = $state(2);
    let sequentFlex  = $state(7);
    let goalsFlex    = $state(2);
    let workspaceEl: HTMLDivElement | null = $state(null);

    function resizeMainPanes(side: "tree" | "sequent", deltaX: number) {
        if (!workspaceEl || deltaX === 0) return;
        const w = workspaceEl.clientWidth;
        if (w === 0) return;

        const total = treeFlex + sequentFlex + goalsFlex;
        const delta = (deltaX / w) * total;
        const min   = total * 0.05; // each pane ≥ 5 % of total width

        if (side === "tree") {
            const combined = treeFlex + sequentFlex;
            treeFlex    = Math.max(min, Math.min(treeFlex + delta, combined - min));
            sequentFlex = combined - treeFlex;
        } else {
            const combined = sequentFlex + goalsFlex;
            sequentFlex = Math.max(min, Math.min(sequentFlex + delta, combined - min));
            goalsFlex   = combined - sequentFlex;
        }
    }

    // ── Sequent tab / column state ────────────────────────────────────────────
    let sequentColumns = $state<SequentColumn[]>(makeDefaultColumns());
    let sequentAreaEl: HTMLDivElement | null = $state(null);

    function openInTab(nodeId: NodeId, label: string, nodeStatus?: NodeStatus) {
        // Add a new pinned tab to the first column and make it active.
        const col = sequentColumns[0];
        const newTab: SequentTab = { id: `tab-${Date.now()}`, nodeId, label, nodeStatus };
        col.tabs.push(newTab);
        col.activeTabId = newTab.id;
    }

    function openInSplit(nodeId: NodeId, label: string, nodeStatus?: NodeStatus) {
        // Split the last column's flex in half and give half to the new column.
        const newTab: SequentTab = { id: `tab-${Date.now()}`, nodeId, label, nodeStatus };
        const lastCol = sequentColumns[sequentColumns.length - 1];
        const sharedFlex = lastCol.flex / 2;
        lastCol.flex = sharedFlex;
        const newCol: SequentColumn = {
            id: `col-${Date.now()}`,
            tabs: [newTab],
            activeTabId: newTab.id,
            flex: sharedFlex,
        };
        sequentColumns.push(newCol);
    }

    function resizeColumns(leftIdx: number, deltaX: number) {
        if (!sequentAreaEl || deltaX === 0) return;
        const containerWidth = sequentAreaEl.clientWidth;
        if (containerWidth === 0) return;

        const totalFlex = sequentColumns.reduce((s, c) => s + c.flex, 0);
        const deltaFlex = (deltaX / containerWidth) * totalFlex;

        const left = sequentColumns[leftIdx];
        const right = sequentColumns[leftIdx + 1];
        if (!left || !right) return;

        // Enforce a minimum of ~10% of equal share so columns don't collapse to 0.
        const minFlex = totalFlex / sequentColumns.length * 0.1;
        const combined = left.flex + right.flex;

        left.flex = Math.max(minFlex, Math.min(left.flex + deltaFlex, combined - minFlex));
        right.flex = combined - left.flex;
    }

    /**
     * Remove a column by index and give its flex to the nearest neighbour so
     * the remaining columns always fill the sequent area.
     *
     * CSS note: when the sum of flex-grow values in a container is < 1 each item
     * only grows by flex-grow × free-space (not the full ratio), so a lone column
     * with flex: 0.5 would only fill half the container.  Redistributing here
     * keeps the sum ≥ 1 at all times.
     */
    function removeColumn(idx: number) {
        if (sequentColumns.length <= 1) return;
        const [removed] = sequentColumns.splice(idx, 1);
        // Expand the nearest remaining neighbour to fill the freed space.
        const neighbour = sequentColumns[Math.min(idx, sequentColumns.length - 1)];
        if (neighbour) neighbour.flex += removed.flex;
    }

    function closeTab(colId: string, tabId: string) {
        const colIdx = sequentColumns.findIndex((c) => c.id === colId);
        if (colIdx === -1) return;
        const col = sequentColumns[colIdx];

        if (col.tabs.length === 1) {
            // Last tab in this column — close the column instead (only if others exist).
            removeColumn(colIdx);
            return;
        }

        const tabIdx = col.tabs.findIndex((t) => t.id === tabId);
        if (tabIdx === -1) return;

        col.tabs.splice(tabIdx, 1);

        // If we just removed the active tab, activate the nearest remaining one.
        if (col.activeTabId === tabId) {
            col.activeTabId = col.tabs[Math.min(tabIdx, col.tabs.length - 1)].id;
        }
    }

    function closeColumn(colId: string) {
        const idx = sequentColumns.findIndex((c) => c.id === colId);
        if (idx !== -1) removeColumn(idx);
    }

    function setActiveTab(colId: string, tabId: string) {
        const col = sequentColumns.find((c) => c.id === colId);
        if (col) col.activeTabId = tabId;
    }

    // ── Keep client flavor + appState.capabilities in sync with preferences ──
    $effect(() => {
        const flavor = $preferences.flavor;
        appState.client.setFlavor(flavor);
        appState.capabilities = getBackend(flavor).capabilities;
    });

    // ── Apply global font preferences to :root ───────────────────────────────
    $effect(() => {
        const p = $preferences;
        const root = document.documentElement;
        // Override the CSS vars declared in app.css with the saved preference values.
        root.style.setProperty("--pref-font-family", p.fonts.global.family);
        root.style.setProperty("--base-font-size", p.fonts.global.size + "px");
    });

    // ── Effective font per pane (falls back to global when no override) ───────
    const treeFont    = $derived(effectiveFont($preferences, "tree"));
    const sequentFont = $derived(effectiveFont($preferences, "sequent"));
    const goalsFont   = $derived(effectiveFont($preferences, "goals"));

    // ── Connection helpers ────────────────────────────────────────────────────
    async function applyConnection(config: ConnectionConfig) {
        try {
            await appState.client.connect(config);
            // Reset proof state: new server has no loaded proofs.
            appState.proof = null;
            appState.active_node = null;
        } catch (err: any) {
            errorState = err.toString();
        }
    }

    // Re-apply saved preferences on startup.
    let unlistenStatus: UnlistenFn | null = null;

    onMount(async () => {
        const p = $preferences;
        // Always call applyConnection so Client stores the config.
        // For TCP this establishes the connection immediately.
        // For local this only stores the config; the server starts lazily
        // when the first proof file is loaded (via Client.load → ensureServerStarted).
        applyConnection(p.connection);

        // Listen for server disconnect events emitted by the Rust backend.
        unlistenStatus = await listen<{ connected: boolean; reason?: string }>(
            "prover:status",
            (event) => {
                if (event.payload.connected) {
                    appState.serverStatus = "connected";
                } else {
                    appState.serverStatus = "disconnected";
                }
            },
        );
    });

    onDestroy(() => { unlistenStatus?.(); });
</script>

<div class="app">
    <Header
        {appState}
        onError={(err: string) => (errorState = err)}
        onOpenPreferences={() => (showPreferencesDialog = true)}
    />

    {#if errorState}
        <Modal open={true} onclose={() => (errorState = null)}>
            <h2>Error</h2>
            <pre class="error-pre"><code>{errorState}</code></pre>
        </Modal>
    {/if}

    <PreferencesDialog
        open={showPreferencesDialog}
        onApply={applyConnection}
        onClose={() => (showPreferencesDialog = false)}
    />

    <div class="toolbar">
        <AutoProofButton {appState} onError={(err) => (errorState = err)} />
    </div>

    <div class="workspace" bind:this={workspaceEl}>
        <div
            class="pane pane-tree"
            style="flex: {treeFlex} 1 0; min-width: 120px;
                   --pane-font-size: {treeFont.size}px; --pane-font-family: {treeFont.family};"
        >
            <Panel>
                <ProofTree
                    {appState}
                    onOpenInTab={openInTab}
                    onOpenInSplit={openInSplit}
                />
            </Panel>
        </div>

        <ResizeHandle onDrag={(dx) => resizeMainPanes("tree", dx)} />

        <!-- Sequent area: one or more side-by-side columns, each with tabs -->
        <div
            class="pane pane-sequent-area"
            style="flex: {sequentFlex} 1 0; min-width: 200px;
                   --pane-font-size: {sequentFont.size}px; --pane-font-family: {sequentFont.family};"
            bind:this={sequentAreaEl}
        >
            {#each sequentColumns as col, i (col.id)}
                {#if i > 0}
                    <ResizeHandle onDrag={(dx) => resizeColumns(i - 1, dx)} />
                {/if}
                <SequentPane
                    column={col}
                    {appState}
                    showClose={sequentColumns.length > 1}
                    onTabClose={(tabId) => closeTab(col.id, tabId)}
                    onColumnClose={() => closeColumn(col.id)}
                    onActivate={(tabId) => setActiveTab(col.id, tabId)}
                    style="flex: {col.flex} 1 0; min-width: 150px;"
                />
            {/each}
        </div>

        <ResizeHandle onDrag={(dx) => resizeMainPanes("sequent", dx)} />

        <div
            class="pane pane-goals"
            style="flex: {goalsFlex} 1 0; min-width: 120px;
                   --pane-font-size: {goalsFont.size}px; --pane-font-family: {goalsFont.family};"
        >
            <Panel>
                <GoalsPanel {appState} />
            </Panel>
        </div>
    </div>

    <StatusBar {appState} onReconnect={applyConnection} />
</div>

<style>
    .app {
        width: 100vw;
        height: 100vh;
        display: flex;
        flex-direction: column;
        background: var(--c-main-background);
        color: var(--c-text);
        overflow: hidden;
    }

    .toolbar {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 12px;
        background: var(--c-panel);
        border-bottom: 1px solid var(--c-border);
        flex-shrink: 0;
    }

    .workspace {
        flex: 1;
        display: flex;
        gap: 0;
        padding: 8px;
        min-height: 0;
    }

    .pane {
        min-width: 0;
        min-height: 0;
    }

    /* flex sizes are set via inline style; only structural rules live here */
    .pane-sequent-area { display: flex; gap: 0; }

    .error-pre {
        display: flex;
        overflow: auto;
        margin: 0;
        padding: 8px;
        background: var(--c-hover-bg);
        border-radius: 4px;
        font-size: 13px;
    }
</style>
