import { EkRetrievalPanel } from './EkRetrievalPanel';
import React, { useCallback, useEffect, useState } from 'react';
import { ekMaterialStore } from '../../kernel/instances';
import type { EnrichmentMaterial } from '../../kernel/contracts/ek';

const card: React.CSSProperties = {
  border: '1px solid var(--border-default)', borderRadius: 10, padding: 14,
  background: 'var(--surface)', color: 'var(--text-main)',
};
const muted: React.CSSProperties = { color: 'var(--text-muted)', fontSize: 13 };

const EnrichedKnowledgePanel: React.FC = () => {
  const [materials, setMaterials] = useState<EnrichmentMaterial[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const records = await ekMaterialStore.list();
      setMaterials(records);
      setSelectedId((current) => records.some((item) => item.materialId === current)
        ? current : records[0]?.materialId ?? '');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const selected = materials.find((item) => item.materialId === selectedId) ?? null;

  return (
    <main style={{ maxWidth: 1120, margin: '0 auto', padding: 24, color: 'var(--text-main)' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Enriched Knowledge</h1>
          <p style={{ ...muted, marginTop: 6 }}>Review retrieved evidence, source trust and immutable KGD provenance.</p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading}
          style={{ border: '1px solid var(--border-default)', borderRadius: 8, padding: '8px 12px', background: 'var(--surface)', color: 'var(--text-main)', cursor: 'pointer' }}>
          Refresh materials
        </button>
      </header>

      <div style={{ marginTop: 16 }}><EkRetrievalPanel onComplete={() => void refresh()} /></div>
      <section style={{ ...card, marginTop: 16 }}>
        <strong>Retrieval boundary</strong>
        <p style={{ ...muted, marginBottom: 0 }}>
          Search uses an enabled research adapter after explicit approval. Only search-result snippets are stored;
          full-page fetching and independent trust assessment are not enabled. Retrieval does not resolve a gap.
        </p>
      </section>

      {error && <div role="alert" style={{ ...card, marginTop: 12, borderColor: 'var(--danger, #dc2626)' }}>{error}</div>}
      {loading ? <p style={muted}>Loading persisted evidence…</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 16, marginTop: 16 }}>
          <section style={card} aria-label="Persisted enrichment materials">
            <strong>Materials · {materials.length}</strong>
            {materials.length === 0 ? <p style={muted}>No enrichment materials have been persisted yet.</p> : materials.map((item) => (
              <button key={item.materialId} type="button" onClick={() => setSelectedId(item.materialId)}
                aria-pressed={selectedId === item.materialId}
                style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 8, padding: 10, borderRadius: 8,
                  border: selectedId === item.materialId ? '1px solid var(--accent)' : '1px solid var(--border-default)',
                  background: selectedId === item.materialId ? 'var(--surface-alt)' : 'transparent',
                  color: 'var(--text-main)', cursor: 'pointer' }}>
                <strong style={{ display: 'block', fontSize: 13 }}>{item.title || item.domain}</strong>
                <span style={muted}>{item.category} · {item.trustDossier ? `trust ${item.trustScore.toFixed(2)}` : 'trust not assessed'}</span>
              </button>
            ))}
          </section>
          <section style={card} aria-label="Enrichment material details">
            {!selected ? <p style={muted}>Select a stored material to inspect its evidence and provenance.</p> : (
              <>
                <h2 style={{ marginTop: 0, fontSize: 18 }}>{selected.title}</h2>
                <p style={muted}>{selected.domain} · {selected.category} · fetched {selected.fetchedAt}</p>
                <p>{selected.excerpt || 'No excerpt stored.'}</p>
                <p><strong>Source:</strong> <a href={selected.url} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }}>{selected.url}</a></p>
                <h3 style={{ fontSize: 14 }}>Provenance</h3>
                <dl style={{ display: 'grid', gridTemplateColumns: 'max-content minmax(0,1fr)', gap: '6px 12px', fontSize: 13 }}>
                  <dt>Corpus</dt><dd style={{ margin: 0 }}>{selected.provenance.corpusId}</dd>
                  <dt>Gap</dt><dd style={{ margin: 0 }}>{selected.provenance.gapId}</dd>
                  <dt>Query</dt><dd style={{ margin: 0 }}>{selected.provenance.query}</dd>
                  <dt>Material ID</dt><dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{selected.materialId}</dd>
                  <dt>Trust score</dt><dd style={{ margin: 0 }}>{selected.trustDossier ? selected.trustScore.toFixed(2) : 'Not assessed (default score)'}</dd>
                  <dt>Primary source</dt><dd style={{ margin: 0 }}>{selected.trustDossier ? (selected.trustDossier.isPrimarySource ? 'Yes' : 'No') : 'Not assessed'}</dd>
                </dl>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
};

export default EnrichedKnowledgePanel;
