import type { Component } from 'svelte';
import type { ConnectionConfig } from '$lib/core/api';
import { connectionFor } from '$lib/core/preferences';
import { isTauri } from '$lib/core/platform';
import { BACKENDS } from '$lib/backends/registry';
import type { PrefSectionDef } from '../registry';
import BackendSection from '../BackendSection.svelte';

/** Editable connection settings of one backend. */
export type ConnDraft = {
    mode: 'local-stdin' | 'local-tcp' | 'tcp' | 'websocket';
    host: string;       // external-TCP host
    tcpPort: number;    // external-TCP port
    localPort: number;  // local-TCP server port
    wsUrl: string;      // WebSocket URL
};

/**
 * BackendDraft owns everything configured per backend: the selected flavor,
 * the JAR paths, and the connection settings.
 */
type BackendDraft = {
    flavor: string;
    jarPaths: Record<string, string>;
    connections: Record<string, ConnDraft>;
};

const DEFAULT_WS_URL = 'ws://localhost:6790';

function configToDraft(c: ConnectionConfig): ConnDraft {
    const base: ConnDraft = {
        mode: 'local-tcp', host: 'localhost', tcpPort: 6789, localPort: 6789,
        wsUrl: DEFAULT_WS_URL,
    };
    let d: ConnDraft;
    switch (c.type) {
        case 'tcp':         d = { ...base, mode: 'tcp', host: c.host, tcpPort: c.port }; break;
        case 'local-tcp':   d = { ...base, mode: 'local-tcp', localPort: c.port }; break;
        case 'local-stdin': d = { ...base, mode: 'local-stdin' }; break;
        case 'websocket':   d = { ...base, mode: 'websocket', wsUrl: c.url }; break;
    }
    // The browser only supports WebSocket; coerce desktop-only modes so the
    // mode selector always has a valid value.
    if (!isTauri && d.mode !== 'websocket') d = { ...d, mode: 'websocket' };
    return d;
}

function draftToConfig(d: ConnDraft): ConnectionConfig {
    switch (d.mode) {
        case 'tcp':
            return { type: 'tcp', host: d.host.trim() || 'localhost', port: Number(d.tcpPort) || 6789 };
        case 'local-tcp':
            return { type: 'local-tcp', port: Number(d.localPort) || 6789 };
        case 'websocket':
            return { type: 'websocket', url: d.wsUrl.trim() || DEFAULT_WS_URL };
        case 'local-stdin':
            return { type: 'local-stdin' };
    }
}

export const section: PrefSectionDef = {
    id: 'backend',
    label: 'Backend',
    icon: '◈',
    order: 10,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    component: BackendSection as Component<{ draft: any }>,
    createDraft: (p): BackendDraft => ({
        flavor: p.flavor,
        jarPaths: { ...(p.jarPaths ?? {}) },
        connections: Object.fromEntries(
            BACKENDS.map((b) => [b.id, configToDraft(connectionFor(p, b.id))]),
        ),
    }),
    applyDraft: (d: BackendDraft, p) => ({
        ...p,
        flavor: d.flavor,
        jarPaths: { ...(p.jarPaths ?? {}), ...d.jarPaths },
        connections: {
            ...p.connections,
            ...Object.fromEntries(
                Object.entries(d.connections).map(([id, cd]) => [id, draftToConfig(cd)]),
            ),
        },
    }),
};
