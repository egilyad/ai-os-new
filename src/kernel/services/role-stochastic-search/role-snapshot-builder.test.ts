import { describe, expect, it, vi } from 'vitest';
import type { IAgentResolver } from '../../contracts/conversation/agent-resolver';
import type { Role } from '../../types/role-types';
import { detectRolePromptDrift, RoleApplier, RoleSnapshotBuilder } from './role-snapshot-builder';

function makeRole(overrides: Partial<Role> = {}): Role {
    return {
        id: 'role-critic',
        name: 'Critical Auditor',
        description: 'Find weaknesses.',
        systemPrompt: 'Inspect assumptions and identify edge cases.',
        baseTemperature: 0.1,
        capabilities: ['tools:execute'],
        permissions: ['tools:execute'],
        metadata: { category: 'analytical', created: 1, updated: 2, version: '3' },
        ...overrides,
    };
}

function makeBuilder(role: Role | undefined = makeRole(), missingRole = false) {
    const whenReady = vi.fn(async () => undefined);
    const getRole = vi.fn(() => missingRole ? undefined : role);
    const resolveAgent = vi.fn(() => ({
        id: 'agent-a',
        name: 'Agent A',
        role: 'Researcher',
        systemPrompt: 'Base agent instruction.',
        provider: 'openai',
        model: 'gpt-test',
    }));
    const builder = new RoleSnapshotBuilder({
        roleService: { whenReady, getRole },
        agentResolver: { resolveAgent } as unknown as IAgentResolver,
        now: () => 1234,
    });
    return { builder, whenReady, getRole, resolveAgent };
}

describe('RoleSnapshotBuilder', () => {
    it('waits for RoleService readiness and freezes exact role and agent instructions', async () => {
        const role = makeRole();
        const { builder, whenReady, getRole, resolveAgent } = makeBuilder(role);

        const snapshot = await builder.build('agent-a', 'role-critic');

        expect(whenReady).toHaveBeenCalledOnce();
        expect(getRole).toHaveBeenCalledWith('role-critic');
        expect(resolveAgent).toHaveBeenCalledWith('agent-a');
        expect(snapshot).toMatchObject({
            agentId: 'agent-a',
            agentName: 'Agent A',
            agentSystemPrompt: 'Base agent instruction.',
            provider: 'openai',
            model: 'gpt-test',
            roleId: 'role-critic',
            roleName: 'Critical Auditor',
            roleSystemPrompt: role.systemPrompt,
            roleMetadataVersion: '3',
            roleBaseTemperature: 0.1,
            capturedAt: 1234,
        });
        expect(snapshot.rolePromptHash).toMatch(/^[a-f0-9]{64}$/);
        expect(Object.isFrozen(snapshot)).toBe(true);
        expect(role.systemPrompt).toBe('Inspect assumptions and identify edge cases.');
        expect(role.permissions).toEqual(['tools:execute']);
    });

    it('rejects missing roles and empty role instructions', async () => {
        await expect(makeBuilder(undefined, true).builder.build('agent-a', 'missing')).rejects.toThrow(
            'does not exist',
        );
        await expect(
            makeBuilder(makeRole({ systemPrompt: '   ' })).builder.build('agent-a', 'role-critic'),
        ).rejects.toThrow('no system prompt');
    });

    it('requires an explicit provider and model for controlled experiments', async () => {
        const resolver = {
            resolveAgent: () => ({
                id: 'agent-a',
                name: 'Agent A',
                role: 'Researcher',
                provider: 'openai',
            }),
        } as unknown as IAgentResolver;
        const incomplete = new RoleSnapshotBuilder({
            roleService: {
                whenReady: async () => undefined,
                getRole: () => makeRole(),
            },
            agentResolver: resolver,
        });

        await expect(incomplete.build('agent-a', 'role-critic')).rejects.toThrow(
            'explicit provider and model',
        );
    });

    it('accepts an explicit experiment provider/model when the agent is auto-routed', async () => {
        const resolver = {
            resolveAgent: () => ({
                id: 'agent-a',
                name: 'Agent A',
                role: 'Researcher',
                systemPrompt: 'Base agent instruction.',
            }),
        } as unknown as IAgentResolver;
        const builder = new RoleSnapshotBuilder({
            roleService: {
                whenReady: async () => undefined,
                getRole: () => makeRole(),
            },
            agentResolver: resolver,
        });

        const snapshot = await builder.build('agent-a', 'role-critic', {
            provider: 'anthropic',
            model: 'claude-sonnet',
        });

        expect(snapshot.provider).toBe('anthropic');
        expect(snapshot.model).toBe('claude-sonnet');
    });

    it('builds an agent-only baseline slot without reading or applying a role', async () => {
        const { builder, getRole } = makeBuilder();

        const snapshot = await builder.build('agent-a', null);
        const messages = new RoleApplier().apply(snapshot, 'Baseline query');

        expect(snapshot.roleId).toBeNull();
        expect(snapshot.roleName).toBe('Agent baseline');
        expect(snapshot.roleSystemPrompt).toBe('');
        expect(snapshot.rolePromptHash).toMatch(/^[a-f0-9]{64}$/);
        expect(getRole).not.toHaveBeenCalled();
        expect(messages[0].content).toBe('Base agent instruction.');
        expect(messages[0].content).not.toContain('Experiment role instruction');
        expect(messages[1].content).toBe('Baseline query');
    });

    it('applies role instructions per run without changing the original query', async () => {
        const { builder } = makeBuilder();
        const snapshot = await builder.build('agent-a', 'role-critic');
        const query = '  Keep this query exactly as supplied.  ';
        const messages = new RoleApplier().apply(snapshot, query);

        expect(messages).toHaveLength(2);
        expect(messages[0].role).toBe('system');
        expect(messages[0].content).toContain('Base agent instruction.');
        expect(messages[0].content).toContain('Inspect assumptions and identify edge cases.');
        expect(messages[0].content).toContain('does not grant permissions');
        expect(messages[1]).toEqual({ role: 'user', content: query });
        expect(Object.isFrozen(messages)).toBe(true);
        expect(Object.isFrozen(messages[0])).toBe(true);
    });
});

describe('role prompt drift comparison', () => {
    it('detects changed prompts without changing the frozen snapshot', async () => {
        const role = makeRole();
        const { builder } = makeBuilder(role);
        const frozen = await builder.build('agent-a', 'role-critic');
        role.systemPrompt = 'A different perspective.';
        const current = await builder.build('agent-a', 'role-critic');
        expect(detectRolePromptDrift(frozen, current)).toEqual({
            roleId: 'role-critic', oldHash: frozen.rolePromptHash, newHash: current.rolePromptHash,
        });
        expect(frozen.roleSystemPrompt).toBe('Inspect assumptions and identify edge cases.');
        expect(detectRolePromptDrift(frozen, frozen)).toBeNull();
    });

    it('rejects comparisons between different roles and ignores baseline', () => {
        expect(() => detectRolePromptDrift(
            { roleId: 'a', rolePromptHash: '1' }, { roleId: 'b', rolePromptHash: '2' },
        )).toThrow();
        expect(detectRolePromptDrift(
            { roleId: null, rolePromptHash: '1' }, { roleId: null, rolePromptHash: '2' },
        )).toBeNull();
    });
});
