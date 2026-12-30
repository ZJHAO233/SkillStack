'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const scripts = ['download-controls', 'association-ui', 'local-import-ui', 'scan-roots-ui', 'import-menu']
  .map(name => [name, fs.readFileSync(path.join(__dirname, '..', `${name}.js`), 'utf8')]);

function setup(preloadAPI, { loading = false } = {}) {
  const document = new EventTarget();
  document.documentElement = { dataset: { skillstackWorkspace: '3' } };
  document.readyState = loading ? 'loading' : 'complete';
  class Element extends EventTarget {
    constructor(tag) {
      super();
      this.tagName = tag;
      this.children = [];
      this.dataset = {};
      this.attributes = {};
    }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    removeAttribute(name) { delete this.attributes[name]; if (name === 'value') delete this.value; }
    get isConnected() { return this === document.body || Boolean(this.parent?.isConnected); }
    focus() { if (!this.disabled) document.activeElement = this; }
    append(...nodes) { for (const node of nodes) { node.remove(); this.children.push(node); node.parent = this; } }
    insertBefore(node, sibling) { node.remove(); this.children.splice(this.children.indexOf(sibling), 0, node); node.parent = this; }
    replaceChildren(...nodes) { for (const child of [...this.children]) child.remove(); this.append(...nodes); }
    remove() { if (this.parent) { this.parent.children = this.parent.children.filter(child => child !== this); this.parent = null; } }
    showModal() { this.open = true; }
    close() { this.open = false; this.dispatchEvent(new Event('close')); }
    click() { if (!this.hidden && !this.disabled) { this.dispatchEvent(new Event('click')); return this.onclick?.(); } }
    querySelectorAll(selector) { return this.descendants().filter(node => selector.split(',').includes(node.tagName)); }
    descendants() { return this.children.flatMap(node => [node, ...node.descendants()]); }
    contains(node) { return this === node || this.descendants().includes(node); }
  }
  document.body = new Element('body');
  document.createElement = tag => new Element(tag);
  const opener = new Element('button');
  document.body.append(opener);
  opener.focus();

  const window = new EventTarget();
  const legacyAccesses = [];
  const failures = [];
  window.preloadAPI = preloadAPI;
  window.location = { reload: () => legacyAccesses.push('reload') };
  window.skillStackFeedback = {
    notify(text, options) { failures.push([text, options?.tone]); }
  };
  document.getElementById = id => { legacyAccesses.push(id); return null; };
  document.querySelector = selector => { legacyAccesses.push(selector); return { click: () => legacyAccesses.push('legacy click') }; };
  const MutationObserver = class { observe() { legacyAccesses.push('observer'); } };
  const context = vm.createContext({ document, window, URL, MutationObserver });
  for (const [name, source] of scripts) vm.runInContext(source, context, { filename: `${name}.js` });
  if (loading) {
    document.readyState = 'complete';
    document.dispatchEvent(new Event('DOMContentLoaded'));
  }
  const find = predicate => document.body.descendants().find(predicate);
  const byClass = className => find(node => node.className?.split(' ').includes(className));
  const button = (text, root = document.body) => root.descendants().find(node => node.tagName === 'button' && node.textContent === text);
  const emit = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
  return { window, document, opener, find, byClass, button, legacyAccesses, failures, emit };
}

const tick = () => new Promise(resolve => setImmediate(resolve));

test('3.0 registers public hooks without legacy observers, controls or metadata badges', () => {
  for (const loading of [true, false]) {
    const ui = setup({ pluginMetadata: { title: 'Test', author: 'tester', version: '1' } }, { loading });
    for (const hook of ['openSkillAssociation', 'openSkillScanRoots', 'openLocalSkillImport', 'openSkillDocs', 'openSkillUpdateProgress', 'openSkillUpdateSource']) {
      assert.equal(typeof ui.window[hook], 'function', hook);
    }
    assert.equal(ui.window.__skillImportMenuUI, undefined);
    assert.equal(ui.find(node => node.id === 'plugin-build-version' || node.id === 'skill-nickname'), undefined);
    assert.deepEqual(ui.legacyAccesses, []);
  }
});

