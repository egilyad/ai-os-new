import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AgentAvatar, getAgentAvatar } from './AgentAvatar';
import { generateDeterministicAvatar } from '../../kernel/services/agent-avatar-service';

describe('AgentAvatar', () => {
    it('uses the same deterministic identity palette as the avatar service', () => {
        expect(getAgentAvatar('agent-alpha')).toEqual(generateDeterministicAvatar('agent-alpha'));
    });

    it('renders the canonical emoji identity with a circular shape', () => {
        const { container } = render(
            <AgentAvatar agentId="agent-alpha" name="Alpha" emoji="🧭" color="#64748b" size="lg" />,
        );

        const avatar = screen.getByRole('img', { name: 'Alpha' });
        expect(avatar.textContent).toBe('🧭');
        expect((avatar as HTMLElement).style.borderRadius).toBe('50%');
        expect((avatar as HTMLElement).style.width).toBe('64px');
        expect(container.querySelector('img')).toBeNull();
    });

    it('renders a persistent image override with the same circular geometry', () => {
        render(
            <AgentAvatar agentId="agent-alpha" name="Alpha" emoji="🧭" url="/avatars/alpha.png" size="md" />,
        );

        const avatar = screen.getByRole('img', { name: 'Alpha' }) as HTMLImageElement;
        expect(avatar.getAttribute('src')).toBe('/avatars/alpha.png');
        expect(avatar.style.borderRadius).toBe('50%');
        expect(avatar.width).toBe(40);
        expect(avatar.height).toBe(40);
    });

    it('keeps the deterministic mascot fallback and status indicator available', () => {
        const { container } = render(
            <AgentAvatar agentId="agent-alpha" name="Alpha" status="active" showStatus size="sm" />,
        );

        const avatar = screen.getByRole('img', { name: 'Alpha' }) as HTMLImageElement;
        expect(avatar.getAttribute('src')).toMatch(/^\/icons\/clawd\/clawd_/);
        expect(avatar.style.borderRadius).toBe('50%');
        expect(avatar.width).toBe(32);
        expect(container.querySelector('span[style*="var(--success)"]')).not.toBeNull();
    });
});
