import type { BackendDef } from '../types';

export const backend: BackendDef = {
    id: 'keyther-solidity',
    label: 'KeYther (Solidity)',
    description: 'KeY prover for Solidity smart contracts',
    order: 3,
    capabilities: {
        hasTermSpans: true,
        hasTacletInfo: true,
        hasSave: true,
        hasScriptMacro: false,
    },
};
