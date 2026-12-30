import type { IDeviceExecutor, DeviceOperation } from '../../contracts/device';
import type { ApprovalRequest } from '../../types/agems-approval';
import { agemsApprovalService, digestApprovalInput } from '../agems-approval-service';

const MUTATING_ACTIONS = new Set(['session.open', 'press', 'fill', 'back', 'scroll']);
const MAX_TEXT_LENGTH = 1000;

export interface DeviceUseInput {
    action: 'devices.list' | 'session.open' | 'snapshot' | 'press' | 'fill' | 'back' | 'scroll' | 'screenshot' | 'session.close';
    approvedRequestId?: number;
    app?: string;
    deviceId?: string;
    sessionId?: string;
    ref?: string;
    text?: string;
    direction?: 'up' | 'down';
}

export class DeviceUseService {
    constructor(
        private readonly executor: IDeviceExecutor,
        private readonly approval = agemsApprovalService,
    ) {}

    async requestApproval(agentId: string, input: Omit<DeviceUseInput, 'approvedRequestId'>): Promise<ApprovalRequest> {
        if (!agentId.trim()) throw new Error('device.use: agentId is required');
        if (!MUTATING_ACTIONS.has(input.action)) throw new Error('device.use: this operation does not require mutation approval');
        this.validate(input);
        const payload = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined));
        return this.approval.requestApproval({
            agentId,
            toolName: 'device.use',
            toolInput: payload,
            category: 'computer',
            riskLevel: 'high',
            description: 'Approve one local Android device operation: ' + input.action,
            expiresAt: Date.now() + 10 * 60 * 1000,
        });
    }

    async run(input: DeviceUseInput): Promise<unknown> {
        this.validate(input);
        if (MUTATING_ACTIONS.has(input.action)) await this.consumeApproval(input);

        switch (input.action) {
            case 'devices.list':
                return this.executor.listDevices();
            case 'session.open':
                return this.executor.openSession({ app: input.app!, deviceId: input.deviceId! });
            case 'snapshot':
                return this.executor.snapshot(input.sessionId!);
            case 'press':
            case 'fill':
            case 'back':
            case 'scroll':
                return this.executor.perform(this.toOperation(input));
            case 'screenshot':
                return this.executor.screenshot(input.sessionId!);
            case 'session.close':
                return this.executor.closeSession(input.sessionId!);
        }
    }

    private async consumeApproval(input: DeviceUseInput): Promise<void> {
        const id = input.approvedRequestId;
        if (!Number.isSafeInteger(id) || (id ?? 0) < 1) {
            throw new Error('device.use: human approval required (approvedRequestId is missing)');
        }
        const requests = await this.approval.list();
        const request = (requests as ApprovalRequest[]).find(item => item.id === id);
        if (!request || request.status !== 'APPROVED') {
            throw new Error('device.use: approval is missing or not APPROVED');
        }
        if (request.toolName !== 'device.use') throw new Error('device.use: approval belongs to another tool');
        if (request.expiresAt && Date.now() > request.expiresAt) throw new Error('device.use: approval expired');

        const approvedInput = request.toolInput as Record<string, unknown>;
        const actualInput = this.approvalPayload(input);
        const expectedDigest = await digestApprovalInput(approvedInput);
        const actualDigest = await digestApprovalInput(actualInput);
        if (expectedDigest !== actualDigest) throw new Error('device.use: approval does not match this exact operation');

        await this.approval.claimBound({
            approvalRequestId: id!,
            expectedAgentId: request.agentId,
            expectedToolName: 'device.use',
            expectedInputDigest: actualDigest,
        });
    }

    private approvalPayload(input: DeviceUseInput): Omit<DeviceUseInput, 'approvedRequestId'> {
        const { approvedRequestId: _ignored, ...payload } = input;
        return Object.fromEntries(Object.entries(payload).filter(([, value]) => value !== undefined)) as Omit<DeviceUseInput, 'approvedRequestId'>;
    }

    private validate(input: DeviceUseInput): void {
        if (!input || typeof input !== 'object') throw new Error('device.use: input must be an object');
        if (input.action === 'session.open') {
            if (!input.app || !/^[A-Za-z0-9_.]{3,240}$/.test(input.app)) throw new Error('device.use: app must be an Android package id');
            if (!input.deviceId || input.deviceId.length > 200) throw new Error('device.use: deviceId is required');
        }
        if (['snapshot', 'screenshot', 'session.close', 'press', 'fill', 'back', 'scroll'].includes(input.action)) {
            if (!input.sessionId || !/^[a-f0-9-]{16,64}$/i.test(input.sessionId)) throw new Error('device.use: valid sessionId is required');
        }
        if (input.action === 'press' || input.action === 'fill') {
            if (!input.ref || !/^@e\d{1,6}$/.test(input.ref)) throw new Error('device.use: ref must come from the latest snapshot');
        }
        if (input.action === 'fill') {
            if (typeof input.text !== 'string' || input.text.length > MAX_TEXT_LENGTH) throw new Error('device.use: text must be at most 1000 characters');
        }
        if (input.action === 'scroll' && input.direction !== 'up' && input.direction !== 'down') {
            throw new Error('device.use: scroll direction must be up or down');
        }
        if (!['devices.list', 'session.open', 'snapshot', 'press', 'fill', 'back', 'scroll', 'screenshot', 'session.close'].includes(input.action)) {
            throw new Error('device.use: unsupported operation');
        }
    }

    private toOperation(input: DeviceUseInput): DeviceOperation {
        switch (input.action) {
            case 'press': return { action: 'press', sessionId: input.sessionId!, ref: input.ref! };
            case 'fill': return { action: 'fill', sessionId: input.sessionId!, ref: input.ref!, text: input.text! };
            case 'back': return { action: 'back', sessionId: input.sessionId! };
            case 'scroll': return { action: 'scroll', sessionId: input.sessionId!, direction: input.direction! };
            default: throw new Error('device.use: unsupported operation');
        }
    }
}
