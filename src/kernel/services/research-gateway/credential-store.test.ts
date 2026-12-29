import { describe, expect, it, vi } from 'vitest';
import { ResearchGatewayCredentialStore } from './credential-store';

function makeDeps(locked = false) {
    const vault = {
        isLocked: vi.fn(() => locked),
        encryptKey: vi.fn(async (value: string): Promise<string | null> => `cipher:${value}`),
        decryptKey: vi.fn(async (value: string) => value.replace(/^cipher:/, '')),
    };
    const secrets = {
        init: vi.fn(async () => true),
        getSecret: vi.fn(async () => null as string | null),
        setSecret: vi.fn(async () => true),
        deleteSecret: vi.fn(async () => true),
    };
    return { vault, secrets };
}

describe('ResearchGatewayCredentialStore', () => {
    it('stores only encrypted bearer token material', async () => {
        const deps = makeDeps();
        const store = new ResearchGatewayCredentialStore(deps);

        expect(await store.setAccessToken('  gateway-token  ')).toBe(true);
        expect(deps.secrets.setSecret).toHaveBeenCalledWith(
            { path: 'research-gateway/access-token' },
            'cipher:gateway-token',
        );
    });

    it('decrypts the token only when requested by the client', async () => {
        const deps = makeDeps();
        deps.secrets.getSecret.mockResolvedValue('cipher:gateway-token');
        const store = new ResearchGatewayCredentialStore(deps);

        expect(await store.getAccessToken()).toBe('gateway-token');
        expect(deps.vault.decryptKey).toHaveBeenCalledWith('cipher:gateway-token');
    });

    it('fails closed while KeyVault is locked', async () => {
        const deps = makeDeps(true);
        const store = new ResearchGatewayCredentialStore(deps);

        expect(await store.getAccessToken()).toBeNull();
        expect(await store.setAccessToken('gateway-token')).toBe(false);
        expect(deps.secrets.getSecret).not.toHaveBeenCalled();
        expect(deps.secrets.setSecret).not.toHaveBeenCalled();
    });

    it('does not persist blank tokens or plaintext when encryption fails', async () => {
        const deps = makeDeps();
        deps.vault.encryptKey.mockResolvedValue(null);
        const store = new ResearchGatewayCredentialStore(deps);

        expect(await store.setAccessToken('   ')).toBe(false);
        expect(await store.setAccessToken('gateway-token')).toBe(false);
        expect(deps.secrets.setSecret).not.toHaveBeenCalled();
    });

    it('initializes the secret backend once and supports token deletion', async () => {
        const deps = makeDeps();
        const store = new ResearchGatewayCredentialStore(deps);

        await store.getAccessToken();
        await store.deleteAccessToken();

        expect(deps.secrets.init).toHaveBeenCalledTimes(1);
        expect(deps.secrets.deleteSecret).toHaveBeenCalledWith({
            path: 'research-gateway/access-token',
        });
    });
});
