'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'ui', 'workspace.js'), 'utf8');
const marked = fs.readFileSync(path.join(root, 'vendor', 'marked.umd.js'), 'utf8');
const docsSource = fs.readFileSync(path.join(root, 'ui', 'skill-docs.js'), 'utf8');
const ids = ['workspace', 'top', 'top-actions', 'theme', 'import', 'layout', 'nav', 'nav-toggle', 'filters', 'settings', 'main', 'title', 'toolbar', 'query', 'refresh', 'list-head', 'all', 'count', 'select', 'browse-summary', 'selection-summary', 'selection-actions', 'selection-count', 'batch-update', 'batch-distribute', 'batch-remove', 'list', 'shade', 'detail', 'detail-close', 'detail-title', 'detail-body', 'status'];

class Node extends EventTarget {
  constructor(tag = 'div', text = '') {
    super();
    this.tagName = tag.toUpperCase(); this._textContent = text; this.children = []; this.parentElement = null;
    this.dataset = {}; this.attributes = {}; this.style = {}; this.hidden = false; this.disabled = false; this.tabIndex = 0;
    this.className = ''; this.id = ''; this.value = ''; this.checked = false; this.indeterminate = false;
    const toggle = (name, enabled) => { const classes = new Set(this.className.split(/\s+/).filter(Boolean)); if (enabled) classes.add(name); else classes.delete(name); this.className = [...classes].join(' '); };
    this.classList = { toggle, add: name => toggle(name, true) };
  }
  get parent() { return this.parentElement; }
  get textContent() { return this._textContent + this.children.map(child => child.textContent).join(''); }
  set textContent(value) { this._textContent = String(value); }
  setAttribute(name, value) { this.attributes[name] = String(value); if (name === 'id') this.id = String(value); if (name === 'class') this.className = String(value); }
  getAttribute(name) { return this.attributes[name]; }
  removeAttribute(name) { delete this.attributes[name]; }
  append(...nodes) { for (const node of nodes) { if (!node) continue; if (node.parentElement) node.remove(); this.children.push(node); node.parentElement = this; } }
  insertBefore(node, sibling) { if (node.parentElement) node.remove(); const index = this.children.indexOf(sibling); this.children.splice(index < 0 ? this.children.length : index, 0, node); node.parentElement = this; }
  replaceChildren(...nodes) { for (const child of [...this.children]) child.parentElement = null; this.children = []; this.append(...nodes); }
  remove() { if (!this.parentElement) return; this.parentElement.children = this.parentElement.children.filter(child => child !== this); this.parentElement = null; }
  contains(node) { return this === node || this.children.some(child => child.contains(node)); }
  focus() {
    const document = this.ownerDocument;
    if (document.activeElement === this) return;
    document.activeElement = this;
    document.dispatchEvent(Object.defineProperty(new Event('focusin'), 'target', { value: this }));
  }
  select() { this.focus(); }
  click() { if (!this.hidden && !this.disabled) this.dispatchEvent(new Event('click')); }
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatchEvent(new Event('close')); }
  get isConnected() { return Boolean(this.ownerDocument?.body?.contains(this)); }
  getClientRects() { return this.hidden ? [] : [{}]; }
  getBoundingClientRect() { return this.bounds || { left: 10, top: 50, right: 80, bottom: 84, width: 70, height: 34 }; }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  querySelectorAll(selector) {
    const all = this.children.flatMap(child => [child, ...child.querySelectorAll(selector)]);
    return all.filter(node => matches(node, selector));
  }
}
function matches(node, selector) {
  return selector.split(',').some(part => {
    part = part.trim();
    if (part === '*') return node.tagName !== '#TEXT';
    if (part === '[data-filter]') return node.dataset.filter !== undefined;
    if (part === '[data-group]') return node.dataset.group !== undefined;
    if (part === '[tabindex="0"]') return node.tabIndex === 0;
    if (part === 'button:not([disabled])') return node.tagName === 'BUTTON' && !node.disabled;
    if (part === 'dialog[open]') return node.tagName === 'DIALOG' && node.open;
    if (part.startsWith('.')) return node.className.split(/\s+/).includes(part.slice(1));
    return node.tagName.toLowerCase() === part.toLowerCase();
  });
}

