import React, { useEffect, useRef, useState } from 'react';
import { ekWorkflow, ekMaterialStore, kgdService } from '../../kernel/instances';
import type { KgdAnalysisRecord } from '../../kernel/contracts/kgd';
import type { EnrichmentMaterial, EnrichmentCategory } from '../../kernel/contracts/ek';
import type { SourceType } from '../../kernel/contracts/research-engine';
import { SourceAdapterRegistry } from '../../kernel/services/research-adapters/source-adapter-registry';
import { createEkSnippetSource } from '../../kernel/services/ek/ek-snippet-source';

const categories: EnrichmentCategory[] = ['primary_evidence','counter_evidence','methodological','quantitative','contextual'];
const sources: SourceType[] = ['openalex','pubmed','arxiv','crossref'];
const field: React.CSSProperties = { background: 'var(--surface)', color: 'var(--text-main)', border: '1px solid var(--border-default)', borderRadius: 8, padding: 8, maxWidth: '100%' };
const button: React.CSSProperties = { ...field, cursor: 'pointer' };

export function EkRetrievalPanel({ onComplete }: { onComplete: () => void }) {
  const [analyses, setAnalyses] = useState<KgdAnalysisRecord[]>([]);
  const [analysisId, setAnalysisId] = useState('');
  const [gapId, setGapId] = useState('');
  const [category, setCategory] = useState<EnrichmentCategory>('primary_evidence');
  const [source, setSource] = useState<SourceType>('openalex');
  const [materials, setMaterials] = useState<EnrichmentMaterial[]>([]);
  const [materialError, setMaterialError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    let live = true;
    kgdService.listAnalyses().then(rows => { if (live) setAnalyses(rows); })
      .catch(e => { if (live) setError(String(e)); });
    return () => { live = false; controller.current?.abort(); };
  }, []);
  useEffect(() => {
    let live = true;
    setMaterials([]); setMaterialError('');
    const corpusId = analyses.find(a => a.analysisId === analysisId)?.corpus.corpusId;
    if (gapId && corpusId) {
      ekMaterialStore.list(corpusId, gapId).then(rows => { if (live) setMaterials(rows); })
        .catch(e => { if (live) setMaterialError(String(e)); });
    }
    return () => { live = false; };
  }, [analysisId, analyses, gapId, message]);
  const analysis = analyses.find(a => a.analysisId === analysisId);
  const gaps = analysis?.gaps.filter(g => g.status === 'open' || g.status === 'queued_for_enrichment') ?? [];
  const gap = gaps.find(g => g.gapId === gapId);
  const run = async () => {
    if (!gap || !analysis || controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setError(''); setMessage('');
    try {
      const registry = new SourceAdapterRegistry();
      const result = await ekWorkflow.run({ analysisId, gapId, category, signal: abort.signal }, {
        source: createEkSnippetSource(registry, source),
        approval: { approveQuery: async request => !abort.signal.aborted && request.gapId === gapId && request.query === gap.suggestedQuery && request.category === category },
      });
      setMessage(result.approved ? `Saved ${result.materials.length} source snippets. Gap status unchanged.` : 'Search not approved.');
      if (result.approved) onComplete();
    } catch (e) {
      setError(abort.signal.aborted ? 'Search cancelled.' : e instanceof Error ? e.message : String(e));
    } finally { controller.current = null; setBusy(false); }
  };
  return <section style={{ border: '1px solid var(--border-default)', borderRadius: 10, padding: 14, background: 'var(--surface)', display: 'grid', gap: 10 }}>
    <strong>Retrieve evidence from a KGD gap</strong>
    <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13 }}>Search returns source metadata and snippets only, not full pages. No automatic trust verification; default score 0.5 is unassessed. Search sends the displayed query to the selected provider.</p>
    <label>Analysis <select style={field} value={analysisId} disabled={busy} onChange={e => { setAnalysisId(e.target.value); setGapId(''); setMessage(''); }}>
      <option value="">Select saved analysis</option>
      {analyses.map(a => <option key={a.analysisId} value={a.analysisId}>{a.analysisId} · {a.createdAt}</option>)}
    </select></label>
    <label>Gap <select style={field} value={gapId} disabled={busy || !analysis} onChange={e => { setGapId(e.target.value); setMessage(''); }}>
      <option value="">Select open or queued gap</option>
      {gaps.map(g => <option key={g.gapId} value={g.gapId}>{g.topicId} / {g.dimension} · {g.kind}</option>)}
    </select></label>
    <label>Evidence category <select style={field} value={category} disabled={busy} onChange={e => setCategory(e.target.value as EnrichmentCategory)}>
      {categories.map(c => <option key={c} value={c}>{c}</option>)}
    </select></label>
    <label>Search provider <select style={field} value={source} disabled={busy} onChange={e => setSource(e.target.value as SourceType)}>
      {sources.map(s => <option key={s} value={s}>{s}</option>)}
    </select></label>
    {gap && <div style={{ background: 'var(--surface-alt)', padding: 10, borderRadius: 8, overflowWrap: 'anywhere' }}><b>Query to send</b><p>{gap.suggestedQuery}</p><small>{gap.reason}</small></div>}
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <button type="button" style={button} disabled={!gap || busy} onClick={() => void run()}>Approve query and search</button>
      {busy && <button type="button" style={button} onClick={() => controller.current?.abort()}>Cancel</button>}
    </div>
    {message && <p role="status">{message}</p>}
    {materialError && <p role="alert">{materialError}</p>}
    {materials.length > 0 && <details><summary>Saved evidence ({materials.length})</summary>
      {materials.map(m => <article key={m.materialId} style={{ borderTop: "1px solid var(--border-default)", padding: 8, overflowWrap: "anywhere" }}>
        <strong>{m.title}</strong><p>{m.excerpt}</p><small>{m.domain} · {m.category} · {m.fetchedAt} · {m.trustDossier ? "Trust dossier available" : "Trust unassessed"}</small>
      </article>)}
    </details>}
    {error && <p role="alert" style={{ color: 'var(--danger, #b91c1c)' }}>{error}</p>}
  </section>;
}
