/**
 * Theme (dark/light) state. Persisted in localStorage; falls back to the
 * OS preference on first start.
 */

export type Theme = "dark" | "light";

class ThemeStore {
    current = $state<Theme>("dark");

    /** Apply and persist a theme. */
    set(t: Theme) {
        this.current = t;
        document.documentElement.dataset.theme = t;
        localStorage.setItem("theme", t);
    }

    toggle() {
        this.set(this.current === "dark" ? "light" : "dark");
    }

    /** Restore the saved (or OS-preferred) theme. Call once on startup. */
    init() {
        const saved = localStorage.getItem("theme") as Theme | null;
        if (saved === "dark" || saved === "light") {
            this.set(saved);
        } else {
            this.set(
                window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark",
            );
        }
    }
}

export const theme = new ThemeStore();
