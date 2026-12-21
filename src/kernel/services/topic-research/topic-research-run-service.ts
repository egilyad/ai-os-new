import type { TopicResearchSessionStore, TopicResearchOperationJournal } from '../../contracts/topic-research-persistence';
import type { StochasticRunExecutor } from '../stochastic-search/stochastic-run-executor';
import type { TopicResearchSourceCollector } from './topic-research-source-collector';
import { TopicResearchLlmExecutor, type TopicResearchLlmOptions } from './topic-research-llm-executor';
import { TopicResearchOrchestrator } from './topic-research-orchestrator';

/** Explicit per-run model configuration; no implicit provider or paid fallback. */
export class TopicResearchRunService {
  constructor(
    private readonly sessions: TopicResearchSessionStore,
    private readonly journal: TopicResearchOperationJournal,
    private readonly executor: Pick<StochasticRunExecutor, 'execute'>,
    private readonly collector?: TopicResearchSourceCollector,
  ) {}

  runCycle(input: {
    sessionId: string; ownerId: string; startedAt: string; staleBefore: string;
    model: TopicResearchLlmOptions;
  }) {
    if (!input.model.provider.trim() || !input.model.model.trim()) {
      throw new Error('Research requires an explicit provider and model.');
    }
    const orchestrator = new TopicResearchOrchestrator(
      this.sessions, this.journal, new TopicResearchLlmExecutor(this.executor, input.model, this.collector),
      { freshnessWindowDays: 30 },
    );
    return orchestrator.runCycle({
      sessionId: input.sessionId, ownerId: input.ownerId,
      startedAt: input.startedAt, staleBefore: input.staleBefore,
    });
  }
}
