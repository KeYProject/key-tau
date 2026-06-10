<script lang="ts">
    import { TOOLBAR_ACTIONS, type ActionContext } from "$lib/actions/registry";
    import { kbd } from "$lib/core/shortcuts";

    let { ctx }: { ctx: ActionContext } = $props();
</script>

<div class="toolbar">
    {#each TOOLBAR_ACTIONS as action (action.id)}
        {#if action.visible?.(ctx) ?? true}
            {#if action.toolbar?.sep}
                <div class="toolbar-sep"></div>
            {/if}
            {#if action.toolbar?.component}
                <action.toolbar.component {ctx} />
            {:else}
                <button
                    class="tb-btn"
                    onclick={() => action.run(ctx)}
                    disabled={!(action.enabled?.(ctx) ?? true)}
                    title={action.shortcut ? `${action.label} (${kbd(action.shortcut)})` : action.label}
                >
                    {#if action.icon}
                        <svg
                            class="tb-icon"
                            viewBox="0 0 16 16"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.5"
                        >
                            <!-- eslint-disable-next-line svelte/no-at-html-tags — icons come from local action defs -->
                            {@html action.icon}
                        </svg>
                    {/if}
                    {action.toolbar?.label ?? action.label}
                </button>
            {/if}
        {/if}
    {/each}
</div>

<style>
    .toolbar {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 5px 10px;
        background: var(--c-panel);
        border-bottom: 1px solid var(--c-border);
        flex-shrink: 0;
    }

    .toolbar-sep {
        width: 1px;
        height: 20px;
        background: var(--c-border);
        margin: 0 4px;
        flex-shrink: 0;
    }

    .tb-btn {
        display: flex;
        align-items: center;
        gap: 5px;
        padding: 4px 9px;
        background: transparent;
        border: 1px solid transparent;
        border-radius: 5px;
        color: var(--c-text);
        font-size: 12.5px;
        cursor: pointer;
        opacity: 0.75;
        transition: opacity 100ms, background 100ms, border-color 100ms;
        white-space: nowrap;
    }

    .tb-btn:hover:not(:disabled) {
        opacity: 1;
        background: var(--c-hover-bg);
        border-color: var(--c-border);
    }

    .tb-btn:disabled {
        opacity: 0.3;
        cursor: not-allowed;
    }

    .tb-icon {
        width: 14px;
        height: 14px;
        flex-shrink: 0;
    }
</style>
