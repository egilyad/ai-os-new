import { getDexieDb } from './database-service';
import type { ApprovalPolicy, ApprovalRequest, ApprovalPreset } from '../types/agems-approval';

/** Canonical JSON for approval binding; rejects values JSON would silently omit. */
function canonicalApprovalJson(value: unknown, seen = new Set<object>()): string {
    if (value === null) return 'null';
    if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
    if (typeof value === 'number') {
        if (!Number.isFinite(value)) throw new Error('approval input contains a non-finite number');
        return Object.is(value, -0) ? '0' : JSON.stringify(value);
    }
    if (Array.isArray(value)) {
        if (seen.has(value)) throw new Error('approval input contains a cycle');
        seen.add(value);
        const result = '[' + value.map((item) => canonicalApprovalJson(item, seen)).join(',') + ']';
        seen.delete(value);
        return result;
    }
    if (typeof value === 'object') {
        const object = value as Record<string, unknown>;
        const prototype = Object.getPrototypeOf(object);
        if (prototype !== Object.prototype && prototype !== null) {
            throw new Error('approval input must contain only plain objects');
        }
        if (seen.has(object)) throw new Error('approval input contains a cycle');
        seen.add(object);
        const keys = Object.keys(object).sort();
        const result = '{' + keys.map((key) =>
            JSON.stringify(key) + ':' + canonicalApprovalJson(object[key], seen),
        ).join(',') + '}';
        seen.delete(object);
        return result;
    }
    throw new Error('approval input contains an unsupported value');
}

