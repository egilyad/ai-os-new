import type { TopicResearchSessionStore, TopicResearchOperationJournal } from '../../contracts/topic-research-persistence';
import type { StochasticRunExecutor } from '../stochastic-search/stochastic-run-executor';
import { TopicResearchLlmExecutor, type TopicResearchLlmOptions } from './topic-research-llm-executor';
import { TopicResearchOrchestrator } from './topic-research-orchestrator';

/** Explicit per-run model configuration; no implicit provider or paid fallback. */
export class TopicResearchRunService {
  constructor(
    private readonly sessions: TopicResearchSessionStore,
    private readonly journal: TopicResearchOperationJournal,
    private readonly executor: Pick<StochasticRunExecutor, 'execute'>,
  ) {}

  runCycle(input: {
    sessionId: string; ownerId: string; startedAt: string; staleBefore: string;
    model: TopicResearchLlmOptions;
  }) {
    if (!input.model.provider.trim() || !input.model.model.trim()) {
      throw new Error('Research requires an explicit provider and model.');
    }
    const orchestrator = new TopicResearchOrchestrator(
      this.sessions, this.journal, new TopicResearchLlmExecutor(this.executor, input.model),
      { freshnessWindowDays: 30 },
    );
    return orchestrator.runCycle({
      sessionId: input.sessionId, ownerId: input.ownerId,
      startedAt: input.startedAt, staleBefore: input.staleBefore,
    });
  }
}
