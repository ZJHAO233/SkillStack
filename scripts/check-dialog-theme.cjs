'use strict';

// Optional real-browser check. No ZTools data or network is used.
// Usage: node scripts/check-dialog-theme.cjs [path-to-Edge-or-Chromium]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { entries } = require('./build.cjs').collectRuntime();

const browser = process.argv[2] || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'skillstack-dialog-theme-'));
try {
  const links = entries.get('index.html').toString().match(/<link[^>]*rel="stylesheet"[^>]*>/g);
  assert.ok(links?.length, 'runtime stylesheets');
  for (const link of links) {
    const file = link.match(/href="\.\/([^"]+)"/)[1];
    const destination = path.join(temp, file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, entries.get(file));
  }
  const page = path.join(temp, 'theme.html');
  fs.writeFileSync(page, `<!doctype html><html lang="zh-CN" data-skillstack-workspace="3"><head><meta charset="utf-8">${links.join('\n')}</head><body>
    <dialog class="scan-roots-dialog"><h2>扫描目录</h2><label>名称 <input></label></dialog>
    <dialog id="release-picker"><h2>选择版本</h2></dialog>
    <dialog class="local-skill-dialog"><h2>本地导入</h2></dialog>
    <dialog class="skill-association-dialog"><h2>检查更新</h2></dialog>
    <dialog class="ss-feedback-dialog"><h2>请确认</h2></dialog>
    <dialog class="ss-dialog ss-import-dialog"><h2>导入</h2></dialog>
    <dialog id="skill-docs"><h2>文档</h2></dialog>
    <output id="results"></output>
    <script>
      const results = {};
      const check = (theme, name = theme) => {
        document.documentElement.dataset.theme = theme;
        document.body.classList.toggle('theme-dark', theme === 'dark');
        results[name] = [...document.querySelectorAll('dialog')].map(dialog => {
          dialog.showModal();
          const shell = getComputedStyle(dialog);
          const heading = getComputedStyle(dialog.querySelector('h2'));
          const data = [shell.backgroundColor, shell.color, heading.color, shell.colorScheme];
          dialog.close();
          return data;
        });
      };
      check('light');
      check('dark');
      check('light', 'switchedBack');
      document.querySelector('#results').textContent = JSON.stringify(results);
    </script></body></html>`);
  const result = spawnSync(browser, ['--headless', '--disable-gpu', '--disable-background-networking', '--no-first-run', '--no-default-browser-check', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND', `--user-data-dir=${path.join(temp, 'profile')}`, '--dump-dom', pathToFileURL(page).href], { encoding: 'utf8', timeout: 25_000, windowsHide: true });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr);
  const serialized = result.stdout.match(/<output id="results">([^<]+)<\/output>/)?.[1];
  assert.ok(serialized, 'no computed style results from Chromium');
  const results = JSON.parse(serialized);
  const labels = ['扫描目录', 'Release picker', '本地导入', '来源与更新', '操作确认', '导入', '文档'];
  for (const [key, dark] of [['dark', true], ['light', false], ['switchedBack', false]]) {
    const surface = dark ? 'rgb(28, 32, 45)' : 'rgb(255, 255, 255)';
    const ink = dark ? 'rgb(238, 240, 250)' : 'rgb(23, 28, 43)';
    assert.equal(results[key].length, labels.length);
    results[key].forEach((value, i) => assert.deepEqual(value, [surface, ink, ink, dark ? 'dark' : 'light'], `${key}: ${labels[i]}`));
  }
  console.log('7 dialog surfaces, foregrounds and headings matched light, dark, and switched-back palettes.');
} finally {
  fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
