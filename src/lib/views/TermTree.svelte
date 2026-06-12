<script lang="ts">
    import type { AppState } from "$lib/core/AppState.svelte.ts";
    import {
        type NodeStatus,
        type TermActionDesc,
        type NodeTextSpan,
        type NodeTextDesc,
        type TermActionId,
        TermActionKind,
    } from "$lib/core/api";
    import ContextMenu from "$lib/components/ContextMenu.svelte";
    import { copyText } from "$lib/core/clipboard";

    type Match = { start: number; end: number };

    type Props = {
        appState: AppState;
        sequent: NodeTextDesc;
        /**
         * Classification of the node whose sequent is shown.
         *  open   → taclets + macros allowed
         *  inner  → macros only (server is still queried)
         *  closed → no actions; server is NOT queried
         *  null   → unknown, treat as open
         */
        nodeStatus?: NodeStatus | null;
        searchMatches?: Match[];
        currentMatchIdx?: number;
    };

    let { appState, sequent, nodeStatus = null, searchMatches = [], currentMatchIdx = 0 }: Props = $props();

    // ── Term span expansion ───────────────────────────────────────────────────

    type Span = {
        content: string;
        spans: number[];
        textStart: number;
    };

    function expandTerms(
        seq: string,
        terms: NodeTextSpan[],
        startIndex: number,
        textStart: number,
    ): Span[] {
        // A term without sub-terms is a single span that highlights itself on hover.
        if (!terms || terms.length === 0)
            return [{ content: seq, spans: [startIndex], textStart }];
        // Sort a copy — the original may be a Svelte 5 reactive proxy that we must not mutate.
        const sorted = [...terms].sort((a, b) => a.start - b.start);

        let output: Span[] = [];
        let outerSpans: number[] = [];
        let pos = 0;

        for (const term of sorted) {
            if (pos !== term.start) {
                outerSpans.push(output.length);
                output.push({
                    content: seq.slice(pos, term.start),
                    spans: [],
                    textStart: textStart + pos,
                });
            }

            const s = seq.slice(term.start, term.end);
            if (s.length !== 0) {
                const subterms = expandTerms(
                    s,
                    term.children || [],
                    startIndex + output.length,
                    textStart + term.start,
                );
                output = output.concat(subterms);
            }

            pos = term.end;
        }

        if (pos < seq.length) {
            outerSpans.push(output.length);
            output.push({
                content: seq.slice(pos),
                spans: [],
                textStart: textStart + pos,
            });
        }

        const endIndex = startIndex + output.length;
        for (const index of outerSpans) {
            for (let i = startIndex; i < endIndex; i++) {
                output[index].spans.push(i);
            }
        }

        return output;
    }

    const spans = $derived(expandTerms(sequent.sequent, sequent.terms, 0, 0));
    let hoveredElement = $state<number | null>(null);

    function isMarked(index: number) {
        if (hoveredElement === null) return false;
        return spans[hoveredElement].spans.includes(index);
    }

    function spanOverlaps(span: Span, mStart: number, mEnd: number): boolean {
        return mStart < span.textStart + span.content.length && mEnd > span.textStart;
    }

    function isMatchSpan(index: number): boolean {
        return searchMatches.some((m) => spanOverlaps(spans[index], m.start, m.end));
    }

    function isCurrentMatch(index: number): boolean {
        if (searchMatches.length === 0 || currentMatchIdx >= searchMatches.length) return false;
        const m = searchMatches[currentMatchIdx];
        return spanOverlaps(spans[index], m.start, m.end);
    }

    // Scroll current match into view whenever it changes
    let treeEl: HTMLDivElement | null = $state(null);

    $effect(() => {
        currentMatchIdx;
        searchMatches;
        if (!treeEl) return;
        const el = treeEl.querySelector<HTMLElement>(".span-match-current");
        el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });

    // ── Menu data model ───────────────────────────────────────────────────────

    /** A single clickable item */
    type LeafItem = { kind: 'item'; label: string; action: TermActionId };
    /** A folder that opens a submenu on hover */
    type SubItem  = { kind: 'sub';  label: string; children: LeafItem[] };
    /** A dimmed section header (non-clickable) */
    type Header   = { kind: 'header'; label: string };
    /** Separator line */
    type Sep      = { kind: 'sep' };
    /** Copy-term entry */
    type CopyItem = { kind: 'copy' };

    type MenuItem = LeafItem | SubItem | Header | Sep | CopyItem;

    /** Rules shown directly in the popup before overflowing into a submenu. */
    const FLAT_THRESHOLD = 8;
    /** Maximum entries per "More rules" submenu before another one is added. */
    const SUBMENU_CAPACITY = 25;

    function actionName(action: TermActionDesc): string {
        if (action.displayName) return action.displayName;
        const afterColon = action.commandId.id.split(":")[1] ?? action.commandId.id;
        return afterColon.split(" ")[0];
    }

    /**
     * The first FLAT_THRESHOLD rules are listed directly in the popup.
     * The rest overflow into a "More rules" submenu; when that submenu is full
     * (SUBMENU_CAPACITY entries), another "More rules" submenu is added to the
     * main popup.
     */
    function buildGroup(actions: TermActionDesc[]): (LeafItem | SubItem)[] {
        if (actions.length === 0) return [];

        const leaves: LeafItem[] = actions.map(a => ({
            kind: 'item',
            label: actionName(a),
            action: a.commandId,
        }));

        if (leaves.length <= FLAT_THRESHOLD) return leaves;

        const result: (LeafItem | SubItem)[] = leaves.slice(0, FLAT_THRESHOLD);
        const rest = leaves.slice(FLAT_THRESHOLD);
        for (let i = 0; i < rest.length; i += SUBMENU_CAPACITY) {
            const chunk = rest.slice(i, i + SUBMENU_CAPACITY);
            const n = i / SUBMENU_CAPACITY;
            result.push({
                kind: 'sub',
                label: n === 0 ? 'More rules' : `More rules (${n + 1})`,
                children: chunk,
            });
        }
        return result;
    }

    type Actions = {
        taclets: TermActionDesc[];
        macros:  TermActionDesc[];
        other:   TermActionDesc[];
    };

    type ContextMenuState = {
        open: boolean;
        x: number;
        y: number;
        /** Index of the clicked span piece (for "Copy term"). */
        clickedIndex: number;
        actions: Actions;
    };

    let contextMenuState = $state<ContextMenuState>({
        open: false,
        x: 0,
        y: 0,
        clickedIndex: -1,
        actions: { taclets: [], macros: [], other: [] },
    });

    /**
     * Text of the term the clicked piece belongs to — the same region the hover
     * highlight marks: for a gap piece this is the whole enclosing term, for a
     * childless term it is just that term.
     */
    function clickedTermText(): string {
        const idx = contextMenuState.clickedIndex;
        if (idx < 0 || idx >= spans.length) return "";
        const group = spans[idx].spans.length > 0 ? spans[idx].spans : [idx];
        return [...group].sort((a, b) => a - b).map((i) => spans[i].content).join("");
    }

    async function copyTerm() {
        const text = clickedTermText();
        closeMenu();
        if (text) await copyText(text);
    }

    /** Build the final list of MenuItems to render. */
    const menuItems = $derived.by((): MenuItem[] => {
        const { taclets, macros, other } = contextMenuState.actions;
        const total = taclets.length + macros.length + other.length;

        if (total === 0) {
            return [
                { kind: 'item', label: 'No rules applicable', action: null as any },
                { kind: 'sep' },
                { kind: 'copy' },
            ];
        }

        const items: MenuItem[] = [];

        function addSection(label: string, actions: TermActionDesc[]) {
            if (actions.length === 0) return;
            if (items.length > 0) items.push({ kind: 'sep' });
            items.push({ kind: 'header', label });
            // Keep the server's order: position-specific (find) rules come first,
            // generic no-find rules last. Sorting alphabetically would bury the
            // relevant rules in the overflow submenu.
            items.push(...buildGroup(actions));
        }

        addSection('Taclets', taclets);
        addSection('Macros',  macros);
        addSection('Other',   other);

        items.push({ kind: 'sep' });
        items.push({ kind: 'copy' });

        return items;
    });

    function onClick(event: MouseEvent, index: number) {
        // Closed leaves have no applicable rules; don't bother the server,
        // but still offer the menu so "Copy term" remains available.
        if (nodeStatus === "closed") {
            contextMenuState = {
                open: true,
                x: event.pageX,
                y: event.pageY,
                clickedIndex: index,
                actions: { taclets: [], macros: [], other: [] },
            };
            return;
        }

        const textStart = spans[index].textStart;
        appState.client
            .goalActions(sequent.id, textStart)
            .then((actions: TermActionDesc[]) => {
                // Inner nodes: only macros may apply (no taclets, no "other").
                const isInner = nodeStatus === "inner";

                contextMenuState = {
                    open: true,
                    x: event.pageX,
                    y: event.pageY,
                    clickedIndex: index,
                    actions: {
                        taclets: isInner ? [] : actions.filter((a) => a.kind === TermActionKind.Taclet),
                        macros:  actions.filter((a) => a.kind === TermActionKind.Macro),
                        other:   isInner ? [] : actions.filter(
                            (a) => a.kind !== TermActionKind.Taclet && a.kind !== TermActionKind.Macro,
                        ),
                    },
                };
            });
    }

    // ── "More rules" submenu ──────────────────────────────────────────────
    // Rendered position:fixed so it escapes the scrollable popup (a CSS
    // :hover submenu inside an overflow container would be clipped).

    let openSub = $state<SubItem | null>(null);
    let subTop = $state(0);
    let subLeft = $state(0);
    let subEl: HTMLDivElement | null = $state(null);
    let _subCloseTimer: ReturnType<typeof setTimeout> | null = null;

    function openSubmenu(e: MouseEvent, item: SubItem) {
        cancelCloseSub();
        const row = (e.currentTarget as HTMLElement).getBoundingClientRect();
        subTop = row.top - 4;
        subLeft = row.right + 2;
        openSub = item;
    }

    // Clamp the submenu into the viewport once it has been rendered.
    $effect(() => {
        if (!openSub || !subEl) return;
        const r = subEl.getBoundingClientRect();
        const margin = 8;
        if (r.right > window.innerWidth) {
            subLeft = Math.max(margin, window.innerWidth - r.width - margin);
        }
        if (r.bottom > window.innerHeight) {
            subTop = Math.max(margin, window.innerHeight - r.height - margin);
        }
    });

    function scheduleCloseSub() {
        cancelCloseSub();
        _subCloseTimer = setTimeout(() => { openSub = null; }, 250);
    }

    function cancelCloseSub() {
        if (_subCloseTimer !== null) { clearTimeout(_subCloseTimer); _subCloseTimer = null; }
    }

    function closeMenu() {
        contextMenuState.open = false;
        openSub = null;
        cancelCloseSub();
    }

    function applyAction(id: TermActionId) {
        if (!id) return; // "No rules applicable" sentinel
        closeMenu();
        appState.client
            .applyAction(id)
            .then((ok: boolean) => {
                if (ok) appState.proofTreeChanged.notify();
                else    console.error("failed to apply rule");
            })
            .catch((_err: Error) => {});
    }
