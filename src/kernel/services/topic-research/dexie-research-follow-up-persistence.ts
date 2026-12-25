import type {
  ResearchFollowUpPersistence,
  ResearchFollowUpCycleRecord,
  ResearchFollowUpFinalization,
  ResearchFollowUpFinalizationRecord,
  ResearchFollowUpJournalGuard,
} from '../../contracts/topic-research-follow-up-persistence';
import type { ResearchFollowUpCycle } from './research-follow-up-cycle';
import type { ResearchFollowUpReviewHistory } from './research-follow-up-review';
import { getDexieDb } from '../database-service';

const REVIEW_PREFIX = 'topic-research:follow-up:review:';
const CYCLE_PREFIX = 'topic-research:follow-up:cycle:';
const HEAD_PREFIX = 'topic-research:follow-up:head:';
const FINALIZATION_PREFIX = 'topic-research:follow-up:finalization:';
const FINALIZATION_HEAD_PREFIX = 'topic-research:follow-up:finalization-head:';
const SESSION_PREFIX = 'topic-research:session:';
const OPERATION_PREFIX = 'topic-research:operation:';
type Row = { id: string; value: unknown; createdAt?: number; version?: number };
type Head = { sessionId: string; sequence: number; updatedAt: string };

const encode = (value: string) => encodeURIComponent(value);
const reviewKey = (sessionId: string, id: string) => REVIEW_PREFIX + encode(sessionId) + ':' + encode(id);
const cycleKey = (sessionId: string, id: string) => CYCLE_PREFIX + encode(sessionId) + ':' + encode(id);
const headKey = (sessionId: string) => HEAD_PREFIX + encode(sessionId);
const finalizationKey = (sessionId: string, id: string) => FINALIZATION_PREFIX + encode(sessionId) + ':' + encode(id);
const finalizationHeadKey = (sessionId: string) => FINALIZATION_HEAD_PREFIX + encode(sessionId);

function stableJson(value: unknown): string {
  const json = JSON.stringify(value);
  if (json === undefined) throw new Error('Follow-up persistence accepts JSON-serializable records only.');
  return json;
}

function assertTimestamp(value: string, label: string): void {
  if (!Number.isFinite(Date.parse(value))) throw new Error(`Follow-up ${label} timestamp is invalid.`);
}

function parseOperationGuard(row: Row): ResearchFollowUpJournalGuard {
  const record = row.value as Partial<ResearchFollowUpJournalGuard> & {
    createdAt?: unknown; requestHash?: unknown;
  } | null;
  if (!record || typeof record !== 'object' ||
      typeof record.idempotencyKey !== 'string' || !record.idempotencyKey.trim() ||
      row.id !== OPERATION_PREFIX + encode(record.idempotencyKey) ||
      typeof record.sessionId !== 'string' || !record.sessionId.trim() ||
      !Number.isSafeInteger(record.cycleNumber) || (record.cycleNumber as number) < 0 ||
      typeof record.questionId !== 'string' || !record.questionId.trim() ||
      !['running', 'result_ready', 'completed', 'failed'].includes(String(record.status)) ||
      typeof record.ownerId !== 'string' || !record.ownerId.trim() ||
      !Number.isSafeInteger(record.fencingEpoch) || (record.fencingEpoch as number) < 1 ||
      !Number.isSafeInteger(record.attempts) || (record.attempts as number) < 1 ||
      typeof record.createdAt !== 'string' || !Number.isFinite(Date.parse(record.createdAt)) ||
      typeof record.updatedAt !== 'string' || !Number.isFinite(Date.parse(record.updatedAt)) ||
      (record.retryable !== undefined && typeof record.retryable !== 'boolean')) {
    throw new Error('Follow-up finalization found a corrupted operation journal record.');
  }
  return {
    idempotencyKey: record.idempotencyKey, sessionId: record.sessionId,
    cycleNumber: record.cycleNumber, questionId: record.questionId, status: record.status,
    ownerId: record.ownerId, fencingEpoch: record.fencingEpoch, attempts: record.attempts,
    updatedAt: record.updatedAt, retryable: record.retryable,
  } as ResearchFollowUpJournalGuard;
}

