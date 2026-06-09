<script lang="ts">
    import {
        type TermActionDesc,
        type NodeTextSpan,
        type NodeTextDesc,
        type TermActionId,
        TermActionKind,
    } from "$lib/api";
    import RuleList from "./sequent/RuleList.svelte";
    import ContextMenu from "./ContextMenu.svelte";

    type Match = { start: number; end: number };

    type Props = {
        appState: any;
        sequent: NodeTextDesc;
        searchMatches?: Match[];
        currentMatchIdx?: number;
    };

    let { appState, sequent, searchMatches = [], currentMatchIdx = 0 }: Props = $props();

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
        if (!terms) return [];
        terms.sort((a, b) => a.start - b.start);

        let output: Span[] = [];
        let outerSpans: number[] = [];
        let pos = 0;

        for (const term of terms) {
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

    const spans = expandTerms(sequent.sequent, sequent.terms, 0, 0);
    let hoveredElement = $state<number | null>(null);

    function isMarked(index: number) {
        if (hoveredElement === null) return false;
        return spans[hoveredElement].spans.includes(index);
    }

    type Actions = {
        taclets: TermActionDesc[];
        macros: TermActionDesc[];
        other: TermActionDesc[];
    };

    type ContextMenuState = {
        open: boolean;
        x: number;
        y: number;
        actions: Actions;
    };

    let contextMenuState = $state<ContextMenuState>({
        open: false,
        x: 0,
        y: 0,
        actions: { taclets: [], macros: [], other: [] },
    });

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

    function actionName(action: TermActionDesc): string {
        if (action.displayName) return action.displayName;
        const afterColon = action.commandId.id.split(":")[1] ?? action.commandId.id;
        return afterColon.split(" ")[0];
    }

    function onClick(event: MouseEvent, index: number) {
        const textStart = spans[index].textStart;

        appState.client
            .goalActions(sequent.id, textStart)
            .then((actions: TermActionDesc[]) => {
                contextMenuState = {
                    open: true,
                    x: event.pageX,
                    y: event.pageY,
                    actions: {
                        taclets: actions.filter((a) => a.kind === TermActionKind.Taclet),
                        macros: actions.filter((a) => a.kind === TermActionKind.Macro),
                        other: actions.filter(
                            (a) => a.kind !== TermActionKind.Taclet && a.kind !== TermActionKind.Macro,
                        ),
                    },
                };
            });
    }

    function applyAction(id: TermActionId) {
        contextMenuState.open = false;

        appState.client
            .applyAction(id)
            .then((ok: boolean) => {
                if (ok) {
                    appState.proofTreeChanged.notify();
                } else {
                    console.error("failed to apply rule");
                }
            })
            .catch((err: Error) => {
                // TODO: Post error to error widget.
            });
    }
</script>

<div class="tree" bind:this={treeEl}>
    {#each spans as span, index}
        <button
            type="button"
            onmouseover={() => (hoveredElement = index)}
            onfocus={() => (hoveredElement = index)}
            onmouseout={() => { if (hoveredElement === index) hoveredElement = null; }}
            onblur={() => { if (hoveredElement === index) hoveredElement = null; }}
            onclick={(e) => onClick(e, index)}
            class:span-hover={isMarked(index)}
            class:span-match={isMatchSpan(index)}
            class:span-match-current={isCurrentMatch(index)}
        >{span.content}</button>
    {/each}

    <ContextMenu
        open={contextMenuState.open}
        onClose={() => (contextMenuState.open = false)}
        positionX={contextMenuState.x}
        positionY={contextMenuState.y}
    >
        <div class="action-list">
            <RuleList
                name={"Taclet"}
                actions={contextMenuState.actions.taclets}
                onApply={(action) => applyAction(action.commandId)}
                {actionName}
            />
            <RuleList
                name={"Macros"}
                actions={contextMenuState.actions.macros}
                onApply={(action) => applyAction(action.commandId)}
                {actionName}
            />
            <RuleList
                name={"Other"}
                actions={contextMenuState.actions.other}
                onApply={(action) => applyAction(action.commandId)}
                {actionName}
            />
        </div>
    </ContextMenu>
</div>

<style>
    .tree {
        padding: 10px;
        border-radius: 6px;
        /* No overflow management here — .sequent-content (overflow: auto) handles
           scrolling.  Clipping or forced wrapping here caused characters from long
           server-formatted lines to appear on the wrong visual line. */
    }

    .tree button {
        display: inline;
        /* Must match the <pre> ancestor so server-formatted line breaks are the
           ONLY breaks.  pre-wrap (the old value) allowed additional wrapping at the
           container edge, shifting closing braces and other tokens up a line. */
        white-space: pre;
        background: none;
        border: none;
        padding: 0;
        margin: 0;
        color: inherit;
        font: inherit;
        cursor: pointer;
        border-radius: 2px;
    }

    /* Use .tree button.cls to beat the .tree button { background: none } rule */
    .tree button.span-hover {
        background-color: var(--c-span-hover);
    }

    .tree button.span-match {
        background-color: rgba(255, 200, 0, 0.25);
        border-radius: 2px;
    }

    .tree button.span-match-current {
        background-color: rgba(255, 160, 0, 0.55);
        border-radius: 2px;
        outline: 1px solid rgba(255, 160, 0, 0.8);
        outline-offset: 1px;
    }

    .action-list {
        display: flex;
        overflow: scroll;
    }
</style>
