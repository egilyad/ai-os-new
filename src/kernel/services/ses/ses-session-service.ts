import type { SesConfig, SesExecutionSettings, SesPersistedSession, SesSessionStore, SesIterationExecutor } from '../../contracts/ses';
import { SesLoopEngine } from './ses-loop-engine';

export class SesSessionService {
  private readonly engine: SesLoopEngine;
  constructor(
    private readonly store: SesSessionStore,
    private readonly createExecutor: (session: SesPersistedSession) => SesIterationExecutor,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  async createSession(id: string, config: SesConfig, execution: SesExecutionSettings): Promise<SesPersistedSession> {
    if (!id.trim()) throw new Error('SES session ID is required.');
    const timestamp = this.now();
    const session: SesPersistedSession = {
      id, config, execution, status: 'created', accepted: [], attempts: [],
      totalAttempts: 0, rejectedDuplicates: 0, createdAt: timestamp, updatedAt: timestamp,
    };
    await this.store.create(session);
    return session;
  }

  async runSession(sessionId: string, signal?: AbortSignal): Promise<SesPersistedSession> {
    const current = await this.store.get(sessionId);
    if (!current) throw new Error(`SES session not found: ${sessionId}`);
    if (current.status === 'completed') return current;
    if (current.status === 'running') throw new Error(`SES session is already running: ${sessionId}`);
    const started: SesPersistedSession = { ...current, status: 'running', errorMessage: undefined, updatedAt: this.now() };
    await this.store.save(started);
    try {
      const engine = new SesLoopEngine(this.createExecutor(current));
      const result = await engine.run(current.config, {
        initialAccepted: current.accepted,
        initialAttempts: current.attempts,
        initialTotalAttempts: current.totalAttempts,
        initialRejectedDuplicates: current.rejectedDuplicates,
        signal,
        onCheckpoint: async (snapshot) => {
          const latest = await this.store.get(sessionId);
          if (!latest || latest.status !== 'running') throw new Error('SES session checkpoint ownership was lost.');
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
      if (!latest) throw new Error(`SES session disappeared: ${sessionId}`);
      const status = result.stopReason === 'target_reached' ? 'completed'
        : result.stopReason === 'aborted' ? 'paused' : 'failed';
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
      if (latest) {
        await this.store.save({
          ...latest, status: 'failed',
          errorMessage: error instanceof Error ? error.message : String(error),
          updatedAt: this.now(),
        });
      }
      throw error;
    }
  }
}
