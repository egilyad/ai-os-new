import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Play, Plus, RotateCcw, Square } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import { tokens } from '../../styles/tokens';
import {
    adapterRegistry,
    eventBus,
    keyService,
    stochasticSearchService,
    stochasticSearchAnalysisService,
    EVENTS,
} from '../../kernel/instances';
import type {
    StochasticResearchConfig,
    StochasticResearchRecord,
    StochasticRunRecord,
} from '../../kernel/contracts/stochastic-search';
import type { StochasticFindingRecord } from '../../kernel/contracts/stochastic-search';
import type {
    StochasticAnalysisConfigRecord,
    StochasticClusterRecord,
    StochasticContradictionRecord,
    StochasticMergeGroupRecord,
    StochasticSimilarityPairRecord,
    StochasticSynthesisRecord,
} from '../../kernel/contracts/stochastic-search-analysis';
import { downloadFile } from '../../utils/chat-export';
import {
    renderRawResearchMarkdown,
    renderResearchResultMarkdown,
    saveMarkdownFile,
} from '../../utils/stochastic-search-export';

const fieldStyle: React.CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    padding: '0.6rem 0.7rem',
    background: tokens.surface,
    border: `1px solid ${tokens.borderDefault}`,
    borderRadius: 8,
    color: tokens.slate[100],
};
const buttonStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    padding: '0.55rem 0.85rem',
    border: `1px solid ${tokens.borderDefault}`,
    borderRadius: 8,
    background: tokens.surfaceAlt,
    color: tokens.slate[100],
    cursor: 'pointer',
};

