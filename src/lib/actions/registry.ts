/**
 * Action registry — auto-discovers every file in ./defs/.
 *
 * To add a menu item and/or toolbar button:
 *   Create src/lib/actions/defs/my-action.ts that exports:
 *     export const action: ActionDef = { id, label, menu?, toolbar?, run, ... }
 *   No other file needs to change. Menu placement, toolbar placement and the
 *   keyboard shortcut all come from the single definition.
 */
import type { ActionDef } from "./types";
export type { ActionDef, ActionContext, DynamicItem } from "./types";
export { MENUS, type MenuDef } from "./menus";

const modules = import.meta.glob<{ action?: ActionDef; actions?: ActionDef[] }>(
    "./defs/*.ts",
    { eager: true },
);

export const ACTIONS: ActionDef[] = Object.values(modules)
    .flatMap((m) => (m.actions ?? []).concat(m.action ? [m.action] : []))
    .filter((a): a is ActionDef => a != null);

/** Actions of one menu, sorted by (group, order). */
export function menuActions(menuId: string): ActionDef[] {
    return ACTIONS.filter((a) => a.menu?.menu === menuId).sort(
        (a, b) => a.menu!.group - b.menu!.group || a.menu!.order - b.menu!.order,
    );
}

/** Toolbar actions, sorted by order. */
export const TOOLBAR_ACTIONS: ActionDef[] = ACTIONS.filter((a) => a.toolbar).sort(
    (a, b) => a.toolbar!.order - b.toolbar!.order,
);

/** Actions that declare a keyboard shortcut. */
export const SHORTCUT_ACTIONS: ActionDef[] = ACTIONS.filter((a) => a.shortcut);
