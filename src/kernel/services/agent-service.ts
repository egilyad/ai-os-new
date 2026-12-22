import type { ISTopology, AgentLifecycleState, ISNode, ISEdge } from '../contracts/topology';
import type {
    IAgentResolver,
    ResolvedAgent,
    ResolvedAgentAvatar,
} from '../contracts/conversation/agent-resolver';
import type { NodeContext } from '../types/domain-types';
import { EVENTS } from '../events/event-names';
import { estimateTokens } from '../utils/tokenEstimate';
import { rootLogger } from './logger-service';
import { renderSkillPrompt, resolveAgentSkills } from './skills/skill-spec';
import { safeJsonParse } from '../../kernel/utils/safe-json';

const LOGGER = rootLogger.child('AgentService');

export interface AgentStats {
    calls: number;
    tokens: number;
    latency: number;
    errors: number;
    avgTokensPerCall: number;
    lastActive: number;
    estimatedCost: number;
}

export type GroupExecutionPattern = 'parallel' | 'sequential' | 'consensus' | 'pipeline' | 'debate';

export interface AgentGroup {
    id: string;
    name: string;
    agentIds: string[];
    description?: string;
    created: number;
    executionPattern?: GroupExecutionPattern;
    consensusThreshold?: number;
}

export interface AgentServiceDeps {
    eventBus: {
        on: (event: string, cb: (...args: unknown[]) => void) => () => void;
        onSafe: <T>(event: string, cb: (data: T) => void) => () => void;
        emit: (event: string, data?: unknown) => void;
    };
    orchestrator: {
        getActiveTopology: () => ISTopology | null;
        isNodeDisabled: (nodeId: string) => boolean;
        mount: (topology: ISTopology) => void;
        setNodeDisabled: (nodeId: string, disabled: boolean) => void;
        execute: (
            request: {
                requestId?: string;
                messages?: import('../../llm/core/types').ChatMessage[];
                output?: string;
                blackboard?: Record<string, unknown>;
                traceId?: string;
            },
            mode?: 'production' | 'simulation',
        ) => Promise<void>;
    };
    database: {
        getKv: <T>(id: string) => Promise<T | null>;
        setKv: <T>(id: string, value: T) => Promise<void>;
    };
    pricingService: {
        calculateCost: (model: string, inputTokens: number, outputTokens: number) => number;
    };
}

const STATS_KEY = 'super_agents_agent_stats';
const GROUPS_KEY = 'super_agents_agent_groups';
// P0: user agent customizations, surviving reboot. Registry nodes keep only
// touched overrides ({label, full config snapshot}); spawned/imported agents
// are stored whole (nodes + their edges); registry agents the user deleted
// are recorded so boot does not resurrect them.
const TOPOLOGY_OVERRIDES_KEY = 'super_agents_agent_topology';

export interface StoredAgentTopology {
    overrides: Record<string, { label?: string; config: Record<string, unknown> }>;
    customNodes: ISNode[];
    customEdges: ISEdge[];
    deletedIds: string[];
}

export class AgentService implements IAgentResolver {
    private readonly MAX_AGENT_STATS = 500;
    private readonly MAX_CLONE_IDS = 200;
    private deps: AgentServiceDeps;
    private stats: Map<string, AgentStats> = new Map();
    private groups: AgentGroup[] = [];
    private lifecycleStates = new Map<string, AgentLifecycleState>();
    private lifecycleStateObservedAt = new Map<string, number>();
    private unsubs: Array<() => void> = [];
    private _onUnload: (() => void) | null = null;

    public autoSpawnConfig = {
        enabled: true,
        maxAgents: 10,
        spawnThreshold: 1, // Number of agents that must be busy/idle to trigger
        terminateAfterMs: 300000, // 5 minutes
    };
    private autoCloneIds: Set<string> = new Set();

    constructor(deps: AgentServiceDeps) {
        this.deps = deps;
    }

    private _initialized = false;

    async init() {
        if (this._initialized) return;
        this._initialized = true;
        this.setupListeners();
        await this.load();
        await this.loadGroups();
        await this.loadTopologyOverrides();
        if (typeof window !== 'undefined') {
            this._onUnload = () => {
                this.deps.database.setKv(STATS_KEY, Object.fromEntries(this.stats));
                this.deps.database.setKv(GROUPS_KEY, this.groups);
                this.persistTopology(true);
            };
            window.addEventListener('beforeunload', this._onUnload);
        }
    }

    destroy() {
        this._initialized = false;
        this.unsubs.forEach((u) => u());
        if (this.persistDebounceTimer) {
            clearTimeout(this.persistDebounceTimer);
            this.persistDebounceTimer = null;
        }
        if (this.topoPersistTimer) {
            clearTimeout(this.topoPersistTimer);
            this.topoPersistTimer = null;
        }
        this.persistTopology(true);
        if (this._onUnload && typeof window !== 'undefined') {
            window.removeEventListener('beforeunload', this._onUnload);
            this._onUnload = null;
        }
        this.deps.database
            .setKv(STATS_KEY, Object.fromEntries(this.stats))
            .catch((e) =>
                LOGGER.error('AgentService', 'Failed to flush stats on destroy:', { error: e }),
            );
        this.deps.database
            .setKv(GROUPS_KEY, this.groups)
            .catch((e) =>
                LOGGER.error('AgentService', 'Failed to flush groups on destroy:', { error: e }),
            );
    }

    private async load() {
        try {
            const parsed = await this.deps.database.getKv<Record<string, AgentStats>>(STATS_KEY);
            if (parsed) {
                for (const [nodeId, s] of Object.entries(parsed)) {
                    this.stats.set(nodeId, s);
                    this._trimStats();
                }
            }
        } catch (e) {
            LOGGER.error('AgentService', 'Failed to load stats', { error: e });
        }
    }

