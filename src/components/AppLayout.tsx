import React, { lazy, Suspense, useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
// Route transitions use CSS animation instead of framer-motion to keep ~50KB gzip off the critical path.
// CommandPalette is lazy-loaded (below) so its framer-motion import stays off
// the initial critical path; the hook lives in hooks/useCommandPalette.ts.
import { History, Search, Menu } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { BottomNav } from './Layout/BottomNav';
import { useResponsive } from './Layout/ResponsiveShell';
import { AppRoutes } from '../routes';
import { GlobalErrorBoundary } from './GlobalErrorBoundary';
import AlertLayer from './AlertLayer/AlertLayer';
import ToolApprovalLayer from './ToolApprovalLayer/ToolApprovalLayer';
import { useCommandPalette } from '../hooks/useCommandPalette';
import { Breadcrumbs } from './Common/Breadcrumbs';
import { LazyOnboardingWizard } from './OnboardingWizard/lazy-onboarding-wizard';
import { KeyboardShortcutsModal } from './Common/KeyboardShortcutsModal';
import { CONFIG } from '../kernel/instances';
import ChatDock from './ChatDock/ChatDock';
import { safeClone } from '../shared/utils/safe-json';
import { flattenFeatureFlags } from '../kernel/utils/feature-flags';
import { eventBus, EVENTS } from '../kernel/instances';
import { settingsService, groupManager } from '../kernel/instances';
import { assistantViewService } from '../kernel/instances/services-core';
import { useUiPreferences } from '../stores/uiPreferencesStore';
import { setLanguage, type TranslationKey } from '../i18n/translations';
import { useTranslation } from '../i18n/useTranslation';
import { useChatStoreHydration } from '../stores/useChatStore';
import { NAV_SECTIONS } from '../route-registry';
import { LayoutProvider } from './Layout/LayoutContext';
import { LayoutSelector } from './Layout/LayoutSelector';
import { NextActionPredictions } from './Layout/NextActionPredictions';

const LazyCommandPalette = lazy(() =>
    import('./CommandPalette').then((m) => ({ default: m.CommandPalette })),
);

const navLabelKey: Record<string, TranslationKey> = {};
for (const section of NAV_SECTIONS) {
    navLabelKey[section.id] = section.labelKey;
    for (const item of section.items) {
        navLabelKey[item.id] = item.labelKey;
    }
}

export const AppLayout: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { t } = useTranslation();
    const activeTab = location.pathname.split('/')[1] || 'dashboard';
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);
    const [runtimeStatus, setRuntimeStatus] = useState<'online' | 'degraded' | 'offline'>('online');
    const { isOpen: isPaletteOpen, open: openPalette, close: closePalette } = useCommandPalette();
    const { isDesktop, isMobile } = useResponsive();
    const { setTheme } = useUiPreferences();
    // theme-init runs before React mounts; never fall back to a stale persisted
    // Zustand value or the former dark default if the document attribute is absent.
    const [currentTheme, setCurrentTheme] = useState(
        () => document.documentElement.getAttribute('data-theme') || 'light',
    );
    const handleThemeChange = useCallback(
        (newTheme: string) => {
            setCurrentTheme(newTheme);
            setTheme(newTheme);
            document.documentElement.setAttribute('data-theme', newTheme);
            try {
                const s = settingsService.getSettings();
                if (s.theme !== newTheme)
                    settingsService.updateSettings({ theme: newTheme as typeof s.theme });
            } catch {
                /* settingsService may not be ready */
            }
        },
        [setTheme],
    );
    const [featureFlags, setFeatureFlags] = useState<Record<string, boolean>>(
        () => flattenFeatureFlags(safeClone(CONFIG.featureFlags)),
    );

    const [shortcutsOpen, setShortcutsOpen] = useState(false);
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            const target = e.target;
            const isEditing = target instanceof HTMLElement && (
                target.isContentEditable ||
                target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]') !== null
            );
            if (
                e.key === '?' &&
                !e.defaultPrevented &&
                !e.ctrlKey &&
                !e.metaKey &&
                !e.altKey &&
                !isEditing
            ) {
                e.preventDefault();
                setShortcutsOpen((prev) => !prev);
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, []);

    useEffect(() => {
        const check = () => {
            const keys = groupManager?.getAllKeys?.() || [];
            const active = keys.filter((k) => k.status === 'active').length;
            if (active === 0) setRuntimeStatus('offline');
            else if (
                keys.some(
                    (k) => k.status === 'active' && (k.stats?.extended?.reputationScore || 0) < 0.3,
                )
            )
                setRuntimeStatus('degraded');
            else setRuntimeStatus('online');
        };
        check();
        const unsub = eventBus.on(EVENTS.KEY_STATE_CHANGED, check);
        return () => unsub();
    }, []);

    useEffect(() => {
        const unsub = eventBus.on(EVENTS.SETTINGS_UPDATED, () => {
            setFeatureFlags(flattenFeatureFlags(safeClone(CONFIG.featureFlags)));
        });
        return () => unsub();
    }, []);

    useEffect(() => {
        const unsub = eventBus.on(EVENTS.NAVIGATE, (target: string) => {
            // Event payloads may already be absolute app paths (e.g. /components).
            // Prefixing those with another slash creates a protocol-relative URL
            // (//components), which the desktop/webview host correctly rejects.
            navigate(`/${target.replace(/^\/+/, '')}`);
        });
        return () => {
            unsub();
        };
    }, [navigate]);

    useEffect(() => {
        const s = settingsService.getSettings();
        setCurrentTheme(s.theme);
        document.documentElement.dataset.theme = s.theme;
        document.documentElement.dataset.highContrast = s.themeConfig?.highContrast
            ? 'true'
            : 'false';
        document.documentElement.lang = s.language;
        setLanguage(s.language === 'ru' ? 'ru' : 'en');

        const unsub = settingsService.subscribe((settings) => {
            setCurrentTheme(settings.theme);
            document.documentElement.dataset.theme = settings.theme;
            document.documentElement.dataset.highContrast = settings.themeConfig?.highContrast
                ? 'true'
                : 'false';
            document.documentElement.lang = settings.language;
            setLanguage(settings.language === 'ru' ? 'ru' : 'en');
        });
        return () => {
            unsub();
        };
    }, []);

    useChatStoreHydration();

    // The assistant knows where the operator is looking — it answers most
    // questions about the screen that is open right now.
    useEffect(() => {
        const panelId = activeTab === 'dashboard' ? 'dashboard' : activeTab;
        assistantViewService.setView({
            route: location.pathname,
            panelId,
        });
    }, [location.pathname, activeTab]);

    const handleNavigate = useCallback(
        (path: string) => {
            // Sidebar items may provide either `components` or `/components`.
            // Normalize to exactly one leading slash so navigation stays in-app.
            navigate(`/${path.replace(/^\/+/, '')}`);
        },
        [navigate],
    );

    return (
        <GlobalErrorBoundary>
            <a
                href="#main-content"
                className="skip-nav"
                style={{
                    position: 'absolute',
                    left: '-9999px',
                    top: 0,
                    zIndex: 9999,
                    padding: '0.5rem 1rem',
                    background: 'var(--bg-panel)',
                    color: 'var(--text-main)',
                    textDecoration: 'none',
                    fontSize: '0.875rem',
                }}
                onFocus={(e) => {
                    (e.target as HTMLElement).style.left = '0';
                }}
                onBlur={(e) => {
                    (e.target as HTMLElement).style.left = '-9999px';
                }}
            >
                {t('nav.skip_to_content')}
            </a>
            <div id="app-wrapper" className="app-container">
                <LayoutProvider>
                    <Sidebar
                        isCollapsed={isSidebarCollapsed}
                        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
                        mobileMenuOpen={mobileMenuOpen}
                        onMobileMenuClose={closeMobileMenu}
                        activeTab={activeTab}
                        onNavigate={handleNavigate}
                        runtimeStatus={runtimeStatus}
                        isDesktop={isDesktop}
                        featureFlags={featureFlags}
                        t={t}
                        navLabelKey={navLabelKey}
                    />

                    <main id="main-content" className="main-content">
                        <header className="content-header">
                            {!isDesktop && (
                                <button
                                    onClick={() => setMobileMenuOpen(true)}
                                    style={{
                                        background: 'none',
                                        border: 'none',
                                        color: 'var(--text-muted)',
                                        cursor: 'pointer',
                                        padding: '0.25rem',
                                        marginRight: '0.5rem',
                                    }}
                                    aria-label={t('nav.open_menu')}
                                    data-sidebar-trigger
                                >
                                    <Menu size={20} />
                                </button>
                            )}
                            <button
                                onClick={openPalette}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.5rem',
                                    background: 'var(--surface-alt)',
                                    border: '1px solid var(--border-default)',
                                    borderRadius: 8,
                                    padding: '0.4rem 0.875rem',
                                    cursor: 'pointer',
                                    color: 'var(--text-muted)',
                                    minWidth: 220,
                                }}
                                aria-label={t('palette.placeholder')}
                            >
                                <Search size={16} />
                                <span style={{ flex: 1, textAlign: 'left', fontSize: '0.875rem' }}>
                                    {t('palette.placeholder')}
                                </span>
                                <kbd
                                    style={{
                                        padding: '0.1rem 0.35rem',
                                        background: 'var(--bg-panel)',
                                        border: '1px solid var(--border-default)',
                                        borderRadius: 4,
                                        fontSize: '0.68rem',
                                        fontFamily: 'monospace',
                                    }}
                                >
                                    ⌘K
                                </kbd>
                            </button>
                            <Breadcrumbs
                                path={location.pathname}
                                t={t as (key: TranslationKey) => string}
                            />
                            <div className="header-actions">
                                <LayoutSelector />
                                <div className="session-timer">
                                    <History size={16} />
                                    <span>{t('nav.local_session')}</span>
                                </div>
                                <div className="user-profile">
                                    <div className="avatar" aria-hidden="true" />
                                    <span>{t('nav.operator')}</span>
                                </div>
                                <select
                                    value={currentTheme}
                                    onChange={(e) => handleThemeChange(e.target.value)}
                                    style={{
                                        background: 'var(--surface-alt)',
                                        border: '1px solid var(--border-default)',
                                        color: 'var(--text-muted)',
                                        borderRadius: 6,
                                        padding: '0.25rem 0.5rem',
                                        fontSize: '0.75rem',
                                        cursor: 'pointer',
                                        outline: 'none',
                                    }}
                                    aria-label={t('common.aria.theme')}
                                >
                                    <option value="dark">Dark</option>
                                    <option value="light">Light</option>
                                    <option value="cyberpunk">Cyberpunk</option>
                                    <option value="nature">Nature</option>
                                    <option value="ocean">Ocean</option>
                                    <option value="sunset">Sunset</option>
                                    <option value="high-contrast">High Contrast</option>
                                </select>
                                <button
                                    onClick={() => setShortcutsOpen(true)}
                                    style={{
                                        background: 'none',
                                        border: 'none',
                                        color: 'var(--text-muted)',
                                        cursor: 'pointer',
                                        padding: '0.25rem 0.5rem',
                                        fontSize: '0.85rem',
                                        fontWeight: 700,
                                        borderRadius: 6,
                                    }}
                                    title="Keyboard shortcuts"
                                    aria-label={t('common.aria.keyboard_shortcuts')}
                                >
                                    ?
                                </button>
                            </div>
                        </header>

                        <section className="content-viewport" style={isMobile ? { paddingBottom: 'calc(72px + env(safe-area-inset-bottom, 0px))' } : undefined}>
                            <div
                                style={{
                                    position: 'absolute',
                                    top: '-10%',
                                    right: '-5%',
                                    width: '50vw',
                                    height: '50vw',
                                    background:
                                        'radial-gradient(circle, rgba(59,130,246,0.15) 0%, transparent 60%)',
                                    borderRadius: '50%',
                                    filter: 'blur(60px)',
                                    pointerEvents: 'none',
                                    zIndex: 0,
                                    display: isDesktop ? 'block' : 'none',
                                }}
                            />
                            <div
                                style={{
                                    position: 'absolute',
                                    bottom: '-10%',
                                    left: '-5%',
                                    width: '40vw',
                                    height: '40vw',
                                    background:
                                        'radial-gradient(circle, rgba(168,85,247,0.1) 0%, transparent 60%)',
                                    borderRadius: '50%',
                                    filter: 'blur(60px)',
                                    pointerEvents: 'none',
                                    zIndex: 0,
                                    display: isDesktop ? 'block' : 'none',
                                }}
                            />

                            <div
                                key={activeTab}
                                className="route-enter-animation"
                                style={{
                                    display: 'block',
                                    overflow: 'visible',
                                    position: 'relative',
                                    zIndex: 10,
                                }}
                            >
                                <AppRoutes />
                            </div>
                        </section>
                        {activeTab !== 'debate' && <NextActionPredictions />}
                        <AlertLayer />
                        <ToolApprovalLayer />
                        <Suspense fallback={null}>
                            <LazyCommandPalette
                                open={isPaletteOpen}
                                onClose={closePalette}
                                t={t as (key: TranslationKey) => string}
                            />
                        </Suspense>
                        <Suspense fallback={null}>
                            <LazyOnboardingWizard t={t as (key: TranslationKey) => string} />
                        </Suspense>
                        <KeyboardShortcutsModal
                            isOpen={shortcutsOpen}
                            onClose={() => setShortcutsOpen(false)}
                        />
                        <ChatDock />
                    </main>
                    {isMobile && <BottomNav featureFlags={featureFlags} />}
                </LayoutProvider>
            </div>
        </GlobalErrorBoundary>
    );
};
