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

    type Props = {
        appState: any;
        sequent: NodeTextDesc;
    };

    let { appState, sequent }: Props = $props();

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

<div class="tree">
    {#each spans as span, index}
        <span
            onmouseover={() => (hoveredElement = index)}
            onmouseout={() => { if (hoveredElement === index) hoveredElement = null; }}
            onclick={(e) => onClick(e, index)}
            class:span-hover={isMarked(index)}
        >
            {span.content}
        </span>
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
        height: 100%;
        overflow-x: hidden;
        overflow-y: auto;
        word-wrap: break-word;
        overflow-wrap: break-word;
    }

    .tree span {
        display: inline;
        white-space: pre-wrap;
        word-break: break-word;
    }

    .span-hover {
        background-color: gray;
    }

    .action-list {
        display: flex;
        overflow: scroll;
    }
</style>
