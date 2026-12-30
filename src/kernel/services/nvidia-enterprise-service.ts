import type {
    NvidiaEnterpriseConfig,
    ComplianceStatus,
    SLARecord,
    RegionStatus,
    EnterpriseFeature,
    INvidiaEnterpriseService,
    NgcConnectionStatus,
} from '../contracts/nvidia-enterprise';
import type { IProviderTracker } from '../types/interfaces';
import type { ICostCalculator } from '../contracts/pricing';
import { BucketStorageAdapter } from './storage-adapter';

const STORAGE_KEY = 'nvidia_enterprise_v1';
const NGC_BASE = 'https://api.ngc.nvidia.com/v2';

export interface NvidiaEnterpriseDeps {
    providerTracker?: IProviderTracker;
    pricingService?: ICostCalculator;
}

export class NvidiaEnterpriseService implements INvidiaEnterpriseService {
    private config: NvidiaEnterpriseConfig;
    private features: EnterpriseFeature[] = [];
    private connectionStatus: NgcConnectionStatus = { connected: false };
    private cachedNgcOrg: {
        compliance?: ComplianceStatus[];
        features?: EnterpriseFeature[];
        regions?: RegionStatus[];
    } = {};
    private deps: NvidiaEnterpriseDeps;

    constructor(deps?: NvidiaEnterpriseDeps) {
        this.deps = deps ?? {};
        const raw = BucketStorageAdapter.UI.getSync<NvidiaEnterpriseConfig>(STORAGE_KEY);
        this.config = raw ?? {
            defaultRegion: '',
            enableCompliance: true,
            slaTarget: 99.9,
            budgetAlert: 500,
            costOptimization: true,
        };
        
    }

    getConfig(): NvidiaEnterpriseConfig {
        return {
            ...this.config,
            ngcApiKey: this.config.ngcApiKey ? '••••' + this.config.ngcApiKey.slice(-4) : undefined,
        };
    }

    updateConfig(updates: Partial<NvidiaEnterpriseConfig>): void {
        if (updates.ngcApiKey && updates.ngcApiKey.startsWith('••••')) {
            const prev = BucketStorageAdapter.UI.getSync<NvidiaEnterpriseConfig>(STORAGE_KEY);
            updates.ngcApiKey = prev?.ngcApiKey ?? updates.ngcApiKey;
        }
        this.config = { ...this.config, ...updates };
        BucketStorageAdapter.UI.setSync(STORAGE_KEY, this.config);
    }

    getConnectionStatus(): NgcConnectionStatus {
        return { ...this.connectionStatus };
    }

    async connectNgc(apiKey: string, org?: string): Promise<NgcConnectionStatus> {
        const effectiveOrg = org ?? 'nvidia';
        try {
            const res = await fetch(`${NGC_BASE}/org/${effectiveOrg}`, {
                headers: { Authorization: `Bearer ${apiKey}` },
                signal: AbortSignal.timeout(10000),
            });
            if (!res.ok) {
                res.body?.cancel()?.catch(() => {});
                this.connectionStatus = {
                    connected: false,
                    error: `NGC API error: ${res.status} ${res.statusText}`,
                    lastCheck: Date.now(),
                };
                return { ...this.connectionStatus };
            }
            await res.json();
            this.config.ngcApiKey = apiKey;
            this.config.ngcOrg = effectiveOrg;
            BucketStorageAdapter.UI.setSync(STORAGE_KEY, this.config);
            this.connectionStatus = { connected: true, org: effectiveOrg, lastCheck: Date.now() };
            await this.#fetchNgcData(apiKey, effectiveOrg);
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Unknown error';
            this.connectionStatus = { connected: false, error: msg, lastCheck: Date.now() };
        }
        return { ...this.connectionStatus };
    }

    disconnectNgc(): void {
        this.config.ngcApiKey = undefined;
        this.config.ngcOrg = undefined;
        this.connectionStatus = { connected: false };
        this.cachedNgcOrg = {};
        BucketStorageAdapter.UI.setSync(STORAGE_KEY, this.config);
    }

