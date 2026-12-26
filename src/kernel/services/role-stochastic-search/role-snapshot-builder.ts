import type { IAgentResolver } from '../../contracts/conversation/agent-resolver';
import type { Role } from '../../types/role-types';
import type { RoleService } from '../role-service';

export interface RoleExecutionSnapshot {
    readonly agentId: string;
    readonly agentName: string;
    readonly agentSystemPrompt: string;
    readonly provider: string;
    readonly model: string;
    readonly roleId: string | null;
    readonly roleName: string;
    readonly roleSystemPrompt: string;
    readonly rolePromptHash: string;
    readonly roleMetadataVersion?: string;
    readonly roleBaseTemperature?: number;
    readonly capturedAt: number;
}

export interface RoleExperimentMessage {
    readonly role: 'system' | 'user';
    readonly content: string;
}

export interface RoleSnapshotBuilderDeps {
    roleService: Pick<RoleService, 'whenReady' | 'getRole'>;
    agentResolver: IAgentResolver;
    now?: () => number;
}

async function sha256(value: string): Promise<string> {
    const bytes = new TextEncoder().encode(value);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Captures the exact role and agent instructions for one experimental slot.
 * The builder is read-only: it never mutates Role records or agent topology.
 */
export class RoleSnapshotBuilder {
    constructor(private readonly deps: RoleSnapshotBuilderDeps) {}

    async build(
        agentId: string,
        roleId: string | null,
        executionTarget?: { provider?: string; model?: string },
    ): Promise<RoleExecutionSnapshot> {
        await this.deps.roleService.whenReady();

        const agent = this.deps.agentResolver.resolveAgent(agentId);
        if (!agent) {
            throw new Error(`Agent "${agentId}" could not be resolved from the active topology.`);
        }

        if (roleId !== null && !roleId.trim()) {
            throw new Error('Role id must be null for baseline or a non-empty role id.');
        }
        const role: Role | undefined =
            roleId !== null ? this.deps.roleService.getRole(roleId) : undefined;
        if (roleId !== null && !role) {
            throw new Error(`Role "${roleId}" does not exist in RoleService.`);
        }

        const roleSystemPrompt = role?.systemPrompt?.trim() ?? '';
        if (roleId !== null && !roleSystemPrompt) {
            throw new Error(`Role "${roleId}" has no system prompt and cannot be used in an experiment.`);
        }
        if (roleId === null && !agent.systemPrompt?.trim()) {
            throw new Error('Agent has no baseline system prompt for a baseline experiment slot.');
        }

        const provider = executionTarget?.provider?.trim() || agent.provider?.trim() || '';
        const model = executionTarget?.model?.trim() || agent.model?.trim() || '';
        if (!provider || !model) {
            throw new Error(
                `Agent "${agentId}" must have an explicit provider and model for a controlled role experiment.`,
            );
        }

        // Copy every mutable source field before awaiting Web Crypto so a
        // concurrent role edit cannot produce a mixed-version snapshot.
        const exactRolePrompt = role?.systemPrompt ?? '';
        const roleIdSnapshot = role?.id ?? null;
        const roleNameSnapshot = role?.name ?? 'Agent baseline';
        const roleMetadataVersion = role?.metadata.version;
        const roleBaseTemperature = role?.baseTemperature;
        const agentIdSnapshot = agent.id;
        const agentNameSnapshot = agent.name;
        const agentSystemPromptSnapshot = agent.systemPrompt ?? '';
        const rolePromptHash = await sha256(exactRolePrompt);

        return Object.freeze({
            agentId: agentIdSnapshot,
            agentName: agentNameSnapshot,
            agentSystemPrompt: agentSystemPromptSnapshot,
            provider,
            model,
            roleId: roleIdSnapshot,
            roleName: roleNameSnapshot,
            roleSystemPrompt: exactRolePrompt,
            rolePromptHash,
            roleMetadataVersion,
            roleBaseTemperature,
            capturedAt: (this.deps.now ?? Date.now)(),
        });
    }
}

/** Compare a frozen role instruction with a freshly captured role.
 * This is a pure comparison, not a pause or a user decision. Baseline slots
 * have no role instruction and are outside role-drift detection.
 */
export function detectRolePromptDrift(
    frozen: Pick<RoleExecutionSnapshot, 'roleId' | 'rolePromptHash'>,
    current: Pick<RoleExecutionSnapshot, 'roleId' | 'rolePromptHash'>,
): { roleId: string; oldHash: string; newHash: string } | null {
    if (frozen.roleId !== current.roleId) {
        throw new Error('Cannot compare snapshots of different roles.');
    }
    if (frozen.roleId === null || frozen.rolePromptHash === current.rolePromptHash) return null;
    return { roleId: frozen.roleId, oldHash: frozen.rolePromptHash, newHash: current.rolePromptHash };
}

/**
 * Builds a per-run message pair from an immutable slot snapshot.
 * The original query is passed through byte-for-byte; no global agent or role
 * configuration is changed and role permissions are deliberately ignored.
 */
export class RoleApplier {
    apply(snapshot: RoleExecutionSnapshot, originalQuery: string): readonly RoleExperimentMessage[] {
        const systemParts = [
            snapshot.agentSystemPrompt,
            ...(snapshot.roleId
                ? [
                      [
                          `Experiment role instruction — ${snapshot.roleName} (${snapshot.roleId})`,
                          'This instruction changes the perspective for this experiment only. It does not grant permissions or tool access.',
                          snapshot.roleSystemPrompt,
                      ].join('\n'),
                  ]
                : []),
        ].filter((part) => part.length > 0);

        return Object.freeze([
            Object.freeze({ role: 'system' as const, content: systemParts.join('\n\n') }),
            Object.freeze({ role: 'user' as const, content: originalQuery }),
        ]);
    }
}
