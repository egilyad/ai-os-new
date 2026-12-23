import type { EnrichmentMaterial } from '../../contracts/ek';
import { getDexieDb } from '../database-service';

const PREFIX = 'ek:material:';
type Row = { id: string; value: EnrichmentMaterial; version: number };

export interface EkMaterialStore {
  putBatch(materials: readonly EnrichmentMaterial[]): Promise<void>;
  list(corpusId?: string, gapId?: string): Promise<EnrichmentMaterial[]>;
}

/** Append-only evidence: never overwrite an earlier retrieval. */
export class DexieEkMaterialStore implements EkMaterialStore {
  async putBatch(materials: readonly EnrichmentMaterial[]): Promise<void> {
    const ids = new Set<string>();
    for (const m of materials) {
      if (!m.materialId?.trim() || ids.has(m.materialId) ||
          m.provenance.materialId !== m.materialId ||
          !m.provenance.corpusId?.trim() || !m.provenance.gapId?.trim()) {
        throw new Error('EK material identity or provenance is invalid.');
      }
      ids.add(m.materialId);
    }
    const db = getDexieDb();
    await db.transaction('rw', db.keyValue, async () => {
      for (const m of materials) {
        const id = PREFIX + m.materialId;
        if (await db.keyValue.get(id)) throw new Error('EK material already exists: ' + m.materialId);
        await db.keyValue.add({ id, value: structuredClone(m), version: 1 });
      }
    });
  }

  async list(corpusId?: string, gapId?: string): Promise<EnrichmentMaterial[]> {
    const rows = await getDexieDb().keyValue.toArray() as Row[];
    return rows.filter(r => r.id.startsWith(PREFIX))
      .map(r => r.value)
      .filter(m => (!corpusId || m.provenance.corpusId === corpusId) && (!gapId || m.provenance.gapId === gapId))
      .sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt));
  }
}
