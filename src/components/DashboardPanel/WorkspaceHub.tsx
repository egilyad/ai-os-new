import React, { useMemo } from 'react';
import { ArrowUpRight, Brain, BookOpen, Bot, Code2, Home, Layers, Settings } from 'lucide-react';
import { NAV_SECTIONS, getNavigationSections } from '../../route-registry';
import { buildSidebarWorkspaces } from '../../navigation/sidebar-workspaces';
import { usePluginNavigationVersion } from '../../navigation/use-plugin-navigation';
import { useTranslation } from '../../i18n/useTranslation';
import './workspace-hub.css';

interface WorkspaceHubProps {
    onNavigate: (page: string) => void;
}

const WORKSPACE_PRESENTATION = [
    { id: 'workspace', title: 'hub.workspace.workspace', description: 'hub.description.workspace', icon: Home, accent: '#C96442' },
    { id: 'cognitive-lab', title: 'hub.workspace.cognitive_lab', description: 'hub.description.cognitive_lab', icon: Brain, accent: '#8B6BC8' },
    { id: 'agents', title: 'hub.workspace.agents', description: 'hub.description.agents', icon: Bot, accent: '#C17A4A' },
    { id: 'knowledge', title: 'hub.workspace.knowledge', description: 'hub.description.knowledge', icon: BookOpen, accent: '#4C927B' },
    { id: 'engineering', title: 'hub.workspace.engineering', description: 'hub.description.engineering', icon: Code2, accent: '#6486A8' },
    { id: 'administration', title: 'hub.workspace.administration', description: 'hub.description.administration', icon: Settings, accent: '#A17D56' },
] as const;

const WorkspaceHub: React.FC<WorkspaceHubProps> = ({ onNavigate }) => {
    const { t } = useTranslation();
    const pluginNavigationVersion = usePluginNavigationVersion();
    const workspaces = useMemo(
        () => {
            void pluginNavigationVersion;
            return buildSidebarWorkspaces(NAV_SECTIONS, getNavigationSections());
        },
        [pluginNavigationVersion],
    );
    const workspaceById = new Map(workspaces.map((workspace) => [workspace.id, workspace]));

    return (
        <section className="sa-workspace-hub" aria-label={t('hub.aria_label')}>
            <header className="sa-workspace-hub__intro">
                <div className="sa-workspace-hub__eyebrow">
                    <Layers size={15} aria-hidden="true" />
                    <span>SUPERAGENTS OS</span>
                </div>
                <h1>{t('hub.title')}</h1>
                <p>{t('hub.subtitle')}</p>
            </header>

            <div className="sa-workspace-hub__grid">
                {WORKSPACE_PRESENTATION.map((presentation, index) => {
                    const workspace = workspaceById.get(presentation.id);
                    if (!workspace) return null;
                    const moduleCount = workspace.sections.reduce((total, section) => total + section.items.length, 0);
                    const Icon = presentation.icon;
                    return (
                        <article
                            className="sa-workspace-card"
                            key={presentation.id}
                            style={{ '--workspace-accent': presentation.accent } as React.CSSProperties}
                        >
                            <button
                                type="button"
                                className="sa-workspace-card__main"
                                onClick={() => {
                                    const entryRoute = workspace.entryRouteId ?? workspace.sections.flatMap((section) => section.items)[0]?.id;
                                    if (entryRoute) onNavigate(entryRoute);
                                }}
                                aria-label={`${t(presentation.title)} — ${t('hub.open')}`}
                            >
                                <span className="sa-workspace-card__icon"><Icon size={22} aria-hidden="true" /></span>
                                <span className="sa-workspace-card__number">0{index + 1}</span>
                                <span className="sa-workspace-card__title">{t(presentation.title)}</span>
                                <span className="sa-workspace-card__description">{t(presentation.description)}</span>
                                <span className="sa-workspace-card__meta">
                                    {t('hub.section_count', { count: workspace.sections.length })} · {t('hub.module_count', { count: moduleCount })}
                                </span>
                                <span className="sa-workspace-card__open">{t('hub.open')} <ArrowUpRight size={15} /></span>
                            </button>
                            <div className="sa-workspace-card__sections" aria-label={t('hub.key_sections')}>
                                {workspace.sections.slice(0, 3).map((section) => {
                                    const firstItem = section.items[0];
                                    if (!firstItem) return null;
                                    return (
                                        <button
                                            type="button"
                                            key={section.id}
                                            onClick={() => onNavigate(firstItem.id)}
                                            title={firstItem.label ?? t(firstItem.labelKey)}
                                        >
                                            {firstItem.label ?? t(firstItem.labelKey)}
                                        </button>
                                    );
                                })}
                            </div>
                        </article>
                    );
                })}
            </div>
        </section>
    );
};

export default WorkspaceHub;
