'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const script = fs.readFileSync(path.join(__dirname, '../ui/imports.js'), 'utf8');

const agents = [{ id: 'codex', name: 'Codex' }, { id: 'antigravity', name: 'Antigravity' }, { id: 'legacy-client', name: '旧版客户端', scanOnly: true }];
const plan = { destinations: [{ destination: 'C:\\Users\\demo\\.codex\\skills\\demo', willBackup: false }] };

function setup(overrides = {}, helpers = {}) {
  const document = new EventTarget();
  document.documentElement = { clientWidth: 800, clientHeight: 600 };
  class Element extends EventTarget {
    constructor(tag) {
      super();
      this.tagName = tag;
      this.children = [];
      this.attributes = {};
      this.value = '';
      this.style = {};
      this.offsetWidth = 154;
      this.offsetHeight = 103;
      this.classList = { add: (...names) => { this.className = [this.className, ...names].filter(Boolean).join(' '); } };
    }
    setAttribute(name, value) { this.attributes[name] = value; }
    removeAttribute(name) { delete this.attributes[name]; }
    get isConnected() { return this === document.body || !!this.parent?.isConnected; }
    get lastElementChild() { return this.children.at(-1); }
    getBoundingClientRect() { return { left: 200, right: 274, top: 40, bottom: 72 }; }
    contains(node) { return this === node || this.children.some(child => child.contains(node)); }
    append(...children) { for (const child of children) { this.children.push(child); child.parent = this; } }
    prepend(child) { this.children.unshift(child); child.parent = this; }
    replaceChildren(...children) { this.children.forEach(child => { child.parent = null; }); this.children = []; this.append(...children); }
    remove() { if (this.parent) { this.parent.children = this.parent.children.filter(child => child !== this); this.parent = null; } }
    focus() { document.activeElement = this; }
    showModal() { this.open = true; }
    close() { this.open = false; }
    click() { if (!this.disabled && !this.hidden) this.dispatchEvent(new Event('click')); }
  }
  document.body = new Element('body');
  document.createElement = tag => new Element(tag);
  document.createElementNS = (namespaceURI, tag) => Object.assign(new Element(tag), { namespaceURI });
  const trigger = new Element('button');
  trigger.id = 'ss-import';
  document.body.append(trigger);
  document.getElementById = id => find(document.body, node => node.id === id);
  const window = new EventTarget();
  const notices = [];
  const errors = [];
  window.skillStackFeedback = {
    confirmAction: helpers.confirmAction || (async () => true),
    notify: (...args) => notices.push(args),
    error: (...args) => errors.push(args)
  };
  window.skillStackInstallPreview = {
    read: async () => plan,
    summary: () => '安装预览',
    confirm: helpers.confirm || (async () => plan)
  };
  vm.runInNewContext(script, { document, window, URL, CustomEvent, setTimeout: setImmediate, clearTimeout: clearImmediate });
  let refreshes = 0;
  const api = {
    getSupportedAgents: async () => agents,
    discardDirectoryCatalog() {},
    cancelPreview() {},
    ...overrides
  };
  const imports = window.createSkillStackImports({ api, refresh: async () => { refreshes++; } });
  function find(node, predicate) { return predicate(node) ? node : node.children.map(child => find(child, predicate)).find(Boolean); }
  return {
    imports, window, document, trigger, notices, errors, refreshes: () => refreshes,
    get: predicate => find(document.body, predicate),
    findButton: text => find(document.body, node => node.tagName === 'button' && (node.textContent === text ||
      (node.className === 'ss-import-menu-item' && node.lastElementChild.textContent === text))),
    openConfig() { imports.openSettings(); this.findButton('导入 JSON 清单').click(); return this.get(node => node.tagName === 'textarea'); }
  };
}

