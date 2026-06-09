<script lang="ts">
    let { children } = $props();
</script>

<div class="menu">
    {@render children?.()}
</div>

<style>
    .menu {
        position: absolute;
        top: 100%;
        left: 0;
        z-index: 100;
        background: var(--c-panel);
        border: 1px solid var(--c-border);
        border-radius: 6px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
        min-width: 200px;
        overflow: hidden;
    }
</style>