export async function digestApprovalInput(value: unknown): Promise<string> {
    if (!globalThis.crypto?.subtle) throw new Error('Web Crypto is unavailable for approval binding');
    const bytes = new TextEncoder().encode(canonicalApprovalJson(value));
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

import { PRESET_DEFAULTS } from '../types/agems-approval';

export interface AgemsApprovalDelegates {
    onResolved?: (req: ApprovalRequest, status: 'APPROVED' | 'REJECTED') => void;
}

export class AgemsApprovalService {
    delegates: AgemsApprovalDelegates = {};
    async getPolicy(agentId: string): Promise<ApprovalPolicy | undefined> {
        return (await getDexieDb()
            .approvalPolicies.where('agentId')
            .equals(agentId)
            .first()) as unknown as ApprovalPolicy | undefined;
    }

    private assertPresetAllowed(preset: ApprovalPreset, callerRole?: string): void {
        if (preset === 'AUTOPILOT' && callerRole !== 'admin') {
            throw new Error('AUTOPILOT preset requires an explicit admin caller');
        }
    }

    async setPreset(
        agentId: string,
        preset: ApprovalPreset,
        opts?: { callerRole?: string },
    ): Promise<ApprovalPolicy> {
        this.assertPresetAllowed(preset, opts?.callerRole);
        const existing = await this.getPolicy(agentId);
        const defaults = PRESET_DEFAULTS[preset];
        const policy: ApprovalPolicy = {
            ...((existing as ApprovalPolicy) ?? { agentId, preset, updatedAt: Date.now() }),
            agentId,
            preset,
            ...defaults,
            updatedAt: Date.now(),
        };
        if (existing?.id) {
            await getDexieDb().approvalPolicies.update(existing.id as number, policy as never);
            return { ...policy, id: existing.id } as ApprovalPolicy;
        }
        const id = (await getDexieDb().approvalPolicies.add(policy as never)) as unknown as number;
        return { ...policy, id } as ApprovalPolicy;
    }

    async requestApproval(
        input: Omit<ApprovalRequest, 'id' | 'status' | 'createdAt'>,
    ): Promise<ApprovalRequest> {
        const req: ApprovalRequest = {
            agentId: input.agentId,
            toolName: input.toolName,
            toolInput: input.toolInput,
            category: input.category,
            riskLevel: input.riskLevel,
            description: input.description,
            status: 'PENDING',
            expiresAt: input.expiresAt ?? Date.now() + 24 * 3600000,
            createdAt: Date.now(),
        };
        const id = (await getDexieDb().approvalRequests.add(req as never)) as unknown as number;
        return { ...req, id } as ApprovalRequest;
    }

    async resolve(
        id: number,
        status: 'APPROVED' | 'REJECTED',
        reason?: string,
        resolverId?: string,
    ): Promise<void> {
        const req = (await getDexieDb().approvalRequests.get(id)) as unknown as
            ApprovalRequest | undefined;
        if (!req) throw new Error(`Approval request not found: ${id}`);
        // ro2 §5.1: TTL — просроченная заявка переходит в EXPIRED
        // вместо исполнения по устаревшему решению человека.
        if (typeof req.expiresAt === 'number' && Date.now() > req.expiresAt) {
            await getDexieDb().approvalRequests.update(id, {
                status: 'EXPIRED',
                resolvedAt: Date.now(),
            } as never);
            throw new Error(`Approval request ${id} expired`);
        }
        // ro2 §5.1: атомарный переход только из PENDING — при конкурентных
        // resolve победитель один, остальные получают ошибку (нет двойного
        // onResolved / двойного исполнения инструмента).
        const updated = await getDexieDb()
            .approvalRequests.where('id')
            .equals(id)
            .modify((r) => {
                if (r.status !== 'PENDING')
                    throw new Error(`Approval request ${id} is already ${r.status}`);
                r.status = status;
                r.rejectionReason = reason;
                r.resolvedBy = resolverId;
                r.resolvedAt = Date.now();
            });
        if (updated === 0) throw new Error(`Approval request ${id} is already ${req.status}`);
        // B3: живой junction — решение уходит делегату (execution-bridge), best-effort.
        try {
            this.delegates.onResolved?.(
                { ...req, status, resolvedBy: resolverId, resolvedAt: Date.now() },
                status,
            );
        } catch {
            /* delegate must never break resolve */
        }
    }

    /**
     * Phase 73: claim одноразового approve (защита от повторного USE).
     * resolve() запрещает повторный RESOLVE, claim — повторный ЗАПУСК:
     * computer.use помечает заявку CONSUMED сразу после проверки, до loop.
     * Повторный claim/вызов падает (`already CONSUMED`), новый запуск
     * требует нового человеческого approve.
     */
    async claim(id: number): Promise<ApprovalRequest> {
        const req = (await getDexieDb().approvalRequests.get(id)) as unknown as
            ApprovalRequest | undefined;
        if (!req) throw new Error(`Approval request not found: ${id}`);
        // Атомарный переход только из APPROVED — исключает двойной запуск
        // компьютер-лупа/инструмента при конкурентных claim.
        const updated = await getDexieDb()
            .approvalRequests.where('id')
            .equals(id)
            .modify((r) => {
                if (r.status !== 'APPROVED')
                    throw new Error(`Approval request ${id} is already ${r.status}`);
                r.status = 'CONSUMED';
                r.resolvedAt = Date.now();
            });
        if (updated === 0) throw new Error(`Approval request ${id} is already ${req.status}`);
        return { ...req, status: 'CONSUMED' as const, resolvedAt: Date.now() };
    }


    /**
     * Atomically validates and consumes a human-approved request for one
     * exact browser invocation. AUTO_APPROVED is deliberately not accepted.
     */
    async claimBound(input: {
        approvalRequestId: number;
        expectedAgentId: string;
        expectedToolName: string;
        expectedInputDigest: string;
        now?: number;
    }): Promise<{
        approvalRequestId: number;
        agentId: string;
        toolName: string;
        inputDigest: string;
        resolvedBy: string;
        claimedAt: number;
    }> {
        const { approvalRequestId, expectedAgentId, expectedToolName, expectedInputDigest } = input;
        const now = input.now ?? Date.now();
        if (!Number.isSafeInteger(approvalRequestId) || approvalRequestId < 1) {
            throw new Error('invalid approval request id');
        }
        if (!expectedAgentId.trim() || !expectedToolName.trim()) {
            throw new Error('approval binding requires agent and tool identities');
        }
        if (!/^[a-f0-9]{64}$/i.test(expectedInputDigest)) {
            throw new Error('invalid expected approval input digest');
        }
        if (!Number.isFinite(now)) throw new Error('invalid approval claim timestamp');

        const table = getDexieDb().approvalRequests;
        const stored = await table.get(approvalRequestId) as unknown as ApprovalRequest | undefined;
        if (!stored) throw new Error(`Approval request not found: ${approvalRequestId}`);
        const approvedCanonicalInput = canonicalApprovalJson(stored.toolInput);
        const actualDigest = await digestApprovalInput(stored.toolInput);
        if (actualDigest !== expectedInputDigest.toLowerCase()) {
            throw new Error('approval input digest mismatch');
        }

        const db = getDexieDb();
        const outcome = await db.transaction('rw', db.approvalRequests, async () => {
            let claimed: ApprovalRequest | undefined;
            let failure: string | undefined;
            await db.approvalRequests.where('id').equals(approvalRequestId).modify((record) => {
                if (record.status !== 'APPROVED') {
                    failure = `Approval request ${approvalRequestId} is already ${record.status}`;
                    return;
                }
                // Re-check the exact approved payload inside the write transaction;
                // a concurrent edit between the initial hash and claim must not slip through.
                if (canonicalApprovalJson(record.toolInput) !== approvedCanonicalInput) {
                    failure = 'approval input changed during claim';
                    return;
                }
                if (record.agentId !== expectedAgentId || record.toolName !== expectedToolName) {
                    failure = 'approval identity binding mismatch';
                    return;
                }
                if (!Number.isFinite(record.expiresAt) || now >= (record.expiresAt as number)) {
                    record.status = 'EXPIRED';
                    record.resolvedAt = record.resolvedAt ?? now;
                    failure = `Approval request ${approvalRequestId} expired`;
                    return;
                }
                if (typeof record.resolvedBy !== 'string' || !record.resolvedBy.trim()) {
                    failure = 'approval has no trusted resolver identity';
                    return;
                }
                record.status = 'CONSUMED';
                record.consumedAt = now;
                claimed = { ...record } as ApprovalRequest;
            });
            return { claimed, failure };
        });
        if (outcome.failure) throw new Error(outcome.failure);
        if (!outcome.claimed) throw new Error('approval claim did not produce a consumed request');
        return {
            approvalRequestId,
            agentId: outcome.claimed.agentId,
            toolName: outcome.claimed.toolName,
            inputDigest: actualDigest,
            resolvedBy: outcome.claimed.resolvedBy!,
            claimedAt: now,
        };
    }

    async list(agentId?: string, status?: ApprovalRequest['status']): Promise<ApprovalRequest[]> {
        const col = getDexieDb().approvalRequests.toCollection();
        const all = (await col.toArray()) as unknown as ApprovalRequest[];
        let filtered = all;
        if (agentId) filtered = filtered.filter((r) => r.agentId === agentId);
        if (status) filtered = filtered.filter((r) => r.status === status);
        return filtered.sort((a, b) => b.createdAt - a.createdAt);
    }

    async updatePolicy(
        agentId: string,
        patch: Partial<ApprovalPolicy>,
        opts?: { callerRole?: string },
    ): Promise<ApprovalPolicy> {
        if (patch.preset) this.assertPresetAllowed(patch.preset, opts?.callerRole);
        // W4-044: never allow auto-approval after < 60 minutes — a 0-minute
        // timeout with a FREE preset silently auto-approves destructive actions.
        if (patch.autoApproveAfterMin !== undefined) {
            const min = patch.autoApproveAfterMin;
            if (typeof min !== 'number' || !Number.isFinite(min) || min < 60) {
                throw new Error('autoApproveAfterMin must be >= 60 minutes');
            }
        }
        const existing = await this.getPolicy(agentId);
        if (existing?.id) {
            await getDexieDb().approvalPolicies.update(
                existing.id as number,
                { ...patch, updatedAt: Date.now() } as never,
            );
            return { ...existing, ...patch, updatedAt: Date.now() } as ApprovalPolicy;
        }
        return this.setPreset(agentId, patch.preset ?? 'SUPERVISED', opts).then(async (pol) => {
            const { preset: _p, ...rest } = patch;
            void _p;
            if (Object.keys(rest).length) {
                await getDexieDb().approvalPolicies.update(
                    pol.id as number,
                    { ...rest, updatedAt: Date.now() } as never,
                );
                return { ...pol, ...rest } as ApprovalPolicy;
            }
            return pol;
        });
    }

    async bulkResolve(ids: number[], status: 'APPROVED' | 'REJECTED'): Promise<void> {
        // Best-effort: уже решённые/просроченные заявки пропускаем,
        // чтобы один settled id не абортил весь батч.
        for (const id of ids) {
            try {
                await this.resolve(id, status);
            } catch {
                /* settled/expired — skip */
            }
        }
    }
}

export const agemsApprovalService = new AgemsApprovalService();