test('association hook passes the path, associated state, and id and uses workspace refresh after undo', async () => {
  const undoIds = [];
  const notices = [];
  const skillPath = 'E:\\Skill Libraries\\one';
  const ui = setup({
    async getUndoInfo(id) { assert.equal(id, 'codex:one'); return { previous: true }; },
    async undoSkillUpdate(id) { undoIds.push(id); return { status: 'restored', preservedPath: 'E:\\backup\\one' }; }
  });
  ui.window.skillStackFeedback.notify = (text, options) => notices.push([text, options?.tone]);
  let refreshes = 0;
  ui.window.refreshSkillStack = async () => { refreshes++; throw new Error('网络不可用'); };

  // The release / undo controls must not bleed into a second concurrent association dialog.
  assert.equal(ui.window.openSkillAssociation('', {}), false);
  assert.equal(ui.window.openSkillAssociation(skillPath, { associated: true, skillId: 'codex:one' }), true);
  assert.equal(ui.window.openSkillAssociation('E:\\two'), false);
  assert.equal(ui.find(node => node.textContent === `本地目录：${skillPath}`).tagName, 'p');
  assert.ok(ui.button('取消来源关联'));
  // The undo action is inserted ahead of cancel once preload confirms a backup exists.
  await tick();
  await ui.button('恢复上一版').click();
  await tick();
  assert.deepEqual(undoIds, ['codex:one']);
  assert.equal(refreshes, 1);
  assert.match(notices.at(-1)[0], /更改已保存.*网络不可用/);
  assert.equal(notices.at(-1)[1], 'error');
  assert.equal(ui.byClass('skill-association-dialog'), undefined);
  assert.equal(ui.document.activeElement, ui.opener);
  assert.deepEqual(ui.legacyAccesses, []);
});

test('direct update progress refreshes saved results but preserves a supplied legacy result callback', async () => {
  const ui = setup({});
  let refreshes = 0;
  ui.window.refreshSkillStack = () => { refreshes++; };
  const updated = { status: 'updated' };
  assert.equal(await ui.window.openSkillUpdateProgress('Test', async () => updated), updated);
  assert.equal(refreshes, 1);
  ui.button('关闭', ui.byClass('skill-update-progress-dialog')).click();
  const callbackResults = [];
  await ui.window.openSkillUpdateProgress('Test', async () => updated, result => { callbackResults.push(result); });
  assert.deepEqual(callbackResults, [updated]);
  assert.equal(refreshes, 1);
});

test('local import hook previews a specific kind and refreshes only after confirmed install and close', async () => {
  const calls = [];
  const preview = { tempDir: 'E:\\staging', skills: [{ name: 'Example', path: 'example' }] };
  const ui = setup({
    async chooseLocalImport(kind) { calls.push(['choose', kind]); return preview; },
    getCodexPath: () => 'E:\\codex\\skills',
    async installFromPreview(data, names, targets, repo, progress) {
      calls.push(['install', data, Array.from(names), Array.from(targets), repo]);
      progress({ text: '正在复制' }); return true;
    },
    cancelPreview(dir) { calls.push(['clean', dir]); }
  });
  ui.window.refreshSkillStack = async () => { calls.push(['refresh']); };

  assert.equal(ui.window.openLocalSkillImport('tgz'), false);
  assert.equal(ui.window.openLocalSkillImport('zip'), true);
  assert.equal(ui.window.openLocalSkillImport('folder'), false);
  await tick();
  assert.deepEqual(calls, [['choose', 'zip']]);
  assert.equal(ui.find(node => node.tagName === 'legend' && node.textContent === '安装目录').attributes['data-step'], '03');
  await ui.button('确认导入').click();
  assert.deepEqual(calls, [['choose', 'zip'], ['install', preview, ['Example'], ['E:\\codex\\skills'], ''], ['clean', preview.tempDir]]);
  await ui.button('关闭', ui.byClass('local-skill-dialog')).click();
  assert.deepEqual(calls.at(-1), ['refresh']);
  assert.equal(ui.document.activeElement, ui.opener);
  assert.deepEqual(ui.legacyAccesses, []);
});

test('legacy local import event remains callable on 3.0 and refresh rejection does not reload', async () => {
  const kinds = [];
  const ui = setup({
    async chooseLocalImport(kind) { kinds.push(kind); return { skills: [{ name: 'one' }] }; },
    getCodexPath: () => 'E:\\codex\\skills',
    installFromPreview: async () => true
  });
  ui.window.refreshSkillStack = () => { throw new Error('无法扫描'); };
  ui.emit('local-import-request', { kind: 'folder' });
  await tick();
  assert.deepEqual(kinds, ['folder']);
  await ui.button('确认导入').click();
  await ui.button('关闭', ui.byClass('local-skill-dialog')).click();
  assert.deepEqual(ui.failures, [['导入已完成，但技能列表刷新失败：无法扫描', 'error']]);
  assert.deepEqual(ui.legacyAccesses, []);
});

