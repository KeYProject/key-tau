import type { Component } from 'svelte';
import type { ConnectionConfig } from '$lib/core/api';
import type { PrefSectionDef } from '../registry';
import ConnectionSection from '../ConnectionSection.svelte';

type ConnectionDraft = {
    mode: 'local-stdin' | 'local-tcp' | 'tcp';
    host: string;       // external-TCP host
    tcpPort: number;    // external-TCP port
    localPort: number;  // local-TCP server port
};

function configToDraft(c: ConnectionConfig): ConnectionDraft {
    if (c.type === 'tcp')
        return { mode: 'tcp',        host: c.host, tcpPort: c.port, localPort: 6789 };
    if (c.type === 'local-tcp')
        return { mode: 'local-tcp',  host: 'localhost', tcpPort: 6789, localPort: c.port };
    return     { mode: 'local-stdin', host: 'localhost', tcpPort: 6789, localPort: 6789 };
}

function draftToConfig(d: ConnectionDraft): ConnectionConfig {
    if (d.mode === 'tcp')
        return { type: 'tcp',        host: d.host.trim() || 'localhost', port: Number(d.tcpPort) || 6789 };
    if (d.mode === 'local-tcp')
        return { type: 'local-tcp',  port: Number(d.localPort) || 6789 };
    return     { type: 'local-stdin' };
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
