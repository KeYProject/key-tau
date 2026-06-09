<script lang="ts" module>
    import type { Client, NodeId, ProofId, NodeStatus } from "./api";
    import type { BackendCapabilities } from "./backends/registry";
    import type { ReactiveSignal } from "./reactive";

    export type AppState = {
        client: Client;
        /** Current proof, or null when nothing is loaded. */
        proof: ProofId | null;
        /** Currently selected node in the proof tree. */
        active_node: NodeId | null;
        /** Classification of active_node (set by ProofTree when a node is selected). */
        active_node_status: NodeStatus | null;
        /** Fired whenever the proof tree structure changes (rule applied, auto-proof, etc.). */
        proofTreeChanged: ReactiveSignal;
        /** Capability flags for the currently selected backend. */
        capabilities: BackendCapabilities;
    };
</script>
