<script lang="ts">
    import { onMount } from "svelte";
    import Header from "$lib/components/header/Header.svelte";
    import StatusBar from "$lib/components/StatusBar.svelte";
    import { Client, type ConnectionConfig } from "$lib/api";
    import ProofTree from "$lib/main/ProofTree.svelte";
    import GoalsPanel from "$lib/main/GoalsPanel.svelte";
    import Sequent from "$lib/main/Sequent.svelte";
    import Panel from "$lib/main/Panel.svelte";
    import Modal from "$lib/Modal.svelte";
    import AutoProofButton from "$lib/AutoProofButton.svelte";
    import PreferencesDialog from "$lib/components/PreferencesDialog.svelte";
    import type { AppState } from "$lib/AppState.svelte";
    import { ReactiveSignal } from "$lib/reactive";
    import { preferences, effectiveFont } from "$lib/preferences";

    let appState: AppState = $state({
        client: new Client(),
        proof: null,
        active_node: null,
        proofTreeChanged: new ReactiveSignal(),
    });

    let errorState: string | null = $state(null);
    let showPreferencesDialog = $state(false);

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

    // Re-apply saved TCP connection on startup (Rust always starts local by default).
    onMount(() => {
        const savedConn = $preferences.connection;
        if (savedConn.type === "tcp") {
            applyConnection(savedConn);
        }
    });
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

    <div class="workspace">
        <div
            class="pane pane-tree"
            style="--pane-font-size: {treeFont.size}px; --pane-font-family: {treeFont.family};"
        >
            <Panel>
                <ProofTree {appState} />
            </Panel>
        </div>
        <div
            class="pane pane-sequent"
            style="--pane-font-size: {sequentFont.size}px; --pane-font-family: {sequentFont.family};"
        >
            <Panel>
                <Sequent {appState} />
            </Panel>
        </div>
        <div
            class="pane pane-goals"
            style="--pane-font-size: {goalsFont.size}px; --pane-font-family: {goalsFont.family};"
        >
            <Panel>
                <GoalsPanel {appState} />
            </Panel>
        </div>
    </div>

    <StatusBar {appState} />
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
        gap: 8px;
        padding: 8px;
        min-height: 0;
    }

    .pane {
        min-width: 0;
        min-height: 0;
    }

    .pane-tree    { flex: 2; }
    .pane-sequent { flex: 7; }
    .pane-goals   { flex: 2; }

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