function setup(files, { legacyClipboard = false } = {}) {
  const document = new EventTarget();
  document.activeElement = null;
  document.documentElement = new Node('html'); document.documentElement.dataset = {};
  document.body = new Node('body'); document.body.ownerDocument = document;
  const byId = new Map();
  document.createElement = tag => { const node = new Node(tag); node.ownerDocument = document; return node; };
  document.createElementNS = (ns, tag) => document.createElement(tag);
  document.createTextNode = text => new Node('#text', String(text));
  document.getElementById = id => byId.get(id) || document.body.querySelectorAll('*').find(node => node.id === id) || null;
  document.querySelector = selector => document.body.querySelector(selector);
  document.querySelectorAll = selector => document.body.querySelectorAll(selector);
  for (const id of ids) {
    const node = document.createElement(id === 'list' ? 'ul' : id === 'detail' ? 'aside' : id === 'query' ? 'input' : id === 'workspace' ? 'div' : 'div');
    node.id = `ss-${id}`; byId.set(id, node); byId.set(`ss-${id}`, node); document.body.append(node);
  }
  byId.get('toolbar').parentElement = byId.get('main');
  byId.get('detail').hidden = true;
  Object.assign(byId.get('detail'), { bounds: { left: 0, top: 0 }, clientLeft: 1, clientTop: 1, clientWidth: 380, clientHeight: 400 });
  const listeners = new Map();
  const add = document.addEventListener.bind(document);
  document.addEventListener = (name, listener) => { listeners.set(name, listener); add(name, listener); };
  const media = () => ({ matches: false, addEventListener() {}, addListener() {} });
  const storage = new Map();
  const records = [
    { id: 'codex:alpha', name: 'Alpha', description: 'shared docs', localPath: 'C:\\Codex\\Alpha', agent: 'codex', sourceUrl: 'https://github.com/acme/tools', sourcePath: 'skills/alpha', gitSource: { gitUrl: 'https://github.com/acme/tools', ref: 'main', kind: 'branch', path: 'skills/alpha' } },
    { id: 'shared:alpha', name: 'Alpha', description: 'shared docs', localPath: 'C:\\Shared\\Alpha', agent: 'shared', sourceUrl: 'https://github.com/acme/tools', sourcePath: 'skills/alpha' },
    { id: 'codex:beta', name: 'Beta', description: 'search target', localPath: 'C:\\Codex\\Beta', agent: 'codex' },
    { id: 'shared:gamma', name: 'Gamma', description: 'custom library', localPath: 'C:\\Shared\\Gamma', agent: 'shared' }
  ];
  const calls = [];
  if (legacyClipboard) document.execCommand = command => {
    assert.equal(command, 'copy');
    const event = new Event('copy', { cancelable: true });
    event.clipboardData = { setData: (type, value) => calls.push([type, value]) };
    document.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const api = {
    async refreshRegistry() { return records; },
    getSupportedAgents() { return [{ id: 'codex', name: 'Codex', absolutePaths: ['C:\\Codex'] }, { id: 'shared', name: '共享目录', absolutePaths: ['C:\\Shared'], path: 'C:\\Shared' }]; },
    async readSkillDocs(localPath) { calls.push(['docs', localPath]); return files || [{ name: 'SKILL.md', text: `# ${localPath}` }]; },
    openLocalPath(localPath) { calls.push(['open', localPath]); },
    openUrl(url) { calls.push(['url', url]); },
    async batchUpdateSkills(ids) { calls.push(['batch-update', [...ids]]); return { success: [], skipped: [], failed: [] }; },
    async batchDeleteSkills(ids) { calls.push(['batch-remove', [...ids]]); return { success: [], skipped: [], failed: [] }; }
  };
  const association = [];
  const window = Object.assign(new EventTarget(), { preloadAPI: api, skillStackFeedback: { notify() {}, error(title, error) { calls.push(['error', title, error]); }, batchResult() {}, async confirmRemoval(items) { calls.push(['confirm-removal', Array.from(items, item => item.id)]); return false; } }, createSkillStackImports() { return { openImport() {}, openSettings() {} }; }, openSkillAssociation(path, options) { association.push([path, options]); } });
  const library = vm.createContext({}); vm.runInContext(marked, library);
  window.marked = library.marked;
  const navigator = legacyClipboard ? {} : { clipboard: { async writeText(text) { calls.push(['clipboard', text]); } } };
  const context = { document, window, navigator, localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) }, matchMedia: media, URL, Intl, Event, EventTarget, setTimeout, clearTimeout, queueMicrotask, console };
  vm.runInNewContext(docsSource, context, { filename: 'ui/skill-docs.js' });
  vm.runInNewContext(source, context, { filename: 'ui/workspace.js' });
  return { document, window, byId: id => byId.get(id) || null, calls, association, tick: () => new Promise(resolve => setImmediate(resolve)) };
}

