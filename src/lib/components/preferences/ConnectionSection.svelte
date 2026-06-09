<script lang="ts">
    type Draft = { type: 'local' | 'tcp'; host: string; port: number };
    let { draft }: { draft: Draft } = $props();
</script>

<h3 class="section-label">Server Connection</h3>

<div class="options">
    <label class="option">
        <input type="radio" name="conn" value="local" bind:group={draft.type} />
        <div class="opt-body">
            <span class="opt-name">Local server</span>
            <span class="opt-desc">
                Launch <code>api.jar</code> automatically and communicate via stdin/stdout.
            </span>
        </div>
    </label>
    <label class="option">
        <input type="radio" name="conn" value="tcp" bind:group={draft.type} />
        <div class="opt-body">
            <span class="opt-name">TCP server</span>
            <span class="opt-desc">
                Connect to an already-running server (e.g. started with <code>--server PORT</code>).
            </span>
        </div>
    </label>
</div>

{#if draft.type === 'tcp'}
    <div class="row">
        <div class="field">
            <label for="p-host">Host</label>
            <input
                id="p-host" type="text" class="input"
                bind:value={draft.host} placeholder="localhost"
                spellcheck="false"
            />
        </div>
        <div class="field narrow">
            <label for="p-port">Port</label>
            <input
                id="p-port" type="number" class="input"
                bind:value={draft.port} min="1" max="65535" placeholder="6789"
            />
        </div>
    </div>
    <p class="hint">Start the server with: <code>java -jar api.jar --server {draft.port}</code></p>
{/if}
