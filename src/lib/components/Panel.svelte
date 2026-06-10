<script lang="ts">
    let { children } = $props();
</script>

<div class="panel">
    {@render children?.()}
</div>

<style>
    .panel {
        background: var(--c-panel);
        padding: 10px;
        border-radius: 6px;
        height: 100%;
        color: var(--c-text);
        border: 1px solid var(--c-border);
        overflow: hidden;
        display: flex;
        flex-direction: column;
        /* Per-pane font settings flow in from the pane wrapper in +page.svelte via
           CSS custom properties.  The fallback chain: pane pref → base pref → inherit. */
        font-family: var(--pane-font-family, inherit);
        font-size: calc(var(--pane-font-size, var(--base-font-size, 14px)) * var(--font-scale, 1));
    }
</style>