test('scan-root hook uses the selected directory, refreshes via the public hook and keeps mutation success on refresh error', async () => {
  const roots = [{ id: 'preset', name: 'Default', path: 'E:\\preset', preset: true }];
  const ui = setup({
    listScanRoots: async () => roots,
    chooseScanRoot: async () => 'E:\\workbuddy\\skills',
    async addScanRoot(value) { roots.push({ ...value, id: 'custom' }); },
    async removeScanRoot(id) { roots.splice(roots.findIndex(root => root.id === id), 1); }
  });
  let refreshes = 0;
  ui.window.refreshSkillStack = async () => { if (++refreshes === 2) throw new Error('重读失败'); };
  await ui.window.openSkillScanRoots();
  assert.equal(ui.byClass('scan-roots-dialog').open, true);
  assert.equal(ui.byClass('scan-roots-form').hidden, true);
  assert.equal(ui.byClass('scan-roots-list-view').hidden, false);
  assert.equal(ui.byClass('scan-roots-item').tagName, 'li');
  assert.equal(ui.find(node => node.tagName === 'code').textContent, 'E:\\preset');
  assert.equal(ui.button('移除'), undefined);
  assert.equal(ui.byClass('scan-roots-preset').textContent, '内置预设');
  assert.equal(ui.button('保存目录').hidden, true);
  assert.equal(ui.button('添加目录').parent.parent.tagName, 'footer');
  await ui.window.openSkillScanRoots();
  assert.equal(ui.document.body.descendants().filter(node => node.className === 'scan-roots-dialog').length, 1);
  ui.button('添加目录').click();
  assert.equal(ui.byClass('scan-roots-form').hidden, false);
  assert.equal(ui.byClass('scan-roots-list-view').hidden, true);
  assert.equal(ui.button('保存目录').attributes.form, ui.byClass('scan-roots-form').id);
  assert.equal(ui.button('保存目录').parent.parent.tagName, 'footer');
  ui.button('选择目录').click();
  await tick();
  ui.find(node => node.attributes['aria-label'] === '目录名称（可编辑）').value = '自定义示例';
  ui.find(node => node.tagName === 'form').dispatchEvent(new Event('submit', { cancelable: true }));
  await tick();
  assert.equal(roots[1].path, 'E:\\workbuddy\\skills');
  assert.equal(refreshes, 1);
  assert.equal(ui.byClass('scan-roots-form').hidden, true);
  assert.equal(ui.byClass('scan-roots-list-view').hidden, false);
  ui.button('移除').click();
  await tick();
  assert.equal(roots.length, 1);
  assert.equal(refreshes, 2);
  assert.match(ui.byClass('scan-roots-status').textContent, /已移除.*重读失败/);
  assert.equal(ui.button('移除'), undefined);
  ui.button('关闭', ui.byClass('scan-roots-dialog')).click();
  assert.equal(ui.document.activeElement, ui.opener);
  assert.deepEqual(ui.legacyAccesses, []);
});

test('saving a scan root refreshes the workspace even if reloading the dialog list fails', async () => {
  let saved = false;
  let refreshes = 0;
  const ui = setup({
    listScanRoots: async () => { if (saved) throw new Error('无法再次读取目录'); return []; },
    chooseScanRoot: async () => 'E:\\extra',
    addScanRoot: async () => { saved = true; }
  });
  ui.window.refreshSkillStack = () => { refreshes++; };
  await ui.window.openSkillScanRoots();
  assert.equal(ui.byClass('scan-roots-empty').textContent, '暂无扫描目录。');
  ui.button('添加目录').click();
  ui.button('选择目录').click();
  await tick();
  ui.find(node => node.attributes['aria-label'] === '目录名称（可编辑）').value = '其他技能';
  ui.find(node => node.tagName === 'form').dispatchEvent(new Event('submit', { cancelable: true }));
  await tick();
  assert.equal(refreshes, 1);
  assert.match(ui.byClass('scan-roots-status').textContent, /目录已保存.*无法再次读取目录/);
});

