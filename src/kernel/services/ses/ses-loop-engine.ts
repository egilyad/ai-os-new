import type {
    SesAcceptedItem,
    SesCandidateProposal,
    SesConfig,
    SesIterationAttempt,
    SesIterationExecutor,
    SesRunResult,
    SesStopReason,
} from '../../contracts/ses';

export function normalizeText(input: string): string {
    return input
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function buildFingerprint(summary: string, content: string): string {
    const tokens = new Set(
        normalizeText(summary + ' ' + content)
            .split(' ')
            .filter((token) => token.length > 2),
    );
    return [...tokens].sort().slice(0, 64).join('|');
}

export function jaccardSimilarity(fpA: string, fpB: string): number {
    if (!fpA && !fpB) return 1;
    if (!fpA || !fpB) return 0;
    const setA = new Set(fpA.split('|'));
    const setB = new Set(fpB.split('|'));
    let intersection = 0;
    for (const token of setA) if (setB.has(token)) intersection += 1;
    const union = setA.size + setB.size - intersection;
    return union === 0 ? 0 : intersection / union;
}

function validateConfig(config: SesConfig): void {
    const positiveIntegers: Array<[string, number]> = [
        ['targetCount', config.targetCount],
        ['maxAttemptsPerStep', config.maxAttemptsPerStep],
        ['maxTotalAttempts', config.maxTotalAttempts],
        ['maxHistoryItems', config.maxHistoryItems],
    ];
    for (const [name, value] of positiveIntegers) {
        if (!Number.isInteger(value) || value < 1) {
            throw new Error('SES ' + name + ' must be a positive integer.');
        }
    }
    if (!Number.isFinite(config.minScoreThreshold) ||
        config.minScoreThreshold < 0 || config.minScoreThreshold > 1) {
        throw new Error('SES minScoreThreshold must be between 0 and 1.');
    }
    if (!Number.isFinite(config.similarityDuplicateThreshold) ||
        config.similarityDuplicateThreshold <= 0 || config.similarityDuplicateThreshold > 1) {
        throw new Error('SES similarityDuplicateThreshold must be greater than 0 and at most 1.');
    }
}

function proposalError(summary: string, content: string, score: number): string | undefined {
    if (typeof summary !== 'string' || !summary.trim() || summary.length > 500) {
        return 'SES executor returned an invalid candidate summary.';
    }
    if (typeof content !== 'string' || !content.trim() || content.length > 20_000) {
        return 'SES executor returned invalid candidate content.';
    }
    if (!Number.isFinite(score) || score < 0 || score > 1) {
        return 'SES executor returned a score outside the 0..1 range.';
    }
    return undefined;
}

export class SesLoopEngine {
    constructor(private readonly executor: SesIterationExecutor) {}

    async run(
        config: SesConfig,
        options?: {
            initialAccepted?: readonly SesAcceptedItem[];
            signal?: AbortSignal;
            now?: () => string;
            onAccepted?: (item: SesAcceptedItem) => void | Promise<void>;
        },
    ): Promise<SesRunResult> {
        validateConfig(config);
        const now = options?.now ?? (() => new Date().toISOString());
        const signal = options?.signal;
        const accepted: SesAcceptedItem[] = [...(options?.initialAccepted ?? [])];
        const attempts: SesIterationAttempt[] = [];
        const excludedFingerprints = accepted.map((item) => item.fingerprint);

        let totalAttempts = 0;
        let rejectedDuplicates = 0;
        let stopReason: SesStopReason = 'target_reached';
        let errorMessage: string | undefined;

        while (accepted.length < config.targetCount) {
            if (signal?.aborted) {
                stopReason = 'aborted';
                break;
            }
            if (totalAttempts >= config.maxTotalAttempts) {
                stopReason = 'max_total_attempts';
                break;
            }

            const step = accepted.length + 1;
            let lastRejectionReason: string | undefined;
            let stepAccepted = false;

            for (let attempt = 1; attempt <= config.maxAttemptsPerStep; attempt += 1) {
                if (signal?.aborted) {
                    stopReason = 'aborted';
                    break;
                }
                if (totalAttempts >= config.maxTotalAttempts) {
                    stopReason = 'max_total_attempts';
                    break;
                }

                totalAttempts += 1;
                let proposal: SesCandidateProposal;
                try {
                    proposal = await this.executor.generateCandidate({
                        step,
                        attempt,
                        acceptedHistory: accepted.slice(-config.maxHistoryItems),
                        excludedFingerprints: [...excludedFingerprints],
                        lastRejectionReason,
                    }, signal);
                } catch (error) {
                    if (signal?.aborted) {
                        stopReason = 'aborted';
                        break;
                    }
                    stopReason = 'executor_error';
                    errorMessage = error instanceof Error ? error.message : String(error);
                    break;
                }

                if (signal?.aborted) {
                    stopReason = 'aborted';
                    break;
                }

                const invalidProposal = proposalError(proposal.summary, proposal.content, proposal.score);
                if (invalidProposal) {
                    stopReason = 'executor_error';
                    errorMessage = invalidProposal;
                    break;
                }

                const summary = proposal.summary.trim();
                const content = proposal.content.trim();
                const fingerprint = buildFingerprint(summary, content);
                const maxSimilarity = excludedFingerprints.reduce(
                    (best, existing) => Math.max(best, jaccardSimilarity(fingerprint, existing)),
                    0,
                );

                let rejectionReason: string | undefined;
                if (proposal.score < config.minScoreThreshold) {
                    rejectionReason = 'score_below_threshold:' +
                        proposal.score.toFixed(2) + '<' + config.minScoreThreshold.toFixed(2);
                } else if (maxSimilarity >= config.similarityDuplicateThreshold) {
                    rejectionReason = 'duplicate_similarity:' + maxSimilarity.toFixed(2);
                    rejectedDuplicates += 1;
                }

                if (rejectionReason) {
                    attempts.push({
                        step,
                        attempt,
                        candidateSummary: summary,
                        candidateContent: content,
                        fingerprint,
                        score: proposal.score,
                        accepted: false,
                        rejectionReason,
                    });
                    lastRejectionReason = rejectionReason;
                    continue;
                }

                const item: SesAcceptedItem = {
                    id: 'ses-' + step + '-' + totalAttempts,
                    step,
                    summary,
                    fingerprint,
                    score: proposal.score,
                    content,
                    acceptedAt: now(),
                };

                try {
                    await options?.onAccepted?.(item);
                } catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    attempts.push({
                        step,
                        attempt,
                        candidateSummary: summary,
                        candidateContent: content,
                        fingerprint,
                        score: proposal.score,
                        accepted: false,
                        rejectionReason: 'persistence_error:' + message,
                    });
                    stopReason = 'executor_error';
                    errorMessage = 'Could not persist accepted SES candidate: ' + message;
                    break;
                }

                attempts.push({
                    step,
                    attempt,
                    candidateSummary: summary,
                    candidateContent: content,
                    fingerprint,
                    score: proposal.score,
                    accepted: true,
                });
                accepted.push(item);
                excludedFingerprints.push(fingerprint);
                stepAccepted = true;
                break;
            }

            if (stopReason === 'aborted' || stopReason === 'executor_error' ||
                stopReason === 'max_total_attempts') {
                break;
            }
            if (!stepAccepted && totalAttempts >= config.maxTotalAttempts) {
                stopReason = 'max_total_attempts';
                break;
            }
        }

        return {
            accepted,
            attempts,
            stopReason,
            totalAttempts,
            rejectedDuplicates,
            errorMessage,
        };
    }
}
