<script lang="ts">
    import Modal from "$lib/Modal.svelte";
    import { preferences, FONT_FAMILIES, type Preferences } from "$lib/preferences";
    import type { ConnectionConfig } from "$lib/api";
    import {
        type BackendFlavor,
        BACKEND_LABELS,
        BACKEND_DESCRIPTIONS,
    } from "$lib/backend";

    type Props = {
        open: boolean;
        /** Called only when the saved connection config differs from the previous one. */
        onApply: (config: ConnectionConfig) => void;
        onClose: () => void;
    };

    let { open, onApply, onClose }: Props = $props();

    type Tab = "server" | "fonts";
    let activeTab = $state<Tab>("server");

    // ── Backend flavor ────────────────────────────────────────────────────────
    let draftFlavor = $state<BackendFlavor>("key-rust");

    const FLAVOR_OPTIONS: { value: BackendFlavor }[] = [
        { value: "key-rust" },
        { value: "key-java" },
        { value: "keyther-solidity" },
    ];

    // ── Connection draft (flat — avoids discriminated-union binding issues) ──
    let connType = $state<"local" | "tcp">("local");
    let connHost = $state("localhost");
    let connPort = $state(6789);

    // ── Font draft (deep clone so Cancel leaves the store unchanged) ─────────
    let draftFonts = $state<Preferences["fonts"]>(structuredClone($preferences.fonts));

    // Re-sync draft whenever the dialog is opened.
    $effect(() => {
        if (open) {
            const p = $preferences;
            draftFlavor = p.flavor;
            connType = p.connection.type;
            if (p.connection.type === "tcp") {
                connHost = p.connection.host;
                connPort = p.connection.port;
            } else {
                connHost = "localhost";
                connPort = 6789;
            }
            draftFonts = structuredClone(p.fonts);
            activeTab = "server";
        }
    });

    function buildConn(): ConnectionConfig {
        if (connType === "tcp") {
            return {
                type: "tcp",
                host: connHost.trim() || "localhost",
                port: Number(connPort) || 6789,
            };
        }
        return { type: "local" };
    }

    function save() {
        const prevConn = $preferences.connection;
        const conn = buildConn();
        preferences.set({ connection: conn, flavor: draftFlavor, fonts: draftFonts });
        if (JSON.stringify(prevConn) !== JSON.stringify(conn)) {
            onApply(conn);
        }
        onClose();
    }

    const PANES = [
        { key: "tree"    as const, label: "Proof Tree" },
        { key: "sequent" as const, label: "Sequent"    },
        { key: "goals"   as const, label: "Goals"      },
    ];
</script>