</script>

<div class="tree" bind:this={treeEl}>
    {#each spans as span, index}
        <!-- A real inline <span> (not <button>): buttons are atomic inline boxes
             and cannot flow multi-line content (e.g. program blocks inside
             modalities), which scrambled the printed layout. -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <span
            class="piece"
            role="button"
            tabindex="0"
            onmouseover={() => (hoveredElement = index)}
            onfocus={() => (hoveredElement = index)}
            onmouseout={() => { if (hoveredElement === index) hoveredElement = null; }}
            onblur={() => { if (hoveredElement === index) hoveredElement = null; }}
            onclick={(e) => onClick(e, index)}
            class:span-hover={isMarked(index)}
            class:span-match={isMatchSpan(index)}
            class:span-match-current={isCurrentMatch(index)}
            class:no-action={nodeStatus === "closed"}
        >{span.content}</span>
    {/each}

    <ContextMenu
        open={contextMenuState.open}
        onClose={closeMenu}
        positionX={contextMenuState.x}
        positionY={contextMenuState.y}
    >
        {#each menuItems as item}
            {#if item.kind === 'copy'}
                <button class="menu-item" onclick={copyTerm}>
                    <span>Copy term</span>
                    <span class="menu-hint">⧉</span>
                </button>

            {:else if item.kind === 'sep'}
                <div class="menu-sep" role="separator"></div>

            {:else if item.kind === 'header'}
                <div class="menu-header">{item.label}</div>

            {:else if item.kind === 'item'}
                <button
                    class="menu-item"
                    class:menu-empty={!item.action}
                    onclick={() => applyAction(item.action)}
                    disabled={!item.action}
                >
                    {item.label}
                </button>

            {:else if item.kind === 'sub'}
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <!-- svelte-ignore a11y_click_events_have_key_events -->
                <div
                    class="menu-item menu-has-sub"
                    class:sub-open={openSub === item}
                    onmouseenter={(e) => openSubmenu(e, item)}
                    onmouseleave={scheduleCloseSub}
                    onclick={(e) => openSubmenu(e, item)}
                >
                    <span>{item.label}</span>
                    <span class="menu-arrow">▶</span>
                </div>
            {/if}
        {/each}

        {#if openSub}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div
                class="menu-submenu"
                style="top:{subTop}px; left:{subLeft}px;"
                bind:this={subEl}
                onmouseenter={cancelCloseSub}
                onmouseleave={scheduleCloseSub}
            >
                {#each openSub.children as child}
                    <button
                        class="menu-item"
                        onclick={() => applyAction(child.action)}
                    >
                        {child.label}
                    </button>
                {/each}
            </div>
        {/if}
    </ContextMenu>
</div>

<style>
    /* ── Span buttons ─────────────────────────────────────────────────────── */
    .tree {
        padding: 10px;
        border-radius: 6px;
    }

    /* Plain inline spans: text (incl. embedded newlines from the layouter)
       flows exactly as the LogicPrinter produced it. */
    .piece {
        display: inline;
        white-space: pre;
        cursor: pointer;
        border-radius: 2px;
    }

    .piece:focus-visible {
        outline: 1px solid var(--c-active-outline, #4a7fd4);
        outline-offset: 1px;
    }

    /* Closed-leaf nodes have no applicable rules — don't imply interactivity. */
    .piece.no-action {
        cursor: default;
    }

    .piece.span-hover {
        background-color: var(--c-span-hover);
    }

    .piece.span-match {
        background-color: rgba(255, 200, 0, 0.25);
        border-radius: 2px;
    }

    .piece.span-match-current {
        background-color: rgba(255, 160, 0, 0.55);
        border-radius: 2px;
        outline: 1px solid rgba(255, 160, 0, 0.8);
        outline-offset: 1px;
    }

    /* ── Menu items ───────────────────────────────────────────────────────── */
    .menu-sep {
        height: 1px;
        background: var(--c-border, #444);
        margin: 3px 0;
    }

    .menu-header {
        padding: 4px 12px 2px;
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.07em;
        text-transform: uppercase;
        color: var(--c-text-muted, #888);
        pointer-events: none;
    }

    .menu-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        padding: 5px 12px;
        background: none;
        border: none;
        border-radius: 0;
        color: var(--c-text, #eee);
        font: inherit;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        box-sizing: border-box;
    }

    .menu-item:hover,
    .menu-item:focus-visible {
        background: var(--c-accent, #4a7fd4);
        color: #fff;
        outline: none;
    }

    .menu-item.menu-empty,
    .menu-item:disabled {
        color: var(--c-text-muted, #888);
        cursor: default;
    }

    .menu-item.menu-empty:hover,
    .menu-item:disabled:hover {
        background: none;
        color: var(--c-text-muted, #888);
    }

    /* ── Submenu ──────────────────────────────────────────────────────────── */
    .menu-has-sub {
        /* give the arrow a consistent gap */
        gap: 8px;
    }

    .menu-arrow {
        font-size: 9px;
        opacity: 0.7;
        flex-shrink: 0;
    }

    .menu-hint {
        font-size: 11px;
        opacity: 0.5;
        flex-shrink: 0;
        margin-left: 12px;
    }

    /* position:fixed escapes the scrollable popup; clamped by the $effect. */
    .menu-submenu {
        position: fixed;
        background: var(--c-panel-2, #2a2a2a);
        border: 1px solid var(--c-border, #444);
        border-radius: 6px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        min-width: 180px;
        max-width: 340px;
        max-height: calc(100vh - 16px);
        overflow-y: auto;
        padding: 4px 0;
        z-index: 1001;
    }

    /* Highlight the parent row while its submenu is open */
    .menu-item.sub-open {
        background: var(--c-accent, #4a7fd4);
        color: #fff;
    }
</style>
