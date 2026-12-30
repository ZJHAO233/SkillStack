'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createScanRoots } = require('../scan-roots.cjs');

test('scan presets use native paths and keep the default global path with alternate configs', async () => {
  const windows = createScanRoots({ dataDir: 'C:\\User\\data', home: 'C:\\User', platform: 'win32', env: {
    DSH_HOME: 'E:\\Harness', DSH_AGENTS_HOME: '~\\shared', CODEX_HOME: 'D:relative'
  } });
  assert.deepEqual((await windows.getSuggestions()).map(({ id, path }) => [id, path]), [
    ['deepseek-harness', 'E:\\Harness\\skills'],
    ['codex', 'C:\\User\\.codex\\skills'],
    ['claudecode', 'C:\\User\\.claude\\skills'],
    ['opencode', 'C:\\User\\.config\\opencode\\skills'],
    ['global-agents', 'C:\\User\\.agents\\skills'],
    ['dsh-shared', 'C:\\User\\shared\\skills']
  ]);
  const posix = createScanRoots({ dataDir: '/home/example/data', home: '/home/example', platform: 'linux', env: { XDG_CONFIG_HOME: '/configs', DSH_HOME: '~/.dsh-custom' } });
  assert.deepEqual((await posix.getSuggestions()).map(({ id, path }) => [id, path]), [
    ['deepseek-harness', '/home/example/.dsh-custom/skills'],
    ['codex', '/home/example/.codex/skills'],
    ['claudecode', '/home/example/.claude/skills'],
    ['opencode', '/configs/opencode/skills'],
    ['global-agents', '/home/example/.agents/skills']
  ]);
});

test('suggestions never create roots or change saved settings, and detect configured paths and linked aliases', async t => {
  const home = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'skillstack-scan-roots-')));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  const library = path.join(home, 'library');
  const codex = path.join(home, '.codex', 'skills');
  const dsh = path.join(home, '.dsh', 'skills');
  const dataDir = path.join(home, 'settings');
  await fs.mkdir(codex, { recursive: true });
  await fs.mkdir(path.dirname(dsh), { recursive: true });
  await fs.symlink(codex, dsh, process.platform === 'win32' ? 'junction' : 'dir');
  await fs.mkdir(library);
  const roots = createScanRoots({ dataDir, home, env: {} });
  const existing = await roots.add({ name: 'Existing library', path: library });
  const settingsPath = path.join(dataDir, 'scan-roots.json');
  const before = await fs.readFile(settingsPath);
  const suggestions = await roots.getSuggestions([codex]);
  assert.deepEqual(suggestions.slice(0, 3).map(({ available, configured }) => [available, configured]), [[true, true], [true, true], [false, false]]);
  await assert.rejects(roots.add({ name: 'Duplicate alias', path: dsh, presetId: 'deepseek-harness' }, [codex]), { code: 'DUPLICATE_SCAN_ROOT' });
  await assert.rejects(roots.add({ name: 'Changed preset', path: library, presetId: 'deepseek-harness' }), { code: 'INVALID_SCAN_PRESET' });
  await assert.rejects(roots.add({ name: 'Overbroad', path: home }), { code: 'INVALID_SCAN_PATH' });
  await assert.rejects(roots.add({ name: 'Nonexistent', path: suggestions.at(-1).path }), { code: 'INVALID_SCAN_PATH' });
  const storage = path.join(library, '.skillstack-backups');
  const backupAlias = path.join(home, 'backup-alias');
  await fs.mkdir(storage);
  await fs.symlink(storage, backupAlias, process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(roots.add({ name: 'Backup storage', path: storage }), /不能作为扫描目录/);
  await assert.rejects(roots.add({ name: 'Backup alias', path: backupAlias }), /不能作为扫描目录/);
  assert.deepEqual(await fs.readFile(settingsPath), before);
  assert.deepEqual(await roots.list(), [existing]);
  assert.deepEqual(roots.listSync(), [existing]);
  await assert.rejects(fs.lstat(suggestions.at(-1).path), { code: 'ENOENT' });
  await roots.remove('deepseek-harness');
  const disabled = (await roots.getSuggestions([codex]))[0];
  assert.deepEqual([disabled.available, disabled.configured, disabled.disabled, disabled.scannedByAnother], [true, false, true, true]);
  await roots.add({ name: 'DeepSeek Harness', path: dsh, presetId: 'deepseek-harness' }, [codex]);
});

