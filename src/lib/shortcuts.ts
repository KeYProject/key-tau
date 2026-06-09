/**
 * Platform-aware keyboard shortcut formatting.
 *
 * On macOS shortcuts are displayed with the standard Apple symbols (⌘ ⌥ ⇧ ⌃).
 * On Windows / Linux they use the conventional text form (Ctrl, Alt, Shift).
 *
 * Usage:
 *   import { kbd } from "$lib/shortcuts";
 *   kbd("mod+S")   → "⌘S"  (macOS)  or  "Ctrl+S"  (Win/Linux)
 *   kbd("mod+shift+O") → "⌘⇧O"  or  "Ctrl+Shift+O"
 *   kbd("mod+,")   → "⌘,"  or  "Ctrl+,"
 */

const isMac: boolean =
    typeof navigator !== "undefined" &&
    (navigator.platform.startsWith("Mac") ||
        navigator.userAgent.includes("Mac OS"));

/**
 * Format a shortcut string for the current platform.
 *
 * Token rules (case-insensitive, separated by `+`):
 *   mod   → ⌘  / Ctrl
 *   shift → ⇧  / Shift
 *   alt   → ⌥  / Alt
 *   ctrl  → ⌃  / Ctrl   (literal Ctrl, as opposed to meta/mod)
 *   Any other token is treated as the key itself (uppercased on non-Mac).
 */
export function kbd(shortcut: string): string {
    const parts = shortcut.split("+");

    if (isMac) {
        return parts
            .map((p) => {
                switch (p.toLowerCase()) {
                    case "mod":   return "⌘";
                    case "shift": return "⇧";
                    case "alt":   return "⌥";
                    case "ctrl":  return "⌃";
                    default:      return p.toUpperCase();
                }
            })
            .join("");
    } else {
        // Windows / Linux: use text labels joined with "+"
        const mapped = parts.map((p) => {
            switch (p.toLowerCase()) {
                case "mod":   return "Ctrl";
                case "shift": return "Shift";
                case "alt":   return "Alt";
                case "ctrl":  return "Ctrl";
                default:      return p.toUpperCase();
            }
        });
        return mapped.join("+");
    }
}
