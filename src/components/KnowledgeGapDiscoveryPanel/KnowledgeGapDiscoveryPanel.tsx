import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { kgdPipeline, kgdService, wikiBrainService } from '../../kernel/instances';
import { useKeyStore } from '../../stores/useKeyStore';
import type { KgdAnalysisRecord, KgdSourceDocument } from '../../kernel/contracts/kgd';
import type { TWikiPage, TWikiSource } from '../../kernel/contracts/wiki-brain';

type CorpusItem = { source: KgdSourceDocument; title: string; kind: 'page' | 'source' };
const inputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '9px 11px',
  border: '1px solid var(--border-default)', borderRadius: 8,
  background: 'var(--surface)', color: 'var(--text-primary)',
};
const buttonStyle: React.CSSProperties = {
  border: '1px solid var(--border-default)', borderRadius: 8, padding: '8px 12px',
  background: 'var(--surface)', color: 'var(--text-primary)', cursor: 'pointer', fontWeight: 600,
};
const cardStyle: React.CSSProperties = {
  border: '1px solid var(--border-default)', borderRadius: 10, padding: 14, background: 'var(--surface)',
};
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error);
const splitList = (value: string) => [...new Set(value.split(/[\n,;]+/).map((v) => v.trim()).filter(Boolean))];

