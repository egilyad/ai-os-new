/** Phase 118 — Topic Research System persistence services. */
import type { Phase } from './helpers';
import { DexieTopicResearchSessionStore } from '../services/topic-research/dexie-topic-research-session-store';
import { DexieTopicResearchOperationJournal } from '../services/topic-research/dexie-topic-research-operation-journal';

export const registerPhase118: Phase = ({ register }) => {
    register('topicResearchSessionStore', () => new DexieTopicResearchSessionStore());
    register('topicResearchOperationJournal', () => new DexieTopicResearchOperationJournal());
};
