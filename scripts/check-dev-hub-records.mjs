#!/usr/bin/env node
/**
 * Validate public Dev Hub research records against the generated component inventory.
 * Run: npm run check:dev-hub-records
 */
import { readFile, access } from 'node:fs/promises';
import { resolve, dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const recordsDir = resolve(root, 'website/dev-hub/records');
const indexPath = resolve(recordsDir, 'index.json');
const componentsPath = resolve(root, 'website/dev-hub/data/components.json');

const allowedTypes = new Set(['audit', 'research', 'experiment', 'decision', 'bug', 'idea']);
const allowedStatuses = new Set([
  'proposed', 'researching', 'needs-validation', 'accepted',
  'rejected', 'deferred', 'completed', 'superseded',
]);
const allowedEvidence = new Set(['E0', 'E1', 'E2', 'E3']);
const reservedComponentIds = new Set(['cross-cutting', 'new-proposal']);

function fail(message) {
  console.error(`Dev Hub records validation failed: ${message}`);
  process.exitCode = 1;
}

function isRealDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

async function fileExists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

const [indexRaw, componentsRaw] = await Promise.all([
  readFile(indexPath, 'utf8'),
  readFile(componentsPath, 'utf8'),
]);
const index = JSON.parse(indexRaw);
const componentData = JSON.parse(componentsRaw);

if (index.schemaVersion !== 1 || !Array.isArray(index.records)) {
  fail('index.json must use schemaVersion 1 and contain a records array.');
  process.exit(1);
}
if (!Array.isArray(componentData.components)) {
  fail('component inventory is missing its components array.');
}

const knownComponents = new Set(componentData.components.map((item) => item.id));
const seenIds = new Set();
const seenPaths = new Set();

for (const [position, record] of (index.records ?? []).entries()) {
  const label = record?.recordId || `records[${position}]`;
  for (const field of ['recordId', 'title', 'path', 'date', 'type', 'status', 'baseCommit', 'evidenceLevel', 'summary']) {
    if (typeof record?.[field] !== 'string' || !record[field].trim()) {
      fail(`${label}: required field "${field}" must be a non-empty string.`);
    }
  }
  if (!Array.isArray(record?.componentIds) || record.componentIds.length === 0) {
    fail(`${label}: componentIds must be a non-empty array.`);
  }
  if (!allowedTypes.has(record?.type)) fail(`${label}: unsupported type "${record?.type}".`);
  if (!allowedStatuses.has(record?.status)) fail(`${label}: unsupported status "${record?.status}".`);
  if (!allowedEvidence.has(record?.evidenceLevel)) fail(`${label}: evidenceLevel must be E0–E3.`);
  if (typeof record?.date !== 'string' || !isRealDate(record.date)) fail(`${label}: date must be a real YYYY-MM-DD date.`);
  if (typeof record?.baseCommit === 'string' && !/^[0-9a-f]{7,40}$/i.test(record.baseCommit)) {
    fail(`${label}: baseCommit must be a Git commit SHA (7–40 hex characters).`);
  }

  if (typeof record?.recordId === 'string') {
    if (seenIds.has(record.recordId)) fail(`${label}: duplicate recordId.`);
    seenIds.add(record.recordId);
  }

  if (typeof record?.path === 'string') {
    const normalized = record.path.replaceAll(String.fromCharCode(92), '/');
    if (isAbsolute(normalized) || normalized.split('/').some((part) => part === '..') || !normalized.endsWith('.md')) {
      fail(`${label}: path must be a relative Markdown file inside records/.`);
    } else {
      if (seenPaths.has(normalized)) fail(`${label}: duplicate Markdown path "${normalized}".`);
      seenPaths.add(normalized);
      if (!(await fileExists(resolve(recordsDir, normalized)))) {
        fail(`${label}: Markdown artifact does not exist: ${normalized}.`);
      }
    }
  }

  for (const componentId of record?.componentIds ?? []) {
    if (typeof componentId !== 'string' || (!knownComponents.has(componentId) && !reservedComponentIds.has(componentId))) {
      fail(`${label}: unknown componentId "${componentId}".`);
    }
  }

  if (record?.sourceUrls !== undefined && !Array.isArray(record.sourceUrls)) {
    fail(`${label}: sourceUrls must be an array when provided.`);
  }
  for (const sourceUrl of Array.isArray(record?.sourceUrls) ? record.sourceUrls : []) {
    try {
      const url = new URL(sourceUrl);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('unsupported protocol');
    } catch {
      fail(`${label}: sourceUrls contains an invalid HTTP(S) URL.`);
    }
  }
}

if (!process.exitCode) {
  console.log(`Dev Hub records valid: ${index.records.length} record(s), ${knownComponents.size} component passport(s).`);
}
