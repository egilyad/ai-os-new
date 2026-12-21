export type QuestionStatus = 'pending' | 'ready' | 'running' | 'answered' | 'blocked' | 'skipped';
export interface QuestionNode {
  readonly id: string; readonly topicId: string; readonly dimension: string; readonly text: string;
  readonly dependsOn: readonly string[]; readonly status: QuestionStatus; readonly priority: number;
  readonly checkpointRequired?: boolean; readonly answerSummary?: string; readonly knownUnknowns?: readonly string[];
}
export interface QuestionGrid {
  readonly id: string; readonly topicTitle: string; readonly nodes: readonly QuestionNode[];
  readonly dimensions: readonly string[]; readonly createdAt: string; readonly updatedAt: string;
}
export interface ExecutionWave {
  readonly waveIndex: number; readonly nodeIds: readonly string[]; readonly requiresCheckpoint: boolean;
}
export interface CoverageMatrixSummary {
  readonly totalQuestions: number; readonly answeredQuestions: number; readonly coverageRatio: number;
  readonly byDimension: Readonly<Record<string, { total: number; answered: number; ratio: number }>>;
  readonly knownUnknowns: readonly string[];
}
