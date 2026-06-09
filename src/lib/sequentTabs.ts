import type { NodeId, NodeStatus } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export type SequentTab = {
    id: string;
    /** null → follows appState.active_node; non-null → pinned to this node */
    nodeId: NodeId | null;
    label: string;
    /** Only set for pinned tabs — tells Sequent whether to allow interactive actions. */
    nodeStatus?: NodeStatus;
};

export type SequentColumn = {
    id: string;
    tabs: SequentTab[];
    activeTabId: string;
    /** Relative flex weight for sizing (default 1). Updated by drag-resize. */
    flex: number;
};

// ── Factories ─────────────────────────────────────────────────────────────────

/** Returns the default layout: one column with one "following" tab. */
export function makeDefaultColumns(): SequentColumn[] {
    const first: SequentTab = { id: 'tab-0', nodeId: null, label: 'Sequent' };
    return [{ id: 'col-0', tabs: [first], activeTabId: first.id, flex: 1 }];
}
