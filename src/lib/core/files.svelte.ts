/**
 * File operations: open / reopen / save, plus the persistent recent-files list.
 *
 * Owned by +page.svelte and handed to menu/toolbar actions. All methods report
 * failures through the `onError` callback instead of throwing.
 */
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import type { AppState } from "./AppState.svelte.ts";

const RECENT_KEY = "key-tau.recentFiles";
// Pre-rename key (the app was called keyui); read as fallback.
const OLD_RECENT_KEY = "keyui.recentFiles";
const MAX_RECENT = 5;

const FILE_FILTERS = [
    { name: "Key files", extensions: ["key", "proof", "sol"] },
    { name: "All Files", extensions: ["*"] },
];

function loadRecent(): string[] {
    try {
        return JSON.parse(localStorage.getItem(RECENT_KEY) ?? localStorage.getItem(OLD_RECENT_KEY) ?? "[]");
    } catch {
        return [];
    }
}

export class FileOps {
    /** Most-recently-used files, newest first. */
    recent = $state<string[]>(loadRecent());

    constructor(
        private appState: AppState,
        private onError: (msg: string) => void,
    ) {}

    private pushRecent(path: string) {
        this.recent = [path, ...this.recent.filter((f) => f !== path)].slice(0, MAX_RECENT);
        localStorage.setItem(RECENT_KEY, JSON.stringify(this.recent));
    }

    /** Load a problem/proof file by absolute path. */
    async open(path: string) {
        const s = this.appState;
        try {
            const id = await s.client.load({ problemFile: path, includes: null });
            s.proof = id;
            const root = await s.client.proofTreeRoot(id);
            s.active_node = root.id;
            this.pushRecent(path);
        } catch (err: any) {
            this.onError(err.toString());
        }
    }

    /** Show the native file picker, then open the chosen file. */
    async openPicker() {
        const path = await openDialog({ multiple: false, directory: false, filters: FILE_FILTERS });
        if (path != null) await this.open(path);
    }

    /** Re-open the most recently opened file (no-op when the list is empty). */
    async reopenLast() {
        if (this.recent.length > 0) await this.open(this.recent[0]);
    }

    /** Ask for a target path and save the current proof there. */
    async saveProof() {
        const s = this.appState;
        if (!s.proof) return;
        try {
            const path = await saveDialog({
                filters: [{ name: "Proof files", extensions: ["proof"] }],
            });
            if (path) await s.client.saveProof(s.proof, path);
        } catch (err: any) {
            this.onError(err.toString());
        }
    }
}
