import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import './styles/index.css';
import './theme-init'; // Must run before React mounts — applies the saved/default theme to <html>
import { runtime } from './kernel/runtime';
import { eventBus } from './kernel/instances';
import { defaultContainer } from './kernel/container';
import { registerDebateStoreAdapters } from './stores/register-debate-store-adapters';
import { BrowserRouter } from 'react-router-dom';

import ErrorBoundary from './components/Common/ErrorBoundary';

import { EVENTS } from './kernel/events/event-names';
import { rootLogger } from './kernel/services/logger-service';

const LOGGER = rootLogger.child('Main');

// Recover once from a stale Vite dynamic-import URL after a deployment.
// A short session guard prevents a permanently missing chunk from causing a reload loop.
const PRELOAD_RECOVERY_KEY = 'superagents-vite-preload-recovery';
const preloadErrorHandler = (event: Event) => {
    event.preventDefault();
    try {
        const lastRecovery = Number(sessionStorage.getItem(PRELOAD_RECOVERY_KEY));
        const now = Date.now();
        if (!Number.isFinite(lastRecovery) || now - lastRecovery > 60_000) {
            sessionStorage.setItem(PRELOAD_RECOVERY_KEY, String(now));
            window.location.reload();
            return;
        }
    } catch {
        // Storage may be unavailable in a restricted browser context.
    }
    console.error('[Vite] Dynamic import failed after the one-time recovery attempt.');
};
window.addEventListener('vite:preloadError', preloadErrorHandler);

// Global unhandled rejection handler — catches ONLY errors that somehow bypass
// both the runtime.start() try/catch and all service-level error handlers.
// Stored in variable so HMR dispose() can remove it.
const unhandledRejectionHandler = (event: PromiseRejectionEvent) => {
    if (event.defaultPrevented) return;
    console.error('[UnhandledRejection]', event.reason);
    eventBus.emit(EVENTS.NOTIFICATION, {
        message: `Unhandled async error: ${event.reason instanceof Error ? event.reason.message : String(event.reason)}`,
        type: 'error',
    });
    event.preventDefault();
};
window.addEventListener('unhandledrejection', unhandledRejectionHandler);

// EH6-04: sync exceptions outside the React tree (timers, raw listeners,
// workers) bypass ErrorBoundary — report them through the same channel
// (console + EventBus notification) as async rejections.
const globalErrorHandler = (event: ErrorEvent) => {
    if (event.defaultPrevented) return;
    const message = event.message || 'Unknown sync error';
    console.error('[UnhandledError]', event.error ?? message);
    eventBus.emit(EVENTS.NOTIFICATION, {
        message: `Unhandled error: ${message}`,
        type: 'error',
    });
};
window.addEventListener('error', globalErrorHandler);

// Memory monitor — logs every 30 seconds (DEV only)
let memTimer: ReturnType<typeof setInterval> | undefined;
if (
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    (import.meta.env as unknown as { VITE_DEBUG_MEMORY?: string }).VITE_DEBUG_MEMORY
) {
    let memCount = 0;
    memTimer = setInterval(() => {
        const mem = (
            performance as unknown as {
                memory?: { usedJSHeapSize: number; totalJSHeapSize: number };
            }
        ).memory;
        if (mem) {
            LOGGER.debug(
                'Main',
                `[Memory] heap: ${(mem.usedJSHeapSize / 1024 / 1024).toFixed(1)}MB / ${(mem.totalJSHeapSize / 1024 / 1024).toFixed(1)}MB`,
            );
        }
        memCount++;
        if (memCount > 10) {
            LOGGER.debug('Main', '[Memory] Still alive after 5 minutes');
            memCount = 0;
        }
    }, 30000);
    window.addEventListener('beforeunload', () => clearInterval(memTimer), { once: true });
}

// C2: Render shell immediately so user sees a loading state, then bootstrap async
const root = ReactDOM.createRoot(document.getElementById('root')!);

const bootSplash = (
    <div
        style={{
            display: 'flex',
            height: '100vh',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--bg-main)',
            color: 'var(--text-muted)',
            fontFamily: 'system-ui, sans-serif',
        }}
    >
        <div style={{ textAlign: 'center' }}>
            <div
                style={{
                    width: 32,
                    height: 32,
                    border: '3px solid var(--border-default)',
                    borderTopColor: 'var(--accent)',
                    borderRadius: '50%',
                    margin: '0 auto 1rem',
                    animation: 'spin 0.8s linear infinite',
                }}
            />
            <div style={{ fontSize: '0.85rem' }}>Initializing system...</div>
        </div>
    </div>
);

