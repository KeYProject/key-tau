import { invoke } from "@tauri-apps/api/core";
import {
    type BackendFlavor,
    type BackendCapabilities,
    getBackend,
} from "$lib/backends/registry";
import { isTauri } from "./platform";
import { WebSocketTransport } from "./wsTransport";

export type ConnectionConfig =
    /** Spawn the JAR and talk to it over stdin/stdout (`--std` flag). */
    | { type: "local-stdin" }
    /** Spawn the JAR with `--server PORT`, then connect to it via TCP. */
    | { type: "local-tcp"; port: number }
    /** Connect to an already-running server over TCP. */
    | { type: "tcp"; host: string; port: number }
    /** Connect to a server started with `--websocket` (works in the browser). */
    | { type: "websocket"; url: string };

/**
 * WebSocket URL for a config. In the browser every config maps to a
 * WebSocket connection (there is no Rust side to spawn JARs or open TCP).
 */
function wsUrlFor(config: ConnectionConfig): string {
    switch (config.type) {
        case "websocket":
            return config.url;
        case "tcp":
            return `ws://${config.host}:${config.port}`;
        case "local-tcp":
            return `ws://localhost:${config.port}`;
        case "local-stdin":
            return "ws://localhost:6789";
    }
}

/** Observable connection state of the backend server. */
export type ServerStatus = "disconnected" | "connecting" | "connected";

export class Client {
    private _flavor: BackendFlavor = "key-rust";
    private _config: ConnectionConfig = { type: "local-tcp", port: 6789 };
    /**
     * Path to api.jar used for local connections.  Null means no jar is configured;
     * local mode will be skipped.
     */
    private _jarPath: string | null = null;
    /**
     * True once the Tauri-side `connect` command has been called for the
     * current config.  Reset on every `connect()` call so that a fresh server
     * is started when the user changes connection settings.
     */
    private _serverStarted = false;

    /** Active WebSocket transport (browser, or `websocket` config in Tauri). */
    private _ws: WebSocketTransport | null = null;

    /**
     * Optional callback invoked whenever the connection status changes.
     * Wire this to update AppState.serverStatus from +page.svelte.
     */
    public onStatusChange: ((status: ServerStatus) => void) | null = null;

    /** True when this config is served by the WebSocket transport. */
    private get usesWebSocket(): boolean {
        return !isTauri || this._config.type === "websocket";
    }

    private _setStatus(s: ServerStatus) {
        this.onStatusChange?.(s);
    }

    /** The currently stored connection config (may be stale if not yet applied). */
    public get config(): ConnectionConfig { return this._config; }
    /** The jar path used for local connections (null = not configured). */
    public get jarPath(): string | null { return this._jarPath; }

    /** Update the active backend flavor (call whenever preferences change). */
    public setFlavor(flavor: BackendFlavor): void {
        this._flavor = flavor;
    }

    /** Capability flags for the currently configured backend. */
    public get capabilities(): BackendCapabilities {
        return getBackend(this._flavor).capabilities;
    }

    /**
     * Store the connection config and jar path, then connect/spawn.
     * For TCP: connects immediately.
     * For local modes with a configured JAR: spawns the server immediately.
     *
     * @param jarPath  Path to api.jar (local mode only).  Null/undefined = no jar
     *                 configured; local mode will silently skip connecting.
     */
    public async connect(config: ConnectionConfig, jarPath?: string | null): Promise<void> {
        this._config = config;
        this._jarPath = jarPath ?? null;
        this._serverStarted = false;
        if (this.usesWebSocket || config.type === "tcp" || jarPath) {
            await this.ensureServerStarted();
        } else {
            // Local mode without a configured jar: stay disconnected.
            this._setStatus("disconnected");
        }
    }

    /**
     * Ensure the backend server is running.  For local mode this triggers the
     * actual JVM spawn on the first call after each `connect()`.
     * For TCP this is a no-op (already connected in `connect()`).
     */
    private async ensureServerStarted(): Promise<void> {
        if (this._serverStarted) {
            return;
        }
        if (this.usesWebSocket) {
            await this.connectWebSocket();
            return;
        }
        if (this._config.type !== "tcp" && !this._jarPath) {
            throw new ApiError("No server JAR configured. Select api.jar in Preferences → Backend.");
        }
        this._setStatus("connecting");
        try {
            await invoke("connect", { config: this._config, jarPath: this._jarPath ?? null });
            this._serverStarted = true;
            this._setStatus("connected");
        } catch (err) {
            this._setStatus("disconnected");
            throw err;
        }
    }

