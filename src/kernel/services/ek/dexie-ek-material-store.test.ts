import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const rows = new Map<string, Record<string, unknown>>();
  let tail = Promise.resolve();
  return {
    rows,
    get: vi.fn(async (id: string) => rows.get(id)),
    add: vi.fn(async (row: Record<string, unknown>) => {
      if (rows.has(String(row.id))) throw new Error('duplicate key');
      rows.set(String(row.id), structuredClone(row));
    }),
    toArray: vi.fn(async () => [...rows.values()].map((row) => structuredClone(row))),
    transaction: vi.fn(async (_mode: string, _table: unknown, callback: () => Promise<unknown>) => {
      const previous = tail;
      let release!: () => void;
      tail = new Promise<void>((resolve) => { release = resolve; });
      await previous;
      try { return await callback(); } finally { release(); }
    }),
  };
});

vi.mock('../database-service', () => ({
  getDexieDb: () => ({
    keyValue: { get: mocks.get, add: mocks.add, toArray: mocks.toArray },
    transaction: mocks.transaction,
  }),
}));

import { DexieEkMaterialStore } from './dexie-ek-material-store';
import type { EnrichmentMaterial } from '../../contracts/ek';

function material(id: string): EnrichmentMaterial {
  return {
    materialId: id, sourceId: 'publisher:1', url: 'https://example.org/article',
    title: 'Evidence', excerpt: 'Verifiable source material.', domain: 'example.org',
    category: 'primary_evidence', trustScore: 0,
    trustDossier: { sourceId: 'publisher:1', domain: 'example.org', trustScore: 0,
      isPrimarySource: false, assessmentStatus: 'unassessed',
      verifiedAt: '2026-12-21T00:00:00.000Z', notes: 'Not assessed.' },
    provenance: { corpusId: 'c1', corpusSnapshotId: 's1', analysisId: 'a1',
      gapId: 'g1', query: 'evidence', materialId: id },
    fetchedAt: '2026-12-21T00:00:00.000Z',
  };
}

describe('DexieEkMaterialStore', () => {
  beforeEach(() => { mocks.rows.clear(); vi.clearAllMocks(); });

  it('appends and retrieves immutable provenance-linked materials', async () => {
    const store = new DexieEkMaterialStore();
    const item = material('m1');
    await store.appendMany([item]);
    expect(await store.get('m1')).toEqual(item);
    expect(await store.listByGap('a1', 'g1')).toEqual([item]);
    expect(mocks.rows.get('ek:material:m1')?.version).toBe(1);
  });

  it('rejects duplicate material IDs and never overwrites existing records', async () => {
    const store = new DexieEkMaterialStore();
    const item = material('m1');
    await store.appendMany([item]);
    await expect(store.appendMany([item])).rejects.toThrow('immutable');
    expect(await store.get('m1')).toEqual(item);
    expect(mocks.rows.get('ek:material:m1')?.version).toBe(1);
  });

  it('validates the provenance and trust dossier at the storage boundary', async () => {
    const store = new DexieEkMaterialStore();
    const broken = { ...material('m2'), provenance: { ...material('m2').provenance, materialId: 'other' } };
    await expect(store.appendMany([broken])).rejects.toThrow('corrupted or incompatible');
    expect(mocks.rows.size).toBe(0);
  });

  it('does not partially append a batch when a later ID already exists', async () => {
    const store = new DexieEkMaterialStore();
    await store.appendMany([material('existing')]);
    await expect(store.appendMany([material('new'), material('existing')])).rejects.toThrow('immutable');
    expect(await store.get('new')).toBeNull();
    expect(mocks.rows.size).toBe(1);
  });
});