root.render(bootSplash);

// UI composition root: register zustand-backed debate store adapters into the
// DI container BEFORE runtime.start() so service-registration phases can resolve
// them via container tokens (kernel must not import src/stores/).
registerDebateStoreAdapters(defaultContainer);

try {
    const started = await runtime.start();
    if (!started && runtime.getStatus().phase === 'error') {
        throw new Error(runtime.getStatus().lastError ?? 'Runtime failed to start');
    }
} catch (e) {
    console.error('[BOOT] Runtime failed to start:', e);
    root.render(
        <div
            style={{
                display: 'flex',
                height: '100vh',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--slate-900)',
                color: 'var(--error)',
                fontFamily: 'system-ui, sans-serif',
                padding: '2rem',
                textAlign: 'center',
            }}
        >
            <div>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                    System failed to initialize
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--slate-400)' }}>
                    {e instanceof Error ? e.message : 'Unknown error'}
                </div>
            </div>
        </div>,
    );
    throw e;
}

root.render(
    <React.StrictMode>
        <ErrorBoundary name="Root" variant="page">
            <BrowserRouter basename={import.meta.env.BASE_URL}>
                <App />
            </BrowserRouter>
        </ErrorBoundary>
    </React.StrictMode>,
);

// Installable PWA support. The worker caches only the static shell and JS/CSS assets;
// IndexedDB, provider traffic, credentials and user data remain browser-local and uncached.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    const appBasePath = import.meta.env.BASE_URL;
    void navigator.serviceWorker
        .register(`${appBasePath}sw.js`, { scope: appBasePath })
        .catch((error: unknown) => console.warn('[PWA] Service worker registration failed:', error));
}

if (import.meta.hot) {
    import.meta.hot.dispose(() => {
        window.removeEventListener('unhandledrejection', unhandledRejectionHandler);
        window.removeEventListener('error', globalErrorHandler);
        window.removeEventListener('vite:preloadError', preloadErrorHandler);
        if (memTimer !== undefined) clearInterval(memTimer);
        (window as unknown as { __cleanupKeyStore?: () => void }).__cleanupKeyStore?.();
        runtime.shutdown();
    });
}

// Console helpers — dev only. In production these globals would expose
// kernel internals (including key counts) to any script on the page.
interface WindowDebug {
    __getState: () => Promise<Record<string, unknown>>;
    __checkConsistency: () => Promise<unknown>;
    __probeAll: () => Promise<unknown>;
}
if (import.meta.env.DEV) {
    const w = window as unknown as WindowDebug;
    w.__getState = async () => {
        const { kernel, keyService } = await import('./kernel/instances');
        const kState = kernel?.getState();
        const proj = (kState as unknown as Record<string, unknown>)?.['keys'] as
            Array<unknown> | undefined;
        const keys = keyService?.getKeys();
        return {
            keyServiceCount: Array.isArray(keys) ? keys.length : 0,
            projectionCount: Array.isArray(proj) ? proj.length : 0,
            providerCount: kState?.providers ? Object.keys(kState.providers).length : 0,
            dbsample:
                Array.isArray(keys) && keys.length > 0
                    ? keys.slice(0, 3).map((k) => `${k.provider}/${k.label}`)
                    : [],
        };
    };

    w.__checkConsistency = async () => {
        const { truthConsistencyMonitor, kernel } = await import('./kernel/instances');
        const kState = kernel?.getState();
        if (!kState) {
            LOGGER.warn('Main', '[Consistency] kernel not ready');
            return null;
        }
        const report = truthConsistencyMonitor?.check(kState.providers, {});
        LOGGER.info('Main', '[Consistency] Report', { value: JSON.stringify(report, null, 2) });
        return report;
    };

    w.__probeAll = async () => {
        const { probeService } = await import('./kernel/instances');
        if (probeService && typeof probeService.probeAll === 'function') {
            const result = await probeService.probeAll();
            LOGGER.info('Main', '[Probe] probeAll completed', { value: JSON.stringify(result) });
            return result;
        }
        LOGGER.warn('Main', '[Probe] probeService not available');
        return null;
    };
} // end dev-only console helpers
