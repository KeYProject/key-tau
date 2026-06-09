/**
 * Backend flavor and capability definitions.
 *
 * Three server implementations are supported:
 *   - key-java    : full KeY (Java-only profile), minimal NodeTextDesc (no terms/taclet info)
 *   - key-rust    : KeY with Rust-accelerated proof search, full NodeTextDesc
 *   - keyther-solidity : KeYther for Ethereum/Solidity smart contracts, full NodeTextDesc
 *
 * All three backends now use the same JSON field names after the server-side alignment:
 *   NodeTextDesc → { id, sequent, terms?, tacletAppInfo? }
 *   EnvApi       → dispose()
 *
 * No runtime response normalisation is required in the frontend.
 */

export type BackendFlavor = "key-java" | "key-rust" | "keyther-solidity";

export type BackendCapabilities = {
    /** Identifier for the backend. */
    flavor: BackendFlavor;
    /**
     * Whether the server populates NodeTextDesc.terms / NodeTextSpan children.
     * When false the sequent is rendered as a single non-interactive span.
     */
    hasTermSpans: boolean;
    /** Whether NodeTextDesc.tacletAppInfo is populated. */
    hasTacletInfo: boolean;
    /** Whether proof/save is supported. */
    hasSave: boolean;
    /** Whether proof/script and proof/macro are supported. */
    hasScriptMacro: boolean;
};

export const BACKEND_CAPABILITIES: Record<BackendFlavor, BackendCapabilities> = {
    "key-java": {
        flavor: "key-java",
        hasTermSpans: false,
        hasTacletInfo: false,
        hasSave: true,
        hasScriptMacro: true,
    },
    "key-rust": {
        flavor: "key-rust",
        hasTermSpans: true,
        hasTacletInfo: true,
        hasSave: true,
        hasScriptMacro: true,
    },
    "keyther-solidity": {
        flavor: "keyther-solidity",
        hasTermSpans: true,
        hasTacletInfo: true,
        hasSave: true,
        hasScriptMacro: false,
    },
};

export const BACKEND_LABELS: Record<BackendFlavor, string> = {
    "key-java": "KeY (Java backend)",
    "key-rust": "KeY (Rust profile)",
    "keyther-solidity": "KeYther (Solidity)",
};

export const BACKEND_DESCRIPTIONS: Record<BackendFlavor, string> = {
    "key-java": "Standard KeY prover for Java programs. Basic sequent display without interactive term selection.",
    "key-rust": "KeY prover with Rust-accelerated proof search. Full interactive taclet application on sequent terms.",
    "keyther-solidity": "KeYther prover for Ethereum / Solidity smart contracts. Full term interaction.",
};
