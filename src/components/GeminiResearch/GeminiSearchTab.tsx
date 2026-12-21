import React, { useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Search, Loader2, Sparkles, Info, ExternalLink } from 'lucide-react';
import type {
    IGeminiResearchService,
    GeminiEnhancedSearchResult,
} from '../../kernel/contracts/gemini-research';

interface Props {
    service: IGeminiResearchService;
}

function isSafeExternalUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return url.protocol === 'https:' || url.protocol === 'http:';
    } catch {
        return false;
    }
}

const cardStyle: React.CSSProperties = {
    background: 'rgba(255,255,255,0.04)',
    borderRadius: 12,
    border: 'var(--1px solid var(--border-subtle))',
    padding: 16,
    marginBottom: 12,
};

export const GeminiSearchTab: React.FC<Props> = ({ service }) => {
    const [query, setQuery] = useState('');
    const [result, setResult] = useState<GeminiEnhancedSearchResult | null>(null);
    const [loading, setLoading] = useState(false);

    const handleSearch = useCallback(async () => {
        if (!query.trim() || !service) return;
        setLoading(true);
        try {
            const r = await service.enhancedSearch(query);
            setResult(r);
        } catch {
            /* ignore */
        } finally {
            setLoading(false);
        }
    }, [query, service]);

    return (
        <div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    placeholder="Ask a research question..."
                    style={{
                        flex: 1,
                        padding: '10px 14px',
                        borderRadius: 8,
                        border: 'var(--1px solid var(--border-default))',
                        background: 'var(--bg-elevated)',
                        color: 'var(--slate-200)',
                        fontSize: '0.9rem',
                    }}
                />
                <button
                    onClick={handleSearch}
                    disabled={loading || !query.trim() || !service}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '10px 18px',
                        borderRadius: 8,
                        border: 'none',
                        background: loading ? '#3b82f640' : '#3b82f6',
                        color: '#fff',
                        cursor: 'pointer',
                        fontWeight: 600,
                        fontSize: '0.85rem',
                        opacity: !service ? 0.4 : 1,
                    }}
                >
                    {loading ? <Loader2 size={16} className="spin" /> : <Search size={16} />}
                    {loading ? 'Searching & synthesizing...' : 'Search + synthesize'}
                </button>
            </div>

            <div
                style={{
                    ...cardStyle,
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    color: 'var(--slate-400)',
                    fontSize: '0.8rem',
                    lineHeight: 1.5,
                }}
            >
                <Info size={16} style={{ flexShrink: 0, marginTop: 2, color: 'var(--accent)' }} />
                <span>Search uses free public indexes without paid API keys (including academic and open knowledge sources). Retrieved records are metadata/snippets, not independently corroborated full-text evidence.</span>
            </div>

            {!service && (
                <div style={{ ...cardStyle, textAlign: 'center', padding: 40, color: 'var(--slate-500)' }}>
                    <Sparkles size={40} style={{ opacity: 0.3, marginBottom: 12 }} />
                    <div>Gemini Research service not available</div>
                    <div style={{ fontSize: '0.8rem', marginTop: 4 }}>
                        Ensure Gemini API key is configured
                    </div>
                </div>
            )}

            {result && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={cardStyle}>
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 12,
                        }}
                    >
                        <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--slate-200)' }}>Gemini synthesis</h3>
                        <div
                            style={{
                                display: 'flex',
                                gap: 12,
                                fontSize: '0.75rem',
                                color: 'var(--slate-500)',
                            }}
                        >
                            <span>{result.evidenceMode === 'retrieved_context' ? 'Retrieved source context' : 'Model knowledge only'}</span>
                            <span>{result.sources.length} records</span>
                            <span>Latency: {result.latency}ms</span>
                        </div>
                    </div>
                    {result.retrievalWarning && (
                        <div
                            role="status"
                            style={{
                                marginBottom: 12,
                                padding: '10px 12px',
                                borderRadius: 8,
                                background: 'rgba(245,158,11,0.10)',
                                color: 'var(--warning)',
                                fontSize: '0.8rem',
                            }}
                        >
                            {result.retrievalWarning}
                        </div>
                    )}
                    <div
                        style={{
                            fontSize: '0.9rem',
                            color: 'var(--slate-300)',
                            lineHeight: 1.7,
                            marginBottom: 12,
                            whiteSpace: 'pre-wrap',
                        }}
                    >
                        {result.answer}
                    </div>
                    {result.sources.map((source, index) => (
                        <div
                            key={`${source.sourceType}:${source.uri || source.title}:${index}`}
                            style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: 8,
                                padding: '8px 0',
                                borderBottom: '1px solid rgba(255,255,255,0.05)',
                                fontSize: '0.8rem',
                                color: 'var(--slate-400)',
                            }}
                        >
                            <ExternalLink
                                size={12}
                                style={{ marginTop: 3, flexShrink: 0, color: 'var(--accent)' }}
                            />
                            <div>
                                <div style={{ fontSize: '0.7rem', color: 'var(--accent)', marginBottom: 2 }}>
                                    [R{index + 1}]
                                </div>
                                {source.uri && isSafeExternalUrl(source.uri) ? (
                                    <a
                                        href={source.uri}
                                        target="_blank"
                                        rel="noreferrer"
                                        style={{ color: '#60a5fa', fontWeight: 500 }}
                                    >
                                        {source.title}
                                    </a>
                                ) : (
                                    <div style={{ color: '#60a5fa', fontWeight: 500 }}>{source.title}</div>
                                )}
                                <div style={{ fontSize: '0.7rem', color: 'var(--slate-500)', marginTop: 2 }}>
                                    {source.sourceType} · retrieved metadata, not independently corroborated
                                </div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', marginTop: 2 }}>
                                    {source.snippet}
                                </div>
                            </div>
                        </div>
                    ))}
                </motion.div>
            )}
        </div>
    );
};