const StochasticSearchPanel: React.FC = () => {
    const { t } = useTranslation();
    const [researches, setResearches] = useState<StochasticResearchRecord[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [runs, setRuns] = useState<StochasticRunRecord[]>([]);
    const [findings, setFindings] = useState<StochasticFindingRecord[]>([]);
    const [analysisVersion, setAnalysisVersion] = useState(1);
    const [analysisConfig, setAnalysisConfig] = useState<
        StochasticAnalysisConfigRecord | undefined
    >();
    const [similarityPairs, setSimilarityPairs] = useState<StochasticSimilarityPairRecord[]>([]);
    const [mergeGroups, setMergeGroups] = useState<StochasticMergeGroupRecord[]>([]);
    const [contradictions, setContradictions] = useState<StochasticContradictionRecord[]>([]);
    const [clusters, setClusters] = useState<StochasticClusterRecord[]>([]);
    const [syntheses, setSyntheses] = useState<StochasticSynthesisRecord[]>([]);
    const [tauMid, setTauMid] = useState(0.8);
    const [tauHigh, setTauHigh] = useState(0.92);
    const [providers] = useState<string[]>(() =>
        [
            ...new Set(
                keyService
                    .getKeys()
                    .filter((key) => key.status === 'active' && key.key)
                    .map((key) => key.provider),
            ),
        ].sort(),
    );
    const [provider, setProvider] = useState(() => providers[0] ?? '');
    const [model, setModel] = useState('');
    const [models, setModels] = useState<string[]>([]);
    const [question, setQuestion] = useState('');
    const [title, setTitle] = useState('');
    const [runCount, setRunCount] = useState(10);
    const [concurrency, setConcurrency] = useState(3);
    const [temperature, setTemperature] = useState(1);
    const [topP, setTopP] = useState(0.95);
    const [requestsPerMinute, setRequestsPerMinute] = useState(60);
    const [tokensPerMinute, setTokensPerMinute] = useState(60000);
    const [inputPricePerMillion, setInputPricePerMillion] = useState(0);
    const [outputPricePerMillion, setOutputPricePerMillion] = useState(0);
    const [maxTokens, setMaxTokens] = useState(2048);
    const [loadingModels, setLoadingModels] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const selected = useMemo(
        () => researches.find((item) => item.id === selectedId),
        [researches, selectedId],
    );
    const similarityHistogram = useMemo(() => {
        const bins = Array.from({ length: 10 }, () => 0);
        for (const pair of similarityPairs)
            bins[Math.min(9, Math.max(0, Math.floor(pair.cosine * 10)))]!++;
        const max = Math.max(1, ...bins);
        return bins.map((count, bin) => ({ count, bin, height: Math.max(4, (count / max) * 45) }));
    }, [similarityPairs]);

    const refresh = useCallback(
        async (researchId = selectedId, version = analysisVersion) => {
            try {
                const items = await stochasticSearchService.listResearches();
                setResearches(items);
                const targetId = researchId ?? items[0]?.id ?? null;
                if (targetId && !researchId) setSelectedId(targetId);
                setRuns(targetId ? await stochasticSearchService.getRuns(targetId) : []);
                setFindings(
                    targetId ? await stochasticSearchService.getFindings(targetId, version) : [],
                );
                if (targetId) {
                    const analysis = await stochasticSearchAnalysisService.getSnapshot(
                        targetId,
                        version,
                    );
                    setAnalysisConfig(analysis.config);
                    setSimilarityPairs(analysis.similarityPairs);
                    setMergeGroups(analysis.mergeGroups);
                    setContradictions(analysis.contradictions);
                    setClusters(analysis.clusters);
                    setSyntheses(analysis.syntheses);
                    if (analysis.config) {
                        setTauMid(analysis.config.tauMid);
                        setTauHigh(analysis.config.tauHigh);
                    }
                } else {
                    setAnalysisConfig(undefined);
                    setSimilarityPairs([]);
                    setMergeGroups([]);
                    setContradictions([]);
                    setClusters([]);
                    setSyntheses([]);
                }
            } catch (cause) {
                setError(cause instanceof Error ? cause.message : String(cause));
            }
        },
        [selectedId, analysisVersion],
    );

    useEffect(() => {
        const initialRefresh = setTimeout(() => {
            void refresh();
        }, 0);
        const unsubscribe = eventBus.on(EVENTS.STOCHASTIC_SEARCH_UPDATED, () => {
            if (refreshTimer.current) clearTimeout(refreshTimer.current);
            refreshTimer.current = setTimeout(() => {
                void refresh();
            }, 120);
        });
        return () => {
            clearTimeout(initialRefresh);
            unsubscribe();
            if (refreshTimer.current) clearTimeout(refreshTimer.current);
        };
    }, [refresh]);

    useEffect(() => {
        let cancelled = false;
        const loadModels = async () => {
            if (!provider) {
                setModels([]);
                setModel('');
                return;
            }
            setLoadingModels(true);
            setError('');
            try {
                const keys = keyService
                    .getKeys()
                    .filter(
                        (key) => key.provider === provider && key.status === 'active' && key.key,
                    );
                let available = [...new Set(keys.flatMap((key) => key.availableModels ?? []))];
                if (!available.length && keys[0]) {
                    const adapter = adapterRegistry.getAdapter(provider);
                    if (adapter) {
                        try {
                            available = await adapter.getAvailableModels(keys[0].key);
                        } catch {
                            /* Fall back to models already recorded on the provider key. */
                        }
                    }
                }
                if (!available.length)
                    available = [
                        ...new Set(
                            keys.flatMap((key) =>
                                [key.model, key.stats.lastModel].filter((value): value is string =>
                                    Boolean(value),
                                ),
                            ),
                        ),
                    ];
                if (!cancelled) {
                    const result = available.filter(Boolean).sort();
                    setModels(result);
                    setModel((current) => (result.includes(current) ? current : (result[0] ?? '')));
                }
            } catch (cause) {
                if (!cancelled) {
                    setModels([]);
                    setModel('');
                    setError(cause instanceof Error ? cause.message : String(cause));
                }
            } finally {
                if (!cancelled) setLoadingModels(false);
            }
        };
        void loadModels();
        return () => {
            cancelled = true;
        };
    }, [provider]);

    const startResearch = async (id: string) => {
        setBusy(true);
        setError('');
        try {
            await stochasticSearchService.runResearch(id);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
            await refresh(id);
        }
    };

    const handleCreate = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
            const config: StochasticResearchConfig = {
                title,
                question,
                provider,
                model,
                runCount,
                concurrency,
                temperature,
                topP,
                maxTokens,
                requestsPerMinute,
                tokensPerMinute,
                inputPricePerMillion,
                outputPricePerMillion,
                pricingUpdatedAt: Date.now(),
            };
            const created = await stochasticSearchService.createResearch(config);
            setSelectedId(created.id);
            setQuestion('');
            setTitle('');
            await refresh(created.id);
            await startResearch(created.id);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
        }
    };

    const handleResume = async () => {
        if (!selected) return;
        setBusy(true);
        setError('');
        try {
            if (selected.status === 'created')
                await stochasticSearchService.runResearch(selected.id);
            else await stochasticSearchService.resumeResearch(selected.id);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
            await refresh(selected.id);
        }
    };
    const handleStop = async () => {
        if (!selected) return;
        setBusy(true);
        try {
            await stochasticSearchService.stopResearch(selected.id);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
            await refresh(selected.id);
        }
    };
    const handleExport = async () => {
        if (!selected) return;
        const latestRuns = await stochasticSearchService.getRuns(selected.id);
        downloadFile(
            renderRawResearchMarkdown(selected, latestRuns),
            `${selected.title.replace(/[\\/:*?"<>|]/g, '-').slice(0, 80) || 'raw-research'}.md`,
            'text/markdown;charset=utf-8',
        );
    };
    const handleResultExport = async () => {
        if (!selected) return;
        setBusy(true);
        setError('');
        try {
            const [latestRuns, latestFindings, analysis] = await Promise.all([
                stochasticSearchService.getRuns(selected.id),
                stochasticSearchService.getFindings(selected.id, analysisVersion),
                stochasticSearchAnalysisService.getSnapshot(selected.id, analysisVersion),
            ]);
            const content = renderResearchResultMarkdown({
                research: selected,
                runs: latestRuns,
                findings: latestFindings,
                mergeGroups: analysis.mergeGroups,
                contradictions: analysis.contradictions,
                clusters: analysis.clusters,
                similarityPairs: analysis.similarityPairs,
                syntheses: analysis.syntheses,
            });
            const filename = `${selected.title.replace(/[\\/:*?"<>|]/g, '-').slice(0, 80) || 'research-result'}.md`;
            await saveMarkdownFile(content, filename);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
        }
    };

    const handleExtract = async () => {
        if (!selected) return;
        setBusy(true);
        setError('');
        try {
            await stochasticSearchService.extractFindings(selected.id);
            await refresh(selected.id);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
        }
    };

    const handleDeduplicate = async () => {
        if (!selected) return;
        setBusy(true);
        setError('');
        try {
            let version = analysisVersion;
            if (
                analysisConfig &&
                (tauMid !== analysisConfig.tauMid || tauHigh !== analysisConfig.tauHigh)
            ) {
                version = await stochasticSearchAnalysisService.createAnalysisVersion(
                    selected.id,
                    analysisVersion,
                    { tauMid, tauHigh },
                );
                setAnalysisVersion(version);
            }
            await stochasticSearchAnalysisService.analyzeDuplicates(selected.id, version, {
                tauMid,
                tauHigh,
            });
            await stochasticSearchAnalysisService.clusterFindings(selected.id, version);
            await refresh(selected.id, version);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
        }
    };
    const handleContradictions = async () => {
        if (!selected) return;
        setBusy(true);
        setError('');
        try {
            await stochasticSearchAnalysisService.detectContradictions(
                selected.id,
                analysisVersion,
            );
            await refresh(selected.id, analysisVersion);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
        }
    };
    const handleSynthesis = async () => {
        if (!selected) return;
        setBusy(true);
        setError('');
        try {
            await stochasticSearchAnalysisService.synthesize(selected.id, analysisVersion);
            await refresh(selected.id, analysisVersion);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
        }
    };
    const handleContradictionReview = async (
        id: string,
        status: 'confirmed_contradiction' | 'dismissed',
    ) => {
        await stochasticSearchAnalysisService.reviewContradiction(id, status);
        await refresh(selectedId ?? undefined, analysisVersion);
    };

    const completed = runs.filter((run) => run.status === 'completed').length;
    const failed = runs.filter((run) => run.status === 'failed').length;
    const finished = completed + failed;
    const estimatedInputTokens = Math.ceil(question.length / 4);
    const estimatedCost =
        (runCount *
            (estimatedInputTokens * inputPricePerMillion + maxTokens * outputPricePerMillion)) /
        1_000_000;
    const estimatedMinutes = Math.max(
        runCount / Math.max(1, requestsPerMinute),
        (runCount * (estimatedInputTokens + maxTokens)) / Math.max(1, tokensPerMinute),
    );
    return (
        <div
            style={{
                maxWidth: 1120,
                margin: '0 auto',
                padding: '1.25rem',
                color: 'var(--slate-200)',
            }}
        >
            <header style={{ marginBottom: 18 }}>
                <h1 style={{ margin: 0, fontSize: '1.35rem' }}>{t('stochastic_search.title')}</h1>
                <p style={{ color: 'var(--slate-400)', margin: '0.35rem 0 0' }}>
                    {t('stochastic_search.subtitle')}
                </p>
            </header>
            {error && (
                <div role="alert" style={{ marginBottom: 12, color: tokens.error }}>
                    {error}
                </div>
            )}
            <form
                onSubmit={(event) => void handleCreate(event)}
                style={{
                    display: 'grid',
                    gap: 12,
                    padding: 16,
                    border: `1px solid ${tokens.borderDefault}`,
                    borderRadius: 12,
                    marginBottom: 18,
                }}
            >
                <h2 style={{ margin: 0, fontSize: '1rem' }}>
                    {t('stochastic_search.new_research')}
                </h2>
                <label style={{ display: 'grid', gap: 5 }}>
                    {t('stochastic_search.question')}
                    <textarea
                        required
                        maxLength={4000}
                        rows={3}
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        style={fieldStyle}
                    />
                </label>
                <label style={{ display: 'grid', gap: 5 }}>
                    {t('stochastic_search.research_name')}
                    <input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder={t('stochastic_search.optional')}
                        style={fieldStyle}
                    />
                </label>
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))',
                        gap: 10,
                    }}
                >
                    <label style={{ display: 'grid', gap: 5 }}>
                        {t('stochastic_search.provider')}
                        <select
                            required
                            value={provider}
                            onChange={(e) => setProvider(e.target.value)}
                            style={fieldStyle}
                        >
                            {providers.map((item) => (
                                <option key={item} value={item}>
                                    {item}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        {t('stochastic_search.model')}
                        <select
                            required
                            value={model}
                            onChange={(e) => setModel(e.target.value)}
                            disabled={loadingModels || !models.length}
                            style={fieldStyle}
                        >
                            {models.map((item) => (
                                <option key={item} value={item}>
                                    {item}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        {t('stochastic_search.run_count')}
                        <input
                            type="number"
                            min={1}
                            max={500}
                            required
                            value={runCount}
                            onChange={(e) => setRunCount(Number(e.target.value))}
                            style={fieldStyle}
                        />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        {t('stochastic_search.concurrency')}
                        <input
                            type="number"
                            min={1}
                            max={10}
                            required
                            value={concurrency}
                            onChange={(e) => setConcurrency(Number(e.target.value))}
                            style={fieldStyle}
                        />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        {t('stochastic_search.temperature')}
                        <input
                            type="number"
                            min={0}
                            max={2}
                            step={0.1}
                            required
                            value={temperature}
                            onChange={(e) => setTemperature(Number(e.target.value))}
                            style={fieldStyle}
                        />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        {t('stochastic_search.top_p')}
                        <input
                            type="number"
                            min={0.01}
                            max={1}
                            step={0.01}
                            required
                            value={topP}
                            onChange={(e) => setTopP(Number(e.target.value))}
                            style={fieldStyle}
                        />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        {t('stochastic_search.max_tokens')}
                        <input
                            type="number"
                            min={1}
                            required
                            value={maxTokens}
                            onChange={(e) => setMaxTokens(Number(e.target.value))}
                            style={fieldStyle}
                        />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        {t('stochastic_search.rpm_limit')}
                        <input
                            type="number"
                            min={1}
                            required
                            value={requestsPerMinute}
                            onChange={(e) => setRequestsPerMinute(Number(e.target.value))}
                            style={fieldStyle}
                        />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        {t('stochastic_search.tpm_limit')}
                        <input
                            type="number"
                            min={1}
                            required
                            value={tokensPerMinute}
                            onChange={(e) => setTokensPerMinute(Number(e.target.value))}
                            style={fieldStyle}
                        />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        {t('stochastic_search.input_price')}
                        <input
                            type="number"
                            min={0}
                            step={0.01}
                            value={inputPricePerMillion}
                            onChange={(e) => setInputPricePerMillion(Number(e.target.value))}
                            style={fieldStyle}
                        />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        {t('stochastic_search.output_price')}
                        <input
                            type="number"
                            min={0}
                            step={0.01}
                            value={outputPricePerMillion}
                            onChange={(e) => setOutputPricePerMillion(Number(e.target.value))}
                            style={fieldStyle}
                        />
                    </label>
                </div>
                <small style={{ color: tokens.slate[500] }}>
                    {t('stochastic_search.sampling_note')}
                    {provider.toLowerCase() === 'anthropic'
                        ? ` ${t('stochastic_search.anthropic_sampling_note')}`
                        : ''}
                </small>
                <div role="status" style={{ color: tokens.slate[400] }}>
                    {t('stochastic_search.preflight', {
                        cost: estimatedCost.toFixed(4),
                        minutes: Math.ceil(estimatedMinutes),
                    })}
                </div>
                {runCount > 100 && (
                    <div role="status" style={{ color: tokens.warning }}>
                        {t('stochastic_search.large_run_warning')}
                    </div>
                )}
                {!providers.length && (
                    <div role="status" style={{ color: tokens.warning }}>
                        {t('stochastic_search.no_providers')}
                    </div>
                )}
                <div>
                    <button
                        type="submit"
                        disabled={
                            busy || !providers.length || !model || loadingModels || !question.trim()
                        }
                        style={{ ...buttonStyle, background: tokens.purpleMuted }}
                    >
                        <Plus size={16} /> {t('stochastic_search.start')}
                    </button>
                </div>
            </form>
            <section
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(220px,0.8fr) minmax(0,2fr)',
                    gap: 16,
                }}
            >
                <div>
                    <h2 style={{ fontSize: '1rem' }}>{t('stochastic_search.researches')}</h2>
                    {researches.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                                setAnalysisVersion(1);
                                setSelectedId(item.id);
                                void stochasticSearchService.getRuns(item.id).then(setRuns);
                            }}
                            aria-pressed={selectedId === item.id}
                            style={{
                                ...buttonStyle,
                                width: '100%',
                                justifyContent: 'space-between',
                                marginBottom: 7,
                                textAlign: 'left',
                                background:
                                    selectedId === item.id
                                        ? tokens.purpleMuted
                                        : buttonStyle.background,
                            }}
                        >
                            <span
                                style={{
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                }}
                            >
                                {item.title}
                            </span>
                            <small>{t(`stochastic_search.status.${item.status}`)}</small>
                        </button>
                    ))}
                    {!researches.length && (
                        <p style={{ color: 'var(--slate-500)' }}>
                            {t('stochastic_search.no_researches')}
                        </p>
                    )}
                </div>
                <div>
                    {selected ? (
                        <>
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'start',
                                    gap: 12,
                                    flexWrap: 'wrap',
                                }}
                            >
                                <div>
                                    <h2 style={{ fontSize: '1rem', margin: '0 0 6px' }}>
                                        {selected.title}
                                    </h2>
                                    <div style={{ color: 'var(--slate-400)', fontSize: '0.85rem' }}>
                                        {selected.provider} / {selected.model} ·{' '}
                                        {t(`stochastic_search.status.${selected.status}`)}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', gap: 7 }}>
                                    {['running', 'stopping'].includes(selected.status) &&
                                    stochasticSearchService.isResearchActive(selected.id) ? (
                                        <button
                                            type="button"
                                            onClick={() => void handleStop()}
                                            disabled={busy}
                                            style={buttonStyle}
                                        >
                                            <Square size={15} /> {t('stochastic_search.stop')}
                                        </button>
                                    ) : (
                                        selected.status !== 'completed' && (
                                            <button
                                                type="button"
                                                onClick={() => void handleResume()}
                                                disabled={busy}
                                                style={buttonStyle}
                                            >
                                                <Play size={15} />{' '}
                                                {selected.status === 'created' ? (
                                                    t('stochastic_search.run')
                                                ) : (
                                                    <>
                                                        <RotateCcw size={14} />{' '}
                                                        {t('stochastic_search.resume')}
                                                    </>
                                                )}
                                            </button>
                                        )
                                    )}
                                    {['running', 'stopping'].includes(selected.status) &&
                                        !stochasticSearchService.isResearchActive(selected.id) && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void stochasticSearchService
                                                        .stopResearch(selected.id)
                                                        .then(() => refresh(selected.id))
                                                }
                                                disabled={busy}
                                                style={buttonStyle}
                                            >
                                                <Square size={15} /> {t('stochastic_search.stop')}
                                            </button>
                                        )}
                                    <button
                                        type="button"
                                        onClick={() => void handleExport()}
                                        style={buttonStyle}
                                    >
                                        <Download size={15} /> raw_research.md
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => void handleResultExport()}
                                        disabled={busy}
                                        style={buttonStyle}
                                    >
                                        <Download size={15} /> research_result.md
                                    </button>
                                    {runs.some(
                                        (run) =>
                                            run.status === 'completed' &&
                                            run.extractionStatus !== 'completed',
                                    ) && (
                                        <button
                                            type="button"
                                            onClick={() => void handleExtract()}
                                            disabled={busy}
                                            style={buttonStyle}
                                        >
                                            {t('stochastic_search.extract_findings')}
                                        </button>
                                    )}
                                    {findings.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => void handleDeduplicate()}
                                            disabled={busy}
                                            style={buttonStyle}
                                        >
                                            {t('stochastic_search.deduplicate')}
                                        </button>
                                    )}
                                    {similarityPairs.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => void handleContradictions()}
                                            disabled={busy}
                                            style={buttonStyle}
                                        >
                                            {t('stochastic_search.detect_contradictions')}
                                        </button>
                                    )}
                                    {clusters.length > 0 &&
                                        !syntheses.some((item) => item.sectionId === 'final') && (
                                            <button
                                                type="button"
                                                onClick={() => void handleSynthesis()}
                                                disabled={busy}
                                                style={buttonStyle}
                                            >
                                                {t('stochastic_search.generate_synthesis')}
                                            </button>
                                        )}
                                </div>
                            </div>
                            <p style={{ whiteSpace: 'pre-wrap', color: tokens.slate[300] }}>
                                {selected.question}
                            </p>
                            <div
                                role="status"
                                style={{ margin: '12px 0', color: tokens.slate[400] }}
                            >
                                {t('stochastic_search.progress', {
                                    finished,
                                    total: runs.length,
                                    completed,
                                    failed,
                                })}
                                <div
                                    style={{
                                        height: 6,
                                        marginTop: 7,
                                        background: tokens.slate[700],
                                        borderRadius: 99,
                                        overflow: 'hidden',
                                    }}
                                >
                                    <div
                                        style={{
                                            height: '100%',
                                            width: `${runs.length ? (finished / runs.length) * 100 : 0}%`,
                                            background: tokens.purple,
                                            transition: 'width 150ms',
                                        }}
                                    />
                                </div>
                            </div>
                            <div style={{ display: 'grid', gap: 8 }}>
                                {runs.map((run) => (
                                    <details
                                        key={run.id}
                                        style={{
                                            border: `1px solid ${tokens.borderSubtle}`,
                                            borderRadius: 9,
                                            padding: '9px 11px',
                                        }}
                                    >
                                        <summary style={{ cursor: 'pointer' }}>
                                            RUN-{String(run.sequence).padStart(3, '0')} ·{' '}
                                            {t(`stochastic_search.run_status.${run.status}`)}
                                            {run.latencyMs !== undefined &&
                                                ` · ${run.latencyMs} ms`}
                                            {run.tokens !== undefined && ` · ${run.tokens} tokens`}
                                            {run.extractionStatus &&
                                                ` · ${t(`stochastic_search.extraction_status.${run.extractionStatus}`)}`}
                                        </summary>
                                        {run.error && (
                                            <pre
                                                style={{
                                                    whiteSpace: 'pre-wrap',
                                                    color: tokens.error,
                                                }}
                                            >
                                                {run.error}
                                            </pre>
                                        )}
                                        {run.extractionError && (
                                            <pre
                                                style={{
                                                    whiteSpace: 'pre-wrap',
                                                    color: tokens.error,
                                                }}
                                            >
                                                {run.extractionError}
                                            </pre>
                                        )}
                                        {run.answer !== undefined && (
                                            <pre
                                                style={{
                                                    whiteSpace: 'pre-wrap',
                                                    overflowWrap: 'anywhere',
                                                    color: tokens.slate[300],
                                                    fontFamily: 'inherit',
                                                }}
                                            >
                                                {run.answer}
                                            </pre>
                                        )}
                                        {!run.error && run.answer === undefined && (
                                            <p style={{ color: tokens.slate[500] }}>
                                                {t('stochastic_search.awaiting_result')}
                                            </p>
                                        )}
                                    </details>
                                ))}
                            </div>
                            {findings.length > 0 && (
                                <section style={{ marginTop: 18 }}>
                                    <h3>
                                        {t('stochastic_search.findings')} ({findings.length})
                                    </h3>
                                    <div style={{ display: 'grid', gap: 8 }}>
                                        {findings.map((finding, index) => (
                                            <article
                                                key={finding.id}
                                                style={{
                                                    padding: 10,
                                                    border: `1px solid ${tokens.borderSubtle}`,
                                                    borderRadius: 8,
                                                }}
                                            >
                                                <div
                                                    style={{
                                                        color: tokens.slate[400],
                                                        fontSize: '0.8rem',
                                                    }}
                                                >
                                                    F-{String(index + 1).padStart(3, '0')} ·{' '}
                                                    {finding.category} · RUN-
                                                    {String(
                                                        runs.find((run) => run.id === finding.runId)
                                                            ?.sequence ?? 0,
                                                    ).padStart(3, '0')}
                                                    {finding.heuristic
                                                        ? ` · ${t('stochastic_search.heuristic')}`
                                                        : ''}
                                                </div>
                                                <p style={{ margin: '6px 0' }}>
                                                    {finding.verbatim}
                                                </p>
                                                {finding.qualifiers && (
                                                    <small style={{ color: tokens.slate[400] }}>
                                                        {finding.qualifiers}
                                                    </small>
                                                )}
                                            </article>
                                        ))}
                                    </div>
                                </section>
                            )}
                            {findings.length > 0 && (
                                <section
                                    style={{
                                        marginTop: 22,
                                        padding: 12,
                                        border: `1px solid ${tokens.borderSubtle}`,
                                        borderRadius: 10,
                                    }}
                                >
                                    <h3 style={{ marginTop: 0 }}>
                                        {t('stochastic_search.semantic_analysis')} · v
                                        {analysisVersion}
                                    </h3>
                                    <div
                                        style={{
                                            display: 'flex',
                                            gap: 12,
                                            flexWrap: 'wrap',
                                            alignItems: 'end',
                                        }}
                                    >
                                        <label style={{ display: 'grid', gap: 4 }}>
                                            {t('stochastic_search.tau_mid')}
                                            <input
                                                type="number"
                                                min={0}
                                                max={0.99}
                                                step={0.01}
                                                value={tauMid}
                                                onChange={(e) => setTauMid(Number(e.target.value))}
                                                style={{ ...fieldStyle, width: 120 }}
                                            />
                                        </label>
                                        <label style={{ display: 'grid', gap: 4 }}>
                                            {t('stochastic_search.tau_high')}
                                            <input
                                                type="number"
                                                min={0.01}
                                                max={1}
                                                step={0.01}
                                                value={tauHigh}
                                                onChange={(e) => setTauHigh(Number(e.target.value))}
                                                style={{ ...fieldStyle, width: 120 }}
                                            />
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => void handleDeduplicate()}
                                            disabled={busy}
                                            style={buttonStyle}
                                        >
                                            {t('stochastic_search.recalculate')}
                                        </button>
                                    </div>
                                    {similarityPairs.length > 0 && (
                                        <div style={{ marginTop: 12 }}>
                                            <small>
                                                {t('stochastic_search.similarity_histogram')} ·{' '}
                                                {t('stochastic_search.threshold_markers', {
                                                    mid: analysisConfig?.tauMid ?? tauMid,
                                                    high: analysisConfig?.tauHigh ?? tauHigh,
                                                })}
                                            </small>
                                            <div
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'end',
                                                    height: 52,
                                                    gap: 3,
                                                    marginTop: 5,
                                                }}
                                            >
                                                {similarityHistogram.map(
                                                    ({ bin, count, height }) => (
                                                        <div
                                                            key={bin}
                                                            title={`${bin / 10}-${(bin + 1) / 10}: ${count}`}
                                                            style={{
                                                                flex: 1,
                                                                minWidth: 4,
                                                                height: `${height}px`,
                                                                background:
                                                                    bin / 10 >= tauHigh
                                                                        ? tokens.success
                                                                        : bin / 10 >= tauMid
                                                                          ? tokens.warning
                                                                          : tokens.slate[500],
                                                            }}
                                                        />
                                                    ),
                                                )}
                                            </div>
                                        </div>
                                    )}
                                    {mergeGroups.length > 0 && (
                                        <div style={{ marginTop: 12 }}>
                                            <h4>
                                                {t('stochastic_search.merge_groups')} (
                                                {mergeGroups.length})
                                            </h4>
                                            {mergeGroups
                                                .filter(
                                                    (group) => group.memberFindingIds.length > 1,
                                                )
                                                .map((group) => (
                                                    <article
                                                        key={group.id}
                                                        style={{
                                                            padding: 9,
                                                            borderTop: `1px solid ${tokens.borderSubtle}`,
                                                        }}
                                                    >
                                                        <strong>
                                                            {group.occurrenceCount}/{runs.length}
                                                        </strong>{' '}
                                                        · {group.verbatimVariants.join(' / ')}
                                                    </article>
                                                ))}
                                        </div>
                                    )}
                                    {clusters.length > 0 && (
                                        <p>
                                            {t('stochastic_search.clusters')}: {clusters.length}
                                        </p>
                                    )}
                                    {contradictions.length > 0 && (
                                        <div>
                                            <h4>
                                                {t('stochastic_search.contradictions')} (
                                                {
                                                    contradictions.filter(
                                                        (item) =>
                                                            item.status ===
                                                                'potential_contradiction' ||
                                                            item.status ===
                                                                'confirmed_contradiction',
                                                    ).length
                                                }
                                                )
                                            </h4>
                                            {contradictions
                                                .filter((item) => item.verdict === 'contradicting')
                                                .map((item) => (
                                                    <article
                                                        key={item.id}
                                                        style={{
                                                            padding: 9,
                                                            borderTop: `1px solid ${tokens.borderSubtle}`,
                                                        }}
                                                    >
                                                        <strong>
                                                            {t(
                                                                `stochastic_search.contradiction_status.${item.status}`,
                                                            )}
                                                        </strong>{' '}
                                                        · {item.reason} · {item.confidence}%
                                                        <div
                                                            style={{
                                                                display: 'flex',
                                                                gap: 6,
                                                                marginTop: 6,
                                                            }}
                                                        >
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    void handleContradictionReview(
                                                                        item.id,
                                                                        'confirmed_contradiction',
                                                                    )
                                                                }
                                                                style={buttonStyle}
                                                            >
                                                                {t('stochastic_search.confirm')}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    void handleContradictionReview(
                                                                        item.id,
                                                                        'dismissed',
                                                                    )
                                                                }
                                                                style={buttonStyle}
                                                            >
                                                                {t('stochastic_search.dismiss')}
                                                            </button>
                                                        </div>
                                                    </article>
                                                ))}
                                        </div>
                                    )}
                                </section>
                            )}
                        </>
                    ) : (
                        <p style={{ color: 'var(--slate-500)' }}>
                            {t('stochastic_search.select_research')}
                        </p>
                    )}
                </div>
            </section>
        </div>
    );
};

export default StochasticSearchPanel;
