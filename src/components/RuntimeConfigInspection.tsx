import React, { useState } from 'react';
import { CONFIG } from '../kernel/instances/infra';
import { routerService, settingsService } from '../kernel/instances/services-core';
import { runtime } from '../kernel/runtime';

type UnknownRecord = Record<string, unknown>;

type RuntimeConfigReport = {
    schemaVersion: 1;
    capturedAt: string;
    runtime: { ready: boolean; phase: string };
    embeddings: {
        source: 'EFFECTIVE_IN_MEMORY_CONFIG' | 'UNAVAILABLE';
        enabled: boolean | null;
        provider: string | null;
        model: string | null;
        dimensions: number | null;
        status: 'CONFIGURED' | 'DISABLED' | 'UNAVAILABLE';
    };
    fallback: {
        source: 'SAVED_SETTINGS' | 'UNAVAILABLE';
        enabled: boolean | null;
        chains: Record<string, Array<{ provider: string; model?: string }>>;
        modelDowngradeChains: Record<string, string[]>;
    };
    routing: {
        source: 'ROUTER_POLICY_SNAPSHOT' | 'UNAVAILABLE';
        activeProfile: string | null;
        weightProfiles: string[];
        note: string;
    };
    roles: {
        analyst: { status: 'NOT_VERIFIED'; reason: string };
        judge: { status: 'NOT_VERIFIED'; reason: string };
    };
    safety: {
        secretsIncluded: false;
        networkRequestsMade: false;
        providerCallsMade: false;
        credentialResolutionAttempted: false;
    };
};

const asRecord = (value: unknown): UnknownRecord | null =>
    value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as UnknownRecord)
        : null;

const asString = (value: unknown): string | null =>
    typeof value === 'string' && value.trim() ? value.trim() : null;

const asStringArray = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

function allowlistFallbackChains(value: unknown): RuntimeConfigReport['fallback']['chains'] {
    const record = asRecord(value);
    if (!record) return {};
    const result: RuntimeConfigReport['fallback']['chains'] = {};
    for (const [strategy, rawChain] of Object.entries(record)) {
        if (!Array.isArray(rawChain)) continue;
        result[strategy] = rawChain.flatMap((item) => {
            const entry = asRecord(item);
            const provider = asString(entry?.provider);
            const model = asString(entry?.model);
            if (!provider) return [];
            return [{ provider, ...(model ? { model } : {}) }];
        });
    }
    return result;
}

function allowlistDowngradeChains(value: unknown): Record<string, string[]> {
    const record = asRecord(value);
    if (!record) return {};
    return Object.fromEntries(
        Object.entries(record).flatMap(([model, chain]) =>
            Array.isArray(chain)
                ? [[model, chain.filter((item): item is string => typeof item === 'string')]]
                : [],
        ),
    );
}

export function buildAllowlistedRuntimeConfigReport(input: {
    ready: boolean;
    phase: string;
    embeddingConfig?: unknown;
    savedSettings?: unknown;
    routingSnapshot?: unknown;
    capturedAt?: string;
}): RuntimeConfigReport {
    const embedding = asRecord(input.embeddingConfig);
    const settings = asRecord(input.savedSettings);
    const hasSavedFallbackSettings =
        !!settings &&
        ['fallbackEnabled', 'fallbackChains', 'modelDowngradeChains'].some((key) => key in settings);
    const routing = asRecord(input.routingSnapshot);
    const enabled = typeof embedding?.enabled === 'boolean' ? embedding.enabled : null;
    const provider = asString(embedding?.provider);
    const model = asString(embedding?.model);
    const dimensions =
        typeof embedding?.dimensions === 'number' && Number.isFinite(embedding.dimensions)
            ? embedding.dimensions
            : null;

    return {
        schemaVersion: 1,
        capturedAt: input.capturedAt ?? new Date().toISOString(),
        runtime: { ready: input.ready, phase: input.phase },
        embeddings: {
            source: embedding ? 'EFFECTIVE_IN_MEMORY_CONFIG' : 'UNAVAILABLE',
            enabled,
            provider,
            model,
            dimensions,
            status: !embedding
                ? 'UNAVAILABLE'
                : enabled
                  ? 'CONFIGURED'
                  : 'DISABLED',
        },
        fallback: {
            source: hasSavedFallbackSettings ? 'SAVED_SETTINGS' : 'UNAVAILABLE',
            enabled:
                typeof settings?.fallbackEnabled === 'boolean' ? settings.fallbackEnabled : null,
            chains: hasSavedFallbackSettings ? allowlistFallbackChains(settings?.fallbackChains) : {},
            modelDowngradeChains: hasSavedFallbackSettings
                ? allowlistDowngradeChains(settings?.modelDowngradeChains)
                : {},
        },
        routing: {
            source: routing ? 'ROUTER_POLICY_SNAPSHOT' : 'UNAVAILABLE',
            activeProfile: asString(routing?.activeProfile),
            weightProfiles: Object.keys(asRecord(routing?.weightProfiles) ?? {}),
            note: 'Policy/profile metadata is not an observed provider/model execution trace and does not prove paid-fallback exclusion.',
        },
        roles: {
            analyst: {
                status: 'NOT_VERIFIED',
                reason: 'A role definition alone does not prove an active runtime model assignment.',
            },
            judge: {
                status: 'NOT_VERIFIED',
                reason: 'No independent Judge model/provider binding or observed assignment is exposed by this read-only inspection.',
            },
        },
        safety: {
            secretsIncluded: false,
            networkRequestsMade: false,
            providerCallsMade: false,
            credentialResolutionAttempted: false,
        },
    };
}

