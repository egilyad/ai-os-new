export interface ProviderCapacityRequest {
    provider: string;
    model: string;
    estimatedTokens: number;
    requestsPerMinute: number;
    tokensPerMinute: number;
}

interface ProviderRateWindow {
    requestTimes: number[];
    tokenReservations: Array<{ at: number; count: number }>;
    requestsPerMinute: number;
    tokensPerMinute: number;
}

/**
 * Shared sliding-window RPM/TPM reservation gate.
 *
 * Register one instance in the kernel container and inject it into every
 * stochastic runner so SS, SES and Role Stochastic Search account against the
 * same provider/model capacity window.
 */
export class ProviderCapacityGate {
    private readonly windows = new Map<string, ProviderRateWindow>();
    private readonly pendingWaits = new Set<() => void>();

    async reserve(request: ProviderCapacityRequest, signal: AbortSignal): Promise<void> {
        const { provider, model, estimatedTokens, requestsPerMinute, tokensPerMinute } = request;
        if (!provider.trim() || !model.trim()) {
            throw new Error('Provider and model are required for capacity reservation.');
        }
        if (!Number.isInteger(estimatedTokens) || estimatedTokens < 1) {
            throw new Error('Estimated token reservation must be a positive integer.');
        }
        if (!Number.isInteger(requestsPerMinute) || requestsPerMinute < 1) {
            throw new Error('RPM limit must be a positive integer.');
        }
        if (!Number.isInteger(tokensPerMinute) || tokensPerMinute < 1) {
            throw new Error('TPM limit must be a positive integer.');
        }
        if (estimatedTokens > tokensPerMinute) {
            throw new Error('The per-run token estimate exceeds the configured TPM limit.');
        }

        const key = `${provider}:${model}`;
        let window = this.windows.get(key);
        if (!window) {
            window = {
                requestTimes: [],
                tokenReservations: [],
                requestsPerMinute,
                tokensPerMinute,
            };
            this.windows.set(key, window);
        }
        window.requestsPerMinute = Math.min(window.requestsPerMinute, requestsPerMinute);
        window.tokensPerMinute = Math.min(window.tokensPerMinute, tokensPerMinute);

        while (true) {
            if (signal.aborted) {
                throw new DOMException('Rate limited request was aborted', 'AbortError');
            }

            const now = Date.now();
            window.requestTimes = window.requestTimes.filter((at) => now - at < 60000);
            window.tokenReservations = window.tokenReservations.filter(
                (item) => now - item.at < 60000,
            );
            const usedTokens = window.tokenReservations.reduce((sum, item) => sum + item.count, 0);
            const requestBlocked = window.requestTimes.length >= window.requestsPerMinute;
            const tokensBlocked = usedTokens + estimatedTokens > window.tokensPerMinute;

            if (!requestBlocked && !tokensBlocked) {
                window.requestTimes.push(now);
                window.tokenReservations.push({ at: now, count: estimatedTokens });
                return;
            }

            let waitMs = 0;
            if (requestBlocked) {
                waitMs = Math.max(waitMs, (window.requestTimes[0] ?? now) + 60000 - now);
            }
            if (tokensBlocked) {
                let overage = usedTokens + estimatedTokens - window.tokensPerMinute;
                for (const reservation of window.tokenReservations) {
                    overage -= reservation.count;
                    if (overage <= 0) {
                        waitMs = Math.max(waitMs, reservation.at + 60000 - now);
                        break;
                    }
                }
            }

            await new Promise<void>((resolve, reject) => {
                const finish = (error?: Error) => {
                    clearTimeout(timer);
                    signal.removeEventListener('abort', abort);
                    this.pendingWaits.delete(cancel);
                    if (error) reject(error);
                    else resolve();
                };
                const timer = setTimeout(() => finish(), Math.max(10, waitMs));
                const abort = () => finish(new DOMException('Rate limited request was aborted', 'AbortError'));
                const cancel = () => finish(new DOMException('Provider capacity gate was destroyed', 'AbortError'));
                this.pendingWaits.add(cancel);
                signal.addEventListener('abort', abort, { once: true });
                if (signal.aborted) abort();
            });
        }
    }

    clear(): void {
        this.windows.clear();
    }

    destroy(): void {
        for (const cancel of [...this.pendingWaits]) cancel();
        this.clear();
    }
}
