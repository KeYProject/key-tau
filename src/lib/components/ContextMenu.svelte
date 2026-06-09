<script lang="ts">
    type Props = {
        onClose: () => void;
        children: any;
        open: any;
        positionX: number;
        positionY: number;
    };

    const { onClose, children, open, positionX, positionY }: Props = $props();

    function onKeyDown(event: KeyboardEvent) {
        if (event.key == "Escape") {
            onClose();
        }
    }

    // Clamp the menu so it stays within the viewport.
    let menuEl: HTMLDivElement | null = $state(null);
    let left = $state(positionX);
    let top  = $state(positionY);

    $effect(() => {
        if (!menuEl || !open) return;
        const rect = menuEl.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        left = rect.right  > vw ? positionX - rect.width  : positionX;
        top  = rect.bottom > vh ? positionY - rect.height : positionY;
    });
</script>

{#if open}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="ctx-backdrop" onclick={() => onClose()}>
        <div
            class="ctx-menu"
            style="top: {top}px; left: {left}px;"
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
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        z-index: 1000;
        min-width: 180px;
        max-width: 340px;
        padding: 4px 0;
        font-size: 13px;
        user-select: none;
    }
</style>
