# KeY-τ — Design & Architecture

KeY-τ (formerly KeyUI) is a Tauri 2 desktop application with a Svelte 5 (runes) frontend.
It talks to a KeY prover server (a Java process) over JSON-RPC.

This document describes the architecture and the extension mechanisms.
Step-by-step guides for common extension tasks are in [howto.md](howto.md).

---

## 1. High-level structure

```
taukey/
├── src/                  Svelte frontend
│   ├── routes/
│   │   └── +page.svelte  Root: builds AppState + ActionContext, renders
│   │                     Header, Toolbar, workspace panes, StatusBar
│   └── lib/
│       ├── core/         App-wide services and state (no UI)
│       ├── backends/     Backend registry        (drop-in defs/*.ts)
│       ├── panes/        Workspace pane registry (drop-in defs/*.ts)
│       ├── actions/      Menu/toolbar/shortcut registry (drop-in defs/*.ts)
│       ├── views/        Pane content components
│       └── components/   Shell & generic widgets
├── src-tauri/src/        Rust side
│   ├── lib.rs            Tauri entry — manages ProverState
│   └── prover.rs         JSON-RPC transport (spawn JAR / TCP), commands:
│                         connect, send_msg, probe_tcp
└── doc/                  This documentation
```

### `src/lib/core/` — services and state

| File                      | Responsibility                                                                                                                                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api.ts`                  | `Client`: JSON-RPC methods (`load`, `goalPrint`, `goalActions`, …) via the Tauri `send_msg` command; response normalisation; `ApiError`                                                        |
| `AppState.svelte.ts`      | The `AppState` type shared by all panes: client, current proof, active node, server status, capabilities, `proofTreeChanged` signal                                                            |
| `connection.svelte.ts`    | `ConnectionManager`: applies a `ConnectionConfig`, shows the "server already running" and "switch backend?" choices, resumes proofs after reconnect, subscribes to Rust `prover:status` events |
| `files.svelte.ts`         | `FileOps`: open / reopen / save dialogs + persistent recent-files list                                                                                                                         |
| `preferences.ts`          | `Preferences` type, defaults, localStorage persistence, migrations, `effectiveFont()`                                                                                                          |
| `sequentLayout.svelte.ts` | `SequentLayout` (singleton `sequents`): tab/column state of the sequent area                                                                                                                   |
| `theme.svelte.ts`         | Dark/light theme state (singleton `theme`)                                                                                                                                                     |
| `shortcuts.ts`            | `kbd()` platform-aware display, `matchesShortcut()` key-event matching                                                                                                                         |
| `platform.ts`             | `isTauri` — desktop shell vs. plain browser                                                                                                                                                    |
| `wsTransport.ts`          | `WebSocketTransport` — JSON-RPC over WebSocket for the browser build (and the `websocket` config on desktop)                                                                                   |
| `reactive.svelte.ts`      | `ReactiveSignal` — broadcast counter for cross-component invalidation                                                                                                                          |
| `clipboard.ts`            | `copyText()` with webview fallback                                                                                                                                                             |

### Registries (drop-in extension points)

Every registry scans a `defs/` directory with Vite's `import.meta.glob`:
**dropping in one definition file is enough — no existing code changes.**

| Registry                       | Definition type  | What one def provides                                                                |
| ------------------------------ | ---------------- | ------------------------------------------------------------------------------------ |
| `backends/defs/`               | `BackendDef`     | id, label, description, `BackendCapabilities` flags                                  |
| `panes/defs/`                  | `PaneDef`        | id, label, order, default flex, min width, chrome, component                         |
| `actions/defs/`                | `ActionDef`      | one definition drives the menu item, the toolbar button, _and_ the keyboard shortcut |
| `components/preferences/defs/` | `PrefSectionDef` | a section of the Preferences dialog with its draft handling                          |

The only explicit list is the menu _bar_ itself (which top-level menus
exist, and in which order): `actions/menus.ts`.

### `views/` vs `components/`

- `views/` are the pane contents: `ProofTree`, `SequentArea` → `SequentPane` →
  `Sequent` → `TermTree`, `GoalsPanel`, `NodeInfo`.
- `components/` are application chrome and generic widgets: `Header` (menu
  bar), `Toolbar`, `StatusBar`, `Panel`, `Modal`, `ContextMenu`,
  `ResizeHandle`, `PreferencesDialog` + `preferences/` sections.

---

## 2. Startup and data flow

```
+page.svelte
  ├─ creates Client, AppState, FileOps, ConnectionManager
  ├─ builds ActionContext { appState, files, openPreferences, reportError, quit }
  ├─ onMount: connection.start()
  │     ├─ applies the saved ConnectionConfig (silent mode: no error
  │     │  dialog, an already-running server is used without asking)
  │     └─ subscribes to the Rust "prover:status" event
  ├─ renders <Header ctx>, <Toolbar ctx>, panes from PANES, <StatusBar>
  └─ dispatches keyboard shortcuts to SHORTCUT_ACTIONS
