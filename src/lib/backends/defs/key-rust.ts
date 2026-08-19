import type { BackendDef } from "../types";

export const backend: BackendDef = {
  id: "key-rust",
  label: "RustyKeY",
  description: "KeY prover for Rust programs.",
  order: 1,
  capabilities: {
    hasTermSpans: true,
    hasTacletInfo: true,
    hasSave: true,
    hasScriptMacro: true,
  },
  highlightedSymbols: [
    "TRUE",
    "FALSE",
    "\\if",
    "\\then",
    "\\else",
    "\\forall",
    "\\exists",
  ],
};
