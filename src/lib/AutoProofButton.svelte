<script lang="ts">
    import type { StrategyOptions } from "./api";
    import type { AppState } from "./AppState.svelte.ts";

    type Props = {
        appState: AppState;
        onError: (err: string) => void;
    };

    let { appState, onError }: Props = $props();

    let running = $state(false);

    async function autoProof() {
        if (!appState.proof || running) return;
        running = true;

        const options: StrategyOptions = {
            method: null,
            nonLinArith: null,
            maxSteps: 1_000_000,
            stopMode: null,
        };

        try {
            const status = await appState.client.proofAuto(appState.proof, options);
            console.debug(status);
            appState.proofTreeChanged.notify();
        } catch (err: any) {
            onError(err.toString());
        } finally {
            running = false;
        }
    }
</script>

<button class="run-btn" onclick={autoProof} disabled={!appState.proof || running}>
    {#if running}
        <span class="spinner">⟳</span> Running…
    {:else}
        ▶ Auto Proof
    {/if}
</button>

<style>
    .run-btn {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 5px 14px;
        border: 1px solid var(--c-border);
        border-radius: 6px;
        background: var(--c-hover-bg);
        color: var(--c-text);
        font-size: 13px;
        cursor: pointer;
        transition: background 120ms ease, border-color 120ms ease;
    }

    .run-btn:hover:not(:disabled) {
        border-color: var(--c-border-hover);
        background: var(--c-panel-2);
    }

    .run-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }

    .spinner {
        display: inline-block;
        animation: spin 1s linear infinite;
    }

    @keyframes spin {
        to { transform: rotate(360deg); }
    }
</style>
