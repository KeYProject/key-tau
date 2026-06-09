<script lang="ts">
    import { onMount } from "svelte";
    import type { AppState } from "$lib/AppState.svelte.ts";

    type Props = { appState: AppState };
    let { appState }: Props = $props();

    const FONT_KEY = "keyui.fontScale";
    let fontScale = $state(1);

    const zoomPercent = $derived(Math.round(fontScale * 100));

    function applyFontScale(scale: number) {
        document.documentElement.style.setProperty("--font-scale", String(scale));
    }

    function setFontScale(scale: number) {
        fontScale = Math.max(0.7, Math.min(1.8, Math.round(scale * 20) / 20));
        localStorage.setItem(FONT_KEY, String(fontScale));
        applyFontScale(fontScale);
    }

    function resetZoom() {
        setFontScale(1);
    }

    onMount(() => {
        const raw = localStorage.getItem(FONT_KEY);
        const n = raw ? Number(raw) : 1;
        fontScale = Number.isFinite(n) ? n : 1;
        applyFontScale(fontScale);
    });
</script>

<footer class="status-bar">
    <div class="status-left">
        {#if appState.proof}
            <span class="status-item">{appState.proof.proofId}</span>
        {:else}
            <span class="status-item muted">No proof loaded</span>
        {/if}
    </div>

    <div class="status-right">
        <div class="zoom-control">
            <button class="zoom-btn" onclick={() => setFontScale(fontScale - 0.05)} title="Zoom out">−</button>
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <span class="zoom-label" onclick={resetZoom} title="Reset zoom">{zoomPercent}%</span>
            <button class="zoom-btn" onclick={() => setFontScale(fontScale + 0.05)} title="Zoom in">+</button>
            <input
                class="zoom-slider"
                type="range"
                min="0.7"
                max="1.8"
                step="0.05"
                value={fontScale}
                oninput={(e) => setFontScale(Number((e.target as HTMLInputElement).value))}
                title="Zoom"
            />
        </div>
    </div>
</footer>

<style>
    .status-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 26px;
        padding: 0 12px;
        background: var(--c-panel);
        border-top: 1px solid var(--c-border);
        font-size: 12px;
        flex-shrink: 0;
        gap: 12px;
        color: var(--c-text);
    }

    .status-left {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
    }

    .status-right {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
    }

    .status-item {
        opacity: 0.8;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .status-item.muted {
        opacity: 0.4;
    }

    .zoom-control {
        display: flex;
        align-items: center;
        gap: 4px;
    }

    .zoom-btn {
        width: 20px;
        height: 20px;
        padding: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: transparent;
        border: 1px solid var(--c-border);
        border-radius: 4px;
        color: var(--c-text);
        font-size: 14px;
        line-height: 1;
        cursor: pointer;
        opacity: 0.7;
    }

    .zoom-btn:hover {
        opacity: 1;
        border-color: var(--c-border-hover);
        background: var(--c-hover-bg);
    }

    .zoom-label {
        width: 38px;
        text-align: center;
        font-size: 12px;
        opacity: 0.7;
        cursor: pointer;
        user-select: none;
    }

    .zoom-label:hover {
        opacity: 1;
    }

    .zoom-slider {
        width: 80px;
        height: 4px;
        cursor: pointer;
        accent-color: var(--c-active-outline);
    }
</style>
