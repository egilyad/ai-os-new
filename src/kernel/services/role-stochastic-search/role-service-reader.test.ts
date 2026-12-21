import { describe, expect, it, vi } from 'vitest';
import type { Role } from '../../types/role-types';
import type { RoleService } from '../role-service';
import { RoleServiceReader } from './role-service-reader';

const role: Role = {
    id: 'role-reviewer',
    name: 'Reviewer',
    systemPrompt: 'Review claims and evidence.',
    capabilities: [],
    permissions: ['chat:send'],
    metadata: { category: 'analytical', created: 1, updated: 2, version: 'v4' },
};

function makeReader(current: Role | undefined = role) {
    const whenReady = vi.fn(async () => undefined);
    const getRole = vi.fn((): Role | undefined => current);
    const reader = new RoleServiceReader({
        whenReady,
        getRole,
    } as unknown as Pick<RoleService, 'whenReady' | 'getRole'>);
    return { reader, whenReady, getRole };
}

describe('RoleServiceReader', () => {
    it('waits for RoleService and captures an immutable exact instruction snapshot', async () => {
        const { reader, whenReady, getRole } = makeReader();
        const snapshot = await reader.getRoleSnapshot('role-reviewer');

        expect(whenReady).toHaveBeenCalledOnce();
        expect(getRole).toHaveBeenCalledWith('role-reviewer');
        expect(snapshot).toMatchObject({
            roleId: 'role-reviewer',
            name: 'Reviewer',
            instruction: 'Review claims and evidence.',
            version: 'v4',
        });
        expect(snapshot?.promptHash).toMatch(/^[a-f0-9]{64}$/);
        expect(Object.isFrozen(snapshot)).toBe(true);
    });

    it('returns undefined for a deleted role so drift policy can decide what to do', async () => {
        const { reader, getRole } = makeReader();
        getRole.mockReturnValue(undefined);
        await expect(reader.getRoleSnapshot('deleted-role')).resolves.toBeUndefined();
    });

    it('preserves requested role order and fails if a role disappears during capture', async () => {
        const second: Role = { ...role, id: 'role-second', name: 'Second' };
        const getRole = vi.fn((id: string) => (id === role.id ? role : second));
        const reader = new RoleServiceReader({
            whenReady: async () => undefined,
            getRole,
        } as unknown as Pick<RoleService, 'whenReady' | 'getRole'>);

        const snapshots = await reader.getRoleSnapshots(['role-second', 'role-reviewer']);
        expect(snapshots.map((entry) => entry.roleId)).toEqual(['role-second', 'role-reviewer']);

        const missing = new RoleServiceReader({
            whenReady: async () => undefined,
            getRole: () => undefined,
        } as unknown as Pick<RoleService, 'whenReady' | 'getRole'>);
        await expect(missing.getRoleSnapshots(['deleted-role'])).rejects.toThrow('no longer exists');
    });
});
