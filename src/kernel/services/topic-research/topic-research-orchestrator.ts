import type {
  TopicResearchSessionRecord, TopicResearchSessionStore, TopicResearchOperationJournal,
  TopicAnswerRevision, TopicSourceReference,
} from '../../contracts/topic-research-persistence';
import type { EpistemicResearchStatus, QuestionNode } from '../../contracts/topic-research-system';
import { buildCoverageEvidenceRecords } from './coverage-evidence-adapter';
import { computeCoverageMatrix } from './coverage-matrix';
import { buildExecutionPlan } from './question-grid-planner';

export interface TopicResearchAnswerDraft {
  readonly contradictions?: TopicAnswerRevision['contradictions'];
  readonly evidenceVerifications?: TopicAnswerRevision['evidenceVerifications'];
  readonly quoteEvidence?: TopicAnswerRevision['quoteEvidence'];
  readonly epistemicStatus: EpistemicResearchStatus;
  readonly content: string;
  readonly claimIds: readonly string[];
  readonly claimSourceLinks: readonly { readonly claimId: string; readonly sourceRefId: string }[];
  readonly sourceRefIds: readonly string[];
  readonly depthLevel: 0 | 1 | 2 | 3;
  readonly perspectiveTags: readonly string[];
  readonly implementationEvidenceIds: readonly string[];
  readonly unresolvedContradictionIds: readonly string[];
  readonly crossCheckRecorded: boolean;
  readonly knownUnknowns: readonly string[];
  readonly disposition?: QuestionNode['disposition'];
}
export interface TopicResearchQuestionResult {
  readonly answer: TopicResearchAnswerDraft;
  readonly sources: readonly TopicSourceReference[];
}
export interface TopicResearchQuestionExecutor {
  execute(input: {
    readonly session: TopicResearchSessionRecord;
    readonly question: QuestionNode;
    readonly idempotencyKey: string;
  }): Promise<TopicResearchQuestionResult>;
}
export interface TopicResearchCycleResult {
  readonly status: 'completed' | 'paused' | 'busy' | 'failed' | 'not_found';
  readonly session: TopicResearchSessionRecord | null;
  readonly processedQuestionIds: readonly string[];
  readonly blockedQuestionIds: readonly string[];
  readonly error?: string;
}

function stableHash(value: unknown): string {
  const text = JSON.stringify(value);
  let left = 2166136261;
  let right = 0x9e3779b9;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    left = Math.imul(left ^ code, 16777619);
    right = Math.imul(right ^ (code + index), 0x85ebca6b);
  }
  return (left >>> 0).toString(16).padStart(8, '0') + (right >>> 0).toString(16).padStart(8, '0');
}
function operationKey(sessionId: string, cycle: number, gridId: string, questionId: string): string {
  return `trs:v1:${sessionId}:c${cycle}:g${gridId}:q${questionId}`;
}
function laterTimestamp(previous: string, requested: string): string {
  const previousMs = Date.parse(previous);
  const requestedMs = Date.parse(requested);
  if (!Number.isFinite(previousMs) || !Number.isFinite(requestedMs)) return requested;
  return new Date(Math.max(previousMs + 1, requestedMs)).toISOString();
}
function nextSession(
  current: TopicResearchSessionRecord,
  patch: Partial<TopicResearchSessionRecord>,
  at: string,
): TopicResearchSessionRecord {
  return { ...current, ...patch, revision: current.revision + 1, updatedAt: laterTimestamp(current.updatedAt, at) };
}
function resultAnswer(
  result: TopicResearchQuestionResult, session: TopicResearchSessionRecord,
  question: QuestionNode, key: string, at: string, ownerId: string,
): TopicAnswerRevision {
  const revision = session.answerRevisions.filter((item) => item.questionId === question.id)
    .reduce((max, item) => Math.max(max, item.revision), 0) + 1;
  return {
    ...result.answer,
    id: `answer:${key}`, questionId: question.id, revision,
    createdAt: at, createdBy: ownerId,
  };
}

/**
 * One cycle processes currently runnable questions sequentially and replans
 * after every durable result. No provider, pricing, budget or clock dependency
 * is hidden here: the caller supplies executor and timestamps explicitly.
 */
export class TopicResearchOrchestrator {
  constructor(
    private readonly sessions: TopicResearchSessionStore,
    private readonly journal: TopicResearchOperationJournal,
    private readonly executor: TopicResearchQuestionExecutor,
    private readonly options: { readonly freshnessWindowDays: number },
  ) {}

