import { z } from 'zod';
import type {
  TopicResearchSessionRecord,
  TopicResearchSessionStore,
} from '../../contracts/topic-research-persistence';
import { getDexieDb } from '../database-service';
import { buildExecutionPlan } from './question-grid-planner';

const PREFIX = 'topic-research:session:';
const keyFor = (id: string) => PREFIX + id;
type SessionRow = { id: string; value: unknown; createdAt?: number; version?: number };

const nonEmpty = z.string().refine((value) => value.trim().length > 0);
const timestamp = nonEmpty.refine((value) => Number.isFinite(Date.parse(value)));
const stringList = z.array(nonEmpty);
const profileNodeSchema = z.object({
  id: nonEmpty, title: nonEmpty, description: z.string().optional(),
  parentId: nonEmpty.optional(), tags: stringList,
}).strict();
const profileSchema = z.object({
  version: z.number().int().positive(), nodes: z.array(profileNodeSchema),
  createdAt: timestamp, updatedAt: timestamp,
}).strict();
const sourceSchema = z.object({
  id: nonEmpty, uri: nonEmpty, title: nonEmpty, publisher: z.string().optional(),
  originClusterId: nonEmpty.optional(), publicationDate: timestamp.optional(),
  retrievedAt: timestamp, contentHash: nonEmpty.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict();
const evidenceAssessmentSchema = z.object({
  claimId: nonEmpty, sourceRefId: nonEmpty, start: z.number().int().nonnegative(),
  end: z.number().int().nonnegative(), relation: z.enum(['supports', 'contradicts', 'insufficient']),
  rationale: z.string().refine(value => value.trim().length > 0),
}).strict().refine(value => value.end >= value.start);
const quoteEvidenceSchema = z.object({
  claimId: nonEmpty, sourceRefId: nonEmpty, quote: z.string().refine(value => value.trim().length > 0),
  status: z.literal('exact_match'), start: z.number().int().nonnegative(),
  end: z.number().int().nonnegative(), uri: nonEmpty, retrievedAt: timestamp,
}).strict().refine(value => value.end >= value.start);
const claimVerificationSchema = z.object({
  claimId: nonEmpty, status: z.enum(['supported', 'contradicted', 'conflicting', 'insufficient']),
  assessments: z.array(evidenceAssessmentSchema),
}).strict();
const contradictionEvidenceSchema = z.object({
  sourceRefId: nonEmpty, start: z.number().int().nonnegative(), end: z.number().int().nonnegative(),
}).strict().refine(value => value.end >= value.start);
const contradictionSchema = z.object({
  id: nonEmpty, claimId: nonEmpty, status: z.literal('open'),
  supporting: z.array(contradictionEvidenceSchema), opposing: z.array(contradictionEvidenceSchema),
  followUpQuestion: nonEmpty,
}).strict();
const resolutionHistorySchema = z.object({
  id: nonEmpty, contradictionId: nonEmpty,
  action: z.enum(['review', 'reopen']),
  outcome: z.enum(['unresolved', 'scope_difference', 'resolved']),
  reason: nonEmpty, reviewedBy: nonEmpty, at: timestamp,
  followUpClaimId: nonEmpty.optional(),
  evidenceRefs: z.array(z.object({
    sourceRefId: nonEmpty, start: z.number().int().nonnegative(), end: z.number().int().nonnegative(),
  }).strict().refine(value => value.end >= value.start)),
}).strict();
const answerSchema = z.object({
  id: nonEmpty, questionId: nonEmpty, revision: z.number().int().positive(),
  epistemicStatus: z.enum([
    'unresearched', 'answered_shallow', 'answered_unverified', 'verified_single',
    'verified_multi', 'contradicted', 'outdated', 'partial', 'hypothesis_flagged', 'complete',
  ]),
  content: z.string(), claimIds: stringList,
  claimSourceLinks: z.array(z.object({ claimId: nonEmpty, sourceRefId: nonEmpty }).strict()),
  sourceRefIds: stringList, quoteEvidence: z.array(quoteEvidenceSchema).optional(),
  evidenceVerifications: z.array(claimVerificationSchema).optional(),
  contradictions: z.array(contradictionSchema).optional(),
  depthLevel: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  perspectiveTags: stringList, implementationEvidenceIds: stringList,
  unresolvedContradictionIds: stringList, crossCheckRecorded: z.boolean(),
  knownUnknowns: stringList, createdAt: timestamp, createdBy: nonEmpty,
}).strict();
const questionNodeSchema = z.object({
  id: nonEmpty, topicId: nonEmpty, profileNodeId: nonEmpty.optional(), dimension: nonEmpty, text: nonEmpty,
  dependsOn: z.array(z.object({
    questionId: nonEmpty, kind: z.enum(['answer_dependency', 'context_dependency']),
    acceptEpistemicStatuses: z.array(z.enum(['complete', 'verified_multi'])).optional(),
    acceptNotFound: z.boolean().optional(),
  }).strict()),
  epistemicStatus: z.enum([
    'unresearched', 'answered_shallow', 'answered_unverified', 'verified_single',
    'verified_multi', 'contradicted', 'outdated', 'partial', 'hypothesis_flagged', 'complete',
  ]),
  executionState: z.enum(['pending', 'queued', 'running', 'paused', 'failed', 'blocked', 'skipped']),
  disposition: z.enum(['none', 'not_found', 'out_of_scope', 'dismissed']),
  priority: z.number().finite(), checkpointRequired: z.boolean().optional(),
  answerSummary: z.string().optional(), knownUnknowns: stringList.optional(),
}).strict();
const coverageCellSchema = z.object({
  id: nonEmpty, profileNodeId: nonEmpty,
  dimension: z.enum(['topic', 'question', 'evidence', 'source', 'depth', 'perspective', 'temporal', 'implementation', 'uncertainty']),
  state: z.enum(['not_assessed', 'gap', 'partial', 'supported', 'conflicted', 'stale', 'unknown']),
  questionIds: stringList, answerRevisionIds: stringList, claimIds: stringList, sourceRefIds: stringList,
  explanation: z.string(), knownUnknowns: stringList,
}).strict();
const cycleSchema = z.object({
  cycleNumber: z.number().int().nonnegative(),
  status: z.enum(['planned', 'running', 'paused', 'completed', 'failed']),
  gridVersion: z.number().int().positive(), startedAt: timestamp, updatedAt: timestamp,
  completedAt: timestamp.optional(), checkpoint: z.record(z.string(), z.unknown()).optional(),
}).strict();
const leaseSchema = z.object({
  ownerId: nonEmpty, fencingEpoch: z.number().int().positive().refine(Number.isSafeInteger), acquiredAt: timestamp,
}).strict();
const sessionSchema = z.object({
  id: nonEmpty, title: nonEmpty,
  status: z.enum(['draft', 'ready', 'running', 'paused', 'completed', 'failed']),
  profile: profileSchema, grid: z.object({
    id: nonEmpty, topicTitle: nonEmpty, nodes: z.array(questionNodeSchema),
    dimensions: stringList, createdAt: timestamp, updatedAt: timestamp,
  }).strict(),
  answerRevisions: z.array(answerSchema), sources: z.array(sourceSchema),
  resolutionHistory: z.array(resolutionHistorySchema).optional(),
  coverageSnapshots: z.array(z.object({
    id: nonEmpty, sessionId: nonEmpty, cycleNumber: z.number().int().nonnegative(),
    profileVersion: z.number().int().positive(), gridVersion: z.number().int().positive(),
    calculationVersion: z.literal(1), calculatedAt: timestamp,
    dimensions: z.array(z.enum(['topic', 'question', 'evidence', 'source', 'depth', 'perspective', 'temporal', 'implementation', 'uncertainty'])),
    cells: z.array(coverageCellSchema), knownUnknowns: stringList,
  }).strict()),
  cycles: z.array(cycleSchema), runLease: leaseSchema.optional(),
  revision: z.number().int().positive(), createdAt: timestamp, updatedAt: timestamp,
  errorMessage: z.string().optional(),
}).strict();

function parseSession(row: SessionRow, expectedId?: string): TopicResearchSessionRecord {
  const parsed = sessionSchema.safeParse(row.value);
  if (!parsed.success || (parsed.success && row.id !== keyFor(parsed.data.id)) ||
      (expectedId && parsed.success && parsed.data.id !== expectedId)) {
    throw new Error('Topic Research session record is corrupted or incompatible.');
  }
  const session = parsed.data as TopicResearchSessionRecord;
  const profileIds = new Set(session.profile.nodes.map((node) => node.id));
  if (profileIds.size !== session.profile.nodes.length ||
      session.profile.nodes.some((node) => node.parentId && !profileIds.has(node.parentId))) {
    throw new Error('Topic Research profile contains duplicate IDs or unresolved parent references.');
  }
  for (const node of session.profile.nodes) {
    const visited = new Set<string>([node.id]);
    let parentId = node.parentId;
    while (parentId) {
      if (visited.has(parentId)) throw new Error('Topic Research profile contains a parent cycle.');
      visited.add(parentId);
      parentId = session.profile.nodes.find((candidate) => candidate.id === parentId)?.parentId;
    }
  }
  const gridNodeIds = new Set(session.grid.nodes.map((node) => node.id));
  if (gridNodeIds.size !== session.grid.nodes.length ||
      session.grid.nodes.some((node) => node.profileNodeId && !profileIds.has(node.profileNodeId))) {
    throw new Error('Topic Research Question Grid contains duplicate IDs or unknown profile references.');
  }
  try {
    buildExecutionPlan(session.grid.nodes);
  } catch (error) {
    throw new Error(
      'Topic Research Question Grid is invalid: ' + (error instanceof Error ? error.message : String(error)),
      { cause: error },
    );
  }
  const sourceIds = new Set(session.sources.map((source) => source.id));
  if (sourceIds.size !== session.sources.length) throw new Error('Topic Research source IDs must be unique.');
  const answerIds = new Set<string>();
  const revisionsByQuestion = new Map<string, Set<number>>();
  const knownContradictionIds = new Set<string>();
  const knownClaimIds = new Set<string>();
  for (const answer of session.answerRevisions) {
    const claimIds = new Set(answer.claimIds);
    const answerSourceIds = new Set(answer.sourceRefIds);
    if (!gridNodeIds.has(answer.questionId) || answerIds.has(answer.id) ||
        claimIds.size !== answer.claimIds.length ||
        answerSourceIds.size !== answer.sourceRefIds.length ||
        answer.sourceRefIds.some((id) => !sourceIds.has(id)) ||
        answer.claimSourceLinks.some((link) => !claimIds.has(link.claimId) || !answerSourceIds.has(link.sourceRefId)) ||
        answer.quoteEvidence?.some((item) => !claimIds.has(item.claimId) || !answerSourceIds.has(item.sourceRefId)) ||
        answer.evidenceVerifications?.some((verification) =>
          !claimIds.has(verification.claimId) || verification.assessments.some((item) =>
            item.claimId !== verification.claimId || !answerSourceIds.has(item.sourceRefId))) ||
        answer.contradictions?.some((item) =>
          !claimIds.has(item.claimId) || item.supporting.concat(item.opposing).some((ref) => !answerSourceIds.has(ref.sourceRefId)))) {
      throw new Error('Topic Research answer revision has duplicate identity or an unknown claim/source reference.');
    }
    answer.claimIds.forEach((id) => knownClaimIds.add(id));
    answer.contradictions?.forEach((item) => knownContradictionIds.add(item.id));
    answerIds.add(answer.id);
    const revisions = revisionsByQuestion.get(answer.questionId) ?? new Set<number>();
    if (revisions.has(answer.revision)) throw new Error('Topic Research answer revision number is duplicated.');
    revisions.add(answer.revision);
    revisionsByQuestion.set(answer.questionId, revisions);
  }
  for (const [questionId, revisions] of revisionsByQuestion) {
    const ordered = [...revisions].sort((a, b) => a - b);
    if (ordered.some((revision, index) => revision !== index + 1)) {
      throw new Error(`Topic Research answer revisions for ${questionId} must be contiguous from 1.`);
    }
  }
  const resolutionIds = new Set<string>();
  for (const entry of session.resolutionHistory ?? []) {
    if (resolutionIds.has(entry.id) || !knownContradictionIds.has(entry.contradictionId) ||
        (entry.followUpClaimId !== undefined && !knownClaimIds.has(entry.followUpClaimId)) ||
        entry.evidenceRefs.some((ref) => !sourceIds.has(ref.sourceRefId))) {
      throw new Error('Topic Research resolution history contains duplicate IDs or unknown contradiction, claim, or source references.');
    }
    resolutionIds.add(entry.id);
  }
  const snapshotIds = new Set(session.coverageSnapshots.map((snapshot) => snapshot.id));
  if (snapshotIds.size !== session.coverageSnapshots.length) throw new Error('Topic Research Coverage Matrix snapshot IDs must be unique.');
  for (const snapshot of session.coverageSnapshots) {
    if (snapshot.sessionId !== session.id || snapshot.profileVersion > session.profile.version ||
        snapshot.cells.some((cell) => !profileIds.has(cell.profileNodeId) ||
          cell.questionIds.some((id) => !gridNodeIds.has(id)) ||
          cell.answerRevisionIds.some((id) => !answerIds.has(id)) ||
          cell.sourceRefIds.some((id) => !sourceIds.has(id)))) {
      throw new Error('Topic Research coverage snapshot contains foreign session/profile/question/evidence references.');
    }
  }
  return session;
}

function assertAppendOnly<T>(previous: readonly T[], next: readonly T[], label: string): void {
  if (next.length < previous.length || previous.some((item, index) =>
    JSON.stringify(item) !== JSON.stringify(next[index]))) {
    throw new Error(`Topic Research ${label} history is append-only.`);
  }
}

function assertCheckpoint(current: TopicResearchSessionRecord, next: TopicResearchSessionRecord): void {
  if (current.id !== next.id || current.createdAt !== next.createdAt) {
    throw new Error('Topic Research session identity and creation time are immutable.');
  }
  if (next.revision !== current.revision + 1) {
    throw new Error('Topic Research checkpoint revision must increment exactly once.');
  }
  const profileChanged = JSON.stringify(next.profile) !== JSON.stringify(current.profile);
  if (next.profile.createdAt !== current.profile.createdAt ||
      (profileChanged && (next.profile.version !== current.profile.version + 1 ||
        Date.parse(next.profile.updatedAt) <= Date.parse(current.profile.updatedAt))) ||
      (!profileChanged && next.profile.version !== current.profile.version) ||
      next.grid.id !== current.grid.id || next.grid.createdAt !== current.grid.createdAt ||
      Date.parse(next.grid.updatedAt) < Date.parse(current.grid.updatedAt) ||
      (JSON.stringify(next.grid) !== JSON.stringify(current.grid) &&
        Date.parse(next.grid.updatedAt) <= Date.parse(current.grid.updatedAt))) {
    throw new Error('Topic Research profile/grid version cannot move backwards, mutate without a version, or change identity.');
  }
  assertAppendOnly(current.answerRevisions, next.answerRevisions, 'answer revision');
  assertAppendOnly(current.sources, next.sources, 'source reference');
  assertAppendOnly(current.coverageSnapshots, next.coverageSnapshots, 'coverage snapshot');
  assertAppendOnly(current.resolutionHistory ?? [], next.resolutionHistory ?? [], 'resolution history');
  assertAppendOnly(current.cycles, next.cycles, 'cycle');
}

export class DexieTopicResearchSessionStore implements TopicResearchSessionStore {
  async create(session: TopicResearchSessionRecord): Promise<void> {
    const validated = parseSession({ id: keyFor(session.id), value: session });
    const db = getDexieDb();
    await db.transaction('rw', db.keyValue, async () => {
      const id = keyFor(session.id);
      if (await db.keyValue.get(id)) throw new Error(`Topic Research session already exists: ${session.id}`);
      await db.keyValue.add({ id, value: validated, createdAt: Date.parse(session.createdAt), version: 1 });
    });
  }

  async get(sessionId: string): Promise<TopicResearchSessionRecord | null> {
    const row = await getDexieDb().keyValue.get(keyFor(sessionId)) as SessionRow | undefined;
    return row ? parseSession(row, sessionId) : null;
  }

  async list(): Promise<readonly TopicResearchSessionRecord[]> {
    const rows = await getDexieDb().keyValue.where('id').startsWith(PREFIX).toArray() as SessionRow[];
    return rows.map((row) => parseSession(row))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  async saveCheckpoint(session: TopicResearchSessionRecord, expectedRevision: number): Promise<void> {
    const db = getDexieDb();
    await db.transaction('rw', db.keyValue, async () => {
      const id = keyFor(session.id);
      const row = await db.keyValue.get(id) as SessionRow | undefined;
      if (!row) throw new Error(`Topic Research session not found: ${session.id}`);
      const current = parseSession(row, session.id);
      if (current.revision !== expectedRevision) {
        throw new Error('Topic Research checkpoint changed in another tab; stale write refused.');
      }
      // Compare canonical parsed snapshots: callers may supply equivalent objects
      // with a different property insertion order than the persisted Zod output.
      const validated = parseSession({ id, value: session }, session.id);
      assertCheckpoint(current, validated);
      await db.keyValue.put({ ...row, value: validated, version: (row.version ?? 0) + 1 });
    });
  }

  async claimForRun(
    sessionId: string, startedAt: string, ownerId: string,
  ): Promise<TopicResearchSessionRecord | null> {
    nonEmpty.parse(ownerId);
    timestamp.parse(startedAt);
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = keyFor(sessionId);
      const row = await db.keyValue.get(id) as SessionRow | undefined;
      if (!row) return null;
      const current = parseSession(row, sessionId);
      if (current.status === 'running' || current.status === 'completed') return null;
      if ((current.runLease?.fencingEpoch ?? 0) >= Number.MAX_SAFE_INTEGER) {
        throw new Error('Topic Research run fencing epoch is exhausted.');
      }
      const claimed: TopicResearchSessionRecord = {
        ...current, status: 'running',
        runLease: { ownerId, fencingEpoch: (current.runLease?.fencingEpoch ?? 0) + 1, acquiredAt: startedAt },
        revision: current.revision + 1, updatedAt: startedAt, errorMessage: undefined,
      };
      await db.keyValue.put({ ...row, value: claimed, version: (row.version ?? 0) + 1 });
      return claimed;
    });
  }

  async recoverRunningSession(
    sessionId: string, expectedEpoch: number, startedAt: string, ownerId: string,
  ): Promise<TopicResearchSessionRecord | null> {
    if (!Number.isSafeInteger(expectedEpoch) || expectedEpoch <= 0) {
      throw new Error('Topic Research expected fencing epoch must be a positive safe integer.');
    }
    nonEmpty.parse(ownerId);
    timestamp.parse(startedAt);
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = keyFor(sessionId);
      const row = await db.keyValue.get(id) as SessionRow | undefined;
      if (!row) return null;
      const current = parseSession(row, sessionId);
      if (current.status !== 'running' || current.runLease?.fencingEpoch !== expectedEpoch) return null;
      if (expectedEpoch >= Number.MAX_SAFE_INTEGER) {
        throw new Error('Topic Research run fencing epoch is exhausted.');
      }
      const recovered: TopicResearchSessionRecord = {
        ...current, runLease: { ownerId, fencingEpoch: expectedEpoch + 1, acquiredAt: startedAt },
        revision: current.revision + 1, updatedAt: startedAt, errorMessage: undefined,
      };
      await db.keyValue.put({ ...row, value: recovered, version: (row.version ?? 0) + 1 });
      return recovered;
    });
  }

  async saveOwned(
    session: TopicResearchSessionRecord, ownerId: string, fencingEpoch: number,
  ): Promise<boolean> {
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = keyFor(session.id);
      const row = await db.keyValue.get(id) as SessionRow | undefined;
      if (!row) return false;
      const current = parseSession(row, session.id);
      if (current.status !== 'running' || current.runLease?.ownerId !== ownerId ||
          current.runLease.fencingEpoch !== fencingEpoch || session.runLease?.ownerId !== ownerId ||
          session.runLease.fencingEpoch !== fencingEpoch) return false;
      assertCheckpoint(current, session);
      const validated = parseSession({ id, value: session }, session.id);
      await db.keyValue.put({ ...row, value: validated, version: (row.version ?? 0) + 1 });
      return true;
    });
  }
}
