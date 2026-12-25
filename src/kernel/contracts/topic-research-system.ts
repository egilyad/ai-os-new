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

export type CoverageDimension =
  | 'topic'
  | 'question'
  | 'evidence'
  | 'source'
  | 'depth'
  | 'perspective'
  | 'temporal'
  | 'implementation'
  | 'uncertainty';

export type CoverageCellState =
  | 'not_assessed'
  | 'gap'
  | 'partial'
  | 'supported'
  | 'conflicted'
  | 'stale'
  | 'unknown';

export interface CoverageSourceEvidence {
  readonly sourceId: string;
  /** Stable origin/syndication cluster; two URLs in one cluster are not independent. */
  readonly originClusterId?: string;
  readonly publicationDate?: string;
}

export interface CoverageEvidenceRecord {
  readonly profileNodeId: string;
  readonly questionId: string;
  readonly epistemicStatus: EpistemicResearchStatus;
  readonly answerRevisionId?: string;
  readonly claimIds: readonly string[];
  readonly claimSourceLinks: readonly { readonly claimId: string; readonly sourceId: string }[];
  readonly sources: readonly CoverageSourceEvidence[];
  readonly depthLevel: 0 | 1 | 2 | 3;
  readonly perspectiveTags: readonly string[];
  readonly implementationEvidenceIds: readonly string[];
  readonly knownUnknowns: readonly string[];
  readonly unresolvedContradictionIds: readonly string[];
  readonly crossCheckRecorded: boolean;
}

export interface CoverageMatrixInput {
  readonly sessionId: string;
  readonly cycleNumber: number;
  readonly profileVersion: number;
  readonly gridVersion: number;
  readonly calculatedAt: string;
  readonly freshnessWindowDays: number;
  readonly profileNodeIds: readonly string[];
  readonly evidence: readonly CoverageEvidenceRecord[];
}

export interface CoverageMatrixCell {
  readonly id: string;
  readonly profileNodeId: string;
  readonly dimension: CoverageDimension;
  readonly state: CoverageCellState;
  readonly questionIds: readonly string[];
  readonly answerRevisionIds: readonly string[];
  readonly claimIds: readonly string[];
  readonly sourceRefIds: readonly string[];
  readonly explanation: string;
  readonly knownUnknowns: readonly string[];
}

export interface CoverageMatrixSnapshot {
  readonly id: string;
  readonly sessionId: string;
  readonly cycleNumber: number;
  readonly profileVersion: number;
  readonly gridVersion: number;
  readonly calculationVersion: 1;
  readonly calculatedAt: string;
  readonly dimensions: readonly CoverageDimension[];
  readonly cells: readonly CoverageMatrixCell[];
  /** Always present; an empty array is explicit evidence that none were recorded. */
  readonly knownUnknowns: readonly string[];
}