function validateReview(history: ResearchFollowUpReviewHistory): void {
  const nonEmptyString = (value: unknown): value is string =>
    typeof value === 'string' && value.trim().length > 0;
  const stringArray = (value: unknown): value is readonly string[] =>
    Array.isArray(value) && value.every(nonEmptyString);
  if (!history || typeof history !== 'object' ||
      !nonEmptyString(history.id) || !nonEmptyString(history.sessionId) ||
      !nonEmptyString(history.queueId) ||
      !Number.isSafeInteger(history.sessionRevision) || history.sessionRevision < 1 ||
      !Array.isArray(history.entries)) {
    throw new Error('Follow-up review history is invalid.');
  }
  assertTimestamp(history.reviewedAt, 'review');
  const ids = new Set<string>();
  const kinds = ['resolve_contradiction', 'fill_coverage_gap', 'refresh_stale_sources',
    'improve_source_independence', 'investigate_known_unknown'];
  const dispositions = ['accepted', 'needs_review', 'rejected', 'blocked', 'skipped'];
  const executionStatuses = ['completed', 'partial', 'failed', 'blocked', 'skipped'];
  for (const entry of history.entries) {
    if (!entry || typeof entry !== 'object' ||
        !nonEmptyString(entry.id) || !nonEmptyString(entry.taskId) ||
        !kinds.includes(entry.kind) || !dispositions.includes(entry.disposition) ||
        !executionStatuses.includes(entry.executionStatus) ||
        !stringArray(entry.acceptedCriteria) || !stringArray(entry.missingCriteria) ||
        !stringArray(entry.answerRevisionIds) || !stringArray(entry.sourceIds) ||
        !stringArray(entry.resolutionHistoryEntryIds) || !nonEmptyString(entry.detail) ||
        ids.has(entry.id)) {
      throw new Error('Follow-up review history contains invalid, empty, or duplicate entry data.');
    }
    ids.add(entry.id);
    if ((entry.executionStatus === 'failed' && entry.disposition !== 'rejected') ||
        (entry.executionStatus === 'blocked' && entry.disposition !== 'blocked') ||
        (entry.executionStatus === 'skipped' && entry.disposition !== 'skipped') ||
        (entry.executionStatus === 'partial' && entry.disposition !== 'needs_review') ||
        (entry.disposition === 'accepted' && entry.missingCriteria.length > 0)) {
      throw new Error('Follow-up review disposition does not match its execution status or criteria.');
    }
    assertTimestamp(entry.reviewedAt, 'review entry');
  }
  stableJson(history);
}

function validateCycle(cycle: ResearchFollowUpCycle): void {
  const nonEmptyString = (value: unknown): value is string =>
    typeof value === 'string' && value.trim().length > 0;
  if (!cycle || typeof cycle !== 'object' ||
      !nonEmptyString(cycle.id) || !nonEmptyString(cycle.sessionId) ||
      !Number.isSafeInteger(cycle.sessionRevision) || cycle.sessionRevision < 1 ||
      !cycle.plan || typeof cycle.plan !== 'object' ||
      !nonEmptyString(cycle.plan.id) || cycle.plan.sessionId !== cycle.sessionId ||
      cycle.plan.sessionRevision !== cycle.sessionRevision ||
      !cycle.freshQueue || typeof cycle.freshQueue !== 'object' ||
      !nonEmptyString(cycle.freshQueue.id) || !Array.isArray(cycle.freshQueue.tasks) ||
      cycle.freshQueue.sessionId !== cycle.sessionId ||
      cycle.freshQueue.sessionRevision !== cycle.sessionRevision ||
      !cycle.feedback || typeof cycle.feedback !== 'object') {
    throw new Error('Follow-up cycle identity or revision is invalid.');
  }
  assertTimestamp(cycle.calculatedAt, 'cycle');
  stableJson(cycle);
}

