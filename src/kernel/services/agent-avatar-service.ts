/**
 * Agent Avatar Service
 * Deterministic avatar generation from agent IDs
 */

import { rootLogger } from './logger-service';
import { AGENT_AVATAR_COLORS, AGENT_AVATAR_EMOJIS, generateCanonicalAgentAvatar, hashAgentId } from './agent-avatar-palette';

const LOGGER = rootLogger.child('AgentAvatar');

export interface AvatarConfig {
    emojiPool: string[];
    colorPool: string[];
    shape: 'circle' | 'square' | 'rounded';
}

const DEFAULT_CONFIG: AvatarConfig = {
    emojiPool: [...AGENT_AVATAR_EMOJIS],
    colorPool: [...AGENT_AVATAR_COLORS],
    shape: 'circle',
};

export interface Avatar {
    emoji: string;
    color: string;
    initials: string;
    seed: string;
}

/** Pure deterministic avatar generator shared with the UI renderer. */
export function generateDeterministicAvatar(agentId: string): { emoji: string; color: string } {
    return generateCanonicalAgentAvatar(agentId);
}

const MAX_AVATARS = 200;

export class AgentAvatarService {
    private config: AvatarConfig;
    private customAvatars: Map<string, { emoji: string; color: string }> = new Map();

    constructor(config: Partial<AvatarConfig> = {}) {
        this.config = { ...DEFAULT_CONFIG, ...config };
    }

    /**
     * Generate deterministic avatar from agent ID
     */
    generate(agentId: string): Avatar {
        // Check for custom avatar first
        const custom = this.customAvatars.get(agentId);
        if (custom) {
            return {
                ...custom,
                initials: this.getInitials(agentId),
                seed: agentId,
            };
        }

        // The default service path must match the UI's canonical identity
        // generator exactly. Custom pools remain supported as an explicit override.
        const usesCanonicalPools =
            this.config.emojiPool.length === AGENT_AVATAR_EMOJIS.length &&
            this.config.colorPool.length === AGENT_AVATAR_COLORS.length &&
            this.config.emojiPool.every((value, index) => value === AGENT_AVATAR_EMOJIS[index]) &&
            this.config.colorPool.every((value, index) => value === AGENT_AVATAR_COLORS[index]);
        const canonical = usesCanonicalPools ? generateCanonicalAgentAvatar(agentId) : null;
        const hash = this.hashString(agentId);
        const emoji = canonical?.emoji ?? this.config.emojiPool[hash % this.config.emojiPool.length]!;
        const color = canonical?.color ?? this.config.colorPool[hash % this.config.colorPool.length]!;
        const initials = this.getInitials(agentId);

        return {
            emoji,
            color,
            initials,
            seed: agentId,
        };
    }

    /**
     * Generate CSS for avatar
     */
    getAvatarCSS(avatar: Avatar): Record<string, string> {
        return {
            backgroundColor: avatar.color,
            borderRadius:
                this.config.shape === 'circle'
                    ? '50%'
                    : this.config.shape === 'rounded'
                      ? '30%'
                      : '8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '1.2em',
            color: '#fff',
            fontWeight: 'bold',
            textShadow: '0 1px 2px rgba(0,0,0,0.3)',
        };
    }

    /**
     * Set custom avatar for an agent
     */
    setCustomAvatar(agentId: string, emoji: string, color: string): void {
        this.customAvatars.set(agentId, { emoji, color });
        if (this.customAvatars.size > MAX_AVATARS) {
            const oldest = this.customAvatars.keys().next().value;
            if (oldest !== undefined) this.customAvatars.delete(oldest);
        }
        LOGGER.info('AgentAvatar', 'Custom avatar set', { agentId, emoji, color });
    }

    /**
     * Get custom avatar for an agent
     */
    getCustomAvatar(agentId: string): { emoji: string; color: string } | undefined {
        return this.customAvatars.get(agentId);
    }

    /**
     * Remove custom avatar (revert to deterministic)
     */
    removeCustomAvatar(agentId: string): void {
        this.customAvatars.delete(agentId);
        LOGGER.info('AgentAvatar', 'Custom avatar removed', { agentId });
    }

    /**
     * Get available emojis for selection
     */
    getAvailableEmojis(): string[] {
        return [...this.config.emojiPool];
    }

    /**
     * Get available colors for selection
     */
    getAvailableColors(): string[] {
        return [...this.config.colorPool];
    }

    /**
     * Generate avatar preview (for UI selection)
     */
    generatePreview(seed: string): Avatar {
        const hash = this.hashString(seed + '-preview');

        const emojiIndex = hash % this.config.emojiPool.length;
        const colorIndex = (hash >> 4) % this.config.colorPool.length;

        return {
            emoji: this.config.emojiPool[emojiIndex]!,
            color: this.config.colorPool[colorIndex]!,
            initials: this.getInitials(seed),
            seed,
        };
    }

    private getInitials(agentId: string): string {
        // Extract meaningful initials from agent ID
        const words = agentId
            .replace(/[^a-zA-Z\s]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length > 0)
            .slice(0, 2);

        if (words.length >= 2) {
            return (words[0]![0]! + words[1]![0]!).toUpperCase();
        }

        if (words.length === 1 && words[0]!.length >= 2) {
            return words[0]!.substring(0, 2).toUpperCase();
        }

        // Fallback: first 2 chars of hash
        return agentId.substring(0, 2).toUpperCase();
    }

    private hashString(str: string): number {
        return hashString(str);
    }

    /**
     * Clear all custom avatars
     */
    clearCustomAvatars(): void {
        this.customAvatars.clear();
        LOGGER.info('AgentAvatar', 'All custom avatars cleared');
    }
}

function hashString(str: string): number {
    return hashAgentId(str);
}
