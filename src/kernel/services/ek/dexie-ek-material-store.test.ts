import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnrichmentMaterial } from '../../contracts/ek';
import { DexieEkMaterialStore } from './dexie-ek-material-store';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  add: vi.fn(),
  toArray: vi.fn(),
  transaction: vi.fn(async (_mode: string, _table: unknown, callback: () => Promise<void>) => callback()),
}));

vi.mock('../database-service', () => ({
  getDexieDb: () => ({
    keyValue: { get: mocks.get, add: mocks.add, toArray: mocks.toArray },
    transaction: mocks.transaction,
  }),
}));

const material = (materialId: string, corpusId: string, fetchedAt: string): EnrichmentMaterial => ({
  materialId,
  url: `https://example.org/${materialId}`,
  title: materialId,
  excerpt: 'Evidence excerpt',
  domain: 'example.org',
  category: 'primary_evidence',
  trustScore: 0.9,
  provenance: { corpusId, gapId: 'gap-1', query: 'evidence', materialId },
  fetchedAt,
});

describe('DexieEkMaterialStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue(undefined);
  });

  it('lists evidence across all corpora and keeps optional corpus and gap filters', async () => {
    const first = material('mat-1', 'wiki-brain', '2026-12-22T10:00:00.000Z');
    const second = material('mat-2', 'project-notes', '2026-12-23T10:00:00.000Z');
    mocks.toArray.mockResolvedValue([
      { id: 'ek:material:mat-1', value: first, version: 1 },
      { id: 'ek:material:mat-2', value: second, version: 1 },
      { id: 'unrelated:key', value: second, version: 1 },
    ]);

    const store = new DexieEkMaterialStore();
    await expect(store.list()).resolves.toEqual([second, first]);
    await expect(store.list('wiki-brain')).resolves.toEqual([first]);
    await expect(store.list('project-notes', 'gap-1')).resolves.toEqual([second]);
  });

  it('keeps writes append-only and rejects an existing material identity', async () => {
    const item = material('mat-1', 'wiki-brain', '2026-12-22T10:00:00.000Z');
    mocks.get.mockResolvedValueOnce({ id: 'ek:material:mat-1', value: item, version: 1 });

    await expect(new DexieEkMaterialStore().putBatch([item])).rejects.toThrow(/already exists/);
    expect(mocks.add).not.toHaveBeenCalled();
  });
});
