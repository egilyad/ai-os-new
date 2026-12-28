/**
 * BottomNav — Phase 3 Navigation (mobile, presentation only).
 *
 * 5 core actions (desktop sidebar 280px → mobile bottom nav 44px).
 * No kernel change — just route shortcuts. D panels stay desktop-recommended.
 */

import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { getNavigationSections } from '../../route-registry';
import { getMobileNavigationItems } from '../../navigation/mobile-navigation-shortcuts';
import { getNavigationItemPath } from '../../navigation/get-navigation-item-path';
import { useTranslation } from '../../i18n/useTranslation';
import { normalizeAppRoute } from '../../shared/utils/normalize-app-route';
import { isNavigationPathActive } from '../../navigation/is-navigation-path-active';

export const BottomNav: React.FC<{ featureFlags: Record<string, boolean> }> = ({ featureFlags }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { t } = useTranslation();
    const items = getMobileNavigationItems(getNavigationSections(), featureFlags);
    const active = normalizeAppRoute(location.pathname);

    return (
        <nav
            aria-label={t('nav.overview')}
            style={{
                position: 'fixed',
                left: 0,
                right: 0,
                bottom: 0,
                zIndex: 60,
                display: 'flex',
                justifyContent: 'space-around',
                alignItems: 'center',
                height: 'calc(56px + env(safe-area-inset-bottom, 0px))',
                boxSizing: 'border-box',
                padding: '0.25rem 0.25rem env(safe-area-inset-bottom, 0px)',
                background: 'var(--bg-sidebar, #FAF9F5)',
                borderTop: '1px solid var(--border, rgba(125, 91, 68, 0.16))',
                backdropFilter: 'blur(12px)',
            }}
        >
            {items.map((it) => {
                const path = getNavigationItemPath(it);
                const label = it.label ?? t(it.labelKey);
                const isActive = isNavigationPathActive(active, path) ||
                    (it.id === 'dashboard' && active === '/dashboard');
                return (
                    <button
                        key={it.id}
                        onClick={() => navigate(path)}
                        aria-label={label}
                        aria-current={isActive ? 'page' : undefined}
                        style={{
                            flex: 1,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 2,
                            padding: '0.35rem 0',
                            background: 'transparent',
                            border: 'none',
                            color: isActive ? 'var(--accent, #A85F43)' : 'var(--text-muted, #81756b)',
                            cursor: 'pointer',
                            minHeight: 44,
                            minWidth: 0,
                            fontSize: '0.68rem',
                            fontWeight: isActive ? 700 : 600,
                        }}
                    >
                        {it.icon}
                        <span style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
                    </button>
                );
            })}
        </nav>
    );
};
