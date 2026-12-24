import { resolveAgentIdentity } from '../../kernel/services/agent-identity';
import { AgentAvatar } from '../AgentsPanel/AgentAvatar';
import { useState } from 'react';
import { getPositionIcon } from './history-constants';

interface DebateArgument {
    id: string;
    agentId: string;
    agentName?: string;
    round: number;
    position?: string;
    content: string;
    confidence: number;
    provider?: string;
    model?: string;
}

interface HistoryArgumentRowProps {
    arg: DebateArgument;
}

const HistoryArgumentRow: React.FC<HistoryArgumentRowProps> = ({ arg }) => {
    const [expanded, setExpanded] = useState(false);
    const identity = resolveAgentIdentity(arg.agentId);
    const content = arg.content || '(no content)';
    const needsTruncate = content.length > 600;
    const display = expanded ? content : content.slice(0, 600);
    return (
        <div
            style={{
                display: 'flex',
                gap: '0.75rem',
                padding: '0.5rem 0.75rem',
                borderRadius: 12,
                background: 'var(--surface-alt)',
                alignItems: 'flex-start',
            }}
        >
        {identity.avatar.visualKind || identity.avatar.url ? (
            <AgentAvatar agentId={arg.agentId} name={arg.agentName || identity.displayName}
                size={24} visualKind={identity.avatar.visualKind} url={identity.avatar.url}
                color={identity.avatar.color} emoji={identity.avatar.emoji} />
        ) : <div
            style={{
                width: 24,
                height: 24,
                borderRadius: 8,
                background:
                    arg.position === 'pro'
                        ? 'rgba(59,130,246,0.15)'
                        : arg.position === 'con'
                          ? 'rgba(239,68,68,0.15)'
                          : 'rgba(148,163,184,0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                fontSize: '0.65rem',
                color:
                    arg.position === 'pro'
                        ? '#3b82f6'
                        : arg.position === 'con'
                          ? '#ef4444'
                          : '#94a3b8',
            }}
        >
            {getPositionIcon(arg.position)}
        </div>}
        <div style={{ flex: 1, minWidth: 0 }}>
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    marginBottom: '0.2rem',
                }}
            >
                <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-main)' }}>
                    {arg.agentName || arg.agentId}
                </span>
                <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Round {arg.round}</span>
                <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                    {Math.round((arg.confidence ?? 0) * 100)}%
                </span>
                {arg.provider && (
                    <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                        {arg.provider}/{arg.model}
                    </span>
                )}
            </div>
            <div
                style={{
                    fontSize: '0.85rem',
                    color: 'var(--text-main)',
                    lineHeight: 1.5,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    cursor: needsTruncate ? 'pointer' : undefined,
                }}
                onClick={() => needsTruncate && setExpanded((v) => !v)}
                title={needsTruncate ? (expanded ? 'Свернуть' : 'Развернуть') : undefined}
            >
                {display}
                {needsTruncate && !expanded ? '...' : ''}
                {needsTruncate && (
                    <span style={{ marginLeft: 6, fontSize: '0.7rem', color: '#60a5fa', fontWeight: 600 }}>
                        {expanded ? ' — свернуть' : ' — развернуть'}
                    </span>
                )}
            </div>
        </div>
    </div>
    );
};

export default HistoryArgumentRow;
