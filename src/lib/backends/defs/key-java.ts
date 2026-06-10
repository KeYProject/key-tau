import type { BackendDef } from '../types';

export const backend: BackendDef = {
    id: 'key-java',
    label: 'KeY (Java backend)',
    description: 'Standard KeY prover for Java programs.',
    order: 2,
    capabilities: {
        hasTermSpans: true,
        hasTacletInfo: true,
        hasSave: true,
        hasScriptMacro: true,
    },
};
