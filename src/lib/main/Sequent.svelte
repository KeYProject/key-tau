<script lang="ts">
    import TermTree from "$lib/components/TermTree.svelte";
    import type { Client, NodeId, NodeStatus, NodeTextDesc, PrintOptions } from "../api";
    import { kbd } from "$lib/shortcuts";

    type Props = {
        appState: any;
        /** When set, display this node instead of following appState.active_node. */
        pinnedNodeId?: NodeId | null;
        /**
         * Classification of the displayed node. Controls whether interactive
         * term actions (taclets, macros) are offered to the user.
         * null means "unknown" — the component defaults to allowing all actions.
         */
        nodeStatus?: NodeStatus | null;
    };

    let { appState, pinnedNodeId = null, nodeStatus = null }: Props = $props();

    /** The node whose sequent we display: pinned takes priority over active selection. */
    const effectiveNodeId = $derived(pinnedNodeId ?? appState.active_node);

    let sequent = $state<NodeTextDesc | null>(null);
    let width = $state(120);
    let contentEl: HTMLDivElement | null = $state(null);
    let charWidthEstimatorEl: HTMLSpanElement | null = $state(null);

    // ── Search state ────────────────────────────────────────────────────────

    let showSearch = $state(false);
    let searchQuery = $state("");
    let currentMatchIdx = $state(0);
    let searchInputEl: HTMLInputElement | null = $state(null);

    type Match = { start: number; end: number };

    const matches = $derived.by<Match[]>(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q || !sequent?.sequent) return [];
        const text = sequent.sequent.toLowerCase();
        const result: Match[] = [];
        let pos = 0;
        while (true) {
            const idx = text.indexOf(q, pos);
            if (idx === -1) break;
            result.push({ start: idx, end: idx + q.length });
            pos = idx + 1;
        }
        return result;
    });

    $effect(() => {
        // Reset current match index whenever matches list changes
        matches;
        currentMatchIdx = 0;
    });

    function nextMatch() {
        if (matches.length === 0) return;
        currentMatchIdx = (currentMatchIdx + 1) % matches.length;
    }

    function prevMatch() {
        if (matches.length === 0) return;
        currentMatchIdx = (currentMatchIdx - 1 + matches.length) % matches.length;
    }

    function openSearch() {
        showSearch = true;
        setTimeout(() => searchInputEl?.focus(), 0);
    }

    function closeSearch() {
        showSearch = false;
        searchQuery = "";
    }

    function onSearchKeydown(e: KeyboardEvent) {
        if (e.key === "Escape") {
            closeSearch();
        } else if (e.key === "Enter") {
            e.shiftKey ? prevMatch() : nextMatch();
            e.preventDefault();
        }
    }

    function onWindowKeydown(e: KeyboardEvent) {
        if ((e.metaKey || e.ctrlKey) && e.key === "f") {
            openSearch();
            e.preventDefault();
        }
    }

    // ── Copy to clipboard ───────────────────────────────────────────────────

    let justCopied = $state(false);
    let _copiedTimer: ReturnType<typeof setTimeout> | null = null;

    async function copySequent() {
        const text = sequent?.sequent;
        if (!text) return;
        try {
            await navigator.clipboard.writeText(text);
        } catch {
            // Fallback for webviews without clipboard API permission.
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
        }
        justCopied = true;
        if (_copiedTimer !== null) clearTimeout(_copiedTimer);
        _copiedTimer = setTimeout(() => { justCopied = false; _copiedTimer = null; }, 1200);
    }

    // ── Sequent fetching ────────────────────────────────────────────────────

    async function fetchSequent(client: Client, node: NodeId, w: number): Promise<NodeTextDesc> {
        const options: PrintOptions = {
            unicode: false,
            width: w,
            indentation: 0,
            pure: false,
            termLabels: true,
        };
        return client.goalPrint(node, options);
    }

    $effect(() => {
        if (!contentEl || !charWidthEstimatorEl) return;

        const ro = new ResizeObserver((entries) => {
            const px = entries[0].contentRect.width;
            const charWidth = charWidthEstimatorEl!.offsetWidth;
            const newWidth = Math.floor(px / charWidth);
            console.debug("resize to new width: " + newWidth);
            width = newWidth;
        });

        ro.observe(contentEl);
        return () => ro.disconnect();
    });

    $effect(() => {
        if (appState.proof == null || effectiveNodeId == null) return;

        fetchSequent(appState.client, effectiveNodeId, width)
            .then((seq) => {
                sequent = seq;
            })
            .catch((err) => {
                console.error("fetchSequent failed:", err);
            });
    });
</script>

<svelte:window onkeydown={onWindowKeydown} />

