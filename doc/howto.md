# KeY-τ — Extension HOWTO

Recipes for the common extension tasks. The architectural background is in
[design.md](design.md).

All extension points follow the same pattern: a registry auto-discovers
definition files in a `defs/` directory, so **you only create files — you
never edit existing ones**. (The single exception is adding a new top-level
menu, §2, which is a one-line list entry.)

---

## 1. Add a menu action (optionally with a toolbar button)

Create one file in `src/lib/actions/defs/`:

```typescript
// src/lib/actions/defs/export-proof.ts
import type { ActionDef } from "../types";

export const action: ActionDef = {
    id: "file.export",
    label: "Export…",                 // menu label + toolbar tooltip
    shortcut: "mod+E",                // optional; displayed AND key-bound
    menu: { menu: "file", group: 3, order: 20 },
    run: async (ctx) => {
        // ctx gives you: appState, files, openPreferences(), reportError(), quit()
        if (!ctx.appState.proof) return;
        // ... do the work; report failures via ctx.reportError(msg)
    },
};
```

A file may also export `actions: ActionDef[]` for several related actions.

**Placement fields**

- `menu.menu` — which menu (`"file"`, `"view"`, …; see §2).
- `menu.group` — items with the same group form a section; a separator is
  drawn between different groups.
- `menu.order` — position within the group.

**Also show it in the toolbar** — add a `toolbar` block (and usually an icon):

```typescript
    icon: '<path d="M2 8h12M8 2v12"/>',     // inner SVG, 16×16 viewBox
    toolbar: { order: 50, label: "Export", sep: false },
```

`sep: true` draws a separator before the button. For a toolbar widget with
its own internal state, pass a component instead:
`toolbar: { order: 5, component: MyWidget }` where `MyWidget` takes
`{ ctx: ActionContext }` (see `defs/auto-proof.ts`).

**Conditional display**

```typescript
    visible: (ctx) => ctx.appState.capabilities.hasSave,  // hide entirely
    enabled: (ctx) => ctx.appState.proof !== null,        // grey out
```

Both are re-evaluated reactively (they read Svelte `$state`).

**Dynamic entries** (like Recent Files): implement `items(ctx)` returning
`{ id, label, title?, run }[]`; they render as a section under your label.

## 2. Add a new top-level menu

Add one entry to `src/lib/actions/menus.ts`:

```typescript
export const MENUS: MenuDef[] = [
    { id: "file", label: "File" },
    { id: "proof", label: "Proof" },   // ← new
    { id: "view", label: "View" },
];
```

Then target it from action defs with `menu: { menu: "proof", ... }`.
This is the only extension that edits an existing file — the menu bar is a
single ordered list, and the order is the point.

---

## 3. Add a workspace pane

Two files: the component and its registration.

```svelte
<!-- src/lib/views/Statistics.svelte -->
<script lang="ts">
    import type { AppState } from "$lib/core/AppState.svelte.ts";
    let { appState }: { appState: AppState } = $props();
</script>

<h3>Statistics</h3>
<!-- read appState.proof, appState.client, … -->
```

```typescript
// src/lib/panes/defs/statistics.ts
import type { PaneDef } from "../types";
import Statistics from "$lib/views/Statistics.svelte";

export const pane: PaneDef = {
    id: "statistics",     // also keys the per-pane font override
    label: "Statistics",  // shown in Preferences → Fonts
    order: 40,            // left-to-right position
    defaultFlex: 2,       // initial width relative to other panes
    minWidth: 120,
    component: Statistics,
};
```

The pane appears in the workspace with drag-resize handles, participates in
per-pane font preferences automatically, and is wrapped in the standard
`Panel` chrome. Set `chrome: "bare"` if the pane draws its own chrome
(see `defs/sequent-area.ts`).

**Reacting to proof changes**: re-run work when the tree changes by reading
the signal in an effect:

```typescript
$effect(() => {
    appState.proofTreeChanged.count;   // re-runs on every notify()
    reload();
});
```

