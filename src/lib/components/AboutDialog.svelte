<script lang="ts">
    import Modal from "./Modal.svelte";
    import pkg from "../../../package.json";
    import licenseText from "../../../LICENSE?raw";

    type Props = {
        open: boolean;
        onClose: () => void;
    };

    let { open, onClose }: Props = $props();

    let showLicense = $state(false);
</script>

<Modal {open} onclose={onClose}>
    <div class="about">
        <h2 class="about-title">KeY-τ</h2>
        <div class="about-version">Version {pkg.version}</div>

        <p class="about-desc">
            A user interface for the KeY prover family.
        </p>

        <div class="about-license-line">
            Licensed under <strong>{pkg.license}</strong>
            <button class="license-toggle" onclick={() => (showLicense = !showLicense)}>
                {showLicense ? "Hide license text" : "Show license text"}
            </button>
        </div>

        {#if showLicense}
            <pre class="license-text">{licenseText}</pre>
        {/if}
    </div>
</Modal>

<style>
    .about {
        width: 480px;
        max-width: 80vw;
    }

    .about-title {
        margin: 0 0 2px;
        font-size: 18px;
        font-weight: 600;
    }

    .about-version {
        font-size: 12px;
        opacity: 0.5;
        margin-bottom: 12px;
    }

    .about-desc {
        margin: 0 0 14px;
        font-size: 13px;
        opacity: 0.8;
        line-height: 1.4;
    }

    .about-license-line {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 13px;
    }

    .license-toggle {
        padding: 3px 10px;
        background: transparent;
        border: 1px solid var(--c-border);
        border-radius: 4px;
        color: var(--c-text);
        font-size: 11px;
        cursor: pointer;
        opacity: 0.75;
    }

    .license-toggle:hover {
        opacity: 1;
        background: var(--c-hover-bg);
    }

    .license-text {
        margin: 12px 0 0;
        padding: 10px;
        max-height: 45vh;
        overflow: auto;
        background: var(--c-hover-bg);
        border: 1px solid var(--c-border);
        border-radius: 6px;
        font-size: 11px;
        line-height: 1.45;
        white-space: pre-wrap;
    }
</style>
