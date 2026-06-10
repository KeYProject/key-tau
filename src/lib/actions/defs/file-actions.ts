/** File menu: open / reopen / recent files / save. */
import type { ActionDef } from "../types";
import { isTauri } from "$lib/core/platform";

const ICON_OPEN =
    '<path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h3.086a1.5 1.5 0 0 1 1.06.44l.915.914A1.5 1.5 0 0 0 9.62 4.8H12.5A1.5 1.5 0 0 1 14 6.3v5.2a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5v-7z"/>';
const ICON_REOPEN =
    '<path stroke-linecap="round" stroke-linejoin="round" d="M2.5 8a5.5 5.5 0 1 1 1.03 3.18"/>' +
    '<path stroke-linecap="round" stroke-linejoin="round" d="M2.5 4.5V8H6"/>';
const ICON_SAVE =
    '<rect x="2" y="2" width="12" height="12" rx="1.5"/>' +
    '<rect x="5" y="2" width="6" height="4" rx="0.5" fill="currentColor" stroke="none"/>' +
    '<rect x="4" y="9" width="8" height="5" rx="0.5"/>';

export const actions: ActionDef[] = [
    {
        id: "file.open",
        label: "Open…",
        shortcut: "mod+O",
        icon: ICON_OPEN,
        menu: { menu: "file", group: 1, order: 10 },
        toolbar: { order: 20, label: "Open", sep: true },
        run: (ctx) => ctx.files.openPicker(),
    },
    {
        id: "file.reopenLast",
        label: "Reopen Last File",
        shortcut: "mod+shift+O",
        icon: ICON_REOPEN,
        menu: { menu: "file", group: 1, order: 20 },
        toolbar: { order: 30, label: "Reopen" },
        visible: () => isTauri, // recent files are paths; browser loads content
        enabled: (ctx) => ctx.files.recent.length > 0,
        run: (ctx) => ctx.files.reopenLast(),
    },
    {
        id: "file.recent",
        label: "Recent Files",
        menu: { menu: "file", group: 2, order: 10 },
        visible: (ctx) => isTauri && ctx.files.recent.length > 0,
        items: (ctx) =>
            ctx.files.recent.map((path) => ({
                id: path,
                label: path.split(/[\\/]/).pop() ?? path,
                title: path,
                run: () => ctx.files.open(path),
            })),
        run: () => {},
    },
    {
        id: "file.save",
        label: "Save…",
        shortcut: "mod+S",
        icon: ICON_SAVE,
        menu: { menu: "file", group: 3, order: 10 },
        toolbar: { order: 40, label: "Save" },
        visible: (ctx) => ctx.appState.capabilities.hasSave,
        enabled: (ctx) => ctx.appState.proof !== null,
        run: (ctx) => ctx.files.saveProof(),
    },
];