async function until(predicate) {
  for (let i = 0; i < 50; i++) {
    const result = predicate();
    if (result) return result;
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.fail('Expected renderer state did not arrive');
}

const firstRepo = 'https://github.com/sample/first';
const secondRepo = 'https://github.com/sample/second';

function quickInstall(imports, payload = firstRepo) {
  return imports.onPluginEnter({ code: 'quick-install', type: 'regex', payload });
}

test('import and settings delegate ZIP, folder and directory setup to existing helpers', async () => {
  const { imports, window, findButton, get } = setup();
  const opened = [];
  window.openLocalSkillImport = kind => opened.push(kind);
  let returnToSettings;
  window.openSkillScanRoots = ({ onBack }) => {
    assert.equal(get(node => node.tagName === 'dialog'), undefined);
    returnToSettings = onBack;
    opened.push('scan');
  };
  assert.equal(imports.openImport(), true);
  findButton('本地 ZIP').click();
  imports.openImport();
  findButton('本地文件夹').click();
  imports.openSettings();
  findButton('管理扫描目录').click();
  await until(() => opened.length === 3);
  assert.deepEqual(opened, ['zip', 'folder', 'scan']);
  returnToSettings();
  assert.equal(get(node => node.tagName === 'dialog').open, true);
  assert.ok(findButton('管理扫描目录'));
});

test('toolbar import is an anchored menu with keyboard navigation and outside dismissal', () => {
  const { imports, document, trigger, window, get } = setup();
  const menuNode = () => get(node => node.className === 'ss-import-menu');
  const key = (node, key) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key });
    node.dispatchEvent(event);
    return event;
  };
  assert.equal(trigger.attributes['aria-haspopup'], 'menu');
  assert.equal(trigger.attributes['aria-expanded'], 'false');
  assert.equal(imports.openImport(trigger), true);
  const menu = menuNode();
  assert.equal(get(node => node.tagName === 'dialog'), undefined);
  assert.equal(menu.attributes.role, 'menu');
  assert.equal(menu.attributes['aria-label'], '导入来源');
  assert.equal(trigger.attributes['aria-controls'], menu.id);
  assert.equal(trigger.attributes['aria-expanded'], 'true');
  assert.deepEqual(menu.style, { left: '200px', top: '78px' });
  document.documentElement.clientWidth = 320;
  document.documentElement.clientHeight = 200;
  trigger.getBoundingClientRect = () => ({ left: 240, right: 314, top: 130, bottom: 162 });
  window.dispatchEvent(new Event('resize'));
  assert.deepEqual(menu.style, { left: '160px', top: '21px' });
  assert.deepEqual(menu.children.map(item => item.lastElementChild.textContent), ['GitHub', '本地 ZIP', '本地文件夹']);
  assert.ok(menu.children.every(item => item.attributes.role === 'menuitem' && item.tabIndex === -1));
  assert.equal(document.activeElement, menu.children[0]);
  assert.ok(key(menu, 'ArrowUp').defaultPrevented);
  assert.equal(document.activeElement, menu.children[2]);
  key(menu, 'ArrowDown');
  assert.equal(document.activeElement, menu.children[0]);
  key(menu, 'End');
  assert.equal(document.activeElement, menu.children[2]);
  key(menu, 'Home');
  assert.equal(document.activeElement, menu.children[0]);
  assert.ok(key(menu, 'Escape').defaultPrevented);
  assert.equal(menuNode(), undefined);
  assert.equal(document.activeElement, trigger);
  assert.equal(trigger.attributes['aria-expanded'], 'false');

  assert.ok(key(trigger, 'ArrowUp').defaultPrevented);
  assert.equal(document.activeElement, menuNode().children[2]);
  assert.equal(key(menuNode(), 'Tab').defaultPrevented, false);
  assert.equal(document.activeElement, trigger);
  assert.equal(menuNode(), undefined);
  assert.equal(imports.openImport(trigger), true);
  const outsideClick = new Event('click');
  Object.defineProperty(outsideClick, 'target', { value: document.body });
  document.dispatchEvent(outsideClick);
  assert.equal(menuNode(), undefined);
  assert.equal(document.activeElement, trigger);
  assert.equal(imports.openImport(trigger), true);
  assert.equal(imports.openImport(trigger), false);
  assert.equal(document.activeElement, trigger);
});

test('settings retains its sections and replaces any open import menu', () => {
  const app = setup();
  assert.equal(app.imports.openImport(), true);
  assert.equal(app.imports.openSettings(), true);
  assert.equal(app.get(node => node.attributes.role === 'menu'), undefined);
  assert.equal(app.imports.openImport(), false);
  const settingsBody = app.get(node => node.className === 'ss-import-body');
  const groups = settingsBody.children;
  assert.deepEqual(groups.map(group => [group.tagName, group.children[0].textContent]), [
    ['section', '扫描目录'], ['section', 'JSON 清单']
  ]);
  assert.deepEqual(groups.map(group => group.children[2].children.map(button => button.textContent)), [
    ['管理扫描目录'], ['导入 JSON 清单', '导出 JSON 清单']
  ]);
  assert.equal(app.get(node => node.className === 'ss-import-feedback').textContent, '');
});

test('nested GitHub starts with an associated link label, an empty result and footer feedback', () => {
  const app = setup();
  app.imports.openImport();
  app.findButton('GitHub').click();
  assert.equal(app.get(node => node.attributes.role === 'menu'), undefined);
  const input = app.get(node => node.tagName === 'input');
  const label = app.get(node => node.tagName === 'label');
  assert.equal(label.htmlFor, input.id);
  assert.equal(label.attributes['data-step'], '01');
  assert.equal(app.get(node => node.className === 'ss-import-results').children.length, 0);
  assert.equal(app.get(node => node.className === 'ss-import-feedback').textContent, '');
  assert.equal(app.document.activeElement, input);
  app.findButton('关闭').click();
  assert.equal(app.document.activeElement, app.trigger);
});

