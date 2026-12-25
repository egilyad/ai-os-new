/**
 * AgemsApprovalService HITL guards (ro2 §5.1) — replay protection + TTL.
 * Dexie backed by fake-indexeddb (see src/tests/setup-light.ts).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AgemsApprovalService } from './agems-approval-service';
import { getDexieDb } from './database-service';

vi.mock('./logger-service', () => ({
    rootLogger: {
        child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }),
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
    },
}));

describe('AgemsApprovalService HITL guards', () => {
    let svc: AgemsApprovalService;

    beforeEach(async () => {
        svc = new AgemsApprovalService();
        await getDexieDb().approvalRequests.clear();
        await getDexieDb().approvalPolicies.clear();
    });

    it('AUTOPILOT требует явную роль admin', async () => {
        await expect(svc.setPreset('a1', 'AUTOPILOT')).rejects.toThrow(/admin/i);
        await expect(svc.updatePolicy('a1', { preset: 'AUTOPILOT' })).rejects.toThrow(/admin/i);
        const policy = await svc.setPreset('a1', 'AUTOPILOT', { callerRole: 'admin' });
        expect(policy.preset).toBe('AUTOPILOT');
    });

    it('обычные пресеты не требуют admin', async () => {
        const policy = await svc.setPreset('a1', 'SUPERVISED');
        expect(policy.preset).toBe('SUPERVISED');
    });

    it('request → resolve APPROVED works once', async () => {
        const req = await svc.requestApproval({
            agentId: 'a1',
            toolName: 'browser.act',
            toolInput: { task: 'open https://example.com' },
            category: 'browser',
            riskLevel: 'high',
        });
        expect(req.status).toBe('PENDING');
        await svc.resolve(req.id as number, 'APPROVED', undefined, 'human:1');
        const list = await svc.list('a1', 'APPROVED');
        expect(list).toHaveLength(1);
    });

    it('replay: second resolve of a settled request throws', async () => {
        const req = await svc.requestApproval({
            agentId: 'a1',
            toolName: 'browser.act',
            toolInput: {},
            category: 'browser',
            riskLevel: 'high',
        });
        await svc.resolve(req.id as number, 'APPROVED', undefined, 'human:1');
        await expect(svc.resolve(req.id as number, 'REJECTED', 'oops', 'human:2')).rejects.toThrow(
            /already APPROVED/,
        );
        // Статус остался APPROVED, не перезаписан.
        const list = await svc.list('a1', 'APPROVED');
        expect(list).toHaveLength(1);
    });

    it('TTL: expired request transitions to EXPIRED instead of executing', async () => {
        const req = await svc.requestApproval({
            agentId: 'a1',
            toolName: 'browser.act',
            toolInput: {},
            category: 'browser',
            riskLevel: 'high',
            expiresAt: Date.now() - 1000,
        });
        await expect(
            svc.resolve(req.id as number, 'APPROVED', undefined, 'human:1'),
        ).rejects.toThrow(/expired/);
        const expired = await svc.list('a1', 'EXPIRED');
        expect(expired).toHaveLength(1);
    });

    it('resolve of unknown id throws', async () => {
        await expect(svc.resolve(999_999_999, 'APPROVED')).rejects.toThrow(/not found/);
    });

    it('claim consumes an APPROVED request exactly once', async () => {
        const req = await svc.requestApproval({
            agentId: 'a1',
            toolName: 'computer.use',
            toolInput: { task: 'x' },
            category: 'computer',
            riskLevel: 'high',
        });
        await expect(svc.claim(req.id as number)).rejects.toThrow(/already PENDING/);
        await svc.resolve(req.id as number, 'APPROVED', undefined, 'human:1');
        const claimed = await svc.claim(req.id as number);
        expect(claimed.status).toBe('CONSUMED');
        await expect(svc.claim(req.id as number)).rejects.toThrow(/already CONSUMED/);
        await expect(svc.resolve(req.id as number, 'APPROVED')).rejects.toThrow(/already CONSUMED/);
        expect(await svc.list('a1', 'CONSUMED')).toHaveLength(1);
    });


    it('claimBound consumes only the exact agent, tool and canonical input', async () => {
        const { digestApprovalInput } = await import('./agems-approval-service');
        const approvedInput = { task: 'open https://example.com', options: { wait: 2, mode: 'read' } };
        const req = await svc.requestApproval({
            agentId: 'agent-browser-1',
            toolName: 'browser.act',
            toolInput: approvedInput,
            category: 'browser',
            riskLevel: 'high',
        });
        await svc.resolve(req.id as number, 'APPROVED', undefined, 'human:42');
        const originalResolvedAt = (await getDexieDb().approvalRequests.get(req.id as number))?.resolvedAt;
        const digest = await digestApprovalInput({ options: { mode: 'read', wait: 2 }, task: 'open https://example.com' });
        const claim = await svc.claimBound({
            approvalRequestId: req.id as number,
            expectedAgentId: 'agent-browser-1',
            expectedToolName: 'browser.act',
            expectedInputDigest: digest,
        });
        expect(claim).toMatchObject({
            approvalRequestId: req.id,
            agentId: 'agent-browser-1',
            toolName: 'browser.act',
            inputDigest: digest,
            resolvedBy: 'human:42',
        });
        const stored = await getDexieDb().approvalRequests.get(req.id as number);
        expect(stored?.status).toBe('CONSUMED');
        expect(stored?.consumedAt).toBeTypeOf('number');
        expect(stored?.resolvedAt).toBe(originalResolvedAt);
    });

    it('claimBound rejects a mismatched digest or identity without consuming approval', async () => {
        const { digestApprovalInput } = await import('./agems-approval-service');
        const req = await svc.requestApproval({
            agentId: 'agent-browser-2',
            toolName: 'browser.act',
            toolInput: { task: 'read only' },
            category: 'browser',
            riskLevel: 'high',
        });
        await svc.resolve(req.id as number, 'APPROVED', undefined, 'human:42');
        const digest = await digestApprovalInput({ task: 'read only' });
        await expect(svc.claimBound({
            approvalRequestId: req.id as number,
            expectedAgentId: 'different-agent',
            expectedToolName: 'browser.act',
            expectedInputDigest: digest,
        })).rejects.toThrow(/identity binding mismatch/);
        await expect(svc.claimBound({
            approvalRequestId: req.id as number,
            expectedAgentId: 'agent-browser-2',
            expectedToolName: 'browser.act',
            expectedInputDigest: '0'.repeat(64),
        })).rejects.toThrow(/digest mismatch/);
        expect((await getDexieDb().approvalRequests.get(req.id as number))?.status).toBe('APPROVED');
    });

    it('claimBound commits EXPIRED before reporting an expired approval', async () => {
        const { digestApprovalInput } = await import('./agems-approval-service');
        const req = await svc.requestApproval({
            agentId: 'agent-browser-3',
            toolName: 'browser.act',
            toolInput: { task: 'expired' },
            category: 'browser',
            riskLevel: 'high',
            expiresAt: Date.now() + 1000,
        });
        await svc.resolve(req.id as number, 'APPROVED', undefined, 'human:42');
        const digest = await digestApprovalInput({ task: 'expired' });
        await expect(svc.claimBound({
            approvalRequestId: req.id as number,
            expectedAgentId: 'agent-browser-3',
            expectedToolName: 'browser.act',
            expectedInputDigest: digest,
            now: (req.expiresAt as number) + 1,
        })).rejects.toThrow(/expired/);
        expect((await getDexieDb().approvalRequests.get(req.id as number))?.status).toBe('EXPIRED');
    });

    it('claimBound rejects AUTO_APPROVED and allows only one concurrent claimant', async () => {
        const { digestApprovalInput } = await import('./agems-approval-service');
        const auto = await svc.requestApproval({
            agentId: 'agent-browser-4',
            toolName: 'browser.act',
            toolInput: { task: 'auto' },
            category: 'browser',
            riskLevel: 'high',
        });
        await getDexieDb().approvalRequests.update(auto.id as number, { status: 'AUTO_APPROVED' });
        const autoDigest = await digestApprovalInput({ task: 'auto' });
        await expect(svc.claimBound({
            approvalRequestId: auto.id as number,
            expectedAgentId: 'agent-browser-4',
            expectedToolName: 'browser.act',
            expectedInputDigest: autoDigest,
        })).rejects.toThrow(/AUTO_APPROVED/);

        const req = await svc.requestApproval({
            agentId: 'agent-browser-4',
            toolName: 'browser.act',
            toolInput: { task: 'once' },
            category: 'browser',
            riskLevel: 'high',
        });
        await svc.resolve(req.id as number, 'APPROVED', undefined, 'human:42');
        const digest = await digestApprovalInput({ task: 'once' });
        const input = {
            approvalRequestId: req.id as number,
            expectedAgentId: 'agent-browser-4',
            expectedToolName: 'browser.act',
            expectedInputDigest: digest,
        };
        const results = await Promise.allSettled([svc.claimBound(input), svc.claimBound(input)]);
        expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
        expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
        expect((await getDexieDb().approvalRequests.get(req.id as number))?.status).toBe('CONSUMED');
    });

    it('bulkResolve skips settled items (best-effort)', async () => {
        const r1 = await svc.requestApproval({
            agentId: 'a1',
            toolName: 'browser.act',
            toolInput: {},
            category: 'browser',
            riskLevel: 'high',
        });
        const r2 = await svc.requestApproval({
            agentId: 'a1',
            toolName: 'browser.act',
            toolInput: {},
            category: 'browser',
            riskLevel: 'high',
        });
        await svc.resolve(r1.id as number, 'APPROVED', undefined, 'human:1');
        await svc.bulkResolve([r1.id as number, r2.id as number], 'APPROVED');
        expect(await svc.list('a1', 'APPROVED')).toHaveLength(2);
    });
});
