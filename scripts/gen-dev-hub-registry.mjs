#!/usr/bin/env node
/**
 * Build the public Dev Hub component inventory from the canonical TS passports.
 * Run: npm run gen:dev-hub-registry
 * The generated JSON is a build artifact; never edit it by hand.
 */
import { readFile, writeFile, access } from 'node:fs/promises';
import { resolve, dirname, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = resolve(root, 'src/component-registry/registry.ts');
const outputPath = resolve(root, 'website/dev-hub/data/components.json');
const checkOnly = process.argv.includes('--check');

async function exists(repoPath) {
  if (isAbsolute(repoPath) || repoPath.split(/[\\/]/).includes('..')) {
    throw new Error(`Unsafe repository path in component passport: ${repoPath}`);
  }
  try {
    await access(resolve(root, repoPath));
    return true;
  } catch {
    return false;
  }
}

const source = await readFile(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    removeComments: true,
  },
  reportDiagnostics: true,
});
const errors = (compiled.diagnostics ?? []).filter((item) => item.category === ts.DiagnosticCategory.Error);
if (errors.length) {
  throw new Error(ts.formatDiagnosticsWithColorAndContext(errors, {
    getCurrentDirectory: () => root,
    getCanonicalFileName: (name) => name,
    getNewLine: () => String.fromCharCode(10),
  }));
}

// registry.ts has type-only imports; transpilation leaves a self-contained module.
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled.outputText).toString('base64')}`;
const { COMPONENT_REGISTRY } = await import(moduleUrl);
if (!COMPONENT_REGISTRY || typeof COMPONENT_REGISTRY !== 'object') {
  throw new Error('COMPONENT_REGISTRY export was not found.');
}

const components = [];
for (const passport of Object.values(COMPONENT_REGISTRY)) {
  const implementation = passport.implementation ?? {};
  const evidence = [];
  const addPath = async (kind, label, repoPath) => {
    if (!repoPath) return;
    if (!(await exists(repoPath))) {
      throw new Error(`Missing evidence file for ${passport.id}: ${repoPath}`);
    }
    evidence.push({ kind, label, path: repoPath });
  };

  await addPath('implementation', 'Panel source', implementation.panelPath);
  for (const [index, repoPath] of (implementation.servicePaths ?? []).slice(0, 3).entries()) {
    await addPath('implementation', `Service ${index + 1}`, repoPath);
  }
  for (const [index, repoPath] of (implementation.testPaths ?? []).slice(0, 5).entries()) {
    await addPath('test', `Test ${index + 1}`, repoPath);
  }

  for (const document of passport.documents ?? []) {
    if (document.externalUrl) {
      evidence.push({
        kind: 'document',
        label: document.kind === 'repository-audit' ? 'Repository audit' : document.title,
        url: document.externalUrl,
      });
    } else if (document.wikiPath) {
      await addPath('document', document.title, document.wikiPath);
    }
  }

  components.push({
    id: passport.id,
    name: passport.name,
    category: passport.category,
    lifecycle: passport.lifecycle,
    documentation: passport.statuses.documentation,
    repositoryAudit: passport.statuses.repositoryAudit,
    implementation: passport.statuses.implementation,
    menu: passport.statuses.menu,
    evidence,
  });
}

components.sort((a, b) => a.id.localeCompare(b.id));
const output = JSON.stringify({
  schemaVersion: 2,
  source: 'src/component-registry/registry.ts',
  generatedFrom: process.env.GITHUB_SHA ?? 'working-tree',
  generatedBy: 'scripts/gen-dev-hub-registry.mjs',
  note: 'Generated from canonical Component Registry passports during the Pages build. Do not edit manually.',
  components,
}, null, 2) + String.fromCharCode(10);

if (checkOnly) {
  let current = '';
  try {
    current = await readFile(outputPath, 'utf8');
  } catch {
    // A missing generated file is a failed check.
  }
  if (current !== output) {
    console.error('Dev Hub component data is out of date. Run npm run gen:dev-hub-registry.');
    process.exitCode = 1;
  } else {
    console.log(`Dev Hub registry is current (${components.length} components).`);
  }
} else {
  await writeFile(outputPath, output, 'utf8');
  console.log(`Generated Dev Hub registry: ${components.length} components -> ${relative(root, outputPath)}`);
}