test('3.0 workspace boots, groups scope, searches, opens docs, and supports association in custom directories', async () => {
  const ui = setup();
  await ui.window.refreshSkillStack();
  for (let i = 0; i < 2; i++) await ui.tick();
  assert.equal(ui.byId('list').children.length, 3, 'Alpha is grouped into one browse card');
  const alpha = ui.byId('list').children.find(card => card.textContent.includes('Alpha'));
  assert.match(alpha.textContent, /2 个客户端/);

  const query = ui.byId('query'); query.value = 'Beta'; query.dispatchEvent(new Event('input'));
  assert.equal(ui.byId('list').children.length, 1);
  assert.match(ui.byId('list').children[0].textContent, /Beta/);

  query.value = ''; query.dispatchEvent(new Event('input'));
  const beta = ui.byId('list').children.find(card => card.textContent.includes('Beta'));
  beta.querySelector('button').click();
  assert.equal(ui.byId('detail').hidden, false);
  const docs = ui.byId('detail-body').querySelectorAll('button').find(button => button.textContent === '文档');
  docs.click(); await ui.tick(); await ui.tick();
  assert.equal(ui.byId('detail-body').querySelector('article').querySelector('h1').textContent, 'C:\\Codex\\Beta');

  const close = ui.byId('detail-close'); close.click();
  const gamma = ui.byId('list').children.find(card => card.textContent.includes('Gamma'));
  gamma.querySelector('button').click();
  const associate = ui.byId('detail-body').querySelectorAll('button').find(button => button.textContent === '关联来源');
  assert.ok(associate);
  associate.click();
  assert.equal(ui.association[0][0], 'C:\\Shared\\Gamma');
  assert.equal(ui.association[0][1].skillId, 'shared:gamma');
});

test('docs render Markdown safely and preserve exact copy, metadata, and per-file source', async () => {
  const raw = '\uFEFF---\r\nname: 测试\r\n---\r\n# Skill &amp; 示例\r\n\r\n- **用法**\r\n- [x] 检查\r\n\r\n> 提示\r\n\r\n| A | B |\r\n|---|---:|\r\n| `example` | 1 |\r\n\r\n```sh\r\necho "<&>"\r\n```\r\n\r\n<script>bad()</script>\r\n\r\nText <img src="https://never.example/1" onerror="bad()"> ![远程图片](https://never.example/2) ![本机图片](./pic.svg).\r\n\r\n[安全链接](https://safe.example/docs?a=1&amp;b=2) [JS](javascript:alert) [本机](file:///C:/a) [相对](../a) [冒名](https://known.example@other.example/) [协议相对](//other.example/) [转义脚本](javascript&#58;alert)';
  const ui = setup([{ name: 'SKILL.md', text: raw }, { name: 'README.txt', text: '# keep literal' }, { name: 'README.md', text: 'x'.repeat(129 * 1024) }]);
  await ui.window.refreshSkillStack();
  ui.byId('list').children[0].querySelector('button').click();
  const pane = ui.byId('detail-body');
  const btn = label => pane.querySelectorAll('button').find(node => node.textContent === label);
  btn('文档').click(); await ui.tick();
  assert.equal(btn('预览').getAttribute('aria-pressed'), 'true');
  assert.equal(pane.querySelector('h1').textContent, 'Skill & 示例');
  assert.equal(pane.querySelector('details').open, undefined, 'metadata is collapsed by default');
  assert.equal(pane.querySelector('details').querySelector('pre').textContent, 'name: 测试\r\n');
  assert.equal(pane.querySelector('ul').querySelectorAll('li').length, 2);
  assert.equal(pane.querySelector('input').checked, true);
  assert.equal(pane.querySelector('input').disabled, true);
  assert.equal(pane.querySelector('blockquote').textContent, '提示');
  assert.equal(pane.querySelector('table').querySelector('code').textContent, 'example');
  assert.equal(pane.querySelector('table').querySelectorAll('td')[1].style.textAlign, 'right');
  assert.equal(pane.querySelectorAll('.ss-doc-code').at(-1).textContent, 'echo "<&>"');
  assert.equal(pane.querySelector('script'), null);
  assert.equal(pane.querySelector('img'), null);
  assert.match(pane.querySelector('.ss-doc-html').textContent, /<script>bad\(\)<\/script>/);
  assert.match(pane.textContent, /图片未加载：远程图片/);
  assert.equal(pane.querySelectorAll('.ss-doc-link').length, 1);
  btn('安全链接').click();
  assert.deepEqual(ui.calls.at(-1), ['url', 'https://safe.example/docs?a=1&b=2']);
  btn('复制源码').click(); await ui.tick();
  assert.deepEqual(ui.calls.at(-1), ['clipboard', raw]);
  assert.match(pane.textContent, /已复制源码/);
  btn('源码').click();
  assert.equal(pane.querySelector('.ss-doc-source').textContent, raw);
  assert.equal(pane.querySelector('article'), null);
  btn('README.txt').click(); btn('预览').click();
  assert.equal(pane.querySelector('.ss-doc-source').textContent, '# keep literal');
  btn('README.md').click();
  assert.match(pane.textContent, /文档较长/);
  btn('源码').click();
  assert.equal(pane.querySelector('.ss-doc-source').textContent.length, 129 * 1024);
});

