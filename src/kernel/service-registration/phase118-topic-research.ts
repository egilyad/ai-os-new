/** Phase 118 — Topic Research System persistence services. */
import type { Phase } from './helpers';
import { DexieTopicResearchSessionStore } from '../services/topic-research/dexie-topic-research-session-store';
import { DexieTopicResearchOperationJournal } from '../services/topic-research/dexie-topic-research-operation-journal';
import { TopicResearchSessionService } from '../services/topic-research/topic-research-session-service';

import { TopicResearchRunService } from '../services/topic-research/topic-research-run-service';
import type { StochasticRunExecutor } from '../services/stochastic-search/stochastic-run-executor';

export const registerPhase118: Phase = ({ register }) => {
    register('topicResearchRunService', (container) => new TopicResearchRunService(
        container.get<import('../contracts/topic-research-persistence').TopicResearchSessionStore>('topicResearchSessionStore'),
        container.get<import('../contracts/topic-research-persistence').TopicResearchOperationJournal>('topicResearchOperationJournal'),
        container.get<StochasticRunExecutor>('stochasticRunExecutor'),
    ));
    register('topicResearchSessionStore', () => new DexieTopicResearchSessionStore());
    register('topicResearchOperationJournal', () => new DexieTopicResearchOperationJournal());
    register('topicResearchSessionService', (container) => new TopicResearchSessionService(
        container.get<import('../contracts/topic-research-persistence').TopicResearchSessionStore>('topicResearchSessionStore'),
    ));
};
