<script lang="ts">
    import type { Snippet } from "svelte";

    type Props = {
        open: boolean;
        closeOnBackdrop?: boolean;
        onclose: () => void;
        children: Snippet;
    };

    let { open, closeOnBackdrop = true, onclose, children }: Props = $props();

    function onBackdropClick() {
        if (closeOnBackdrop) onclose();
    }

    function onKeydown(event: KeyboardEvent) {
        if (event.key === "Escape") onclose();
    }
</script>

{#if open}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div class="backdrop" role="presentation" onclick={onBackdropClick}>
        <div class="modal" onclick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" tabindex="-1">
            <button class="close" onclick={onclose}>×</button>
            {@render children()}
        </div>
    </div>
{/if}

<svelte:window onkeydown={onKeydown} />

<style>
    .backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        cursor: default;
    }

    .modal {
        background: var(--c-panel);
        color: var(--c-text);
        border: 1px solid var(--c-border);
        border-radius: 8px;
        padding: 1.5rem;
        min-width: 300px;
        max-width: 90%;
        position: relative;
        animation: scaleIn 0.2s ease-out;
    }

    .close {
        position: absolute;
        top: 0.5rem;
        right: 0.75rem;
        background: none;
        border: none;
        font-size: 1.5rem;
        cursor: pointer;
        color: var(--c-text);
    }
    .close:hover {
        background: var(--c-hover-bg);
        border-radius: 4px;
    }
</style>
