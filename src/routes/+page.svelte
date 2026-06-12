<script lang="ts">
    import { onMount, onDestroy } from "svelte";
    import type { UnlistenFn } from "@tauri-apps/api/event";
    import Header from "$lib/components/Header.svelte";
    import StatusBar from "$lib/components/StatusBar.svelte";
    import { invoke } from "@tauri-apps/api/core";
    import { Client } from "$lib/core/api";
    import Panel from "$lib/components/Panel.svelte";
    import Modal from "$lib/components/Modal.svelte";
    import PreferencesDialog from "$lib/components/PreferencesDialog.svelte";
    import AboutDialog from "$lib/components/AboutDialog.svelte";
    import ResizeHandle from "$lib/components/ResizeHandle.svelte";
    import Toolbar from "$lib/components/Toolbar.svelte";
    import { PANES } from "$lib/panes/registry";
    import { SHORTCUT_ACTIONS, type ActionContext } from "$lib/actions/registry";
    import type { AppState } from "$lib/core/AppState.svelte.ts";
    import { ReactiveSignal } from "$lib/core/reactive.svelte";
    import { preferences, effectiveFont } from "$lib/core/preferences";
    import { matchesShortcut } from "$lib/core/shortcuts";
    import { getBackend } from "$lib/backends/registry";
    import { FileOps } from "$lib/core/files.svelte";
    import { ConnectionManager } from "$lib/core/connection.svelte";

    // ── App-wide state and services ───────────────────────────────────────────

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
    let showAboutDialog = $state(false);

    const reportError = (msg: string) => (errorState = msg);
    const files = new FileOps(appState, reportError);
    const connection = new ConnectionManager(appState, reportError);

    /** Shared context handed to every menu/toolbar action. */
    const ctx: ActionContext = {
        appState,
        files,
        reportError,
        openPreferences: () => (showPreferencesDialog = true),
        openAbout: () => (showAboutDialog = true),
        quit: () => invoke("quit"),
    };

    /** Dispatch keyboard shortcuts declared by actions. */
    function onKeydown(e: KeyboardEvent) {
        for (const action of SHORTCUT_ACTIONS) {
            if (!matchesShortcut(e, action.shortcut!)) continue;
            if (!(action.visible?.(ctx) ?? true) || !(action.enabled?.(ctx) ?? true)) continue;
            e.preventDefault();
            action.run(ctx);
            return;
        }
    }

    let unlistenStatus: UnlistenFn | null = null;
    onMount(async () => { unlistenStatus = await connection.start(); });
    onDestroy(() => { unlistenStatus?.(); });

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
        root.style.setProperty("--pref-font-family", p.fonts.global.family);
        root.style.setProperty("--base-font-size", p.fonts.global.size + "px");
    });

    // ── Workspace panes (from the pane registry) ─────────────────────────────
    // Flex weight per pane id; drag handles resize adjacent panes.
    let paneFlex = $state<Record<string, number>>(
        Object.fromEntries(PANES.map((p) => [p.id, p.defaultFlex])),
    );
    let workspaceEl: HTMLDivElement | null = $state(null);

    /** Resize between pane `leftIdx` and its right neighbour. */
    function resizePanes(leftIdx: number, deltaX: number) {
        if (!workspaceEl || deltaX === 0) return;
        const w = workspaceEl.clientWidth;
        if (w === 0) return;
        const left = PANES[leftIdx];
        const right = PANES[leftIdx + 1];
        if (!left || !right) return;

        const total = PANES.reduce((sum, p) => sum + paneFlex[p.id], 0);
        const delta = (deltaX / w) * total;
        const min   = total * 0.05; // each pane ≥ 5 % of total width
        const combined = paneFlex[left.id] + paneFlex[right.id];

        paneFlex[left.id]  = Math.max(min, Math.min(paneFlex[left.id] + delta, combined - min));
        paneFlex[right.id] = combined - paneFlex[left.id];
    }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="app">
    <Header {ctx} />

    {#if errorState}
        <Modal open={true} onclose={() => (errorState = null)}>
            <h2>Error</h2>
            <pre class="error-pre"><code>{errorState}</code></pre>
        </Modal>
    {/if}

    {#if connection.confirm}
        <Modal open={true} onclose={connection.confirm.onNo} closeOnBackdrop={false}>
            <h2 style="margin:0 0 10px; font-size:15px;">Server connection</h2>
            <p style="margin:0 0 16px; font-size:13px; opacity:0.8;">{connection.confirm.message}</p>
            <div class="confirm-row">
                <button class="confirm-btn" onclick={connection.confirm.onNo}>{connection.confirm.no}</button>
                <button class="confirm-btn confirm-primary" onclick={connection.confirm.onYes}>{connection.confirm.yes}</button>
            </div>
        </Modal>
    {/if}

    <PreferencesDialog
        open={showPreferencesDialog}
        onApply={(config, info) =>
            info.backendSwitched
                ? connection.applyAfterBackendSwitch(config, info.backendLabel)
                : connection.apply(config)}
        onClose={() => (showPreferencesDialog = false)}
    />

    <AboutDialog open={showAboutDialog} onClose={() => (showAboutDialog = false)} />

    <Toolbar {ctx} />

    <div class="workspace" bind:this={workspaceEl}>
        {#each PANES as pane, i (pane.id)}
            {@const font = effectiveFont($preferences, pane.id)}
            {#if i > 0}
                <ResizeHandle onDrag={(dx) => resizePanes(i - 1, dx)} />
            {/if}
            <div
                class="pane"
                style="flex: {paneFlex[pane.id]} 1 0; min-width: {pane.minWidth}px;
                       --pane-font-size: {font.size}px; --pane-font-family: {font.family};"
            >
                {#if pane.chrome === "bare"}
                    <pane.component {appState} />
                {:else}
                    <Panel>
                        <pane.component {appState} />
                    </Panel>
                {/if}
            </div>
        {/each}
    </div>

    <StatusBar {appState} onReconnect={(config) => connection.apply(config)} />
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

    .error-pre {
        display: flex;
        overflow: auto;
        margin: 0;
        padding: 8px;
        background: var(--c-hover-bg);
        border-radius: 4px;
        font-size: 13px;
    }

    .confirm-row {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
    }

    .confirm-btn {
        padding: 6px 16px;
        border-radius: 5px;
        font-size: 13px;
        cursor: pointer;
        font-family: inherit;
        background: transparent;
        border: 1px solid var(--c-border);
        color: var(--c-text);
    }

    .confirm-btn:hover { background: var(--c-hover-bg); }

    .confirm-primary {
        background: var(--c-active-outline);
        border-color: transparent;
        color: #000;
        font-weight: 500;
    }

    .confirm-primary:hover { filter: brightness(1.1); }
</style>
