import type { IRolesReader } from '../../contracts/role-reader';
import type { RoleInstructionsSnapshotEntry } from '../../contracts/role-stochastic-search';
import type { RoleService } from '../role-service';

/** Read-only adapter over the canonical RoleService role library. */
export class RoleServiceReader implements IRolesReader {
    constructor(private readonly roleService: Pick<RoleService, 'whenReady' | 'getRole'>) {}

    async getRoleSnapshot(roleId: string): Promise<RoleInstructionsSnapshotEntry | undefined> {
        await this.roleService.whenReady();
        const role = this.roleService.getRole(roleId);
        if (!role) return undefined;

        const instruction = role.systemPrompt ?? '';
        const digest = await globalThis.crypto.subtle.digest(
            'SHA-256',
            new TextEncoder().encode(instruction),
        );
        const promptHash = Array.from(
            new Uint8Array(digest),
            (byte) => byte.toString(16).padStart(2, '0'),
        ).join('');

        return Object.freeze({
            roleId: role.id,
            name: role.name,
            instruction,
            ...(role.metadata.version !== undefined ? { version: role.metadata.version } : {}),
            promptHash,
        });
    }

    async getRoleSnapshots(roleIds: readonly string[]): Promise<RoleInstructionsSnapshotEntry[]> {
        await this.roleService.whenReady();
        const snapshots: RoleInstructionsSnapshotEntry[] = [];
        for (const roleId of roleIds) {
            const snapshot = await this.getRoleSnapshot(roleId);
            if (!snapshot) throw new Error(`Role "${roleId}" no longer exists in RoleService.`);
            snapshots.push(snapshot);
        }
        return snapshots;
    }
}
