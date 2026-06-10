/**
 * The menus of the menu bar, in display order.
 * Add an entry here to introduce a new top-level menu; actions place
 * themselves into a menu via `ActionDef.menu.menu` (the id).
 */
export type MenuDef = { id: string; label: string };

export const MENUS: MenuDef[] = [
    { id: "file", label: "File" },
    { id: "view", label: "View" },
    { id: "help", label: "Help" },
];
