<script lang="ts">
    import { BACKENDS } from '$lib/backends/registry';

    type Draft = { flavor: string };
    let { draft }: { draft: Draft } = $props();
</script>

<h3 class="section-label">Backend Type</h3>
<p class="hint">Choose which prover backend this UI will connect to.</p>

<div class="options">
    {#each BACKENDS as b}
        <label class="option">
            <input type="radio" name="flavor" value={b.id} bind:group={draft.flavor} />
            <div class="opt-body">
                <span class="opt-name">{b.label}</span>
                <span class="opt-desc">{b.description}</span>
            </div>
        </label>
    {/each}
</div>
