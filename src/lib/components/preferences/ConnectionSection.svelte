<script lang="ts">
    type Draft = {
        mode: 'local-stdin' | 'local-tcp' | 'tcp';
        host: string;
        tcpPort: number;
        localPort: number;
    };
    let { draft }: { draft: Draft } = $props();
</script>

<h3 class="section-label">Server Connection</h3>

<div class="options">

    <!-- ── Local stdin ── -->
    <label class="option">
        <input type="radio" name="conn" value="local-stdin" bind:group={draft.mode} />
        <div class="opt-body">
            <span class="opt-name">Local server — stdin</span>
            <span class="opt-desc">
                Spawn the JAR (<code>--std</code>) and communicate over stdin/stdout.
                Configure the JAR for each backend in the <strong>Backend</strong> tab.
            </span>
        </div>
    </label>

    <!-- ── Local TCP ── -->
    <label class="option">
        <input type="radio" name="conn" value="local-tcp" bind:group={draft.mode} />
        <div class="opt-body">
            <span class="opt-name">Local server — TCP</span>
            <span class="opt-desc">
                Spawn the JAR (<code>--server PORT</code>) and connect via TCP on localhost.
                Preferred: survives UI restarts without restarting the server.
            </span>
            {#if draft.mode === 'local-tcp'}
                <!-- svelte-ignore a11y_click_events_have_key_events -->
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <div class="inline-field" onclick={(e) => e.preventDefault()}>
                    <label for="p-local-port">Port</label>
                    <input
                        id="p-local-port" type="number" class="input port-input"
                        bind:value={draft.localPort} min="1" max="65535" placeholder="6789"
                    />
                </div>
            {/if}
        </div>
    </label>

    <!-- ── External TCP ── -->
    <label class="option">
        <input type="radio" name="conn" value="tcp" bind:group={draft.mode} />
        <div class="opt-body">
            <span class="opt-name">External TCP server</span>
            <span class="opt-desc">
                Connect to an already-running server (e.g. started manually with <code>--server PORT</code>).
                No JAR needed.
            </span>
            {#if draft.mode === 'tcp'}
                <!-- svelte-ignore a11y_click_events_have_key_events -->
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <div class="inline-fields" onclick={(e) => e.preventDefault()}>
                    <div class="inline-field wide">
                        <label for="p-host">Host</label>
                        <input
                            id="p-host" type="text" class="input"
                            bind:value={draft.host} placeholder="localhost"
                            spellcheck="false"
                        />
                    </div>
                    <div class="inline-field">
                        <label for="p-tcp-port">Port</label>
                        <input
                            id="p-tcp-port" type="number" class="input port-input"
                            bind:value={draft.tcpPort} min="1" max="65535" placeholder="6789"
                        />
                    </div>
                </div>
            {/if}
        </div>
    </label>

</div>

<style>
    .inline-fields {
        display: flex;
        gap: 8px;
        margin-top: 8px;
        padding-top: 7px;
        border-top: 1px solid var(--c-border);
    }

    .inline-field {
        display: flex;
        flex-direction: column;
        gap: 3px;
        margin-top: 8px;
        padding-top: 7px;
        border-top: 1px solid var(--c-border);
    }

    /* When inside inline-fields, no extra top border/margin */
    .inline-fields .inline-field {
        margin-top: 0;
        padding-top: 0;
        border-top: none;
        flex: 1;
    }

    .inline-fields .inline-field.wide { flex: 2; }

    .inline-field > label {
        font-size: 11px;
        opacity: 0.55;
        font-weight: 500;
    }

    .port-input { max-width: 90px; }
</style>
