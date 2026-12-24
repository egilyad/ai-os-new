import { useState } from 'react';
import { motion } from 'framer-motion';
import { resolveAgentIdentity, UNKNOWN_AGENT_LABEL } from '../kernel/services/agent-identity';
import { AgentAvatar } from './AgentsPanel/AgentAvatar';

interface TimelineItem {
    round: number;
    agentId: string;
    content: string;
    type: string;
    index: number;
    ts: string;
}

interface Props {
    visibleEvents: TimelineItem[];
    currentIndex: number;
    eventsEndRef: React.RefObject<HTMLDivElement | null>;
}

const DebateReplayTimeline: React.FC<Props> = ({ visibleEvents, currentIndex, eventsEndRef }) => {
    const [expanded, setExpanded] = useState<Set<number>>(new Set());
    const toggle = (idx: number) =>
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(idx)) next.delete(idx);
            else next.add(idx);
            return next;
        });
    return (
        <div
            style={{
                flex: 1,
                overflow: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.3rem',
            }}
        >
        {visibleEvents.length === 0 ? (
            <div
                style={{
                    padding: '2rem',
                    textAlign: 'center',
                    color: 'var(--text-muted)',
                    fontSize: '0.75rem',
                }}
            >
                No events yet. Press Play or Step Forward to begin.
            </div>
        ) : (
            visibleEvents.map((e, i) => (
                <motion.div
                    key={`${e.index}-${i}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.015, 0.5) }}
                >
                    {e.type === 'marker' ? (
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.5rem',
                                padding: '0.2rem 0',
                            }}
                        >
                            <div
                                style={{ flex: 1, height: 1, background: 'var(--border)' }}
                            />
                            <span
                                style={{
                                    fontSize: '0.65rem',
                                    color: 'var(--text-muted)',
                                    padding: '0.1rem 0.5rem',
                                    background: 'var(--surface-alt)',
                                    borderRadius: '4px',
                                }}
                            >
                                {e.content}
                            </span>
                            <div
                                style={{ flex: 1, height: 1, background: 'var(--border)' }}
                            />
                        </div>
                    ) : e.type === 'error' ? (
                        <div
                            style={{
                                padding: '0.5rem 0.75rem',
                                borderRadius: '6px',
                                background: 'var(--error-tint)',
                                border: '1px solid var(--error-tint)',
                            }}
                        >
                            <div
                                style={{
                                    fontSize: '0.65rem',
                                    fontWeight: 600,
                                    color: 'var(--error)',
                                    marginBottom: '0.2rem',
                                }}
                            >
                                {(() => {
                                    const identity = resolveAgentIdentity(e.agentId);
                                    return identity.displayName !== UNKNOWN_AGENT_LABEL ? identity.displayName : e.agentId;
                                })()}
                            </div>
                            <div
                                style={{
                                    fontSize: '0.7rem',
                                    color: 'var(--error)',
                                    lineHeight: 1.4,
                                    whiteSpace: 'pre-wrap',
                                }}
                            >
                                {e.content}
                            </div>
                        </div>
                    ) : (
                        <div
                            style={{
                                padding: '0.5rem 0.75rem',
                                borderRadius: '6px',
                                background:
                                    e.index === currentIndex
                                        ? 'var(--blue-tint, rgba(59,130,246,0.10))'
                                        : 'var(--bg-panel)',
                                border:
                                    e.index === currentIndex
                                        ? '1px solid var(--blue, #3b82f6)'
                                        : '1px solid transparent',
                            }}
                        >
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    marginBottom: '0.2rem',
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                                    {(() => {
                                        const identity = resolveAgentIdentity(e.agentId);
                                        const displayName = identity.displayName !== UNKNOWN_AGENT_LABEL ? identity.displayName : e.agentId;
                                        return (
                                            <AgentAvatar
                                                agentId={e.agentId}
                                                name={displayName}
                                                size={26}
                                                visualKind={identity.avatar.url ? undefined : identity.avatar.visualKind ?? 'general'}
                                                url={identity.avatar.url}
                                                color={identity.avatar.color}
                                                emoji={identity.avatar.emoji}
                                            />
                                        );
                                    })()}
                                <span
                                    style={{
                                        fontSize: '0.65rem',
                                        fontWeight: 600,
                                        color: 'var(--blue, #3b82f6)',
                                    }}
                                >
                                    {(() => {
                                        const identity = resolveAgentIdentity(e.agentId);
                                        return identity.displayName !== UNKNOWN_AGENT_LABEL ? identity.displayName : e.agentId;
                                    })()}
                                </span>
                                </div>
                                <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>
                                    #{e.index + 1} · {e.ts}
                                </span>
                            </div>
                            <div
                                style={{
                                    fontSize: '0.7rem',
                                    color: 'var(--text-main)',
                                    lineHeight: 1.5,
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-word',
                                }}
                            >
                                {(() => {
                                    const isExpanded = expanded.has(e.index);
                                    const needsTruncate = e.content.length > 600;
                                    const display = isExpanded ? e.content : e.content.slice(0, 600);
                                    return (
                                        <>
                                            {display}
                                            {needsTruncate && !isExpanded ? '...' : ''}
                                            {needsTruncate && (
                                                <button
                                                    onClick={() => toggle(e.index)}
                                                    style={{
                                                        marginLeft: 6,
                                                        padding: '1px 6px',
                                                        borderRadius: 4,
                                                        border: '1px solid var(--blue, #3b82f6)',
                                                        background: 'var(--blue-tint, rgba(59,130,246,0.10))',
                                                        color: '#60a5fa',
                                                        fontSize: '0.65rem',
                                                        fontWeight: 600,
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    {isExpanded ? 'свернуть' : 'развернуть полностью'}
                                                </button>
                                            )}
                                        </>
                                    );
                                })()}
                            </div>
                        </div>
                    )}
                </motion.div>
            ))
        )}
        <div ref={eventsEndRef} />
    </div>
    );
};

export default DebateReplayTimeline;
