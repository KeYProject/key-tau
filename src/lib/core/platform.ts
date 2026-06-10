/**
 * Whether we are running inside the Tauri desktop shell (true) or as a plain
 * web app in a browser (false). In the browser there is no Rust side: no
 * spawning of local server JARs, no raw TCP — the client talks to the server
 * over WebSocket instead.
 */
export const isTauri: boolean =
    typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