test('preset selection shows its path without adding it and blocks unavailable or already scanned directories', async () => {
  const roots = [];
  const dshPath = 'C:\\Users\\sample\\.dsh\\skills';
  const ui = setup({
    listScanRoots: () => roots,
    listScanRootPresets: () => [
      { id: 'dsh', name: 'DeepSeek Harness', path: dshPath, available: true, configured: roots.length > 0 },
      { id: 'codex', name: 'Codex', path: 'C:\\Users\\sample\\.codex\\skills', available: true, configured: true },
      { id: 'claude', name: 'Claude Code', path: 'C:\\Users\\sample\\.claude\\skills', available: false, configured: false }
    ],
    addScanRoot: data => roots.push({ ...data, id: 'custom' })
  });
  await ui.window.openSkillScanRoots();
  assert.ok(ui.find(node => node.tagName === 'h2' && node.textContent === '管理扫描目录'));
  ui.button('添加目录').click();
  const preset = ui.find(node => node.tagName === 'select');
  const name = ui.find(node => node.attributes['aria-label'] === '目录名称（可编辑）');
  const scanPath = ui.find(node => node.attributes['aria-label'] === '实际扫描目录');
  const select = id => { preset.value = id; preset.dispatchEvent(new Event('change')); };
  const submit = () => ui.find(node => node.tagName === 'form').dispatchEvent(new Event('submit', { cancelable: true }));
  assert.equal(ui.byClass('scan-roots-custom-help'), undefined);
  assert.equal(preset.parent.hidden, false);
  assert.equal(roots.length, 0);
  assert.deepEqual(preset.children.map(option => option.textContent), ['自定义目录', 'DeepSeek Harness', 'Codex（已扫描）', 'Claude Code（目录不可用）']);
  for (const id of ['codex', 'claude']) {
    select(id);
    assert.equal(ui.button('保存目录').disabled, true);
    submit();
  }
  select('dsh');
  assert.equal(name.value, 'DeepSeek Harness');
  assert.equal(scanPath.value, dshPath);
  assert.equal(ui.button('选择目录').hidden, true);
  assert.equal(roots.length, 0);
  submit();
  await tick();
  assert.deepEqual(roots, [{ id: 'custom', name: 'DeepSeek Harness', path: dshPath, presetId: 'dsh' }]);
  assert.equal(ui.byClass('scan-roots-form').hidden, true);
  ui.button('添加目录').click();
  select('dsh');
  assert.equal(ui.button('保存目录').disabled, true);
  select('');
  assert.equal(ui.button('选择目录').hidden, false);
  assert.equal(scanPath.value, '');
  ui.byClass('scan-roots-dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
  assert.equal(ui.byClass('scan-roots-form').hidden, true);
  assert.equal(ui.document.activeElement, ui.button('添加目录'));
});

test('editing an active preset name saves it without removing or adding a second root', async () => {
  const root = { id: 'global-agents', name: '全局 Skill（共享）', path: 'C:\\Users\\sample\\.agents\\skills', preset: true, removable: true };
  const calls = [];
  const ui = setup({
    listScanRoots: () => [root],
    listScanRootPresets: () => [{ ...root, active: true, available: true, configured: true }],
    addScanRoot(data) { calls.push({ ...data }); root.name = data.name; return { ...root, renamed: true }; }
  });
  let refreshes = 0;
  ui.window.refreshSkillStack = () => { refreshes++; };
  await ui.window.openSkillScanRoots();
  ui.button('改名').click();
  const picker = ui.find(node => node.tagName === 'select');
  assert.equal(picker.value, root.id);
  assert.equal(picker.parent.hidden, true);
  const name = ui.find(node => node.attributes['aria-label'] === '目录名称（可编辑）');
  assert.equal(ui.document.activeElement, name);
  assert.equal(name.value, root.name);
  assert.equal(ui.button('保存名称').disabled, true);
  name.value = '团队 Skill';
  name.dispatchEvent(new Event('input'));
  assert.equal(ui.button('保存名称').disabled, false);
  ui.find(node => node.tagName === 'form').dispatchEvent(new Event('submit', { cancelable: true }));
  await tick();
  assert.deepEqual(calls, [{ name: '团队 Skill', path: root.path, presetId: root.id }]);
  assert.equal(refreshes, 1);
  assert.equal(ui.byClass('scan-roots-form').hidden, true);
  assert.equal(ui.document.activeElement, ui.button('改名'));
  assert.ok(ui.find(node => node.tagName === 'strong' && node.textContent === '团队 Skill'));
  assert.match(ui.byClass('scan-roots-status').textContent, /名称已更新/);
});

test('back to settings dismisses the scan dialog before invoking the caller, even while loading', async () => {
  let finishReading;
  const ui = setup({ listScanRoots: () => new Promise(resolve => { finishReading = resolve; }) });
  let returned = false;
  const opening = ui.window.openSkillScanRoots({ onBack() {
    returned = true;
    assert.equal(ui.byClass('scan-roots-dialog'), undefined);
    assert.equal(ui.document.activeElement, ui.opener);
  } });
  assert.equal(ui.button('添加目录').disabled, true);
  ui.button('返回设置').click();
  assert.equal(returned, true);
  finishReading([]);
  await opening;
  assert.equal(ui.byClass('scan-roots-dialog'), undefined);
});

test('3.0 keeps the release picker, explicit whole-source confirmation, measured progress, and cancellation', async () => {
  const choices = [];
  const links = [];
  let stops = 0;
  const ui = setup({
    resolveReleaseChoice(choice) { choices.push({ ...choice }); },
    openUrl(url) { links.push(url); },
    async cancelDownloads() { stops++; ui.emit('skill-download-state', { active: false }); }
  });
  let approved = false;
  ui.window.skillStackFeedback.confirmAction = async () => approved;
  const picker = ui.find(node => node.id === 'release-picker');
  const release = { tag: 'v1', source: true, assets: [{ name: 'example.zip', id: 7, size: 1048576 }] };
  ui.emit('skill-release-choice', { canBrowse: true, releases: [release] });
  assert.equal(picker.open, true);
  assert.deepEqual(picker.children.map(node => node.tagName), ['header', 'div', 'footer']);
  assert.deepEqual(picker.children[1].children.map(group => group.children[0].textContent), [
    '作者上传的 Release ZIP', '按目录选择', '整仓备选：Release 源码快照'
  ]);
  await ui.button('v1 · 整仓源码 ZIP…').click();
  assert.deepEqual(choices, []);
  approved = true;
  await ui.button('v1 · 整仓源码 ZIP…').click();
  assert.deepEqual(choices[0], { type: 'snapshot', tag: 'v1' });
  ui.emit('skill-release-choice', { canBrowse: true, releases: [release] });
  ui.button('v1 · example.zip · 1.0 MB').click();
  assert.deepEqual(choices[1], { type: 'release', assetId: 7 });
  ui.emit('skill-release-choice', { canBrowse: true, releases: [release] });
  ui.button('浏览 Skill 目录').click();
  assert.deepEqual(choices[2], { type: 'directories' });

  ui.emit('skill-release-choice', { canBrowse: true, releases: [], error: '限流', limitedReleasesPage: 'https://github.com/owner/repo/releases' });
  assert.equal(ui.button('浏览 Skill 目录'), undefined);
  ui.button('打开 GitHub Releases').click();
  assert.deepEqual(links, ['https://github.com/owner/repo/releases']);
  const cancel = new Event('cancel', { cancelable: true });
  picker.oncancel(cancel);
  assert.equal(cancel.defaultPrevented, true);
  assert.deepEqual(choices[3], { type: 'cancel' });

  const panel = ui.find(node => node.id === 'skill-task-progress');
  ui.emit('skill-task-progress', { stage: 'download', current: 5, total: 10 });
  assert.equal(panel.hidden, false);
  assert.equal(panel.children[1].value, 5);
  ui.emit('skill-download-state', { active: true });
  await ui.button('取消下载').click();
  assert.equal(stops, 1);
  assert.equal(ui.button('取消下载').hidden, true);
  ui.emit('skill-task-progress', { stage: 'download', state: 'done' });
  assert.equal(panel.hidden, true);
  assert.deepEqual(ui.legacyAccesses, []);
});

test('docs can open directly for a local path and the legacy event keeps its safe GitHub link', async () => {
  const paths = [];
  const links = [];
  const ui = setup({
    async readSkillDocs(localPath) { paths.push(localPath); return [{ name: 'SKILL.md', text: '# Example' }]; },
    openUrl(url) { links.push(url); }
  });
  await ui.window.openSkillDocs('E:\\one');
  const docs = ui.find(node => node.id === 'skill-docs');
  assert.equal(docs.open, true);
  assert.equal(docs.attributes['aria-labelledby'], 'skill-docs-title');
  const footer = ui.byClass('ss-doc-dialog-actions');
  assert.equal(ui.button('关闭', footer).type, 'button');
  assert.equal(docs.querySelectorAll('pre')[0].textContent, '# Example');
  ui.emit('skill-open-docs', { path: 'E:\\one', source: 'https://github.com/owner/one.git/tree/main' });
  assert.deepEqual(paths, ['E:\\one']);
  assert.deepEqual(links, ['https://github.com/owner/one']);
  ui.button('关闭', footer).click();
  assert.equal(docs.open, false);
});
