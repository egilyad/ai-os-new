/** Shared deterministic identity palette for agent avatars. */
export const AGENT_AVATAR_EMOJIS = [
    '🤖', '🧠', '⚡', '🔧', '📊', '🛡️', '🎯', '💡', '🔬', '🎨',
    '📝', '🚀', '🧪', '🏗️', '🔍', '⚙️', '🌐', '🧩', '💻', '🎪',
] as const;

export const AGENT_AVATAR_COLORS = [
    '#3b82f6', '#10b981', '#a855f7', '#f59e0b', '#ef4444', '#06b6d4',
    '#ec4899', '#8b5cf6', '#14b8a6', '#f97316', '#6366f1', '#84cc16',
] as const;

export function hashAgentId(agentId: string): number {
    let hash = 0;
    for (let i = 0; i < agentId.length; i++) {
        hash = ((hash << 5) - hash + agentId.charCodeAt(i)) | 0;
    }
    return Math.abs(hash);
}

export function generateCanonicalAgentAvatar(agentId: string): { emoji: string; color: string } {
    const safeId = agentId || 'unknown';
    const hash = hashAgentId(safeId);
    return {
        emoji: AGENT_AVATAR_EMOJIS[hash % AGENT_AVATAR_EMOJIS.length]!,
        color: AGENT_AVATAR_COLORS[hash % AGENT_AVATAR_COLORS.length]!,
    };
}
