export type BlendingPhase = 'input_space' | 'projection' | 'composition' | 'completion' | 'elaboration' | 'unblending';
export const BLENDING_PHASE_ORDER: readonly BlendingPhase[] = [
  'input_space', 'projection', 'composition', 'completion', 'elaboration', 'unblending',
];
export interface BlendingCandidate {
  readonly id: string; readonly title: string; readonly summary: string;
  readonly noveltyScore: number; readonly feasibilityScore: number; readonly coherenceScore: number;
  readonly risks: readonly string[];
}
export interface BlendingPhaseOutput {
  readonly phase: BlendingPhase; readonly content: string;
  readonly structuredData?: Readonly<Record<string, unknown>>; readonly completedAt: string;
}
export interface ConceptBlendingSession {
  readonly id: string; readonly goal: string; readonly inputConcepts: readonly string[];
  readonly providerId?: string; readonly modelId?: string;
  readonly currentPhaseIndex: number;
  readonly status: 'draft' | 'running' | 'paused' | 'completed' | 'failed';
  readonly phaseOutputs: readonly BlendingPhaseOutput[]; readonly candidates: readonly BlendingCandidate[];
  readonly selectedCandidateId?: string; readonly createdAt: string; readonly updatedAt: string;
  readonly errorMessage?: string;
}
export interface ConceptBlendingLlmPort {
  runPhase(input: {
    phase: BlendingPhase; goal: string; inputConcepts: readonly string[];
    providerId?: string; modelId?: string;
    previousOutputs: readonly BlendingPhaseOutput[]; signal?: AbortSignal;
  }): Promise<{
    content: string; structuredData?: Readonly<Record<string, unknown>>;
    candidates?: readonly BlendingCandidate[];
  }>;
}


export interface ConceptBlendingSessionStore {
  create(session: ConceptBlendingSession): Promise<void>;
  get(sessionId: string): Promise<ConceptBlendingSession | null>;
  list(): Promise<ConceptBlendingSession[]>;
  saveCheckpoint(session: ConceptBlendingSession, expectedUpdatedAt?: string): Promise<void>;
}
