'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

function useIsolatedProfile(t, home) {
  const keys = ['USERPROFILE', 'HOME', 'CODEX_HOME', 'CLAUDE_CONFIG_DIR', 'DSH_HOME', 'DSH_AGENTS_HOME', 'XDG_CONFIG_HOME'];
  const previous = keys.map(key => [key, process.env[key]]);
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  for (const key of keys) delete process.env[key];
  process.env.USERPROFILE = home;
  process.env.HOME = home;
}

test('preload keeps writable scanned skills manageable and never silently switches to permanent deletion', async t => {
  const home = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), 'skillstack-uninstall-'));
  useIsolatedProfile(t, home);
  const oldWindow = global.window;
  const preload = require.resolve('../preload.js');
  const oldModule = require.cache[preload];
  const nativeLoad = Module._load;
  t.after(async () => {
    if (oldWindow === undefined) delete global.window; else global.window = oldWindow;
    if (oldModule) require.cache[preload] = oldModule; else delete require.cache[preload];
    await fs.rm(home, { recursive: true, force: true });
  });
  global.window = new EventTarget();
  const roots = path.join(home, '.claude', 'skills');
  const trash = path.join(home, 'mock-recycle-bin');
  await fs.mkdir(trash);
  for (const name of ['one', 'two']) {
    await fs.mkdir(path.join(roots, name), { recursive: true });
    await fs.writeFile(path.join(roots, name, 'SKILL.md'), `# ${name}`);
  }
  const prompts = [];
  let permanentAccepted = false;
  window.skillStackFeedback = { confirmAction: async details => { prompts.push(details); return permanentAccepted; } };
  let shell;
  t.mock.method(Module, '_load', function (request, ...args) {
    return request === 'electron' ? { shell } : nativeLoad.call(this, request, ...args);
  });
  delete require.cache[preload];
  require(preload);
  const api = window.preloadAPI;
  const [first, second] = (await api.getSkillsList()).sort((a, b) => a.name.localeCompare(b.name));
  assert.equal(first.name, 'one');
  assert.equal(second.name, 'two');
  assert.deepEqual(await api.uninstallSkill(first.id), { status: 'cancelled' });
  assert.equal(prompts[0].confirmLabel, '永久删除');
  assert.equal(await fs.readFile(path.join(first.localPath, 'SKILL.md'), 'utf8'), '# one');
  const skipped = await api.batchDeleteSkills([first.id, second.id]);
  assert.deepEqual(skipped.skipped.map(item => item.name), ['one', 'two']);
  assert.deepEqual(skipped.success, []);
  assert.deepEqual(skipped.failed, []);
  assert.equal(prompts.length, 1);
  shell = { trashItem: async () => { throw new Error('mock shell refused'); } };
  await assert.rejects(api.uninstallSkill(first.id), { code: 'TRASH_FAILED' });
  assert.equal(prompts.length, 1);
  assert.equal(await fs.readFile(path.join(first.localPath, 'SKILL.md'), 'utf8'), '# one');
  shell = { async trashItem(item) {
    assert.equal(this, shell);
    await fs.rename(item, path.join(trash, path.basename(item)));
  } };
  assert.deepEqual(await api.uninstallSkill(first.id), { status: 'uninstalled', mode: 'trash' });
  assert.equal(await fs.readFile(path.join(trash, 'one', 'SKILL.md'), 'utf8'), '# one');
  shell = null;
  permanentAccepted = true;
  assert.deepEqual(await api.uninstallSkill(second.id), { status: 'uninstalled', mode: 'permanent' });
  assert.equal(prompts.length, 2);
  assert.deepEqual(await api.getSkillsList(), []);

  const codex = path.join(home, '.codex');
  const shared = path.join(home, 'shared-skills');
  await fs.mkdir(codex);
  await fs.mkdir(path.join(shared, 'linked-child'), { recursive: true });
  await fs.writeFile(path.join(shared, 'linked-child', 'SKILL.md'), '# linked child');
  await fs.symlink(shared, path.join(codex, 'skills'), process.platform === 'win32' ? 'junction' : 'dir');
  const [linked] = await api.refreshRegistry();
  assert.equal(linked.name, 'linked-child');
  await assert.rejects(api.uninstallSkill(linked.id), { code: 'REDIRECTED_TRASH_REQUIRED' });
  assert.equal(prompts.length, 2);

  shell = { async trashItem(item) {
    assert.equal(item, path.join(shared, 'linked-child'));
    await fs.rename(item, path.join(trash, path.basename(item)));
  } };
  permanentAccepted = false;
  const declined = await api.batchDeleteSkills([linked.id]);
  assert.deepEqual(declined.skipped.map(item => item.id), [linked.id]);
  assert.equal(prompts[2].confirmLabel, '移入回收站');
  assert.deepEqual(prompts[2].details, [
    { label: '技能', value: 'linked-child' },
    { label: '入口路径', value: path.join(codex, 'skills', 'linked-child') },
    { label: '实际目录', value: path.join(shared, 'linked-child') }
  ]);
  permanentAccepted = true;
  assert.deepEqual(await api.batchDeleteSkills([linked.id]), { success: [linked.id], failed: [], skipped: [] });
  assert.equal(await fs.realpath(path.join(codex, 'skills')), shared);
  assert.equal(await fs.readFile(path.join(trash, 'linked-child', 'SKILL.md'), 'utf8'), '# linked child');
});

