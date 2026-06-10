import type { Component } from "svelte";
import type { AppState } from "$lib/core/AppState.svelte.ts";
import type { FileOps } from "$lib/core/files.svelte";

/**
 * Everything an action may need. Built once in +page.svelte and handed to
 * the Header (menus), the Toolbar, and the shortcut dispatcher.
 */
export type ActionContext = {
    appState: AppState;
    files: FileOps;
    openPreferences(): void;
    openAbout(): void;
    reportError(msg: string): void;
    quit(): void;
};

/** A dynamic menu entry produced by ActionDef.items(). */
export type DynamicItem = {
    id: string;
    label: string;
    /** Tooltip (e.g. the full path for a recent file). */
    title?: string;
    run(): void;
};

export type ActionDef = {
    /** Unique id. */
    id: string;
    /** Menu-item label (also the toolbar tooltip). */
    label: string;
    /** Platform-independent shortcut, e.g. "mod+O". Displayed and key-bound. */
    shortcut?: string;
    /** Inner SVG markup (16×16 viewBox) for the toolbar icon. */
    icon?: string;

    /** Place the action in a menu (see menus.ts for menu ids). */
    menu?: {
        /** Menu id, e.g. "file". */
        menu: string;
        /** Section number — a separator is drawn between different groups. */
        group: number;
        /** Position within the group. */
        order: number;
    };

    /** Also show the action in the toolbar. */
    toolbar?: {
        /** Left-to-right position. */
        order: number;
        /** Short text next to the icon; defaults to `label`. */
        label?: string;
        /** Draw a separator before this item. */
        sep?: boolean;
        /**
         * Custom widget instead of the standard button (e.g. a button with a
         * progress state). When set, icon/label/run are ignored in the toolbar.
         */
        component?: Component<{ ctx: ActionContext }>;
    };

    /** Hide the item entirely (default: visible). Re-evaluated reactively. */
    visible?(ctx: ActionContext): boolean;
    /** Grey the item out (default: enabled). Re-evaluated reactively. */
    enabled?(ctx: ActionContext): boolean;

    /**
     * Dynamic menu entries rendered as a section under this item's label
     * (e.g. the recent-files list). When set, `run` is not used in menus.
     */
    items?(ctx: ActionContext): DynamicItem[];

    run(ctx: ActionContext): void | Promise<void>;
};
