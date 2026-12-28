import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, PanelRightOpen, PanelRightClose, ChevronDown } from 'lucide-react';
import { MOBILE_NAVIGATION_DRAWER_ID } from './Layout/MobileMenuTrigger';
import { motion } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import type { TranslationKey } from '../i18n/translations';
import { sectionVisual } from '../navigation-visuals';
import { getNavigationSections, NAV_SECTIONS } from '../route-registry';
import { buildSidebarWorkspaces } from '../navigation/sidebar-workspaces';
import { filterSidebarWorkspaces } from '../navigation/filter-sidebar-workspaces';
import { getCompactNavigationLabel } from '../navigation/compact-navigation-label';
import { getNavigationItemPath } from '../navigation/get-navigation-item-path';
import {
    getPinned,
    getRecent,
    saveRecentPaths,
    savePinned,
    SIDEBAR_PINNED_UPDATED_EVENT,
    getCollapsedSections,
    saveCollapsedSections,
    getCollapsedWorkspaces,
    saveCollapsedWorkspaces,
} from './Sidebar/sidebar-utils';
import { QuickAccess } from './Sidebar/QuickAccess';
import { NavBadge } from './Sidebar/NavBadge';
import { useNavBadgeSubscriptions } from './Sidebar/useNavBadgeSubscriptions';
import { usePluginNavigationVersion } from '../navigation/use-plugin-navigation';
import { pruneQuickAccessRoutes } from './Sidebar/quick-access-routes';
import { getSidebarSectionContentId } from '../navigation/sidebar-accessibility';
import { isNavigationPathActive } from '../navigation/is-navigation-path-active';

interface SidebarProps {
    isCollapsed: boolean;
    onToggleCollapse: () => void;
    mobileMenuOpen: boolean;
    onMobileMenuClose: () => void;
    activeTab: string;
    onNavigate: (path: string) => void;
    runtimeStatus: 'online' | 'degraded' | 'offline';
    isDesktop: boolean;
    featureFlags: Record<string, boolean>;
    t: (key: TranslationKey) => string;
    navLabelKey: Record<string, TranslationKey>;
}

