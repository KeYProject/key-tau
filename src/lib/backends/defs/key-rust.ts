import type { BackendDef } from '../types';

export const backend: BackendDef = {
    id: 'key-rust',
    label: 'KeY (Rust profile)',
    description: 'KeY prover with Rust-accelerated proof search. Full interactive taclet application on sequent terms.',
    order: 1,
    capabilities: {
        hasTermSpans: true,
        hasTacletInfo: true,
        hasSave: true,
        hasScriptMacro: true,
    },
};
