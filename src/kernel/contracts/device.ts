/**
 * Local device automation boundary. Agent Device remains behind this adapter;
 * the browser bundle depends only on this transport-neutral contract.
 */
export interface DeviceDescriptor {
    id: string;
    name?: string;
    model?: string;
    platform: 'android';
    osVersion?: string;
}

export interface DeviceSession {
    sessionId: string;
    deviceId: string;
    app: string;
    openedAt: number;
}

export interface DeviceSnapshot {
    sessionId: string;
    capturedAt: number;
    nodes: Array<{
        ref?: string;
        role?: string;
        label?: string;
        value?: string;
        disabled?: boolean;
    }>;
    untrusted: true;
}

export type DeviceOperation =
    | { action: 'press'; sessionId: string; ref: string }
    | { action: 'fill'; sessionId: string; ref: string; text: string }
    | { action: 'back'; sessionId: string }
    | { action: 'scroll'; sessionId: string; direction: 'up' | 'down' };

export interface IDeviceExecutor {
    health(): Promise<{ ok: boolean; detail?: string }>;
    listDevices(): Promise<DeviceDescriptor[]>;
    openSession(input: { app: string; deviceId: string }): Promise<DeviceSession>;
    snapshot(sessionId: string): Promise<DeviceSnapshot>;
    perform(operation: DeviceOperation): Promise<{ ok: true; output?: string }>;
    screenshot(sessionId: string): Promise<{ available: boolean; artifact?: string }>;
    closeSession(sessionId: string): Promise<{ closed: boolean }>;
}
