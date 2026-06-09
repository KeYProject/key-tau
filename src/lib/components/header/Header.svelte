<script lang="ts">
    import ThemeToggle from "./ThemeToggle.svelte";
    import Menu from "./Menu.svelte";
    import FilePicker from "./FilePicker.svelte";
    import type { AppState } from "$lib/AppState.svelte.ts";
    import { kbd } from "$lib/shortcuts";
    import { getCurrentWindow } from "@tauri-apps/api/window";

    function quit() {
        closeMenus();
        getCurrentWindow().close();
    }

    type Props = {
        appState: AppState;
        recentFiles: string[];
        onOpenFile: (path: string) => void;
        onSave: () => void;
        onReopenLast: () => void;
        onOpenPreferences: () => void;
    };

    let { appState, recentFiles, onOpenFile, onSave, onReopenLast, onOpenPreferences }: Props = $props();

    let fileMenuOpen = $state(false);
    let viewMenuOpen = $state(false);
    let themeToggle: ReturnType<typeof ThemeToggle> | undefined = $state();

    function closeMenus() {
        fileMenuOpen = false;
        viewMenuOpen = false;
    }

    function basename(path: string): string {
        return path.split(/[\\/]/).pop() ?? path;
    }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
{#if fileMenuOpen || viewMenuOpen}
    <div class="menu-backdrop" onclick={closeMenus}></div>
{/if}

<header class="header">
    <nav class="menu-bar">
        <div class="menu-item">
            <button
                class="menu-btn"
                class:active={fileMenuOpen}
                onclick={() => { fileMenuOpen = !fileMenuOpen; viewMenuOpen = false; }}
            >
                File
            </button>
            {#if fileMenuOpen}
                <Menu>
                    <ul class="dropdown">
                        <li>
                            <FilePicker action={(p) => { closeMenus(); onOpenFile(p); }}>
                                <span class="menu-label">Open…</span>
                                <span class="menu-shortcut">{kbd("mod+O")}</span>
                            </FilePicker>
                        </li>
                        <li>
                            <button
                                class="dropdown-btn"
                                onclick={() => { closeMenus(); onReopenLast(); }}
                                disabled={recentFiles.length === 0}
                            >
                                <span class="menu-label">Reopen Last File</span>
                                <span class="menu-shortcut">{kbd("mod+shift+O")}</span>
                            </button>
                        </li>
                        {#if recentFiles.length > 0}
                            <li class="separator"></li>
                            <li class="menu-section-label">Recent Files</li>
                            {#each recentFiles as path}
                                <li>
                                    <button class="dropdown-btn" onclick={() => { closeMenus(); onOpenFile(path); }} title={path}>
                                        <span class="menu-label">{basename(path)}</span>
                                    </button>
                                </li>
                            {/each}
                        {/if}
                        <li class="separator"></li>
                        {#if appState.capabilities.hasSave}
                        <li>
                            <button
                                class="dropdown-btn"
                                onclick={() => { closeMenus(); onSave(); }}
                                disabled={!appState.proof}
                            >
                                <span class="menu-label">Save…</span>
                                <span class="menu-shortcut">{kbd("mod+S")}</span>
                            </button>
                        </li>
                        {/if}
                        <li class="separator"></li>
                        <li>
                            <button
                                class="dropdown-btn"
                                onclick={() => { closeMenus(); onOpenPreferences(); }}
                            >
                                <span class="menu-label">Preferences…</span>
                                <span class="menu-shortcut">{kbd("mod+,")}</span>
                            </button>
                        </li>
                        <li class="separator"></li>
                        <li>
                            <button class="dropdown-btn" onclick={quit}>
                                <span class="menu-label">Quit</span>
                                <span class="menu-shortcut">{kbd("mod+Q")}</span>
                            </button>
                        </li>
                    </ul>
                </Menu>
            {/if}
        </div>

        <div class="menu-item">
            <button
                class="menu-btn"
                class:active={viewMenuOpen}
                onclick={() => { viewMenuOpen = !viewMenuOpen; fileMenuOpen = false; }}
            >
                View
            </button>
            {#if viewMenuOpen}
                <Menu>
                    <ul class="dropdown">
                        <li>
                            <button class="dropdown-btn" onclick={() => { themeToggle?.toggle(); closeMenus(); }}>
                                <span class="menu-label">Toggle Theme</span>
                                <span class="menu-shortcut">{kbd("mod+T")}</span>
                            </button>
                        </li>
                    </ul>
                </Menu>
            {/if}
        </div>
    </nav>

    <div class="header-right">
        <ThemeToggle bind:this={themeToggle} />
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

    .dropdown-btn,
    :global(.dropdown li button.btn) {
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