test('legacy clipboard forwards original line endings and leaves no selection or handler behind', async () => {
  const raw = '\uFEFF# Example\r\n\r\n正文\r\n';
  const ui = setup(null, { legacyClipboard: true });
  const node = ui.document.createElement('div'); ui.document.body.append(node);
  ui.window.skillStackDocs.mount(node, [{ name: 'SKILL.md', text: raw }]);
  const copy = node.querySelectorAll('button').find(button => button.textContent === '复制源码');
  copy.focus(); copy.click(); await ui.tick();
  assert.deepEqual(ui.calls.at(-1), ['text/plain', raw]);
  assert.equal(ui.document.activeElement, copy);
  assert.equal(ui.document.querySelector('textarea'), null);
  const count = ui.calls.length;
  ui.document.dispatchEvent(new Event('copy'));
  assert.equal(ui.calls.length, count);
});

test('batch mode selects using the whole card and exposes direct actions for writable visible positions', async () => {
  const ui = setup(); await ui.window.refreshSkillStack();
  const get = ui.byId;
  const card = name => get('list').children.find(item => item.textContent.includes(name)).querySelector('button');
  assert.equal(get('selection-actions').hidden, true);
  get('select').click();
  assert.equal(get('selection-actions').hidden, false);
  assert.equal(get('batch-update').disabled, true);
  assert.notEqual(card('Gamma').disabled, true);
  card('Alpha').click();
  assert.equal(get('detail').hidden, true);
  assert.equal(card('Alpha').getAttribute('aria-pressed'), 'true');
  assert.equal(get('selection-count').textContent, '已选 2 个位置', 'both Alpha copies are selected');
  assert.equal(get('all').indeterminate, true);
  assert.equal(get('batch-update').disabled, false);
  get('batch-update').click(); await ui.tick();
  assert.deepEqual(ui.calls, [['batch-update', ['codex:alpha', 'shared:alpha']]], 'the backend reports any unconfirmed source as skipped');

  const query = get('query'); query.value = 'Beta'; query.dispatchEvent(new Event('input'));
  assert.equal(get('selection-count').textContent, '已选 0 个位置');
  const all = get('all'); all.checked = true; all.dispatchEvent(new Event('change'));
  assert.equal(get('selection-count').textContent, '已选 1 个位置');
  assert.equal(card('Beta').getAttribute('aria-pressed'), 'true');
  assert.equal(get('batch-update').disabled, true, 'unassociated positions cannot start batch update');
  assert.equal(get('batch-distribute').disabled, false);
  get('batch-remove').click(); await ui.tick();
  assert.deepEqual(ui.calls.at(-1), ['confirm-removal', ['codex:beta']]);
  ui.window.skillStackFeedback.confirmRemoval = async () => true;
  get('batch-remove').click(); await ui.tick();
  assert.deepEqual(ui.calls.at(-1), ['batch-remove', ['codex:beta']]);

  get('select').click();
  assert.equal(get('selection-actions').hidden, true);
  card('Beta').click();
  assert.equal(get('detail').hidden, false);
});

