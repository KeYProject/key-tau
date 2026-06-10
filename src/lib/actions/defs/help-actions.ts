/** Help menu: about dialog. */
import type { ActionDef } from "../types";

export const action: ActionDef = {
    id: "help.about",
    label: "About KeY-τ…",
    menu: { menu: "help", group: 1, order: 10 },
    run: (ctx) => ctx.openAbout(),
};
