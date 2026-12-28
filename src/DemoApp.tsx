import { useState } from 'react';
import { DemoGraphStudio, useDemoGraph } from './DemoGraphStudio';
import { DemoDesignStudio, isStudioKind, useDemoDrafts } from './DemoDesignStudio';
import { DEMO_COMPONENT_CATALOG } from './demo-component-catalog';
import { DEMO_WIKI_ARTICLES, searchDemoWiki } from './demo-wiki';
import { ArrowLeft, ArrowRight, Blocks, BookOpen, BrainCircuit, Compass, Grid2X2, LockKeyhole, Menu, Monitor, Search, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { buildDemoNavigation, searchDemoWorkspaceItems, type DemoNavigationItem } from './navigation/demo-navigation';
import { getDemoItemPresentation } from './navigation/demo-item-presentation';
import { resolveRouteCapability } from './navigation/route-capabilities';
import './demo.css';

import { getDemoTabDescription, getDemoWorkspacePresentation } from './navigation/demo-workspace-presentation';

const WORKSPACE_LABELS: Record<string, string> = {
    workspace: getDemoWorkspacePresentation('workspace').label,
    'cognitive-lab': getDemoWorkspacePresentation('cognitive-lab').label,
    agents: getDemoWorkspacePresentation('agents').label,
    knowledge: getDemoWorkspacePresentation('knowledge').label,
    engineering: getDemoWorkspacePresentation('engineering').label,
    administration: getDemoWorkspacePresentation('administration').label,
    additional: 'Additional',
};
const WORKSPACE_ICONS = [Grid2X2, BrainCircuit, Users, BookOpen, Blocks, ShieldCheck];
const navigation = buildDemoNavigation();

function humanize(value: string): string {
    return value.split(/[-_]/g).filter(Boolean).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}


function DemoComponentCatalog() {
    const statusLabels: Record<string, string> = {
        'partially-implemented': 'Partially implemented',
        'spec-ready': 'Spec ready',
        'not-started': 'Not started',
        'in-progress': 'In progress',
    };
    return (
        <section className="demo-component-catalog">
            <div className="demo-page-heading">
                <p className="demo-eyebrow">PUBLIC COMPONENT PASSPORTS</p>
                <h1>Component Registry</h1>
                <p>A curated, read-only overview of the eight tracked product components. Status dimensions are independent; an implementation status does not imply documentation approval.</p>
            </div>
            <div className="demo-component-grid">
                {DEMO_COMPONENT_CATALOG.map((component) => (
                    <article className="demo-component-card" key={component.id}>
                        <div className="demo-component-card-top"><span>{component.category}</span><span className={`demo-lifecycle lifecycle-${component.lifecycle}`}>{component.lifecycle}</span></div>
                        <h2>{component.name}</h2>
                        <p>{component.summary}</p>
                        <div className="demo-component-statuses">
                            <div><small>Documentation</small><b>{statusLabels[component.statuses.documentation] ?? humanize(component.statuses.documentation)}</b></div>
                            <div><small>Repository audit</small><b>{humanize(component.statuses.repositoryAudit)}</b></div>
                            <div><small>Implementation</small><b>{statusLabels[component.statuses.implementation] ?? humanize(component.statuses.implementation)}</b></div>
                            <div><small>Menu</small><b>{humanize(component.statuses.menu)}</b></div>
                        </div>
                    </article>
                ))}
            </div>
            <p className="demo-component-disclaimer">Public metadata only · No internal notes, source paths, document references, user records or live runtime data are included.</p>
        </section>
    );
}

function DemoWiki() {
    const [query, setQuery] = useState('');
    const [selectedId, setSelectedId] = useState('overview');
    const matches = searchDemoWiki(query);
    const selected = DEMO_WIKI_ARTICLES.find((article) => article.id === selectedId) ?? matches[0] ?? DEMO_WIKI_ARTICLES[0];

    return (
        <section className="demo-wiki">
            <div className="demo-page-heading">
                <p className="demo-eyebrow">PUBLIC KNOWLEDGE BASE</p>
                <h1>SuperAgents OS Wiki</h1>
                <p>A curated introduction to the product, its concepts and the boundaries of this public explorer.</p>
            </div>
            <label className="demo-search demo-wiki-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search public Wiki articles" /></label>
            <div className="demo-wiki-layout">
                <nav className="demo-wiki-index" aria-label="Wiki articles">
                    {matches.map((article) => <button key={article.id} className={selected?.id === article.id ? 'is-active' : ''} onClick={() => setSelectedId(article.id)}>
                        <small>{article.section}</small><b>{article.title}</b><span>{article.summary}</span>
                    </button>)}
                    {matches.length === 0 && <p className="demo-empty">No matching articles.</p>}
                </nav>
                {selected ? <article className="demo-wiki-article">
                    <p className="demo-eyebrow">{selected.section}</p>
                    <h2>{selected.title}</h2>
                    <p className="demo-wiki-summary">{selected.summary}</p>
                    {selected.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
                    {selected.bullets && <ul>{selected.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
                    <p className="demo-wiki-note">Curated public content · Read-only · Separate from the local application Wiki.</p>
                </article> : null}
            </div>
        </section>
    );
}

function DemoNotice({ item }: { item: DemoNavigationItem }) {
    const decision = resolveRouteCapability('demo', item.id);
    const presentation = getDemoItemPresentation(item);
    return (
        <section className="demo-notice" aria-live="polite">
            <div className="demo-notice-icon"><LockKeyhole size={22} /></div>
            <p className="demo-eyebrow">PUBLIC DEMO · PREVIEW MODE</p>
            <span className={`demo-item-status status-${presentation.status}`}>{presentation.label}</span>
            <h1>{presentation.label}</h1>
            <p className="demo-lead">{presentation.description}</p>
            <p className="demo-muted">{decision.allowed ? 'Approved limited demo presentation.' : decision.reason}</p>
            <div className="demo-notice-rule" />
            <div className="demo-requirement">
                <ShieldCheck size={18} />
                <span>This preview never starts the local runtime, connects to AI providers, reads local files or accepts API keys.</span>
            </div>
            <p className="demo-muted">The operational panel remains available in the local PC application. This page is a navigation and product-exploration preview, not a live instance.</p>
        </section>
    );
}

export default function DemoApp() {
    const [drafts, setDrafts] = useDemoDrafts();
    const [graph, setGraph] = useDemoGraph();
    const [workspaceId, setWorkspaceId] = useState<string | null>(null);
    const [tabId, setTabId] = useState<string | null>(null);
    const [activeItem, setActiveItem] = useState<DemoNavigationItem | null>(null);
    const [query, setQuery] = useState('');
    const [mobileOpen, setMobileOpen] = useState(false);
    const workspace = navigation.find((entry) => entry.id === workspaceId) ?? null;
    const activeTab = workspace?.tabs.find((tab) => tab.id === tabId) ?? workspace?.tabs[0] ?? null;
    const term = query.trim().toLowerCase();
    const filteredItems = !activeTab
        ? []
        : term && workspace
            ? searchDemoWorkspaceItems(workspace, term)
            : activeTab.items.map((item) => ({ item, tabId: activeTab.id, tabLabel: activeTab.label }));

    const openWorkspace = (id: string) => {
        const next = navigation.find((entry) => entry.id === id);
        setWorkspaceId(id);
        setTabId(next?.tabs[0]?.id ?? null);
        setActiveItem(null);
        setQuery('');
        setMobileOpen(false);
    };

    const openItem = (item: DemoNavigationItem) => {
        setActiveItem(item);
        setMobileOpen(false);
    };

    return (
        <div className="demo-shell">
            <aside className={`demo-sidebar ${mobileOpen ? 'is-open' : ''}`}>
                <div className="demo-brand"><div className="demo-brand-mark"><Sparkles size={19} /></div><span>SuperAgents <b>OS</b></span></div>
                <div className="demo-sidebar-caption">PUBLIC EXPLORER</div>
                <button className={`demo-nav-home ${workspaceId === null ? 'is-active' : ''}`} onClick={() => { setWorkspaceId(null); setActiveItem(null); setMobileOpen(false); }}>
                    <Compass size={17} /> Overview
                </button>
                <div className="demo-sidebar-caption">WORKSPACES</div>
                <nav className="demo-workspace-list" aria-label="Workspaces">
                    {navigation.map((entry, index) => {
                        const Icon = WORKSPACE_ICONS[index % WORKSPACE_ICONS.length] ?? Grid2X2;
                        return <button key={entry.id} className={`demo-workspace-link ${workspaceId === entry.id ? 'is-active' : ''}`} onClick={() => openWorkspace(entry.id)}>
                            <Icon size={17} /><span>{WORKSPACE_LABELS[entry.id] ?? humanize(entry.id)}</span><small>{entry.itemCount}</small>
                        </button>;
                    })}
                </nav>
                <div className="demo-sidebar-footer"><Monitor size={15} /><span>Local-first product · Demo only</span></div>
            </aside>

            {mobileOpen && <button className="demo-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}

            <main className="demo-main">
                <header className="demo-topbar">
                    <button className="demo-icon-button demo-mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={19} /></button>
                    <div className="demo-breadcrumb">SuperAgents OS <span>/</span> {workspace ? WORKSPACE_LABELS[workspace.id] ?? humanize(workspace.id) : 'Overview'}</div>
                    <div className="demo-preview-pill"><span /> Public explorer</div>
                </header>

                <div className="demo-content">
                    {activeItem ? <>
                        <button className="demo-back-link" onClick={() => setActiveItem(null)}><ArrowLeft size={16} /> Back to {WORKSPACE_LABELS[workspace?.id ?? ''] ?? 'workspace'}</button>
                        {activeItem.kind === 'component-passport' ? <DemoComponentCatalog /> : activeItem.id === 'wiki' ? <DemoWiki /> : activeItem.id === 'graph-studio' ? <DemoGraphStudio graph={graph} setGraph={setGraph} /> : isStudioKind(activeItem.id) ? <DemoDesignStudio key={activeItem.id} kind={activeItem.id} drafts={drafts} setDrafts={setDrafts} /> : <DemoNotice item={activeItem} />}
                    </> : workspace ? <>
                        <div className="demo-page-heading">
                            <p className="demo-eyebrow">WORKSPACE</p>
                            <h1>{WORKSPACE_LABELS[workspace.id] ?? humanize(workspace.id)}</h1>
                            <p>{getDemoWorkspacePresentation(workspace.id).description}</p>
                        </div>
                        <div className="demo-tabs" role="tablist" aria-label="Workspace sections">
                            {workspace.tabs.map((tab) => <button key={tab.id} role="tab" aria-selected={activeTab?.id === tab.id} className={activeTab?.id === tab.id ? 'is-active' : ''} onClick={() => { setTabId(tab.id); setQuery(''); }}>{tab.label}</button>)}
                        </div>
                        <p className="demo-tab-description">{activeTab ? getDemoTabDescription(workspace.id, activeTab.id) : ''}</p>
                        <label className="demo-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search all sections in this workspace" /></label>
                        <div className="demo-route-grid">
                            {filteredItems.map(({ item, tabId: resultTabId, tabLabel }) => {
                                const presentation = getDemoItemPresentation(item);
                                return <button key={item.id} className="demo-route-card" onClick={() => { setTabId(resultTabId); openItem(item); }}>
                                    <span className="demo-route-icon"><Blocks size={18} /></span><span className="demo-route-copy"><b>{presentation.label}</b><small>{tabLabel}</small><small>{(isStudioKind(item.id) || item.id === 'graph-studio') ? 'Interactive · session only' : presentation.status === 'curated-read-only' ? 'Curated · read-only' : presentation.status === 'disabled-placeholder' ? 'Disabled in public demo' : 'Local feature · preview only'}</small><small className="demo-route-description">{presentation.description}</small></span><ArrowRight size={16} className="demo-route-arrow" />
                                </button>;
                            })}
                            {filteredItems.length === 0 && <p className="demo-empty">No matching entries in this section.</p>}
                        </div>
                    </> : <>
                        <div className="demo-hero">
                            <div className="demo-hero-copy"><p className="demo-eyebrow">A COGNITIVE-PROCESSES LAB</p><h1>Explore the whole<br /><em>SuperAgents OS.</em></h1><p>Navigate the product architecture, discover its workspaces and inspect the capabilities planned for the local-first system.</p><div className="demo-hero-note"><ShieldCheck size={17} /> Safe public preview — no real data, credentials or provider calls.</div></div>
                            <div className="demo-hero-art"><div className="demo-orbit orbit-one" /><div className="demo-orbit orbit-two" /><div className="demo-orbit-core"><Sparkles size={34} /></div><span className="orbit-node node-one" /><span className="orbit-node node-two" /><span className="orbit-node node-three" /></div>
                        </div>
                        <div className="demo-section-heading"><div><p className="demo-eyebrow">THE SYSTEM</p><h2>Six connected workspaces</h2></div><span>{navigation.length} areas</span></div>
                        <div className="demo-workspace-grid">
                            {navigation.map((entry, index) => {
                                const Icon = WORKSPACE_ICONS[index % WORKSPACE_ICONS.length] ?? Grid2X2;
                                return <button key={entry.id} className="demo-workspace-card" onClick={() => openWorkspace(entry.id)}>
                                    <span className="demo-card-icon"><Icon size={20} /></span><span className="demo-card-count">{entry.itemCount} entries</span><b>{WORKSPACE_LABELS[entry.id] ?? humanize(entry.id)}</b><p>{getDemoWorkspacePresentation(entry.id).description}</p><span className="demo-card-link">Explore workspace <ArrowRight size={15} /></span>
                                </button>;
                            })}
                        </div>
                    </>}
                    <footer className="demo-footer">SuperAgents OS · Open-source · Local-first · Public demonstration</footer>
                </div>
            </main>
        </div>
    );
}
