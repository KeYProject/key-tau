import { writable, type Writable } from "svelte/store";

// A many-to-many reactive signal.
//
// Call `subscribe` to receive a store that tracks this signal.
// Call `notify` to increment the signal, causing all subscribers to re-run.
//
// Example:
// ```
// const signal = new ReactiveSignal();
// const waker = signal.subscribe();
// $effect(() => {
//     $waker; // re-runs whenever notify() is called
// });
// signal.notify();
// ```
export class ReactiveSignal {
    #store: Writable<number>;

    constructor() {
        this.#store = writable(0);
    }

    subscribe(): Writable<number> {
        return this.#store;
    }

    notify() {
        this.#store.update((n) => n + 1);
    }
}
