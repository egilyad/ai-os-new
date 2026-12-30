import { readSecret } from '../../utils/secret-storage';
import type { DeviceOperation, DeviceSnapshot, DeviceDescriptor, DeviceSession, IDeviceExecutor } from '../../contracts/device';

const DEFAULT_URL = 'http://127.0.0.1:3210';
const REQUEST_TIMEOUT_MS = 12_000;

export class HttpDeviceExecutor implements IDeviceExecutor {
    private readonly controllers = new Set<AbortController>();
    private destroyed = false;

    destroy(): void {
        this.destroyed = true;
        for (const controller of this.controllers) controller.abort();
        this.controllers.clear();
    }

    private config(): { url: string; token: string } {
        let url = DEFAULT_URL;
        let token = '';
        try {
            if (typeof localStorage !== 'undefined') {
                url = localStorage.getItem('deviceUse.sidecarUrl') || DEFAULT_URL;
                token = readSecret('deviceUse.sidecarToken') || '';
            }
        } catch {
            // Private browsing or worker context: remain unconfigured.
        }
        const parsed = new URL(url);
        if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
            throw new Error('device.use: sidecar URL must use local loopback HTTP');
        }
        if (token.length < 32) throw new Error('device.use: configure the sidecar token in SecureVault');
        return { url: parsed.origin, token };
    }

    private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
        if (this.destroyed) throw new Error('device.use: executor has been destroyed');
        const config = this.config();
        const controller = new AbortController();
        this.controllers.add(controller);
        const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
        try {
            const response = await fetch(config.url + path, {
                ...init,
                signal: controller.signal,
                headers: {
                    Authorization: 'Bearer ' + config.token,
                    'Content-Type': 'application/json',
                    ...(init.headers || {}),
                },
            });
            const body = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'device sidecar HTTP ' + response.status);
            return body as T;
        } finally {
            clearTimeout(timer);
            this.controllers.delete(controller);
        }
    }

    async health(): Promise<{ ok: boolean; detail?: string }> {
        try { return await this.request('/health'); }
        catch (error) { return { ok: false, detail: error instanceof Error ? error.message : String(error) }; }
    }
    listDevices(): Promise<DeviceDescriptor[]> { return this.request('/devices'); }
    openSession(input: { app: string; deviceId: string }): Promise<DeviceSession> {
        return this.request('/sessions/open', { method: 'POST', body: JSON.stringify(input) });
    }
    snapshot(sessionId: string): Promise<DeviceSnapshot> {
        return this.request('/sessions/' + encodeURIComponent(sessionId) + '/snapshot');
    }
    perform(operation: DeviceOperation): Promise<{ ok: true; output?: string }> {
        return this.request('/sessions/' + encodeURIComponent(operation.sessionId) + '/actions', {
            method: 'POST',
            body: JSON.stringify(operation),
        });
    }
    screenshot(sessionId: string): Promise<{ available: boolean; artifact?: string }> {
        return this.request('/sessions/' + encodeURIComponent(sessionId) + '/screenshot');
    }
    closeSession(sessionId: string): Promise<{ closed: boolean }> {
        return this.request('/sessions/' + encodeURIComponent(sessionId), { method: 'DELETE' });
    }
}
