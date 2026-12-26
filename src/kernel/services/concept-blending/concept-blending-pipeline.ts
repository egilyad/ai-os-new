import {
  BLENDING_PHASE_ORDER,
  type ConceptBlendingLlmPort, type ConceptBlendingSession, type BlendingCandidate,
} from '../../contracts/concept-blending-pipeline';

function validateSession(session: ConceptBlendingSession): void {
  if (!session.id.trim() || !session.goal.trim()) throw new Error('Concept Blending session requires an ID and goal.');
  if (session.inputConcepts.length < 2 || session.inputConcepts.length > 4 || session.inputConcepts.some((item) => !item.trim())) {
    throw new Error('Concept Blending requires two to four non-empty concepts.');
  }
  if (!Number.isInteger(session.currentPhaseIndex) || session.currentPhaseIndex < 0 ||
      session.currentPhaseIndex > BLENDING_PHASE_ORDER.length) {
    throw new Error('Concept Blending checkpoint index is invalid.');
  }
  if (session.phaseOutputs.length !== session.currentPhaseIndex) {
    throw new Error('Concept Blending checkpoint outputs do not match the current phase index.');
  }
  for (let i = 0; i < session.phaseOutputs.length; i += 1) {
    if (session.phaseOutputs[i]?.phase !== BLENDING_PHASE_ORDER[i]) {
      throw new Error('Concept Blending checkpoint phase sequence is invalid.');
    }
  }
}

function scoreCandidate(candidate: BlendingCandidate): number {
  return candidate.noveltyScore * 0.4 + candidate.feasibilityScore * 0.35 + candidate.coherenceScore * 0.25;
}
export function rankCandidates(session: ConceptBlendingSession): BlendingCandidate[] {
  return [...session.candidates].sort((a, b) => scoreCandidate(b) - scoreCandidate(a));
}

export class ConceptBlendingPipeline {
  constructor(private readonly llm: ConceptBlendingLlmPort, private readonly now: () => string = () => new Date().toISOString()) {}

  // Checkpoints are compared by updatedAt in the store. Even a fast phase or a
  // frozen clock must produce a distinct, increasing revision.
  private nextUpdatedAt(previous: string): string {
    const current = Date.parse(this.now());
    const prior = Date.parse(previous);
    if (!Number.isFinite(current) || !Number.isFinite(prior)) {
      throw new Error('Concept Blending checkpoint timestamp is invalid.');
    }
    return new Date(Math.max(current, prior + 1)).toISOString();
  }

  createSession(input: { id: string; goal: string; inputConcepts: readonly string[]; providerId?: string; modelId?: string }): ConceptBlendingSession {
    const concepts = input.inputConcepts.map((item) => item.trim()).filter(Boolean);
    if (!input.id.trim() || !input.goal.trim()) throw new Error('Concept Blending requires a session ID and goal.');
    if (concepts.length < 2 || concepts.length > 4) throw new Error('Concept Blending requires two to four non-empty input concepts.');
    const ts = this.now();
    return {
      id: input.id, goal: input.goal.trim(), inputConcepts: concepts,
      ...(input.providerId ? { providerId: input.providerId } : {}),
      ...(input.modelId ? { modelId: input.modelId } : {}),
      currentPhaseIndex: 0,
      status: 'draft', phaseOutputs: [], candidates: [], createdAt: ts, updatedAt: ts,
    };
  }

  async runFromCheckpoint(
    initialSession: ConceptBlendingSession,
    options?: { signal?: AbortSignal; onCheckpoint?: (session: ConceptBlendingSession) => Promise<void> | void },
  ): Promise<ConceptBlendingSession> {
    validateSession(initialSession);
    let session: ConceptBlendingSession = { ...initialSession, status: 'running', updatedAt: this.nextUpdatedAt(initialSession.updatedAt), errorMessage: undefined };
    for (let idx = session.currentPhaseIndex; idx < BLENDING_PHASE_ORDER.length; idx += 1) {
      if (options?.signal?.aborted) {
        session = { ...session, status: 'paused', currentPhaseIndex: idx, updatedAt: this.nextUpdatedAt(session.updatedAt) };
        await options.onCheckpoint?.(session);
        return session;
      }
      const phase = BLENDING_PHASE_ORDER[idx]!;
      try {
        const result = await this.llm.runPhase({
          phase, goal: session.goal, inputConcepts: session.inputConcepts,
          providerId: session.providerId, modelId: session.modelId,
          previousOutputs: session.phaseOutputs, signal: options?.signal,
        });
        if (typeof result.content !== 'string' || !result.content.trim()) throw new Error(`Phase ${phase} returned empty content.`);
        const phaseOutputs = [...session.phaseOutputs, {
          phase, content: result.content, ...(result.structuredData ? { structuredData: result.structuredData } : {}),
          completedAt: this.now(),
        }];
        const candidates = result.candidates ?? session.candidates;
        // A later phase may replace the candidate set. Never retain a selection
        // that no longer exists in the current checkpoint.
        const selectedCandidateId = candidates.some((candidate) => candidate.id === session.selectedCandidateId)
          ? session.selectedCandidateId : undefined;
        session = {
          ...session, currentPhaseIndex: idx + 1, phaseOutputs,
          candidates, selectedCandidateId, updatedAt: this.nextUpdatedAt(session.updatedAt),
        };
      } catch (err) {
        session = {
          ...session, status: options?.signal?.aborted ? 'paused' : 'failed', currentPhaseIndex: idx,
          errorMessage: err instanceof Error ? err.message : String(err), updatedAt: this.nextUpdatedAt(session.updatedAt),
        };
        await options?.onCheckpoint?.(session);
        return session;
      }
      // A persistence failure must not be treated as an LLM phase failure.
      await options?.onCheckpoint?.(session);
    }
    const ranked = rankCandidates(session);
    session = { ...session, status: 'completed', selectedCandidateId: session.selectedCandidateId ?? ranked[0]?.id, updatedAt: this.nextUpdatedAt(session.updatedAt) };
    await options?.onCheckpoint?.(session);
    return session;
  }
}
