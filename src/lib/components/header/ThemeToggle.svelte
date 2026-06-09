<script lang="ts">
    import { onMount } from "svelte";

    type Theme = "dark" | "light";
    let theme: Theme = $state("dark");

    function applyTheme(t: Theme) {
        theme = t;
        document.documentElement.dataset.theme = t;
        localStorage.setItem("theme", t);
    }

    export function toggle() {
        applyTheme(theme === "dark" ? "light" : "dark");
    }

    onMount(() => {
        const saved = localStorage.getItem("theme") as Theme | null;
        if (saved === "dark" || saved === "light") {
            applyTheme(saved);
        } else {
            applyTheme(window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
        }
    });
</script>

<button onclick={toggle} class="theme-btn" title="Toggle theme">
    {theme === "dark" ? "☀" : "☾"}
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
