import type {
  TopicResearchOperationAcquireResult,
  TopicResearchOperationJournal,
  TopicResearchOperationRecord,
} from '../../contracts/topic-research-persistence';
import { getDexieDb } from '../database-service';

const PREFIX = 'topic-research:operation:';
const FINALIZATION_PREFIX = 'topic-research:follow-up:finalization:';
const FINALIZATION_HEAD_PREFIX = 'topic-research:follow-up:finalization-head:';
const keyFor = (key: string) => PREFIX + encodeURIComponent(key);
type JournalRow = { id: string; value: unknown; version?: number };

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isTimestamp(value: unknown): value is string {
  return isNonEmptyString(value) && Number.isFinite(Date.parse(value));
}

function assertAcquireInput(input: {
  idempotencyKey: string; sessionId: string; cycleNumber: number; questionId: string;
  requestHash: string; ownerId: string; at: string; staleBefore: string;
}): void {
  if (!isNonEmptyString(input.idempotencyKey) || !isNonEmptyString(input.sessionId) ||
      !Number.isSafeInteger(input.cycleNumber) || input.cycleNumber < 0 ||
      !isNonEmptyString(input.questionId) || !isNonEmptyString(input.requestHash) ||
      !isNonEmptyString(input.ownerId) || !isTimestamp(input.at) || !isTimestamp(input.staleBefore)) {
    throw new Error('Topic Research operation acquisition input is invalid.');
  }
}

function parseRecord(row: JournalRow): TopicResearchOperationRecord {
  const value = row.value as Partial<TopicResearchOperationRecord> | null;
  if (!value || typeof value !== 'object' || !isNonEmptyString(value.idempotencyKey) ||
      row.id !== keyFor(value.idempotencyKey) || !isNonEmptyString(value.sessionId) ||
      !Number.isSafeInteger(value.cycleNumber) || (value.cycleNumber as number) < 0 ||
      !isNonEmptyString(value.questionId) || !isNonEmptyString(value.requestHash) ||
      !['running', 'result_ready', 'completed', 'failed'].includes(String(value.status)) ||
      !isNonEmptyString(value.ownerId) || !Number.isSafeInteger(value.fencingEpoch) ||
      (value.fencingEpoch as number) < 1 || !Number.isSafeInteger(value.attempts) ||
      (value.attempts as number) < 1 || !isTimestamp(value.createdAt) ||
      !isTimestamp(value.updatedAt) ||
      (value.retryable !== undefined && typeof value.retryable !== 'boolean')) {
    throw new Error('Topic Research operation journal record is corrupted or incompatible.');
  }
  return value as TopicResearchOperationRecord;
}

function assertMutationInput(
  idempotencyKey: string, ownerId: string, fencingEpoch: number, at: string,
): void {
  if (!isNonEmptyString(idempotencyKey) || !isNonEmptyString(ownerId) ||
      !Number.isSafeInteger(fencingEpoch) || fencingEpoch < 1 || !isTimestamp(at)) {
    throw new Error('Topic Research operation mutation input is invalid.');
  }
}

function assertIncrementable(record: TopicResearchOperationRecord): void {
  if (record.fencingEpoch >= Number.MAX_SAFE_INTEGER || record.attempts >= Number.MAX_SAFE_INTEGER) {
    throw new Error('Topic Research operation fencing epoch or attempt counter is exhausted.');
  }
}

function owned(
  record: TopicResearchOperationRecord, ownerId: string, epoch: number,
): boolean {
  return record.ownerId === ownerId && record.fencingEpoch === epoch;
}