async function snapshotId(items: readonly CorpusItem[]): Promise<string> {
  const entries = await Promise.all(items.map(async ({ source }) => {
    const sourceBytes = new TextEncoder().encode(source.text);
    const sourceDigest = await crypto.subtle.digest('SHA-256', sourceBytes);
    const sourceHash = [...new Uint8Array(sourceDigest)]
      .map((value) => value.toString(16).padStart(2, '0')).join('');
    return [source.sourceId, source.version ?? '', source.contentHash ?? '', sourceHash].join(':');
  }));
  const payload = entries.sort().join('|');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  const hash = [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('').slice(0, 16);
  return `wiki-snapshot-${hash}`;
}

function buildCorpusItems(pages: readonly TWikiPage[], sources: readonly TWikiSource[]): CorpusItem[] {
  return [
    ...pages.filter((page) => (page.rawMarkdown || page.body).trim()).map((page) => ({
      source: {
        sourceId: `page:${page.id}`,
        text: page.rawMarkdown || page.body,
        version: page.frontmatter.updatedAt,
        contentHash: page.sha256,
      },
      title: page.frontmatter.title,
      kind: 'page' as const,
    })),
    ...sources.filter((source) => source.contentText.trim()).map((source) => ({
      source: {
        sourceId: `source:${source.id}`,
        text: source.contentText,
        version: source.importedAt,
        contentHash: source.sha256,
      },
      title: source.title,
      kind: 'source' as const,
    })),
  ];
}

const KnowledgeGapDiscoveryPanel: React.FC = () => {
  const [items, setItems] = useState<CorpusItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [analyses, setAnalyses] = useState<KgdAnalysisRecord[]>([]);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState('');
  const [topicsText, setTopicsText] = useState('architecture, agents, memory, evaluation');
  const [dimensionsText, setDimensionsText] = useState('architecture, implementation, evidence, evaluation');
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const providerKeys = useKeyStore((state) => state.keys);
  const providersLoaded = useKeyStore((state) => state.isLoaded);

  const activeProviderKeys = useMemo(
    () => providerKeys.filter((key) => key.status === 'active' && key.key),
    [providerKeys],
  );
  const activeProviders = useMemo(
    () => [...new Set(activeProviderKeys.map((key) => key.provider))].sort(),
    [activeProviderKeys],
  );
  const availableModels = useMemo(
    () => [...new Set(activeProviderKeys.filter((key) => key.provider === provider).flatMap((key) => [
      ...(key.availableModels ?? []), ...(key.model ? [key.model] : []),
    ]))].sort(),
    [activeProviderKeys, provider],
  );
  const selectedAnalysis = analyses.find((item) => item.analysisId === selectedAnalysisId) ?? null;
  const selectedItems = useMemo(() => items.filter((item) => selectedIds.includes(item.source.sourceId)), [items, selectedIds]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const brain = wikiBrainService;
      const [pages, sources, records] = await Promise.all([
        brain.store.listPages({ limit: 10000 }),
        brain.store.listSources({ limit: 10000 }),
        kgdService.listAnalyses(),
      ]);
      const next = buildCorpusItems(pages, sources);
      setItems(next);
      setSelectedIds((current) => current.filter((id) => next.some((item) => item.source.sourceId === id)));
      setAnalyses(records);
      setSelectedAnalysisId((current) => records.some((item) => item.analysisId === current) ? current : (records[0]?.analysisId ?? ''));
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const runAnalysis = async () => {
    if (busy) return;
    const topics = splitList(topicsText);
    const dimensions = splitList(dimensionsText);
    if (!selectedItems.length || !topics.length || !dimensions.length || !provider.trim() || !model.trim()) {
      setError('Select at least one corpus item, enter topics and dimensions, and specify provider and exact model.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const now = new Date().toISOString();
      const corpus = {
        corpusId: 'wiki-brain',
        snapshotId: await snapshotId(selectedItems),
        sourceIds: selectedItems.map((item) => item.source.sourceId),
        documentCount: selectedItems.length,
        createdAt: now,
      };
      const result = await kgdPipeline.run({
        corpus,
        sources: selectedItems.map((item) => item.source),
        topicIds: topics,
        dimensions,
        provider: provider.trim(),
        model: model.trim(),
      });
      // The analysis is already persisted. Keep it visible even if a subsequent history refresh fails.
      setAnalyses((current) => [
        result.analysis,
        ...current.filter((item) => item.analysisId !== result.analysis.analysisId),
      ]);
      setSelectedAnalysisId(result.analysis.analysisId);
      await refresh();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const updateGap = async (gapId: string, status: KgdAnalysisRecord['gaps'][number]['status']) => {
    if (!selectedAnalysis) return;
    setBusy(true);
    setError('');
    try {
      const updated = await kgdService.updateGapStatus(selectedAnalysis.analysisId, gapId, status);
      // Reflect the committed status immediately; a failed refresh must not hide the successful write.
      setAnalyses((current) => current.map((item) =>
        item.analysisId === updated.analysisId ? updated : item,
      ));
      setSelectedAnalysisId(updated.analysisId);
      await refresh();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const toggleSource = (id: string) => setSelectedIds((current) =>
    current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
  );

  return (
    <div style={{ maxWidth: 1320, margin: '0 auto', padding: 20, display: 'grid', gap: 14, color: 'var(--text-primary)' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 21 }}>Knowledge Gap Discovery</h2>
          <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)', fontSize: 13 }}>
            Diagnose evidence coverage in a fixed Wiki-Brain corpus snapshot.
          </p>
        </div>
        <button type="button" style={buttonStyle} onClick={() => void refresh()} disabled={loading || busy}>Refresh corpus</button>
      </header>

      {error && <div role="alert" style={{ color: 'var(--error, #ef4444)' }}>{error}</div>}
      {loading ? <p>Loading Wiki-Brain corpus and KGD history…</p> : (
        <>
          <section style={cardStyle}>
            <h3 style={{ margin: '0 0 10px' }}>1. Corpus snapshot</h3>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', color: 'var(--text-secondary)', fontSize: 12, marginBottom: 10 }}>
              <span>Available items: <b>{items.length}</b></span>
              <span>Selected: <b>{selectedItems.length}</b></span>
              <span>Pages: <b>{items.filter((item) => item.kind === 'page').length}</b></span>
              <span>Imported sources: <b>{items.filter((item) => item.kind === 'source').length}</b></span>
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
              <button type="button" style={buttonStyle} onClick={() => setSelectedIds(items.map((item) => item.source.sourceId))}>Select all</button>
              <button type="button" style={buttonStyle} onClick={() => setSelectedIds([])}>Clear selection</button>
            </div>
            <div style={{ maxHeight: 220, overflow: 'auto', display: 'grid', gap: 5 }}>
              {items.map((item) => (
                <label key={item.source.sourceId} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '5px 7px', borderRadius: 6, background: selectedIds.includes(item.source.sourceId) ? 'var(--surface-hover)' : 'transparent' }}>
                  <input type="checkbox" checked={selectedIds.includes(item.source.sourceId)} onChange={() => toggleSource(item.source.sourceId)} />
                  <span style={{ fontSize: 13 }}>{item.title}</span>
                  <small style={{ marginLeft: 'auto', color: 'var(--text-secondary)' }}>{item.kind}</small>
                </label>
              ))}
              {!items.length && <p style={{ color: 'var(--text-secondary)' }}>Wiki-Brain contains no readable pages or imported sources yet.</p>}
            </div>
          </section>

          <section style={cardStyle}>
            <h3 style={{ margin: '0 0 10px' }}>2. Analysis configuration</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 10 }}>
              <label style={{ display: 'grid', gap: 5, fontSize: 13 }}>Topics (comma or newline separated)
                <textarea value={topicsText} onChange={(event) => setTopicsText(event.target.value)} rows={3} style={inputStyle} />
              </label>
              <label style={{ display: 'grid', gap: 5, fontSize: 13 }}>Coverage dimensions
                <textarea value={dimensionsText} onChange={(event) => setDimensionsText(event.target.value)} rows={3} style={inputStyle} />
              </label>
              <label style={{ display: 'grid', gap: 5, fontSize: 13 }}>Provider
                <select value={provider} onChange={(event) => { setProvider(event.target.value); setModel(''); }} style={inputStyle}>
                  <option value="">Select active provider</option>
                  {activeProviders.map((id) => <option key={id} value={id}>{id}</option>)}
                </select>
              </label>
              <label style={{ display: 'grid', gap: 5, fontSize: 13 }}>Exact model ID
                <input value={model} onChange={(event) => setModel(event.target.value)} list="kgd-models" placeholder="Choose or enter exact model ID" style={inputStyle} />
                <datalist id="kgd-models">{availableModels.map((id) => <option key={id} value={id} />)}</datalist>
                <small style={{ color: 'var(--text-secondary)' }}>{availableModels.length} model(s) available from active keys; custom IDs are also accepted.</small>
              </label>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
              {providersLoaded ? (activeProviders.length ? 'KGD uses only the provider and model entered here; it does not silently select a fallback.' : 'No active provider keys are loaded. Add or activate a provider key in Provider Manager.') : 'Loading configured provider keys…'}
            </p>
            <button type="button" disabled={busy || loading || !selectedItems.length} onClick={() => void runAnalysis()} style={{ ...buttonStyle, opacity: busy ? 0.6 : 1 }}>
              {busy ? 'Analysis running…' : 'Run Knowledge Gap Analysis'}
            </button>
          </section>

          <section style={cardStyle}>
            <h3 style={{ margin: '0 0 10px' }}>3. Analysis history</h3>
            <select aria-label="Select KGD analysis" value={selectedAnalysisId} onChange={(event) => setSelectedAnalysisId(event.target.value)} style={{ ...inputStyle, maxWidth: 520 }}>
              <option value="">Select analysis</option>
              {analyses.map((analysis) => <option key={analysis.analysisId} value={analysis.analysisId}>{analysis.analysisId} · {new Date(analysis.createdAt).toLocaleString()}</option>)}
            </select>
            {!selectedAnalysis ? <p style={{ color: 'var(--text-secondary)' }}>No saved analysis selected.</p> : (
              <div style={{ display: 'grid', gap: 12, marginTop: 12 }}>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 12, color: 'var(--text-secondary)' }}>
                  <span>Snapshot: <b>{selectedAnalysis.corpus.snapshotId}</b></span>
                  <span>Documents: <b>{selectedAnalysis.corpus.documentCount}</b></span>
                  <span>Claims: <b>{selectedAnalysis.evidence?.claims.claims.length ?? 0}</b></span>
                  <span>Cross-checks: <b>{selectedAnalysis.evidence?.crossCheck.assessments.length ?? 0}</b></span>
                </div>
                <h4 style={{ margin: 0 }}>Coverage Map</h4>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead><tr><th style={{ textAlign: 'left', padding: 8 }}>Topic / dimension</th>{selectedAnalysis.coverageMap.dimensions.map((dimension) => <th key={dimension} style={{ padding: 8 }}>{dimension}</th>)}</tr></thead>
                    <tbody>{selectedAnalysis.topicIds.map((topicId) => <tr key={topicId}>
                      <th style={{ textAlign: 'left', padding: 8 }}>{topicId}</th>
                      {selectedAnalysis.coverageMap.dimensions.map((dimension) => {
                        const cell = selectedAnalysis.coverageMap.cells.find((value) => value.topicId === topicId && value.dimension === dimension);
                        const tone = cell?.status === 'covered' ? '#15803d' : cell?.status === 'contradictory' ? '#b45309' : cell?.status === 'thin' ? '#a16207' : 'var(--surface-hover)';
                        return <td key={dimension} title={cell ? `${cell.status}; ${cell.claimCount} claims; ${cell.uniqueSourceCount} sources` : 'No data'} style={{ padding: 8, textAlign: 'center', background: tone, color: cell?.status === 'missing' ? 'var(--text-secondary)' : '#fff', border: '2px solid var(--surface)' }}>
                          {cell?.status ?? '—'}<br />{cell?.claimCount ?? 0} claims
                        </td>;
                      })}
                    </tr>)}</tbody>
                  </table>
                </div>
                <h4 style={{ margin: '6px 0 0' }}>Knowledge gaps</h4>
                <div style={{ display: 'grid', gap: 8 }}>
                  {selectedAnalysis.gaps.map((gap) => (
                    <article key={gap.gapId} style={{ border: '1px solid var(--border-default)', borderRadius: 8, padding: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <b>{gap.topicId} / {gap.dimension}</b>
                        <span>{gap.kind} · {gap.severity} · {gap.status}</span>
                      </div>
                      <p style={{ margin: '6px 0', fontSize: 13 }}>{gap.reason}</p>
                      <small style={{ color: 'var(--text-secondary)' }}>Suggested query: {gap.suggestedQuery}</small>
                      <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                        {(['queued_for_enrichment', 'resolved', 'dismissed', 'open'] as const).map((status) => (
                          <button key={status} type="button" disabled={busy || gap.status === status} onClick={() => void updateGap(gap.gapId, status)} style={buttonStyle}>{status}</button>
                        ))}
                      </div>
                    </article>
                  ))}
                  {!selectedAnalysis.gaps.length && <p style={{ color: 'var(--text-secondary)' }}>No gaps detected for this analysis.</p>}
                </div>
                <h4 style={{ margin: '6px 0 0' }}>Evidence and cross-check assessments</h4>
                <div style={{ display: 'grid', gap: 8 }}>
                  {(selectedAnalysis.evidence?.claims.claims ?? []).map((claim) => (
                    <article key={claim.claimId} style={{ padding: 10, borderRadius: 8, background: 'var(--surface-hover)' }}>
                      <b>{claim.category} · {claim.topicId} / {claim.dimension}</b>
                      <p style={{ margin: '5px 0', fontSize: 13 }}>{claim.text}</p>
                      <blockquote style={{ margin: 0, paddingLeft: 10, borderLeft: '2px solid var(--border-default)', fontSize: 12 }}>{claim.evidence.quote}</blockquote>
                      <small style={{ color: 'var(--text-secondary)' }}>{claim.sourceId} · offsets {claim.evidence.startOffset}–{claim.evidence.endOffset} · confidence {claim.confidence.toFixed(2)}</small>
                    </article>
                  ))}
                  {(selectedAnalysis.evidence?.crossCheck.assessments ?? []).map((assessment) => (
                    <article key={assessment.assessmentId} style={{ padding: 10, border: '1px solid var(--border-default)', borderRadius: 8 }}>
                      <b>{assessment.relation}</b> · {assessment.leftClaimId} ↔ {assessment.rightClaimId}
                      <p style={{ margin: '5px 0', fontSize: 13 }}>{assessment.rationale}</p>
                      <small style={{ color: 'var(--text-secondary)' }}>Confidence {assessment.confidence.toFixed(2)} · {assessment.provider}/{assessment.model}</small>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};

export default KnowledgeGapDiscoveryPanel;