    private async loadGroups() {
        try {
            const parsed = await this.deps.database.getKv<AgentGroup[]>(GROUPS_KEY);
            if (parsed) this.groups = parsed;
        } catch (e) {
            LOGGER.error('AgentService', 'Failed to load groups', { error: e });
        }
    }

    // ── P0: topology overrides persistence ──────────────────────────────

    private async loadTopologyOverrides(): Promise<void> {
        try {
            const parsed =
                await this.deps.database.getKv<StoredAgentTopology>(TOPOLOGY_OVERRIDES_KEY);
            if (!parsed) return;
            this.topologyOverrides = parsed.overrides ?? {};
            for (const id of Object.keys(this.topologyOverrides)) this.touchedIds.add(id);
            this.storedCustomNodes = parsed.customNodes ?? [];
            this.storedCustomEdges = parsed.customEdges ?? [];
            for (const n of this.storedCustomNodes) this.customIds.add(n.id);
            for (const id of parsed.deletedIds ?? []) {
                if (!this.customIds.has(id)) this.deletedIds.add(id);
            }
        } catch (e) {
            LOGGER.error('AgentService', 'Failed to load topology overrides', { error: e });
        }
    }

    /** Rebuild the persisted snapshot from live topology + tracked sets. */
    private snapshotTopology(): StoredAgentTopology {
        const top = this.deps.orchestrator.getActiveTopology();
        const overrides: StoredAgentTopology['overrides'] = {};
        const customNodes: ISNode[] = [];
        const customEdges: ISEdge[] = [];
        if (top) {
            for (const n of top.nodes) {
                if (n.type !== 'agent' && n.type !== 'router') continue;
                if (this.customIds.has(n.id)) {
                    customNodes.push(structuredClone(n));
                } else if (this.touchedIds.has(n.id)) {
                    overrides[n.id] = {
                        label: n.label,
                        config: structuredClone(
                            (n.config ?? {}) as Record<string, unknown>,
                        ),
                    };
                }
            }
            for (const e of top.edges ?? []) {
                const edge = e as unknown as { from?: string; to?: string };
                if (
                    typeof edge.from === 'string' &&
                    typeof edge.to === 'string' &&
                    (this.customIds.has(edge.from) || this.customIds.has(edge.to))
                ) {
                    customEdges.push(structuredClone(e as unknown as ISEdge));
                }
            }
        }
        return {
            overrides,
            customNodes,
            customEdges,
            deletedIds: [...this.deletedIds],
        };
    }

    private persistTopology(immediate = false): void {
        const write = () => {
            this.topoPersistTimer = null;
            const snap = this.snapshotTopology();
            // Keep the in-memory source of truth fresh for later mounts.
            this.storedCustomNodes = snap.customNodes;
            this.storedCustomEdges = snap.customEdges;
            this.deps.database
                .setKv(TOPOLOGY_OVERRIDES_KEY, snap)
                .catch((e) =>
                    LOGGER.error('AgentService', 'Failed to persist topology overrides:', {
                        error: e,
                    }),
                );
        };
        if (immediate) {
            if (this.topoPersistTimer) clearTimeout(this.topoPersistTimer);
            write();
            return;
        }
        if (this.topoPersistTimer) clearTimeout(this.topoPersistTimer);
        this.topoPersistTimer = setTimeout(write, 2000);
    }

    /**
     * Apply stored user customizations onto a freshly mounted topology.
     * Runs on every SYSTEM_TOPOLOGY_MOUNTED (boot + snapshot restores):
     * mutates nodes in place, never re-mounts, so no event loop.
     */
    applyStoredTopologyOverrides(): void {
        const top = this.deps.orchestrator.getActiveTopology();
        if (!top) return;
        const hasOverrides = Object.keys(this.topologyOverrides).length > 0;
        if (
            !hasOverrides &&
            this.customIds.size === 0 &&
            this.deletedIds.size === 0
        )
            return;
        const byId = new Map(top.nodes.map((n) => [n.id, n]));
        // 1. Drop registry nodes the user deleted (custom nodes are never in deletedIds).
        if (this.deletedIds.size > 0) {
            top.nodes = top.nodes.filter((n) => !this.deletedIds.has(n.id));
            top.edges = (top.edges ?? []).filter((e) => {
                const edge = e as unknown as { from?: string; to?: string };
                return !this.deletedIds.has(edge.from ?? '') && !this.deletedIds.has(edge.to ?? '');
            });
        }
        // 2. Re-apply touched overrides onto registry nodes.
        for (const [id, patch] of Object.entries(this.topologyOverrides)) {
            const node = byId.get(id);
            if (!node || node.type === 'router') continue;
            node.config = { ...(node.config ?? {}), ...patch.config };
            if (patch.label) node.label = patch.label;
        }
        // 3. Re-attach custom (spawned/imported) nodes + edges missing from this mount.
        const liveIds = new Set(top.nodes.map((n) => n.id));
        for (const n of this.storedCustomNodes) {
            if (!liveIds.has(n.id)) {
                top.nodes.push(structuredClone(n));
                liveIds.add(n.id);
            }
        }
        const liveEdges = new Set(
            (top.edges ?? []).map((e) => {
                const edge = e as unknown as { id?: string; from?: string; to?: string };
                return edge.id ?? `${edge.from}->${edge.to}`;
            }),
        );
        for (const e of this.storedCustomEdges) {
            const edge = e as unknown as { id?: string; from?: string; to?: string };
            const key = edge.id ?? `${edge.from}->${edge.to}`;
            if (!liveEdges.has(key)) {
                (top.edges ??= []).push(structuredClone(e));
                liveEdges.add(key);
            }
        }
    }

    private persistDebounceTimer: ReturnType<typeof setTimeout> | null = null;