async function assertCycleNotFinalized(
  db: ReturnType<typeof getDexieDb>, sessionId: string, cycleNumber: number,
): Promise<void> {
  const finalizationPrefix = FINALIZATION_PREFIX + encodeURIComponent(sessionId) + ':';
  const finalizationHeadId = FINALIZATION_HEAD_PREFIX + encodeURIComponent(sessionId);
  const [rows, headRow] = await Promise.all([
    db.keyValue.where('id').startsWith(finalizationPrefix).toArray() as Promise<JournalRow[]>,
    db.keyValue.get(finalizationHeadId) as Promise<JournalRow | undefined>,
  ]);
  const records = rows.map(finalizationRow => {
    const finalization = finalizationRow.value as {
      id?: unknown; sessionId?: unknown; cycleNumber?: unknown;
      sequence?: unknown; finalizedAt?: unknown;
    } | null;
    if (!finalization || typeof finalization.id !== 'string'
        || finalization.sessionId !== sessionId
        || !Number.isSafeInteger(finalization.cycleNumber) || (finalization.cycleNumber as number) < 0
        || !Number.isSafeInteger(finalization.sequence) || (finalization.sequence as number) < 1
        || typeof finalization.finalizedAt !== 'string'
        || !Number.isFinite(Date.parse(finalization.finalizedAt))
        || finalizationRow.id !== finalizationPrefix + encodeURIComponent(finalization.id)) {
      throw new Error('Topic Research follow-up finalization record is corrupted or incompatible.');
    }
    return finalization as {
      id: string; sessionId: string; cycleNumber: number; sequence: number; finalizedAt: string;
    };
  }).sort((a, b) => a.sequence - b.sequence);

  records.forEach((record, index) => {
    if (record.sequence !== index + 1
        || (index > 0 && record.cycleNumber <= records[index - 1]!.cycleNumber)) {
      throw new Error('Topic Research follow-up finalization history is corrupted or incomplete.');
    }
  });

  const head = headRow?.value as {
    sessionId?: unknown; sequence?: unknown; updatedAt?: unknown;
  } | undefined;
  if (records.length === 0) {
    if (headRow) {
      throw new Error('Topic Research follow-up finalization head exists without history.');
    }
  } else if (!headRow || !head || head.sessionId !== sessionId
      || head.sequence !== records.length
      || head.updatedAt !== records[records.length - 1]!.finalizedAt) {
    throw new Error('Topic Research follow-up finalization head does not match its history.');
  }

  if (records.some(finalization => finalization.cycleNumber === cycleNumber)) {
    throw new Error('Topic Research cycle is finalized; new operation attempts are not allowed.');
  }
};

