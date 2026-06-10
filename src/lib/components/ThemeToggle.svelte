<script lang="ts">
    import { onMount } from "svelte";
    import { theme } from "$lib/core/theme.svelte";

    onMount(() => theme.init());
</script>

<button onclick={() => theme.toggle()} class="theme-btn" title="Toggle theme">
    {theme.current === "dark" ? "☀" : "☾"}
</button>

<style>
    .theme-btn {
        width: 30px;
        height: 30px;
        padding: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 1px solid var(--c-border);
        background: transparent;
        color: var(--c-text);
        border-radius: 6px;
        cursor: pointer;
        font-size: 14px;
        opacity: 0.7;
    }

    .theme-btn:hover {
        opacity: 1;
        border-color: var(--c-border-hover);
        background: var(--c-hover-bg);
    }
</style>
