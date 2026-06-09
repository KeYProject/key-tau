export type BackendCapabilities = {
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

export type BackendDef = {
    /** Unique string identifier stored in preferences. */
    id: string;
    /** Short human-readable name shown in the UI. */
    label: string;
    /** One-sentence description shown in the preferences dialog. */
    description: string;
    /**
     * Display order in the preferences list. Lower values appear first.
     * Defaults to 99 when omitted.
     */
    order?: number;
    capabilities: BackendCapabilities;
};