test('preload auto-registers verified presets, persists removal, and re-adds without creating folders', async t => {
  const home = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'skillstack-scan-preload-')));
  const previousWindow = global.window;
  const preload = require.resolve('../preload.js');
  const previousModule = require.cache[preload];
  const overrides = { USERPROFILE: home, DSH_HOME: path.join(home, '.dsh'), CODEX_HOME: path.join(home, '.codex') };
  const previousEnv = Object.fromEntries(Object.keys(overrides).map(name => [name, process.env[name]]));
  t.after(async () => {
    for (const [name, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
    if (previousModule) require.cache[preload] = previousModule;
    else delete require.cache[preload];
    await fs.rm(home, { recursive: true, force: true });
  });
  Object.assign(process.env, overrides);
  const dsh = path.join(home, '.dsh', 'skills');
  const codex = path.join(home, '.codex', 'skills');
  const shared = path.join(home, '.agents', 'skills');
  const oldMiMo = path.join(home, '.config', 'mimocode', 'skills');
  await fs.mkdir(dsh, { recursive: true });
  await fs.mkdir(codex, { recursive: true });
  const registered = path.join(codex, 'registered');
  const unregistered = path.join(codex, 'discovery-only');
  const sharedSkill = path.join(shared, 'shared-skill');
  const manualSkill = path.join(oldMiMo, 'manual-skill');
  for (const dir of [registered, unregistered, sharedSkill, manualSkill]) {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'SKILL.md'), '# Fixture\n');
  }
  global.window = new EventTarget();
  delete require.cache[preload];
  require(preload);
  const api = window.preloadAPI;
  const suggestions = await api.listScanRootPresets();
  assert.deepEqual(suggestions.slice(0, 2).map(({ path, available, configured }) => [path, available, configured]), [[dsh, true, true], [codex, true, true]]);
  assert.ok(!suggestions.some(root => root.path === oldMiMo));
  assert.deepEqual(api.listScanRoots().map(root => root.id), ['deepseek-harness', 'codex', 'global-agents']);
  const settingsPath = path.join(home, '.ai-skills-manager', 'scan-roots.json');
  await assert.rejects(fs.lstat(settingsPath), { code: 'ENOENT' });
  await assert.rejects(api.addScanRoot({ name: 'Codex', path: codex, presetId: 'codex' }), { code: 'DUPLICATE_SCAN_ROOT' });
  await api.removeScanRoot('deepseek-harness');
  assert.deepEqual(api.listScanRoots().map(root => root.id), ['codex', 'global-agents']);
  assert.deepEqual(JSON.parse(await fs.readFile(settingsPath, 'utf8')).disabledPresets, ['deepseek-harness']);
  const saved = await api.addScanRoot({ name: 'DeepSeek Harness', path: dsh, presetId: 'deepseek-harness' });
  assert.equal(saved.id, 'deepseek-harness');
  assert.deepEqual(api.listScanRoots().map(root => root.id), ['deepseek-harness', 'codex', 'global-agents']);
  assert.equal((await api.listScanRootPresets())[0].configured, true);
  assert.deepEqual(JSON.parse(await fs.readFile(settingsPath, 'utf8')).roots, []);
  assert.equal((await fs.readdir(dsh)).length, 0);

  const registryPath = path.join(home, '.ai-skills-manager', 'registry.json');
  await fs.writeFile(registryPath, JSON.stringify([{ id: 'registered-test', name: 'Registered', agent: 'codex', localPath: registered }]));
  const paths = async () => (await api.refreshRegistry()).map(skill => skill.localPath);
  const initialPaths = await paths();
  assert.ok(initialPaths.includes(unregistered));
  assert.ok(initialPaths.includes(sharedSkill));
  assert.ok(!initialPaths.includes(manualSkill));
  const sharedBefore = (await api.refreshRegistry()).find(skill => skill.localPath === sharedSkill);
  await api.addScanRoot({ name: '我的全局技能', path: shared });
  // DSH and the shared preset can point to the same physical files.
  await fs.rmdir(dsh);
  await fs.symlink(shared, dsh, process.platform === 'win32' ? 'junction' : 'dir');
  await fs.mkdir(path.join(shared, 'ordinary-folder'));
  const sharedAfter = (await api.refreshRegistry()).filter(skill => skill.localPath === sharedSkill);
  assert.deepEqual(sharedAfter.map(skill => [skill.id, skill.agent]), [[sharedBefore.id, 'global-agents']]);
  const agents = api.getSupportedAgents();
  assert.equal(agents.find(agent => agent.id === 'global-agents').name, '我的全局技能');
  assert.ok(!agents.some(agent => agent.id === 'deepseek-harness'));
  assert.ok(!(await paths()).some(value => value.startsWith(dsh + path.sep) || path.basename(value) === 'ordinary-folder'));

  assert.equal(await api.distributeSkill(sharedBefore.id, ['codex']), true);
  assert.equal(await fs.readFile(path.join(codex, 'shared-skill', 'SKILL.md'), 'utf8'), '# Fixture\n');
  const staged = { cloneDir: codex, local: true, skills: [{ name: 'discovery-only', path: 'discovery-only' }] };
  const plan = await api.estimateInstallFromPreview(staged, ['discovery-only'], ['global-agents']);
  assert.deepEqual(plan.destinations.map(item => [item.destination, item.willBackup]), [[path.join(shared, 'discovery-only'), false]]);
  assert.equal(await api.installConfirmedPreview(staged, ['discovery-only'], ['global-agents'], null, plan), true);
  assert.equal(await fs.readFile(path.join(shared, 'discovery-only', 'SKILL.md'), 'utf8'), '# Fixture\n');
  const protectedScope = await api.addScanRoot({ name: '保护子目录', path: sharedSkill });
  await assert.rejects(api.distributeSkill(sharedBefore.id, ['codex']), { code: 'SCAN_ROOT_PROTECTED' });
  await api.removeScanRoot(protectedScope.id);
  const manual = await api.addScanRoot({ name: 'My existing library', path: oldMiMo });
  const customRecord = (await api.refreshRegistry()).find(skill => skill.localPath === manualSkill);
  assert.equal(customRecord.agent, manual.id);
  assert.equal(await api.distributeSkill(customRecord.id, ['codex']), true);
  assert.equal(await fs.readFile(path.join(codex, 'manual-skill', 'SKILL.md'), 'utf8'), '# Fixture\n');
  const customPlan = await api.estimateInstallFromPreview(staged, ['discovery-only'], [manual.id]);
  assert.equal(await api.installConfirmedPreview(staged, ['discovery-only'], [manual.id], null, customPlan), true);
  assert.equal(await fs.readFile(path.join(oldMiMo, 'discovery-only', 'SKILL.md'), 'utf8'), '# Fixture\n');
  assert.equal(await api.removeScanRoot(manual.id), true);
  assert.ok(!(await paths()).includes(manualSkill));
  assert.equal(await fs.readFile(path.join(manualSkill, 'SKILL.md'), 'utf8'), '# Fixture\n');
  await api.removeScanRoot('global-agents');
  assert.ok(!api.getSupportedAgents().some(agent => agent.id === 'global-agents'));
  await assert.rejects(api.estimateInstallFromPreview(staged, ['discovery-only'], ['global-agents']), /全局 Skill 目录未启用/);
  assert.equal(await fs.readFile(path.join(sharedSkill, 'SKILL.md'), 'utf8'), '# Fixture\n');
  assert.equal(await api.removeScanRoot('codex'), true);
  const disabledPaths = await paths();
  assert.ok(disabledPaths.includes(registered));
  assert.ok(!disabledPaths.includes(unregistered));
  assert.equal(api.getSupportedAgents().find(agent => agent.id === 'codex').absolutePaths[0], codex);
  assert.ok(await fs.readFile(path.join(unregistered, 'SKILL.md'), 'utf8'));
  await api.addScanRoot({ name: 'Codex', path: codex, presetId: 'codex' });
  assert.ok((await paths()).includes(unregistered));
});