test('preload uses the Windows fallback after the exact initialization error and updates registry only after recycle',
  { skip: process.platform !== 'win32' }, async t => {
    const home = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), 'skillstack-fallback-'));
    useIsolatedProfile(t, home);
    const oldWindow = global.window;
    const preload = require.resolve('../preload.js');
    const oldModule = require.cache[preload];
    const nativeLoad = Module._load;
    t.after(async () => {
      if (oldWindow === undefined) delete global.window; else global.window = oldWindow;
      if (oldModule) require.cache[preload] = oldModule; else delete require.cache[preload];
      await fs.rm(home, { recursive: true, force: true });
    });
    global.window = new EventTarget();
    window.skillStackFeedback = { confirmAction: async () => assert.fail('unexpected permanent deletion prompt') };
    const target = path.join(home, '.claude', 'skills', 'own-disposable-skill');
    const moved = path.join(home, 'mock-recycle-entry');
    const registry = path.join(home, '.ai-skills-manager', 'registry.json');
    const entry = { id: 'registered-skill', localPath: target, name: 'own-disposable-skill', agent: 'claudecode' };
    const original = JSON.stringify([entry]);
    await fs.mkdir(target, { recursive: true });
    await fs.mkdir(path.dirname(registry), { recursive: true });
    await fs.writeFile(path.join(target, 'SKILL.md'), '# disposable');
    await fs.writeFile(registry, original);
    const { withWindowsRecycleFallback } = require('../windows-recycle.cjs');
    let shellCalls = 0;
    let fallbackCalls = 0;
    let alterRegistry = true;
    const shell = { async trashItem(item) {
      assert.equal(item, target);
      shellCalls++;
      if (alterRegistry) await fs.writeFile(registry, JSON.stringify([entry, { ...entry, id: 'conflicting-id' }]));
      throw new Error('Failed to create FileOperation instance');
    } };
    t.mock.method(Module, '_load', function (request, ...args) {
      if (request === 'electron') return { shell };
      if (request === './windows-recycle.cjs') return { withWindowsRecycleFallback: trash => withWindowsRecycleFallback(trash, {
        recycle: async item => {
          fallbackCalls++;
          assert.equal(item, target);
          assert.equal(await fs.readFile(registry, 'utf8'), original);
          await fs.rename(item, moved);
        }
      }) };
      return nativeLoad.call(this, request, ...args);
    });
    delete require.cache[preload];
    require(preload);
    const api = window.preloadAPI;
    await assert.rejects(api.uninstallSkill(entry.id), { code: 'TRASH_FAILED' });
    assert.equal(shellCalls, 1);
    assert.equal(fallbackCalls, 0);
    assert.equal(await fs.readFile(path.join(target, 'SKILL.md'), 'utf8'), '# disposable');
    assert.equal(JSON.parse(await fs.readFile(registry, 'utf8')).length, 2);

    alterRegistry = false;
    await fs.writeFile(registry, original);
    assert.deepEqual(await api.uninstallSkill(entry.id), { status: 'uninstalled', mode: 'trash' });
    assert.equal(shellCalls, 2);
    assert.equal(fallbackCalls, 1);
    assert.equal(await fs.readFile(path.join(moved, 'SKILL.md'), 'utf8'), '# disposable');
    assert.deepEqual(JSON.parse(await fs.readFile(registry, 'utf8')), []);
  });