function parseReview(row: Row, sessionId: string): ResearchFollowUpReviewHistory {
  const value = row.value as ResearchFollowUpReviewHistory;
  validateReview(value);
  if (row.id !== reviewKey(sessionId, value.id) || value.sessionId !== sessionId) {
    throw new Error('Stored follow-up review history is corrupted or belongs to another session.');
  }
  return value;
}

function validateFinalization(value: ResearchFollowUpFinalization): void {
  const nonEmptyString = (item: unknown): item is string =>
    typeof item === 'string' && item.trim().length > 0;
  if (!value || typeof value !== 'object' ||
      !nonEmptyString(value.id) || !nonEmptyString(value.sessionId) ||
      !nonEmptyString(value.cycleId) || !nonEmptyString(value.planId) ||
      !nonEmptyString(value.queueId) ||
      !Number.isSafeInteger(value.cycleNumber) || value.cycleNumber < 0
      || !Number.isSafeInteger(value.sessionRevision) || value.sessionRevision < 1
      || !Number.isSafeInteger(value.planSessionRevision) || value.planSessionRevision < 1
      || value.planSessionRevision > value.sessionRevision
      || !['completed', 'needs_review', 'blocked', 'failed'].includes(value.status)
      || !Array.isArray(value.taskIds) || !value.taskIds.every(nonEmptyString)
      || !Array.isArray(value.reasons) || !value.reasons.every(item => typeof item === 'string')
      || !value.taskCounts || typeof value.taskCounts !== 'object') {
    throw new Error('Follow-up finalization identity or status is invalid.');
  }
  assertTimestamp(value.finalizedAt, 'finalization');
  const counts = value.taskCounts;
  const countValues = [counts.total, counts.accepted, counts.skipped, counts.needsReview,
    counts.rejected, counts.blocked, counts.failed];
  if (countValues.some(count => !Number.isSafeInteger(count) || count < 0)
      || counts.total !== value.taskIds.length
      || counts.total !== counts.accepted + counts.skipped + counts.needsReview
        + counts.rejected + counts.blocked + counts.failed
      || new Set(value.taskIds).size !== value.taskIds.length) {
    throw new Error('Follow-up finalization task counts are inconsistent.');
  }
  const derivedStatus = counts.total === 0 || counts.accepted + counts.skipped === counts.total
    ? 'completed'
    : counts.needsReview + counts.rejected > 0
      ? 'needs_review'
      : counts.blocked > 0
        ? 'blocked'
        : 'failed';
  if (value.status !== derivedStatus) {
    throw new Error(`Follow-up finalization status does not match persisted task counts: expected ${derivedStatus}, received ${value.status}.`);
  }
  stableJson(value);
}

function parseFinalizations(rows: readonly Row[], sessionId: string, headRow?: Row): ResearchFollowUpFinalizationRecord[] {
  const records = rows.map(row => {
    const value = row.value as ResearchFollowUpFinalizationRecord;
    validateFinalization(value);
    if (row.id !== finalizationKey(sessionId, value.id) || value.sessionId !== sessionId
        || !Number.isSafeInteger(value.sequence) || value.sequence < 1) {
      throw new Error('Stored follow-up finalization is corrupted or belongs to another session.');
    }
    return value;
  }).sort((a, b) => a.sequence - b.sequence);

  const cycleNumbers = new Set<number>();
  records.forEach((record, index) => {
    if (record.sequence !== index + 1) {
      throw new Error('Stored follow-up finalization sequence contains a gap or duplicate.');
    }
    if (cycleNumbers.has(record.cycleNumber)
        || (index > 0 && record.cycleNumber <= records[index - 1]!.cycleNumber)) {
      throw new Error('Stored follow-up finalization cycle chronology is corrupted.');
    }
    cycleNumbers.add(record.cycleNumber);
  });

  const head = headRow?.value as Head | undefined;
  if (records.length === 0) {
    if (headRow) throw new Error('Stored follow-up finalization head exists without history.');
  } else if (!headRow || !head || head.sessionId !== sessionId
      || head.sequence !== records.length
      || head.updatedAt !== records[records.length - 1]!.finalizedAt) {
    throw new Error('Stored follow-up finalization head does not match its append-only history.');
  }
  return records;
}

