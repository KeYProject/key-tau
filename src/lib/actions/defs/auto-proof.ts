/** The Auto Proof toolbar button (custom widget — shows a running state). */
import type { ActionDef } from "../types";
import AutoProofButton from "$lib/components/AutoProofButton.svelte";

export const action: ActionDef = {
    id: "proof.auto",
    label: "Auto Proof",
    toolbar: { order: 10, component: AutoProofButton },
    enabled: (ctx) => ctx.appState.proof !== null,
    run: () => {}, // the widget drives the action itself
};
