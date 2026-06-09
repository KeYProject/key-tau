<script lang="ts">
    type Props = {
        /** Called with incremental pixel deltas as the user drags. */
        onDrag: (deltaX: number) => void;
    };

    let { onDrag }: Props = $props();

    let dragging = $state(false);

    function onMouseDown(e: MouseEvent) {
        if (e.button !== 0) return;
        e.preventDefault();
        dragging = true;

        let lastX = e.clientX;

        function onMouseMove(ev: MouseEvent) {
            const dx = ev.clientX - lastX;
            if (dx !== 0) {
                lastX = ev.clientX;
                onDrag(dx);
            }
        }

        function onMouseUp() {
            dragging = false;
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
        }

        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
    }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
    class="resize-handle"
    class:dragging
    onmousedown={onMouseDown}
    aria-hidden="true"
></div>

<style>
    .resize-handle {
        flex-shrink: 0;
        width: 8px;
        cursor: col-resize;
        position: relative;
        background: transparent;
        /* Ensure the cursor stays col-resize while dragging even if mouse leaves */
    }

    /* Thin visual line in the centre */
    .resize-handle::after {
        content: '';
        position: absolute;
        inset: 0;
        left: 50%;
        width: 2px;
        transform: translateX(-50%);
        background: var(--c-border);
        border-radius: 1px;
        transition: background 120ms ease;
    }

    .resize-handle:hover::after,
    .resize-handle.dragging::after {
        background: var(--c-active-outline);
    }
</style>
