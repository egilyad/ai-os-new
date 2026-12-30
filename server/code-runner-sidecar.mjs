/**
 * Code-runner sidecar — execution is disabled until an OS-level sandbox exists.
 *
 * Loopback binding and bearer authentication are not execution isolation.
 * Node code would retain the process user's filesystem and network privileges,
 * so this endpoint deliberately refuses all execution requests.
 */
import http from 'node:http';

const PORT = Number(process.env.CODE_RUNNER_PORT || 3102);
const HOST = process.env.CODE_RUNNER_HOST || '127.0.0.1';
const TOKEN = process.env.CODE_RUNNER_TOKEN || '';

if (!TOKEN && (process.env.NODE_ENV === 'production' || HOST !== '127.0.0.1')) {
    throw new Error('CODE_RUNNER_TOKEN is required for production or non-loopback binding');
}

function send(res, code, payload) {
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(payload));
}

function authorized(req) {
    const tokenRequired = !!TOKEN || process.env.NODE_ENV === 'production' || HOST !== '127.0.0.1';
    if (tokenRequired && (req.headers.authorization || '') !== `Bearer ${TOKEN}`) return false;
    const origin = req.headers.origin;
    if (origin) {
        try {
            const o = new URL(origin);
            if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(o.hostname.toLowerCase())) return false;
        } catch {
            return false;
        }
    }
    return true;
}

const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', `http://localhost:${PORT}`);
    if (req.method === 'GET' && url.pathname === '/health') {
        return send(res, 200, {
            ok: true,
            executionEnabled: false,
            isolation: 'none',
            securitySandbox: false,
            reason: 'OS-level sandbox is not configured',
        });
    }
    if (req.method === 'POST' && url.pathname === '/run') {
        if (!authorized(req)) return send(res, 401, { error: 'unauthorized' });
        return send(res, 503, {
            code: 'SANDBOX_REQUIRED',
            error: 'Code execution is disabled until an OS-level sandbox is configured.',
        });
    }
    return send(res, 404, { error: 'not found' });
});

server.listen(PORT, HOST, () => {
    console.log(`[code-runner] listening on http://${HOST}:${PORT} (execution disabled: no OS sandbox)`);
});
