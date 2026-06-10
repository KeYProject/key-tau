<script lang="ts">
    import { onMount } from "svelte";
    import type { AppState } from "$lib/core/AppState.svelte.ts";
    import type { ConnectionConfig } from "$lib/core/api";
    import { isTauri } from "$lib/core/platform";

    type Props = {
        appState: AppState;
        onReconnect: (config: ConnectionConfig) => void;
    };
    let { appState, onReconnect }: Props = $props();

    // ── Zoom ─────────────────────────────────────────────────────────────────
    const FONT_KEY = "key-tau.fontScale";
    // Pre-rename key (the app was called keyui); read as fallback.
    const OLD_FONT_KEY = "keyui.fontScale";
    let fontScale = $state(1);
    const zoomPercent = $derived(Math.round(fontScale * 100));

    function applyFontScale(scale: number) {
        document.documentElement.style.setProperty("--font-scale", String(scale));
    }

    function setFontScale(scale: number) {
        fontScale = Math.max(0.7, Math.min(1.8, Math.round(scale * 20) / 20));
        localStorage.setItem(FONT_KEY, String(fontScale));
        applyFontScale(fontScale);
    }

    onMount(() => {
        const raw = localStorage.getItem(FONT_KEY) ?? localStorage.getItem(OLD_FONT_KEY);
        const n = raw ? Number(raw) : 1;
        fontScale = Number.isFinite(n) ? n : 1;
        applyFontScale(fontScale);
    });

    // ── Server status ─────────────────────────────────────────────────────────
    const STATUS_LABELS: Record<string, string> = {
        connected:    "Server connected",
        connecting:   "Connecting…",
        disconnected: "Server disconnected",
    };

    /**
     * Whether a server is currently reachable at the configured address.
     * Polled while disconnected so the button says "Reconnect" when a server
     * is running and "Start Server" when one would have to be spawned.
     */
    let serverReachable = $state(false);

    $effect(() => {
        if (appState.serverStatus !== "disconnected") return;
        const cfg = appState.client.config;
        // WebSocket configs (and everything in the browser) reconnect rather
        // than spawn — no TCP probing available or needed.
        if (!isTauri || cfg.type === "websocket") { serverReachable = true; return; }
        if (cfg.type === "local-stdin") { serverReachable = false; return; }

        const host = cfg.type === "tcp" ? cfg.host : "localhost";
        const port = cfg.port;
        let cancelled = false;
        const check = async () => {
            try {
                const up = await appState.client.probeTcp(host, port);
                if (!cancelled) serverReachable = up;
            } catch { /* probe unavailable */ }
        };
        check();
        const timer = setInterval(check, 3000);
        return () => { cancelled = true; clearInterval(timer); };
    });

    /** "Reconnect" when a server is listening; "Start Server" when we'd spawn one. */
    const reconnectLabel = $derived(serverReachable ? "Reconnect" : "Start Server");

    function reconnect() {
        // ConnectionManager.apply() resolves the jar path and handles the
        // "already running?" probe for local-tcp mode.
        onReconnect(appState.client.config);
    }
</script>

<footer class="status-bar">
    <div class="status-left">
        <!-- Server liveness indicator -->
        <div class="server-status" title={STATUS_LABELS[appState.serverStatus] ?? appState.serverStatus}>
            <span class="dot dot-{appState.serverStatus}"></span>
            <span class="status-text">{STATUS_LABELS[appState.serverStatus] ?? appState.serverStatus}</span>
            {#if appState.serverStatus === "disconnected"}
                <button class="reconnect-btn" onclick={reconnect}>{reconnectLabel}</button>
            {/if}
        </div>

        {#if appState.proof}
            <span class="sep">·</span>
            <span class="status-item">{appState.proof.proofId}</span>
        {/if}
    </div>

    <div class="status-right">
        <div class="zoom-control">
            <button class="zoom-btn" onclick={() => setFontScale(fontScale - 0.05)} title="Zoom out">−</button>
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <span class="zoom-label" onclick={() => setFontScale(1)} title="Reset zoom">{zoomPercent}%</span>
            <button class="zoom-btn" onclick={() => setFontScale(fontScale + 0.05)} title="Zoom in">+</button>
            <input
                class="zoom-slider"
                type="range"
                min="0.7"
                max="1.8"
                step="0.05"
                value={fontScale}
                oninput={(e) => setFontScale(Number((e.target as HTMLInputElement).value))}
                title="Zoom"
            />
        </div>
    </div>
</footer>

<style>
    .status-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 26px;
        padding: 0 12px;
        background: var(--c-panel);
        border-top: 1px solid var(--c-border);
        font-size: 12px;
        flex-shrink: 0;
        gap: 12px;
        color: var(--c-text);
    }

    .status-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1;
    }

    .status-right {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
    }

    /* ── Server status ── */
    .server-status {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
    }

    .dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        flex-shrink: 0;
        transition: background-color 300ms ease;
    }

    .dot-connected    { background: #50c878; box-shadow: 0 0 4px rgba(80,200,120,0.6); }
    .dot-connecting   { background: #f0a040; animation: pulse 1s ease-in-out infinite; }
    .dot-disconnected { background: #888; }

    @keyframes pulse {
        0%, 100% { opacity: 1; }
        50%       { opacity: 0.35; }
    }

    .status-text {
        opacity: 0.55;
        font-size: 11px;
        white-space: nowrap;
    }

    .reconnect-btn {
        padding: 1px 7px;
        background: transparent;
        border: 1px solid var(--c-border);
        border-radius: 4px;
        color: var(--c-text);
        font-size: 11px;
        cursor: pointer;
        opacity: 0.7;
        white-space: nowrap;
    }

    .reconnect-btn:hover { opacity: 1; background: var(--c-hover-bg); }

    .sep {
        opacity: 0.25;
        font-size: 14px;
    }

    .status-item {
        opacity: 0.6;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        min-width: 0;
    }

    /* ── Zoom ── */
    .zoom-control {
        display: flex;
        align-items: center;
        gap: 4px;
    }

    .zoom-btn {
        width: 20px;
        height: 20px;
        padding: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: transparent;
        border: 1px solid var(--c-border);
        border-radius: 4px;
        color: var(--c-text);
        font-size: 14px;
        line-height: 1;
        cursor: pointer;
        opacity: 0.7;
    }

    .zoom-btn:hover { opacity: 1; border-color: var(--c-border-hover); background: var(--c-hover-bg); }

    .zoom-label {
        width: 38px;
        text-align: center;
        font-size: 12px;
        opacity: 0.7;
        cursor: pointer;
        user-select: none;
    }

    .zoom-label:hover { opacity: 1; }

    .zoom-slider {
        width: 80px;
        height: 4px;
        cursor: pointer;
        accent-color: var(--c-active-outline);
    }
</style>
