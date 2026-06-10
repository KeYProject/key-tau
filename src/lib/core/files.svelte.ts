/**
 * File operations: open / reopen / save, plus the persistent recent-files list.
 *
 * Owned by +page.svelte and handed to menu/toolbar actions. All methods report
 * failures through the `onError` callback instead of throwing.
 */
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import type { AppState } from "./AppState.svelte.ts";
import { isTauri } from "./platform";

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

    /** Make a freshly loaded proof the active one. */
    private async activateProof(id: Awaited<ReturnType<AppState["client"]["load"]>>) {
        const s = this.appState;
        s.proof = id;
        const root = await s.client.proofTreeRoot(id);
        s.active_node = root.id;
    }

    /** Load a problem/proof file by absolute path (server-side path). */
    async open(path: string) {
        try {
            const id = await this.appState.client.load({ problemFile: path, includes: null });
            await this.activateProof(id);
            this.pushRecent(path);
        } catch (err: any) {
            this.onError(err.toString());
        }
    }

    /** Show the file picker, then open the chosen file. */
    async openPicker() {
        if (!isTauri) {
            // Browser: paths are meaningless to the (possibly remote) server —
            // read the file content locally and send it via loading/loadKey.
            const content = await pickFileContent();
            if (content == null) return;
            try {
                const id = await this.appState.client.loadKey(content);
                await this.activateProof(id);
            } catch (err: any) {
                this.onError(err.toString());
            }
            return;
        }
        const path = await openDialog({ multiple: false, directory: false, filters: FILE_FILTERS });
        if (path != null) await this.open(path);
    }

    /** Re-open the most recently opened file (no-op when the list is empty). */
    async reopenLast() {
        if (this.recent.length > 0) await this.open(this.recent[0]);
    }

    /** Ask for a target path and save the current proof there (server-side). */
    async saveProof() {
        const s = this.appState;
        if (!s.proof) return;
        try {
            const path = isTauri
                ? await saveDialog({ filters: [{ name: "Proof files", extensions: ["proof"] }] })
                : window.prompt("Save proof on the server as (absolute path):");
            if (path) await s.client.saveProof(s.proof, path);
        } catch (err: any) {
            this.onError(err.toString());
        }
    }
}

/** Browser file picker: resolves with the chosen file's text, or null. */
function pickFileContent(): Promise<string | null> {
    return new Promise((resolve) => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".key,.proof,.sol";
        input.onchange = async () => {
            const file = input.files?.[0];
            resolve(file ? await file.text() : null);
        };
        input.oncancel = () => resolve(null);
        input.click();
    });
}