test('detail segments and collapsed filters remain accessible', async () => {
  const ui = setup(); await ui.window.refreshSkillStack();
  const get = ui.byId;
  get('nav-toggle').click();
  assert.equal(get('layout').dataset.left, 'rail');
  for (const [id, label, glyph] of [['unlinked', '未关联', 'unlink'], ['linked', '已关联', 'link']]) {
    const filter = get('filters').querySelectorAll('[data-filter]').find(button => button.dataset.filter === id);
    assert.equal(filter.getAttribute('aria-label'), label);
    assert.equal(filter.querySelector('use').getAttribute('href'), `#ss-icon-${glyph}`);
  }
  assert.ok(!get('filters').querySelectorAll('[data-filter]').some(button => button.dataset.filter === 'readonly'));
  const openCard = name => get('list').children.find(item => item.textContent.includes(name)).querySelector('button').click();
  openCard('Beta');
  const tabList = () => get('detail-body').querySelector('.ss-detail-tabs').children;
  assert.equal(tabList()[0].getAttribute('aria-selected'), 'true');
  const arrow = Object.assign(new Event('keydown', { cancelable: true }), { key: 'ArrowRight' });
  tabList()[0].dispatchEvent(arrow);
  assert.equal(arrow.defaultPrevented, true);
  assert.equal(tabList()[1].getAttribute('aria-selected'), 'true');
  assert.equal(tabList()[2].tabIndex, -1);
});

test('detail More opens an anchored nonmodal action menu with keyboard and focus dismissal', async () => {
  const ui = setup(); await ui.window.refreshSkillStack();
  const get = ui.byId;
  const card = get('list').children.find(item => item.textContent.includes('Beta')).querySelector('button');
  card.click();
  const more = ui.document.getElementById('ss-more');
  const menu = ui.document.getElementById(more.getAttribute('aria-controls'));
  const items = menu.querySelectorAll('button');
  const key = (target, value, shiftKey = false) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key: value, shiftKey });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const clickOutside = target => ui.document.dispatchEvent(Object.defineProperty(new Event('click'), 'target', { value: target }));
  assert.equal(more.textContent, '更多');
  assert.equal(more.getAttribute('aria-haspopup'), 'menu');
  assert.equal(more.getAttribute('aria-expanded'), 'false');
  assert.equal(menu.hidden, true);
  assert.equal(menu.getAttribute('role'), 'menu');
  assert.equal(menu.getAttribute('aria-labelledby'), more.id);
  assert.equal(menu.parentElement, more.parentElement, 'menu is mounted alongside its trigger');
  assert.deepEqual(items.map(item => item.textContent), ['编辑昵称', '分发', '来源与备份', '卸载']);
  assert.ok(items.every(item => item.getAttribute('role') === 'menuitem' && item.tabIndex === -1));
  more.click();
  assert.equal(menu.hidden, false);
  assert.equal(more.getAttribute('aria-expanded'), 'true');
  assert.equal(ui.document.querySelector('dialog[open]'), null);
  assert.equal(ui.document.activeElement, items[0]);
  assert.equal(key(menu, 'ArrowUp'), true);
  assert.equal(ui.document.activeElement, items.at(-1));
  assert.equal(key(menu, 'ArrowDown'), true);
  assert.equal(ui.document.activeElement, items[0]);
  assert.equal(key(menu, 'End'), true);
  assert.equal(ui.document.activeElement, items.at(-1));
  assert.equal(key(menu, 'Home'), true);
  assert.equal(ui.document.activeElement, items[0]);
  assert.equal(key(ui.document, 'Escape'), true);
  assert.equal(menu.hidden, true);
  assert.equal(get('detail').hidden, false, 'first Escape dismisses only the menu');
  assert.equal(ui.document.activeElement, more);
  assert.equal(key(more, 'ArrowUp'), true);
  assert.equal(ui.document.activeElement, items.at(-1));
  assert.equal(key(ui.document, 'Tab'), false, 'Tab leaves sequential navigation to the browser');
  assert.equal(menu.hidden, true);
  assert.equal(ui.document.activeElement, more);
  more.click(); more.click();
  assert.equal(menu.hidden, true, 'trigger toggles the menu');
  key(more, 'ArrowDown');
  clickOutside(get('detail-body'));
  assert.equal(menu.hidden, true);
  assert.equal(ui.document.activeElement, more, 'outside click restores focus when it would otherwise be lost');
  more.click(); get('detail-close').focus();
  assert.equal(menu.hidden, true);
  assert.equal(ui.document.activeElement, get('detail-close'), 'focus moving outside stays at the new target');
  more.click();
  const remove = items.at(-1);
  assert.equal(remove.dataset.tone, 'danger');
  remove.click(); await ui.tick();
  assert.deepEqual(ui.calls.at(-1), ['confirm-removal', ['codex:beta']]);
  assert.equal(menu.hidden, true);
  assert.equal(ui.document.activeElement, more);
  more.click(); items[0].click();
  const editor = ui.document.querySelector('dialog[open]');
  assert.equal(editor.getAttribute('aria-label'), 'Skill 昵称');
  assert.equal(menu.hidden, true);
  editor.querySelector('button').click();
  assert.equal(ui.document.activeElement, more, 'closing a real action dialog returns to More');
  more.click();
  await ui.window.refreshSkillStack();
  assert.equal(menu.isConnected, false);
  assert.equal(ui.document.activeElement, ui.document.getElementById('ss-more'));
  assert.equal(key(ui.document, 'Escape'), true);
  assert.equal(get('detail').hidden, true);
  assert.equal(ui.document.activeElement.dataset.group, card.dataset.group);
});

