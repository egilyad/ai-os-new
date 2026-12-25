import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DIGEST_RE = /^[a-f0-9]{64}$/;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const MAX_TTL_MS = 5 * 60 * 1000;
const MAX_RESOLVER_AUTH_AGE_MS = 5 * 60 * 1000;
const MAX_RECORDS = 10000;

function requiredId(value, field) {
    if (typeof value !== 'string' || !ID_RE.test(value)) {
        throw new Error(`${field} must be a valid identifier`);
    }
    return value;
}

function clone(value) {
    return structuredClone(value);
}

function readStore(file) {
    if (!fs.existsSync(file)) return { version: 1, approvals: [] };
    let parsed;
    try {
        parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
        throw new Error('browser approval store is corrupt; refusing to continue');
    }
    if (
        !parsed || parsed.version !== 1 || !Array.isArray(parsed.approvals) ||
        parsed.approvals.length > MAX_RECORDS
    ) {
        throw new Error('browser approval store has an unsupported shape');
    }
    return parsed;
}

function writeStore(file, state) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp.${process.pid}.${crypto.randomBytes(6).toString('hex')}`;
    let fd;
    try {
        fd = fs.openSync(tmp, 'wx', 0o600);
        fs.writeFileSync(fd, JSON.stringify(state));
        fs.fsyncSync(fd);
        fs.closeSync(fd);
        fd = undefined;
        fs.renameSync(tmp, file);
        // Persist the directory entry where supported.
        try {
            const dirFd = fs.openSync(path.dirname(file), 'r');
            try { fs.fsyncSync(dirFd); } finally { fs.closeSync(dirFd); }
        } catch { /* Some platforms do not support directory fsync. */ }
    } catch (error) {
        if (fd !== undefined) fs.closeSync(fd);
        try { fs.unlinkSync(tmp); } catch { /* best effort */ }
        throw error;
    }
}

function validateBinding(binding) {
    if (!binding || typeof binding !== 'object' || Array.isArray(binding)) {
        throw new Error('approval binding is required');
    }
    const result = {
        agentId: requiredId(binding.agentId, 'agentId'),
        runId: requiredId(binding.runId, 'runId'),
        invocationId: requiredId(binding.invocationId, 'invocationId'),
        sessionId: requiredId(binding.sessionId, 'sessionId'),
        capability: requiredId(binding.capability, 'capability'),
        sessionGeneration: binding.sessionGeneration,
        argsDigest: binding.argsDigest,
    };
    if (!Number.isSafeInteger(result.sessionGeneration) || result.sessionGeneration < 0) {
        throw new Error('sessionGeneration must be a non-negative safe integer');
    }
    if (typeof result.argsDigest !== 'string' || !DIGEST_RE.test(result.argsDigest)) {
        throw new Error('argsDigest must be a lowercase SHA-256 digest');
    }
    return result;
}

/**
 * Server-owned, single-process Browser approval journal.
 *
 * SECURITY BOUNDARY: this module deliberately does not expose HTTP routes or
 * authenticate users. The caller of decide() MUST be a server-side adapter
 * that derives resolverPrincipal from an authenticated session, never from
 * request JSON. The current SYNC_SECRET bearer authenticates a client, not a
 * human resolver, and is not sufficient evidence for that adapter.
 *
 * Writes are synchronous and serialized by Node's event loop within one
 * process. Do not share this JSON journal between multiple writer processes.
 */
export function createBrowserApprovalStore({
    dataDir,
    now = () => Date.now(),
    idFactory = () => `bapr_${crypto.randomUUID()}`,
} = {}) {
    if (typeof dataDir !== 'string' || !dataDir.trim()) {
        throw new Error('dataDir is required');
    }
    if (typeof now !== 'function' || typeof idFactory !== 'function') {
        throw new Error('now and idFactory must be functions');
    }
    const file = path.join(path.resolve(dataDir), 'browser-approvals.json');

    function transact(mutator) {
        const state = readStore(file);
        const result = mutator(state);
        writeStore(file, state);
        return result === undefined ? undefined : clone(result);
    }

    function request(input) {
        const binding = validateBinding(input);
        const ttlMs = input.ttlMs ?? 60_000;
        if (!Number.isSafeInteger(ttlMs) || ttlMs < 1 || ttlMs > MAX_TTL_MS) {
            throw new Error('ttlMs must be between 1 and 300000');
        }
        return transact((state) => {
            if (state.approvals.length >= MAX_RECORDS) {
                throw new Error('browser approval store is full');
            }
            const requestedAt = now();
            const id = requiredId(idFactory(), 'approvalId');
            if (state.approvals.some((item) => item.id === id)) {
                throw new Error('approval id collision');
            }
            const record = {
                id,
                ...binding,
                status: 'PENDING',
                requestedAt,
                expiresAt: requestedAt + ttlMs,
                decision: null,
                consumedAt: null,
            };
            state.approvals.push(record);
            return record;
        });
    }

    function decide(approvalId, decision, resolverPrincipal) {
        requiredId(approvalId, 'approvalId');
        if (decision !== 'APPROVED' && decision !== 'REJECTED') {
            throw new Error('decision must be APPROVED or REJECTED');
        }
        // This is a server-internal principal contract, not a client payload.
        if (
            !resolverPrincipal || resolverPrincipal.authenticated !== true ||
            typeof resolverPrincipal.subject !== 'string' || !resolverPrincipal.subject.trim() ||
            typeof resolverPrincipal.authnContext !== 'string' || !resolverPrincipal.authnContext.trim() ||
            !Number.isSafeInteger(resolverPrincipal.authenticatedAt)
        ) {
            throw new Error('trusted authenticated resolver principal is required');
        }
        return transact((state) => {
            const record = state.approvals.find((item) => item.id === approvalId);
            if (!record) throw new Error('approval not found');
            if (record.status !== 'PENDING') throw new Error('approval is already settled');
            const timestamp = now();
            if (record.expiresAt <= timestamp) {
                record.status = 'EXPIRED';
                record.expiredAt = timestamp;
                writeStore(file, state);
                throw new Error('approval has expired');
            }
            if (
                resolverPrincipal.authenticatedAt > timestamp ||
                timestamp - resolverPrincipal.authenticatedAt > MAX_RESOLVER_AUTH_AGE_MS
            ) {
                throw new Error('resolver authentication is stale');
            }
            record.status = decision;
            record.decision = {
                outcome: decision,
                resolverId: resolverPrincipal.subject,
                authnContext: resolverPrincipal.authnContext,
                authenticatedAt: resolverPrincipal.authenticatedAt,
                resolvedAt: timestamp,
            };
            return record;
        });
    }

    function claimBound(approvalId, expectedBinding) {
        requiredId(approvalId, 'approvalId');
        const expected = validateBinding(expectedBinding);
        return transact((state) => {
            const record = state.approvals.find((item) => item.id === approvalId);
            if (!record) throw new Error('approval not found');
            const timestamp = now();
            if ((record.status === 'PENDING' || record.status === 'APPROVED') && record.expiresAt <= timestamp) {
                record.status = 'EXPIRED';
                record.expiredAt = timestamp;
                writeStore(file, state);
                throw new Error('approval has expired');
            }
            if (record.status !== 'APPROVED') {
                throw new Error(`approval is not claimable: ${record.status}`);
            }
            for (const key of Object.keys(expected)) {
                if (record[key] !== expected[key]) {
                    throw new Error(`approval binding mismatch: ${key}`);
                }
            }
            record.status = 'CONSUMED';
            record.consumedAt = timestamp;
            return {
                approvalId: record.id,
                ...expected,
                resolverId: record.decision.resolverId,
                resolvedAt: record.decision.resolvedAt,
                consumedAt: timestamp,
            };
        });
    }

    function get(approvalId) {
        requiredId(approvalId, 'approvalId');
        const state = readStore(file);
        return state.approvals.find((item) => item.id === approvalId) || null;
    }

    return Object.freeze({ request, decide, claimBound, get });
}
