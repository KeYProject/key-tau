# KeyUI — Extension Design

This document describes the extension points built into KeyUI.  
Each section explains the concept, lists the exact files involved, and gives a
minimal worked example.

---

## Table of Contents

1. [Adding a new backend](#1-adding-a-new-backend)
2. [Adding a new preference pane](#2-adding-a-new-preference-pane)
3. [Architecture overview](#3-architecture-overview)

---

## 1. Adding a new backend

### Concept

A *backend* is a running Java server that the UI communicates with over
JSON-RPC (either via stdio for a local process or TCP for a remote one).
Each backend is described by a `BackendDef` object that carries an identifier,
display strings, a display order, and a `BackendCapabilities` record that tells
the UI which features the server supports.

The registry (`src/lib/backends/registry.ts`) uses Vite's `import.meta.glob`
to auto-discover every file inside `src/lib/backends/defs/`.  
**No existing file needs to change** — drop a new definition file and the UI
picks it up automatically.

### Files involved

| Path | Role |
|------|------|
| `src/lib/backends/types.ts` | `BackendDef` and `BackendCapabilities` type definitions |
| `src/lib/backends/registry.ts` | Auto-discovers `defs/*.ts`, exports `BACKENDS` and `getBackend()` |
| `src/lib/backends/defs/*.ts` | One file per backend — **the only file you create** |

### `BackendDef` shape

```typescript
// src/lib/backends/types.ts
export type BackendCapabilities = {
    /** Server returns NodeTextDesc.terms — enables interactive taclet application. */
    hasTermSpans: boolean;
    /** Server returns NodeTextDesc.tacletAppInfo. */
    hasTacletInfo: boolean;
    /** proof/save RPC is available. */
    hasSave: boolean;
    /** proof/script and proof/macro RPCs are available. */
    hasScriptMacro: boolean;
};

export type BackendDef = {
    id: string;           // stored in preferences; must be unique
    label: string;        // shown in the Backend preferences pane
    description: string;  // one-sentence hint shown below the label
    order?: number;       // display order (lower = first); default 99
    capabilities: BackendCapabilities;
};
```

### Step-by-step

**1. Create the definition file**

```typescript
// src/lib/backends/defs/my-backend.ts
import type { BackendDef } from '../types';

export const backend: BackendDef = {
    id: 'my-backend',
    label: 'My Backend',
    description: 'Short description shown in the preferences dialog.',
    order: 4,
    capabilities: {
        hasTermSpans: true,
        hasTacletInfo: true,
        hasSave: false,
        hasScriptMacro: false,
    },
};
```

That is the only file you need to create or modify.

**2. Verify the result**

- The Backend preference pane shows the new entry automatically.
- `getBackend('my-backend').capabilities` returns the correct flags.
- Selecting the backend in preferences adjusts which UI elements are enabled
  (e.g. Save is hidden when `hasSave` is `false`).

### How capability flags gate UI features

| Flag | Where it is checked |
|------|---------------------|
| `hasSave` | `src/lib/components/header/Header.svelte` — Save menu item is hidden |
| `hasTermSpans` / `hasTacletInfo` | Available via `appState.capabilities`; add checks where needed |
| `hasScriptMacro` | Available via `appState.capabilities` for future script/macro UI |

To gate a new UI element on a capability, read `appState.capabilities` (which
is kept in sync with the selected backend by `src/routes/+page.svelte`):

```svelte
{#if appState.capabilities.hasSave}
    <button onclick={saveProof}>Save…</button>
{/if}
```

### Server-side requirements

All backends must follow the unified JSON-RPC field names established during
the 2025 server alignment:

| JSON field | Meaning |
|------------|---------|
| `sequent` | Plain-text sequent string in `NodeTextDesc` |
| `tacletAppInfo` | Taclet application info string in `NodeTextDesc` |
| `env/dispose` | Method to free an environment (not `disposeEnv`) |

See `server/rust-api/.../NodeTextDesc.java` and
`server/solidity-api/.../EnvApi.java` for reference implementations.

---

## 2. Adding a new preference pane

### Concept

Preferences are split into *sections*, each rendered as a sidebar entry in the
Preferences dialog.  Every section owns its draft state, knows how to
initialise itself from saved preferences, and knows how to merge its draft back
into the full `Preferences` object on save.

The section registry (`src/lib/components/preferences/registry.ts`) is an
ordered array of `PrefSectionDef` objects.  `PreferencesDialog.svelte` is a
pure shell that iterates this array — **it never needs to change** when a new
section is added.

### Files involved

| Path | Role |
|------|------|
| `src/lib/components/preferences/registry.ts` | Ordered array of section definitions — **only file to edit** |
| `src/lib/components/preferences/*.svelte` | One component per section |
| `src/lib/components/PreferencesDialog.svelte` | Shell — renders sidebar + active section; never touched |
| `src/lib/preferences.ts` | `Preferences` type and default values |

### `PrefSectionDef` shape

```typescript
// src/lib/components/preferences/registry.ts
export type PrefSectionDef = {
    id: string;                          // unique key
    label: string;                       // sidebar label
    icon: string;                        // single character / emoji shown in sidebar
    component: Component<{ draft: any }>; // Svelte component
    /** Extract a working copy from saved preferences. */
    createDraft(prefs: Preferences): any;
    /** Merge the draft back into a full Preferences object. */
    applyDraft(draft: any, prefs: Preferences): Preferences;
};
```

### Shared CSS utilities

`PreferencesDialog.svelte` injects a set of utility classes into every section
component via `:global` rules scoped to `.content`.  You can use these class
names in your section without defining them:

| Class | Purpose |
|-------|---------|
| `.section-label` | Uppercase section heading |
| `.hint` | Small italic hint paragraph |
| `.options` | Vertical stack of radio-card options |
| `.option` | Individual radio card (highlights on selection) |
| `.opt-body`, `.opt-name`, `.opt-desc` | Text layout inside a radio card |
| `.row` | Horizontal flex row for form fields |
| `.field`, `.field.wide`, `.field.narrow` | Flex-column form field |
| `.input` | Styled `<input>` or `<select>` |

Section-specific styles go in the component's own `<style>` block (scoped
automatically by Svelte).

### Step-by-step

**1. Add the new field(s) to `Preferences`**

```typescript
// src/lib/preferences.ts
export type Preferences = {
    connection: ConnectionConfig;
    flavor: BackendFlavor;
    fonts: { ... };
    mySection: { enabled: boolean; value: string }; // ← add
};

export const DEFAULT_PREFS: Preferences = {
    ...
    mySection: { enabled: false, value: 'default' }, // ← add default
};
```

Also update `loadPrefs()` to include the new key in the shallow-merge so
existing saved preferences get the default value:

```typescript
return {
    ...DEFAULT_PREFS,
    ...saved,
    mySection: { ...DEFAULT_PREFS.mySection, ...(saved.mySection ?? {}) },
    fonts: { ... },
};
```

**2. Create the section component**

The component receives a `draft` prop that is a Svelte 5 reactive proxy.
Mutate it directly — changes flow back to the dialog automatically.

```svelte
<!-- src/lib/components/preferences/MySectionSection.svelte -->
<script lang="ts">
    type Draft = { enabled: boolean; value: string };
    let { draft }: { draft: Draft } = $props();
</script>

<h3 class="section-label">My Section</h3>
<p class="hint">Configure something useful.</p>

<label class="option">
    <input type="checkbox" bind:checked={draft.enabled} />
    <div class="opt-body">
        <span class="opt-name">Enable feature</span>
        <span class="opt-desc">Turns the feature on or off.</span>
    </div>
</label>

{#if draft.enabled}
    <div class="row">
        <div class="field">
            <label for="my-value">Value</label>
            <input id="my-value" class="input" bind:value={draft.value} />
        </div>
    </div>
{/if}
```

**3. Register the section**

Add one entry to `PREF_SECTIONS` in the registry.  The array order controls
the sidebar order.

```typescript
// src/lib/components/preferences/registry.ts
import MySectionSection from './MySectionSection.svelte';

export const PREF_SECTIONS: PrefSectionDef[] = [
    // ... existing sections ...
    {
        id: 'mySection',
        label: 'My Section',
        icon: '✦',
        component: MySectionSection as Component<{ draft: any }>,
        createDraft: (p) => ({ ...p.mySection }),
        applyDraft:  (d, p) => ({ ...p, mySection: d }),
    },
];
```

That is all.  The new tab appears in the sidebar, persists across sessions, and
participates in Cancel/Save correctly.

---

## 3. Architecture overview

```
src/
├── lib/
│   ├── backends/
│   │   ├── types.ts          BackendDef, BackendCapabilities
│   │   ├── registry.ts       BACKENDS[], getBackend() — glob auto-discovery
│   │   └── defs/
│   │       ├── key-rust.ts
│   │       ├── key-java.ts
│   │       └── keyther-solidity.ts
│   │
│   ├── components/
│   │   └── preferences/
│   │       ├── registry.ts            PREF_SECTIONS[]
│   │       ├── BackendSection.svelte
│   │       ├── ConnectionSection.svelte
│   │       └── FontsSection.svelte
│   │
│   ├── api.ts          Client class — JSON-RPC over Tauri IPC
│   ├── AppState.svelte AppState type (client, proof, active_node, capabilities)
│   ├── preferences.ts  Preferences type, store, load/save helpers
│   └── sequentTabs.ts  Tab/column state for the sequent area
│
├── routes/
│   └── +page.svelte    Root layout — workspace, pane resizing, tab management
│
src-tauri/src/
├── lib.rs     Tauri app entry — manages ProverState
└── prover.rs  JSON-RPC proxy (local stdio or TCP), KillOnDrop child guard
```

### Data flow for backend selection

```
User picks backend in Preferences
        │
        ▼
preferences store updated (flavor = 'key-rust')
        │
        ▼
$effect in +page.svelte
   client.setFlavor(flavor)          — Client stores the string
   appState.capabilities = getBackend(flavor).capabilities
        │
        ▼
Components read appState.capabilities to show/hide features
Client.goalPrint() returns normalised NodeTextDesc (no adapter needed
after server-side field unification)
```

### Data flow for preferences save

```
User edits fields in a section component
        │  (draft is a Svelte 5 deep proxy — mutations are tracked)
        ▼
PreferencesDialog.save()
   for each section: p = sec.applyDraft(drafts[sec.id], p)
   preferences.set(p)                — persisted to localStorage
   if connection changed: onApply(p.connection)
        │
        ▼
+page.svelte $effect re-runs, updates client flavor + capabilities
onApply triggers Client.connect() for TCP or defers for local
```
