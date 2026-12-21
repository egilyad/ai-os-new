import type {
  SesAcceptedItem, SesConfig, SesIterationAttempt, SesIterationExecutor, SesRunResult, SesStopReason,
} from '../../contracts/ses';

export function normalizeText(input: string): string {
  return input.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').replace(/\s+/g, ' ').trim();
}

export function buildFingerprint(summary: string, content: string): string {
  const tokens = new Set(normalizeText(`${summary} ${content}`).split(' ').filter((token) => token.length > 2));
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
    if (!Number.isInteger(value) || value < 1) throw new Error(`SES ${name} must be a positive integer.`);
  }
  if (!Number.isFinite(config.minScoreThreshold)) throw new Error('SES minScoreThreshold must be finite.');
  if (!Number.isFinite(config.similarityDuplicateThreshold) ||
      config.similarityDuplicateThreshold < 0 || config.similarityDuplicateThreshold > 1) {
    throw new Error('SES similarityDuplicateThreshold must be between 0 and 1.');
  }
}

export class SesLoopEngine {
  constructor(private readonly executor: SesIterationExecutor) {}

  async run(
    config: SesConfig,
    options?: {
      initialAccepted?: readonly SesAcceptedItem[];
      signal?: AbortSignal;
      now?: () => string;
      onAccepted?: (item: SesAcceptedItem) => void;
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
    let stopReason: SesStopReason = accepted.length >= config.targetCount ? 'target_reached' : 'target_reached';
    let errorMessage: string | undefined;

    while (accepted.length < config.targetCount) {
      if (signal?.aborted) { stopReason = 'aborted'; break; }
      if (totalAttempts >= config.maxTotalAttempts) { stopReason = 'max_total_attempts'; break; }
      const step = accepted.length + 1;
      let lastRejectionReason: string | undefined;
      let stepAccepted = false;

      for (let attempt = 1; attempt <= config.maxAttemptsPerStep; attempt += 1) {
        if (signal?.aborted) { stopReason = 'aborted'; break; }
        if (totalAttempts >= config.maxTotalAttempts) { stopReason = 'max_total_attempts'; break; }
        totalAttempts += 1;
        let proposal;
        try {
          proposal = await this.executor.generateCandidate({
            step,
            attempt,
            acceptedHistory: accepted.slice(-config.maxHistoryItems),
            excludedFingerprints: [...excludedFingerprints],
            lastRejectionReason,
          }, signal);
        } catch (err) {
          if (signal?.aborted) { stopReason = 'aborted'; break; }
          stopReason = 'executor_error';
          errorMessage = err instanceof Error ? err.message : String(err);
          break;
        }

        if (!Number.isFinite(proposal.score)) {
          stopReason = 'executor_error';
          errorMessage = 'SES executor returned a non-finite candidate score.';
          break;
        }
        const fingerprint = buildFingerprint(proposal.summary, proposal.content);
        const maxSim = excludedFingerprints.reduce((best, existing) =>
          Math.max(best, jaccardSimilarity(fingerprint, existing)), 0);
        let rejectionReason: string | undefined;
        if (proposal.score < config.minScoreThreshold) {
          rejectionReason = `score_below_threshold:${proposal.score.toFixed(2)}<${config.minScoreThreshold.toFixed(2)}`;
        } else if (maxSim >= config.similarityDuplicateThreshold) {
          rejectionReason = `duplicate_similarity:${maxSim.toFixed(2)}`;
          rejectedDuplicates += 1;
        }
        const acceptedFlag = rejectionReason === undefined;
        attempts.push({
          step, attempt, candidateSummary: proposal.summary, candidateContent: proposal.content,
          fingerprint, score: proposal.score, accepted: acceptedFlag, rejectionReason,
        });
        if (acceptedFlag) {
          const item: SesAcceptedItem = {
            id: `ses-${step}-${totalAttempts}`, step, summary: proposal.summary,
            fingerprint, score: proposal.score, content: proposal.content, acceptedAt: now(),
          };
          accepted.push(item);
          excludedFingerprints.push(fingerprint);
          options?.onAccepted?.(item);
          stepAccepted = true;
          break;
        }
        lastRejectionReason = rejectionReason;
      }
      if (stopReason === 'aborted' || stopReason === 'executor_error' || stopReason === 'max_total_attempts') break;
      if (!stepAccepted && totalAttempts >= config.maxTotalAttempts) { stopReason = 'max_total_attempts'; break; }
    }
    return { accepted, attempts, stopReason, totalAttempts, rejectedDuplicates, errorMessage };
  }
}