    // P0: ids touched by the user (overrides) + spawned/imported node ids.
    private touchedIds = new Set<string>();
    private customIds = new Set<string>();
    private deletedIds = new Set<string>();
    private topologyOverrides: StoredAgentTopology['overrides'] = {};
    // Custom nodes/edges as loaded from storage (source of truth until the
    // first persist rewrites them from live topology).
    private storedCustomNodes: ISNode[] = [];
    private storedCustomEdges: ISEdge[] = [];
    private topoPersistTimer: ReturnType<typeof setTimeout> | null = null;
    // Built-in agents (the project assistant) that every mounted topology
    // must contain. Kept here so snapshot restores re-seed them too.
    private systemAgentNodes: ISNode[] = [];

    /**
     * Reserve built-in agent nodes in every mounted topology.
     *
     * They are re-seeded on each mount (boot and snapshot restores), are not
     * persisted as user customizations, and cannot be deleted.
     */
    registerSystemAgents(nodes: ISNode[]): void {
        this.systemAgentNodes = nodes.map((n) => structuredClone(n));
        this.ensureSystemAgents();
    }

    /** True for a reserved built-in agent (id based, survives config edits). */
    isSystemAgent(agentId: string): boolean {
        return this.systemAgentNodes.some((n) => n.id === agentId);
    }

    private ensureSystemAgents(): void {
        const top = this.deps.orchestrator.getActiveTopology();
        if (!top || this.systemAgentNodes.length === 0) return;
        const live = new Set(top.nodes.map((n) => n.id));
        let added = false;
        for (const spec of this.systemAgentNodes) {
            // A user deletion must not keep a built-in agent hidden.
            this.deletedIds.delete(spec.id);
            if (live.has(spec.id)) continue;
            top.nodes.push(structuredClone(spec));
            live.add(spec.id);
            added = true;
            const entry = top.nodes.find((n) => n.type === 'router' || n.id === 'entry');
            if (entry) {
                (top.edges ??= []).push({
                    id: `edge-${spec.id}`,
                    from: entry.id,
                    to: spec.id,
                    trigger: 'on_success',
                });
            }
        }
        if (added) {
            this.lifecycleStates.set(this.systemAgentNodes[0]!.id, 'ready');
            this.lifecycleStateObservedAt.set(this.systemAgentNodes[0]!.id, Date.now());
            LOGGER.info(
                'AgentService',
                'Seeded built-in agents into the mounted topology',
                { ids: this.systemAgentNodes.map((n) => n.id) },
            );
        }
    }

    private persist() {
        if (this.persistDebounceTimer) clearTimeout(this.persistDebounceTimer);
        this.persistDebounceTimer = setTimeout(() => {
            this.deps.database
                .setKv(STATS_KEY, Object.fromEntries(this.stats))
                .catch((e) =>
                    LOGGER.error('AgentService', 'Failed to persist stats:', { error: e }),
                );
            this.deps.database
                .setKv(GROUPS_KEY, this.groups)
                .catch((e) =>
                    LOGGER.error('AgentService', 'Failed to persist groups:', { error: e }),
                );
            this.persistDebounceTimer = null;
        }, 2000);
    }

    private setupListeners() {
        this.unsubs.push(
            // P0: re-apply stored user customizations on every mount (boot +
            // snapshot restores). Mutates in place, never re-mounts.
            this.deps.eventBus.onSafe<{ topologyId?: string }>(EVENTS.SYSTEM_TOPOLOGY_MOUNTED, () => {
                try {
                    this.applyStoredTopologyOverrides();
                    // Built-in agents come after user overrides: the user may
                    // tune them, but not remove them.
                    this.ensureSystemAgents();
                } catch (e) {
                    LOGGER.error('AgentService', 'Failed to apply topology overrides', {
                        error: e,
                    });
                }
            }),
            this.deps.eventBus.onSafe<{
                nodeId: string;
                duration?: number;
                status?: string;
                output?: string;
                provider?: string;
                model?: string;
            }>(EVENTS.COGNITIVE_STEP_COMPLETED, (d) => {
                if (!d.nodeId) return;
                const cur = this.stats.get(d.nodeId) || this.emptyStats();
                const tokens = d.output ? estimateTokens(d.output) : 0;
                const actualModel = d.model || 'gpt-4o-mini';
                const cost = this.deps.pricingService.calculateCost(
                    actualModel,
                    Math.round(tokens * 0.3),
                    tokens,
                );
                const newCalls = cur.calls + 1;
                this.stats.set(d.nodeId, {
                    calls: newCalls,
                    tokens: cur.tokens + tokens,
                    latency: d.duration
                        ? Math.round((cur.latency * cur.calls + d.duration) / newCalls)
                        : cur.latency,
                    errors: d.status === 'error' ? cur.errors + 1 : cur.errors,
                    avgTokensPerCall: Math.round(
                        (cur.avgTokensPerCall * cur.calls + tokens) / newCalls,
                    ),
                    lastActive: Date.now(),
                    estimatedCost: cur.estimatedCost + cost,
                });
                this._trimStats();
                this.persist();
            }),
            this.deps.eventBus.onSafe<{
                requestId?: string;
                provider?: string;
                tokens?: number;
                model?: string;
                fullContent?: string;
                keyId?: string;
                latency?: number;
            }>(EVENTS.STREAM_END, (d) => {
                if (!d.requestId) return;
                // H-52: prefix stats key to avoid collision with agent-level stats from COGNITIVE_STEP_COMPLETED
                const statsKey = d.keyId ? `key:${d.keyId}` : `provider:${d.provider || 'unknown'}`;
                const cur = this.stats.get(statsKey) || this.emptyStats();
                const tokens = d.tokens || estimateTokens(d.fullContent || '');
                const cost = this.deps.pricingService.calculateCost(
                    d.model || 'gpt-4o-mini',
                    Math.round(tokens * 0.3),
                    tokens,
                );
                cur.calls++;
                if (d.tokens) cur.tokens += d.tokens;
                cur.estimatedCost += cost;
                if (d.latency)
                    cur.latency = Math.round(
                        (cur.latency * (cur.calls - 1) + d.latency) / cur.calls,
                    );
                cur.avgTokensPerCall = Math.round(
                    (cur.avgTokensPerCall * (cur.calls - 1) + tokens) / cur.calls,
                );
                cur.lastActive = Date.now();
                this.stats.set(statsKey, cur);
                this._trimStats();
                this.persist();
            }),
            this.deps.eventBus.onSafe<{
                id: string;
                from: AgentLifecycleState;
                to: AgentLifecycleState;
            }>(EVENTS.AGENT_LIFECYCLE_CHANGE, (d) => {
                this.lifecycleStates.set(d.id, d.to);
                this.lifecycleStateObservedAt.set(d.id, Date.now());
            }),
            this.deps.eventBus.onSafe<{ id: string }>(EVENTS.AGENT_HEALTH_CHANGE, () => {
                if (this.autoSpawnConfig.enabled) this.evaluateAutoSpawn();
            }),
        );
    }