---

## 4. Add a backend

One file in `src/lib/backends/defs/`:

```typescript
// src/lib/backends/defs/my-backend.ts
import type { BackendDef } from "../types";

export const backend: BackendDef = {
    id: "my-backend",        // stored in preferences; must be unique
    label: "My Backend",
    description: "One-sentence hint shown in the preferences dialog.",
    order: 4,
    capabilities: {
        hasTermSpans: true,    // NodeTextDesc.terms → interactive taclet menu
        hasTacletInfo: true,   // NodeTextDesc.tacletAppInfo populated
        hasSave: false,        // proof/save RPC available
        hasScriptMacro: false, // proof/script + proof/macro available
    },
};
```

It appears in Preferences → Backend (with its own per-backend JAR picker).
Gate new UI on capabilities via `appState.capabilities.<flag>`.

**Server-side expectations** (all backends must speak the unified protocol):
`NodeTextDesc { sequent, terms, tacletAppInfo }`, `env/dispose`,
`proof/list` for reconnect-resume (optional but recommended), and the
`--std` / `--server PORT` CLI flags used by the connection modes.

---

## 5. Add a preference section

Two files in `src/lib/components/preferences/`: the section component and a
def. If the section stores new data, also extend the `Preferences` type.

**a) Extend `Preferences`** (only if you store new fields) in
`src/lib/core/preferences.ts` — add the field, a default in `DEFAULT_PREFS`,
and include it in the shallow-merge in `loadPrefs()` so older saved
preferences pick up the default.

**b) The component** receives a `draft` prop (a Svelte 5 deep proxy — mutate
it directly):

```svelte
<!-- src/lib/components/preferences/MySection.svelte -->
<script lang="ts">
    type Draft = { enabled: boolean };
    let { draft }: { draft: Draft } = $props();
</script>

<h3 class="section-label">My Section</h3>
<label class="option">
    <input type="checkbox" bind:checked={draft.enabled} />
    <div class="opt-body"><span class="opt-name">Enable feature</span></div>
</label>
```

Shared CSS utility classes are injected by `PreferencesDialog` and usable in
any section: `.section-label`, `.hint`, `.options`, `.option`, `.opt-body`,
`.opt-name`, `.opt-desc`, `.row`, `.field` (`.wide`/`.narrow`), `.input`.

**c) The def**:

```typescript
// src/lib/components/preferences/defs/my-section.ts
import type { Component } from "svelte";
import type { PrefSectionDef } from "../registry";
import MySection from "../MySection.svelte";

export const section: PrefSectionDef = {
    id: "mySection",
    label: "My Section",
    icon: "✦",
    order: 40,                               // sidebar position
    component: MySection as Component<{ draft: any }>,
    createDraft: (p) => ({ ...p.mySection }),
    applyDraft:  (d, p) => ({ ...p, mySection: d }),
};
```

The section participates in Cancel/Save automatically. If a setting must
trigger a reconnect on save, look at how `PreferencesDialog.save()` compares
the connection config before/after.

---

## 6. Add a Client RPC method

Add a method to `Client` in `src/lib/core/api.ts`:

```typescript
public async myCall(proof: ProofId): Promise<MyResult> {
    return await this.send("segment/method", [proof]);
}
```

Notes:

- `send()` returns `resp.result` or throws `ApiError` (connection errors set
  the status bar to disconnected automatically).
- Some server records need a `$class` discriminator in *requests* — see
  `load()` / `proofTreeChildren()` for the pattern.
- Normalise server quirks here, not in components (see `proofGoals()`).

---

## 7. Checklist for testing an extension

1. `npm install` once, then `npm run dev` (browser, limited — no Tauri IPC)
   or `npm run tauri dev` (full app).
2. `npm run check` runs svelte-check/TypeScript over the project.
3. For backend/protocol work, the JSON-RPC probe scripts in
   `server/solidity-api/postest*.mjs` show how to drive a JAR directly.
