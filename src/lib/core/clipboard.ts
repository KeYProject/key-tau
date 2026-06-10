import { isTauri } from "./platform";

/** Copy text to the system clipboard. */
export async function copyText(text: string): Promise<void> {
    if (isTauri) {
        const { writeText } = await import("@tauri-apps/plugin-clipboard-manager");
        await writeText(text);
    } else {
        await navigator.clipboard.writeText(text);
    }
}
