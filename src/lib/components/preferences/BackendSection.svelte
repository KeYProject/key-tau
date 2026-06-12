<script lang="ts">
    import { open as openDialog } from "@tauri-apps/plugin-dialog";
    import Modal from '$lib/components/Modal.svelte';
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

    /** Connection currently edited in the small dialog (a reference into the draft). */
    let editConn = $state<ConnDraft | null>(null);

    /** One-line summary of a connection's parameters. */
    function connSummary(c: ConnDraft): string {
        switch (c.mode) {
            case 'local-tcp':   return `port ${c.localPort}`;
            case 'tcp':         return `${c.host}:${c.tcpPort}`;
            case 'websocket':   return c.wsUrl;
            case 'local-stdin': return 'stdin/stdout';
        }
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
                            <span class="conn-summary" title={connSummary(conn)}>{connSummary(conn)}</span>
                            {#if conn.mode !== 'local-stdin'}
                                <button class="jar-btn" onclick={() => (editConn = conn)}>Edit…</button>
                            {/if}
                        </div>
                    </div>
                {/if}
            </div>
        </label>
    {/each}
</div>

<!-- Connection-parameter dialog (the card row only shows a summary) -->
<Modal open={editConn !== null} onclose={() => (editConn = null)}>
    {#if editConn}
        <h2 class="edit-title">Connection settings</h2>
        {#if editConn.mode === 'local-tcp'}
            <div class="row">
                <div class="field narrow">
                    <label for="conn-local-port">Port</label>
                    <input
                        id="conn-local-port" type="number" class="input"
                        bind:value={editConn.localPort} min="1" max="65535" placeholder="6789"
                    />
                </div>
            </div>
        {:else if editConn.mode === 'tcp'}
            <div class="row">
                <div class="field wide">
                    <label for="conn-host">Host</label>
                    <input
                        id="conn-host" type="text" class="input"
                        bind:value={editConn.host} placeholder="localhost" spellcheck="false"
                    />
                </div>
                <div class="field narrow">
                    <label for="conn-port">Port</label>
                    <input
                        id="conn-port" type="number" class="input"
                        bind:value={editConn.tcpPort} min="1" max="65535" placeholder="6789"
                    />
                </div>
            </div>
        {:else if editConn.mode === 'websocket'}
            <div class="row">
                <div class="field wide">
                    <label for="conn-ws-url">WebSocket URL</label>
                    <input
                        id="conn-ws-url" type="text" class="input"
                        bind:value={editConn.wsUrl} placeholder="ws://localhost:6790" spellcheck="false"
                    />
                </div>
            </div>
        {/if}
        <div class="edit-actions">
            <button class="done-btn" onclick={() => (editConn = null)}>Done</button>
        </div>
    {/if}
</Modal>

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

    /* The shared :global(.input) utility sets width:100%; this needs the
       extra specificity (element + two classes) to size within the row. */
    .setting-row select.conn-select { flex: 0 1 auto; width: auto; min-width: 0; }

    .conn-summary {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 12px;
        font-family: ui-monospace, monospace;
        opacity: 0.6;
    }

    /* ── Connection-parameter dialog ── */
    .edit-title {
        margin: 0 0 14px;
        font-size: 15px;
        font-weight: 600;
        padding-right: 28px; /* room for Modal's × button */
    }

    .edit-actions {
        display: flex;
        justify-content: flex-end;
        margin-top: 14px;
    }

    .done-btn {
        padding: 6px 18px;
        border-radius: 5px;
        font-size: 13px;
        cursor: pointer;
        font-family: inherit;
        background: var(--c-active-outline);
        border: 1px solid transparent;
        color: #000;
        font-weight: 500;
    }

    .done-btn:hover { filter: brightness(1.1); }

    /* The shared .row/.field/.input utilities are provided by
       PreferencesDialog's :global rules and also apply inside this dialog
       (it is rendered within the .content subtree). Give it some width: */
    :global(.modal) .row { min-width: 300px; }
</style>
