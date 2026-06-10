import type { PaneDef } from "../types";
import SequentArea from "$lib/views/SequentArea.svelte";

export const pane: PaneDef = {
    id: "sequent",
    label: "Sequent",
    order: 20,
    defaultFlex: 7,
    minWidth: 200,
    chrome: "bare", // draws its own tab bars / panels per column
    component: SequentArea,
};
