import React, { useEffect, useState } from 'react';
import { keyService, eventBus, EVENTS } from '../../kernel/instances';
import { lazyService } from '../../kernel/service-helper';
import type { ResearchGatewayPort } from '../../kernel/contracts/research-gateway';
import type { ResearchGatewayCredentialStore } from '../../kernel/services/research-gateway/credential-store';
import VaultSettingsModal from '../ProviderManager/VaultSettingsModal';

const credentials = lazyService<ResearchGatewayCredentialStore>('researchGatewayCredentialStore');
const gateway = lazyService<ResearchGatewayPort>('researchGatewayClient');

export default function ResearchGatewaySettings() {
    const [token, setToken] = useState('');
    const [locked, setLocked] = useState(true);
    const [configured, setConfigured] = useState(false);
    const [vaultOpen, setVaultOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [health, setHealth] = useState('');
    const [providers, setProviders] = useState<string[]>([]);

    useEffect(() => {
        let active = true;
        let revision = 0;
        const sync = async () => {
            const current = ++revision;
            const isLocked = keyService.isVaultLocked() || !keyService.hasVault();
            setLocked(isLocked);
            setConfigured(false);
            setHealth('');
            setProviders([]);
            if (isLocked) { setToken(''); return; }
            try {
                const value = await credentials.getAccessToken();
                if (active && current === revision) setConfigured(Boolean(value));
            } catch {
                if (active && current === revision) setMessage('Could not read the vault.');
            }
        };
        void sync();
        const unsubs = [
            eventBus.on(EVENTS.KEY_VAULT_CREATED, sync),
            eventBus.on(EVENTS.KEY_VAULT_UNLOCKED, sync),
            eventBus.on(EVENTS.KEY_VAULT_LOCKED, sync),
        ];
        return () => { active = false; unsubs.forEach((u) => u()); };
    }, []);

    const save = async () => {
        setBusy(true); setMessage(''); setHealth(''); setProviders([]);
        try {
            const ok = await credentials.setAccessToken(token);
            if (ok) { setToken(''); setConfigured(true); }
            setMessage(ok ? 'Token saved in the vault.' : 'Token could not be saved. Check the vault and token.');
        } catch { setMessage('Token could not be saved.'); }
        finally { setBusy(false); }
    };
    const remove = async () => {
        setBusy(true); setMessage(''); setHealth(''); setProviders([]);
        try {
            const ok = await credentials.deleteAccessToken();
            if (ok) { setConfigured(false); setToken(''); }
            setMessage(ok ? 'Token removed.' : 'Token could not be removed.');
        } catch { setMessage('Token could not be removed.'); }
        finally { setBusy(false); }
    };
    const check = async () => {
        setBusy(true); setMessage(''); setHealth(''); setProviders([]);
        try {
            const result = await gateway.getHealth();
            if (!result.ok) { setMessage(result.error?.code ?? 'Health check failed.'); return; }
            setHealth(result.items[0]?.status ?? 'No health data');
            const caps = await gateway.getCapabilities();
            if (caps.ok) setProviders(caps.items.map((p) => p.displayName + ': ' + p.status));
            else setMessage(caps.error?.code ?? 'Capabilities unavailable.');
        } catch { setMessage('Gateway check failed.'); }
        finally { setBusy(false); }
    };
    return (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12, color: 'var(--text-primary)' }}>
            <h3>Research Gateway</h3>
            <p>Optional cloud search. Local research remains available without the gateway.</p>
            <p>Vault: {locked ? 'Locked or not created' : 'Unlocked'} · Token: {locked ? 'Unknown' : configured ? 'Configured' : 'Not configured'}</p>
            <button type="button" onClick={() => setVaultOpen(true)}>Open vault settings</button>
            {!locked && <>
                <label>Gateway bearer token
                    <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <button type="button" disabled={busy || !token.trim()} onClick={() => void save()}>Save token</button>
                    <button type="button" disabled={busy || !configured} onClick={() => void remove()}>Remove token</button>
                    <button type="button" disabled={busy || !configured} onClick={() => void check()}>Check connection</button>
                </div>
            </>}
            {message && <p role="status">{message}</p>}
            {health && <p>Gateway health: {health}</p>}
            {providers.length > 0 && <ul>{providers.map((p) => <li key={p}>{p}</li>)}</ul>}
            {vaultOpen && <VaultSettingsModal onClose={() => setVaultOpen(false)} />}
        </section>
    );
}