    private async connectWebSocket(): Promise<void> {
        this._ws?.close();
        const ws = new WebSocketTransport();
        ws.onClose = () => {
            if (this._ws === ws) {
                this._serverStarted = false;
                this._setStatus("disconnected");
            }
        };
        this._setStatus("connecting");
        try {
            await ws.connect(wsUrlFor(this._config));
            this._ws = ws;
            this._serverStarted = true;
            this._setStatus("connected");
        } catch (err) {
            this._setStatus("disconnected");
            throw err;
        }
    }

    /**
     * Quick TCP probe — returns true if something is accepting connections at
     * host:port. Browsers cannot open raw TCP sockets, so this is always
     * false there (the caller then connects directly instead of probing).
     */
    public async probeTcp(host: string, port: number): Promise<boolean> {
        if (!isTauri) return false;
        return await invoke<boolean>("probe_tcp", { host, port });
    }

    async send(method: string, payload: any): Promise<any> {
        const resp: any = this.usesWebSocket
            ? await (this._ws?.sendMsg(method, payload) ??
                  Promise.resolve({ error: { code: -32000, message: "Server not connected" } }))
            : await invoke("send_msg", { method: method, params: payload });

        if (resp.error) {
            const err = new ApiError();
            err.code    = resp.error.code;
            err.data    = resp.error.data ?? "";
            err.message = resp.error.message;
            err.method  = method;
            // Connection errors mean we're no longer connected.
            if (err.isConnectionError()) {
                this._serverStarted = false;
                this._setStatus("disconnected");
            }
            throw err;
        }

        return resp.result;
    }

    public async version(): Promise<string> {
        return await this.send("meta/version", null);
    }

    public async load(params: LoadParams): Promise<ProofId> {
        await this.ensureServerStarted();
        let framed: any = {
            problemFile: {
                uri: params.problemFile,
            },
            $class: "org.keyproject.key.api.data.LoadParams",
        };

        if (params.includes) {
            framed.includes = params.includes.map((x) => ({ uri: x }));
        }

        return await this.send("loading/load", framed);
    }

    public async loadKey(content: string): Promise<ProofId> {
        return await this.send("loading/loadKey", content);
    }

    public async proofTreeRoot(proof: ProofId): Promise<TreeNodeDesc> {
        return await this.send("proofTree/root", proof);
    }

    /**
     * Lists the proofs currently loaded on the server. The server keeps its
     * state across client connections, so this allows resuming after a
     * reconnect. Older servers without this endpoint will throw.
     */
    public async proofList(): Promise<ProofId[]> {
        const res = await this.send("proof/list", null);
        return Array.isArray(res) ? res : [];
    }

    public async proofTreeChildren(
        proof: ProofId,
        nodeId: NodeId,
    ): Promise<TreeNodeDesc[]> {
        let tree_node = {
            id: nodeId.nodeId,
            $class: "org.keyproject.key.api.data.KeyIdentifications$TreeNodeId",
        };

        return await this.send("proofTree/children", [proof, tree_node]);
    }

    public async goalPrint(
        id: NodeId,
        options: PrintOptions,
    ): Promise<NodeTextDesc> {
        return await this.send("goal/print", [id, options]);
    }

    public async proofGoals(
        proof: ProofId,
        onlyOpened: boolean,
        onlyEnabled: boolean,
    ): Promise<NodeDesc[]> {
        const res = await this.send("proof/goals", [proof, onlyOpened, onlyEnabled]);
        const list: any[] = Array.isArray(res) ? res : res ? [res] : [];
        // The server record uses the field name `nodeid` and sends `children: null`
        // for leaves; normalize to the NodeDesc shape used by the UI.
        const norm = (n: any): NodeDesc => ({
            nodeId: n.nodeId ?? n.nodeid,
            branchLabel: n.branchLabel ?? "",
            scriptRuleApplication: n.scriptRuleApplication ?? false,
            children: (n.children ?? []).map(norm),
            description: n.description ?? "",
        });
        return list.map(norm);
    }

