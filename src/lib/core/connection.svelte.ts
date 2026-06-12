/**
 * Connection management: applying a ConnectionConfig, the "server already
 * running" confirmation, proof resumption after reconnect, and the Tauri
 * status event subscription.
 *
 * Owned by +page.svelte; StatusBar and PreferencesDialog call `apply()`.
 */
import { get } from "svelte/store";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { ConnectionConfig } from "./api";
import type { AppState } from "./AppState.svelte.ts";
import { preferences, connectionFor } from "./preferences";
import { isTauri } from "./platform";

/** Modal choice shown when a server is already listening on the local port. */
export type ConfirmChoice = {
    message: string;
    yes: string;
    no: string;
    onYes: () => void;
    onNo: () => void;
};

export class ConnectionManager {
    /** Non-null while the "server already running" dialog should be shown. */
    confirm = $state<ConfirmChoice | null>(null);

    constructor(
        private appState: AppState,
        private onError: (msg: string) => void,
    ) {}

    /** JAR path configured for the active backend, or null. */
    private currentJarPath(): string | null {
        const p = get(preferences);
        return p.jarPaths[p.flavor] ?? null;
    }

    /**
     * Apply a connection config.
     * @param silent  Suppress the error modal and the "already running?"
     *                dialog — used on startup, where "no server yet" is normal
     *                and an existing server should simply be used.
     */
    async apply(config: ConnectionConfig, { silent = false } = {}) {
        const s = this.appState;
        try {
            // In the browser every config maps to a WebSocket connection;
            // there are no JARs to spawn and no ports to probe.
            if (!isTauri || config.type === "websocket") {
                await this.connect(config, null);
                return;
            }

            const isLocal = config.type !== "tcp";
            const jarPath = isLocal ? this.currentJarPath() : null;

            // Local without a JAR → stay disconnected; no error needed.
            if (isLocal && !jarPath) {
                s.serverStatus = "disconnected";
                return;
            }

            // Local-TCP: a server may already be listening on the port.
            if (config.type === "local-tcp") {
                const port = config.port;
                const running = await s.client.probeTcp("localhost", port);
                if (running && silent) {
                    // Startup: prefer the existing server without asking.
                    await this.connect({ type: "tcp", host: "localhost", port }, null);
                    return;
                }
                if (running) {
                    await this.askExistingOrRestart(config, jarPath, port);
                    return;
                }
            }

            await this.connect(config, jarPath);
        } catch (err: any) {
            if (!silent) this.onError(err.toString());
            s.serverStatus = "disconnected";
        }
    }

    /** Show the modal asking whether to reuse the running server or spawn the JAR. */
    private askExistingOrRestart(config: ConnectionConfig, jarPath: string | null, port: number) {
        return new Promise<void>((resolve) => {
            this.confirm = {
                message: `A server is already running on localhost:${port}.`,
                yes: "Use existing server",
                no: "Start local JAR (restart)",
                onYes: async () => {
                    this.confirm = null;
                    await this.connect({ type: "tcp", host: "localhost", port }, null);
                    resolve();
                },
                onNo: async () => {
                    this.confirm = null;
                    await this.connect(config, jarPath);
                    resolve();
                },
            };
        });
    }

    private async connect(config: ConnectionConfig, jarPath: string | null) {
        const s = this.appState;
        await s.client.connect(config, jarPath);
        // Reset proof state — server may have changed.
        s.proof = null;
        s.active_node = null;
        // The server keeps proofs across connections: resume the most recent one.
        try {
            const proofs = await s.client.proofList();
            if (proofs.length > 0) {
                const id = proofs[proofs.length - 1];
                s.proof = id;
                const root = await s.client.proofTreeRoot(id);
                s.active_node = root.id;
                s.proofTreeChanged.notify();
            }
        } catch {
            // Older server without proof/list — nothing to resume.
        }
    }

    /**
     * Apply a connection after the user switched backends. When still
     * connected to the previous backend's server, ask before disconnecting;
     * declining keeps the current connection (the preference is saved either
     * way and takes effect on the next connect).
     */
    async applyAfterBackendSwitch(config: ConnectionConfig, backendLabel: string) {
        if (this.appState.serverStatus !== "connected") {
            await this.apply(config);
            return;
        }
        this.confirm = {
            message:
                `You are still connected to the previous backend's server. ` +
                `Disconnect and connect to ${backendLabel}?`,
            yes: `Connect to ${backendLabel}`,
            no: "Stay connected",
            onYes: async () => {
                this.confirm = null;
                await this.apply(config);
            },
            onNo: () => {
                this.confirm = null;
            },
        };
    }

    /**
     * Connect on startup and subscribe to the Rust-side status events.
     * Returns the unlisten function (call from onDestroy).
     */
    async start(): Promise<UnlistenFn> {
        this.apply(connectionFor(get(preferences)), { silent: true });
        if (!isTauri) {
            // No Rust side: the WebSocket transport reports disconnects itself.
            return () => {};
        }
        return await listen<{ connected: boolean; reason?: string }>(
            "prover:status",
            (event) => {
                this.appState.serverStatus = event.payload.connected ? "connected" : "disconnected";
            },
        );
    }
}