export function collectRuntimeConfigReport(): RuntimeConfigReport {
    const ready = runtime.isReady();
    const phase = runtime.getPhase();
    if (!ready) {
        return buildAllowlistedRuntimeConfigReport({ ready, phase });
    }

    let savedSettings: unknown;
    let routingSnapshot: unknown;
    try {
        savedSettings = settingsService.getSettings();
    } catch {
        savedSettings = undefined;
    }
    try {
        routingSnapshot = routerService.getRawConfig();
    } catch {
        routingSnapshot = undefined;
    }

    const embeddingConfig = CONFIG?.services?.memory?.providerEmbeddings;
    return buildAllowlistedRuntimeConfigReport({
        ready,
        phase,
        embeddingConfig,
        savedSettings,
        routingSnapshot,
    });
}

const cardStyle: React.CSSProperties = {
    background: 'rgba(15,23,42,0.6)',
    border: '1px solid rgba(148,163,184,0.14)',
    borderRadius: 10,
    padding: '0.85rem',
};

const labelStyle: React.CSSProperties = {
    color: 'var(--slate-500)',
    fontSize: '0.68rem',
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
};

const valueStyle: React.CSSProperties = {
    color: 'var(--slate-200)',
    fontSize: '0.82rem',
    overflowWrap: 'anywhere',
};

const RuntimeConfigInspection: React.FC = () => {
    const [report, setReport] = useState<RuntimeConfigReport>(() => collectRuntimeConfigReport());
    const [copied, setCopied] = useState(false);
    const refresh = () => {
        setReport(collectRuntimeConfigReport());
        setCopied(false);
    };
    const copyReport = async () => {
        try {
            await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
            setCopied(true);
        } catch {
            setCopied(false);
        }
    };

    return (
        <section style={{ ...cardStyle, marginTop: 16 }} aria-label="Runtime configuration inspection">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div>
                    <div style={{ color: 'var(--slate-100)', fontWeight: 700, fontSize: '0.9rem' }}>
                        E1 · Runtime Configuration Inspection
                    </div>
                    <div style={{ ...labelStyle, marginTop: 4 }}>
                        Development-only · read-only · no provider calls
                    </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" onClick={refresh} style={actionStyle}>
                        Refresh
                    </button>
                    <button type="button" onClick={copyReport} style={actionStyle}>
                        {copied ? 'Copied JSON' : 'Copy JSON'}
                    </button>
                </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8, marginTop: 12 }}>
                <div style={cardStyle}>
                    <div style={labelStyle}>Embeddings · effective config</div>
                    <div style={valueStyle}>{report.embeddings.status}</div>
                    <div style={valueStyle}>{report.embeddings.provider ?? 'provider unavailable'} / {report.embeddings.model ?? 'model unavailable'}</div>
                    <div style={labelStyle}>enabled: {String(report.embeddings.enabled)}</div>
                </div>
                <div style={cardStyle}>
                    <div style={labelStyle}>Fallback · saved preferences</div>
                    <div style={valueStyle}>enabled: {String(report.fallback.enabled)}</div>
                    <div style={valueStyle}>{Object.keys(report.fallback.chains).length} chains · {Object.keys(report.fallback.modelDowngradeChains).length} downgrade maps</div>
                </div>
                <div style={cardStyle}>
                    <div style={labelStyle}>Router · policy snapshot</div>
                    <div style={valueStyle}>{report.routing.activeProfile ?? 'profile unavailable'}</div>
                    <div style={valueStyle}>{report.routing.weightProfiles.length} weight profiles</div>
                </div>
                <div style={cardStyle}>
                    <div style={labelStyle}>Independent roles</div>
                    <div style={valueStyle}>Analyst: {report.roles.analyst.status}</div>
                    <div style={valueStyle}>Judge: {report.roles.judge.status}</div>
                </div>
            </div>
            <div style={{ ...labelStyle, marginTop: 12 }}>
                Runtime: {report.runtime.phase} · ready: {String(report.runtime.ready)} · captured: {report.capturedAt}
            </div>
            <details style={{ marginTop: 10 }}>
                <summary style={{ cursor: 'pointer', color: 'var(--slate-300)', fontSize: '0.78rem' }}>
                    Inspect allowlisted JSON
                </summary>
                <pre style={{ color: 'var(--slate-300)', fontSize: '0.68rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 360, overflow: 'auto' }}>
                    {JSON.stringify(report, null, 2)}
                </pre>
            </details>
        </section>
    );
};

const actionStyle: React.CSSProperties = {
    border: '1px solid rgba(148,163,184,0.25)',
    borderRadius: 7,
    padding: '0.4rem 0.65rem',
    color: 'var(--slate-200)',
    background: 'rgba(148,163,184,0.08)',
    cursor: 'pointer',
    fontSize: '0.75rem',
};

export default RuntimeConfigInspection;
