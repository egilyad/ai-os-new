import React, { useSyncExternalStore } from 'react';
import { Activity, Users } from 'lucide-react';
import { presenceStore } from '../../kernel/instances/services-core';
import type { PresenceSnapshot, PresenceState } from '../../kernel/contracts/presence';
import { resolveAgentIdentity, UNKNOWN_AGENT_LABEL } from '../../kernel/services/agent-identity';
import PresenceAvatarRenderer from '../Assistant/PresenceAvatarRenderer';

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
                <PresenceAvatarRenderer state={snapshot.state} size={64} label={`${displayName}: ${STATE_LABELS[snapshot.state]}`} />
                <span
                    className="presence-card__identity-avatar"
                    style={{ color: identity.avatar.color }}
                    title={identity.avatar.url ?? identity.avatar.emoji}
                    aria-hidden="true"
                >
                    {identity.avatar.emoji}
                </span>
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
    const active = snapshots.filter((snapshot) => snapshot.state !== 'offline' && snapshot.state !== 'idle');
    const ordered = [...snapshots].sort((a, b) => a.agentId.localeCompare(b.agentId));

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
            {ordered.length === 0 ? (
                <div className="presence-panel__empty">
                    <Activity size={28} />
                    <strong>No presence snapshots yet</strong>
                    <span>Agent states appear after the runtime topology is ready.</span>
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