function parseCycle(row: Row, sessionId: string): ResearchFollowUpCycleRecord {
  const value = row.value as ResearchFollowUpCycleRecord;
  if (!value || typeof value !== 'object' || row.id !== cycleKey(sessionId, value.id) ||
      value.sessionId !== sessionId || !Number.isSafeInteger(value.sequence) || value.sequence < 1) {
    throw new Error('Stored follow-up cycle is corrupted or belongs to another session.');
  }
  validateCycle(value.cycle);
  if (value.cycle.id !== value.id || value.cycle.sessionId !== sessionId ||
      value.cycle.sessionRevision !== value.sessionRevision ||
      value.calculatedAt !== value.cycle.calculatedAt) {
    throw new Error('Stored follow-up cycle snapshot identity or timestamp mismatch.');
  }
  return value;
}

function parseCycles(rows: readonly Row[], sessionId: string, headRow?: Row): ResearchFollowUpCycleRecord[] {
  const records = rows.map(row => parseCycle(row, sessionId)).sort((a, b) => a.sequence - b.sequence);
  records.forEach((record, index) => {
    if (record.sequence !== index + 1) {
      throw new Error('Stored follow-up cycle sequence contains a gap or duplicate.');
    }
  });
  const head = headRow?.value as Head | undefined;
  if (records.length === 0) {
    if (headRow) throw new Error('Stored follow-up cycle head exists without history.');
  } else if (!headRow || !head || head.sessionId !== sessionId
      || head.sequence !== records.length
      || head.updatedAt !== records[records.length - 1]!.calculatedAt) {
    throw new Error('Stored follow-up cycle head does not match its append-only history.');
  }
  return records;
}

/**
 * Append-only follow-up persistence on the existing Dexie keyValue table.
 * It stores immutable review batches and cycle snapshots; it never executes work
 * or edits the Topic Research session, Question Grid, or evidence records.
 */
export class DexieResearchFollowUpPersistence implements ResearchFollowUpPersistence {
  async appendReviewHistory(history: ResearchFollowUpReviewHistory): Promise<void> {
    validateReview(history);
    const db = getDexieDb();
    await db.transaction('rw', db.keyValue, async () => {
      const sessionRow = await db.keyValue.get(SESSION_PREFIX + history.sessionId) as Row | undefined;
      if (!sessionRow) throw new Error('Cannot persist follow-up review: Topic Research session does not exist.');
      const session = sessionRow.value as import('../../contracts/topic-research-persistence').TopicResearchSessionRecord;
      if (session.id !== history.sessionId || !Number.isSafeInteger(session.revision) ||
          history.sessionRevision > (session.revision as number)) {
        throw new Error('Follow-up review references an invalid or future session revision.');
      }
      const id = reviewKey(history.sessionId, history.id);
      const existing = await db.keyValue.get(id) as Row | undefined;
      if (existing) {
        const current = parseReview(existing, history.sessionId);
        if (stableJson(current) !== stableJson(history)) {
          throw new Error('Follow-up review ID collision: append-only history cannot be overwritten.');
        }
        return;
      }
      const priorRows = await db.keyValue.where('id')
        .startsWith(REVIEW_PREFIX + encode(history.sessionId) + ':').toArray() as Row[];
      const latestCreatedAt = priorRows.reduce((latest, row) =>
        Number.isFinite(row.createdAt) ? Math.max(latest, row.createdAt as number) : latest, 0);
      const reviewedAt = Date.parse(history.reviewedAt);
      const createdAt = Math.max(reviewedAt, latestCreatedAt + 1);
      if (!Number.isSafeInteger(createdAt)) {
        throw new Error('Follow-up review append sequence exceeded the safe timestamp range.');
      }
      await db.keyValue.add({ id, value: history, createdAt, version: 1 });
    });
  }