```

### Connection model

`ConnectionConfig` (in `core/api.ts`, mirrored by the Rust enum in
`prover.rs`):

| Variant              | Behaviour                                                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `local-stdin`        | Rust spawns `java -jar api.jar --std`, stdio transport                                                                                                                          |
| `local-tcp { port }` | Rust spawns `--server PORT`, connects via TCP (with retry); survives UI restarts                                                                                                |
| `tcp { host, port }` | connect to an externally started server                                                                                                                                         |
| `websocket { url }`  | connect to a server started with `--websocket`; the only mode in the browser build (no Rust side there — `core/wsTransport.ts` speaks JSON-RPC directly, one message per frame) |

The JAR path **and the connection settings** are configured **per backend**
in Preferences → Backend (`preferences.jarPaths[flavor]`,
`preferences.connections[flavor]`) — switching backends switches to that
backend's connection. When the backend changes while a server is connected,
a dialog asks before disconnecting. Connection logic:

- On startup, or when applying a `local-tcp` config: the port is probed
  (`probe_tcp`). If a server is already listening, it is used directly on
  startup; on an explicit user action a dialog offers "use existing" vs
  "restart local JAR".
- After every successful connect, `proof/list` is queried — the server keeps
  its state across connections, so the most recent proof is resumed.
- The StatusBar polls the port while disconnected and labels its button
  "Reconnect" (server reachable) or "Start Server" (JAR would be spawned).

### Rust side (`src-tauri/src/prover.rs`)

- One background worker thread per connection (`async_io`, **not** tokio —
  use `async_io::Timer`, never `tokio::time`, inside workers).
- `Content-Length`-framed JSON-RPC; requests matched to responses by id.
- `KillOnDrop` guard terminates a spawned JAR when the connection is replaced
  or the app exits.
- `connect` waits until the server answers a `meta/version` ping, so the JVM
  startup race is absorbed before the command returns.

### Backend capabilities

`appState.capabilities` (a `BackendCapabilities` record) is kept in sync with
the selected backend by an `$effect` in `+page.svelte`. UI elements gate on it
(e.g. the Save action sets `visible: ctx.appState.capabilities.hasSave`).

---

## 3. The sequent rendering pipeline

```
goal/print (server)            NodeTextDesc { sequent, terms, tacletAppInfo }
        │   terms = nested NodeTextSpan { start, end, children } — positions
        │   relative to the parent span (KeY PositionTable convention)
        ▼
TermTree.expandTerms()         flat list of text pieces with absolute offsets
        ▼
inline <span> per piece        (real spans, NOT buttons — buttons are atomic
        │                       inline boxes and break multi-line flow)
        ▼ click
goal/actions (server)          caret = piece.textStart; server resolves the
        │                      position via InitialPositionTable
        ▼
taclet context menu            server rule order preserved (find rules first);
                               first 8 flat, rest in "More rules" submenus
```

The hover highlight and "Copy term" both reuse the span-group data computed by
`expandTerms`, so what highlights is exactly what gets copied.

### Sequent area layout

`SequentLayout` (singleton `sequents`) holds an array of columns, each with
tabs. A tab is either _following_ (`nodeId: null`, tracks the active node) or
_pinned_ to a node. The proof tree's context menu calls
`sequents.openInTab/openInSplit` directly — no prop drilling.

---

## 4. Preferences

`Preferences` (in `core/preferences.ts`) is persisted to localStorage with
shallow-merge + migration on load. Notable fields:

- `flavor` — selected backend id
- `jarPaths` — `Record<backendId, string>` for local server JARs
- `connections` — `Record<backendId, ConnectionConfig>` (each backend keeps
  its own connection; old single-`connection` preferences are migrated)
- `fonts.global` + `fonts.panes[paneId]` — per-pane font overrides, keyed by
  `PaneDef.id`; the Fonts section iterates the pane registry, so new panes
  appear automatically

The Preferences dialog is a shell over `components/preferences/registry.ts`
(`PREF_SECTIONS`): each section owns `createDraft`/`applyDraft` and a Svelte
component that mutates its draft (Svelte 5 deep proxies). Saving rebuilds the
`Preferences` object section by section and reconnects when the connection
config or the active backend's JAR path changed.

---

## 5. Menus, toolbar, and shortcuts

A single `ActionDef` describes everything about a user action:

```typescript
{
    id: "file.open",
    label: "Open…",
    shortcut: "mod+O",                          // displayed AND key-bound
    icon: '<path d="…"/>',                      // 16×16 SVG inner markup
    menu:    { menu: "file", group: 1, order: 10 },
    toolbar: { order: 20, label: "Open", sep: true },
    enabled: (ctx) => …,                        // optional, reactive
    visible: (ctx) => …,                        // optional, reactive
    run:     (ctx) => ctx.files.openPicker(),
}
```

- `Header.svelte` renders the menu bar from `MENUS` × `menuActions(id)`;
  separators are drawn between different `group` numbers.
- `Toolbar.svelte` renders all actions with a `toolbar` placement; an action
  may supply a custom widget (`toolbar.component`) — the Auto Proof button
  with its running state does this.
- `+page.svelte` dispatches `keydown` events against `SHORTCUT_ACTIONS`.
- Dynamic menu sections (e.g. Recent Files) implement `items(ctx)` returning
  the entries to render under the action's label.

All run with the shared `ActionContext`; predicates are re-evaluated
reactively because they read `$state`-backed objects during render.

---

## 6. Server protocol notes

- JSON-RPC 2.0; the Rust layer frames with `Content-Length` (stdio/TCP).
  The server also supports `--websocket` (one JSON message per frame).
- Responses embed `$class` discriminators (Gson `RuntimeClassNameTypeAdapterFactory`);
  requests that need them add `$class` in `core/api.ts`.
- Known server quirks normalised in `api.ts`: `NodeDesc` serialises its node
  id field as `nodeid` and `children: null` for leaves (`proofGoals`
  normalises both).
- The unified field names across all backends: `NodeTextDesc.sequent`,
  `NodeTextDesc.terms`, `NodeTextDesc.tacletAppInfo`; environments are
  disposed via `env/dispose`.
- `proof/list` returns the proofs alive on the server (used for resume; older
  JARs without it degrade gracefully).
