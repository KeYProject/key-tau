import type { BackendDef } from '../types';

export const backend: BackendDef = {
    id: 'keyther-solidity',
    label: 'KeYther (Solidity)',
    description: 'KeYther prover for Ethereum / Solidity smart contracts. Full term interaction.',
    order: 3,
    capabilities: {
        hasTermSpans: true,
        hasTacletInfo: true,
        hasSave: true,
        hasScriptMacro: false,
    },
};
