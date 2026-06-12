<script lang="ts">
    import { open as openDialog } from "@tauri-apps/plugin-dialog";
    import { BACKENDS } from '$lib/backends/registry';
    import { isTauri } from '$lib/core/platform';
    import type { ConnDraft } from './defs/backend';

    type Draft = {
        flavor: string;
        jarPaths: Record<string, string>;
        connections: Record<string, ConnDraft>;
    };
    let { draft }: { draft: Draft } = $props();

    function basename(p: string): string {
        return p.split(/[\\/]/).pop() ?? p;
    }

    async function browseJar(flavor: string) {
        const path = await openDialog({
            multiple: false,
            directory: false,
            filters: [
                { name: "Java Archive", extensions: ["jar"] },
                { name: "All Files",    extensions: ["*"] },
            ],
            title: "Select server JAR",
        });
        if (path != null) draft.jarPaths[flavor] = path;
    }

    function clearJar(flavor: string) {
        draft.jarPaths[flavor] = "";
    }

    const MODES = [
        { value: 'local-tcp',   label: 'Local server — TCP',   desktopOnly: true },
        { value: 'local-stdin', label: 'Local server — stdin', desktopOnly: true },
        { value: 'tcp',         label: 'External TCP server',  desktopOnly: true },
        { value: 'websocket',   label: 'WebSocket server',     desktopOnly: false },
    ].filter((m) => isTauri || !m.desktopOnly);
</script>

<h3 class="section-label">Backend</h3>
<p class="hint">
    Choose which prover backend this UI connects to. Each backend keeps its own
    server JAR and connection settings.
    {#if !isTauri}
        Running in a browser: only WebSocket connections are available
        (start the server with <code>--websocket</code>).
    {/if}
</p>

<div class="options">
    {#each BACKENDS as b}
        {@const jar = draft.jarPaths[b.id] ?? ""}
        {@const conn = draft.connections[b.id]}
        <label class="option" class:selected={draft.flavor === b.id}>
            <input type="radio" name="flavor" value={b.id} bind:group={draft.flavor} />
            <div class="opt-body">
                <span class="opt-name">{b.label}</span>
                <span class="opt-desc">{b.description}</span>

                <!-- Per-backend settings — selected backend only -->
                {#if draft.flavor === b.id && conn}
                    <!-- svelte-ignore a11y_click_events_have_key_events -->
                    <!-- svelte-ignore a11y_no_static_element_interactions -->
                    <div class="settings" onclick={(e) => e.preventDefault()}>
                        {#if isTauri}
                            <div class="setting-row">
                                <span class="setting-label">Server JAR</span>
                                {#if jar}
                                    <span class="jar-path" title={jar}>{basename(jar)}</span>
                                    <button class="jar-btn" onclick={() => browseJar(b.id)}>Change…</button>
                                    <button class="jar-btn jar-clear" onclick={() => clearJar(b.id)} title="Remove JAR">✕</button>
                                {:else}
                                    <span class="jar-none">none</span>
                                    <button class="jar-btn jar-set" onclick={() => browseJar(b.id)}>Select JAR…</button>
                                {/if}
                            </div>
                        {/if}

                        <div class="setting-row">
                            <span class="setting-label">Connection</span>
                            <select class="input conn-select" bind:value={conn.mode}>
                                {#each MODES as m}
                                    <option value={m.value}>{m.label}</option>
                                {/each}
                            </select>

                            {#if conn.mode === 'local-tcp'}
                                <input
                                    type="number" class="input port-input" title="Port"
                                    bind:value={conn.localPort} min="1" max="65535" placeholder="6789"
                                />
                            {:else if conn.mode === 'tcp'}
                                <input
                                    type="text" class="input host-input" title="Host"
                                    bind:value={conn.host} placeholder="localhost" spellcheck="false"
                                />
                                <input
                                    type="number" class="input port-input" title="Port"
                                    bind:value={conn.tcpPort} min="1" max="65535" placeholder="6789"
                                />
                            {:else if conn.mode === 'websocket'}
                                <input
                                    type="text" class="input url-input" title="WebSocket URL"
                                    bind:value={conn.wsUrl} placeholder="ws://localhost:6790" spellcheck="false"
                                />
                            {/if}
                        </div>
                    </div>
                {/if}
            </div>
        </label>
    {/each}
</div>

<style>
    .option.selected {
        border-color: var(--c-active-outline);
        background: rgba(80, 200, 120, 0.06);
    }

    /* Per-backend settings block below the description inside the option card */
    .settings {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-top: 8px;
        padding-top: 7px;
        border-top: 1px solid var(--c-border);
    }

    .setting-row {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .setting-label {
        width: 76px;
        font-size: 11px;
        opacity: 0.5;
        flex-shrink: 0;
        font-weight: 500;
        text-transform: uppercase;
        letter-spacing: 0.3px;
    }

    .jar-path {
        flex: 1;
        font-size: 12px;
        font-family: ui-monospace, monospace;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        opacity: 0.85;
        min-width: 0;
    }

    .jar-none {
        flex: 1;
        font-size: 12px;
        opacity: 0.3;
        font-style: italic;
    }

    .jar-btn {
        padding: 2px 8px;
        background: transparent;
        border: 1px solid var(--c-border);
        border-radius: 4px;
        color: var(--c-text);
        font-size: 11px;
        cursor: pointer;
        white-space: nowrap;
        opacity: 0.7;
        flex-shrink: 0;
        font-family: inherit;
    }

    .jar-btn:hover { opacity: 1; background: var(--c-hover-bg); }

    .jar-set {
        border-color: var(--c-active-outline);
        opacity: 0.85;
    }
    .jar-set:hover { opacity: 1; }

    .jar-clear { padding: 2px 6px; }

    /* The shared :global(.input) utility sets width:100%; these need the
       extra specificity (element + two classes) to size the row correctly. */
    .setting-row select.conn-select { flex: 2 1 0; width: auto; min-width: 140px; }
    .setting-row input.port-input   { flex: 0 0 76px; width: 76px; }
    .setting-row input.host-input   { flex: 1 1 0; width: auto; min-width: 90px; }
    .setting-row input.url-input    { flex: 3 1 0; width: auto; min-width: 0; }
</style>
