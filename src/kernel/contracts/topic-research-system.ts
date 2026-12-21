/**
 * Topic Research System — R1 domain contracts.
 *
 * Epistemic quality, operational execution and terminal disposition are
 * deliberately separate axes. A queued/running question is never evidence
 * that its dependency has been satisfied.
 */

export type EpistemicResearchStatus =
  | 'unresearched'
  | 'answered_shallow'
  | 'answered_unverified'
  | 'verified_single'
  | 'verified_multi'
  | 'contradicted'
  | 'outdated'
  | 'partial'
  | 'hypothesis_flagged'
  | 'complete';

export type QuestionExecutionState =
  | 'pending'
  | 'queued'
  | 'running'
  | 'paused'
  | 'failed'
  | 'blocked'
  | 'skipped';

export type QuestionDisposition = 'none' | 'not_found' | 'out_of_scope' | 'dismissed';
export type QuestionDependencyKind = 'answer_dependency' | 'context_dependency';

export interface QuestionDependency {
  readonly questionId: string;
  readonly kind: QuestionDependencyKind;
  /** A dependency is satisfied by complete by default. */
  readonly acceptEpistemicStatuses?: readonly ('complete' | 'verified_multi')[];
  /** A bounded negative search may satisfy this edge only when explicitly allowed. */
  readonly acceptNotFound?: boolean;
}

export interface QuestionNode {
  readonly id: string;
  readonly topicId: string;
  readonly profileNodeId?: string;
  readonly dimension: string;
  readonly text: string;
  readonly dependsOn: readonly QuestionDependency[];
  readonly epistemicStatus: EpistemicResearchStatus;
  readonly executionState: QuestionExecutionState;
  readonly disposition: QuestionDisposition;
  readonly priority: number;
  readonly checkpointRequired?: boolean;
  readonly answerSummary?: string;
  readonly knownUnknowns?: readonly string[];
}

export interface QuestionGrid {
  readonly id: string;
  readonly topicTitle: string;
  readonly nodes: readonly QuestionNode[];
  readonly dimensions: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ExecutionWave {
  readonly waveIndex: number;
  readonly nodeIds: readonly string[];
  readonly requiresCheckpoint: boolean;
}

export interface BlockedQuestion {
  readonly nodeId: string;
  readonly dependencyId?: string;
  readonly reason:
    | 'dependency_not_satisfied'
    | 'dependency_failed'
    | 'dependency_paused'
    | 'dependency_blocked'
    | 'dependency_skipped'
    | 'dependency_contradicted'
    | 'dependency_partial'
    | 'dependency_outdated'
    | 'dependency_unresearched'
    | 'dependency_not_found_not_accepted'
    | 'question_not_runnable';
  readonly detail: string;
}

export interface QuestionExecutionPlan {
  /** Only questions runnable now. Rebuild after persisting their outcomes. */
  readonly waves: readonly ExecutionWave[];
  readonly blocked: readonly BlockedQuestion[];
  readonly deferredNodeIds: readonly string[];
}

export interface CoverageMatrixSummary {
  readonly totalQuestions: number;
  readonly answeredQuestions: number;
  readonly coverageRatio: number;
  readonly byDimension: Readonly<Record<string, { total: number; answered: number; ratio: number }>>;
  readonly knownUnknowns: readonly string[];
}
