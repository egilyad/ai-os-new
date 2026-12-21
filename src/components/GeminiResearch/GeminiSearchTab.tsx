import React, { useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Search, Loader2, Sparkles, Info } from 'lucide-react';
import type {
    IGeminiResearchService,
    GeminiEnhancedSearchResult,
} from '../../kernel/contracts/gemini-research';

interface Props {
    service: IGeminiResearchService;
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
                    {loading ? 'Generating...' : 'Generate answer'}
                </button>
            </div>

            <div\n                style={{\n                    ...cardStyle,\n                    display: 'flex',\n                    alignItems: 'flex-start',\n                    gap: 10,\n                    color: 'var(--slate-400)',\n                    fontSize: '0.8rem',\n                    lineHeight: 1.5,\n                }}\n            >\n                <Info size={16} style={{ flexShrink: 0, marginTop: 2, color: 'var(--accent)' }} />\n                <span>Model-only synthesis: Gemini answers from its available knowledge. This mode does not perform live web search, retrieve external documents, or verify citations.</span>\n            </div>\n\n            {!service && (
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
                            <span>Model knowledge only</span>
                            <span>Latency: {result.latency}ms</span>
                        </div>
                    </div>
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
                    {result.sources.length > 0 && (
                        <div style={{ marginTop: 12, color: 'var(--warning)', fontSize: '0.8rem' }}>
                            Retrieved source display is not enabled in model-only mode.
                        </div>
                    )}
                </motion.div>
            )}
        </div>
    );
};
