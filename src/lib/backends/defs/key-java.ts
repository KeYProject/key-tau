import type { BackendDef } from '../types';

export const backend: BackendDef = {
    id: 'key-java',
    label: 'KeY (Java backend)',
    description: 'Standard KeY prover for Java programs. Basic sequent display without interactive term selection.',
    order: 2,
    capabilities: {
        hasTermSpans: false,
        hasTacletInfo: false,
        hasSave: true,
        hasScriptMacro: true,
    },
};
