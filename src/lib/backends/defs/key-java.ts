import type { BackendDef } from '../types';

export const backend: BackendDef = {
    id: 'key-java',
    label: 'KeY (Java backend)',
    description: 'Standard KeY prover for Java programs. Full interactive taclet application on sequent terms.',
    order: 2,
    capabilities: {
        hasTermSpans: true,
        hasTacletInfo: true,
        hasSave: true,
        hasScriptMacro: true,
    },
};
