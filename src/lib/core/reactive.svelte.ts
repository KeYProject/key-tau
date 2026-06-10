/**
 * A simple broadcast signal: call notify() to increment a counter;
 * any $effect that reads .count re-runs when it changes.
 *
 * This replaces the old Svelte 4 writable-store pattern. Callers just read
 * `signal.count` inside an $effect — no subscribe/unsubscribe boilerplate.
 */
export class ReactiveSignal {
    #count = $state(0);

    /** Read this inside an $effect to re-run whenever notify() is called. */
    get count(): number {
        return this.#count;
    }

    notify() {
        this.#count++;
    }
}