<div class="sequent-container">
    <div class="sequent-header">
        <h3>Sequent</h3>
        <div class="header-btns">
            <button
                class="search-open-btn"
                onclick={copySequent}
                disabled={!sequent?.sequent}
                title="Copy sequent to clipboard"
            >
                {#if justCopied}✓{:else}
                    <svg class="copy-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4">
                        <rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/>
                        <path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/>
                    </svg>
                {/if}
            </button>
            {#if !showSearch}
                <button class="search-open-btn" onclick={openSearch} title="Search ({kbd('mod+F')})">⌕</button>
            {/if}
        </div>
    </div>

    {#if showSearch}
        <div class="search-bar">
            <input
                type="text"
                class="search-input"
                placeholder="Find in sequent…"
                bind:this={searchInputEl}
                bind:value={searchQuery}
                onkeydown={onSearchKeydown}
            />
            <span class="match-count">
                {#if searchQuery.trim()}
                    {matches.length === 0 ? "No matches" : `${currentMatchIdx + 1} / ${matches.length}`}
                {/if}
            </span>
            <button class="search-nav-btn" onclick={prevMatch} disabled={matches.length === 0} title="Previous match ({kbd('shift+Enter')})">‹</button>
            <button class="search-nav-btn" onclick={nextMatch} disabled={matches.length === 0} title="Next match (Enter)">›</button>
            <button class="search-close-btn" onclick={closeSearch} title="Close (Escape)">✕</button>
        </div>
    {/if}

    <div class="sequent-content" bind:this={contentEl}>
        <!-- Invisible element used to measure character width for line-width calculation. -->
        <code class="character-width-estimator" bind:this={charWidthEstimatorEl}>x</code>

        <!-- NOTE: That all of this is on a single line is deliberate: the pre element is whitespace/tab sensitive. -->
        <pre><code>{#if sequent?.sequent && sequent?.terms}{#key sequent}<TermTree {appState} {sequent} {nodeStatus} searchMatches={matches} {currentMatchIdx} />{/key}{:else}<span>{"<no sequent loaded>"}</span>{/if}</code></pre>
    </div>
</div>

<style>
    .sequent-container {
        display: flex;
        flex-direction: column;
        height: 100%;
        overflow: hidden;
    }

    .sequent-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-shrink: 0;
        margin-bottom: 6px;
    }

    .sequent-header h3 {
        margin: 0;
    }

    .header-btns {
        display: flex;
        align-items: center;
        gap: 2px;
    }

    .search-open-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        background: transparent;
        border: none;
        color: var(--c-text);
        cursor: pointer;
        font-size: 1.14em;
        opacity: 0.45;
        padding: 2px 6px;
        border-radius: 4px;
        line-height: 1;
        min-width: 24px;
        height: 22px;
    }

    .search-open-btn:hover:not(:disabled) {
        opacity: 1;
        background: var(--c-hover-bg);
    }

    .search-open-btn:disabled {
        opacity: 0.2;
        cursor: default;
    }

    .copy-icon {
        width: 13px;
        height: 13px;
    }

    .search-bar {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
        margin-bottom: 6px;
        padding: 4px 6px;
        background: var(--c-hover-bg);
        border: 1px solid var(--c-border);
        border-radius: 6px;
    }

    .search-input {
        flex: 1;
        min-width: 0;
        padding: 3px 8px;
        background: var(--c-bg);
        border: 1px solid var(--c-border);
        border-radius: 4px;
        font-size: 0.86em;
        color: var(--c-text);
    }

    .search-input:focus {
        outline: none;
        border-color: var(--c-active-outline);
    }

    .match-count {
        font-size: 0.79em;
        opacity: 0.5;
        white-space: nowrap;
        min-width: 60px;
        text-align: center;
    }

    .search-nav-btn {
        background: transparent;
        border: 1px solid var(--c-border);
        color: var(--c-text);
        cursor: pointer;
        font-size: 1em;
        line-height: 1;
        padding: 2px 7px;
        border-radius: 4px;
    }

    .search-nav-btn:hover:not(:disabled) {
        background: var(--c-panel);
    }

    .search-nav-btn:disabled {
        opacity: 0.3;
        cursor: default;
    }

    .search-close-btn {
        background: transparent;
        border: none;
        color: var(--c-text);
        cursor: pointer;
        font-size: 0.86em;
        opacity: 0.5;
        padding: 2px 5px;
        border-radius: 4px;
    }

    .search-close-btn:hover {
        opacity: 1;
        background: var(--c-panel);
    }

    .sequent-content {
        flex: 1;
        overflow: auto;
    }

    pre {
        margin: 0;
        white-space: pre;
        /* Ensure formula content always uses the pane's configured font (or falls
           back to monospace — matching UA behaviour).  Without this, Panel's
           font-family would cascade here as whatever the global pane setting is,
           which could be a proportional face and break the character-width
           measurement used for line-wrapping. */
        font-family: var(--pane-font-family, monospace);
    }

    code {
        display: block;
        font-family: var(--pane-font-family, monospace);
    }

    .character-width-estimator {
        top: 0;
        left: 0;
        position: absolute;
        visibility: hidden;
    }
</style>
