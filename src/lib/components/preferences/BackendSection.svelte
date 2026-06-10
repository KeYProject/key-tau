<script lang="ts">
    import { open as openDialog } from "@tauri-apps/plugin-dialog";
    import { BACKENDS } from '$lib/backends/registry';
    import { isTauri } from '$lib/core/platform';

    type Draft = { flavor: string; jarPaths: Record<string, string> };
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
</script>

<h3 class="section-label">Backend Type</h3>
<p class="hint">Choose which prover backend this UI will connect to.</p>

<div class="options">
    {#each BACKENDS as b}
        {@const jar = draft.jarPaths[b.id] ?? ""}
        <label class="option" class:selected={draft.flavor === b.id}>
            <input type="radio" name="flavor" value={b.id} bind:group={draft.flavor} />
            <div class="opt-body">
                <span class="opt-name">{b.label}</span>
                <span class="opt-desc">{b.description}</span>
                <!-- JAR row — selected backend only; spawning JARs needs the desktop shell -->
                {#if isTauri && draft.flavor === b.id}
                    <!-- svelte-ignore a11y_click_events_have_key_events -->
                    <!-- svelte-ignore a11y_no_static_element_interactions -->
                    <div class="jar-row" onclick={(e) => e.preventDefault()}>
                        <span class="jar-label">Server JAR</span>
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
            </div>
        </label>
    {/each}
</div>

<style>
    .option.selected {
        border-color: var(--c-active-outline);
        background: rgba(80, 200, 120, 0.06);
    }

    /* JAR row sits below the description inside the option card */
    .jar-row {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-top: 8px;
        padding-top: 7px;
        border-top: 1px solid var(--c-border);
    }

    .jar-label {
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
</style>