test('GitHub quick install only previews, requires a selected directory and then the existing confirmation plan', async () => {
  const calls = [];
  const preview = { catalogId: 'cat-1', skills: [{ name: 'demo', path: 'examples/sample/demo' }] };
  let approve = false;
  const app = setup({
    previewSkills: async url => { calls.push(['preview', url]); return preview; },
    installConfirmedPreview: async (...args) => { calls.push(['install', ...args]); return true; },
    discardDirectoryCatalog: id => calls.push(['discard', id])
  }, {
    confirm: async (snapshot, names, targets) => {
      calls.push(['confirm', snapshot, [...names], [...targets]]);
      return approve ? plan : false;
    }
  });
  assert.equal(app.imports.onPluginEnter({ code: 'manage', type: 'text' }), false);
  assert.equal(quickInstall(app.imports, 'https://github.com.evil/sample/first'), true);
  assert.equal(app.errors.length, 1);
  assert.equal(calls.length, 0);
  assert.equal(quickInstall(app.imports, 'http://GitHub.com/sample/first'), true);
  const skill = await until(() => app.get(node => node.tagName === 'input' && node.value === 'demo'));
  assert.ok(app.get(node => node.tagName === 'summary' && node.textContent === 'examples'));
  assert.equal(skill.checked, false);
  const install = app.findButton('核对并安装');
  assert.equal(install.parent.parent.tagName, 'footer');
  assert.equal(install.disabled, true);
  const legacy = app.get(node => node.value === 'legacy-client');
  assert.equal(legacy.checked, false);
  assert.ok(app.get(node => node.tagName === 'summary' && node.textContent === '其他客户端'));
  assert.deepEqual(calls, [['preview', firstRepo]]);
  skill.checked = true;
  skill.dispatchEvent(new Event('change'));
  await until(() => install.disabled === false);
  install.click();
  await until(() => app.findButton('关闭').disabled === false);
  assert.deepEqual(calls[1], ['confirm', preview, ['demo'], ['codex']]);
  assert.equal(calls.length, 2);
  approve = true;
  legacy.checked = true;
  legacy.dispatchEvent(new Event('change'));
  await until(() => install.disabled === false);
  install.click();
  await until(() => !app.findButton('关闭'));
  assert.equal(app.refreshes(), 1);
  assert.equal(calls[3][0], 'install');
  assert.deepEqual([...calls[3][2]], ['demo']);
  assert.deepEqual([...calls[3][3]], ['codex', 'legacy-client']);
  assert.equal(calls[3][4], firstRepo);
  assert.equal(calls[3][5], plan);
  assert.deepEqual(calls[4], ['discard', 'cat-1']);
});

test('closing a downloaded GitHub preview deletes temporary staging without installing', async () => {
  const drops = [];
  const app = setup({
    previewSkills: async () => ({ tempDir: 'C:\\temp\\demo', skills: [{ name: 'demo', path: '.' }] }),
    cancelPreview: dir => drops.push(dir),
    installConfirmedPreview: () => assert.fail('should not install')
  });
  quickInstall(app.imports);
  await until(() => app.findButton('核对并安装'));
  app.findButton('关闭').click();
  await until(() => drops.length);
  assert.deepEqual(drops, ['C:\\temp\\demo']);
  assert.equal(app.refreshes(), 0);
});

test('a new GitHub preview clears the old footer action and cleans staged data even when the new preview fails', async () => {
  const drops = [];
  let failSecond;
  const app = setup({
    previewSkills: url => url === firstRepo
      ? Promise.resolve({ tempDir: 'first-staging', skills: [{ name: 'first' }] })
      : new Promise((resolve, reject) => { failSecond = reject; }),
    cancelPreview: dir => drops.push(dir),
    installConfirmedPreview: () => assert.fail('should not install')
  });
  quickInstall(app.imports);
  const original = await until(() => app.findButton('核对并安装'));
  app.get(node => node.type === 'url').value = secondRepo;
  app.get(node => node.tagName === 'form').dispatchEvent(new Event('submit', { cancelable: true }));
  await until(() => failSecond);
  assert.equal(original.isConnected, false);
  assert.equal(app.findButton('核对并安装'), undefined);
  assert.deepEqual(drops, ['first-staging']);
  failSecond(new Error('无法读取'));
  await until(() => app.get(node => node.textContent === '预览失败：无法读取'));
  assert.equal(app.findButton('核对并安装'), undefined);
  assert.equal(app.findButton('关闭').disabled, false);
});

