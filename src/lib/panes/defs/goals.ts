import type { PaneDef } from "../types";
import GoalsPanel from "$lib/views/GoalsPanel.svelte";

export const pane: PaneDef = {
    id: "goals",
    label: "Goals",
    order: 30,
    defaultFlex: 2,
    minWidth: 120,
    component: GoalsPanel,
};
