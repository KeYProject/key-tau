<script lang="ts">
    import ThemeToggle from "./ThemeToggle.svelte";
    import Menu from "./Menu.svelte";
    import { MENUS, menuActions, type ActionContext } from "$lib/actions/registry";
    import { kbd } from "$lib/core/shortcuts";

    let { ctx }: { ctx: ActionContext } = $props();

    /** Id of the currently open menu, or null. */
    let openMenu = $state<string | null>(null);

    function toggleMenu(id: string) {
        openMenu = openMenu === id ? null : id;
    }

    function runAction(run: () => unknown) {
        openMenu = null;
        run();
    }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
{#if openMenu !== null}
    <div class="menu-backdrop" onclick={() => (openMenu = null)}></div>
{/if}

<header class="header">
    <nav class="menu-bar">
        <span class="brand">KeY-τ</span>
        {#each MENUS as menu (menu.id)}
            {@const actions = menuActions(menu.id)}
            <div class="menu-item">
                <button
                    class="menu-btn"
                    class:active={openMenu === menu.id}
                    onclick={() => toggleMenu(menu.id)}
                >
                    {menu.label}
                </button>
                {#if openMenu === menu.id}
                    <Menu>
                        <ul class="dropdown">
                            {#each actions as action, i (action.id)}
                                {#if action.visible?.(ctx) ?? true}
                                    {#if i > 0 && action.menu!.group !== actions[i - 1].menu!.group}
                                        <li class="separator"></li>
                                    {/if}
                                    {#if action.items}
                                        <!-- Dynamic section (e.g. recent files) -->
                                        <li class="menu-section-label">{action.label}</li>
                                        {#each action.items(ctx) as item (item.id)}
                                            <li>
                                                <button
                                                    class="dropdown-btn"
                                                    onclick={() => runAction(item.run)}
                                                    title={item.title}
                                                >
                                                    <span class="menu-label">{item.label}</span>
                                                </button>
                                            </li>
                                        {/each}
                                    {:else}
                                        <li>
                                            <button
                                                class="dropdown-btn"
                                                onclick={() => runAction(() => action.run(ctx))}
                                                disabled={!(action.enabled?.(ctx) ?? true)}
                                            >
                                                <span class="menu-label">{action.label}</span>
                                                {#if action.shortcut}
                                                    <span class="menu-shortcut">{kbd(action.shortcut)}</span>
                                                {/if}
                                            </button>
                                        </li>
                                    {/if}
                                {/if}
                            {/each}
                        </ul>
                    </Menu>
                {/if}
            </div>
        {/each}
    </nav>

    <div class="header-right">
        <ThemeToggle />
    </div>
</header>

<style>
    .menu-backdrop {
        position: fixed;
        inset: 0;
        z-index: 50;
    }

    .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 36px;
        padding: 0 8px 0 0;
        background: var(--c-panel);
        border-bottom: 1px solid var(--c-border);
        flex-shrink: 0;
        position: relative;
        z-index: 60;
    }

    .menu-bar {
        display: flex;
        align-items: stretch;
        height: 100%;
    }

    .brand {
        display: flex;
        align-items: center;
        padding: 0 12px 0 14px;
        font-size: 13px;
        font-weight: 650;
        letter-spacing: 0.3px;
        user-select: none;
        border-right: 1px solid var(--c-border);
        margin-right: 4px;
    }

    .menu-item {
        position: relative;
    }

    .menu-btn {
        height: 100%;
        padding: 0 12px;
        background: transparent;
        border: none;
        color: var(--c-text);
        font-size: 13px;
        cursor: pointer;
        opacity: 0.85;
        border-radius: 0;
    }

    .menu-btn:hover,
    .menu-btn.active {
        opacity: 1;
        background: var(--c-hover-bg);
    }

    .header-right {
        display: flex;
        align-items: center;
        gap: 6px;
        padding-right: 4px;
    }

    .dropdown {
        min-width: 200px;
        list-style: none;
        margin: 0;
        padding: 4px 0;
    }

    .dropdown li {
        display: block;
    }

    .dropdown-btn {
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

    .dropdown-btn:hover {
        background: var(--c-hover-bg);
    }

    .dropdown-btn:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .menu-label {
        flex: 1;
    }

    .menu-shortcut {
        font-size: 11px;
        opacity: 0.45;
        margin-left: 16px;
    }

    .separator {
        height: 1px;
        background: var(--c-border);
        margin: 4px 0;
    }

    .menu-section-label {
        padding: 2px 14px;
        font-size: 11px;
        opacity: 0.45;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        pointer-events: none;
    }
</style>
