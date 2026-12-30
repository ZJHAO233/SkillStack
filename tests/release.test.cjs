'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const manifest = require('../plugin.json');
const { copyLegacyRegistry } = require('../registry-migration.cjs');
const root = path.join(__dirname, '..');

test('manifest entries and local UI assets resolve, with consistent branding', async () => {
  assert.equal(manifest.name, 'agent-skill-stack');
  assert.equal(manifest.author, 'Joel');
  assert.equal(manifest.version, '3.0.0');
  assert.equal(new Set(manifest.features.map(feature => feature.code)).size, manifest.features.length);
  const html = await fs.readFile(path.join(root, manifest.main), 'utf8');
  const fragment = await fs.readFile(path.join(root, 'ui', 'workspace.html'), 'utf8');
  const source = require('../scripts/build.cjs').collectRuntime().entries.get('index.html').toString();
  assert.ok(html.includes(`<title>${manifest.title}</title>`));
  const references = [...source.matchAll(/(?:href|src)="\.\/([^"]+)"/g)].map(match => match[1]);
  assert.ok(references.includes(manifest.logo));
  for (const entry of [manifest.preload, ...references]) {
    assert.ok((await fs.stat(path.join(root, entry))).isFile(), entry);
  }
  assert.ok(html.includes('data-skillstack-workspace="3"'));
  assert.ok(references.includes('ui/imports.js'));
  assert.ok(references.includes('ui/workspace.js'));
  assert.ok(references.includes('ui/workspace.css'));
  assert.ok(!references.some(entry => entry.startsWith('assets/')));
  assert.match(fragment, /id="ss-workspace"/);
  assert.match(fragment, />SkillStack</);
  assert.match(fragment, /class="ss-version">3\.0</);
});

test('opening the source manifest by mistake shows setup instructions without starting the workspace', async () => {
  const html = await fs.readFile(path.join(root, manifest.main), 'utf8');
  assert.match(html, /id="ss-source-help"/);
  assert.match(html, /dist\/plugin\/plugin\.json/);
  assert.doesNotMatch(html, /id="ss-workspace"/);
  const js = await fs.readFile(path.join(root, 'ui', 'workspace.js'), 'utf8');
  require('node:vm').runInNewContext(js, { document: { getElementById: () => null } });
});

test('3.0 build expands the workspace fragment and keeps every runtime reference packaged', async () => {
  const { build, RUNTIME_FILES } = require('../scripts/build.cjs');
  const { entries } = build();
  const html = entries.get('index.html').toString();
  assert.doesNotMatch(html, /skillstack:workspace/);
  assert.doesNotMatch(html, /ss-source-help/);
  assert.match(html, /id="ss-workspace"/);
  for (const file of ['ui/imports.js', 'ui/workspace.css', 'ui/workspace.js']) {
    assert.ok(entries.has(file), file);
    assert.ok(await fs.stat(path.join(root, 'dist', 'plugin', file)));
  }
  assert.deepEqual([...entries.keys()].sort(), [...RUNTIME_FILES].sort());
});

test('preload exposes manifest metadata and uses the host save dialog', async () => {
  const selected = path.resolve('skillstack-backup.json');
  const observed = [];
  let answer = selected;
  global.window = { ztools: { showSaveDialog(options) { observed.push(options); return answer; } } };
  try {
    require('../preload.js');
    const api = window.preloadAPI;
    assert.deepEqual(api.pluginMetadata, { title: manifest.title, author: manifest.author, version: manifest.version });
    assert.equal(await api.selectSavePath(), selected);
    assert.equal(observed[0].defaultPath, 'skillstack-backup.json');
    assert.deepEqual(observed[0].filters, [{ name: 'JSON', extensions: ['json'] }]);
    answer = undefined;
    assert.equal(await api.selectSavePath(), undefined);
  } finally {
    delete global.window;
  }
});

test('legacy registry copies once and never deletes or overwrites a record', async () => {
  const temp = await fs.mkdtemp(path.join(root, '.test-registry-'));
  const source = path.join(temp, 'legacy.json');
  const target = path.join(temp, 'current', 'registry.json');
  try {
    assert.equal(await copyLegacyRegistry(source, target), false);
    await fs.writeFile(source, '[{"id":"old"}]');
    assert.equal(await copyLegacyRegistry(source, target), true);
    assert.equal(await fs.readFile(target, 'utf8'), '[{"id":"old"}]');
    await fs.writeFile(target, '[{"id":"new"}]');
    assert.equal(await copyLegacyRegistry(source, target), false);
    assert.equal(await fs.readFile(target, 'utf8'), '[{"id":"new"}]');
    assert.equal(await fs.readFile(source, 'utf8'), '[{"id":"old"}]');
  } finally {
    await fs.rm(temp, { recursive: true, force: true });
  }
});