/** Durable idempotency journal stored in the existing namespaced Dexie keyValue table. */
export class DexieTopicResearchOperationJournal implements TopicResearchOperationJournal {
  async acquire<TResult = unknown>(input: {
    idempotencyKey: string; sessionId: string; cycleNumber: number; questionId: string;
    requestHash: string; ownerId: string; at: string; staleBefore: string;
  }): Promise<TopicResearchOperationAcquireResult<TResult>> {
    assertAcquireInput(input);
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = keyFor(input.idempotencyKey);
      const row = await db.keyValue.get(id) as JournalRow | undefined;
      if (!row) {
        await assertCycleNotFinalized(db, input.sessionId, input.cycleNumber);
        const record: TopicResearchOperationRecord<TResult> = {
          idempotencyKey: input.idempotencyKey, sessionId: input.sessionId,
          cycleNumber: input.cycleNumber, questionId: input.questionId,
          requestHash: input.requestHash, status: 'running', ownerId: input.ownerId,
          fencingEpoch: 1, attempts: 1, createdAt: input.at, updatedAt: input.at,
        };
        await db.keyValue.add({ id, value: record, createdAt: Date.parse(input.at), version: 1 });
        return { kind: 'acquired', record };
      }

      const current = parseRecord(row) as TopicResearchOperationRecord<TResult>;
      if (current.sessionId !== input.sessionId || current.cycleNumber !== input.cycleNumber ||
          current.questionId !== input.questionId || current.requestHash !== input.requestHash) {
        throw new Error('Idempotency key collision: operation identity or request hash does not match.');
      }
      if (current.status === 'completed') return { kind: 'completed', record: current };
      if (current.status === 'failed' && !current.retryable) return { kind: 'failed', record: current };
      if (current.status === 'running' && Date.parse(current.updatedAt) >= Date.parse(input.staleBefore)) {
        return { kind: 'busy', record: current };
      }

      await assertCycleNotFinalized(db, input.sessionId, input.cycleNumber);
      assertIncrementable(current);
      const reclaimed: TopicResearchOperationRecord<TResult> = {
        ...current,
        status: current.status === 'result_ready' ? 'result_ready' : 'running',
        ownerId: input.ownerId, fencingEpoch: current.fencingEpoch + 1,
        attempts: current.attempts + 1, updatedAt: input.at,
        error: undefined, retryable: undefined,
      };
      await db.keyValue.put({ ...row, value: reclaimed, version: (row.version ?? 0) + 1 });
      return reclaimed.status === 'result_ready'
        ? { kind: 'result_ready', record: reclaimed }
        : { kind: 'acquired', record: reclaimed };
    });
  }

  async saveResult<TResult>(
    idempotencyKey: string, ownerId: string, fencingEpoch: number, result: TResult, at: string,
  ): Promise<boolean> {
    assertMutationInput(idempotencyKey, ownerId, fencingEpoch, at);
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = keyFor(idempotencyKey);
      const row = await db.keyValue.get(id) as JournalRow | undefined;
      if (!row) return false;
      const current = parseRecord(row);
      if (!owned(current, ownerId, fencingEpoch) || current.status !== 'running') return false;
      await assertCycleNotFinalized(db, current.sessionId, current.cycleNumber);
      const next: TopicResearchOperationRecord<TResult> = {
        ...current, status: 'result_ready', result, updatedAt: at,
      };
      await db.keyValue.put({ ...row, value: next, version: (row.version ?? 0) + 1 });
      return true;
    });
  }

  async complete(
    idempotencyKey: string, ownerId: string, fencingEpoch: number, resultRef: string, at: string,
  ): Promise<boolean> {
    assertMutationInput(idempotencyKey, ownerId, fencingEpoch, at);
    if (!isNonEmptyString(resultRef)) throw new Error('Topic Research result reference must be non-empty.');
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = keyFor(idempotencyKey);
      const row = await db.keyValue.get(id) as JournalRow | undefined;
      if (!row) return false;
      const current = parseRecord(row);
      if (!owned(current, ownerId, fencingEpoch) || current.status !== 'result_ready') return false;
      await assertCycleNotFinalized(db, current.sessionId, current.cycleNumber);
      const next = { ...current, status: 'completed' as const, resultRef, updatedAt: at };
      await db.keyValue.put({ ...row, value: next, version: (row.version ?? 0) + 1 });
      return true;
    });
  }

  async fail(
    idempotencyKey: string, ownerId: string, fencingEpoch: number,
    error: string, retryable: boolean, at: string,
  ): Promise<boolean> {
    assertMutationInput(idempotencyKey, ownerId, fencingEpoch, at);
    if (!isNonEmptyString(error) || typeof retryable !== 'boolean') {
      throw new Error('Topic Research operation failure details are invalid.');
    }
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = keyFor(idempotencyKey);
      const row = await db.keyValue.get(id) as JournalRow | undefined;
      if (!row) return false;
      const current = parseRecord(row);
      if (!owned(current, ownerId, fencingEpoch) || current.status !== 'running') return false;
      await assertCycleNotFinalized(db, current.sessionId, current.cycleNumber);
      const next = { ...current, status: 'failed' as const, error, retryable, updatedAt: at };
      await db.keyValue.put({ ...row, value: next, version: (row.version ?? 0) + 1 });
      return true;
    });
  }

  async listBySession(sessionId: string): Promise<readonly TopicResearchOperationRecord[]> {
    const rows = await getDexieDb().keyValue.where('id').startsWith(PREFIX).toArray() as JournalRow[];
    return rows.map(parseRecord).filter((record) => record.sessionId === sessionId)
      .sort((a, b) => a.cycleNumber - b.cycleNumber || a.questionId.localeCompare(b.questionId));
  }
}
