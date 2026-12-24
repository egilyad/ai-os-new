import { motion } from 'framer-motion';
import { MessageSquare } from 'lucide-react';
import type { TournamentMatch } from './tournament-types';
import { roleColors } from './tournament-constants';
import { AgentAvatar } from '../AgentsPanel/AgentAvatar';
import { AgentDisplay } from '../Common/AgentDisplay';

interface Props {
    match: TournamentMatch;
    expandedMatch: string | null;
    onStartMatch?: (matchId: string) => void;
}

const MatchDetail: React.FC<Props> = ({ match, expandedMatch, onStartMatch }) => {
    if (expandedMatch !== match.id) return null;

    return (
        <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            style={{ overflow: 'hidden' }}
        >
            <div
                style={{
                    padding: '0.75rem',
                    borderRadius: 10,
                    background: 'var(--bg-main)',
                    border: '1px solid var(--border)',
                }}
            >
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                        marginBottom: '0.5rem',
                    }}
                >
                    <MessageSquare size={14} color="#3b82f6" />
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                        {match.topic}
                    </span>
                </div>
                <div
                    style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}
                >
                    <div>
                        <div
                            style={{
                                fontSize: '0.6rem',
                                color: 'var(--text-muted)',
                                textTransform: 'uppercase',
                                marginBottom: '0.2rem',
                            }}
                        >
                            Participant A
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            {match.participantA.agentId ? (
                                <AgentDisplay agentId={match.participantA.agentId} variant="compact" size={28} showModel={false} showProvider={false} />
                            ) : (
                                <AgentAvatar agentId={'tournament:' + match.participantA.name} name={match.participantA.name} visualKind="general" size={28} />
                            )}
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-main)', fontWeight: 600 }}>{match.participantA.name}</span>
                        </div>
                        <div
                            style={{
                                fontSize: '0.6rem',
                                color: roleColors[match.participantA.role],
                            }}
                        >
                            {match.participantA.role}
                        </div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                        <div
                            style={{
                                fontSize: '0.6rem',
                                color: 'var(--text-muted)',
                                textTransform: 'uppercase',
                                marginBottom: '0.2rem',
                            }}
                        >
                            Result
                        </div>
                        <div
                            style={{
                                fontSize: '0.75rem',
                                color: match.winner ? '#10b981' : '#f59e0b',
                                fontWeight: 700,
                            }}
                        >
                            {match.winner === 'A' && '← Winner'}
                            {match.winner === 'B' && 'Winner →'}
                            {match.winner === 'draw' && 'Draw'}
                            {!match.winner && 'TBD'}
                        </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                        <div
                            style={{
                                fontSize: '0.6rem',
                                color: 'var(--text-muted)',
                                textTransform: 'uppercase',
                                marginBottom: '0.2rem',
                            }}
                        >
                            Participant B
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.4rem' }}>
                            {match.participantB.agentId ? (
                                <AgentDisplay agentId={match.participantB.agentId} variant="compact" size={28} showModel={false} showProvider={false} />
                            ) : (
                                <AgentAvatar agentId={'tournament:' + match.participantB.name} name={match.participantB.name} visualKind="general" size={28} />
                            )}
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-main)', fontWeight: 600 }}>{match.participantB.name}</span>
                        </div>
                        <div
                            style={{
                                fontSize: '0.6rem',
                                color: roleColors[match.participantB.role],
                            }}
                        >
                            {match.participantB.role}
                        </div>
                    </div>
                </div>
                {match.summary && (
                    <div
                        style={{
                            marginTop: '0.5rem',
                            paddingTop: '0.5rem',
                            borderTop: '1px solid var(--border)',
                            fontSize: '0.7rem',
                            color: 'var(--slate-400)',
                            lineHeight: 1.5,
                        }}
                    >
                        {match.summary}
                    </div>
                )}
                {match.status === 'pending' && onStartMatch && (
                    <button
                        onClick={() => onStartMatch(match.id)}
                        style={{
                            marginTop: '0.5rem',
                            padding: '0.4rem 1rem',
                            borderRadius: 6,
                            background: 'var(--accent)',
                            border: 'none',
                            color: 'white',
                            fontWeight: 700,
                            fontSize: '0.7rem',
                            cursor: 'pointer',
                        }}
                    >
                        Start Match
                    </button>
                )}
            </div>
        </motion.div>
    );
};

export default MatchDetail;
