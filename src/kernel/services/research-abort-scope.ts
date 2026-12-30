export interface ResearchAbortScope {
    signal: AbortSignal;
    dispose: () => void;
}

/**
 * Combines engine/caller cancellation with a hard search deadline.
 * Call dispose() in a finally block to release the timer and listeners.
 */
export function createResearchAbortScope(
    parentSignals: Array<AbortSignal | undefined>,
    timeoutMs: number,
): ResearchAbortScope {
    const controller = new AbortController();
    const listeners: Array<{ signal: AbortSignal; listener: () => void }> = [];

    const abortFrom = (signal: AbortSignal) => {
        if (!controller.signal.aborted) {
            controller.abort(signal.reason ?? new DOMException('Aborted', 'AbortError'));
        }
    };

    for (const signal of parentSignals) {
        if (!signal) continue;
        if (signal.aborted) {
            abortFrom(signal);
            break;
        }
        const listener = () => abortFrom(signal);
        signal.addEventListener('abort', listener, { once: true });
        listeners.push({ signal, listener });
    }

    const timer = timeoutMs > 0
        ? setTimeout(() => {
              if (!controller.signal.aborted) {
                  controller.abort(new Error(`searchSources timed out after ${timeoutMs}ms`));
              }
          }, timeoutMs)
        : undefined;

    return {
        signal: controller.signal,
        dispose: () => {
            if (timer !== undefined) clearTimeout(timer);
            for (const { signal, listener } of listeners) {
                signal.removeEventListener('abort', listener);
            }
        },
    };
}

/** Rejects promptly on abort even if a provider fails to settle its promise. */
export function awaitResearchAbortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
    if (signal.aborted) {
        return Promise.reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    }

    return new Promise<T>((resolve, reject) => {
        const onAbort = () => {
            cleanup();
            reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
        };
        const cleanup = () => signal.removeEventListener('abort', onAbort);

        signal.addEventListener('abort', onAbort, { once: true });
        promise.then(
            (value) => {
                cleanup();
                resolve(value);
            },
            (error: unknown) => {
                cleanup();
                reject(error);
            },
        );
    });
}