<Modal {open} onclose={onClose} closeOnBackdrop={false}>
    <div class="pref">
        <h2 class="pref-title">Preferences</h2>

        <div class="pref-body">
            <!-- ── Sidebar ── -->
            <nav class="sidebar">
                <button
                    class="tab"
                    class:active={activeTab === "server"}
                    onclick={() => (activeTab = "server")}
                >
                    <span class="icon">⇌</span> Server
                </button>
                <button
                    class="tab"
                    class:active={activeTab === "fonts"}
                    onclick={() => (activeTab = "fonts")}
                >
                    <span class="icon">Aa</span> Fonts
                </button>
            </nav>

            <!-- ── Content ── -->
            <div class="content">

                {#if activeTab === "server"}
                    <!-- ── Server tab ── -->
                    <h3 class="section-label">Backend Type</h3>
                    <p class="hint">Choose which prover backend this UI will connect to.</p>

                    <div class="options">
                        {#each FLAVOR_OPTIONS as { value }}
                            <label class="option">
                                <input type="radio" name="flavor" {value} bind:group={draftFlavor} />
                                <div class="opt-body">
                                    <span class="opt-name">{BACKEND_LABELS[value]}</span>
                                    <span class="opt-desc">{BACKEND_DESCRIPTIONS[value]}</span>
                                </div>
                            </label>
                        {/each}
                    </div>

                    <h3 class="section-label" style="margin-top: 16px;">Server Connection</h3>

                    <div class="options">
                        <label class="option">
                            <input type="radio" name="conn" value="local" bind:group={connType} />
                            <div class="opt-body">
                                <span class="opt-name">Local server</span>
                                <span class="opt-desc">
                                    Launch <code>api.jar</code> automatically and communicate via stdin/stdout.
                                </span>
                            </div>
                        </label>
                        <label class="option">
                            <input type="radio" name="conn" value="tcp" bind:group={connType} />
                            <div class="opt-body">
                                <span class="opt-name">TCP server</span>
                                <span class="opt-desc">
                                    Connect to an already-running server (e.g. started with <code>--server PORT</code>).
                                </span>
                            </div>
                        </label>
                    </div>

                    {#if connType === "tcp"}
                        <div class="row">
                            <div class="field">
                                <label for="p-host">Host</label>
                                <input
                                    id="p-host" type="text" class="input"
                                    bind:value={connHost} placeholder="localhost"
                                    spellcheck="false"
                                />
                            </div>
                            <div class="field narrow">
                                <label for="p-port">Port</label>
                                <input
                                    id="p-port" type="number" class="input"
                                    bind:value={connPort} min="1" max="65535" placeholder="6789"
                                />
                            </div>
                        </div>
                        <p class="hint">Start the server with: <code>java -jar api.jar --server {connPort}</code></p>
                    {/if}

                {:else}
                    <!-- ── Fonts tab ── -->
                    <h3 class="section-label">Global Font</h3>
                    <p class="hint">Applies to all panes unless a pane has its own override.</p>
                    <div class="row">
                        <div class="field wide">
                            <label for="gf-fam">Family</label>
                            <select id="gf-fam" class="input" bind:value={draftFonts.global.family}>
                                {#each FONT_FAMILIES as f}
                                    <option value={f.value}>{f.label}</option>
                                {/each}
                            </select>
                        </div>
                        <div class="field narrow">
                            <label for="gf-sz">Size (px)</label>
                            <input
                                id="gf-sz" type="number" class="input"
                                bind:value={draftFonts.global.size} min="8" max="32" step="1"
                            />
                        </div>
                    </div>

                    <h3 class="section-label" style="margin-top: 20px;">Per-pane Overrides</h3>
                    <p class="hint">Enable a pane to use a different font from the global setting.</p>

                    <div class="pane-list">
                        {#each PANES as { key, label }}
                            {@const pf = draftFonts[key]}
                            <div class="pane-card" class:on={pf.useOverride}>
                                <label class="check-row">
                                    <input type="checkbox" bind:checked={pf.useOverride} />
                                    <span class="pane-name">{label}</span>
                                    {#if !pf.useOverride}
                                        <span class="using-global">using global</span>
                                    {/if}
                                </label>
                                <div class="row" class:dim={!pf.useOverride}>
                                    <div class="field wide">
                                        <select class="input" bind:value={pf.font.family} disabled={!pf.useOverride}>
                                            {#each FONT_FAMILIES as f}
                                                <option value={f.value}>{f.label}</option>
                                            {/each}
                                        </select>
                                    </div>
                                    <div class="field narrow">
                                        <input
                                            type="number" class="input"
                                            bind:value={pf.font.size} min="8" max="32" step="1"
                                            disabled={!pf.useOverride}
                                        />
                                    </div>
                                </div>
                            </div>
                        {/each}
                    </div>
                {/if}

            </div>
        </div>

        <div class="actions">
            <button class="btn-cancel" onclick={onClose}>Cancel</button>
            <button class="btn-save" onclick={save}>Save</button>
        </div>
    </div>
</Modal>

<style>
    .pref {
        min-width: 520px;
    }

    .pref-title {
        margin: 0 0 14px;
        font-size: 15px;
        font-weight: 600;
        /* leave room for Modal's built-in × close button */
        padding-right: 28px;
    }

    /* ── Layout ── */
    .pref-body {
        display: flex;
        border: 1px solid var(--c-border);
        border-radius: 8px;
        overflow: hidden;
        min-height: 270px;
    }

    .sidebar {
        width: 120px;
        flex-shrink: 0;
        background: var(--c-panel-2);
        border-right: 1px solid var(--c-border);
        padding: 8px;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .tab {
        display: flex;
        align-items: center;
        gap: 7px;
        padding: 7px 8px;
        background: transparent;
        border: none;
        border-radius: 5px;
        color: var(--c-text);
        font-size: 13px;
        font-family: inherit;
        cursor: pointer;
        opacity: 0.65;
        width: 100%;
        text-align: left;
    }

    .tab:hover { opacity: 0.9; background: var(--c-hover-bg); }
    .tab.active { opacity: 1; background: var(--c-hover-bg); font-weight: 500; }

    .icon {
        display: inline-block;
        width: 18px;
        text-align: center;
    }

    .content {
        flex: 1;
        padding: 16px 20px;
        overflow-y: auto;
    }

    /* ── Typography ── */
    .section-label {
        margin: 0 0 8px;
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        opacity: 0.45;
    }

    .hint {
        margin: 0 0 12px;
        font-size: 12px;
        opacity: 0.5;
        line-height: 1.4;
    }

    /* ── Connection options ── */
    .options {
        display: flex;
        flex-direction: column;
        gap: 7px;
        margin-bottom: 16px;
    }

    .option {
        display: flex;
        align-items: flex-start;
        gap: 9px;
        padding: 9px 11px;
        border: 1px solid var(--c-border);
        border-radius: 6px;
        cursor: pointer;
        transition: background 80ms;
    }

    .option:has(input:checked) {
        border-color: var(--c-active-outline);
        background: rgba(80, 200, 120, 0.06);
    }

    .option input[type="radio"] {
        margin-top: 3px;
        flex-shrink: 0;
        accent-color: var(--c-active-outline);
    }

    .opt-body {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .opt-name  { font-size: 13px; font-weight: 500; }
    .opt-desc  { font-size: 12px; opacity: 0.5; line-height: 1.35; }

    /* ── Form layout ── */
    .row {
        display: flex;
        gap: 10px;
        margin-bottom: 10px;
        align-items: flex-end;
    }

    .field {
        display: flex;
        flex-direction: column;
        gap: 4px;
        flex: 1;
    }

    .field.wide   { flex: 2; }
    .field.narrow { flex: 0 0 80px; }

    .field > label {
        font-size: 11px;
        opacity: 0.55;
        font-weight: 500;
    }

    .input {
        padding: 5px 8px;
        background: var(--c-hover-bg);
        border: 1px solid var(--c-border);
        border-radius: 5px;
        color: var(--c-text);
        font-family: inherit;
        font-size: 13px;
        width: 100%;
        box-sizing: border-box;
    }

    .input:focus { outline: none; border-color: var(--c-active-outline); }
    .input:disabled { opacity: 0.35; cursor: not-allowed; }

    /* ── Pane overrides ── */
    .pane-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .pane-card {
        border: 1px solid var(--c-border);
        border-radius: 6px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        transition: border-color 80ms;
    }

    .pane-card.on { border-color: var(--c-border-hover); }

    .check-row {
        display: flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
    }

    .check-row input[type="checkbox"] {
        flex-shrink: 0;
        accent-color: var(--c-active-outline);
    }

    .pane-name { font-size: 13px; font-weight: 500; }

    .using-global {
        font-size: 11px;
        opacity: 0.4;
        font-style: italic;
        margin-left: 2px;
    }

    .dim { opacity: 0.4; }

    /* ── Footer actions ── */
    .actions {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 14px;
        padding-top: 12px;
        border-top: 1px solid var(--c-border);
    }

    .btn-cancel,
    .btn-save {
        padding: 6px 18px;
        border-radius: 5px;
        font-size: 13px;
        cursor: pointer;
        font-family: inherit;
    }

    .btn-cancel {
        background: transparent;
        border: 1px solid var(--c-border);
        color: var(--c-text);
    }

    .btn-cancel:hover { background: var(--c-hover-bg); }

    .btn-save {
        background: var(--c-active-outline);
        border: 1px solid transparent;
        color: #000;
        font-weight: 500;
    }

    .btn-save:hover { filter: brightness(1.1); }
</style>
