import type { AnalysisDatasetItem, AnalysisDatasetMeta, AnalysisDatasetPort, AnalysisDatasetQuery } from '../../contracts/stochastic-analysis-dataset-port';
import type {
  SesConfig,
  SesExecutionSettings,
  SesPersistedSession,
  SesSessionStore,
  SesIterationExecutor,
  SesReferenceItem,
} from '../../contracts/ses';
import { SesLoopEngine } from './ses-loop-engine';

export interface SesResumeBudget {
  readonly maxAttemptsPerStep?: number;
  readonly maxTotalAttempts?: number;
}

export class SesSessionService {
  private readonly activeControllers = new Map<string, AbortController>();

  constructor(
    private readonly store: SesSessionStore,
    private readonly createExecutor: (session: SesPersistedSession) => SesIterationExecutor,
    private readonly now: () => string = () => new Date().toISOString(),
    private readonly datasetPort?: AnalysisDatasetPort,
  ) {}

  async listSessions(): Promise<readonly SesPersistedSession[]> {
    return this.store.list();
  }

  async getSession(sessionId: string): Promise<SesPersistedSession | null> {
    return this.store.get(sessionId);
  }

  async listDatasets(sourceKind?: AnalysisDatasetMeta['sourceKind']): Promise<readonly AnalysisDatasetMeta[]> {
    return this.datasetPort ? this.datasetPort.listDatasets(sourceKind) : [];
  }

  async getDatasetMeta(datasetId: string): Promise<AnalysisDatasetMeta | null> {
    return this.datasetPort ? this.datasetPort.getDatasetMeta(datasetId) : null;
  }

  async readDatasetItems(
    datasetId: string,
    query?: AnalysisDatasetQuery,
  ): Promise<readonly AnalysisDatasetItem[]> {
    if (!this.datasetPort) throw new Error('SES analysis dataset port is unavailable.');
    return this.datasetPort.readItems(datasetId, query);
  }

