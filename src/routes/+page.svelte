<script lang="ts">
    import Header from "$lib/components/header/Header.svelte";
    import StatusBar from "$lib/components/StatusBar.svelte";
    import { Client } from "$lib/api";
    import ProofTree from "$lib/main/ProofTree.svelte";
    import GoalsPanel from "$lib/main/GoalsPanel.svelte";
    import Sequent from "$lib/main/Sequent.svelte";
    import Panel from "$lib/main/Panel.svelte";
    import Modal from "$lib/Modal.svelte";
    import AutoProofButton from "$lib/AutoProofButton.svelte";
    import type { AppState } from "$lib/AppState.svelte";
    import { ReactiveSignal } from "$lib/reactive";

    let appState: AppState = $state({
        client: new Client(),
        proof: null,
        active_node: null,
        proofTreeChanged: new ReactiveSignal(),
    });

    let errorState: string | null = $state(null);
</script>

<div class="app">
    <Header {appState} onError={(err: string) => (errorState = err)} />

    {#if errorState}
        <Modal open={true} onclose={() => (errorState = null)}>
            <h2>Error</h2>
            <pre class="error-pre"><code>{errorState}</code></pre>
        </Modal>
    {/if}

    <div class="toolbar">
        <AutoProofButton {appState} onError={(err) => (errorState = err)} />
    </div>

    <div class="workspace">
        <div class="pane pane-tree">
            <Panel>
                <ProofTree {appState} />
            </Panel>
        </div>
        <div class="pane pane-sequent">
            <Panel>
                <Sequent {appState} />
            </Panel>
        </div>
        <div class="pane pane-goals">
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

    .pane-tree {
        flex: 2;
    }

    .pane-sequent {
        flex: 7;
    }

    .pane-goals {
        flex: 2;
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
</style>
