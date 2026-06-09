<script lang="ts">
    import { open } from "@tauri-apps/plugin-dialog";
    import type { Snippet } from "svelte";

    type Props = {
        action: (path: string) => void;
        children: Snippet;
    };

    let { action, children }: Props = $props();

    async function openPicker() {
        const path = await open({
            multiple: false,
            directory: false,
            filters: [
                { name: "Key files", extensions: ["key", "proof", "sol"] },
                { name: "All Files", extensions: ["*"] },
            ],
        });

        if (path != null) action(path);
    }
</script>

<button class="btn" onclick={openPicker}>{@render children()}</button>

<style>
    .btn {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 5px 14px;
        background: transparent;
        border: none;
        color: var(--c-text);
        font-size: 13px;
        cursor: pointer;
        text-align: left;
        border-radius: 0;
        box-shadow: none;
    }

    .btn:hover {
        background: var(--c-hover-bg);
    }
</style>
