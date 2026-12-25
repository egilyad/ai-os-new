import { describe, expect, it, vi } from 'vitest';
import { TopicResearchRunService } from './topic-research-run-service';
import type { TopicResearchSessionStore, TopicResearchOperationJournal } from '../../contracts/topic-research-persistence';

describe('TopicResearchRunService', () => {
  it('requires explicit model configuration before accessing storage', () => {
    const get = vi.fn();
    const service = new TopicResearchRunService(
      { get } as unknown as TopicResearchSessionStore,
      {} as TopicResearchOperationJournal,
      { execute: vi.fn() },
    );
    expect(() => service.runCycle({
      sessionId: 's1', ownerId: 'owner', startedAt: '2026-12-21T10:00:00.000Z',
      staleBefore: '2026-12-21T09:55:00.000Z', model: { provider: '', model: 'm' },
    })).toThrow('explicit provider');
    expect(get).not.toHaveBeenCalled();
  });
});
