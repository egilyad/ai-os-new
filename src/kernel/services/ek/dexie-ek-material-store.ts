import { z } from 'zod';
import type { EkMaterialStore, EnrichmentMaterial } from '../../contracts/ek';
import { getDexieDb } from '../database-service';

const EK_PREFIX = 'ek:material:';
const nonEmpty = z.string().refine((value) => value.trim().length > 0);
const timestamp = nonEmpty.refine((value) => Number.isFinite(Date.parse(value)));
const dossierSchema = z.object({
  sourceId: nonEmpty,
  domain: nonEmpty,
  trustScore: z.number().finite().min(0).max(1),
  isPrimarySource: z.boolean(),
  assessmentStatus: z.enum(['assessed', 'unassessed']),
  verifiedAt: timestamp,
  notes: z.string().optional(),
}).passthrough();
const materialSchema = z.object({
  materialId: nonEmpty,
  sourceId: nonEmpty,
  url: z.string().url(),
  title: nonEmpty,
  excerpt: nonEmpty,
  domain: nonEmpty,
  category: z.enum(['primary_evidence', 'counter_evidence', 'methodological', 'quantitative', 'contextual']),
  clusterId: nonEmpty.optional(),
  trustScore: z.number().finite().min(0).max(1),
  trustDossier: dossierSchema,
  provenance: z.object({
    corpusId: nonEmpty,
    corpusSnapshotId: nonEmpty,
    analysisId: nonEmpty,
    gapId: nonEmpty,
    query: nonEmpty,
    materialId: nonEmpty,
    findingId: nonEmpty.optional(),
  }).passthrough(),
  fetchedAt: timestamp,
}).passthrough().superRefine((material, context) => {
  let url: URL | null = null;
  try { url = new URL(material.url); } catch { /* reported below */ }
  if (!url || url.protocol !== 'https:' || url.username || url.password) {
    context.addIssue({ code: 'custom', path: ['url'], message: 'EK material URL must be public HTTPS.' });
  }
  if (material.provenance.materialId !== material.materialId) {
    context.addIssue({ code: 'custom', path: ['provenance', 'materialId'], message: 'Provenance material ID must match the stored material.' });
  }
  if (material.trustDossier.sourceId !== material.sourceId ||
      material.trustDossier.domain !== material.domain ||
      material.trustDossier.trustScore !== material.trustScore) {
    context.addIssue({ code: 'custom', path: ['trustDossier'], message: 'Trust dossier must match the material source and score.' });
  }
});

interface EkKvRow { id: string; value: unknown; createdAt?: number; version?: number; }
const keyFor = (id: string) => `${EK_PREFIX}${id}`;

function parseMaterial(value: unknown, expectedId: string): EnrichmentMaterial {
  const parsed = materialSchema.safeParse(value);
  if (!parsed.success || parsed.data.materialId !== expectedId) {
    throw new Error(`EK material is corrupted or incompatible: ${expectedId}`);
  }
  return parsed.data as EnrichmentMaterial;
}

/** Append-only Dexie persistence. Existing material records are never overwritten. */
export class DexieEkMaterialStore implements EkMaterialStore {
  async appendMany(materials: readonly EnrichmentMaterial[]): Promise<void> {
    const validated = materials.map((material) => parseMaterial(material, material.materialId));
    const ids = validated.map((material) => material.materialId);
    if (new Set(ids).size !== ids.length) throw new Error('EK material IDs must be unique within an append batch.');
    const db = getDexieDb();
    await db.transaction('rw', db.keyValue, async () => {
      for (const material of validated) {
        const id = keyFor(material.materialId);
        if (await db.keyValue.get(id)) throw new Error(`EK material already exists and is immutable: ${material.materialId}`);
      }
      for (const material of validated) {
        await db.keyValue.add({
          id: keyFor(material.materialId),
          value: material,
          createdAt: Date.parse(material.fetchedAt) || Date.now(),
          version: 1,
        });
      }
    });
  }

  async get(materialId: string): Promise<EnrichmentMaterial | null> {
    const row = await getDexieDb().keyValue.get(keyFor(materialId)) as EkKvRow | undefined;
    return row ? parseMaterial(row.value, materialId) : null;
  }

  async listByGap(analysisId: string, gapId: string): Promise<EnrichmentMaterial[]> {
    const rows = await getDexieDb().keyValue.toArray() as EkKvRow[];
    return rows
      .filter((row) => row.id.startsWith(EK_PREFIX))
      .map((row) => parseMaterial(row.value, row.id.slice(EK_PREFIX.length)))
      .filter((material) => material.provenance.analysisId === analysisId && material.provenance.gapId === gapId)
      .sort((left, right) => Date.parse(left.fetchedAt) - Date.parse(right.fetchedAt));
  }
}
