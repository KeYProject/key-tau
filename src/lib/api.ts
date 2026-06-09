import { invoke } from "@tauri-apps/api/core";

export type ConnectionConfig =
    | { type: "local" }
    | { type: "tcp"; host: string; port: number };

export class Client {
    /**
     * Switch the active server connection.
     * - `{ type: "local" }` — spawns api.jar locally via stdin/stdout.
     * - `{ type: "tcp", host, port }` — connects to an already-running server.
     */
    public async connect(config: ConnectionConfig): Promise<void> {
        return await invoke("connect", { config });
    }

    async send(method: string, payload: any): Promise<any> {
        let resp: any = await invoke("send_msg", {
            method: method,
            params: payload,
        });

        console.debug(resp);

        if (resp.error) {
            let err = new ApiError();
            err.code = resp.error.code;
            err.data = resp.error.data;
            err.message = resp.error.message;
            err.method = method;
            throw err;
        }

        return resp.result;
    }

    public async version(): Promise<string> {
        return await this.send("meta/version", null);
    }

    public async load(params: LoadParams): Promise<ProofId> {
        let framed: any = {
            problemFile: {
                uri: params.problemFile,
            },
            $class: "org.keyproject.key.api.data.LoadParams",
        };

        // if (params.bootClassPath) {
        //     framed.bootClassPath = { uri: params.bootClassPath };
        // }

        // if (params.classPath) {
        //     framed.classPath = params.classPath.map((x) => ({ uri: x }));
        // }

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
    ): Promise<NodeDesc> {
        return await this.send("proof/goals", [proof, onlyOpened, onlyEnabled]);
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
}

//Custom error class for API errors
class ApiError {
    code: number = 0;
    data: string = "";
    message: string = "";
    method: string = "";

    public toString(): string {
        return `${this.message} (Code ${this.code}) while calling ${this.method}:\n${this.data}`;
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
    nodeId: NodeId;
    pio: string;
    id: string;
};

export enum TermActionKind {
    Builtin = 0,
    Script = 1,
    Macro = 2,
    Taclet = 3,
};
