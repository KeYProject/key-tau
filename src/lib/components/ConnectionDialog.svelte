<script lang="ts">
    import Modal from "$lib/Modal.svelte";
    import type { ConnectionConfig } from "$lib/api";

    type Props = {
        open: boolean;
        currentConfig: ConnectionConfig;
        onApply: (config: ConnectionConfig) => void;
        onClose: () => void;
    };

    let { open, currentConfig, onApply, onClose }: Props = $props();

    // Local draft state — only committed when the user clicks Apply.
    let mode = $state<"local" | "tcp">(currentConfig.type);
    let host = $state(currentConfig.type === "tcp" ? currentConfig.host : "localhost");
    let port = $state(currentConfig.type === "tcp" ? currentConfig.port : 6789);

    // Keep draft in sync if the dialog is reopened with a different config.
    $effect(() => {
        mode = currentConfig.type;
        if (currentConfig.type === "tcp") {
            host = currentConfig.host;
            port = currentConfig.port;
        }
    });

    function apply() {
        const config: ConnectionConfig =
            mode === "tcp" ? { type: "tcp", host: host.trim(), port } : { type: "local" };
        onApply(config);
        onClose();
    }
</script>

<Modal {open} onclose={onClose}>
    <h2 class="dialog-title">Connection Settings</h2>

    <div class="options">
        <label class="option">
            <input type="radio" name="mode" value="local" bind:group={mode} />
            <div class="option-content">
                <span class="option-label">Local server</span>
                <span class="option-desc">Launch <code>api.jar</code> automatically and communicate via stdin/stdout.</span>
            </div>
        </label>

        <label class="option">
            <input type="radio" name="mode" value="tcp" bind:group={mode} />
            <div class="option-content">
                <span class="option-label">TCP server</span>
                <span class="option-desc">Connect to an already-running KeY server (e.g. started with <code>--server PORT</code>).</span>
            </div>
        </label>
    </div>

    {#if mode === "tcp"}
        <div class="tcp-fields">
            <div class="field">
                <label for="tcp-host">Host</label>
                <input
                    id="tcp-host"
                    type="text"
                    class="text-input"
                    bind:value={host}
                    placeholder="localhost"
                    spellcheck="false"
                />
            </div>
            <div class="field field-port">
                <label for="tcp-port">Port</label>
                <input
                    id="tcp-port"
                    type="number"
                    class="text-input"
                    bind:value={port}
                    min="1"
                    max="65535"
                    placeholder="6789"
                />
            </div>
        </div>
        <p class="hint">
            Start the server with: <code>java -jar api.jar --server {port}</code>
        </p>
    {/if}

    <div class="actions">
        <button class="btn-cancel" onclick={onClose}>Cancel</button>
        <button class="btn-apply" onclick={apply}>Apply</button>
    </div>
</Modal>

<style>
    .dialog-title {
        margin: 0 0 18px;
        font-size: 15px;
        font-weight: 600;
    }

    .options {
        display: flex;
        flex-direction: column;
        gap: 10px;
        margin-bottom: 16px;
    }

    .option {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        cursor: pointer;
        padding: 10px 12px;
        border: 1px solid var(--c-border);
        border-radius: 6px;
        transition: background 100ms;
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

    .option-content {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .option-label {
        font-size: 13px;
        font-weight: 500;
    }

    .option-desc {
        font-size: 12px;
        opacity: 0.55;
        line-height: 1.4;
    }

    .tcp-fields {
        display: flex;
        gap: 12px;
        margin-bottom: 8px;
    }

    .field {
        display: flex;
        flex-direction: column;
        gap: 4px;
        flex: 1;
    }

    .field-port {
        flex: 0 0 100px;
    }

    .field label {
        font-size: 12px;
        opacity: 0.6;
        font-weight: 500;
    }

    .text-input {
        padding: 6px 9px;
        background: var(--c-hover-bg);
        border: 1px solid var(--c-border);
        border-radius: 5px;
        font-size: 13px;
        color: var(--c-text);
        font-family: inherit;
    }

    .text-input:focus {
        outline: none;
        border-color: var(--c-active-outline);
    }

    .hint {
        margin: 0 0 16px;
        font-size: 12px;
        opacity: 0.5;
    }

    .actions {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 16px;
        padding-top: 14px;
        border-top: 1px solid var(--c-border);
    }

    .btn-cancel,
    .btn-apply {
        padding: 6px 16px;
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

    .btn-cancel:hover {
        background: var(--c-hover-bg);
    }

    .btn-apply {
        background: var(--c-active-outline);
        border: 1px solid transparent;
        color: #000;
        font-weight: 500;
    }

    .btn-apply:hover {
        filter: brightness(1.1);
    }
</style>
