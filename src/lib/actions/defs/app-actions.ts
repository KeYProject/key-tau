/** Application-level actions: preferences, quit, theme. */
import type { ActionDef } from "../types";
import { theme } from "$lib/core/theme.svelte";
import { isTauri } from "$lib/core/platform";

export const actions: ActionDef[] = [
    {
        id: "app.preferences",
        label: "Preferences…",
        shortcut: "mod+,",
        menu: { menu: "file", group: 4, order: 10 },
        run: (ctx) => ctx.openPreferences(),
    },
    {
        id: "app.quit",
        label: "Quit",
        shortcut: "mod+Q",
        menu: { menu: "file", group: 5, order: 10 },
        visible: () => isTauri, // a browser tab is closed, not quit
        run: (ctx) => ctx.quit(),
    },
    {
        id: "view.toggleTheme",
        label: "Toggle Theme",
        shortcut: "mod+T",
        menu: { menu: "view", group: 1, order: 10 },
        run: () => theme.toggle(),
    },
];