test('preview exposes measured progress and cancels inside its own modal', async () => {
  let rejectPreview;
  const app = setup({
    previewSkills: () => new Promise((resolve, reject) => { rejectPreview = reject; }),
    cancelDownloads: async () => rejectPreview(Object.assign(new Error('cancelled'), { code: 'CANCELLED' }))
  });
  quickInstall(app.imports);
  await until(() => rejectPreview);
  app.window.dispatchEvent(new CustomEvent('skill-task-progress', {
    detail: { stage: 'download', state: 'progress', current: 4, total: 16, unit: 'bytes' }
  }));
  assert.ok(app.get(node => node.textContent === '下载 · 4 / 16 字节'));
  app.findButton('取消读取／下载').click();
  await until(() => app.get(node => node.textContent === '已取消读取仓库。'));
  assert.equal(app.findButton('取消读取／下载').hidden, true);
  assert.equal(app.findButton('关闭').disabled, false);
  app.window.dispatchEvent(new CustomEvent('skill-task-progress', { detail: { stage: 'install', state: 'start' } }));
  assert.equal(app.get(node => node.textContent === '安装中…'), undefined);
});

test('JSON restore validates before preview and processes repositories sequentially after two confirmations', async () => {
  const calls = [];
  let approveConfig = false;
  let completeFirst;
  const app = setup({
    previewSkills: url => {
      calls.push(['preview', url]);
      if (url === secondRepo) return Promise.resolve({ tempDir: 'two', skills: [{ name: 'two', path: '.' }] });
      return new Promise(resolve => { completeFirst = resolve; });
    },
    installConfirmedPreview: async (preview, names, targets, url, givenPlan) => {
      calls.push(['install', url, [...names], [...targets], givenPlan]);
      return true;
    },
    cancelPreview: dir => calls.push(['drop', dir]),
    discardDirectoryCatalog: id => calls.push(['drop', id])
  }, {
    confirmAction: async request => { calls.push(['confirm config', Array.from(request.details, item => item.value)]); return approveConfig; },
    confirm: async preview => { calls.push(['confirm repo', preview.catalogId || preview.tempDir]); return preview.catalogId ? false : plan; }
  });
  const textarea = app.openConfig();
  const run = app.findButton('检查清单');
  textarea.value = JSON.stringify({ version: 1, repositories: [{ url: firstRepo, skills: ['one'], targets: ['unknown'] }] });
  run.click();
  await until(() => run.disabled === false);
  assert.equal(calls.length, 0);
  assert.ok(app.get(node => node.textContent?.includes('目标必须是当前支持的客户端')));
  textarea.value = JSON.stringify({ version: 1, repositories: [
    { url: firstRepo, skills: ['one', 'missing'], targets: ['legacy-client'] },
    { url: secondRepo, skills: ['two'] }
  ], unmanaged: [{ name: 'local' }] });
  const confirmConfig = ['confirm config', ['one、missing → 旧版客户端', 'two → Antigravity']];
  run.click();
  await until(() => run.disabled === false);
  assert.deepEqual(calls, [confirmConfig]);
  approveConfig = true;
  run.click();
  await until(() => completeFirst);
  assert.deepEqual(calls, [confirmConfig, confirmConfig, ['preview', firstRepo]]);
  completeFirst({ catalogId: 'one', skills: [{ name: 'one', path: 'skills/one' }] });
  await until(() => run.disabled === false);
  assert.deepEqual(calls.slice(3), [
    ['confirm repo', 'one'], ['drop', 'one'], ['preview', secondRepo], ['confirm repo', 'two'],
    ['install', secondRepo, ['two'], ['antigravity'], plan], ['drop', 'two']
  ]);
  assert.equal(app.refreshes(), 1);
  assert.match(app.notices[0][0], /1 项已安装，0 项失败，3 项跳过/);
});

test('export handles Electron save result and a cancelled path does not write', async () => {
  const writes = [];
  let destination = { canceled: true, filePath: 'not-saved.json' };
  const app = setup({
    selectSavePath: async () => destination,
    exportSkillsConfig: async () => '{"version":1,"repositories":[]}',
    saveFileDialog: (text, path) => { writes.push([text, path]); return path; }
  });
  app.imports.openSettings();
  const save = app.findButton('导出 JSON 清单');
  save.click();
  await until(() => app.findButton('关闭').disabled === false);
  assert.equal(writes.length, 0);
  destination = { filePath: 'saved.json' };
  save.click();
  await until(() => writes.length);
  assert.deepEqual(writes, [['{"version":1,"repositories":[]}', 'saved.json']]);
});
