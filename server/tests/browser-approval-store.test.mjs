import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createBrowserApprovalStore } from '../browser-approval-store.mjs';

const digest = 'a'.repeat(64);
const binding = () => ({
    agentId: 'agent-1',
    runId: 'run-1',
    invocationId: 'invoke-1',
    sessionId: 'session-1',
    sessionGeneration: 3,
    capability: 'browser.field.fill',
    argsDigest: digest,
});
const principal = (overrides = {}) => ({
    authenticated: true,
    subject: 'resolver-7',
    authnContext: 'local-session',
    authenticatedAt: 1_000,
    ...overrides,
});
function fixture() {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-approval-'));
    let clock = 1_000;
    let sequence = 0;
    const create = () => createBrowserApprovalStore({
        dataDir,
        now: () => clock,
        idFactory: () => `browser-approval-${++sequence}`,
    });
    return { dataDir, create, setNow: (value) => { clock = value; } };
}

describe('server-owned Browser approval journal', () => {
    it('persists a bound approval and consumes it exactly once across store instances', () => {
        const f = fixture();
        const store = f.create();
        const pending = store.request({ ...binding(), ttlMs: 30_000 });
        assert.equal(pending.status, 'PENDING');
        const approved = store.decide(pending.id, 'APPROVED', principal());
        assert.equal(approved.decision.resolverId, 'resolver-7');

        const restarted = f.create();
        const claim = restarted.claimBound(pending.id, binding());
        assert.equal(claim.agentId, 'agent-1');
        assert.equal(claim.capability, 'browser.field.fill');
        assert.equal(restarted.get(pending.id).status, 'CONSUMED');
        assert.throws(() => restarted.claimBound(pending.id, binding()), /not claimable/);
    });

    it('rejects a binding substitution without consuming the approval', () => {
        const f = fixture();
        const store = f.create();
        const pending = store.request(binding());
        store.decide(pending.id, 'APPROVED', principal());
        assert.throws(
            () => store.claimBound(pending.id, { ...binding(), argsDigest: 'b'.repeat(64) }),
            /binding mismatch: argsDigest/,
        );
        assert.equal(store.get(pending.id).status, 'APPROVED');
    });

    it('rejects stale or unauthenticated resolver principals', () => {
        const f = fixture();
        const store = f.create();
        const pending = store.request(binding());
        assert.throws(
            () => store.decide(pending.id, 'APPROVED', principal({ authenticated: false })),
            /trusted authenticated resolver/,
        );
        assert.throws(
            () => store.decide(pending.id, 'APPROVED', principal({ authenticatedAt: -400_000 })),
            /authentication is stale/,
        );
        assert.equal(store.get(pending.id).status, 'PENDING');
    });

    it('expires pending approvals and approvals not consumed before their deadline', () => {
        const f = fixture();
        const store = f.create();
        const pending = store.request({ ...binding(), ttlMs: 100 });
        f.setNow(1_101);
        assert.throws(() => store.decide(pending.id, 'APPROVED', principal()), /expired/);
        assert.equal(store.get(pending.id).status, 'EXPIRED');

        f.setNow(2_000);
        const approved = store.request({ ...binding(), ttlMs: 100 });
        store.decide(approved.id, 'APPROVED', principal({ authenticatedAt: 2_000 }));
        f.setNow(2_101);
        assert.throws(() => store.claimBound(approved.id, binding()), /expired/);
        assert.equal(store.get(approved.id).status, 'EXPIRED');
    });

    it('rejects duplicate decisions and invalid binding/TTL input', () => {
        const f = fixture();
        const store = f.create();
        assert.throws(() => store.request({ ...binding(), ttlMs: 300_001 }), /ttlMs/);
        assert.throws(() => store.request({ ...binding(), argsDigest: 'not-a-digest' }), /SHA-256/);
        const pending = store.request(binding());
        store.decide(pending.id, 'REJECTED', principal());
        assert.throws(() => store.decide(pending.id, 'APPROVED', principal()), /already settled/);
        assert.throws(() => store.claimBound(pending.id, binding()), /not claimable/);
    });

    it('fails closed when the persisted journal is malformed', () => {
        const f = fixture();
        fs.writeFileSync(path.join(f.dataDir, 'browser-approvals.json'), '{broken');
        assert.throws(() => f.create().get('browser-approval-1'), /corrupt/);
    });
});
