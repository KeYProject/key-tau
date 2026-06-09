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
    fonts: {
        global: FontConfig;
        tree: PaneFont;
        sequent: PaneFont;
        goals: PaneFont;
    };
};

// ── Defaults ─────────────────────────────────────────────────────────────────

export const DEFAULT_PREFS: Preferences = {
    connection: { type: "local" },
    flavor: "key-rust",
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
                fonts: {
                    ...DEFAULT_PREFS.fonts,
                    ...(saved.fonts ?? {}),
                },
            };
        }
    } catch {}
    return structuredClone(DEFAULT_PREFS);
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
