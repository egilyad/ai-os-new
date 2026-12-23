import React, { useEffect, useState } from 'react';
import { ArrowLeft, Search, Star, X } from 'lucide-react';
import { sectionVisual } from '../../navigation-visuals';
import { useTranslation } from '../../i18n/useTranslation';
import { t as translate } from '../../i18n/translations';
import { loadLocale } from '../../i18n/translations/index';
import { getNavigationSections } from '../../route-registry';
import type { NavSection, RouteMeta } from '../../route-registry';

interface DesktopProps {
    onNavigate: (page: string) => void;
}

const FAVORITES_KEY = 'desktop:favorites';

const quickLaunchStyle = (color: string): React.CSSProperties => ({
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '0.65rem 0.85rem',
    flex: '1 1 190px',
    minWidth: 0,
    borderRadius: 14,
    cursor: 'pointer',
    border: `1px solid ${color}44`,
    background: 'linear-gradient(145deg, #fffefa 0%, #f4ece2 100%)',
    boxShadow: '0 3px 12px rgba(91, 67, 48, 0.06)',
    color: 'var(--text-main)',
    fontWeight: 700,
    fontSize: '0.88rem',
});

function loadFavorites(): string[] {
    try {
        const raw = localStorage.getItem(FAVORITES_KEY);
        return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
        return [];
    }
}

function saveFavorites(list: string[]) {
    try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(list));
    } catch {
        /* ignore */
    }
}

const BilingualLabel: React.FC<{ labelKey: string; label?: string }> = ({ labelKey, label }) => {
    const en = label ?? translate(labelKey, 'en');
    const ru = label ?? translate(labelKey, 'ru');
    return (
        <span style={{ display: 'block', textAlign: 'center', lineHeight: 1.3 }}>
            <span style={{ display: 'block', fontSize: 'clamp(0.82rem, 2.6vw, 1rem)', fontWeight: 800, color: 'var(--text-main)' }}>
                {en}
            </span>
            {ru !== en && (
                <span style={{ display: 'block', fontSize: 'clamp(0.78rem, 2.4vw, 0.92rem)', color: 'var(--text-main)', fontWeight: 700, marginTop: 3 }}>
                    {ru}
                </span>
            )}
        </span>
    );
};

