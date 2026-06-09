<script lang="ts">
    import { untrack } from "svelte";
    import type { Client, NodeId, NodeStatus, ProofId, TreeNodeDesc } from "$lib/api";
    import ContextMenu from "$lib/components/ContextMenu.svelte";
    import NodeInfo from "$lib/components/proof_tree/NodeInfo.svelte";

    type Props = {
        appState: any;
        onOpenInTab?: (nodeId: NodeId, label: string, status: NodeStatus) => void;
        onOpenInSplit?: (nodeId: NodeId, label: string, status: NodeStatus) => void;
    };

    let { appState, onOpenInTab, onOpenInSplit }: Props = $props();

    /** Derive NodeStatus from a node's display name. */
    function nodeStatus(node: TreeNodeDesc): NodeStatus {
        const s = statusFromName(node.name);
        return s === "open" ? "open" : s === "closed" ? "closed" : "inner";
    }

    function nodeTabLabel(node: TreeNodeDesc): string {
        const name = node.name.length > 20 ? node.name.slice(0, 18) + '…' : node.name;
        return `#${node.id.nodeId} ${name}`;
    }

    // ── Types ──────────────────────────────────────────────────────────────

    type RealNode = {
        kind: "real";
        node: TreeNodeDesc;
        depth: number;        // visual indentation (flat for chains)
        logicalDepth: number; // used for collapse range — always increments
        expanded: boolean;
        loading: boolean;
        hasChildren: boolean | null; // null = unknown until first expand attempt
        isChainNode: boolean; // true for single-child chain nodes — no toggle shown
    };

    type VirtualNode = {
        kind: "virtual";
        label: string;
        depth: number;
        logicalDepth: number;
    };

    type FlatNode = RealNode | VirtualNode;

    // ── Virtual scroll constants ───────────────────────────────────────────

    const ROW_HEIGHT = 32;
    const OVERSCAN = 25;
    // Max nodes to auto-follow in a linear chain without user interaction
    const MAX_CHAIN = 300;

    // ── State ──────────────────────────────────────────────────────────────

    let nodes = $state<FlatNode[]>([]);
    let searchQuery = $state("");
    let isInitialLoading = $state(false);

    let scrollTop = $state(0);
    let viewportHeight = $state(500);
    let containerEl: HTMLDivElement | null = $state(null);

    type CtxMenu = {
        open: boolean;
        x: number;
        y: number;
        node: TreeNodeDesc | null;
        pruning: boolean;
        pruneError: string | null;
    };
    let ctxMenu = $state<CtxMenu>({
        open: false, x: 0, y: 0, node: null, pruning: false, pruneError: null,
    });

    // ── Node-info hover pane ───────────────────────────────────────────────

    let hoveredNode = $state<TreeNodeDesc | null>(null);
    let tacletPaneOpen = $state(true);
    let _hoverTimer: ReturnType<typeof setTimeout> | null = null;
    // Suppress hover changes during scroll (elastic scroll re-creates rows, firing
    // spurious mouseenter/mouseleave events that make NodeInfo flicker).
    let _isScrolling = false;
    let _scrollEndTimer: ReturnType<typeof setTimeout> | null = null;

    function onNodeHoverEnter(node: TreeNodeDesc) {
        if (_isScrolling) return;
        if (_hoverTimer !== null) { clearTimeout(_hoverTimer); _hoverTimer = null; }
        _hoverTimer = setTimeout(() => { hoveredNode = node; _hoverTimer = null; }, 180);
    }

    function onNodeHoverLeave() {
        if (_hoverTimer !== null) { clearTimeout(_hoverTimer); _hoverTimer = null; }
    }

    // ── Virtual scroll derived ─────────────────────────────────────────────

    const visibleNodes = $derived.by(() => {
        const query = searchQuery.trim().toLowerCase();
        if (query) {
            // In search mode: filter the full list (no virtual scroll)
            return nodes
                .map((n, i) => ({ n, i }))
                .filter(({ n }) => {
                    if (n.kind === "virtual") return false;
                    return (
                        n.node.name.toLowerCase().includes(query) ||
                        n.node.id.nodeId.toString().includes(query)
                    );
                });
        }
        const first = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
        const last = Math.min(nodes.length, Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT) + OVERSCAN);
        return nodes.slice(first, last).map((n, i) => ({ n, i: first + i }));
    });

    const totalHeight = $derived(nodes.length * ROW_HEIGHT);
    const spacerTop = $derived(
        searchQuery.trim()
            ? 0
            : Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN) * ROW_HEIGHT,
    );

    // ── Helpers ────────────────────────────────────────────────────────────

    function statusFromName(name: string): "open" | "closed" | "unknown" {
        const up = name.toUpperCase();
        if (up.includes("OPEN")) return "open";
        if (up.includes("CLOSED")) return "closed";
        return "unknown";
    }

    // Leaf nodes are terminal proof goals — they cannot have children.
    function isLeafNode(node: TreeNodeDesc): boolean {
        const s = statusFromName(node.name);
        return s === "open" || s === "closed";
    }

    function isActive(node: TreeNodeDesc) {
        return String(appState.active_node?.nodeId) === String(node.id.nodeId);
    }

    function makeReal(node: TreeNodeDesc, depth: number, logicalDepth: number, isChainNode = false): RealNode {
        return { kind: "real", node, depth, logicalDepth, expanded: false, loading: false, hasChildren: null, isChainNode };
    }

    // ── Lazy expand / collapse ─────────────────────────────────────────────

    // Fetch children and flatten linear chains automatically (up to MAX_CHAIN).
    // Returns the flat node list to insert, already depth-adjusted.
    async function fetchExpanded(
        client: Client,
        proof: ProofId,
        node: TreeNodeDesc,
        baseDepth: number,
        baseLogicalDepth: number,
        budget: number,
    ): Promise<FlatNode[]> {
        if (budget <= 0) return [];
        const children: TreeNodeDesc[] = await client.proofTreeChildren(proof, node.id);

        if (children.length === 0) return [];

        if (children.length === 1) {
            // Linear chain: same visual depth, logical depth increments
            const child = children[0];
            const childNode = makeReal(child, baseDepth, baseLogicalDepth + 1, true);
            const deeper = await fetchExpanded(client, proof, child, baseDepth, baseLogicalDepth + 1, budget - 1);
            if (deeper.length > 0) childNode.expanded = true;
            return [childNode, ...deeper];
        }

        // Branch: both depths increment
        const result: FlatNode[] = [];
        for (let i = 0; i < children.length; i++) {
            result.push({ kind: "virtual", label: `Branch ${i + 1}`, depth: baseDepth + 1, logicalDepth: baseLogicalDepth + 1 });
            result.push(makeReal(children[i], baseDepth + 2, baseLogicalDepth + 2));
        }
        return result;
    }

    async function expandNode(index: number) {
        const item = nodes[index];
        if (item.kind !== "real" || item.loading) return;

        item.loading = true;
        try {
            const children = await fetchExpanded(
                appState.client,
                appState.proof,
                item.node,
                item.depth,
                item.logicalDepth,
                MAX_CHAIN,
            );
            // Re-look up item by index after await to guard against concurrent mutations
            const current = nodes[index];
            if (current?.kind !== "real" || current.node.id.nodeId !== item.node.id.nodeId) return;
            current.hasChildren = children.length > 0;
            if (children.length > 0) {
                current.expanded = true;
                nodes.splice(index + 1, 0, ...children);
            } else {
                current.expanded = false;
            }
        } catch (err) {
            console.error("Failed to expand node:", err);
        } finally {
            item.loading = false;
        }
    }

    function collapseNode(index: number) {
        const item = nodes[index];
        if (item.kind !== "real") return;
        item.expanded = false;

        const ld = item.logicalDepth;
        let end = index + 1;
        while (end < nodes.length && nodes[end].logicalDepth > ld) end++;
        nodes.splice(index + 1, end - index - 1);
    }

    function toggleNode(index: number) {
        const item = nodes[index];
        if (item.kind !== "real") return;
        if (item.expanded) {
            collapseNode(index);
        } else {
            expandNode(index);
        }
    }

    // ── Context menu ───────────────────────────────────────────────────────

    function openCtxMenu(e: MouseEvent, node: TreeNodeDesc) {
        e.preventDefault();
        ctxMenu = { open: true, x: e.clientX, y: e.clientY, node, pruning: false, pruneError: null };
    }

    async function pruneNode() {
        if (!ctxMenu.node) return;
        ctxMenu.pruning = true;
        ctxMenu.pruneError = null;
        try {
            await appState.client.proofPruneTo(ctxMenu.node.id);
            ctxMenu.open = false;
            appState.proofTreeChanged.notify();
        } catch (err: any) {
            ctxMenu.pruneError = err.toString();
            ctxMenu.pruning = false;
        }
    }

    // ── Initial load + auto-navigation ────────────────────────────────────

    async function loadRoot(client: Client, proof: ProofId) {
        isInitialLoading = true;
        nodes = [];
        try {
            const root = await client.proofTreeRoot(proof);
            const rootNode = makeReal(root, 0, 0);
            nodes = [rootNode];
            // Auto-expand root to show something useful
            await expandNode(0);
        } finally {
            isInitialLoading = false;
        }
    }

    function findNextOpenGoal(): NodeId | null {
        for (const item of nodes) {
            if (item.kind !== "real") continue;
            if (statusFromName(item.node.name) === "open") return item.node.id;
        }
        return null;
    }

    $effect(() => {
        appState.proofTreeChanged.count; // re-run whenever notify() is called
        if (appState.proof == null) {
            nodes = [];
            return;
        }
        loadRoot(appState.client, appState.proof).then(() => {
            const next = findNextOpenGoal();
            if (next) {
                appState.active_node = next;
                appState.active_node_status = "open";
            }
        });
    });

    // ── Scroll tracking ────────────────────────────────────────────────────

    $effect(() => {
        if (!containerEl) return;
        const ro = new ResizeObserver((entries) => {
            viewportHeight = entries[0].contentRect.height;
        });
        ro.observe(containerEl);
        return () => ro.disconnect();
    });

    function onScroll(e: Event) {
        scrollTop = (e.target as HTMLElement).scrollTop;
        // Mark scrolling active and cancel any pending hover change.
        _isScrolling = true;
        if (_hoverTimer !== null) { clearTimeout(_hoverTimer); _hoverTimer = null; }
        if (_scrollEndTimer !== null) clearTimeout(_scrollEndTimer);
        // After 120 ms of no scroll events, allow hover to work again.
        _scrollEndTimer = setTimeout(() => { _isScrolling = false; _scrollEndTimer = null; }, 120);
    }

    // Scroll active node into view.
    // viewportHeight is read inside untrack() so that taclet-pane resize events
    // (which update viewportHeight via ResizeObserver) do NOT re-trigger this
    // scroll — only genuine node-selection or tree changes should scroll.
    $effect(() => {
        if (!containerEl || !appState.active_node) return;
        const idx = nodes.findIndex(
            (n) => n.kind === "real" && String(n.node.id.nodeId) === String(appState.active_node?.nodeId),
        );
        if (idx === -1) return;
        const top = idx * ROW_HEIGHT;
        const bottom = top + ROW_HEIGHT;
        untrack(() => {
            if (!containerEl) return;
            const vh = viewportHeight;
            if (top < containerEl.scrollTop || bottom > containerEl.scrollTop + vh) {
                containerEl.scrollTop = top - vh / 2 + ROW_HEIGHT / 2;
            }
        });
    });
