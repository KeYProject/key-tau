// Re-exports for backwards compatibility.
// New code should import directly from '$lib/backends/registry'.
export type { BackendFlavor, BackendDef, BackendCapabilities } from './backends/registry';
export { BACKENDS, getBackend } from './backends/registry';

// Legacy named exports kept so existing callers don't break.
import { BACKENDS, getBackend } from './backends/registry';
import type { BackendFlavor } from './backends/registry';

export const BACKEND_LABELS: Record<string, string> = Object.fromEntries(
    BACKENDS.map((b) => [b.id, b.label]),
);

export const BACKEND_DESCRIPTIONS: Record<string, string> = Object.fromEntries(
    BACKENDS.map((b) => [b.id, b.description]),
);

/** @deprecated Use getBackend(id).capabilities */
export const BACKEND_CAPABILITIES: Record<string, ReturnType<typeof getBackend>['capabilities']> =
    Object.fromEntries(BACKENDS.map((b) => [b.id, b.capabilities]));
