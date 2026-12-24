import { RoleCharacter } from '../Common/RoleCharacter';
import type { RoleVisualKind } from '../../kernel/types/role-types';
import { generateCanonicalAgentAvatar } from '../../kernel/services/agent-avatar-palette';

// Clawd (Claude Code mascot) icon set — `public/icons/clawd/*.svg`.
// State icons used as deterministic per-agent avatars when no explicit status.
const CLAWD_STATE_ICONS = [
    'agent',
    'explore',
    'think',
    'answer',
    'ask',
    'focus',
    'plan',
    'eureka',
    'write',
    'review',
    'debug',
    'happy',
];

const STATUS_TO_CLAWD: Record<string, string> = {
    active: 'happy',
    paused: 'sleep',
    error: 'error',
};

export function getAgentAvatar(agentId: string): { color: string; emoji: string } {
    const avatar = generateCanonicalAgentAvatar(agentId || 'unknown');
    return { color: avatar.color, emoji: avatar.emoji };
}

interface AgentAvatarProps {
    agentId: string;
    /** Opt-in local character outfit; explicit image URLs retain priority. */
    visualKind?: RoleVisualKind;
    name?: string;
    size?: number | 'sm' | 'md' | 'lg';
    ring?: boolean;
    /** Optional canonical avatar override (emoji/color) from identity. */
    emoji?: string;
    color?: string;
    /** Optional persistent image; when present the avatar renders an <img>. */
    url?: string;
    /** AGEMS 0.6: status dot (green=active, yellow=paused, red=error) */
    status?: 'active' | 'paused' | 'error';
    showStatus?: boolean;
}

function hashString(value: string): number {
    let hash = 0;
    for (let index = 0; index < value.length; index++) {
        hash = (hash * 31 + value.charCodeAt(index)) | 0;
    }
    return hash >>> 0;
}

const SIZE_MAP: Record<string, number> = { sm: 32, md: 40, lg: 64 };

export const AgentAvatar: React.FC<AgentAvatarProps> = ({
    agentId,
    visualKind,
    name,
    size = 40,
    ring = false,
    color,
    emoji,
    url,
    status,
    showStatus = false,
}) => {
    const px = typeof size === 'string' ? SIZE_MAP[size] ?? 40 : size;
    const fallback = getAgentAvatar(agentId || 'unknown');
    const resolvedColor = color ?? fallback.color;
    const tip = name?.trim() || 'Unknown Agent';
    const dotColor = status === 'active' ? 'var(--success)' : status === 'paused' ? 'var(--warning)' : status === 'error' ? 'var(--error)' : null;

    if (url) {
        return (
            <div style={{ position: 'relative', width: px, height: px, flexShrink: 0 }}>
                <img
                    src={url}
                    alt={tip}
                    title={tip}
                    width={px}
                    height={px}
                    style={{
                        borderRadius: '50%',
                        objectFit: 'cover',
                        border: ring ? `2px solid ${resolvedColor}` : '2px solid transparent',
                        display: 'block',
                        userSelect: 'none',
                    }}
                />
                {showStatus && dotColor && <span style={{ position: 'absolute', right: -1, bottom: -1, width: px * 0.28, height: px * 0.28, borderRadius: '50%', background: dotColor, border: `2px solid var(--surface)` }} />}
            </div>
        );
    }

    if (visualKind) {
        return (
            <div style={{ position: 'relative', width: px, height: px, flexShrink: 0 }}>
                <RoleCharacter seed={agentId} kind={visualKind} size={px} label={tip} />
                {ring && <span aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: 16, border: `2px solid ${resolvedColor}`, pointerEvents: 'none', boxSizing: 'border-box' }} />}
                {showStatus && dotColor && <span style={{ position: 'absolute', right: -1, bottom: -1, width: px * 0.28, height: px * 0.28, borderRadius: '50%', background: dotColor, border: '2px solid var(--surface)' }} />}
            </div>
        );
    }

    if (emoji) {
        return (
            <div style={{ position: 'relative', width: px, height: px, flexShrink: 0 }}>
                <span
                    title={tip}
                    role="img"
                    aria-label={tip}
                    style={{
                        width: px,
                        height: px,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: '50%',
                        border: ring ? `2px solid ${resolvedColor}` : '2px solid transparent',
                        background: 'var(--surface-alt)',
                        fontSize: Math.round(px * 0.62),
                        lineHeight: 1,
                        userSelect: 'none',
                    }}
                >
                    {emoji}
                </span>
                {showStatus && dotColor && <span style={{ position: 'absolute', right: -1, bottom: -1, width: px * 0.28, height: px * 0.28, borderRadius: '50%', background: dotColor, border: `2px solid var(--surface)`, zIndex: 2 }} />}
            </div>
        );
    }

    const h = hashString(agentId || 'unknown');
    const clawdIcon = status
        ? STATUS_TO_CLAWD[status]
        : CLAWD_STATE_ICONS[h % CLAWD_STATE_ICONS.length];
    const src = `/icons/clawd/clawd_${clawdIcon}.svg`;

    return (
        <div style={{ position: 'relative', width: px, height: px, flexShrink: 0 }}>
            <img
                src={src}
                alt={tip}
                title={tip}
                width={px}
                height={px}
                style={{
                    display: 'block',
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: ring ? `2px solid ${resolvedColor}` : '2px solid transparent',
                    background: 'var(--surface-alt)',
                    userSelect: 'none',
                }}
            />
            {showStatus && dotColor && <span style={{ position: 'absolute', right: -1, bottom: -1, width: px * 0.28, height: px * 0.28, borderRadius: '50%', background: dotColor, border: `2px solid var(--surface)`, zIndex: 2 }} />}
        </div>
    );
};