test('detail More fits to its drawer and flips above the trigger when space runs out', async () => {
  const ui = setup(); await ui.window.refreshSkillStack();
  ui.byId('list').children[0].querySelector('button').click();
  const more = ui.document.getElementById('ss-more');
  const menu = ui.document.getElementById('ss-more-menu');
  menu.bounds = { width: 146, height: 165 };
  more.click();
  assert.equal(menu.style.top, '39px');
  assert.equal(menu.style.left, '-5px', 'clamps to the interior even if the trigger is near the left edge');
  more.bounds = { left: 200, top: 350, right: 270, bottom: 384, height: 34 };
  ui.window.dispatchEvent(new Event('resize'));
  assert.equal(menu.style.top, 'auto');
  assert.equal(menu.style.bottom, '39px');
  assert.equal(menu.style.left, '-76px', 'right-aligns with the trigger when space allows');
  assert.ok(menu.querySelectorAll('button').some(item => item.textContent === '打开仓库'));
  more.bounds = { left: 200, top: -52, right: 270, bottom: -18, height: 34 };
  ui.byId('detail').dispatchEvent(new Event('scroll'));
  assert.equal(menu.hidden, true, 'moving the trigger out of the scrollport dismisses its menu');
  assert.equal(ui.document.activeElement, ui.byId('detail'));
});

test('distribution lists custom and shared clients and requires selecting and confirming targets', async () => {
  const ui = setup();
  const target = { id: 'custom', name: 'Custom', absolutePaths: ['C:\\Custom'] };
  const getAgents = ui.window.preloadAPI.getSupportedAgents;
  ui.window.preloadAPI.getSupportedAgents = () => [...getAgents(), target];
  ui.window.preloadAPI.distributeSkill = async (id, [agent]) => ui.calls.push(['distribute', id, agent]);
  let allowDistribution = false;
  ui.window.skillStackFeedback.confirmAction = async ({ details }) => {
    ui.calls.push(['review', Array.from(details, ({ label, value }) => [label, value])]);
    return allowDistribution;
  };
  await ui.window.refreshSkillStack();
  ui.byId('select').click();
  ui.byId('list').children.find(card => card.textContent.includes('Beta')).querySelector('button').click();
  function openDistribution() {
    ui.byId('batch-distribute').click();
    const dialog = ui.document.querySelector('dialog[open]');
    assert.ok(dialog.className.includes('ss-distribute-dialog'));
    const list = dialog.querySelector('.ss-target-list');
    assert.equal(list.getAttribute('aria-labelledby'), dialog.querySelector('.ss-target-heading').id);
    const rows = new Map(list.children.map(row => [row.querySelector('strong').textContent, row]));
    assert.deepEqual(new Set(rows.keys()), new Set(['共享目录', 'Codex', 'Custom']));
    const count = dialog.querySelector('.ss-target-count');
    const confirm = dialog.querySelectorAll('button').find(button => button.textContent === '核对目标');
    function select(value) {
      const checkbox = rows.get('Custom').querySelector('input');
      checkbox.checked = value;
      checkbox.dispatchEvent(new Event('change'));
    }
    return { count, confirm, select };
  }
  let distribution = openDistribution();
  assert.equal(distribution.count.textContent, '已选 0 个目标');
  assert.equal(distribution.confirm.disabled, true);
  distribution.select(true);
  assert.equal(distribution.count.textContent, '已选 1 个目标');
  assert.equal(distribution.confirm.disabled, false);
  distribution.select(false);
  assert.equal(distribution.confirm.disabled, true);
  distribution.select(true);
  distribution.confirm.click(); await ui.tick();
  assert.deepEqual(ui.calls, [['review', [['Custom', 'C:\\Custom']]]]);

  allowDistribution = true;
  distribution = openDistribution();
  distribution.select(true);
  distribution.confirm.click(); await ui.tick();
  assert.deepEqual(ui.calls.at(-1), ['distribute', 'codex:beta', 'custom']);
});
