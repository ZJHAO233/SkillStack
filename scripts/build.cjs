'use strict';

const fs = require('node:fs');
const { isBuiltin } = require('node:module');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PLUGIN_DIR = path.join(DIST, 'plugin');
const WORKSPACE_OPEN = '<!-- skillstack:workspace -->';
const WORKSPACE_CLOSE = '<!-- /skillstack:workspace -->';

// No globs: a new runtime file requires a reviewed entry. The template and
// fragment are combined into index.html; neither source is copied verbatim.
const RENDERER_FILES = [
  'agent-paths.js',
  'association-ui.css',
  'association-ui.js',
  'download-controls.css',
  'download-controls.js',
  'feedback-ui.css',
  'feedback-ui.js',
  'install-preview-ui.css',
  'install-preview-ui.js',
  'local-import-ui.css',
  'local-import-ui.js',
  'scan-roots-ui.css',
  'scan-roots-ui.js',
  'ui/dialog-detail.css',
  'ui/imports.css',
  'ui/imports.js',
  'ui/skill-docs.css',
  'ui/skill-docs.js',
  'ui/workspace.css',
  'ui/workspace.js',
  'vendor/marked.umd.js',
];
const PRELOAD_FILES = [
  'association.cjs',
  'backup-paths.cjs',
  'backup-retention.cjs',
  'docs.cjs',
  'download.cjs',
  'git-source.cjs',
  'github-directory.cjs',
  'github-tls.cjs',
  'install-preview.cjs',
  'install.cjs',
  'local-import.cjs',
  'preload.js',
  'registry-migration.cjs',
  'release.cjs',
  'scan-roots.cjs',
  'skill-recovery.cjs',
  'skill-update.cjs',
  'vendor/jszip.js',
  'windows-recycle.cjs',
];
const RUNTIME_FILES = Object.freeze([
  ...RENDERER_FILES, ...PRELOAD_FILES,
  'favicon.svg', 'index.html', 'logo.png', 'plugin.json', 'vendor/JSZip-LICENSE.txt', 'vendor/Marked-LICENSE.txt',
].sort());

function requireEntry(entries, file, source) {
  if (!entries.has(file)) throw new Error(`${source}: runtime file is not allowlisted: ${file}`);
}

function readProjectFile(file) {
  let absolute = ROOT;
  const segments = file.split('/');
  for (const [index, segment] of segments.entries()) {
    absolute = path.join(absolute, segment);
    const names = fs.readdirSync(path.dirname(absolute));
    if (!names.includes(segment)) throw new Error(`Missing source (case-sensitive): ${file}`);
    const stat = fs.lstatSync(absolute);
    if (!(index === segments.length - 1 ? stat.isFile() : stat.isDirectory())) {
      throw new Error(`Expected regular file/directory, not a link: ${absolute}`);
    }
  }
  const bytes = fs.readFileSync(absolute);
  // Git may check text files out with CRLF on Windows. Preserve binary files
  // and canonicalize line endings so checkout settings do not change the ZPX.
  return file.endsWith('.png') ? bytes : Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'));
}

function localPath(reference, source) {
  const file = reference.trim().split(/[?#]/, 1)[0];
  if (!/^(?:\.\.?\/)*[\w.-]+(?:\/[\w.-]+)*$/.test(file)) {
    throw new Error(`${source}: expected a relative, file-URL-safe resource path: ${reference}`);
  }
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(source), file));
  if (resolved === '..' || resolved.startsWith('../')) {
    throw new Error(`${source}: resource path escapes the plugin root: ${reference}`);
  }
  return resolved;
}