  async listReviewHistories(sessionId: string): Promise<readonly ResearchFollowUpReviewHistory[]> {
    const rows = await getDexieDb().keyValue.where('id').startsWith(REVIEW_PREFIX + encode(sessionId) + ':').toArray() as Row[];
    return rows
      .sort((a, b) => Date.parse((a.value as ResearchFollowUpReviewHistory).reviewedAt)
        - Date.parse((b.value as ResearchFollowUpReviewHistory).reviewedAt)
        || (a.createdAt ?? 0) - (b.createdAt ?? 0)
        || a.id.localeCompare(b.id))
      .map(row => parseReview(row, sessionId));
  }

  async appendCycle(cycle: ResearchFollowUpCycle, expectedSequence: number): Promise<ResearchFollowUpCycleRecord> {
    validateCycle(cycle);
    if (!Number.isSafeInteger(expectedSequence) || expectedSequence < 0) {
      throw new Error('Expected follow-up cycle sequence must be a non-negative integer.');
    }
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const sessionRow = await db.keyValue.get(SESSION_PREFIX + cycle.sessionId) as Row | undefined;
      if (!sessionRow) throw new Error('Cannot persist follow-up cycle: Topic Research session does not exist.');
      const session = sessionRow.value as import('../../contracts/topic-research-persistence').TopicResearchSessionRecord;
      if (session.id !== cycle.sessionId || session.revision !== cycle.sessionRevision) {
        throw new Error('Stale follow-up cycle rejected: session revision changed before persistence.');
      }

      // Serialize cycle creation against finalization. Both operations use this
      // keyValue read-write transaction, so a finalization cannot race past this guard.
      const sessionCycles = session.cycles ?? [];
      const activeCycleNumber = sessionCycles.at(-1)?.cycleNumber ?? 0;
      if (!Number.isSafeInteger(activeCycleNumber) || activeCycleNumber < 0) {
        throw new Error('Follow-up cycle rejected: active Topic Research cycle number is invalid.');
      }
      const cycleRows = await db.keyValue.where('id')
        .startsWith(CYCLE_PREFIX + encode(cycle.sessionId) + ':').toArray() as Row[];
      const cycleHeadId = headKey(cycle.sessionId);
      const cycleHeadRow = await db.keyValue.get(cycleHeadId) as Row | undefined;
      const cycleHistory = parseCycles(cycleRows, cycle.sessionId, cycleHeadRow);

      const finalizationRows = await db.keyValue.where('id')
        .startsWith(FINALIZATION_PREFIX + encode(cycle.sessionId) + ':').toArray() as Row[];
      const finalizationHeadRow = await db.keyValue.get(finalizationHeadKey(cycle.sessionId)) as Row | undefined;
      const finalizations = parseFinalizations(finalizationRows, cycle.sessionId, finalizationHeadRow);
      if (finalizations.some(item => item.cycleNumber === activeCycleNumber)) {
        throw new Error('Follow-up cycle is already finalized; advance the Topic Research session cycle before creating another snapshot.');
      }
      const previousCycleExists = sessionCycles.some(item => item.cycleNumber === activeCycleNumber - 1);
      if (previousCycleExists && !finalizations.some(item => item.cycleNumber === activeCycleNumber - 1)) {
        throw new Error('Previous Topic Research cycle must be durably finalized before the next follow-up cycle can be created.');
      }
      const id = cycleKey(cycle.sessionId, cycle.id);
      const existing = await db.keyValue.get(id) as Row | undefined;
      if (existing) {
        const record = parseCycle(existing, cycle.sessionId);
        if (stableJson(record.cycle) !== stableJson(cycle)) {
          throw new Error('Follow-up cycle ID collision: immutable snapshot cannot be overwritten.');
        }
        return record;
      }
      const headId = cycleHeadId;
      const headRow = cycleHeadRow;
      const currentSequence = cycleHistory.at(-1)?.sequence ?? 0;
      if (currentSequence !== expectedSequence) {
        throw new Error('Follow-up cycle sequence changed in another tab; stale append refused.');
      }
      const record: ResearchFollowUpCycleRecord = {
        id: cycle.id, sessionId: cycle.sessionId, sessionRevision: cycle.sessionRevision,
        sequence: currentSequence + 1, calculatedAt: cycle.calculatedAt, cycle,
      };
      await db.keyValue.add({ id, value: record, createdAt: Date.parse(cycle.calculatedAt), version: 1 });
      const nextHead: Head = { sessionId: cycle.sessionId, sequence: record.sequence, updatedAt: cycle.calculatedAt };
      await db.keyValue.put({ id: headId, value: nextHead, version: (headRow?.version ?? 0) + 1 });
      return record;
    });
  }

  async appendFinalization(
    finalization: ResearchFollowUpFinalization,
    expectedSequence: number,
    expectedOperations: readonly ResearchFollowUpJournalGuard[],
  ): Promise<ResearchFollowUpFinalizationRecord> {
    validateFinalization(finalization);
    if (!Array.isArray(expectedOperations)) {
      throw new Error('Follow-up finalization requires an operation journal guard.');
    }
    if (!Number.isSafeInteger(expectedSequence) || expectedSequence < 0) {
      throw new Error('Expected follow-up finalization sequence must be a non-negative integer.');
    }
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = finalizationKey(finalization.sessionId, finalization.id);
      const headId = finalizationHeadKey(finalization.sessionId);
      const headRow = await db.keyValue.get(headId) as Row | undefined;
      const head = headRow?.value as Head | undefined;
      const currentSequence = head?.sequence ?? 0;
      const priorFinalizations = await db.keyValue.where('id')
        .startsWith(FINALIZATION_PREFIX + encode(finalization.sessionId) + ':').toArray() as Row[];
      const priorRecords = parseFinalizations(priorFinalizations, finalization.sessionId, headRow);
      const existing = await db.keyValue.get(id) as Row | undefined;
      if (existing) {
        const current = existing.value as ResearchFollowUpFinalizationRecord;
        if (stableJson(current) !== stableJson({ ...finalization, sequence: current.sequence })) {
          throw new Error('Follow-up finalization ID collision: immutable record cannot be overwritten.');
        }
        return current;
      }

      const cycleRows = await db.keyValue.where('id')
        .startsWith(CYCLE_PREFIX + encode(finalization.sessionId) + ':').toArray() as Row[];
      const cycleHeadRow = await db.keyValue.get(headKey(finalization.sessionId)) as Row | undefined;
      const cycleHistory = parseCycles(cycleRows, finalization.sessionId, cycleHeadRow);

      const sessionRow = await db.keyValue.get(SESSION_PREFIX + finalization.sessionId) as Row | undefined;
      if (!sessionRow) throw new Error('Cannot persist follow-up finalization: Topic Research session does not exist.');
      const session = sessionRow.value as { id?: string; revision?: number; cycles?: readonly { cycleNumber: number }[] };
      const latestSessionCycle = Math.max(-1, ...(session.cycles ?? []).map(cycle => cycle.cycleNumber));
      if (session.id !== finalization.sessionId || session.revision !== finalization.sessionRevision
          || latestSessionCycle !== finalization.cycleNumber) {
        throw new Error('Stale follow-up finalization rejected: session revision or active cycle changed before persistence.');
      }
      const cycleRecord = cycleHistory.find(record => record.id === finalization.cycleId);
      if (!cycleRecord) throw new Error('Follow-up finalization references a cycle snapshot that does not exist.');
      if (cycleRecord.sessionRevision !== finalization.planSessionRevision
          || cycleRecord.cycle.plan.id !== finalization.planId
          || cycleRecord.cycle.plan.queueId !== finalization.queueId) {
        throw new Error('Follow-up finalization cycle snapshot revision mismatch.');
      }
      if (Date.parse(finalization.finalizedAt) < Date.parse(cycleRecord.calculatedAt)) {
        throw new Error('Follow-up finalization timestamp cannot precede its persisted cycle snapshot.');
      }

      // The journal snapshot comparison and finalization append share this read-write
      // transaction. Journal mutations use the same Dexie keyValue table, so a stale
      // lifecycle read cannot race a concurrent operation transition.
      const operationRows = await db.keyValue.where('id').startsWith(OPERATION_PREFIX).toArray() as Row[];
      const currentOperations = operationRows.map(parseOperationGuard)
        .filter(record => record.sessionId === finalization.sessionId
          && record.cycleNumber === finalization.cycleNumber)
      const expected = [...expectedOperations].sort((a, b) => a.idempotencyKey.localeCompare(b.idempotencyKey));
      if (stableJson(currentOperations) !== stableJson(expected)) {
        throw new Error('Stale follow-up finalization rejected: operation journal changed after lifecycle inspection.');
      }
      if (currentOperations.some(operation => operation.status === 'running' || operation.status === 'result_ready')) {
        throw new Error('Follow-up finalization rejected: operation journal contains unfinished work.');
      }
      if (currentOperations.some(operation => operation.status === 'failed' && operation.retryable === true)) {
        throw new Error('Follow-up finalization rejected: operation journal contains retryable failures.');
      }

      if (currentSequence !== expectedSequence) {
        throw new Error('Follow-up finalization sequence changed in another tab; stale append refused.');
      }
      if (priorRecords.some(record => record.cycleNumber === finalization.cycleNumber)) {
        throw new Error('Follow-up cycle already has an immutable finalization record.');
      }
      const latestFinalizedCycleNumber = priorRecords.at(-1)?.cycleNumber;
      if (latestFinalizedCycleNumber !== undefined && finalization.cycleNumber <= latestFinalizedCycleNumber) {
        throw new Error('Follow-up finalization cycle number must increase monotonically.');
      }
      const record: ResearchFollowUpFinalizationRecord = {
        ...finalization, sequence: currentSequence + 1,
      };
      await db.keyValue.add({
        id, value: record, createdAt: Date.parse(finalization.finalizedAt), version: 1,
      });
      const nextHead: Head = {
        sessionId: finalization.sessionId, sequence: record.sequence, updatedAt: finalization.finalizedAt,
      };
      await db.keyValue.put({ id: headId, value: nextHead, version: (headRow?.version ?? 0) + 1 });
      return record;
    });
  }

  async listFinalizations(sessionId: string): Promise<readonly ResearchFollowUpFinalizationRecord[]> {
    const db = getDexieDb();
    const [rows, headRow] = await Promise.all([
      db.keyValue.where('id').startsWith(FINALIZATION_PREFIX + encode(sessionId) + ':').toArray() as Promise<Row[]>,
      db.keyValue.get(finalizationHeadKey(sessionId)) as Promise<Row | undefined>,
    ]);
    return parseFinalizations(rows, sessionId, headRow);
  }

  async listCycles(sessionId: string): Promise<readonly ResearchFollowUpCycleRecord[]> {
    const db = getDexieDb();
    const [rows, headRow] = await Promise.all([
      db.keyValue.where('id').startsWith(CYCLE_PREFIX + encode(sessionId) + ':').toArray() as Promise<Row[]>,
      db.keyValue.get(headKey(sessionId)) as Promise<Row | undefined>,
    ]);
    return parseCycles(rows, sessionId, headRow);
  }
}
