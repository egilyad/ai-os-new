import type {
    SesAcceptedItem,
    SesCandidateProposal,
    SesConfig,
    SesIterationAttempt,
    SesIterationExecutor,
    SesRunCheckpoint,
    SesRunResult,
    SesStopReason,
    SesReferenceItem,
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

function proposalError(proposal: SesCandidateProposal): string | undefined {
    if (typeof proposal.summary !== 'string' || !proposal.summary.trim() || proposal.summary.length > 500) {
        return 'SES executor returned an invalid candidate summary.';
    }
    if (typeof proposal.content !== 'string' || !proposal.content.trim() || proposal.content.length > 20_000) {
        return 'SES executor returned invalid candidate content.';
    }
    if (!Number.isFinite(proposal.score) || proposal.score < 0 || proposal.score > 1) {
        return 'SES executor returned a score outside the 0..1 range.';
    }
    return undefined;
}

function validateResumeState(
    attempts: readonly SesIterationAttempt[],
    totalAttempts: number,
    rejectedDuplicates: number,
): void {
    if (!Number.isInteger(totalAttempts) || totalAttempts < attempts.length) {
        throw new Error('SES initialTotalAttempts must be an integer at least as large as persisted attempts.');
    }
    if (!Number.isInteger(rejectedDuplicates) || rejectedDuplicates < 0) {
        throw new Error('SES initialRejectedDuplicates must be a non-negative integer.');
    }
}

export class SesLoopEngine {
    constructor(private readonly executor: SesIterationExecutor) {}

    async run(
        config: SesConfig,
        options?: {
            initialAccepted?: readonly SesAcceptedItem[];
            initialAttempts?: readonly SesIterationAttempt[];
            initialTotalAttempts?: number;
            initialRejectedDuplicates?: number;
            referenceItems?: readonly SesReferenceItem[];
            signal?: AbortSignal;
            now?: () => string;
            onCheckpoint?: (snapshot: SesRunCheckpoint) => void | Promise<void>;
        },
    ): Promise<SesRunResult> {
        validateConfig(config);
        const now = options?.now ?? (() => new Date().toISOString());
        const signal = options?.signal;
        const accepted: SesAcceptedItem[] = [...(options?.initialAccepted ?? [])];
        const attempts: SesIterationAttempt[] = [...(options?.initialAttempts ?? [])];
        let totalAttempts = options?.initialTotalAttempts ?? attempts.length;
        let rejectedDuplicates = options?.initialRejectedDuplicates ??
            attempts.filter((attempt) => attempt.rejectionReason?.startsWith('duplicate_similarity:')).length;
        validateResumeState(attempts, totalAttempts, rejectedDuplicates);
        const excludedFingerprints = accepted.map((item) => item.fingerprint);

        let stopReason: SesStopReason = 'target_reached';
        let errorMessage: string | undefined;

        const persistCheckpoint = async (snapshot: SesRunCheckpoint): Promise<boolean> => {
            try {
                await options?.onCheckpoint?.(snapshot);
                return true;
            } catch (error) {
                stopReason = 'executor_error';
                errorMessage = 'Could not persist SES checkpoint: ' +
                    (error instanceof Error ? error.message : String(error));
                return false;
            }
        };

        const persistFailedAttempt = async (
            step: number,
            attempt: number,
            reason: string,
            proposal?: SesCandidateProposal,
        ): Promise<boolean> => {
            const summary = typeof proposal?.summary === 'string' ? proposal.summary.slice(0, 500) : '';
            const content = typeof proposal?.content === 'string' ? proposal.content.slice(0, 20_000) : '';
            const score = typeof proposal?.score === 'number' &&
                Number.isFinite(proposal.score) && proposal.score >= 0 && proposal.score <= 1
                ? proposal.score : 0;
            const attemptRecord: SesIterationAttempt = {
                step,
                attempt,
                candidateSummary: summary,
                candidateContent: content,
                fingerprint: buildFingerprint(summary, content),
                score,
                accepted: false,
                attemptedAt: now(),
                rejectionReason: reason,
            };
            if (!await persistCheckpoint({
                accepted,
                attempts: [...attempts, attemptRecord],
                totalAttempts,
                rejectedDuplicates,
            })) return false;
            attempts.push(attemptRecord);
            return true;
        };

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
            const priorStepAttempts = attempts.filter((item) => item.step === step).length;
            if (priorStepAttempts >= config.maxAttemptsPerStep) {
                stopReason = 'max_attempts_per_step';
                break;
            }
            let lastRejectionReason = [...attempts].reverse().find((item) => item.step === step)?.rejectionReason;
            let stepAccepted = false;

            for (let attempt = priorStepAttempts + 1; attempt <= config.maxAttemptsPerStep; attempt += 1) {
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
                        referenceItems: options?.referenceItems ?? [],
                        lastRejectionReason,
                    }, signal);
                } catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    if (signal?.aborted) {
                        stopReason = 'aborted';
                        await persistFailedAttempt(step, attempt, 'aborted_before_candidate');
                    } else {
                        stopReason = 'executor_error';
                        errorMessage = message;
                        await persistFailedAttempt(step, attempt, 'executor_error:' + message);
                    }
                    break;
                }

                if (signal?.aborted) {
                    stopReason = 'aborted';
                    await persistFailedAttempt(step, attempt, 'aborted_before_acceptance', proposal);
                    break;
                }

                const invalidProposal = proposalError(proposal);
                if (invalidProposal) {
                    stopReason = 'executor_error';
                    errorMessage = invalidProposal;
                    await persistFailedAttempt(step, attempt, 'invalid_candidate:' + invalidProposal, proposal);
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
                }

                const attemptedAt = now();
                if (rejectionReason) {
                    const attemptRecord: SesIterationAttempt = {
                        step,
                        attempt,
                        candidateSummary: summary,
                        candidateContent: content,
                        fingerprint,
                        score: proposal.score,
                        accepted: false,
                        attemptedAt,
                        rejectionReason,
                    };
                    const nextAttempts = [...attempts, attemptRecord];
                    const nextRejectedDuplicates = rejectedDuplicates +
                        (rejectionReason.startsWith('duplicate_similarity:') ? 1 : 0);
                    if (!await persistCheckpoint({
                        accepted,
                        attempts: nextAttempts,
                        totalAttempts,
                        rejectedDuplicates: nextRejectedDuplicates,
                    })) break;
                    attempts.push(attemptRecord);
                    rejectedDuplicates = nextRejectedDuplicates;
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
                    acceptedAt: attemptedAt,
                };
                const attemptRecord: SesIterationAttempt = {
                    step,
                    attempt,
                    candidateSummary: summary,
                    candidateContent: content,
                    fingerprint,
                    score: proposal.score,
                    accepted: true,
                    attemptedAt,
                };
                const nextAccepted = [...accepted, item];
                const nextAttempts = [...attempts, attemptRecord];
                if (!await persistCheckpoint({
                    accepted: nextAccepted,
                    attempts: nextAttempts,
                    totalAttempts,
                    rejectedDuplicates,
                })) break;
                accepted.push(item);
                attempts.push(attemptRecord);
                excludedFingerprints.push(fingerprint);
                stepAccepted = true;
                break;
            }

            if (stopReason === 'aborted' || stopReason === 'executor_error' ||
                stopReason === 'max_total_attempts') {
                break;
            }
            if (!stepAccepted) {
                const attemptsForStep = attempts.filter((item) => item.step === step).length;
                if (attemptsForStep >= config.maxAttemptsPerStep) {
                    stopReason = 'max_attempts_per_step';
                    break;
                }
                if (totalAttempts >= config.maxTotalAttempts) {
                    stopReason = 'max_total_attempts';
                    break;
                }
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