    private _trimStats(): void {
        while (this.stats.size > this.MAX_AGENT_STATS) {
            const key = this.stats.keys().next().value;
            if (key !== undefined) this.stats.delete(key as string);
            else break;
        }
    }

    private _trimCloneIds(): void {
        if (this.autoCloneIds.size > this.MAX_CLONE_IDS) {
            const toDelete = [...this.autoCloneIds].slice(
                0,
                this.autoCloneIds.size - this.MAX_CLONE_IDS,
            );
            for (const id of toDelete) this.autoCloneIds.delete(id);
        }
    }

    private emptyStats(): AgentStats {
        return {
            calls: 0,
            tokens: 0,
            latency: 0,
            errors: 0,
            avgTokensPerCall: 0,
            lastActive: 0,
            estimatedCost: 0,
        };
    }

    getStats(nodeId: string): AgentStats {
        return this.stats.get(nodeId) || this.emptyStats();
    }

    getAllStats(): Record<string, AgentStats> {
        return Object.fromEntries(this.stats);
    }

    getTopAgents(
        limit = 5,
        sortBy: 'calls' | 'tokens' | 'latency' = 'calls',
    ): Array<{ id: string; name: string; stats: AgentStats }> {
        const agents = this.getAgents();
        return agents
            .sort((a, b) => (b.stats[sortBy] || 0) - (a.stats[sortBy] || 0))
            .slice(0, limit);
    }

    getAgents(): Array<{
        id: string;
        name: string;
        role: string;
        status: string;
        stats: AgentStats;
    }> {
        const top = this.deps.orchestrator.getActiveTopology();
        if (!top) return [];
        return top.nodes
            .filter((n) => n.type === 'agent' || n.type === 'router')
            .map((n) => ({
                id: n.id,
                name: n.label,
                role:
                    n.type === 'router'
                        ? 'Semantic Router'
                        : (n.config.roleName as string) || 'Autonomous Agent',
                status: this.deps.orchestrator.isNodeDisabled(n.id)
                    ? 'paused'
                    : this.getLifecycleState(n.id),
                stats: this.getStats(n.id),
            }));
    }

    /**
     * Resolve a participantId to a real agent from the active topology.
     * Used by the Conversation Director's execution engine so a turn is
     * actually spoken by the named agent (persona + pinned model) rather than
     * just carrying its id as metadata.
     */
    resolveAgent(id: string): ResolvedAgent | null {
        const top = this.deps.orchestrator.getActiveTopology();
        if (!top) return null;
        const node = top.nodes.find(
            (n) => n.id === id && (n.type === 'agent' || n.type === 'router'),
        );
        if (!node) return null;
        const cfg = (node.config ?? {}) as Record<string, unknown>;
        const baseSystemPrompt =
            typeof cfg.systemPrompt === 'string' && cfg.systemPrompt.trim().length > 0
                ? cfg.systemPrompt
                : typeof cfg.prompt === 'string'
                  ? cfg.prompt
                  : undefined;
        // Declarative skills (Hermes-style SKILL.md) are injected into the
        // persona so the agent actually follows the procedure it declares.
        const skillPrompts = resolveAgentSkills(
            Array.isArray(cfg.skills) ? cfg.skills.map((s) => String(s)) : [],
        ).map(renderSkillPrompt);
        const systemPrompt =
            baseSystemPrompt && skillPrompts.length
                ? `${baseSystemPrompt}\n\n${skillPrompts.join('\n\n')}`
                : baseSystemPrompt;
        const rawModel = typeof cfg.model === 'string' ? cfg.model : '';
        const model =
            rawModel && rawModel !== 'auto' && rawModel !== 'default' ? rawModel : undefined;
        const baseRoleName =
            node.type === 'router'
                ? 'Semantic Router'
                : (cfg.roleName as string) || 'Autonomous Agent';
        const asStringArray = (v: unknown): string[] =>
            Array.isArray(v) ? v.map((x) => String(x)).filter((s) => s.length > 0) : [];
        const avatarCfg = (cfg.avatar ?? cfg.avatarOverride) as ResolvedAgentAvatar | undefined;
        const avatar: ResolvedAgentAvatar | undefined =
            avatarCfg && typeof avatarCfg === 'object'
                ? {
                      emoji: typeof avatarCfg.emoji === 'string' ? avatarCfg.emoji : undefined,
                      color: typeof avatarCfg.color === 'string' ? avatarCfg.color : undefined,
                      url: typeof avatarCfg.url === 'string' ? avatarCfg.url : undefined,
                  }
                : undefined;
        return {
            id: node.id,
            name: node.label,
            role: baseRoleName,
            systemPrompt,
            model,
            displayName:
                typeof cfg.displayName === 'string' && cfg.displayName.trim().length > 0
                    ? cfg.displayName
                    : node.label,
            firstName: typeof cfg.firstName === 'string' ? cfg.firstName : undefined,
            lastName: typeof cfg.lastName === 'string' ? cfg.lastName : undefined,
            baseRole:
                typeof cfg.baseRole === 'string' && cfg.baseRole.trim().length > 0
                    ? cfg.baseRole
                    : baseRoleName,
            specializations: asStringArray(cfg.specializations),
            lensIds: asStringArray(cfg.lensIds),
            provider: typeof cfg.provider === 'string' && cfg.provider ? cfg.provider : undefined,
            avatar,
        };
    }

