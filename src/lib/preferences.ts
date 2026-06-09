import { writable } from "svelte/store";
import type { ConnectionConfig } from "./api";
import type { BackendFlavor } from "./backends/registry";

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
    connection: ConnectionConfig;
    /** Which server backend to connect to. Determines capability flags and response normalisation. */
    flavor: BackendFlavor;
    /**
     * Paths to api.jar for each backend, keyed by BackendFlavor.
     * When a path is set for the active backend, "local" mode becomes available.
     */
    jarPaths: Record<string, string>;
    fonts: {
        global: FontConfig;
        tree: PaneFont;
        sequent: PaneFont;
        goals: PaneFont;
    };
};

// ── Defaults ─────────────────────────────────────────────────────────────────

export const DEFAULT_PREFS: Preferences = {
    // Default to local-TCP: once the user configures a JAR path, the app will
    // spawn it and connect over TCP.  Falls back gracefully if no JAR is set.
    connection: { type: "local-tcp", port: 6789 },
    flavor: "key-rust",
    jarPaths: {},
    fonts: {
        global:  { family: "system-ui, -apple-system, sans-serif", size: 14 },
        tree:    { useOverride: true,  font: { family: "system-ui, -apple-system, sans-serif", size: 13 } },
        sequent: { useOverride: true,  font: { family: "monospace", size: 14 } },
        goals:   { useOverride: false, font: { family: "system-ui, -apple-system, sans-serif", size: 13 } },
    },
};

// ── Store ────────────────────────────────────────────────────────────────────

const PREF_KEY = "keyui.preferences";

function loadPrefs(): Preferences {
    try {
        const raw = localStorage.getItem(PREF_KEY);
        if (raw) {
            const saved = JSON.parse(raw) as Partial<Preferences>;
            // Shallow-merge each layer so new keys from future versions get defaults.
            return {
                ...DEFAULT_PREFS,
                ...saved,
                flavor: (saved.flavor as BackendFlavor | undefined) ?? DEFAULT_PREFS.flavor,
                connection: migrateConnection(saved.connection),
                jarPaths: { ...(saved.jarPaths ?? {}) },
                fonts: {
                    ...DEFAULT_PREFS.fonts,
                    ...(saved.fonts ?? {}),
                },
            };
        }
    } catch {}
    return structuredClone(DEFAULT_PREFS);
}

/** Migrate old ConnectionConfig shapes to the current union. */
function migrateConnection(c: any): ConnectionConfig {
    if (!c || typeof c !== "object") return DEFAULT_PREFS.connection;
    // Old format: { type: "local" } → local-tcp (backward-compatible default)
    if (c.type === "local") return { type: "local-tcp", port: c.port ?? 6789 };
    if (c.type === "local-stdin") return { type: "local-stdin" };
    if (c.type === "local-tcp")   return { type: "local-tcp", port: c.port ?? 6789 };
    if (c.type === "tcp")         return { type: "tcp", host: c.host ?? "localhost", port: c.port ?? 6789 };
    return DEFAULT_PREFS.connection;
}

export const preferences = writable<Preferences>(loadPrefs());

// Persist every change.
preferences.subscribe((p) => {
    try {
        localStorage.setItem(PREF_KEY, JSON.stringify(p));
    } catch {}
});

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Resolve the effective font for a named pane (falls back to global). */
export function effectiveFont(
    prefs: Preferences,
    pane: "tree" | "sequent" | "goals",
): FontConfig {
    const p = prefs.fonts[pane];
    return p.useOverride ? p.font : prefs.fonts.global;
}
