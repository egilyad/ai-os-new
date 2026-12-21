import type { KgdAnalysisRecord, KgdAnalysisStore } from '../../contracts/kgd';
import { getDexieDb } from '../database-service';

const ANALYSIS_PREFIX = 'kgd:analysis:';
const analysisKey = (id: string) => `${ANALYSIS_PREFIX}${id}`;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isTimestamp(value: unknown): value is string {
  return isString(value) && Number.isFinite(Date.parse(value));
}

/** Validate persisted data at the storage boundary; TypeScript casts do not validate IndexedDB rows. */
function parseAnalysisRecord(value: unknown, expectedId: string): KgdAnalysisRecord {
  if (!isObject(value) ||
      value.analysisId !== expectedId ||
      !isObject(value.corpus) ||
      !isString(value.corpus.corpusId) ||
      !isString(value.corpus.snapshotId) ||
      !Array.isArray(value.corpus.sourceIds) ||
      !value.corpus.sourceIds.every(isString) ||
      !Number.isInteger(value.corpus.documentCount) ||
      value.corpus.documentCount !== value.corpus.sourceIds.length ||
      !isTimestamp(value.corpus.createdAt) ||
      !Array.isArray(value.topicIds) ||
      !value.topicIds.length ||
      !value.topicIds.every(isString) ||
      !isObject(value.coverageMap) ||
      value.coverageMap.corpusId !== value.corpus.corpusId ||
      value.coverageMap.snapshotId !== value.corpus.snapshotId ||
      !Array.isArray(value.coverageMap.dimensions) ||
      !value.coverageMap.dimensions.every(isString) ||
      !Array.isArray(value.coverageMap.cells) ||
      !Array.isArray(value.gaps) ||
      !value.gaps.every((gap) => isObject(gap) &&
        isString(gap.gapId) && isString(gap.corpusId) &&
        isString(gap.topicId) && isString(gap.dimension) &&
        ['missing_coverage', 'single_source_bias', 'low_confidence', 'contradiction'].includes(String(gap.kind)) &&
        ['low', 'medium', 'high', 'critical'].includes(String(gap.severity)) &&
        isString(gap.reason) && isString(gap.suggestedQuery) &&
        ['open', 'queued_for_enrichment', 'resolved', 'dismissed'].includes(String(gap.status)) &&
        isTimestamp(gap.createdAt)) ||
      !isTimestamp(value.createdAt) ||
      !isTimestamp(value.updatedAt)) {
    throw new Error(`KGD history record is corrupted or incompatible: ${expectedId}`);
  }

  if (value.evidence !== undefined) {
    const evidence = value.evidence;
    if (!isObject(evidence) || !isObject(evidence.claims) ||
        !Array.isArray(evidence.claims.claims) ||
        !isString(evidence.claims.provider) || !isString(evidence.claims.model) ||
        !isTimestamp(evidence.claims.extractedAt) ||
        !isObject(evidence.crossCheck) ||
        !Array.isArray(evidence.crossCheck.assessments) ||
        !isString(evidence.crossCheck.provider) || !isString(evidence.crossCheck.model) ||
        !isTimestamp(evidence.crossCheck.assessedAt)) {
      throw new Error(`KGD history evidence is corrupted or incompatible: ${expectedId}`);
    }
  }

  return value as unknown as KgdAnalysisRecord;
}

interface KgdKvRow {
  id: string;
  value: unknown;
  createdAt?: number;
  version?: number;
}

export class DexieKgdAnalysisStore implements KgdAnalysisStore {
  async create(record: KgdAnalysisRecord): Promise<void> {
    const db = getDexieDb();
    await db.transaction('rw', db.keyValue, async () => {
      const id = analysisKey(record.analysisId);
      if (await db.keyValue.get(id)) {
        throw new Error(`KGD analysis already exists: ${record.analysisId}`);
      }
      await db.keyValue.add({
        id,
        value: record,
        createdAt: Date.parse(record.createdAt) || Date.now(),
        version: 1,
      });
    });
  }

  async get(analysisId: string): Promise<KgdAnalysisRecord | null> {
    const row = await getDexieDb().keyValue.get(analysisKey(analysisId)) as KgdKvRow | undefined;
    if (!row) return null;
    return parseAnalysisRecord(row.value, analysisId);
  }

  async list(): Promise<KgdAnalysisRecord[]> {
    const rows = await getDexieDb().keyValue.toArray() as KgdKvRow[];
    return rows
      .filter((row) => row.id.startsWith(ANALYSIS_PREFIX))
      .map((row) => {
        const analysisId = row.id.slice(ANALYSIS_PREFIX.length);
        return parseAnalysisRecord(row.value, analysisId);
      })
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  async save(record: KgdAnalysisRecord, expectedUpdatedAt: string): Promise<void> {
    const db = getDexieDb();
    await db.transaction('rw', db.keyValue, async () => {
      const id = analysisKey(record.analysisId);
      const row = await db.keyValue.get(id) as KgdKvRow | undefined;
      if (!row) throw new Error(`KGD analysis not found: ${record.analysisId}`);
      const current = parseAnalysisRecord(row.value, record.analysisId);
      if (current.updatedAt !== expectedUpdatedAt) {
        throw new Error('KGD analysis changed in another worker; stale write refused.');
      }
      const stableGapMetadata = (gaps: KgdAnalysisRecord['gaps']) => gaps
        .map((gap) => ({
          gapId: gap.gapId,
          corpusId: gap.corpusId,
          topicId: gap.topicId,
          dimension: gap.dimension,
          kind: gap.kind,
          severity: gap.severity,
          reason: gap.reason,
          suggestedQuery: gap.suggestedQuery,
          createdAt: gap.createdAt,
        }))
        .sort((a, b) => a.gapId.localeCompare(b.gapId));
      if (record.analysisId !== current.analysisId ||
          JSON.stringify(record.corpus) !== JSON.stringify(current.corpus) ||
          JSON.stringify(record.topicIds) !== JSON.stringify(current.topicIds) ||
          record.createdAt !== current.createdAt ||
          JSON.stringify(record.coverageMap) !== JSON.stringify(current.coverageMap) ||
          JSON.stringify(record.evidence) !== JSON.stringify(current.evidence) ||
          JSON.stringify(stableGapMetadata(record.gaps)) !== JSON.stringify(stableGapMetadata(current.gaps))) {
        throw new Error('KGD corpus snapshot, topics, creation time, coverage, evidence and gap metadata are immutable.');
      }
      await db.keyValue.put({
        ...row,
        value: record,
        version: (row.version ?? 0) + 1,
      });
    });
  }
}
