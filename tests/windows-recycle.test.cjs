'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { withWindowsRecycleFallback } = require('../windows-recycle.cjs');

const target = String.raw`E:\skills\a & b [中文]'`;
const creationError = new Error('Failed to create FileOperation instance');
const itemId = [1n, 2n, 3n, 4n];

function fixture({ cause = creationError, identity = () => itemId, fail, platform = 'win32' } = {}) {
  const calls = [];
  const native = async filename => {
    calls.push(['electron', filename]);
    if (cause) throw cause;
  };
  const trash = withWindowsRecycleFallback(native, {
    platform,
    identify: filename => { calls.push(['identify', filename]); return identity(); },
    recycle: async (filename, id) => {
      calls.push(['fallback', filename, id]);
      if (fail) throw fail;
    }
  });
  return { calls, trash, native };
}

test('Windows retries only Electron FileOperation initialization failure with an unchanged directory and parent', async () => {
  for (const cause of [creationError, new Error(`${creationError.message}.`)]) {
    const { trash, calls } = fixture({ cause });
    await trash(target, () => { calls.push(['verify']); });
    assert.deepEqual(calls, [['identify', target], ['electron', target], ['verify'], ['identify', target], ['fallback', target, itemId]]);
  }
});

test('revalidation can veto Windows fallback without touching the target or attempting trash again', async () => {
  const { trash, calls } = fixture();
  const changed = new Error('Registry, alias or tree changed');
  await assert.rejects(trash(target, async () => { throw changed; }), error => error === changed);
  assert.deepEqual(calls, [['identify', target], ['electron', target]]);
});

test('normal Electron results and arbitrary/ambiguous errors are never dispatched to the helper', async () => {
  const success = fixture({ cause: null });
  await success.trash(target);
  assert.deepEqual(success.calls, [['identify', target], ['electron', target]]);
  for (const cause of [new Error('File operation did not finish'),
    new Error(`operation failed after moving item: ${creationError.message}`),
    new Error(`${creationError.message}; item already moved`), new Error('Access denied'), 'Failed to create FileOperation instance']) {
    const { trash, calls } = fixture({ cause });
    await assert.rejects(trash(target), error => error === cause);
    assert.deepEqual(calls, [['identify', target], ['electron', target]]);
  }
});

test('Windows fallback rejects missing or replaced target and parent identities', async () => {
  for (const replacement of [() => { throw Error('ENOENT'); }, () => [1n, 99n, 3n, 4n], () => [1n, 2n, 3n, 99n]]) {
    let checks = 0;
    const { trash, calls } = fixture({ identity: () => checks++ ? replacement() : itemId });
    await assert.rejects(trash(target), error => error.cause === creationError);
    assert.deepEqual(calls, [['identify', target], ['electron', target], ['identify', target]]);
  }
});

test('non-Windows, unavailable shell, unverifiable and non-canonical paths keep original Electron behavior', async () => {
  const { trash, calls } = fixture({ platform: 'linux' });
  await assert.rejects(trash(target, () => { throw new Error('unexpected revalidation'); }), error => error === creationError);
  assert.deepEqual(calls, [['electron', target]]);
  assert.equal(withWindowsRecycleFallback(null, { platform: 'win32' }), null);
  const unverifiable = fixture({ identity: () => { throw Error('unverifiable'); } });
  await assert.rejects(unverifiable.trash(target), error => error === creationError);
  assert.deepEqual(unverifiable.calls, [['identify', target], ['electron', target]]);
  for (const path of [String.raw`\\server\share\skill`, String.raw`\\?\E:\skills\one`, String.raw`E:\skills\..\outside`,
    String.raw`E:\skills\one:stream`, 'E:\\', String.raw`E:relative`]) {
    const { trash, calls } = fixture();
    await assert.rejects(trash(path), error => error === creationError);
    assert.deepEqual(calls, [['electron', path]]);
  }
});

test('a failed or ambiguous helper result is propagated, without retry', async () => {
  const failure = new Error('Timed out; cannot verify recycle result');
  const { trash, calls } = fixture({ fail: failure });
  await assert.rejects(trash(target), error => error === failure);
  assert.deepEqual(calls, [['identify', target], ['electron', target], ['identify', target], ['fallback', target, itemId]]);
});
