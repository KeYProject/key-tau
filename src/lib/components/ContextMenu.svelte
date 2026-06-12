<script lang="ts">
    import { tick } from 'svelte';

    type Props = {
        onClose: () => void;
        children: any;
        open: boolean;
        positionX: number;
        positionY: number;
    };

    const { onClose, children, open, positionX, positionY }: Props = $props();

    let menuEl: HTMLDivElement | null = $state(null);
    let top  = $state(0);
    let left = $state(0);

    // Every time the menu opens (or the requested position changes) reset to the
    // click coordinates, then clamp the rendered box into the viewport.
    $effect(() => {
        if (!open) return;
        const x = positionX;
        const y = positionY;
        top  = y;
        left = x;
        tick().then(() => {
            if (!menuEl) return;
            const r = menuEl.getBoundingClientRect();
            const margin = 8;
            if (r.right > window.innerWidth) left = x - r.width;
            if (r.bottom > window.innerHeight) top = y - r.height;
            // Never position above/left of the viewport — combined with the
            // max-height, the menu scrolls instead of being cut off.
            left = Math.max(margin, Math.min(left, window.innerWidth - r.width - margin));
            top  = Math.max(margin, top);
        });
    });

    function onKeyDown(e: KeyboardEvent) {
        if (e.key === 'Escape') onClose();
    }
</script>

{#if open}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="ctx-backdrop" onclick={onClose}>
        <div
            class="ctx-menu"
            style="top:{top}px; left:{left}px;"
            bind:this={menuEl}
            onclick={(e) => e.stopPropagation()}
        >
            {@render children?.()}
        </div>
    </div>
{/if}

<svelte:window onkeydown={onKeyDown} />

<style>
    .ctx-backdrop {
        position: fixed;
        inset: 0;
        z-index: 999;
    }

    .ctx-menu {
        position: absolute;
        background: var(--c-panel-2, #2a2a2a);
        border: 1px solid var(--c-border, #444);
        border-radius: 6px;
        box-shadow: 0 8px 24px rgba(0,0,0,0.45);
        z-index: 1000;
        min-width: 180px;
        max-width: 340px;
        /* Tall menus scroll instead of being cut off at the viewport edge. */
        max-height: calc(100vh - 16px);
        overflow-y: auto;
        padding: 4px 0;
        font-size: 13px;
        user-select: none;
    }
</style>