    async #fetchNgcData(apiKey: string, org: string): Promise<void> {
        try {
            const [entRes, regionRes] = await Promise.allSettled([
                fetch(`${NGC_BASE}/org/${org}/entitlements`, {
                    headers: { Authorization: `Bearer ${apiKey}` },
                    signal: AbortSignal.timeout(10000),
                }),
                fetch(`${NGC_BASE}/org/${org}/regions`, {
                    headers: { Authorization: `Bearer ${apiKey}` },
                    signal: AbortSignal.timeout(10000),
                }),
            ]);
            if (entRes.status === 'fulfilled' && !entRes.value.ok) {
                entRes.value.body?.cancel()?.catch(() => {});
            } else if (entRes.status === 'fulfilled' && entRes.value.ok) {
                const entData = (await entRes.value.json()) as Record<string, unknown>;
                const entitlements = (entData.entitlements as Array<Record<string, unknown>>) ?? [];
                this.cachedNgcOrg.features = entitlements.map(
                    (e: Record<string, unknown>, i: number) => ({
                        id: `ngc-${e.name ?? i}`,
                        name: String(e.name ?? `Entitlement ${i}`),
                        description: String(e.description ?? 'NGC enterprise entitlement'),
                        enabled: e.status === 'active' || e.status === 'enabled',
                        category: 'security' as const,
                    }),
                );
            }
            if (regionRes.status === 'fulfilled' && !regionRes.value.ok) {
                regionRes.value.body?.cancel()?.catch(() => {});
            } else if (regionRes.status === 'fulfilled' && regionRes.value.ok) {
                const regionData = (await regionRes.value.json()) as Record<string, unknown>;
                const regions = (regionData.regions as Array<Record<string, unknown>>) ?? [];
                this.cachedNgcOrg.regions = regions.map(
                    (r: Record<string, unknown>, i: number) => ({
                        region: String(r.name ?? r.id ?? `region-${i}`),
                        name: String(r.displayName ?? r.name ?? `Region ${i}`),
                        available: r.status === 'active' || r.status === 'available',
                        ...(typeof r.latencyMs === 'number' ? { latency: r.latencyMs } : {}),
                        models: Array.isArray(r.models) ? r.models.map(String) : [],
                    }),
                );
            }
        } catch {
            // NGC data fetch failed — provider data remains unavailable.
        }
    }

    getCompliance(): ComplianceStatus[] {
        if (this.cachedNgcOrg.compliance)
            return this.cachedNgcOrg.compliance.map((c) => ({ ...c }));
        return [];
    }

    getSLAHistory(): SLARecord[] {
        const tracker = this.deps.providerTracker;
        const nvidiaMetrics = tracker?.getMetrics('nvidia', '');
        if (nvidiaMetrics && nvidiaMetrics.totalRequests > 0) {
            const today = new Date().toISOString().slice(0, 10);
            return [
                {
                    period: today,
                    uptime:
                        nvidiaMetrics.errors > 0
                            ? 100 - (nvidiaMetrics.errors / nvidiaMetrics.totalRequests) * 100
                            : 99.99,
                    p50Latency: nvidiaMetrics.avgLatency,
                    p95Latency: nvidiaMetrics.avgLatency * 2,
                    p99Latency: nvidiaMetrics.avgLatency * 3,
                    totalRequests: nvidiaMetrics.totalRequests,
                    errorRate:
                        nvidiaMetrics.totalRequests > 0
                            ? (nvidiaMetrics.errors / nvidiaMetrics.totalRequests) * 100
                            : 0,
                },
            ];
        }
        // No provider telemetry means there is no measured SLA history.
        // Never fabricate uptime, latency, request volume, or error rates.
        return [];
    }

    getRegions(): RegionStatus[] {
        if (this.cachedNgcOrg.regions && this.cachedNgcOrg.regions.length > 0) {
            return this.cachedNgcOrg.regions.map((r) => ({ ...r }));
        }
        return [];
    }

    getFeatures(): EnterpriseFeature[] {
        if (this.cachedNgcOrg.features && this.cachedNgcOrg.features.length > 0) {
            return this.cachedNgcOrg.features.map((f) => ({ ...f }));
        }
        return [];
    }

    toggleFeature(id: string, enabled: boolean): void {
        const f = this.features.find((x) => x.id === id);
        if (f) {
            f.enabled = enabled;
            BucketStorageAdapter.UI.setSync(STORAGE_KEY, { ...this.config });
        }
    }

    getEstimatedCosts(): { model: string; costPer1k: number; usage: number; total: number }[] {
        // Provider-level request totals cannot be attributed to individual models or token
        // volumes. Do not turn aggregate or missing telemetry into per-model cost estimates.
        return [];
    }
}