function validateRenderer(entries, html) {
  const files = new Set();
  const resource = (reference, source) => {
    const resolved = localPath(reference, source);
    requireEntry(entries, resolved, source);
    files.add(resolved);
  };
  const markup = html.replace(/<!--[\s\S]*?-->/g, '');
  if (/<base\b|<script\b[^>]*\btype\s*=\s*['"]?module\b|<link\b[^>]*\brel\s*=\s*['"]?modulepreload\b/i.test(markup)) {
    throw new Error('index.html: use classic scripts with relative paths, not base URLs or modules');
  }
  // These are resource-loading tags in the handwritten entry. Navigation
  // anchors and inline SVG fragments are not fetched by the renderer at load.
  for (const tag of markup.matchAll(/<(?:script|link|img|source|audio|video|iframe)\b[^>]*>/gi)) {
    for (const attr of tag[0].matchAll(/\s(?:href|src|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      resource(attr[1] ?? attr[2] ?? attr[3], 'index.html');
    }
  }
  for (const file of RENDERER_FILES) {
    if (!files.has(file)) throw new Error(`index.html: missing direct reference to ${file}`);
    if (!file.endsWith('.css')) continue;
    const css = entries.get(file).toString().replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)')/gi)) {
      const reference = match.slice(1).find(value => value !== undefined);
      if (reference && !/^(?:#|data:)/i.test(reference)) resource(reference, file);
    }
  }
  if (!files.has('favicon.svg')) throw new Error('index.html: missing reference to favicon.svg');
}

function validatePreload(entries) {
  const remaining = new Set(PRELOAD_FILES);
  const visit = file => {
    if (!remaining.delete(file) || file === 'vendor/jszip.js') return;
    // Vendored JSZip is already an audited UMD bundle with its own require
    // shim; check first-party CommonJS imports without executing the preload.
    for (const match of entries.get(file).toString().matchAll(/(?<![\w$.])require\s*\(\s*(['"])([^'"\r\n]+)\1\s*\)/g)) {
      const name = match[2];
      if (isBuiltin(name) || name === 'electron') continue;
      if (!name.startsWith('./') && !name.startsWith('../')) {
        throw new Error(`${file}: undeclared runtime package: ${name}`);
      }
      const resolved = localPath(name, file);
      requireEntry(entries, resolved, file);
      if (!PRELOAD_FILES.includes(resolved) && resolved !== 'plugin.json') {
        throw new Error(`${file}: invalid preload dependency: ${resolved}`);
      }
      visit(resolved);
    }
  };
  visit('preload.js');
  if (remaining.size) throw new Error(`Unused preload files in allowlist: ${[...remaining].join(', ')}`);
}

function collectRuntime() {
  const entries = new Map(RUNTIME_FILES.map(file => [file, readProjectFile(file)]));
  const manifest = JSON.parse(entries.get('plugin.json'));
  const pkg = JSON.parse(readProjectFile('package.json'));
  if (manifest.name !== pkg.name || manifest.version !== pkg.version || !/^\d+\.\d+\.\d+$/.test(manifest.version)) {
    throw new Error('package.json and plugin.json must have the same name and x.y.z version');
  }
  if (manifest.main !== 'index.html' || manifest.preload !== 'preload.js' || manifest.logo !== 'logo.png'
      || !Array.isArray(manifest.platform) || manifest.platform.join(',') !== 'win32') {
    throw new Error('Unexpected plugin.json main, preload, logo or platform');
  }
  const template = entries.get('index.html').toString();
  const fragment = readProjectFile('ui/workspace.html').toString().trimEnd();
  const start = template.indexOf(WORKSPACE_OPEN);
  const end = template.indexOf(WORKSPACE_CLOSE);
  if (start === -1 || end < start + WORKSPACE_OPEN.length
      || template.lastIndexOf(WORKSPACE_OPEN) !== start || template.lastIndexOf(WORKSPACE_CLOSE) !== end
      || !fragment.trim() || /<!doctype\b|<\/?(?:html|head|body)\b/i.test(fragment)
      || fragment.includes(WORKSPACE_OPEN) || fragment.includes(WORKSPACE_CLOSE)) {
    throw new Error('index.html needs one workspace marker pair and ui/workspace.html must be an HTML fragment');
  }
  const html = template.slice(0, start) + fragment + template.slice(end + WORKSPACE_CLOSE.length);
  if (!html.includes(`<title>${manifest.title}</title>`)) throw new Error('index.html and plugin.json titles differ');
  entries.set('index.html', Buffer.from(html));
  validateRenderer(entries, html);
  validatePreload(entries);
  for (const [file, content] of entries) {
    if (/\.[cm]?js$/.test(file)) new vm.Script(content.toString(), { filename: file });
  }
  return { entries, manifest };
}

function writeRuntime(entries) {
  // Refuse a dirty output tree rather than recursively removing it. Inspect
  // every entry before writing, including nested directories and hardlinks.
  for (const directory of [DIST, PLUGIN_DIR]) {
    const stat = fs.lstatSync(directory, { throwIfNoEntry: false });
    if (stat && !stat.isDirectory()) {
      throw new Error(`Expected output directory, not a link: ${directory}`);
    }
  }
  const directories = new Set();
  for (const file of entries.keys()) {
    for (let dir = path.posix.dirname(file); dir !== '.'; dir = path.posix.dirname(dir)) {
      directories.add(dir);
    }
  }
  const checkOutput = (directory, prefix = '') => {
    for (const name of fs.readdirSync(directory)) {
      const relative = prefix + name;
      const absolute = path.join(directory, name);
      const stat = fs.lstatSync(absolute);
      if (directories.has(relative) && stat.isDirectory()) {
        checkOutput(absolute, `${relative}/`);
      } else if (!entries.has(relative) || !stat.isFile() || stat.nlink !== 1) {
        throw new Error(`Unexpected path in dist/plugin: ${relative}. Move it out of the generated directory and retry.`);
      }
    }
  };
  if (fs.existsSync(PLUGIN_DIR)) checkOutput(PLUGIN_DIR);
  for (const [file, content] of entries) {
    const destination = path.join(PLUGIN_DIR, file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, content);
  }
}

function build() {
  const runtime = collectRuntime();
  writeRuntime(runtime.entries);
  return runtime;
}

if (require.main === module) {
  const { entries } = build();
  process.stdout.write(`Built ${entries.size} runtime files in ${path.relative(ROOT, PLUGIN_DIR)}\n`);
}

module.exports = { build, collectRuntime, DIST, RUNTIME_FILES };
