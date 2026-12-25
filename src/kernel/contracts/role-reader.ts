import type { RoleInstructionsSnapshotEntry } from './role-stochastic-search';

export interface IRolesReader {
    getRoleSnapshot(roleId: string): Promise<RoleInstructionsSnapshotEntry | undefined>;
    getRoleSnapshots(roleIds: readonly string[]): Promise<RoleInstructionsSnapshotEntry[]>;
}