test('presets never scan an alias to the user home and malformed settings do not overwrite data', async t => {
  const home = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'skillstack-broad-preset-')));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  const dsh = path.join(home, '.dsh', 'skills');
  const dataDir = path.join(home, 'settings');
  await fs.mkdir(path.dirname(dsh));
  await fs.symlink(home, dsh, process.platform === 'win32' ? 'junction' : 'dir');
  await fs.mkdir(dataDir);
  const settingsPath = path.join(dataDir, 'scan-roots.json');
  await fs.writeFile(settingsPath, 'invalid');
  const roots = createScanRoots({ dataDir, home, env: {} });
  assert.deepEqual(await roots.list(), []);
  assert.ok(!roots.getPresets().some(item => item.id === 'deepseek-harness'));
  assert.equal((await roots.getSuggestions())[0].available, false);
  await assert.rejects(roots.remove('deepseek-harness'), { code: 'INVALID_SCAN_SETTINGS' });
  assert.equal(await fs.readFile(settingsPath, 'utf8'), 'invalid');
});

test('the shared preset keeps its identity when named manually or from the preset picker', async t => {
  const home = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'skillstack-preset-name-')));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  const shared = path.join(home, '.agents', 'skills');
  const dataDir = path.join(home, 'settings');
  const settingsPath = path.join(dataDir, 'scan-roots.json');
  const config = { dataDir, home, env: {} };
  await fs.mkdir(shared, { recursive: true });
  const roots = createScanRoots(config);
  const id = 'global-agents';
  const defaultName = roots.getPresets().find(item => item.id === id).name;
  const extra = path.join(home, 'extra');
  await fs.mkdir(extra);
  const custom = await roots.add({ name: '其他目录', path: extra });

  const manual = await roots.add({ name: '  我的 Skill 库  ', path: shared });
  assert.deepEqual([manual.id, manual.name, manual.renamed], [id, '我的 Skill 库', true]);
  assert.deepEqual(await roots.list(), [custom]);
  const reopened = createScanRoots(config);
  assert.equal(reopened.getPresets().find(item => item.id === id).name, manual.name);
  const suggestion = (await reopened.getSuggestions()).find(item => item.id === id);
  assert.deepEqual([suggestion.name, suggestion.active], [manual.name, true]);
  await assert.rejects(reopened.add({ name: manual.name, path: shared, presetId: id }), { code: 'DUPLICATE_SCAN_ROOT' });

  await reopened.remove(id);
  const disabled = (await reopened.getSuggestions()).find(item => item.id === id);
  assert.deepEqual([disabled.name, disabled.active, disabled.disabled], [manual.name, false, true]);
  const reenabled = await reopened.add({ name: '团队共享', path: shared, presetId: id });
  assert.deepEqual([reenabled.id, reenabled.name, reenabled.renamed], [id, '团队共享', false]);
  const reset = await reopened.add({ name: defaultName, path: shared, presetId: id });
  assert.deepEqual([reset.id, reset.name, reset.renamed], [id, defaultName, true]);
  assert.equal(JSON.parse(await fs.readFile(settingsPath, 'utf8')).presetNames, undefined);
  assert.deepEqual(await reopened.list(), [custom]);
});