    public async proofAuto(
        proof: ProofId,
        options: StrategyOptions,
    ): Promise<ProofStatus> {
        let options_framed: any = options;
        options_framed.$class = "org.keyproject.key.api.data.StrategyOptions";

        return await this.send("proof/auto", [proof, options_framed]);
    }

    public async proofPruneTo(id: NodeId): Promise<NodeDesc[]> {
        return await this.send("proof/pruneTo", [id]);
    }

    public async goalActions(id: NodeTextId, caretPosition: number) {
        return await this.send("goal/actions", [id, caretPosition]);
    }

    /** Release a print-out registered by goalPrint on the server. */
    public async goalFreePrint(id: NodeTextId): Promise<void> {
        await this.send("goal/free", [id]);
    }

    public async applyAction(id: TermActionId): Promise<boolean> {
        return await this.send("goal/apply_action", [id]);
    }

    /// Saves the proof with the given ID to the given file path.
    ///
    /// The proof must have been loaded previously and not yet been disposed.
    /// Returns an ApiError if saving fails for any reason.
    public async saveProof(proof: ProofId, path: string): Promise<void> {
        return await this.send("proof/save", [proof, path]);
    }

    /**
     * Dispose an environment, freeing all proofs within it.
     */
    public async disposeEnv(envId: EnvId): Promise<boolean> {
        return await this.send("env/dispose", [envId]);
    }
}

/** Represents a JSON-RPC or connection-layer error returned by the server. */
export class ApiError extends Error {
    code:    number = 0;
    data:    string = "";
    method:  string = "";

    /** True for transport-level errors (server not running, connection lost, etc.). */
    isConnectionError(): boolean {
        return this.code === -32000 || this.code === -32001;
    }

    /** Human-readable summary suitable for display in the UI. */
    userMessage(): string {
        if (this.code === -32000) return "Server is not running. Open a proof file to start it.";
        if (this.code === -32001) return "Lost connection to the server.";
        if (this.message) return this.message;
        return "An unknown server error occurred.";
    }

    toString(): string {
        const where_ = this.method ? ` (${this.method})` : "";
        const detail = this.data   ? `\n${this.data}`    : "";
        return `${this.userMessage()}${where_}${detail}`;
    }
}

export type ProofId = {
    env: EnvId;
    proofId: string;
};

export type EnvId = {
    envId: string;
};

export type NodeId = {
    nodeId: string;
    proofId: ProofId;
};

export type TreeNodeDesc = {
    id: NodeId;
    name: string;
};

/**
 * Classification of a proof-tree node.
 *  open  – open leaf goal (taclets + macros applicable)
 *  closed – closed leaf goal (nothing applicable)
 *  inner – inner node with children (only macros may apply)
 */
export type NodeStatus = "open" | "closed" | "inner";

export type PrintOptions = {
    unicode: boolean;
    width: number;
    indentation: number;
    pure: boolean;
    termLabels: boolean;
};

export type NodeTextDesc = {
    id: NodeTextId;
    sequent: string;
    terms: NodeTextSpan[];
    tacletAppInfo: string | null;
};

export type NodeTextSpan = {
    start: number;
    end: number;
    children: NodeTextSpan[];
};

export type NodeTextId = {
    nodeId: NodeId;
    nodeTextId: number;
};

export type TreeNodeId = {
    id: string;
};

export type NodeDesc = {
    nodeId: NodeId;
    branchLabel: string;
    scriptRuleApplication: boolean;
    children: NodeDesc[];
    description: string;
};

export type LoadParams = {
    problemFile: string;
    includes: string[] | null;
};

// If null, the server chooses the default value.
export type StrategyOptions = {
    method: string | null;
    nonLinArith: string | null;
    stopMode: string | null;
    maxSteps: number;
};

export type ProofStatus = {
    id: ProofId;
    openGoals: number;
    closeGoals: number;
};

export type TermActionDesc = {
    commandId: TermActionId;
    displayName: string;
    description: string;
    category: string | null;
    kind: TermActionKind;
};

export type TermActionId = {
    nodeTextId: NodeTextId;
    pio: string;
    id: string;
    caretPos: number;
};

export enum TermActionKind {
    Builtin = 0,
    Script = 1,
    Macro = 2,
    Taclet = 3,
};
