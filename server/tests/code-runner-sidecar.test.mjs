import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 3198;

function post(body, headers = {}) {
    return new Promise((resolve, reject) => {
        const data = JSON.stringify(body);
        const req = http.request(
            {
                host: '127.0.0.1',
                port: PORT,
                path: '/run',
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers },
            },
            (res) => {
                let raw = '';
                res.on('data', (c) => (raw += c));
                res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(raw) }));
            },
        );
        req.on('error', reject);
        req.end(data);
    });
}

describe('code-runner sidecar', () => {
    let child;

    before(async () => {
        child = spawn(process.execPath, ['server/code-runner-sidecar.mjs'], {
            cwd: REPO,
            env: {
                ...process.env,
                CODE_RUNNER_PORT: String(PORT),
                SYNC_SECRET: 'sidecar-test-secret-do-not-leak',
            },
            stdio: 'ignore',
        });
        for (let i = 0; i < 40; i++) {
            await new Promise((r) => setTimeout(r, 200));
            const alive = await new Promise((resolve) => {
                const req = http.get({ host: '127.0.0.1', port: PORT, path: '/health' }, (r) => {
                    r.resume();
                    resolve(r.statusCode === 200);
                });
                req.on('error', () => resolve(false));
                req.setTimeout(300, () => {
                    req.destroy();
                    resolve(false);
                });
            });
            if (alive) return;
        }
        throw new Error('code-runner sidecar did not start');
    });

    after(() => child?.kill());

    it('health explicitly reports that execution and sandboxing are disabled', async () => {
        const res = await new Promise((resolve, reject) => {
            http.get({ host: '127.0.0.1', port: PORT, path: '/health' }, (r) => {
                let raw = '';
                r.on('data', (c) => (raw += c));
                r.on('end', () => resolve({ status: r.statusCode, body: JSON.parse(raw) }));
            }).on('error', reject);
        });
        assert.equal(res.status, 200);
        assert.equal(res.body.executionEnabled, false);
        assert.equal(res.body.securitySandbox, false);
    });

    it('refuses all execution requests until an OS-level sandbox exists', async () => {
        const res = await post({ cmd: 'node', args: ['-e', 'console.log("must not run")'] });
        assert.equal(res.status, 503);
        assert.equal(res.body.code, 'SANDBOX_REQUIRED');
        assert.match(res.body.error, /OS-level sandbox/);
    });

    it('rejects cross-origin requests before returning the disabled state', async () => {
        const res = await post({ cmd: 'node', args: ['-e', '1'] }, { Origin: 'https://evil.example' });
        assert.equal(res.status, 401);
    });
});
