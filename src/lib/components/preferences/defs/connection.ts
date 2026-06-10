import type { Component } from 'svelte';
import type { ConnectionConfig } from '$lib/core/api';
import type { PrefSectionDef } from '../registry';
import ConnectionSection from '../ConnectionSection.svelte';

type ConnectionDraft = {
    mode: 'local-stdin' | 'local-tcp' | 'tcp' | 'websocket';
    host: string;       // external-TCP host
    tcpPort: number;    // external-TCP port
    localPort: number;  // local-TCP server port
    wsUrl: string;      // WebSocket URL
};

const DEFAULT_WS_URL = 'ws://localhost:6790';

function configToDraft(c: ConnectionConfig): ConnectionDraft {
    const d: ConnectionDraft = {
        mode: 'local-tcp', host: 'localhost', tcpPort: 6789, localPort: 6789,
        wsUrl: DEFAULT_WS_URL,
    };
    switch (c.type) {
        case 'tcp':        return { ...d, mode: 'tcp', host: c.host, tcpPort: c.port };
        case 'local-tcp':  return { ...d, mode: 'local-tcp', localPort: c.port };
        case 'local-stdin': return { ...d, mode: 'local-stdin' };
        case 'websocket':  return { ...d, mode: 'websocket', wsUrl: c.url };
    }
}

function draftToConfig(d: ConnectionDraft): ConnectionConfig {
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
    id: 'connection',
    label: 'Connection',
    icon: '⇌',
    order: 20,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    component: ConnectionSection as Component<{ draft: any }>,
    createDraft: (p): ConnectionDraft => configToDraft(p.connection),
    applyDraft:  (d: ConnectionDraft, p) => ({ ...p, connection: draftToConfig(d) }),
};
