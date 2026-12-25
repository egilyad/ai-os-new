import type {
  CreateTopicResearchSessionInput,
  TopicResearchSessionCommandService,
  TopicResearchSessionRecord,
  TopicResearchSessionStore,
  UpdateTopicResearchQuestionGridInput,
} from '../../contracts/topic-research-persistence';
import { buildExecutionPlan } from './question-grid-planner';

function required(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`Topic Research ${label} is required.`);
  return normalized;
}

function validTimestamp(value: string): void {
  if (!Number.isFinite(Date.parse(value))) throw new Error('Topic Research timestamp must be a valid ISO date.');
}

function same(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** Commands for creating research sessions and revising a persisted Question Grid. */
export class TopicResearchSessionService implements TopicResearchSessionCommandService {
  constructor(private readonly sessions: TopicResearchSessionStore) {}

  async createSession(input: CreateTopicResearchSessionInput): Promise<TopicResearchSessionRecord> {
    const id = required(input.id, 'session ID');
    const gridId = required(input.gridId, 'grid ID');
    const profileNodeId = required(input.profileNodeId, 'profile node ID');
    const title = required(input.title, 'session title');
    const topicTitle = required(input.topicTitle, 'topic title');
    validTimestamp(input.at);

    const session: TopicResearchSessionRecord = {
      id,
      title,
      status: 'draft',
      profile: {
        version: 1,
        nodes: [{ id: profileNodeId, title: topicTitle, tags: ['topic'] }],
        createdAt: input.at,
        updatedAt: input.at,
      },
      grid: {
        id: gridId,
        topicTitle,
        nodes: [],
        dimensions: ['topic'],
        createdAt: input.at,
        updatedAt: input.at,
      },
      answerRevisions: [],
      sources: [],
      coverageSnapshots: [],
      cycles: [],
      revision: 1,
      createdAt: input.at,
      updatedAt: input.at,
    };
    await this.sessions.create(session);
    return session;
  }

  async updateQuestionGrid(input: UpdateTopicResearchQuestionGridInput): Promise<TopicResearchSessionRecord> {
    validTimestamp(input.at);
    const current = await this.sessions.get(required(input.sessionId, 'session ID'));
    if (!current) throw new Error(`Topic Research session not found: ${input.sessionId}`);
    if (current.revision !== input.expectedRevision) {
      throw new Error('Topic Research session changed in another tab; refresh before editing.');
    }
    if (current.status === 'running' || current.status === 'completed' || current.status === 'failed' ||
        current.cycles[current.cycles.length - 1]?.status === 'running') {
      throw new Error('Question Grid cannot be edited while a research cycle is running or the session is terminal.');
    }
    if (input.grid.id !== current.grid.id || input.grid.createdAt !== current.grid.createdAt) {
      throw new Error('Question Grid identity and creation time are immutable.');
    }
    if (Date.parse(input.at) <= Date.parse(current.grid.updatedAt) ||
        input.grid.updatedAt !== input.at) {
      throw new Error('Question Grid update timestamp must advance and match the command timestamp.');
    }

    const nextIds = new Set(input.grid.nodes.map((node) => node.id));
    if (nextIds.size !== input.grid.nodes.length) throw new Error('Question Grid question IDs must be unique.');
    const answeredIds = new Set(current.answerRevisions.map((answer) => answer.questionId));
    for (const previous of current.grid.nodes) {
      if (!answeredIds.has(previous.id)) continue;
      const next = input.grid.nodes.find((node) => node.id === previous.id);
      if (!next || !same(previous, next)) {
        throw new Error(`Question ${previous.id} has answer history and cannot be removed or rewritten.`);
      }
    }
    for (const node of input.grid.nodes) {
      if (node.profileNodeId && !current.profile.nodes.some((profile) => profile.id === node.profileNodeId)) {
        throw new Error(`Question ${node.id} references an unknown profile node.`);
      }
    }
    buildExecutionPlan(input.grid.nodes);

    const updated: TopicResearchSessionRecord = {
      ...current,
      status: current.status === 'draft' ? 'ready' : current.status,
      grid: {
        ...input.grid,
        dimensions: [...new Set([...input.grid.dimensions, ...input.grid.nodes.map((node) => node.dimension)])].sort(),
      },
      revision: current.revision + 1,
      updatedAt: input.at,
    };
    await this.sessions.saveCheckpoint(updated, current.revision);
    return updated;
  }
}
