/** Phase 118 — Topic Research System persistence services. */
import type { Phase } from './helpers';
import { DexieTopicResearchSessionStore } from '../services/topic-research/dexie-topic-research-session-store';
import { DexieTopicResearchOperationJournal } from '../services/topic-research/dexie-topic-research-operation-journal';
import { DexieResearchFollowUpPersistence } from '../services/topic-research/dexie-research-follow-up-persistence';
import { ResearchFollowUpRecoveryService } from '../services/topic-research/research-follow-up-recovery';
import { ResearchFollowUpResumeCoordinator } from '../services/topic-research/research-follow-up-resume-coordinator';
import { ResearchFollowUpExecutionDispatcher } from '../services/topic-research/research-follow-up-execution-dispatcher';
import { ResearchFollowUpOutcomeCheckpointCoordinator } from '../services/topic-research/research-follow-up-outcome-checkpoint-coordinator';
import { ResearchFollowUpReviewCoordinator } from '../services/topic-research/research-follow-up-review-coordinator';
import { ResearchFollowUpCycleExecutionLifecycle } from '../services/topic-research/research-follow-up-cycle-execution-lifecycle';
import { ResearchFollowUpCycleFinalizationCoordinator } from '../services/topic-research/research-follow-up-cycle-finalization-coordinator';
import { TopicResearchSessionService } from '../services/topic-research/topic-research-session-service';

import { TopicResearchRunService } from '../services/topic-research/topic-research-run-service';
import type { StochasticRunExecutor } from '../services/stochastic-search/stochastic-run-executor';

import { TopicResearchSourceCollector } from '../services/topic-research/topic-research-source-collector';
import { SourceAdapterRegistry } from '../services/research-adapters/source-adapter-registry';

export const registerPhase118: Phase = ({ register }) => {
    register('topicResearchRunService', (container) => new TopicResearchRunService(
        container.get<import('../contracts/topic-research-persistence').TopicResearchSessionStore>('topicResearchSessionStore'),
        container.get<import('../contracts/topic-research-persistence').TopicResearchOperationJournal>('topicResearchOperationJournal'),
        container.get<StochasticRunExecutor>('stochasticRunExecutor'),
        new TopicResearchSourceCollector(new SourceAdapterRegistry()),
    ));
    register('topicResearchSessionStore', () => new DexieTopicResearchSessionStore());
    register('topicResearchOperationJournal', () => new DexieTopicResearchOperationJournal());
    register('researchFollowUpPersistence', () => new DexieResearchFollowUpPersistence());
    register('researchFollowUpRecoveryService', (container) => new ResearchFollowUpRecoveryService(
        container.get<import('../contracts/topic-research-follow-up-persistence').ResearchFollowUpPersistence>('researchFollowUpPersistence'),
    ));
    register('researchFollowUpResumeCoordinator', (container) => new ResearchFollowUpResumeCoordinator(
        container.get<import('../contracts/topic-research-persistence').TopicResearchSessionStore>('topicResearchSessionStore'),
        container.get<ResearchFollowUpRecoveryService>('researchFollowUpRecoveryService'),
        container.get<import('../contracts/topic-research-follow-up-persistence').ResearchFollowUpPersistence>('researchFollowUpPersistence'),
    ));
    register('researchFollowUpExecutionDispatcher', (container) => new ResearchFollowUpExecutionDispatcher(
        container.get<import('../contracts/topic-research-persistence').TopicResearchSessionStore>('topicResearchSessionStore'),
        container.get<import('../contracts/topic-research-persistence').TopicResearchOperationJournal>('topicResearchOperationJournal'),
    ));
    register('researchFollowUpOutcomeCheckpointCoordinator', (container) => new ResearchFollowUpOutcomeCheckpointCoordinator(
        container.get<import('../contracts/topic-research-persistence').TopicResearchSessionStore>('topicResearchSessionStore'),
        container.get<ResearchFollowUpExecutionDispatcher>('researchFollowUpExecutionDispatcher'),
    ));
    register('researchFollowUpReviewCoordinator', (container) => new ResearchFollowUpReviewCoordinator(
        container.get<import('../contracts/topic-research-persistence').TopicResearchSessionStore>('topicResearchSessionStore'),
        container.get<import('../contracts/topic-research-follow-up-persistence').ResearchFollowUpPersistence>('researchFollowUpPersistence'),
    ));
    register('researchFollowUpCycleExecutionLifecycle', (container) => new ResearchFollowUpCycleExecutionLifecycle(
        container.get<ResearchFollowUpExecutionDispatcher>('researchFollowUpExecutionDispatcher'),
        container.get<ResearchFollowUpOutcomeCheckpointCoordinator>('researchFollowUpOutcomeCheckpointCoordinator'),
        container.get<ResearchFollowUpReviewCoordinator>('researchFollowUpReviewCoordinator'),
        container.get<import('../contracts/topic-research-persistence').TopicResearchOperationJournal>('topicResearchOperationJournal'),
        container.get<import('../contracts/topic-research-persistence').TopicResearchSessionStore>('topicResearchSessionStore'),
    ));
    register('researchFollowUpCycleFinalizationCoordinator', (container) => new ResearchFollowUpCycleFinalizationCoordinator(
        container.get<import('../contracts/topic-research-follow-up-persistence').ResearchFollowUpPersistence>('researchFollowUpPersistence'),
        container.get<import('../contracts/topic-research-persistence').TopicResearchOperationJournal>('topicResearchOperationJournal'),
    ));
    register('topicResearchSessionService', (container) => new TopicResearchSessionService(
        container.get<import('../contracts/topic-research-persistence').TopicResearchSessionStore>('topicResearchSessionStore'),
    ));
};