  async runCycle(input: {
    readonly sessionId: string;
    readonly ownerId: string;
    readonly startedAt: string;
    readonly staleBefore: string;
  }): Promise<TopicResearchCycleResult> {
    let session = await this.sessions.get(input.sessionId);
    if (!session) return { status: 'not_found', session: null, processedQuestionIds: [], blockedQuestionIds: [] };

    if (session.status === 'running') {
      const lease = session.runLease;
      if (!lease || session.updatedAt >= input.staleBefore) {
        return { status: 'busy', session, processedQuestionIds: [], blockedQuestionIds: [] };
      }
      session = await this.sessions.recoverRunningSession(
        session.id, lease.fencingEpoch, input.startedAt, input.ownerId,
      );
    } else {
      session = await this.sessions.claimForRun(session.id, input.startedAt, input.ownerId);
    }
    if (!session) {
      const latest = await this.sessions.get(input.sessionId);
      return { status: 'busy', session: latest, processedQuestionIds: [], blockedQuestionIds: [] };
    }

    const epoch = session.runLease!.fencingEpoch;
    const resetGrid = {
      ...session.grid,
      nodes: session.grid.nodes.map((node) =>
        node.executionState === 'running' || node.executionState === 'failed'
          ? { ...node, executionState: 'pending' as const } : node),
    };
    if (resetGrid.nodes.some((node, index) => node.executionState !== session!.grid.nodes[index]!.executionState)) {
      resetGrid.updatedAt = laterTimestamp(session.grid.updatedAt, input.startedAt);
      session = { ...session, grid: resetGrid };
    }
    const lastCycle = session.cycles[session.cycles.length - 1];
    const activeCycle = lastCycle?.status === 'running' ? lastCycle : undefined;
    const cycleNumber = activeCycle?.cycleNumber ?? Math.max(0, ...session.cycles.map((cycle) => cycle.cycleNumber)) + 1;
    let current = activeCycle
      ? nextSession(session, { grid: session.grid }, input.startedAt)
      : nextSession(session, {
          cycles: [...session.cycles, {
            cycleNumber, status: 'running', gridVersion: 1,
            startedAt: input.startedAt, updatedAt: input.startedAt,
          }],
        }, input.startedAt);
    if (!await this.sessions.saveOwned(current, input.ownerId, epoch)) {
      return { status: 'busy', session: await this.sessions.get(input.sessionId), processedQuestionIds: [], blockedQuestionIds: [] };
    }

    const processed: string[] = [];
    const completedThisCycle = new Set((await this.journal.listBySession(current.id))
      .filter((record) => record.cycleNumber === cycleNumber && record.status === 'completed')
      .map((record) => record.questionId));
    let blocked: string[] = [];
    try {
      while (true) {
        const plan = buildExecutionPlan(current.grid.nodes);
        blocked = plan.blocked.map((item) => item.nodeId);
        const questionId = plan.waves[0]?.nodeIds.find((id) => !completedThisCycle.has(id));
        if (!questionId) break;
        const question = current.grid.nodes.find((node) => node.id === questionId)!;
        const key = operationKey(current.id, cycleNumber, current.grid.id, question.id);
        const requestHash = stableHash({
          question: { id: question.id, text: question.text, dimension: question.dimension, dependsOn: question.dependsOn },
          profileVersion: current.profile.version, gridId: current.grid.id,
        });

        const acquired = await this.journal.acquire<TopicResearchQuestionResult>({
          idempotencyKey: key, sessionId: current.id, cycleNumber, questionId,
          requestHash, ownerId: input.ownerId, at: input.startedAt, staleBefore: input.staleBefore,
        });
        if (acquired.kind === 'completed') {
          completedThisCycle.add(questionId);
          continue;
        }
        if (acquired.kind === 'busy' || acquired.kind === 'failed') {
          const paused = nextSession(current, { status: 'paused' }, input.startedAt);
          await this.sessions.saveOwned(paused, input.ownerId, epoch);
          return {
            status: acquired.kind === 'busy' ? 'busy' : 'failed',
            session: await this.sessions.get(input.sessionId), processedQuestionIds: processed,
            blockedQuestionIds: blocked, ...(acquired.kind === 'failed' ? { error: acquired.record.error } : {}),
          };
        }

        const runningGrid = {
          ...current.grid, updatedAt: laterTimestamp(current.grid.updatedAt, input.startedAt),
          nodes: current.grid.nodes.map((node) =>
            node.id === questionId ? { ...node, executionState: 'running' as const } : node),
        };
        const running = nextSession(current, { grid: runningGrid }, input.startedAt);
        if (!await this.sessions.saveOwned(running, input.ownerId, epoch)) {
          return { status: 'busy', session: await this.sessions.get(input.sessionId), processedQuestionIds: processed, blockedQuestionIds: blocked };
        }
        current = running;

        let result: TopicResearchQuestionResult;
        const journalEpoch = acquired.record.fencingEpoch;
        try {
          if (acquired.kind === 'result_ready') {
            result = acquired.record.result as TopicResearchQuestionResult;
          } else {
            result = await this.executor.execute({ session: current, question, idempotencyKey: key });
            if (!await this.journal.saveResult(key, input.ownerId, journalEpoch, result, input.startedAt)) {
              throw new Error('Operation journal ownership was lost before result persistence.');
            }
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          await this.journal.fail(key, input.ownerId, journalEpoch, message, true, input.startedAt);
          const failedGrid = {
            ...current.grid, updatedAt: laterTimestamp(current.grid.updatedAt, input.startedAt),
            nodes: current.grid.nodes.map((node) =>
              node.id === questionId ? { ...node, executionState: 'failed' as const } : node),
          };
          const failed = nextSession(current, {
            grid: failedGrid, status: 'paused', errorMessage: message,
            cycles: [...current.cycles, {
              cycleNumber, status: 'paused', gridVersion: 1,
              startedAt: input.startedAt, updatedAt: input.startedAt,
              checkpoint: { failedQuestionId: questionId, retryable: true },
            }],
          }, input.startedAt);
          await this.sessions.saveOwned(failed, input.ownerId, epoch);
          return { status: 'paused', session: await this.sessions.get(input.sessionId), processedQuestionIds: processed, blockedQuestionIds: blocked, error: message };
        }

        const answer = resultAnswer(result, current, question, key, input.startedAt, input.ownerId);
        const sourceById = new Map(current.sources.map((source) => [source.id, source]));
        for (const source of result.sources) {
          const previous = sourceById.get(source.id);
          if (previous && JSON.stringify(previous) !== JSON.stringify(source)) {
            throw new Error(`Source identity collision for ${source.id}`);
          }
          sourceById.set(source.id, source);
        }
        const nextGrid = {
          ...current.grid, updatedAt: laterTimestamp(current.grid.updatedAt, input.startedAt),
          nodes: current.grid.nodes.map((node) => node.id === questionId ? {
            ...node, epistemicStatus: result.answer.epistemicStatus,
            disposition: result.answer.disposition ?? 'none',
            executionState: 'pending' as const,
            answerSummary: result.answer.content.slice(0, 500),
            knownUnknowns: result.answer.knownUnknowns,
          } : node),
        };
        const checkpoint = nextSession(current, {
          grid: nextGrid,
          answerRevisions: current.answerRevisions.some((item) => item.id === answer.id)
            ? current.answerRevisions : [...current.answerRevisions, answer],
          sources: [...sourceById.values()],
          errorMessage: undefined,
        }, input.startedAt);
        if (!await this.sessions.saveOwned(checkpoint, input.ownerId, epoch)) {
          return { status: 'busy', session: await this.sessions.get(input.sessionId), processedQuestionIds: processed, blockedQuestionIds: blocked };
        }
        current = checkpoint;
        if (!await this.journal.complete(key, input.ownerId, journalEpoch, answer.id, input.startedAt)) {
          throw new Error('Operation journal completion lost ownership after the session checkpoint.');
        }
        processed.push(questionId);
        completedThisCycle.add(questionId);
      }

      const plan = buildExecutionPlan(current.grid.nodes);
      blocked = plan.blocked.map((item) => item.nodeId);
      const coverage = computeCoverageMatrix({
        sessionId: current.id, cycleNumber, profileVersion: current.profile.version,
        gridVersion: 1, calculatedAt: input.startedAt,
        freshnessWindowDays: this.options.freshnessWindowDays,
        profileNodeIds: current.profile.nodes.map((node) => node.id),
        evidence: buildCoverageEvidenceRecords(current),
      });
      const isTerminal = (id: string) => {
        const node = current.grid.nodes.find((item) => item.id === id)!;
        return node.epistemicStatus === 'complete' || node.epistemicStatus === 'verified_multi'
          || node.disposition !== 'none';
      };
      const unfinishedDeferred = plan.deferredNodeIds.some((id) => !isTerminal(id))
        || plan.waves.flatMap((wave) => wave.nodeIds).some((id) => !completedThisCycle.has(id))
        || [...completedThisCycle].some((id) => !isTerminal(id));
      const finalStatus = blocked.length || unfinishedDeferred ? 'paused' : 'completed';
      const finished = nextSession(current, {
        status: finalStatus,
        coverageSnapshots: [...current.coverageSnapshots, coverage],
        cycles: [...current.cycles, {
          cycleNumber, status: finalStatus === 'completed' ? 'completed' : 'paused',
          gridVersion: 1, startedAt: input.startedAt, updatedAt: input.startedAt,
          completedAt: finalStatus === 'completed' ? input.startedAt : undefined,
          checkpoint: { processedQuestionIds: processed, blockedQuestionIds: blocked },
        }],
      }, input.startedAt);
      if (!await this.sessions.saveOwned(finished, input.ownerId, epoch)) {
        return { status: 'busy', session: await this.sessions.get(input.sessionId), processedQuestionIds: processed, blockedQuestionIds: blocked };
      }
      return { status: finalStatus, session: await this.sessions.get(input.sessionId), processedQuestionIds: processed, blockedQuestionIds: blocked };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const failed = nextSession(current, { status: 'failed', errorMessage: message }, input.startedAt);
      await this.sessions.saveOwned(failed, input.ownerId, epoch);
      return { status: 'failed', session: await this.sessions.get(input.sessionId), processedQuestionIds: processed, blockedQuestionIds: blocked, error: message };
    }
  }
}