export const Sidebar: React.FC<SidebarProps> = ({
    isCollapsed,
    onToggleCollapse,
    mobileMenuOpen,
    onMobileMenuClose,
    activeTab,
    onNavigate,
    runtimeStatus,
    isDesktop,
    featureFlags,
    t,
    navLabelKey,
}) => {
    const compact = isDesktop && isCollapsed;
    const [sidebarSearchQuery, setSidebarSearchQuery] = useState('');
    const [pinned, setPinned] = useState<string[]>(getPinned);
    const [collapsedSections, setCollapsedSections] = useState<Set<string>>(getCollapsedSections);
    const [collapsedWorkspaces, setCollapsedWorkspaces] = useState<Set<string>>(getCollapsedWorkspaces);
    const location = useLocation();
    const sidebarRef = useRef<HTMLElement | null>(null);
    const wasMobileMenuOpen = useRef(false);

    useEffect(() => {
        const syncPinned = () => setPinned(getPinned());
        const handleStorage = (event: StorageEvent) => {
            if (event.key === null || event.key === 'mavis:sidebar:pinned') syncPinned();
        };
        window.addEventListener('storage', handleStorage);
        window.addEventListener(SIDEBAR_PINNED_UPDATED_EVENT, syncPinned);
        return () => {
            window.removeEventListener('storage', handleStorage);
            window.removeEventListener(SIDEBAR_PINNED_UPDATED_EVENT, syncPinned);
        };
    }, []);

    useEffect(() => {
        if (isDesktop) {
            wasMobileMenuOpen.current = false;
            return;
        }
        if (!mobileMenuOpen) {
            if (wasMobileMenuOpen.current) {
                wasMobileMenuOpen.current = false;
                document.querySelector<HTMLElement>('[data-sidebar-trigger]')?.focus();
            }
            return;
        }

        const sidebarElement = sidebarRef.current;
        if (!sidebarElement) return;
        wasMobileMenuOpen.current = true;
        const getFocusable = () => Array.from(
            sidebarElement.querySelectorAll<HTMLElement>(
                'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ),
        ).filter((element) => element.getClientRects().length > 0);

        getFocusable()[0]?.focus();
        const handleDrawerKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onMobileMenuClose();
                return;
            }
            if (event.key !== 'Tab') return;
            const focusable = getFocusable();
            if (focusable.length === 0) {
                event.preventDefault();
                return;
            }
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (!first || !last) return;
            if (!sidebarElement.contains(document.activeElement)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
                return;
            }
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        };
        document.addEventListener('keydown', handleDrawerKeyDown);
        return () => document.removeEventListener('keydown', handleDrawerKeyDown);
    }, [isDesktop, mobileMenuOpen, onMobileMenuClose]);

    useNavBadgeSubscriptions();
    const pluginNavigationVersion = usePluginNavigationVersion();

    const query = sidebarSearchQuery.trim();
    const allNavWorkspaces = useMemo(
        () => {
            // Re-project when plugin navigation contributions change.
            void pluginNavigationVersion;
            return buildSidebarWorkspaces(NAV_SECTIONS, getNavigationSections());
        },
        [pluginNavigationVersion],
    );
    const routePaths = useMemo(() => Object.fromEntries(allNavWorkspaces.flatMap((workspace) =>
        workspace.sections.flatMap((section) => section.items.map((item) => [item.id, getNavigationItemPath(item)])),
    )), [allNavWorkspaces]);

    useEffect(() => {
        const nextPinned = pruneQuickAccessRoutes(getPinned(), routePaths, 'id');
        const nextRecent = pruneQuickAccessRoutes(getRecent(), routePaths, 'path');
        const currentPinned = getPinned();
        const currentRecent = getRecent();
        if (JSON.stringify(nextPinned) !== JSON.stringify(currentPinned)) {
            savePinned(nextPinned);
            setPinned(nextPinned);
        }
        if (JSON.stringify(nextRecent) !== JSON.stringify(currentRecent)) {
            saveRecentPaths(nextRecent);
        }
    }, [pluginNavigationVersion, routePaths]);
    const navWorkspaces = filterSidebarWorkspaces(
        allNavWorkspaces,
        query,
        (key) => t(key as TranslationKey),
    );

    const allSectionIds = navWorkspaces.flatMap((workspace) =>
        workspace.sections.map((section) => section.id),
    );
    const allWorkspaceIds = navWorkspaces.map((workspace) => workspace.id);

    // Keep the initial navigation quiet: users explicitly open each level.
    const toggleWorkspace = (workspaceId: string) => {
        setCollapsedWorkspaces((previous) => {
            const next = previous.has('*') ? new Set(allWorkspaceIds) : new Set(previous);
            if (next.has(workspaceId)) next.delete(workspaceId);
            else next.add(workspaceId);
            saveCollapsedWorkspaces(next);
            return next;
        });
    };

    const toggleSection = (sectionId: string) => {
        setCollapsedSections((previous) => {
            const next = previous.has('*') ? new Set(allSectionIds) : new Set(previous);
            if (next.has(sectionId)) next.delete(sectionId);
            else next.add(sectionId);
            saveCollapsedSections(next);
            return next;
        });
    };

    return (
        <>
            {!isDesktop && mobileMenuOpen && (
                <div
                    onClick={onMobileMenuClose}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 99,
                        background: 'rgba(0,0,0,0.5)',
                    }}
                />
            )}
            <aside
                id={MOBILE_NAVIGATION_DRAWER_ID}
                ref={sidebarRef}
                className={`sidebar ${compact ? 'collapsed' : ''}`}
                role={!isDesktop && mobileMenuOpen ? 'dialog' : undefined}
                aria-modal={!isDesktop && mobileMenuOpen ? true : undefined}
                aria-label={!isDesktop && mobileMenuOpen ? t('nav.overview') : undefined}
                style={
                    !isDesktop
                        ? {
                              display: mobileMenuOpen ? 'flex' : 'none',
                              position: 'fixed',
                              zIndex: 100,
                              height: '100dvh',
                              maxHeight: '100dvh',
                              boxSizing: 'border-box',
                              paddingBottom: 'env(safe-area-inset-bottom, 0px)',
                          }
                        : undefined
                }
            >
                <div className="sidebar-header">
                    {!isDesktop && (
                        <button
                            onClick={onMobileMenuClose}
                            style={{
                                background: 'none',
                                border: 'none',
                                color: 'var(--slate-400)',
                                cursor: 'pointer',
                                width: 44,
                                minWidth: 44,
                                minHeight: 44,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: 0,
                                marginRight: '0.5rem',
                            }}
                            aria-label={t('sidebar.close')}
                        >
                            <X size={20} />
                        </button>
                    )}
                    <div className="logo-container">
                        <img
                            src={`${import.meta.env.BASE_URL}superagents-mark.svg`}
                            alt="SuperAgents OS"
                            width={36}
                            height={36}
                            style={{ display: 'block', flexShrink: 0, borderRadius: 10 }}
                        />
                        {!compact && (
                            <span className="logo-text">
                                SUPER-AGENTS <span className="logo-suffix">OS</span>
                            </span>
                        )}
                    </div>
                    {isDesktop && (
                        <button
                            onClick={onToggleCollapse}
                            style={{
                                background: 'none',
                                border: 'none',
                                color: 'var(--slate-500)',
                                cursor: 'pointer',
                                padding: '0.5rem',
                                marginLeft: 'auto',
                            }}
                            aria-label={compact ? t('sidebar.expand') : t('sidebar.collapse')}
                        >
                            {compact ? (
                                <PanelRightOpen size={18} />
                            ) : (
                                <PanelRightClose size={18} />
                            )}
                        </button>
                    )}
                </div>

                <div style={{ padding: '0.5rem 1rem' }}>
                    <div
                        className="provider-search-wrapper"
                        style={{ marginBottom: '0.5rem', position: 'relative' }}
                    >
                        <Search className="provider-search-icon" size={16} />
                        <input
                            type="text"
                            placeholder={`${t('nav.search')} — ⌘K`}
                            aria-label={t('nav.search')}
                            value={sidebarSearchQuery}
                            onChange={(e) => setSidebarSearchQuery(e.target.value)}
                            className="provider-search-input"
                            style={{ fontSize: '0.8rem', paddingRight: 36 }}
                        />
                        {!compact && !sidebarSearchQuery && (
                            <span
                                style={{
                                    position: 'absolute',
                                    right: 8,
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    fontSize: '0.65rem',
                                    color: 'var(--slate-500)',
                                    border: '1px solid var(--border-default)',
                                    borderRadius: 4,
                                    padding: '1px 5px',
                                    lineHeight: 1.2,
                                    pointerEvents: 'none',
                                    background: 'var(--bg-panel)',
                                }}
                            >
                                ⌘K
                            </span>
                        )}
                    </div>
                </div>

                {!compact && !sidebarSearchQuery && (
                    <QuickAccess
                        pinned={pinned}
                        onTogglePin={(id) => {
                            const next = pinned.includes(id)
                                ? pinned.filter((p) => p !== id)
                                : [...pinned, id];
                            setPinned(next);
                            savePinned(next);
                        }}
                        activeTab={activeTab}
                        onNavigate={(id) => {
                            onNavigate(id);
                            onMobileMenuClose();
                        }}
                        navLabelKey={navLabelKey}
                        routePaths={routePaths}
                        t={t}
                    />
                )}

                <nav className="sidebar-nav">
                    {navWorkspaces.map((workspace) => (
                    <div key={workspace.id} role="group" aria-label={t(workspace.label)}>
                    {(() => {
                        const workspaceCollapsed = collapsedWorkspaces.has('*') || collapsedWorkspaces.has(workspace.id);
                        const hasSearch = query.length > 0;
                        const showWorkspaceSections = compact || hasSearch || !workspaceCollapsed;
                        return (
                            <>
                                {!compact && (
                                    <button
                                        type="button"
                                        className="nav-workspace-heading"
                                        onClick={() => toggleWorkspace(workspace.id)}
                                        aria-expanded={showWorkspaceSections}
                                        aria-controls={`workspace-${workspace.id}-sections`}
                                        aria-label={t(workspace.label)}
                                        title={showWorkspaceSections ? t('sidebar.collapse_section') : t('sidebar.expand_section')}
                                        style={{
                                            width: '100%', display: 'flex', alignItems: 'center',
                                            justifyContent: 'space-between', gap: 8,
                                            padding: '12px 12px 8px', border: 0,
                                            background: 'transparent', color: 'var(--slate-700)',
                                            fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.06em',
                                            textAlign: 'left', cursor: 'pointer',
                                        }}
                                    >
                                        <span>{t(workspace.label)}</span>
                                        <ChevronDown size={18} strokeWidth={2.4} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--slate-600)', transform: showWorkspaceSections ? 'none' : 'rotate(-90deg)', transition: 'transform 0.2s' }} />
                                    </button>
                                )}
                                <div id={`workspace-${workspace.id}-sections`} hidden={!showWorkspaceSections}>
                    {workspace.sections.map((section) => {
                        const sectionCollapsed = collapsedSections.has('*') || collapsedSections.has(section.id);
                        const hasSearch = query.length > 0;
                        const showItems = compact || hasSearch || !sectionCollapsed;
                        const visibleItems = section.items;
                        return (
                            <React.Fragment key={section.id}>
                                {!compact && (
                                    <button
                                        type="button"
                                        className="nav-section-header"
                                        onClick={() => toggleSection(section.id)}
                                        style={{
                                            width: '100%',
                                            border: 0,
                                            background: 'transparent',
                                            color: 'inherit',
                                            fontFamily: 'inherit',
                                            textAlign: 'left',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            userSelect: 'none',
                                        }}
                                        title={
                                            sectionCollapsed
                                                ? t('sidebar.expand_section')
                                                : t('sidebar.collapse_section')
                                        }
                                        aria-expanded={showItems}
                                        aria-controls={getSidebarSectionContentId(workspace.id, section.id)}
                                    >
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                                            {React.createElement(sectionVisual(section.id).icon, { size: 18, color: sectionVisual(section.id).color, strokeWidth: 1.8 })}
                                            {section.label ? t(section.label) : t(section.labelKey)}
                                        </span>
                                        <ChevronDown
                                            size={14}
                                            style={{
                                                color: 'var(--slate-600)',
                                                transform: sectionCollapsed && !hasSearch ? 'rotate(-90deg)' : 'none',
                                                transition: 'transform 0.2s',
                                            }}
                                        />
                                    </button>
                                )}
                                <div
                                    id={getSidebarSectionContentId(workspace.id, section.id)}
                                    role="group"
                                    aria-label={section.label ? t(section.label) : t(section.labelKey)}
                                    hidden={!showItems}
                                >
                                    {visibleItems.map((item) => {
                                        const isDisabled = !!(
                                            item.featureFlag && !featureFlags[item.featureFlag]
                                        );
                                        const isPlanned = item.status === 'planned';
                                        const itemLabel = item.label ?? t(item.labelKey);
                                        const compactContextLabel = getCompactNavigationLabel(
                                            t(workspace.label),
                                            section.label ? t(section.label) : t(section.labelKey),
                                            itemLabel,
                                        );
                                        return (
                                            <button
                                                key={item.id}
                                                onClick={() => {
                                                    if (!isDisabled) {
                                                        onNavigate(item.path ?? item.id);
                                                        onMobileMenuClose();
                                                    }
                                                }}
                                                className={`nav-item ${compact ? 'nav-item--compact' : ''} ${
                                                    activeTab === item.id ||
                                                    (item.path && isNavigationPathActive(location.pathname, item.path))
                                                        ? 'active'
                                                        : ''
                                                }`}
                                                data-workspace-id={workspace.id}
                                                data-tab-id={section.id}
                                                aria-current={
                                                    activeTab === item.id || (item.path && isNavigationPathActive(location.pathname, item.path)) ? 'page' : undefined
                                                }
                                                disabled={isDisabled}
                                                aria-label={compact ? compactContextLabel : itemLabel}
                                                title={
                                                    compact ? compactContextLabel : isPlanned
                                                        ? `${navLabelKey[item.id] ? t(navLabelKey[item.id]!) : itemLabel} — Planned`
                                                        : undefined
                                                }
                                                style={
                                                    {
                                                        '--active-color': item.color,
                                                        justifyContent: compact
                                                            ? 'center'
                                                            : 'flex-start',
                                                        opacity: isDisabled
                                                            ? 0.3
                                                            : isPlanned
                                                              ? 0.55
                                                              : 1,
                                                        cursor: isDisabled ? 'default' : 'pointer',
                                                    } as React.CSSProperties
                                                }
                                            >
                                                <span
                                                    className="nav-icon"
                                                    style={{ position: 'relative' }}
                                                >
                                                    {item.icon}
                                                    {!compact && <NavBadge routeId={item.id} />}
                                                </span>
                                                {!compact && (
                                                    <span
                                                        className="nav-label"
                                                        style={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: 6,
                                                            flex: 1,
                                                            minWidth: 0,
                                                        }}
                                                    >
                                                        <span
                                                            style={{
                                                                flex: 1,
                                                                overflow: 'hidden',
                                                                textOverflow: 'ellipsis',
                                                                whiteSpace: 'nowrap',
                                                            }}
                                                        >
                                                            {itemLabel}
                                                        </span>
                                                        {isPlanned && (
                                                            <span
                                                                style={{
                                                                    fontSize: '0.6rem',
                                                                    fontWeight: 700,
                                                                    color: 'var(--purple-muted)',
                                                                    border: '1px solid rgba(167,139,250,0.4)',
                                                                    borderRadius: 999,
                                                                    padding: '0 5px',
                                                                    lineHeight: '14px',
                                                                    flexShrink: 0,
                                                                }}
                                                            >
                                                                Planned
                                                            </span>
                                                        )}
                                                        {!isPlanned && item.experimental && (
                                                            <span
                                                                style={{
                                                                    fontSize: '0.6rem',
                                                                    fontWeight: 700,
                                                                    color: 'var(--warning)',
                                                                    border: '1px solid rgba(245,158,11,0.4)',
                                                                    borderRadius: 999,
                                                                    padding: '0 5px',
                                                                    lineHeight: '14px',
                                                                    flexShrink: 0,
                                                                }}
                                                            >
                                                                Beta
                                                            </span>
                                                        )}
                                                    </span>
                                                )}
                                                {!compact && activeTab === item.id && (
                                                    <motion.div
                                                        layoutId="active-pill"
                                                        className="active-pill"
                                                    />
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </React.Fragment>
                        );
                    })}
                                </div>
                            </>
                        );
                    })()}
                    </div>
                    ))}
                </nav>

                <div className="sidebar-footer">
                    <div className="system-status">
                        <div className={`status-indicator ${runtimeStatus}`} />
                        {!compact && (
                            <span role="status" aria-live="polite">
                                {runtimeStatus === 'offline'
                                    ? 'No providers'
                                    : runtimeStatus === 'degraded'
                                      ? 'Degraded'
                                      : t('nav.runtime_online')}
                            </span>
                        )}
                    </div>
                    {!compact && (
                        <div
                            style={{
                                fontSize: '0.65rem',
                                color: 'var(--slate-500)',
                                marginTop: 6,
                                textAlign: 'center',
                                opacity: 0.7,
                            }}
                        >
                            Press{' '}
                            <span
                                style={{
                                    border: '1px solid var(--border-default)',
                                    borderRadius: 3,
                                    padding: '0 4px',
                                    background: 'var(--bg-panel)',
                                }}
                            >
                                ⌘K
                            </span>{' '}
                            to search
                        </div>
                    )}
                </div>
            </aside>
        </>
    );
};
