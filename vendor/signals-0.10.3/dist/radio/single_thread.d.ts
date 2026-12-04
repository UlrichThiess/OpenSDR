/**
 * A class that lets you execute multiple async functions in a single 'thread'.
 *
 * Functions passed to the `run()` function will be executed in strict sequence.
 */
export declare class SingleThread {
    constructor();
    private promise;
    /**
     * Executes the provided function.
     *
     * Functions passed to `run()` are executed in strict sequence: each function only starts after the previous one ends.
     *
     * If a function rejects or throws, the error is returned to the caller and subsequent functions still execute.
     */
    run<T>(fn: () => Promise<T> | T): Promise<T>;
}
//# sourceMappingURL=single_thread.d.ts.map