    /**
     * Tool selection of an agent: the profile it equips plus explicit
     * allow/deny lists. This is what decides which tools the agent may even
     * see (see `services/tools/tool-exposure-service.ts`) — without it every
     * agent would inherit the full catalogue.
     */
    getToolSelection(agentId: string): {
        profileId?: string;
        tools?: string[];
        deny?: string[];
    } | null {
        const top = this.deps.orchestrator.getActiveTopology();
        if (!top) return null;
        const node = top.nodes.find(
            (n) => n.id === agentId && (n.type === 'agent' || n.type === 'router'),
        );
        if (!node) return null;
        const cfg = (node.config ?? {}) as Record<string, unknown>;
        const asStringArray = (v: unknown): string[] =>
            Array.isArray(v) ? v.map((x) => String(x)).filter((s) => s.length > 0) : [];
        return {
            profileId: typeof cfg.toolProfile === 'string' ? cfg.toolProfile : undefined,
            tools: asStringArray(cfg.tools),
            deny: asStringArray(cfg.denyTools),
        };
    }

    spawnAgent(name: string, roleId?: string, config?: Record<string, unknown>) {
        const top = this.deps.orchestrator.getActiveTopology();
        if (!top) {
            LOGGER.warn(
                'AgentService',
                'spawnAgent failed: no active topology. Try mounting a topology first.',
            );
            return null;
        }
        const newId = `agent-${crypto.randomUUID()}`;
        this.transitionLifecycle(newId, undefined, 'initializing');
        top.nodes.push({
            id: newId,
            type: 'agent',
            label: name,
            lifecycle: 'initializing',
            config: {
                roleId,
                roleName: 'General Assistant',
                prompt: 'You are a helpful AI assistant.',
                model: 'auto',
                tools: [],
                temperature: 0.7,
                ...config,
            },
        });
        const entry = top.nodes.find((n) => n.type === 'router' || n.id === 'entry');
        if (entry)
            (top.edges ??= []).push({
                id: `edge-${crypto.randomUUID()}`,
                from: entry.id,
                to: newId,
                trigger: 'on_success',
            });
        this.deps.orchestrator.mount({ ...top });
        this.transitionLifecycle(newId, 'initializing', 'ready');
        this.deps.eventBus.emit(EVENTS.SYSTEM_NODE_SPAWN, { nodeId: newId, type: name });
        // P0: track + persist the spawned node.
        this.customIds.add(newId);
        this.deletedIds.delete(newId);
        this.persistTopology();
        return newId;
    }

    updateAgent(agentId: string, updates: Record<string, unknown>) {
        const top = this.deps.orchestrator.getActiveTopology();
        if (!top) throw new Error('No active topology');
        const node = top.nodes.find((n) => n.id === agentId);
        if (!node) throw new Error(`Agent ${agentId} not found`);
        const { label, ...configUpdates } = updates;
        node.config = { ...node.config, ...configUpdates };
        if (label) node.label = label as string;
        this.deps.orchestrator.mount({ ...top });
        // P0: remember the touch so it survives reboot.
        if (!this.customIds.has(agentId)) this.touchedIds.add(agentId);
        this.persistTopology();
    }

    deleteAgent(agentId: string): boolean {
        if (this.isSystemAgent(agentId)) {
            LOGGER.warn('AgentService', `Refusing to delete the built-in agent ${agentId}`);
            return false;
        }
        const top = this.deps.orchestrator.getActiveTopology();
        if (!top) return false;
        top.nodes = top.nodes.filter((n) => n.id !== agentId);
        top.edges = top.edges.filter((e) => e.from !== agentId && e.to !== agentId);
        this.deps.orchestrator.mount({ ...top });
        this.transitionLifecycle(agentId, this.lifecycleStates.get(agentId), 'terminated');
        this.lifecycleStates.delete(agentId);
        this.lifecycleStateObservedAt.delete(agentId);
        for (const group of this.groups) {
            group.agentIds = group.agentIds.filter((id) => id !== agentId);
        }
        // P0: forget custom/override data; remember registry deletions.
        this.touchedIds.delete(agentId);
        if (this.customIds.has(agentId)) {
            this.customIds.delete(agentId);
        } else {
            this.deletedIds.add(agentId);
        }
        this.persist();
        this.persistTopology();
        this.deps.eventBus.emit(EVENTS.SYSTEM_NODE_REMOVED, { id: agentId });
        this.stats.delete(agentId);
        this.autoCloneIds.delete(agentId);
        return true;
    }

    toggleAgent(id: string) {
        const current = this.lifecycleStates.get(id) || 'ready';
        if (current === 'paused') {
            this.transitionLifecycle(id, 'paused', 'ready');
            this.deps.orchestrator.setNodeDisabled(id, false);
        } else {
            this.transitionLifecycle(id, current === 'ready' ? 'ready' : current, 'paused');
            this.deps.orchestrator.setNodeDisabled(id, true);
        }
    }

    // --- AGEMS Phase 0.4: Lifecycle (DRAFT/ACTIVE/PAUSED/ARCHIVED) — maps to lifecycleStates
    activate(id: string): void {
        this.transitionLifecycle(id, this.lifecycleStates.get(id), 'ready');
        this.deps.orchestrator.setNodeDisabled(id, false);
    }

    pause(id: string): void {
        this.transitionLifecycle(id, this.lifecycleStates.get(id) || 'ready', 'paused');
        this.deps.orchestrator.setNodeDisabled(id, true);
    }