</script>

<div class="tree-container">
    <div class="tree-header">
        <h3>Proof Tree</h3>
        <span class="node-count">{nodes.length} nodes</span>
    </div>

    <div class="search-row">
        <input
            type="text"
            class="search-input"
            placeholder="Search by name or ID…"
            bind:value={searchQuery}
        />
        {#if searchQuery}
            <button class="clear-btn" onclick={() => (searchQuery = "")}>✕</button>
        {/if}
    </div>

    {#if isInitialLoading}
        <div class="loading-banner">Loading proof tree…</div>
    {:else}
        <div
            class="scroll-viewport"
            bind:this={containerEl}
            onscroll={onScroll}
        >
            {#if searchQuery.trim()}
                <!-- Search results: plain list, no virtual scroll needed -->
                <div class="search-results">
                    {#if visibleNodes.length === 0}
                        <div class="empty-msg">No matching nodes</div>
                    {:else}
                        {#each visibleNodes as { n, i }}
                            {#if n.kind === "real"}
                                <button
                                    class="node-row"
                                    class:active={isActive(n.node)}
                                    class:open={statusFromName(n.node.name) === "open"}
                                    class:closed={statusFromName(n.node.name) === "closed"}
                                    onclick={() => { appState.active_node = n.node.id; appState.active_node_status = nodeStatus(n.node); }}
                                    oncontextmenu={(e) => openCtxMenu(e, n.node)}
                                    onmouseenter={() => onNodeHoverEnter(n.node)}
                                    onmouseleave={onNodeHoverLeave}
                                >
                                    <span class="status-dot status-{statusFromName(n.node.name)}"></span>
                                    <span class="node-label">
                                        <span class="node-id">{n.node.id.nodeId}</span>
                                        {n.node.name}
                                    </span>
                                </button>
                            {/if}
                        {/each}
                    {/if}
                </div>
            {:else}
                <!-- Virtual scroll: spacer + visible slice -->
                <div class="virtual-list" style="height: {totalHeight}px;">
                    <div style="transform: translateY({spacerTop}px);">
                        {#each visibleNodes as { n, i } (n.kind === "real" ? n.node.id.nodeId : `v-${i}`)}
                            <div class="row" style="height: {ROW_HEIGHT}px;">
                                {#if n.kind === "real"}
                                    <div
                                        class="indent"
                                        style="width: {Math.min(n.depth * 12, 180) + 8}px; flex-shrink: 0;"
                                    ></div>
                                    <!-- Toggle only on branch points — never on chain nodes or leaf goals -->
                                    {#if n.isChainNode || isLeafNode(n.node)}
                                        <span class="toggle-placeholder"></span>
                                    {:else}
                                        <button
                                            class="toggle-btn"
                                            onclick={() => toggleNode(i)}
                                            title={n.expanded ? "Collapse" : "Expand"}
                                        >
                                            {#if n.loading}
                                                <span class="spinner">⟳</span>
                                            {:else if n.expanded}
                                                ▾
                                            {:else if n.hasChildren === false}
                                                &nbsp;
                                            {:else}
                                                ▸
                                            {/if}
                                        </button>
                                    {/if}
                                    <button
                                        class="node-row"
                                        class:active={isActive(n.node)}
                                        class:open={statusFromName(n.node.name) === "open"}
                                        class:closed={statusFromName(n.node.name) === "closed"}
                                        onclick={() => { appState.active_node = n.node.id; appState.active_node_status = nodeStatus(n.node); }}
                                        oncontextmenu={(e) => openCtxMenu(e, n.node)}
                                        onmouseenter={() => onNodeHoverEnter(n.node)}
                                        onmouseleave={onNodeHoverLeave}
                                    >
                                        <span class="status-dot status-{statusFromName(n.node.name)}"></span>
                                        <span class="node-label">
                                            <span class="node-id">{n.node.id.nodeId}</span>
                                            {n.node.name}
                                        </span>
                                    </button>
                                {:else}
                                    <!-- Virtual branch marker -->
                                    <div
                                        class="indent"
                                        style="width: {Math.min(n.depth * 12, 180) + 8}px; flex-shrink: 0;"
                                    ></div>
                                    <div class="branch-marker">
                                        <span class="branch-icon">⑂</span>
                                        {n.label}
                                    </div>
                                {/if}
                            </div>
                        {/each}
                    </div>
                </div>
            {/if}
        </div>
    {/if}

    <!-- ── Taclet / Node-info pane (collapsible, below the tree) ── -->
    <div class="taclet-pane">
        <button
            class="taclet-header"
            onclick={() => (tacletPaneOpen = !tacletPaneOpen)}
            title={tacletPaneOpen ? "Collapse node info" : "Expand node info"}
        >
            <span class="taclet-toggle">{tacletPaneOpen ? "▾" : "▸"}</span>
            <span class="taclet-title">Node Info</span>
            {#if hoveredNode && !tacletPaneOpen}
                <span class="taclet-hint">
                    {hoveredNode.name.length > 24
                        ? hoveredNode.name.slice(0, 22) + "…"
                        : hoveredNode.name}
                </span>
            {/if}
        </button>
        {#if tacletPaneOpen}
            <div class="taclet-content">
                {#if hoveredNode}
                    <NodeInfo
                        {appState}
                        nodeId={hoveredNode.id}
                        nodeName={hoveredNode.name}
                    />
                {:else}
                    <div class="taclet-empty">Hover a node to see its info</div>
                {/if}
            </div>
        {/if}
    </div>
</div>

<!-- ── Context menu: actions only, no info dump ── -->
<ContextMenu
    open={ctxMenu.open}
    positionX={ctxMenu.x}
    positionY={ctxMenu.y}
    onClose={() => (ctxMenu.open = false)}
>
    <div class="ctx-menu">
        <div class="ctx-section-label">
            #{ctxMenu.node?.id.nodeId} — {ctxMenu.node?.name ?? ""}
        </div>

        <div class="ctx-divider"></div>

        <button
            class="ctx-action"
            onclick={pruneNode}
            disabled={ctxMenu.pruning}
        >
            <span class="ctx-icon">✂</span>
            <span>{ctxMenu.pruning ? "Pruning…" : "Prune to Here"}</span>
        </button>
        {#if ctxMenu.pruneError}
            <div class="ctx-error-msg">{ctxMenu.pruneError}</div>
        {/if}

        <div class="ctx-divider"></div>

        <button
            class="ctx-action"
            onclick={() => {
                onOpenInTab?.(ctxMenu.node!.id, nodeTabLabel(ctxMenu.node!), nodeStatus(ctxMenu.node!));
                ctxMenu.open = false;
            }}
        >
            <span class="ctx-icon">⊕</span>
            <span>Open in New Tab</span>
        </button>
        <button
            class="ctx-action"
            onclick={() => {
                onOpenInSplit?.(ctxMenu.node!.id, nodeTabLabel(ctxMenu.node!), nodeStatus(ctxMenu.node!));
                ctxMenu.open = false;
            }}
        >
            <span class="ctx-icon">⧉</span>
            <span>Open in New Split</span>
        </button>
    </div>
</ContextMenu>

<style>
    .tree-container {
        height: 100%;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }

    .tree-header {
        display: flex;
        align-items: baseline;
        gap: 8px;
        flex-shrink: 0;
        padding: 0 4px 6px;
        border-bottom: 1px solid var(--c-border);
        margin-bottom: 6px;
    }

    .tree-header h3 {
        margin: 0;
        font-size: 1em;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.4px;
        opacity: 0.7;
    }

    .node-count {
        font-size: 0.85em;
        opacity: 0.35;
    }

    .search-row {
        position: relative;
        flex-shrink: 0;
        margin-bottom: 6px;
    }

    .search-input {
        width: 100%;
        padding: 6px 28px 6px 10px;
        background: var(--c-hover-bg);
        border: 1px solid var(--c-border);
        border-radius: 6px;
        font-size: 0.92em;
        color: var(--c-text);
        box-sizing: border-box;
    }

    .search-input:focus {
        outline: none;
        border-color: var(--c-active-outline);
    }

    .search-input::placeholder {
        color: var(--c-text);
        opacity: 0.35;
    }

    .clear-btn {
        position: absolute;
        right: 6px;
        top: 50%;
        transform: translateY(-50%);
        background: transparent;
        border: none;
        color: var(--c-text);
        cursor: pointer;
        font-size: 0.92em;
        opacity: 0.45;
        padding: 2px 4px;
    }

    .clear-btn:hover {
        opacity: 1;
    }

    .loading-banner {
        padding: 20px;
        text-align: center;
        opacity: 0.45;
        font-size: 1em;
    }

    .scroll-viewport {
        flex: 1;
        overflow-y: auto;
        overflow-x: hidden;
        position: relative;
    }

    .virtual-list {
        position: relative;
        width: 100%;
    }

    .row {
        display: flex;
        align-items: center;
        width: 100%;
        overflow: hidden;
    }

    .indent {
        flex-shrink: 0;
    }

    .toggle-placeholder {
        width: 18px;
        flex-shrink: 0;
    }

    .toggle-btn {
        width: 18px;
        height: 18px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: transparent;
        border: none;
        color: var(--c-text);
        font-size: 0.85em;
        cursor: pointer;
        opacity: 0.5;
        padding: 0;
        border-radius: 3px;
    }

    .toggle-btn:hover {
        opacity: 1;
        background: var(--c-hover-bg);
    }

    .node-row {
        flex: 1;
        display: flex;
        align-items: center;
        gap: 6px;
        height: 100%;
        padding: 0 8px 0 4px;
        background: transparent;
        border: none;
        color: var(--c-text);
        font-size: 0.92em;
        text-align: left;
        cursor: pointer;
        border-radius: 4px;
        overflow: hidden;
        min-width: 0;
    }

    .node-row:hover {
        background: var(--c-hover-bg);
    }

    .node-row.active {
        background: rgba(80, 200, 120, 0.12);
        outline: 1px solid rgba(80, 200, 120, 0.5);
        outline-offset: -1px;
    }

    .node-row.open {
        color: #ff7070;
    }

    .node-row.closed {
        color: #50c878;
    }

    .node-row.open.active {
        background: rgba(255, 80, 80, 0.1);
        outline-color: rgba(255, 80, 80, 0.5);
    }

    .status-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        flex-shrink: 0;
    }

    .status-dot.status-open {
        background: #ff5555;
    }

    .status-dot.status-closed {
        background: #50c878;
    }

    .status-dot.status-unknown {
        background: rgba(255, 255, 255, 0.2);
    }

    .node-label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
    }

    .node-id {
        opacity: 0.35;
        font-size: 0.77em;
        margin-right: 4px;
        font-variant-numeric: tabular-nums;
    }

    .branch-marker {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 0.85em;
        opacity: 0.5;
        font-style: italic;
        padding: 0 4px;
    }

    .branch-icon {
        font-size: 1em;
        opacity: 0.7;
    }

    .spinner {
        display: inline-block;
        animation: spin 0.7s linear infinite;
    }

    @keyframes spin {
        to { transform: rotate(360deg); }
    }

    .search-results {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 2px 0;
    }

    .empty-msg {
        padding: 20px;
        text-align: center;
        opacity: 0.4;
        font-size: 0.92em;
    }

    /* ── Taclet / Node-info pane ── */
    .taclet-pane {
        flex-shrink: 0;
        border-top: 1px solid var(--c-border);
        display: flex;
        flex-direction: column;
        /* Allow the pane to shrink the tree scroll area but not exceed ~40% of Panel */
        max-height: 40%;
    }

    .taclet-header {
        display: flex;
        align-items: center;
        gap: 6px;
        width: 100%;
        padding: 5px 6px;
        background: transparent;
        border: none;
        color: var(--c-text);
        font-size: 0.85em;
        cursor: pointer;
        text-align: left;
        opacity: 0.7;
        flex-shrink: 0;
    }

    .taclet-header:hover {
        opacity: 1;
        background: var(--c-hover-bg);
    }

    .taclet-toggle {
        font-size: 0.85em;
        width: 10px;
        flex-shrink: 0;
    }

    .taclet-title {
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.3px;
        font-size: 0.85em;
    }

    .taclet-hint {
        font-size: 0.8em;
        opacity: 0.55;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
        font-style: italic;
    }

    .taclet-content {
        overflow-y: auto;
        flex: 1;
        min-height: 0;
        padding: 0 8px 8px;
    }

    .taclet-empty {
        padding: 14px 10px;
        font-size: 0.85em;
        opacity: 0.38;
        text-align: center;
    }

    /* ── Context menu: compact action list ── */
    .ctx-menu {
        min-width: 210px;
        padding: 4px 0;
    }

    .ctx-section-label {
        padding: 5px 14px 4px;
        font-size: 11px;
        opacity: 0.45;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 260px;
    }

    .ctx-divider {
        height: 1px;
        background: var(--c-border);
        margin: 3px 0;
    }

    .ctx-action {
        display: flex;
        align-items: center;
        gap: 9px;
        width: 100%;
        padding: 6px 14px;
        background: transparent;
        border: none;
        color: var(--c-text);
        font-size: 13px;
        cursor: pointer;
        text-align: left;
    }

    .ctx-action:hover:not(:disabled) {
        background: var(--c-hover-bg);
    }

    .ctx-action:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .ctx-icon {
        width: 15px;
        text-align: center;
        font-size: 12px;
        opacity: 0.65;
        flex-shrink: 0;
    }

    .ctx-error-msg {
        font-size: 11px;
        color: #ff7070;
        padding: 1px 14px 4px 38px;
        line-height: 1.35;
        word-break: break-word;
        max-width: 260px;
    }
</style>