const Desktop: React.FC<DesktopProps> = ({ onNavigate }) => {
    const { t } = useTranslation();
    const [activeSection, setActiveSection] = useState<NavSection | null>(null);
    const [query, setQuery] = useState('');
    const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());

    useEffect(() => saveFavorites(favorites), [favorites]);

    // Ensure BOTH locales are loaded so bilingual labels (en + ru) always render.
    const [localesReady, setLocalesReady] = useState(false);
    useEffect(() => {
        Promise.all([loadLocale('en'), loadLocale('ru')]).then(() => setLocalesReady(true));
    }, []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setActiveSection(null);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    void localesReady;

    const toggleFavorite = (id: string) => {
        setFavorites((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
        );
    };

    const openApp = (item: RouteMeta) => onNavigate(item.path ?? item.id);

    const navSections = getNavigationSections();
    const allItems = navSections.flatMap((s) => s.items);
    const favoriteItems = allItems.filter((it) => favorites.includes(it.id));

    // ── Корневой «Рабочий стол»: папки + избранное ──
    if (!activeSection) {
        return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                {/* Быстрый запуск — важные возможности, чтобы не терялись */}
                <div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--slate-400)', marginBottom: '0.6rem' }}>
                        ⚡ Быстрый запуск
                    </div>
                    <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <button
                            onClick={() => onNavigate('debate')}
                            aria-label="Открыть Debate Arena"
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '1rem',
                                padding: '0.55rem 0.85rem 0.55rem 0.55rem',
                                flex: '1 1 220px',
                                minWidth: 0,
                                maxWidth: 420,
                                borderRadius: 20,
                                cursor: 'pointer',
                                border: '1px solid rgba(217,119,69,0.34)',
                                background: 'linear-gradient(135deg, #fffdf8, #f8eadc)',
                                color: '#49352b',
                                boxShadow: '0 8px 24px rgba(160,94,54,0.12)',
                                textAlign: 'left',
                            }}
                        >
                            <img
                                src="/debate-arena-desktop.svg"
                                alt="AI agents gathered around a round debate table"
                                width={72}
                                height={72}
                                style={{
                                    width: 72,
                                    height: 72,
                                    objectFit: 'cover',
                                    borderRadius: 22,
                                    flexShrink: 0,
                                    boxShadow: '0 4px 12px rgba(180,93,40,0.18)',
                                }}
                            />
                            <span style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                                <span style={{ fontSize: '1rem', fontWeight: 800 }}>Дебаты</span>
                                <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#8b6048' }}>
                                    Debate Arena · Совет агентов
                                </span>
                                <span style={{ fontSize: '0.72rem', color: '#a56b47' }}>
                                    Открыть арену →
                                </span>
                            </span>
                        </button>
                        <button
                            onClick={() => onNavigate('agent-tasks')}
                            style={quickLaunchStyle('#A85F43')}
                        >
                            {SemanticDesktopGlyph({ id: 'agent-tasks', size: 20 })} Компьютер и браузер (Agent Tasks)
                        </button>
                        <button
                            onClick={() => onNavigate('knowledge')}
                            style={quickLaunchStyle('#A85F43')}
                        >
                            {SemanticDesktopGlyph({ id: 'knowledge', size: 20 })} База знаний
                        </button>
                    </div>
                </div>

                {favoriteItems.length > 0 && (
                    <div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--slate-400)', marginBottom: '0.6rem' }}>
                            ⭐ Избранное
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 116px), 1fr))', gap: 'clamp(0.55rem, 2vw, 0.9rem)' }}>
                            {favoriteItems.map((item) => (
                                <AppTile
                                    key={item.id}
                                    item={item}
                                    isFavorite={true}
                                    onToggleFavorite={() => toggleFavorite(item.id)}
                                    color={item.color ?? '#3b82f6'}
                                    labelKey={item.labelKey}
                                    onOpen={() => openApp(item)}
                                />
                            ))}
                        </div>
                    </div>
                )}

                <div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--slate-400)', marginBottom: '0.6rem' }}>
                        💻 Рабочий стол — разделы
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 124px), 1fr))', gap: 'clamp(0.65rem, 2.5vw, 1.1rem)' }}>
                        {navSections.map((section) => (
                            <button
                                key={section.id}
                                onClick={() => setActiveSection(section)}
                                onDoubleClick={() => setActiveSection(section)}
                                style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: '0.5rem',
                                    padding: '0.75rem 0.35rem',
                                    borderRadius: 20,
                                    border: '1px solid rgba(125, 91, 68, 0.14)',
                                    background: 'linear-gradient(180deg, #fffefa 0%, #f8f5ee 100%)',
                                    boxShadow: '0 3px 12px rgba(91, 67, 48, 0.055)',
                                    cursor: 'pointer',
                                    transition: 'transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease',
                                }}
                                onMouseEnter={(e) => {
                                    e.currentTarget.style.background = 'linear-gradient(180deg, #fffefa 0%, #f5eee4 100%)';
                                    e.currentTarget.style.borderColor = 'rgba(168, 95, 67, 0.34)';
                                    e.currentTarget.style.transform = 'translateY(-2px)';
                                    e.currentTarget.style.boxShadow = '0 8px 20px rgba(118, 78, 53, 0.10)';
                                }}
                                onMouseLeave={(e) => {
                                    e.currentTarget.style.background = 'linear-gradient(180deg, #fffefa 0%, #f8f5ee 100%)';
                                    e.currentTarget.style.borderColor = 'rgba(125, 91, 68, 0.14)';
                                    e.currentTarget.style.transform = 'translateY(0)';
                                    e.currentTarget.style.boxShadow = '0 3px 12px rgba(91, 67, 48, 0.055)';
                                }}
                            >
                                <div
                                    style={{
                                        width: 64,
                                        height: 64,
                                        borderRadius: 25,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: '#A85F43',
                                        background: 'linear-gradient(145deg, #fffefa 0%, #f1e8dc 100%)',
                                        border: '1px solid rgba(168, 95, 67, 0.16)',
                                        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9), 0 5px 14px rgba(118, 78, 53, 0.10)',
                                    }}
                                >
                                    {SemanticSectionGlyph({ sectionId: section.id, size: 36 }) ?? React.createElement(sectionVisual(section.id).icon, { size: 34, color: 'white', strokeWidth: 1.8 })}
                                </div>
                                <BilingualLabel labelKey={section.labelKey} />
                                <div style={{ fontSize: '0.7rem', color: 'var(--slate-500)' }}>
                                    {section.items.length} прил.
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    // ── Открытая «папка»: поиск + квадратики-приложения ──
    const section = activeSection;
    const q = query.trim().toLowerCase();
    const filteredItems = q
        ? section.items.filter((it) => t(it.labelKey).toLowerCase().includes(q))
        : section.items;

    const tileColor = (item: RouteMeta) => item.color ?? '#3b82f6';

    const live = filteredItems.filter((it) => it.status !== 'planned' && it.status !== 'beta');
    const inDev = filteredItems.filter((it) => it.status === 'planned' || it.status === 'beta');

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                    onClick={() => setActiveSection(null)}
                    onDoubleClick={() => setActiveSection(null)}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '0.5rem 0.9rem',
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        background: 'var(--border)',
                        color: 'var(--text-main)',
                        cursor: 'pointer',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                    }}
                >
                    <ArrowLeft size={15} /> Рабочий стол
                </button>
                <div style={{ fontSize: '0.85rem', color: 'var(--slate-500)' }}>
                    /{' '}
                    <span style={{ color: 'var(--text-main)', fontWeight: 700 }}>
                        <BilingualLabel labelKey={section.labelKey} />
                    </span>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)' }}>
                    {section.items.length} прил.
                </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Search size={15} color="var(--slate-500)" />
                <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Найти приложение…"
                    style={{
                        flex: 1,
                        maxWidth: 320,
                        padding: '0.45rem 0.75rem',
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        background: 'var(--bg-panel)',
                        color: 'var(--text-main)',
                        fontSize: '0.85rem',
                        outline: 'none',
                    }}
                />
                {query && (
                    <button
                        onClick={() => setQuery('')}
                        title="Очистить"
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: 26,
                            height: 26,
                            borderRadius: '50%',
                            border: '1px solid rgba(255,255,255,0.15)',
                            background: 'var(--bg-sidebar)',
                            color: 'var(--slate-400)',
                            cursor: 'pointer',
                        }}
                    >
                        <X size={14} />
                    </button>
                )}
            </div>

            {filteredItems.length === 0 && (
                <div style={{ fontSize: '0.85rem', color: 'var(--slate-500)', padding: '1rem 0' }}>
                    Ничего не найдено по запросу «{query}».
                </div>
            )}

            {live.length > 0 && (
                <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--slate-500)', marginBottom: '0.55rem' }}>
                        ✅ Готово
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 116px), 1fr))', gap: 'clamp(0.55rem, 2vw, 0.9rem)' }}>
                        {live.map((item) => (
                            <AppTile
                                key={item.id}
                                item={item}
                                color={tileColor(item)}
                                labelKey={item.labelKey}
                                onOpen={() => openApp(item)}
                                isFavorite={favorites.includes(item.id)}
                                onToggleFavorite={() => toggleFavorite(item.id)}
                            />
                        ))}
                    </div>
                </div>
            )}

            {inDev.length > 0 && (
                <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--slate-500)', marginBottom: '0.55rem' }}>
                        🚧 В разработке
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 116px), 1fr))', gap: 'clamp(0.55rem, 2vw, 0.9rem)' }}>
                        {inDev.map((item) => (
                            <AppTile
                                key={item.id}
                                item={item}
                                color={tileColor(item)}
                                labelKey={item.labelKey}
                                onOpen={() => openApp(item)}
                                isFavorite={favorites.includes(item.id)}
                                onToggleFavorite={() => toggleFavorite(item.id)}
                            />
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

type SemanticGlyphProps = { id: string; size?: number };

const SemanticDesktopGlyph: React.FC<SemanticGlyphProps> = ({ id, size = 32 }) => {
    const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.65, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const };
    switch (id) {
        case 'debate':
            return <svg {...common}><circle cx="12" cy="12" r="4.8" /><circle cx="12" cy="3.2" r="1.45" /><circle cx="20.2" cy="12" r="1.45" /><circle cx="12" cy="20.8" r="1.45" /><circle cx="3.8" cy="12" r="1.45" /><path d="M12 7.2v-2.5M16.8 12h2M12 16.8v2.5M7.2 12h-2" /></svg>;
        case 'assistant':
            return <svg {...common}><circle cx="12" cy="12" r="7.2" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2" /><circle cx="9.5" cy="10" r=".8" fill="currentColor" /><circle cx="14.5" cy="10" r=".8" fill="currentColor" /><path d="M9 14c1.8 1.7 4.2 1.7 6 0" /><path d="M17.5 4.5l.8-1.8.8 1.8 1.8.8-1.8.8-.8 1.8-.8-1.8-1.8-.8z" /></svg>;
        case 'presence':
            return <svg {...common}><circle cx="12" cy="12" r="2" /><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4" /><path d="M4.8 4.8a10.2 10.2 0 0 0 0 14.4M19.2 4.8a10.2 10.2 0 0 1 0 14.4" /><circle cx="12" cy="12" r="1" fill="currentColor" /></svg>;
        case 'knowledge':
        case 'wiki':
        case 'wiki-brain':
            return <svg {...common}><path d="M3 5.5c3.2-1.2 6.2-.8 9 1.2v13c-2.8-2-5.8-2.4-9-1.2zM21 5.5c-3.2-1.2-6.2-.8-9 1.2v13c2.8-2 5.8-2.4 9-1.2z" /><path d="M7 9h2.5M7 12h2.5M15 9h2M15 12h2" /><circle cx="12" cy="4" r="1.4" fill="currentColor" /></svg>;
        case 'memory-center':
            return <svg {...common}><path d="M4 5h16v14H4zM7 8h10M7 11h6" /><path d="M7 16c1.5-2 2.5 1.5 4 0s2.5-1.5 4-1 1.5 1 2 0" /><path d="M6 3v2M18 3v2" /></svg>;
        case 'ai-graph-builder':
        case 'topic-graph':
        case 'nav-graph':
        case 'universal-graph':
            return <svg {...common}><path d="M6 6l6 6 6-6M12 12v6" /><circle cx="6" cy="6" r="2.2" fill="currentColor" fillOpacity=".12" /><circle cx="18" cy="6" r="2.2" fill="currentColor" fillOpacity=".12" /><circle cx="12" cy="12" r="2.2" fill="currentColor" fillOpacity=".12" /><circle cx="12" cy="19" r="2.2" fill="currentColor" fillOpacity=".12" /></svg>;
        case 'concept-blender':
            return <svg {...common}><circle cx="9" cy="12" r="6.5" /><circle cx="15" cy="12" r="6.5" /><path d="M12 6.2a6.5 6.5 0 0 1 0 11.6" strokeDasharray="2 2" /></svg>;
        case 'topic-research':
        case 'research-gemini':
        case 'research-engine':
            return <svg {...common}><circle cx="10" cy="10" r="6.2" /><path d="M14.5 14.5L21 21M10 6.5v7M6.5 10h7" /><path d="M16.5 4.5l1-2 1 2 2 1-2 1-1 2-1-2-2-1z" /></svg>;
        case 'component-registry':
        case 'knowledge-gap-discovery':
            return <svg {...common}><path d="M5 3.5h10l4 4V20H5z" /><path d="M15 3.5V8h4M8 12h8M8 15h5" /><circle cx="17.5" cy="17.5" r="3" fill="currentColor" fillOpacity=".12" /><path d="M17.5 16v3M16 17.5h3" /></svg>;
        case 'tools':
        case 'connectors':
        case 'workflows':
            return <svg {...common}><path d="M8 4v5M6 4v3a3 3 0 0 0 6 0V4M9 10v10M16 4v4a3 3 0 0 0 3 3h1v9" /><path d="M16 4h4" /></svg>;
        case 'scheduler':
        case 'planner':
            return <svg {...common}><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2M8 2.5v2M16 2.5v2" /><path d="M5 19l-1.5 2M19 19l1.5 2" /></svg>;
        case 'keys':
        case 'google-studio':
            return <svg {...common}><path d="M12 3l8 3v5.5c0 4.7-3.2 7.8-8 9.5-4.8-1.7-8-4.8-8-9.5V6z" /><circle cx="11" cy="11" r="2.2" /><path d="M13 12.5l3.5 3.5M15 15l1.5-1.5" /></svg>;
        case 'debate-live':
            return <svg {...common}><path d="M3 12h3l2-5 3.5 10 2.5-7 1.5 2H21" /><circle cx="12" cy="12" r="10" strokeDasharray="2 3" /></svg>;
        case 'debate-replay':
        case 'debate-history':
            return <svg {...common}><path d="M4 7v5h5M4.8 12a7.5 7.5 0 1 0 2-5.1L4 9" /><path d="M12 7v5l3 2" /></svg>;
        case 'debate-tournament':
            return <svg {...common}><path d="M8 4h8v4a4 4 0 0 1-8 0zM12 12v5M8 21h8M9 17h6" /><path d="M8 6H4v2a4 4 0 0 0 4 4M16 6h4v2a4 4 0 0 1-4 4" /></svg>;
        case 'audience':
        case 'group-chat':
        case 'fleet-crews':
            return <svg {...common}><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.3" /><path d="M3.5 19c.4-3.1 2.3-4.8 5.5-4.8s5.1 1.7 5.5 4.8M15 14.5c2.8-.4 4.8 1.2 5.3 3.8" /></svg>;
        case 'strategy-builder':
        case 'debate-workspace':
        case 'argument-graph':
            return <svg {...common}><rect x="2.8" y="3" width="6" height="5" rx="1.2" /><rect x="15.2" y="3" width="6" height="5" rx="1.2" /><rect x="9" y="16" width="6" height="5" rx="1.2" /><path d="M5.8 8v3h12.4V8M12 11v5" /></svg>;
        case 'debate-analysis':
        case 'hypothesis-gen':
            return <svg {...common}><path d="M9 18h6M10 21h4M8.5 14.5a7 7 0 1 1 7 0c-.8.6-1.2 1.4-1.3 2.5H9.8c-.1-1.1-.5-1.9-1.3-2.5z" /><path d="M12 4v2M5.5 7l1.5 1M18.5 7L17 8" /></svg>;
        case 'debate-templates':
        case 'research-reports':
        case 'tutorials':
            return <svg {...common}><path d="M5 3.5h10l4 4V21H5zM15 3.5V8h4M8 12h8M8 15h8M8 18h5" /></svg>;
        case 'debate-quality':
        case 'quality-impact':
            return <svg {...common}><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="9" cy="6" r="2" fill="currentColor" fillOpacity=".2" /><circle cx="15" cy="12" r="2" fill="currentColor" fillOpacity=".2" /><circle cx="7" cy="18" r="2" fill="currentColor" fillOpacity=".2" /></svg>;
        case 'scratchpad':
        case 'key-notes':
            return <svg {...common}><path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM8 8h8M8 12h8M8 16h4" /></svg>;
        case 'fleet':
        case 'fleet-frontier':
            return <svg {...common}><path d="M12 2.5l2.4 6.1 6.1 2.4-6.1 2.4-2.4 6.1-2.4-6.1-6.1-2.4 6.1-2.4z" /><circle cx="12" cy="12" r="2" /><path d="M18 18l3 3M3 3l3 3" /></svg>;
        case 'provenance':
        case 'fleet-graphs':
            return <svg {...common}><circle cx="5" cy="5" r="2" /><circle cx="19" cy="7" r="2" /><circle cx="12" cy="19" r="2" /><path d="M7 5.5l10 1M6 7l5 10M18 9l-5 8" /></svg>;
        case 'google-cache':
            return <svg {...common}><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></svg>;
        case 'gemini-live':
            return <svg {...common}><rect x="8" y="3" width="8" height="13" rx="4" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" /></svg>;
        case 'agent-tasks':
        case 'browser':
            return <svg {...common}><rect x="3" y="4" width="18" height="15" rx="2" /><path d="M3 8h18M6 6h.1M9 6h.1M12 6h.1" /><path d="M10 11l5 3-2.2.7-.8 2.3z" /></svg>;
        case 'analytics':
        case 'key-usage-analytics':
            return <svg {...common}><path d="M4 20V4M4 20h17M7 16l4-5 3 2 5-7" /><path d="M16 6h3v3" /></svg>;
        case 'projects':
        case 'chat-sessions':
            return <svg {...common}><path d="M3 7h7l2 2h9v10H3zM3 7V5h7l2 2" /><path d="M7 12h10M7 15h7" /></svg>;
        case 'provider-dashboard':
        case 'diagnostics':
            return <svg {...common}><path d="M12 3a9 9 0 1 0 9 9" /><path d="M12 7v5l4 2M16 3h5v5" /></svg>;
        case 'autonomy':
        case 'run-queue':
            return <svg {...common}><path d="M5 5h14M5 12h14M5 19h14" /><circle cx="8" cy="5" r="1.5" fill="currentColor" /><circle cx="16" cy="12" r="1.5" fill="currentColor" /><circle cx="11" cy="19" r="1.5" fill="currentColor" /></svg>;
        default:
            return null;
    }
};

const SemanticSectionGlyph: React.FC<{ sectionId: string; size?: number }> = ({ sectionId, size = 36 }) => {
    const semanticId: Record<string, string> = {
        'section-debates': 'debate',
        'section-agents': 'assistant',
        'section-memory': 'memory-center',
        'section-research': 'topic-research',
        'section-wiki': 'wiki',
        'section-component-passports': 'component-registry',
        'section-integrations': 'connectors',
        'section-system': 'keys',
        'section-google': 'research-gemini',
        'section-chat': 'group-chat',
        'section-budget': 'analytics',
        'section-fleet': 'fleet',
        'section-ai-providers': 'keys',
        'section-diagnostics': 'diagnostics',
        'section-lab': 'hypothesis-gen',
        'section-dashboard': 'assistant',
    };
    const id = semanticId[sectionId];
    return id ? <SemanticDesktopGlyph id={id} size={size} /> : null;
};

interface AppTileProps {
    item: RouteMeta;
    color?: string;
    labelKey: string;
    onOpen: () => void;
    isFavorite?: boolean;
    onToggleFavorite?: () => void;
}

const AppTile: React.FC<AppTileProps> = ({ item, labelKey, onOpen, isFavorite, onToggleFavorite }) => {
    return (
        <div style={{ position: 'relative' }}>
            {onToggleFavorite && (
                <button
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite();
                    }}
                    title={isFavorite ? 'Убрать из избранного' : 'В избранное'}
                    style={{
                        position: 'absolute',
                        top: -6,
                        right: -6,
                        zIndex: 2,
                        width: 26,
                        height: 26,
                        borderRadius: '50%',
                        border: '1px solid rgba(255,255,255,0.25)',
                        background: isFavorite ? '#F4D7A5' : '#fffefa',
                        color: isFavorite ? '#8B552F' : '#9A8B7D',
                        border: '1px solid rgba(125, 91, 68, 0.18)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <Star size={14} fill={isFavorite ? 'currentColor' : 'none'} />
                </button>
            )}
            <button
                onClick={onOpen}
                onDoubleClick={onOpen}
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.75rem 0.35rem',
                    borderRadius: 20,
                    border: '1px solid rgba(125, 91, 68, 0.14)',
                    background: 'linear-gradient(180deg, #fffefa 0%, #f8f5ee 100%)',
                    boxShadow: '0 3px 12px rgba(91, 67, 48, 0.055)',
                    cursor: 'pointer',
                    width: '100%',
                    minHeight: 126,
                    transition: 'transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease',
                }}
                onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'linear-gradient(180deg, #fffefa 0%, #f5eee4 100%)';
                    e.currentTarget.style.borderColor = 'rgba(168, 95, 67, 0.34)';
                    e.currentTarget.style.transform = 'translateY(-2px)';
                    e.currentTarget.style.boxShadow = '0 8px 20px rgba(118, 78, 53, 0.10)';
                }}
                onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'linear-gradient(180deg, #fffefa 0%, #f8f5ee 100%)';
                    e.currentTarget.style.borderColor = 'rgba(125, 91, 68, 0.14)';
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = '0 3px 12px rgba(91, 67, 48, 0.055)';
                }}
            >
                <div
                    style={{
                        width: 64,
                        height: 64,
                        borderRadius: 25,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#A85F43',
                        background: 'linear-gradient(145deg, #fffefa 0%, #f1e8dc 100%)',
                        border: '1px solid rgba(168, 95, 67, 0.16)',
                        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9), 0 5px 14px rgba(118, 78, 53, 0.10)',
                    }}
                >
                    {SemanticDesktopGlyph({ id: item.id, size: 34 }) ?? (React.isValidElement(item.icon)
                        ? React.cloneElement(item.icon as React.ReactElement<{ size?: number; color?: string }>, {
                              size: 32,
                              color: '#fff',
                          })
                        : item.icon)}
                </div>
                <BilingualLabel labelKey={labelKey} label={item.label} />
            </button>
        </div>
    );
};

export default Desktop;