    archive(id: string): void {
        this.transitionLifecycle(id, this.lifecycleStates.get(id), 'terminated');
        this.deps.orchestrator.setNodeDisabled(id, true);
    }

    unarchive(id: string): void {
        this.transitionLifecycle(id, 'terminated', 'ready');
        this.deps.orchestrator.setNodeDisabled(id, false);
    }

    // --- Hierarchy (parentAgentId stored in ISNode.config.parentAgentId)
    getParent(childId: string): string | null {
        const top = this.deps.orchestrator.getActiveTopology();
        const node = top?.nodes.find((n) => n.id === childId);
        return (node?.config?.parentAgentId as string) ?? null;
    }

    getChildren(parentId: string): string[] {
        const top = this.deps.orchestrator.getActiveTopology();
        if (!top) return [];
        return top.nodes.filter((n) => (n.config?.parentAgentId as string) === parentId).map((n) => n.id);
    }

    setParent(childId: string, parentId: string | null): void {
        const top = this.deps.orchestrator.getActiveTopology();
        if (!top) throw new Error('No active topology');
        const child = top.nodes.find((n) => n.id === childId);
        if (!child) throw new Error(`Agent ${childId} not found`);
        if (parentId) {
            const parent = top.nodes.find((n) => n.id === parentId);
            if (!parent) throw new Error(`Parent ${parentId} not found`);
            child.config = { ...child.config, parentAgentId: parentId };
        } else {
            const { parentAgentId: _omit, ...rest } = child.config as Record<string, unknown>;
            void _omit;
            child.config = rest as typeof child.config;
        }
        this.deps.orchestrator.mount({ ...top });
        this.deps.eventBus.emit('agent:parentChanged', { childId, parentId });
        // P0: parent linkage lives in node config — persist the touch.
        if (!this.customIds.has(childId)) this.touchedIds.add(childId);
        this.persistTopology();
    }

    removeParent(childId: string): void {
        this.setParent(childId, null);
    }

    /** Spawn child inheriting LLM/runtime/tools from parent */
    spawn(parentId: string, input: { name: string; roleId?: string; config?: Record<string, unknown> }): string | null {
        const top = this.deps.orchestrator.getActiveTopology();
        const parent = top?.nodes.find((n) => n.id === parentId);
        if (!parent) throw new Error(`Parent ${parentId} not found`);
        const inherited: Record<string, unknown> = {
            roleId: input.roleId ?? parent.config?.roleId,
            roleName: (parent.config?.roleName as string) ?? 'General Assistant',
            prompt: parent.config?.prompt,
            model: parent.config?.model ?? 'auto',
            provider: parent.config?.provider,
            tools: [...((parent.config?.tools as string[]) ?? [])],
            temperature: parent.config?.temperature ?? 0.7,
            parentAgentId: parentId,
            ...input.config,
        };
        return this.spawnAgent(input.name, inherited.roleId as string | undefined, inherited);
    }

    /** Delegate: parent assigns task to child (creates task loop entry) */
    async delegate(parentId: string, childId: string, task: { text: string; maxIterations?: number }): Promise<string> {
        // Minimal: create an AgentLoop via autonomyService if available, else just emit
        const bus = this.deps.eventBus;
        bus.emit('agent:delegated', { parentId, childId, text: task.text });
        // If autonomyService is registered, try to run as goal loop for child
        try {
            const autonomy = (await import('../../kernel/instances/services-extras')).autonomyService as unknown as { runGoal?: (goal: string, max: number) => Promise<{ id: string }> };
            if (autonomy?.runGoal) {
                const loop = await autonomy.runGoal(task.text, task.maxIterations ?? 8);
                return loop.id;
            }
        } catch {
            // fallback — no autonomy service
        }
        return `delegated:${childId}:${Date.now()}`;
    }

    pauseAllAgents() {
        const top = this.deps.orchestrator.getActiveTopology();
        if (!top) return;
        top.nodes
            .filter((n) => n.type === 'agent' || n.type === 'router')
            .forEach((n) => {
                this.transitionLifecycle(n.id, this.lifecycleStates.get(n.id) || 'ready', 'paused');
                this.deps.orchestrator.setNodeDisabled(n.id, true);
            });
    }

    resumeAllAgents() {
        const top = this.deps.orchestrator.getActiveTopology();
        if (!top) return;
        top.nodes
            .filter((n) => n.type === 'agent' || n.type === 'router')
            .forEach((n) => {
                this.transitionLifecycle(n.id, this.lifecycleStates.get(n.id) || 'paused', 'ready');
                this.deps.orchestrator.setNodeDisabled(n.id, false);
            });
    }

