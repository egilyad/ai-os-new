import http from 'node:http';
import { timingSafeEqual, randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { startAgentDevice } from 'agent-device';

const HOST = '127.0.0.1';
const PORT = Number(process.env.DEVICE_SIDECAR_PORT || 3210);
const TOKEN = process.env.DEVICE_SIDECAR_TOKEN || '';
const ORIGINS = new Set((process.env.DEVICE_SIDECAR_ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',').map(value => value.trim()).filter(Boolean));
const MAX_BODY = 16 * 1024;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 120;
const rate = new Map();
const SENSITIVE_LABEL = /password|passcode|pin|one.?time|otp|verification|security code|recovery|seed phrase|credit card|cvv/i;

let host;
let active;
let closing = false;

function send(res, status, payload, origin) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (origin && ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Vary'] = 'Origin';
    headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, DELETE, OPTIONS';
  }
  res.writeHead(status, headers);
  res.end(JSON.stringify(payload));
}
function authorized(req) {
  const header = req.headers.authorization || '';
  const supplied = Buffer.from(header.startsWith('Bearer ') ? header.slice(7) : '');
  const expected = Buffer.from(TOKEN);
  return supplied.length === expected.length && expected.length >= 32 && timingSafeEqual(supplied, expected);
}
function rateAllowed(req) {
  const key = req.socket.remoteAddress || 'loopback';
  const now = Date.now();
  const old = rate.get(key);
  if (!old || now - old.startedAt >= RATE_WINDOW_MS) {
    rate.set(key, { startedAt: now, count: 1 });
    return true;
  }
  old.count += 1;
  return old.count <= RATE_LIMIT;
}
async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error('Request body too large'), { status: 413 });
    chunks.push(chunk);
  }
  if (!size) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Object.assign(new Error('Invalid JSON body'), { status: 400 }); }
}
function requireSession(id) {
  if (!active || active.sessionId !== id) throw Object.assign(new Error('Device session not found'), { status: 404 });
  return active;
}
function safeDevice(device) {
  return {
    id: String(device.id || device.serial || '').slice(0, 200),
    name: typeof device.name === 'string' ? device.name.slice(0, 120) : undefined,
    model: typeof device.model === 'string' ? device.model.slice(0, 120) : undefined,
    platform: 'android',
    osVersion: typeof device.osVersion === 'string' ? device.osVersion.slice(0, 80) : undefined,
  };
}
async function refreshSnapshot(session) {
  const result = await session.host.client.capture.snapshot({ interactiveOnly: true });
  const nodes = (Array.isArray(result.nodes) ? result.nodes : []).slice(0, 250).map(node => ({
    ref: typeof node.ref === 'string' ? node.ref : undefined,
    role: typeof node.role === 'string' ? node.role.slice(0, 60) : undefined,
    label: typeof node.label === 'string' ? node.label.slice(0, 240) : undefined,
    disabled: Boolean(node.disabled),
  }));
  session.lastNodes = nodes;
  return { sessionId: session.sessionId, capturedAt: Date.now(), nodes, untrusted: true };
}
async function route(req, res) {
  const origin = req.headers.origin;
  if (req.method === 'OPTIONS') {
    if (origin && !ORIGINS.has(origin)) return send(res, 403, { error: 'Origin not allowed' });
    return send(res, 204, {}, origin);
  }
  if (origin && !ORIGINS.has(origin)) return send(res, 403, { error: 'Origin not allowed' });
  const url = new URL(req.url || '/', 'http://' + HOST);
  if (url.pathname === '/health' && req.method === 'GET') {
    return send(res, 200, { ok: Boolean(host) && !closing, runtime: 'agent-device', remoteAccess: false }, origin);
  }
  if (!authorized(req)) return send(res, 401, { error: 'Unauthorized' }, origin);
  if (!rateAllowed(req)) return send(res, 429, { error: 'Rate limit exceeded' }, origin);

  try {
    if (url.pathname === '/devices' && req.method === 'GET') {
      const devices = await host.client.devices.list({ platform: 'android' });
      return send(res, 200, devices.map(safeDevice).filter(device => device.id), origin);
    }
    if (url.pathname === '/sessions/open' && req.method === 'POST') {
      if (active) return send(res, 409, { error: 'A device session is already active; close it before opening another.' }, origin);
      const body = await readJson(req);
      const app = typeof body.app === 'string' ? body.app : '';
      const deviceId = typeof body.deviceId === 'string' ? body.deviceId : '';
      if (!/^[A-Za-z0-9_.]{3,240}$/.test(app) || !deviceId || deviceId.length > 200) {
        return send(res, 400, { error: 'Valid Android package id and deviceId are required.' }, origin);
      }
      const session = { sessionId: randomUUID(), deviceId, app, openedAt: Date.now(), host, lastNodes: [] };
      active = session;
      try {
        await host.client.apps.open({ app, platform: 'android', device: deviceId, lockPolicy: 'reject' });
        await refreshSnapshot(session).catch(() => null);
      } catch (error) {
        active = null;
        throw error;
      }
      return send(res, 201, { sessionId: session.sessionId, deviceId, app, openedAt: session.openedAt }, origin);
    }
    const match = url.pathname.match(/^\/sessions\/([a-f0-9-]{16,64})(?:\/(snapshot|actions|screenshot))?$/i);
    if (match) {
      const session = requireSession(match[1]);
      if (req.method === 'DELETE' && !match[2]) {
        await host.client.sessions.close();
        active = null;
        return send(res, 200, { closed: true }, origin);
      }
      if (req.method === 'GET' && match[2] === 'snapshot') {
        return send(res, 200, await refreshSnapshot(session), origin);
      }
      if (req.method === 'GET' && match[2] === 'screenshot') {
        const result = await host.client.capture.screenshot({ scale: 0.3 });
        return send(res, 200, { available: Boolean(result), artifact: result && typeof result === 'object' ? JSON.stringify(result).slice(0, 1000) : undefined }, origin);
      }
      if (req.method === 'POST' && match[2] === 'actions') {
        const body = await readJson(req);
        if (body.sessionId !== session.sessionId) return send(res, 400, { error: 'Session binding mismatch' }, origin);
        if (body.action === 'press' || body.action === 'fill') {
          const node = session.lastNodes.find(item => item.ref === body.ref);
          if (!node) return send(res, 409, { error: 'Reference is stale; capture a new snapshot.' }, origin);
          if (node.disabled) return send(res, 403, { error: 'Disabled elements cannot be activated.' }, origin);
          if (body.action === 'fill' && (!/text|input|search|edit/i.test(node.role || '') || SENSITIVE_LABEL.test(node.label || ''))) {
            return send(res, 403, { error: 'Only non-sensitive text fields may be filled.' }, origin);
          }
          if (body.action === 'press') await host.client.interactions.press({ ref: body.ref });
          else {
            if (typeof body.text !== 'string' || body.text.length > 1000) return send(res, 400, { error: 'Text must be at most 1000 characters.' }, origin);
            await host.client.interactions.fill({ ref: body.ref, text: body.text });
          }
        } else if (body.action === 'back') {
          await host.client.command.back({});
        } else if (body.action === 'scroll' && (body.direction === 'up' || body.direction === 'down')) {
          await host.client.interactions.scroll({ direction: body.direction });
        } else return send(res, 400, { error: 'Operation is not allowlisted.' }, origin);
        await refreshSnapshot(session).catch(() => null);
        return send(res, 200, { ok: true, output: 'Operation completed.' }, origin);
      }
    }
    return send(res, 404, { error: 'Not found' }, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Device operation failed';
    return send(res, Number(error?.status) || 502, { error: message.slice(0, 500) }, origin);
  }
}

async function main() {
  if (TOKEN.length < 32) throw new Error('Set DEVICE_SIDECAR_TOKEN to a random value of at least 32 characters.');
  const stateDir = resolve(process.env.AGENT_DEVICE_STATE_DIR || './.agent-device-state');
  await mkdir(stateDir, { recursive: true });
  host = await startAgentDevice({ stateDir });
  const server = http.createServer((req, res) => void route(req, res));
  server.listen(PORT, HOST, () => process.stdout.write('Device Sidecar listening on http://' + HOST + ':' + PORT + '\n'));
  const stop = async () => {
    if (closing) return;
    closing = true;
    server.close();
    try { if (active) await host.client.sessions.close(); } catch {}
    try { await host.close(); } catch {}
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
main().catch(error => {
  process.stderr.write((error instanceof Error ? error.message : String(error)) + '\n');
  process.exitCode = 1;
});
