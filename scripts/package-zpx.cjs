'use strict';

const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { constants, gzipSync } = require('node:zlib');
const { build, DIST } = require('./build.cjs');

const BLOCK_SIZE = 4 * 1024 * 1024;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function integrity(bytes) {
  const blocks = [];
  for (let start = 0; start < bytes.length; start += BLOCK_SIZE) {
    blocks.push(sha256(bytes.subarray(start, start + BLOCK_SIZE)));
  }
  const hash = sha256(bytes);
  return { algorithm: 'SHA256', hash, blockSize: BLOCK_SIZE, blocks: blocks.length ? blocks : [hash] };
}

// A packed-only ASAR: Chromium Pickle header size, then a Pickle UTF-8
// JSON file tree, then the file bodies. No unpacked files, links, permission
// bits or timestamps are needed by this plugin.
function encodeAsar(entries) {
  const tree = { files: Object.create(null) };
  const payloads = [];
  let offset = 0;
  for (const file of [...entries.keys()].sort()) {
    const segments = file.split('/');
    const filename = segments.pop();
    let directory = tree;
    for (const segment of segments) {
      directory = directory.files[segment] ??= { files: Object.create(null) };
    }
    const bytes = entries.get(file);
    directory.files[filename] = { size: bytes.length, offset: String(offset), integrity: integrity(bytes) };
    payloads.push(bytes);
    offset += bytes.length;
  }
  const json = Buffer.from(JSON.stringify(tree));
  const paddedLength = Math.ceil(json.length / 4) * 4;
  const header = Buffer.alloc(16 + paddedLength);
  header.writeUInt32LE(4, 0); // payload size of the size Pickle
  header.writeUInt32LE(8 + paddedLength, 4); // total size of the JSON Pickle
  header.writeUInt32LE(4 + paddedLength, 8); // payload size of the JSON Pickle
  header.writeUInt32LE(json.length, 12); // UTF-8 string size (excluding padding)
  json.copy(header, 16);
  return Buffer.concat([header, ...payloads]);
}

function encodeZpx(entries) {
  const gzip = gzipSync(encodeAsar(entries), { level: constants.Z_BEST_COMPRESSION });
  // gzip's OS byte is informational. Normalize it so the header is not tied
  // to the build machine; Node already writes a zero mtime.
  gzip[9] = 255;
  return gzip;
}

function packageZpx() {
  const { entries, manifest } = build();
  const name = `skillstack-${manifest.version}-${manifest.platform[0]}.zpx`;
  const destination = path.join(DIST, name);
  const zpx = encodeZpx(entries);
  // The archive is always made from validated in-memory entries, never from
  // a recursive walk of either the source checkout or an existing stage.
  const stat = fs.lstatSync(destination, { throwIfNoEntry: false });
  if (stat && (!stat.isFile() || stat.nlink !== 1)) {
    throw new Error(`Expected package file, not a link: ${destination}`);
  }
  fs.writeFileSync(destination, zpx);
  return { destination, sha256: sha256(zpx) };
}

if (require.main === module) {
  const result = packageZpx();
  process.stdout.write(`${path.relative(process.cwd(), result.destination)}\nSHA256 ${result.sha256}\n`);
}

module.exports = { encodeAsar, encodeZpx, packageZpx };