    async restartAgent(agentId: string, signal?: AbortSignal): Promise<void> {
        const current = this.lifecycleStates.get(agentId) || 'ready';
        this.transitionLifecycle(agentId, current, 'initializing');
        this.stats.set(agentId, this.emptyStats());
        this._trimStats();
        this.deps.orchestrator.setNodeDisabled(agentId, false);
        await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(() => {
                // 1.5: remove the abort listener on the success path too —
                // { once: true } only fires on abort, so every restart
                // pinned a closure on the caller session signal.
                if (signal) signal.removeEventListener('abort', onAbort);
                resolve();
            }, 500);
            function onAbort(): void {
                clearTimeout(timer);
                reject(new DOMException('Aborted', 'AbortError'));
            }
            signal?.addEventListener('abort', onAbort, { once: true });
        }).catch((err) =>
            LOGGER.debug('AgentService', 'restartAgent delayed promise', { error: String(err) }),
        );
        if (!this.lifecycleStates.has(agentId)) return;
        this.transitionLifecycle(agentId, 'initializing', 'ready');
        this.deps.eventBus.emit(EVENTS.AGENT_RESTARTED, { id: agentId });
    }

    exportAgents() {
        const top = this.deps.orchestrator.getActiveTopology();
        if (!top) return JSON.stringify([]);
        const agents = top.nodes
            .filter((n) => n.type === 'agent' || n.type === 'router')
            .map((n) => ({
                id: n.id,
                type: n.type,
                label: n.label,
                config: n.config,
                // AGEMS 0.11: include tool/skill slugs for re-linking
                tools: (n.config?.tools as string[]) ?? [],
                // skills stored via agentSkills table — fallback to config.skills
                skills: ((n.config as Record<string, unknown>)?.skills as string[]) ?? [],
            }));
        return JSON.stringify({ agents, exportedAt: Date.now(), version: 1 }, null, 2);
    }

    importAgents(jsonData: string) {
        try {
            const parsed = safeJsonParse(jsonData) as { agents?: unknown[] } | unknown[];
            const imported = Array.isArray(parsed) ? parsed : (parsed as { agents?: unknown[] }).agents;
            if (!Array.isArray(imported)) throw new Error('Invalid format');
            const top = this.deps.orchestrator.getActiveTopology();
            if (!top) return 0;
            const ALLOWED_NODE_TYPES = ['agent', 'router', 'tool', 'input', 'output'];
            const ALLOWED_CONFIG_KEYS = [
                'roleName',
                'roleId',
                'prompt',
                'tools',
                'temperature',
                'model',
                'capabilities',
                'provider',
                'keyId',
                'avatar',
                'slug',
                'type',
                'skills',
            ];
            let count = 0;
            let toolsLinked = 0;
            let skillsLinked = 0;
            const importedIds = new Set<string>();
            for (const item of imported as Array<Record<string, unknown>>) {
                if (typeof item.id !== 'string' || typeof item.type !== 'string') continue;
                if (!ALLOWED_NODE_TYPES.includes(item.type as string)) continue;
                const sanitizedConfig: Record<string, unknown> = {};
                const cfg = item.config as Record<string, unknown> | undefined;
                if (cfg && typeof cfg === 'object') {
                    for (const key of ALLOWED_CONFIG_KEYS) {
                        if (key in cfg)
                            sanitizedConfig[key] = cfg[key];
                    }
                }
                // Re-link tools/skills by slug: if tool slug not in allowed, try to keep; in prod would lookup ToolCatalog by slug
                const rawTools = (item as Record<string, unknown>).tools as string[] | undefined ?? (cfg?.tools as string[] | undefined);
                if (rawTools?.length) {
                    sanitizedConfig.tools = rawTools;
                    toolsLinked += rawTools.length;
                }
                const rawSkills = (item as Record<string, unknown>).skills as string[] | undefined ?? (cfg?.skills as string[] | undefined);
                if (rawSkills?.length) {
                    (sanitizedConfig as Record<string, unknown>).skills = rawSkills;
                    skillsLinked += rawSkills.length;
                }
                const exists = top.nodes.some((n) => n.id === item.id);
                const newId = exists ? `agent-${crypto.randomUUID()}` : (item.id as string);
                if (!exists || item.id) {
                    top.nodes.push({
                        id: newId,
                        type: item.type as typeof top.nodes[number]['type'],
                        label: (item.label as string) ?? '',
                        config: sanitizedConfig,
                    });
                    importedIds.add(newId);
                    count++;
                }
            }
            this.deps.orchestrator.mount({ ...top });
            // P0: only imported ids become custom (pre-existing registry
            // nodes stay registry-managed so code defaults keep flowing).
            for (const n of top.nodes) {
                if (importedIds.has(n.id)) this.customIds.add(n.id);
            }
            this.persistTopology();
            LOGGER.info('AgentService', 'imported', { count, toolsLinked, skillsLinked });
            return count;
        } catch (e) {
            LOGGER.error('AgentService', 'Failed to import agents', { error: e });
            throw new Error('Failed to import agents', { cause: e });
        }
    }

    resetStats(nodeId: string) {
        this.stats.set(nodeId, this.emptyStats());
        this._trimStats();
        this.persist();
    }

    resetAllStats() {
        this.stats.clear();
        this.persist();
    }

    getLifecycleState(agentId: string): AgentLifecycleState {
        return this.lifecycleStates.get(agentId) || 'ready';
    }

    /** Returns only an explicitly observed lifecycle state; unlike getLifecycleState,
     * this does not turn a missing state into the legacy default of `ready`.
     * The timestamp is process-local and is not a durable heartbeat. */
    getLifecycleStateSnapshot(agentId: string): {
        state: AgentLifecycleState | null;
        observedAt: number | null;
    } {
        return {
            state: this.lifecycleStates.get(agentId) ?? null,
            observedAt: this.lifecycleStateObservedAt.get(agentId) ?? null,
        };
    }

    setLifecycleState(agentId: string, state: AgentLifecycleState) {
        this.transitionLifecycle(agentId, this.lifecycleStates.get(agentId), state);
    }

    private transitionLifecycle(
        id: string,
        from: AgentLifecycleState | undefined,
        to: AgentLifecycleState,
    ) {
        if (from === to) return;
        this.lifecycleStates.set(id, to);
        this.lifecycleStateObservedAt.set(id, Date.now());
        this.deps.eventBus.emit(EVENTS.AGENT_LIFECYCLE_CHANGE, {
            id,
            from: from || 'initializing',
            to,
        });

        if (this.autoSpawnConfig.enabled && (to === 'busy' || to === 'idle')) {
            this.evaluateAutoSpawn();
        }
    }

    private evaluateAutoSpawn() {
        const top = this.deps.orchestrator.getActiveTopology();
        if (!top) return;

        // Built-in agents are part of the product: they are neither load
        // candidates for auto-cloning nor eligible for auto-termination.
        const agents = top.nodes.filter(
            (n) => (n.type === 'agent' || n.type === 'router') && !this.isSystemAgent(n.id),
        );
        const agentCount = agents.length;

        let busyCount = 0;
        let idleCount = 0;
        const idleAgents: { id: string; lastActive: number }[] = [];

        for (const a of agents) {
            const state = this.getLifecycleState(a.id);
            if (state === 'busy') busyCount++;
            else if (state === 'idle') {
                idleCount++;
                const stats = this.stats.get(a.id);
                if (stats) idleAgents.push({ id: a.id, lastActive: stats.lastActive });
            }
        }

        if (
            busyCount >= this.autoSpawnConfig.spawnThreshold &&
            busyCount === agentCount &&
            agentCount < this.autoSpawnConfig.maxAgents
        ) {
            const sourceAgent = agents.find((n) => !this.autoCloneIds.has(n.id)) || agents[0];
            if (sourceAgent) {
                const newId = this.spawnAgent(
                    `${sourceAgent.label} (Auto-clone)`,
                    undefined,
                    structuredClone(sourceAgent.config),
                );
                if (newId) {
                    this.autoCloneIds.add(newId);
                    this._trimCloneIds();
                }
            }
        }

        if (idleCount > this.autoSpawnConfig.spawnThreshold) {
            const now = Date.now();
            for (const idle of idleAgents) {
                if (now - idle.lastActive > this.autoSpawnConfig.terminateAfterMs) {
                    const node = agents.find((n) => n.id === idle.id);
                    if (node && this.autoCloneIds.has(node.id)) {
                        this.deleteAgent(idle.id);
                    }
                }
            }
        }
    }

    createGroup(
        name: string,
        agentIds: string[],
        description?: string,
        executionPattern?: GroupExecutionPattern,
        consensusThreshold?: number,
    ): AgentGroup {
        const group: AgentGroup = {
            id: `group-${crypto.randomUUID()}`,
            name,
            agentIds,
            description,
            created: Date.now(),
            executionPattern,
            consensusThreshold,
        };
        this.groups.push(group);
        this.persist();
        return group;
    }

    async executeGroup(groupId: string, input: string): Promise<string[]> {
        const group = this.groups.find((g) => g.id === groupId);
        if (!group || group.agentIds.length === 0) return [];
        const pattern = group.executionPattern || 'parallel';

        const top = this.deps.orchestrator.getActiveTopology();
        if (!top) return [];

        if (pattern === 'sequential' || pattern === 'pipeline') {
            const results: string[] = [];
            let pipelineOutput = input;
            for (const agentId of group.agentIds) {
                const node = top.nodes.find((n) => n.id === agentId);
                if (!node || this.deps.orchestrator.isNodeDisabled(agentId)) continue;
                const ctx: NodeContext = {
                    traceId: `group-${groupId}-${Date.now()}`,
                    history: [],
                    blackboard: {},
                    output: pipelineOutput,
                    targetNodeId: agentId,
                };
                try {
                    await this.deps.orchestrator.execute(ctx, 'production');
                    // Use blackboard output if available, otherwise keep previous
                    pipelineOutput = (ctx.blackboard?.lastOutput as string) || pipelineOutput;
                    results.push(`[${node.label}] completed`);
                } catch (e) {
                    LOGGER.warn('AgentService', `Node ${node.label} failed`, { error: e });
                    results.push(`[${node.label}] error`);
                }
            }
            return results;
        }

        const nodes = group.agentIds
            .map((id) => top.nodes.find((n) => n.id === id))
            .filter((n): n is ISNode => !!n && !this.deps.orchestrator.isNodeDisabled(n.id));

        if (nodes.length === 0) return [];

        const baseCtx: NodeContext = {
            traceId: `group-${groupId}-${Date.now()}`,
            history: [],
            blackboard: {},
            output: input,
            targetNodeId: '',
        };

        if (pattern === 'consensus' || pattern === 'debate') {
            const outputs = await Promise.allSettled(
                nodes.map((n) =>
                    this.executeSingleNode(n, { ...baseCtx, traceId: `group-${groupId}-${n.id}` }),
                ),
            );
            const results: string[] = outputs.map((r, i) =>
                r.status === 'fulfilled' ? r.value : `[${nodes[i]!.label}] error`,
            );
            if (pattern === 'consensus') {
                const threshold = group.consensusThreshold || 0.5;
                const succeeded = outputs.filter((r) => r.status === 'fulfilled').length;
                const agreement = succeeded / results.length;
                return agreement >= threshold ? results : ['[consensus] No agreement reached'];
            }
            return results;
        }

        const results = await Promise.allSettled(
            nodes.map((n) =>
                this.executeSingleNode(n, { ...baseCtx, traceId: `group-${groupId}-${n.id}` }),
            ),
        );
        return results.map((r, i) =>
            r.status === 'fulfilled' ? r.value : `[${nodes[i]!.label}] error`,
        );
    }

    private async executeSingleNode(node: ISNode, ctx: NodeContext): Promise<string> {
        try {
            await this.deps.orchestrator.execute(ctx, 'production');
            const stats = this.stats.get(node.id);
            return stats
                ? `[${node.label}] completed (${stats.calls} calls)`
                : `[${node.label}] no output`;
        } catch (e) {
            // 9.6: the error string below reaches the group result, but the
            // root cause never reached logs/metrics — now it does.
            LOGGER.error('AgentService', 'group node execution failed', {
                node: node.label,
                error: e instanceof Error ? e.message : String(e),
            });
            return `[${node.label}] error`;
        }
    }

    deleteGroup(id: string) {
        this.groups = this.groups.filter((g) => g.id !== id);
        this.persist();
    }

    getGroups(): AgentGroup[] {
        return [...this.groups];
    }

    addToGroup(groupId: string, agentId: string) {
        const group = this.groups.find((g) => g.id === groupId);
        if (group && !group.agentIds.includes(agentId)) {
            group.agentIds.push(agentId);
            this.persist();
        }
    }

    removeFromGroup(groupId: string, agentId: string) {
        const group = this.groups.find((g) => g.id === groupId);
        if (group) {
            group.agentIds = group.agentIds.filter((id) => id !== agentId);
            this.persist();
        }
    }
}
