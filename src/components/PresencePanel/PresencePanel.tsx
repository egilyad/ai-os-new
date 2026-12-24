import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { Activity, Users } from 'lucide-react';
import { presenceStore } from '../../kernel/instances/services-core';
import type { PresenceSnapshot, PresenceState } from '../../kernel/contracts/presence';
import { resolveAgentIdentity, UNKNOWN_AGENT_LABEL } from '../../kernel/services/agent-identity';
import { AgentAvatar } from '../AgentsPanel/AgentAvatar';

const STATE_LABELS: Record<PresenceState, string> = {
    offline: 'Offline',
    waking: 'Waking up',
    idle: 'Idle',
    listening: 'Listening',
    speaking: 'Speaking',
    thinking: 'Thinking',
    working_laptop: 'Working',
    researching: 'Researching',
    reading_docs: 'Reading documents',
    observing_debate: 'In debate',
    creating_artifact: 'Creating artifact',
    building_graph: 'Building graph',
    waiting_subagents: 'Waiting for agents',
    awaiting_approval: 'Awaiting approval',
    milestone_reached: 'Milestone reached',
    diagnosing: 'Diagnosing',
};

type PresenceFilter = 'all' | 'active' | 'idle' | 'offline';

const FILTERS: Array<{ id: PresenceFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'active', label: 'Active' },
    { id: 'idle', label: 'Idle' },
    { id: 'offline', label: 'Offline' },
];

const isActive = (state: PresenceState): boolean => state !== 'offline' && state !== 'idle';

const PresenceCard: React.FC<{ snapshot: PresenceSnapshot }> = ({ snapshot }) => {
    const identity = resolveAgentIdentity(snapshot.agentId);
    const displayName = identity.displayName === UNKNOWN_AGENT_LABEL
        ? snapshot.agentId
        : identity.displayName;
    const secondaryDetails = [identity.baseRole, identity.providerName, identity.model]
        .filter(Boolean);

    return (
        <article className={`presence-card presence-card--${snapshot.state}`}>
            <div className="presence-card__avatar-wrap">
                <AgentAvatar
                    agentId={snapshot.agentId}
                    name={displayName}
                    size="lg"
                    color={identity.avatar.color}
                    visualKind={identity.avatar.visualKind}
                    emoji={identity.avatar.emoji}
                    url={identity.avatar.url}
                    status={snapshot.state === 'offline' ? undefined : isActive(snapshot.state) ? 'active' : 'paused'}
                    showStatus
                />
            </div>
            <div className="presence-card__details">
                <strong className="presence-card__name">{displayName}</strong>
                {secondaryDetails.length > 0 && (
                    <span className="presence-card__identity-meta">{secondaryDetails.join(' · ')}</span>
                )}
                <span className="presence-card__state">{STATE_LABELS[snapshot.state]}</span>
                {snapshot.reason && <span className="presence-card__reason">{snapshot.reason}</span>}
                <span className="presence-card__meta">
                    Updated {new Date(snapshot.lastEventAt).toLocaleTimeString()}
                </span>
            </div>
        </article>
    );
};

export const PresencePanel: React.FC = () => {
    const snapshots = useSyncExternalStore(
        presenceStore.subscribe,
        presenceStore.getSnapshot,
        presenceStore.getSnapshot,
    );
    const [filter, setFilter] = useState<PresenceFilter>('all');
    const active = snapshots.filter((snapshot) => isActive(snapshot.state));
    const ordered = useMemo(() => snapshots
        .filter((snapshot) => {
            if (filter === 'active') return isActive(snapshot.state);
            if (filter === 'idle' || filter === 'offline') return snapshot.state === filter;
            return true;
        })
        .sort((a, b) => a.agentId.localeCompare(b.agentId)), [snapshots, filter]);

    return (
        <div className="presence-panel">
            <header className="presence-panel__header">
                <div>
                    <h2>Agent Presence</h2>
                    <p>Live runtime states and current activities across the agent topology.</p>
                </div>
                <div className="presence-panel__summary">
                    <span><Users size={15} /> {snapshots.length} agents</span>
                    <span><Activity size={15} /> {active.length} active</span>
                </div>
            </header>
            {snapshots.length > 0 && (
                <nav className="presence-panel__filters" aria-label="Filter agents by presence">
                    {FILTERS.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            className={`presence-panel__filter${filter === item.id ? ' is-active' : ''}`}
                            aria-pressed={filter === item.id}
                            onClick={() => setFilter(item.id)}
                        >
                            {item.label}
                            {item.id === 'all' ? ` (${snapshots.length})` : item.id === 'active' ? ` (${active.length})` : ` (${snapshots.filter((snapshot) => snapshot.state === item.id).length})`}
                        </button>
                    ))}
                </nav>
            )}
            {snapshots.length === 0 ? (
                <div className="presence-panel__empty">
                    <Activity size={28} />
                    <strong>No presence snapshots yet</strong>
                    <span>Agent states appear after the runtime topology is ready.</span>
                </div>
            ) : ordered.length === 0 ? (
                <div className="presence-panel__empty" role="status">
                    <Activity size={24} />
                    <strong>No agents in this filter</strong>
                    <span>Choose another presence filter to see more agents.</span>
                </div>
            ) : (
                <div className="presence-panel__grid">
                    {ordered.map((snapshot) => <PresenceCard key={snapshot.agentId} snapshot={snapshot} />)}
                </div>
            )}
        </div>
    );
};

export default PresencePanel;
