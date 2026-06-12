import { writable } from "svelte/store";
import type { ConnectionConfig } from "./api";
import type { BackendFlavor } from "$lib/backends/registry";

// ── Font preset options ──────────────────────────────────────────────────────

export const FONT_FAMILIES = [
    { label: "System",          value: "system-ui, -apple-system, sans-serif" },
    { label: "Monospace",       value: "ui-monospace, monospace" },
    { label: "JetBrains Mono",  value: "'JetBrains Mono', monospace" },
    { label: "Fira Code",       value: "'Fira Code', monospace" },
    { label: "Cascadia Code",   value: "'Cascadia Code', monospace" },
    { label: "Menlo",           value: "Menlo, monospace" },
    { label: "Consolas",        value: "Consolas, monospace" },
] as const;

// ── Types ────────────────────────────────────────────────────────────────────

export type FontConfig = {
    family: string;
    size: number; // px
};

/** Per-pane font setting. When `useOverride` is false the global font is used. */
export type PaneFont = {
    useOverride: boolean;
    font: FontConfig;
};

export type Preferences = {
    /**
     * Connection settings per backend, keyed by backend id. Each backend
     * remembers its own connection; switching backends switches connections.
     * Missing key = DEFAULT_CONNECTION.
     */
    connections: Record<string, ConnectionConfig>;
    /** Which server backend to connect to. Determines capability flags and response normalisation. */
    flavor: BackendFlavor;
    /**
     * Paths to api.jar for each backend, keyed by BackendFlavor.
     * When a path is set for the active backend, "local" mode becomes available.
     */
    jarPaths: Record<string, string>;
    fonts: {
        global: FontConfig;
        /** Per-pane overrides, keyed by PaneDef.id. Missing key = use global. */
        panes: Record<string, PaneFont>;
    };
};

// ── Defaults ─────────────────────────────────────────────────────────────────

export const DEFAULT_PANE_FONT: PaneFont = {
    useOverride: false,
    font: { family: "system-ui, -apple-system, sans-serif", size: 13 },
};

// Default to local-TCP: once the user configures a JAR path, the app will
// spawn it and connect over TCP.  Falls back gracefully if no JAR is set.
export const DEFAULT_CONNECTION: ConnectionConfig = { type: "local-tcp", port: 6789 };

export const DEFAULT_PREFS: Preferences = {
    connections: {},
    flavor: "key-rust",
    jarPaths: {},
    fonts: {
        global: { family: "system-ui, -apple-system, sans-serif", size: 14 },
        panes: {
            tree:    { useOverride: true, font: { family: "system-ui, -apple-system, sans-serif", size: 13 } },
            sequent: { useOverride: true, font: { family: "monospace", size: 14 } },
        },
    },
};

// ── Store ────────────────────────────────────────────────────────────────────

const PREF_KEY = "key-tau.preferences";
// Pre-rename key (the app was called keyui); read as fallback.
const OLD_PREF_KEY = "keyui.preferences";

function loadPrefs(): Preferences {
    try {
        const raw = localStorage.getItem(PREF_KEY) ?? localStorage.getItem(OLD_PREF_KEY);
        if (raw) {
            const saved = JSON.parse(raw) as Partial<Preferences>;
            // Shallow-merge each layer so new keys from future versions get defaults.
            return {
                ...DEFAULT_PREFS,
                ...saved,
                flavor: (saved.flavor as BackendFlavor | undefined) ?? DEFAULT_PREFS.flavor,
                connections: migrateConnections(saved),
                jarPaths: { ...(saved.jarPaths ?? {}) },
                fonts: migrateFonts(saved.fonts),
            };
        }
    } catch {}
    return structuredClone(DEFAULT_PREFS);
}

/**
 * Migrate font preferences. The old shape stored pane overrides as direct
 * keys (`fonts.tree`, `fonts.sequent`, …); the current shape keeps them under
 * `fonts.panes` so new panes need no schema change.
 */
function migrateFonts(f: any): Preferences["fonts"] {
    if (!f || typeof f !== "object") return structuredClone(DEFAULT_PREFS.fonts);
    const global: FontConfig = { ...DEFAULT_PREFS.fonts.global, ...(f.global ?? {}) };
    const panes: Record<string, PaneFont> = {};
    if (f.panes && typeof f.panes === "object") {
        for (const [k, v] of Object.entries(f.panes)) panes[k] = v as PaneFont;
    } else {
        // Old flat shape: every non-"global" key was a pane override.
        for (const [k, v] of Object.entries(f)) {
            if (k !== "global" && v && typeof v === "object" && "useOverride" in (v as object)) {
                panes[k] = v as PaneFont;
            }
        }
    }
    return { global, panes };
}

/**
 * Migrate connection settings: the old shape stored one global `connection`,
 * the current shape stores one per backend under `connections`.
 */
function migrateConnections(saved: any): Record<string, ConnectionConfig> {
    const result: Record<string, ConnectionConfig> = {};
    if (saved.connections && typeof saved.connections === "object") {
        for (const [flavor, c] of Object.entries(saved.connections)) {
            result[flavor] = migrateConnection(c);
        }
    } else if (saved.connection) {
        // Old single global connection: it belonged to the active backend.
        const flavor = saved.flavor ?? DEFAULT_PREFS.flavor;
        result[flavor] = migrateConnection(saved.connection);
    }
    return result;
}

/** Migrate old ConnectionConfig shapes to the current union. */
function migrateConnection(c: any): ConnectionConfig {
    if (!c || typeof c !== "object") return structuredClone(DEFAULT_CONNECTION);
    // Old format: { type: "local" } → local-tcp (backward-compatible default)
    if (c.type === "local") return { type: "local-tcp", port: c.port ?? 6789 };
    if (c.type === "local-stdin") return { type: "local-stdin" };
    if (c.type === "local-tcp")   return { type: "local-tcp", port: c.port ?? 6789 };
    if (c.type === "tcp")         return { type: "tcp", host: c.host ?? "localhost", port: c.port ?? 6789 };
    if (c.type === "websocket")   return { type: "websocket", url: c.url ?? "ws://localhost:6790" };
    return structuredClone(DEFAULT_CONNECTION);
}

/** The connection config of a backend (the active one by default). */
export function connectionFor(prefs: Preferences, flavor: string = prefs.flavor): ConnectionConfig {
    return prefs.connections[flavor] ?? structuredClone(DEFAULT_CONNECTION);
}

export const preferences = writable<Preferences>(loadPrefs());

// Persist every change.
preferences.subscribe((p) => {
    try {
        localStorage.setItem(PREF_KEY, JSON.stringify(p));
    } catch {}
});

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Resolve the effective font for a pane id (falls back to global). */
export function effectiveFont(prefs: Preferences, paneId: string): FontConfig {
    const p = prefs.fonts.panes[paneId];
    return p?.useOverride ? p.font : prefs.fonts.global;
}