  async createSession(
    id: string,
    config: SesConfig,
    execution: SesExecutionSettings,
  ): Promise<SesPersistedSession> {
    if (!id.trim()) throw new Error('SES session ID is required.');
    if (!execution.question.trim() || !execution.provider.trim() || !execution.model.trim()) {
      throw new Error('SES question, provider and model are required.');
    }
    const timestamp = this.now();
    let referenceItems: SesReferenceItem[] = [];
    if (execution.referenceDatasetId) {
      if (!this.datasetPort) throw new Error('SES reference dataset requested but the analysis dataset port is unavailable.');
      const meta = await this.datasetPort.getDatasetMeta(execution.referenceDatasetId);
      if (!meta) throw new Error('SES reference dataset not found: ' + execution.referenceDatasetId);
      const sourceItems = await this.datasetPort.readItems(execution.referenceDatasetId, { limit: 50 });
      referenceItems = sourceItems.map((item) => ({
        sourceKind: meta.sourceKind,
        itemId: item.itemId,
        status: item.status,
        outputText: item.outputText.slice(0, 3_000),
        ...(item.score !== undefined ? { score: item.score } : {}),
        ...(item.rejectionReason ? { rejectionReason: item.rejectionReason.slice(0, 500) } : {}),
        createdAt: item.createdAt,
      }));
    }
    const session: SesPersistedSession = {
      id,
      config,
      execution,
      ...(referenceItems.length ? { referenceItems } : {}),
      status: 'created',
      accepted: [],
      attempts: [],
      totalAttempts: 0,
      rejectedDuplicates: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await this.store.create(session);
    return session;
  }

  stopSession(sessionId: string): boolean {
    const controller = this.activeControllers.get(sessionId);
    if (!controller) return false;
    controller.abort();
    return true;
  }

  async runSession(sessionId: string, signal?: AbortSignal): Promise<SesPersistedSession> {
    const beforeClaim = await this.store.get(sessionId);
    if (!beforeClaim) throw new Error('SES session not found: ' + sessionId);
    if (beforeClaim.status === 'completed') return beforeClaim;
    if (beforeClaim.status === 'running') throw new Error('SES session is already running: ' + sessionId);

    const started = await this.store.claimForRun(sessionId, this.now());
    if (!started) {
      const latest = await this.store.get(sessionId);
      if (latest?.status === 'completed') return latest;
      if (latest?.status === 'running') throw new Error('SES session is already running: ' + sessionId);
      throw new Error('SES session could not be claimed for execution: ' + sessionId);
    }

    const runController = new AbortController();
    this.activeControllers.set(sessionId, runController);
    const abortFromCaller = () => runController.abort();
    if (signal?.aborted) runController.abort();
    else signal?.addEventListener('abort', abortFromCaller, { once: true });

    try {
      const engine = new SesLoopEngine(this.createExecutor(started));
      const result = await engine.run(started.config, {
        initialAccepted: started.accepted,
        initialAttempts: started.attempts,
        initialTotalAttempts: started.totalAttempts,
        initialRejectedDuplicates: started.rejectedDuplicates,
        referenceItems: started.referenceItems ?? [],
        signal: runController.signal,
        now: this.now,
        onCheckpoint: async (snapshot) => {
          const latest = await this.store.get(sessionId);
          if (!latest || latest.status !== 'running') {
            throw new Error('SES session checkpoint ownership was lost.');
          }
          await this.store.save({
            ...latest,
            accepted: [...snapshot.accepted],
            attempts: [...snapshot.attempts],
            totalAttempts: snapshot.totalAttempts,
            rejectedDuplicates: snapshot.rejectedDuplicates,
            updatedAt: this.now(),
          });
        },
      });
      const latest = await this.store.get(sessionId);
      if (!latest) throw new Error('SES session disappeared: ' + sessionId);
      if (latest.status !== 'running') throw new Error('SES session checkpoint ownership was lost before finalization.');
      const status = result.stopReason === 'target_reached' ? 'completed'
        : result.stopReason === 'aborted' ||
          result.stopReason === 'max_total_attempts' ||
          result.stopReason === 'max_attempts_per_step' ? 'paused' : 'failed';
      const completed: SesPersistedSession = {
        ...latest,
        status,
        accepted: [...result.accepted],
        attempts: [...result.attempts],
        totalAttempts: result.totalAttempts,
        rejectedDuplicates: result.rejectedDuplicates,
        stopReason: result.stopReason,
        ...(result.errorMessage ? { errorMessage: result.errorMessage } : {}),
        updatedAt: this.now(),
      };
      await this.store.save(completed);
      return completed;
    } catch (error) {
      const latest = await this.store.get(sessionId);
      if (latest?.status === 'running') {
        await this.store.save({
          ...latest,
          status: 'failed',
          errorMessage: error instanceof Error ? error.message : String(error),
          updatedAt: this.now(),
        });
      }
      throw error;
    } finally {
      signal?.removeEventListener('abort', abortFromCaller);
      if (this.activeControllers.get(sessionId) === runController) {
        this.activeControllers.delete(sessionId);
      }
    }
  }

  async resumeSession(
    sessionId: string,
    budget: SesResumeBudget = {},
    signal?: AbortSignal,
  ): Promise<SesPersistedSession> {
    const current = await this.store.get(sessionId);
    if (!current) throw new Error('SES session not found: ' + sessionId);
    if (current.status !== 'paused' && current.status !== 'failed') {
      throw new Error('Only paused or failed SES sessions can be resumed.');
    }

    const config: SesConfig = { ...current.config, ...budget };
    if (budget.maxTotalAttempts !== undefined &&
        (!Number.isInteger(budget.maxTotalAttempts) || budget.maxTotalAttempts <= current.totalAttempts)) {
      throw new Error('Resumed maxTotalAttempts must exceed attempts already consumed.');
    }
    const currentStep = current.accepted.length + 1;
    const usedForStep = current.attempts.filter((attempt) => attempt.step === currentStep).length;
    if (budget.maxAttemptsPerStep !== undefined &&
        (!Number.isInteger(budget.maxAttemptsPerStep) || budget.maxAttemptsPerStep <= usedForStep)) {
      throw new Error('Resumed maxAttemptsPerStep must exceed attempts already used in the current step.');
    }

    await this.store.save({ ...current, config, status: 'paused', updatedAt: this.now() });
    return this.runSession(sessionId, signal);
  }
}
