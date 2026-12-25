import { describe, it, expect } from 'vitest';
import { projectContradictionStates } from './contradiction-state-projection';
import type { TopicContradiction } from './topic-contradiction-detector';
import type { TopicResolutionHistoryEntry } from '../../contracts/topic-research-persistence';
const conflict: TopicContradiction = { id: 'c1', claimId: 'claim', status: 'open', supporting: [], opposing: [], followUpQuestion: '?' };
const entry = (id: string, action: 'review' | 'reopen', outcome: TopicResolutionHistoryEntry['outcome']): TopicResolutionHistoryEntry =>
  ({ id, contradictionId: 'c1', action, outcome, reason: id, reviewedBy: 'reviewer', at: '2026-01-01T00:00:00Z', evidenceRefs: [] });
describe('contradiction state projection', () => {
  it('projects reviewed resolutions without mutating source conflict', () => {
    expect(projectContradictionStates([conflict], [entry('r1', 'review', 'resolved')])[0]).toMatchObject({
      state: 'resolved', latestHistoryEntryId: 'r1',
    });
    expect(conflict.status).toBe('open');
  });
  it('uses append order and supports reopening', () => {
    const states = projectContradictionStates([conflict], [
      entry('r1', 'review', 'resolved'), entry('r2', 'reopen', 'unresolved'),
    ]);
    expect(states[0]).toMatchObject({ state: 'open', latestHistoryEntryId: 'r2' });
  });
  it('preserves scope difference as a distinct state', () => {
    expect(projectContradictionStates([conflict], [entry('r1', 'review', 'scope_difference')])[0].state)
      .toBe('scope_difference');
  });
  it('defaults unknown history to open', () => {
    expect(projectContradictionStates([conflict])[0].state).toBe('open');
  });
});
