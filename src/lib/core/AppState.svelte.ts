import type { Client, NodeId, NodeStatus, ProofId, ServerStatus } from "./api";
import type { BackendCapabilities } from "$lib/backends/registry";
import type { ReactiveSignal } from "./reactive.svelte";

export type AppState = {
    client: Client;
    /** Current proof, or null when nothing is loaded. */
    proof: ProofId | null;
    /** Currently selected node in the proof tree. */
    active_node: NodeId | null;
    /** Classification of active_node (set by ProofTree when a node is selected). */
    active_node_status: NodeStatus | null;
    /** Observable connection state — updated by Client.onStatusChange and the prover:status Tauri event. */
    serverStatus: ServerStatus;
    /** Fired whenever the proof tree structure changes (rule applied, auto-proof, etc.). */
    proofTreeChanged: ReactiveSignal;
    /** Capability flags for the currently selected backend. */
    capabilities: BackendCapabilities;
};
