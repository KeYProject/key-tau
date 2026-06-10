/**
 * Tab/column layout state of the sequent area.
 *
 * One SequentLayout instance lives for the app session; the sequent pane
 * renders `columns`, and other panes (e.g. the proof tree's context menu)
 * call `openInTab` / `openInSplit`.
 */
import type { NodeId, NodeStatus } from "./api";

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

/** Default layout: one column with one "following" tab. */
function makeDefaultColumns(): SequentColumn[] {
    const first: SequentTab = { id: "tab-0", nodeId: null, label: "Sequent" };
    return [{ id: "col-0", tabs: [first], activeTabId: first.id, flex: 1 }];
}

export class SequentLayout {
    columns = $state<SequentColumn[]>(makeDefaultColumns());

    /** Add a pinned tab to the first column and activate it. */
    openInTab(nodeId: NodeId, label: string, nodeStatus?: NodeStatus) {
        const col = this.columns[0];
        const tab: SequentTab = { id: `tab-${Date.now()}`, nodeId, label, nodeStatus };
        col.tabs.push(tab);
        col.activeTabId = tab.id;
    }

    /** Open a pinned tab in a new column, splitting the last column's width. */
    openInSplit(nodeId: NodeId, label: string, nodeStatus?: NodeStatus) {
        const tab: SequentTab = { id: `tab-${Date.now()}`, nodeId, label, nodeStatus };
        const last = this.columns[this.columns.length - 1];
        const sharedFlex = last.flex / 2;
        last.flex = sharedFlex;
        this.columns.push({
            id: `col-${Date.now()}`,
            tabs: [tab],
            activeTabId: tab.id,
            flex: sharedFlex,
        });
    }

    /**
     * Drag-resize between column `leftIdx` and its right neighbour.
     * @param deltaX  pointer movement in px
     * @param containerWidth  current width of the sequent area in px
     */
    resizeColumns(leftIdx: number, deltaX: number, containerWidth: number) {
        if (containerWidth === 0 || deltaX === 0) return;
        const cols = this.columns;
        const left = cols[leftIdx];
        const right = cols[leftIdx + 1];
        if (!left || !right) return;

        const totalFlex = cols.reduce((s, c) => s + c.flex, 0);
        const deltaFlex = (deltaX / containerWidth) * totalFlex;
        // ≥10 % of an equal share so columns can't collapse to 0.
        const minFlex = (totalFlex / cols.length) * 0.1;
        const combined = left.flex + right.flex;

        left.flex = Math.max(minFlex, Math.min(left.flex + deltaFlex, combined - minFlex));
        right.flex = combined - left.flex;
    }

    closeTab(colId: string, tabId: string) {
        const colIdx = this.columns.findIndex((c) => c.id === colId);
        if (colIdx === -1) return;
        const col = this.columns[colIdx];

        if (col.tabs.length === 1) {
            this.removeColumn(colIdx);
            return;
        }

        const tabIdx = col.tabs.findIndex((t) => t.id === tabId);
        if (tabIdx === -1) return;
        col.tabs.splice(tabIdx, 1);
        if (col.activeTabId === tabId) {
            col.activeTabId = col.tabs[Math.min(tabIdx, col.tabs.length - 1)].id;
        }
    }

    closeColumn(colId: string) {
        const idx = this.columns.findIndex((c) => c.id === colId);
        if (idx !== -1) this.removeColumn(idx);
    }

    setActiveTab(colId: string, tabId: string) {
        const col = this.columns.find((c) => c.id === colId);
        if (col) col.activeTabId = tabId;
    }

    /** Remove a column, giving its flex to the nearest neighbour. */
    private removeColumn(idx: number) {
        if (this.columns.length <= 1) return;
        const [removed] = this.columns.splice(idx, 1);
        const neighbour = this.columns[Math.min(idx, this.columns.length - 1)];
        if (neighbour) neighbour.flex += removed.flex;
    }
}

/**
 * The app-wide sequent layout. A module-level singleton so that any pane
 * (e.g. the proof tree's context menu) can open tabs/splits without prop
 * drilling through the workspace.
 */
export const sequents = new SequentLayout();
