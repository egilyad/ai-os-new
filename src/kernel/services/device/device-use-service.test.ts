import { describe, expect, it, vi } from 'vitest';
import { DeviceUseService } from './device-use-service';

const sessionId = '123e4567-e89b-42d3-a456-426614174000';
const operation = { action: 'press' as const, sessionId, ref: '@e12' };

function setup() {
    const executor = {
        health: vi.fn(async () => ({ ok: true })),
        listDevices: vi.fn(async () => [{ id: 'usb:1', platform: 'android' as const }]),
        openSession: vi.fn(async () => ({ sessionId, deviceId: 'usb:1', app: 'com.example.app', openedAt: 1 })),
        snapshot: vi.fn(async () => ({ sessionId, capturedAt: 1, nodes: [], untrusted: true as const })),
        perform: vi.fn(async () => ({ ok: true as const })),
        screenshot: vi.fn(async () => ({ available: false })),
        closeSession: vi.fn(async () => ({ closed: true })),
    };
    const request = {
        id: 7, agentId: 'research-agent', toolName: 'device.use', toolInput: operation,
        category: 'computer', riskLevel: 'high' as const, status: 'APPROVED' as const,
        expiresAt: Date.now() + 60_000, createdAt: Date.now(),
    };
    const approval = {
        list: vi.fn(async () => [request]),
        requestApproval: vi.fn(async (input: Record<string, unknown>) => ({ ...input, id: 8, status: 'PENDING' as const, createdAt: Date.now() })),
        claimBound: vi.fn(async () => ({ approvalRequestId: 7, agentId: 'research-agent', toolName: 'device.use', inputDigest: 'a'.repeat(64), resolvedBy: 'human', claimedAt: Date.now() })),
    };
    return { executor, request, approval, service: new DeviceUseService(executor, approval as never) };
}

describe('DeviceUseService', () => {
    it('keeps device discovery read-only and approval-free', async () => {
        const { service, executor, approval } = setup();
        const expected = await executor.listDevices();
        executor.listDevices.mockClear();
        await expect(service.run({ action: 'devices.list' })).resolves.toEqual(expected);
        expect(approval.list).not.toHaveBeenCalled();
        expect(executor.listDevices).toHaveBeenCalledTimes(1);
    });

    it('requires a fresh exact human approval for every mutation', async () => {
        const { service, executor, approval } = setup();
        await expect(service.run({ ...operation, approvedRequestId: 7 })).resolves.toEqual({ ok: true });
        expect(approval.claimBound).toHaveBeenCalledWith(expect.objectContaining({
            approvalRequestId: 7, expectedAgentId: 'research-agent', expectedToolName: 'device.use',
        }));
        expect(executor.perform).toHaveBeenCalledWith(operation);
    });

    it('rejects missing and mismatched approvals before dispatch', async () => {
        const { service, executor } = setup();
        await expect(service.run(operation)).rejects.toThrow(/human approval required/i);
        await expect(service.run({ ...operation, ref: '@e13', approvedRequestId: 7 })).rejects.toThrow(/does not match/i);
        expect(executor.perform).not.toHaveBeenCalled();
    });

    it('creates a high-risk, short-lived approval request', async () => {
        const { service, approval } = setup();
        await service.requestApproval('research-agent', {
            action: 'session.open', app: 'com.example.app', deviceId: 'usb:1',
        });
        expect(approval.requestApproval).toHaveBeenCalledWith(expect.objectContaining({
            agentId: 'research-agent', toolName: 'device.use', category: 'computer', riskLevel: 'high',
            toolInput: { action: 'session.open', app: 'com.example.app', deviceId: 'usb:1' },
        }));
    });
});
