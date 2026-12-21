import type { KgdAnalysisRecord, KgdAnalysisStore } from '../../contracts/kgd';
import { getDexieDb } from '../database-service';

const ANALYSIS_PREFIX = 'kgd:analysis:';
const analysisKey = (id: string) => `${ANALYSIS_PREFIX}${id}`;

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
    return row?.value ? row.value as KgdAnalysisRecord : null;
  }

  async list(): Promise<KgdAnalysisRecord[]> {
    const rows = await getDexieDb().keyValue.toArray() as KgdKvRow[];
    return rows
      .filter((row) => row.id.startsWith(ANALYSIS_PREFIX) && row.value)
      .map((row) => row.value as KgdAnalysisRecord)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  async save(record: KgdAnalysisRecord, expectedUpdatedAt: string): Promise<void> {
    const db = getDexieDb();
    await db.transaction('rw', db.keyValue, async () => {
      const id = analysisKey(record.analysisId);
      const row = await db.keyValue.get(id) as KgdKvRow | undefined;
      if (!row) throw new Error(`KGD analysis not found: ${record.analysisId}`);
      const current = row.value as KgdAnalysisRecord;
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
