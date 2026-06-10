import type { PaneDef } from "../types";
import ProofTree from "$lib/views/ProofTree.svelte";

export const pane: PaneDef = {
    id: "tree",
    label: "Proof Tree",
    order: 10,
    defaultFlex: 2,
    minWidth: 120,
    component: ProofTree,
};
