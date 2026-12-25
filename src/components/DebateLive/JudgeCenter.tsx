import { motion } from 'framer-motion';
import { useDebateLiveStore } from '../../stores/debateLiveStore';
import type { TopologyNode } from '../../kernel/contracts/debate-runtime';
import { JudgeScales } from './JudgeScales';
import { resolveAgentIdentity, UNKNOWN_AGENT_LABEL } from '../../kernel/services/agent-identity';
import { AgentAvatar } from '../AgentsPanel/AgentAvatar';

interface Props {
    judge: TopologyNode;
    sessionId: string;
    phase: string;
}

export const JudgeCenter: React.FC<Props> = ({ judge, phase }) => {
    const isEvaluating = phase === 'consensus' || phase === 'summarizing';
    const judgeWeights = useDebateLiveStore((s) => s.judgeWeights);
    const identity = resolveAgentIdentity(judge.id);
    const displayName =
        identity.displayName !== UNKNOWN_AGENT_LABEL
            ? identity.displayName
            : judge.label?.trim() && judge.label.trim() !== judge.id
              ? judge.label.trim()
              : UNKNOWN_AGENT_LABEL;

    return (
        <motion.div
            animate={{
                scale: isEvaluating ? 1.1 : 1,
                boxShadow: isEvaluating
                    ? '0 0 30px rgba(251,191,36,0.5), 0 0 60px rgba(251,191,36,0.2)'
                    : '0 0 10px rgba(15,23,42,0.08)',
            }}
            transition={{ type: 'spring', damping: 15, stiffness: 150 }}
            style={{
                width: 80,
                height: 100,
                borderRadius: 16,
                background: 'linear-gradient(135deg, var(--surface-alt), var(--surface))',
                border: '1px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'absolute',
                left: '50%',
                top: '50%',
                marginLeft: -40,
                marginTop: -50,
                zIndex: 5,
                cursor: 'default',
                gap: 4,
            }}
        >
            <AgentAvatar
                agentId={judge.id}
                name={displayName}
                size={34}
                visualKind={identity.avatar.url ? undefined : identity.avatar.visualKind ?? 'management'}
                url={identity.avatar.url}
                color={identity.avatar.color}
                emoji={identity.avatar.emoji}
            />
            <JudgeScales
                proWeight={judgeWeights.pro}
                conWeight={judgeWeights.con}
                neutralWeight={judgeWeights.neutral}
            />
            <span
                style={{
                    color: 'var(--warning)',
                    fontWeight: 700,
                    fontSize: '0.6rem',
                    textAlign: 'center',
                    lineHeight: 1.2,
                }}
            >
                {displayName}
            </span>
        </motion.div>
    );
};
