'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Module = require('module');

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));
assert.strictEqual(manifest.version, '2.3.0');
assert.strictEqual(manifest.scrapers.length, 43, 'Expected 43 providers (30 AR + 12 EN + 1 YouTube)');

const VALID_TYPES = new Set(['movie', 'tv']);
const origLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === 'cheerio-without-node-native') return { load: () => () => ({ text: () => '', attr: () => '', each: () => {} }) };
  if (request === 'crypto-js') return { AES: {}, enc: {}, MD5: () => ({ toString: () => '' }), HmacSHA256: () => ({ toString: () => '' }) };
  return origLoad.apply(this, arguments);
};

for (const s of manifest.scrapers) {
  const full = path.join(__dirname, s.filename);
  assert(fs.existsSync(full), `Missing ${s.filename}`);
  for (const t of s.supportedTypes) {
    assert(VALID_TYPES.has(t), `Invalid supportedType "${t}" in ${s.id}`);
  }
  const src = fs.readFileSync(full, 'utf8');
  assert(!/\basync\s+function\b|\basync\s*\(|\bawait\s+/.test(src), `Hermes async/await violation in ${s.filename}`);
  new vm.Script(src, { filename: s.filename });
  const mod = require(full);
  assert.strictEqual(typeof mod.getStreams, 'function', `getStreams missing in ${s.filename}`);
  assert.strictEqual(typeof mod.getLastLogs, 'function', `getLastLogs missing in ${s.filename}`);
}
Module._load = origLoad;

// Verify diagnostic logger captures exact failure reason on Cloudflare block & empty search
const fasel = require(path.join(__dirname, 'providers', 'faselhd.js'));
const yt = require(path.join(__dirname, 'providers', 'youtube.js'));
assert.strictEqual(yt._internal.extractVideoId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');

const origFetch = global.fetch;
global.fetch = (url) => {
  if (url.includes('api.themoviedb.org')) {
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ title: 'Inception', original_title: 'Inception', release_date: '2010-07-15', videos: { results: [{ site: 'YouTube', key: 'YoHD9XEInc0', name: 'Official Trailer' }] } }) });
  }
  if (url.includes('faselhdx.life') || url.includes('faselhd-unified-one.vercel.app')) {
    return Promise.resolve({ ok: false, status: 403, text: () => Promise.resolve('<html><title>Just a moment...</title></html>') });
  }
  if (url.includes('/streams/YoHD9XEInc0')) {
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ title: 'Inception Official Trailer', hls: 'https://cdn.example/yt/master.m3u8', videoStreams: [] }) });
  }
  if (url.includes('/search?q=')) {
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ items: [] }) });
  }
  return Promise.resolve({ ok: false, status: 404, text: () => Promise.resolve('') });
};

Promise.all([
  fasel.getStreams('27205', 'movie'),
  yt.getStreams('27205', 'movie')
]).then(([faselStreams, ytStreams]) => {
  global.fetch = origFetch;
  assert.strictEqual(faselStreams.length, 0);
  const fLogs = fasel.getLastLogs();
  assert(fLogs.length >= 1, 'Expected diagnostic log entry for faselhd');
  assert.strictEqual(fLogs[fLogs.length - 1].failureCode, 'CLOUDFLARE_BLOCK', 'Expected CLOUDFLARE_BLOCK failureCode');

  assert.strictEqual(ytStreams.length, 1, 'Expected 1 YouTube HLS stream');
  assert.strictEqual(ytStreams[0].provider, 'en-youtube');
  assert.strictEqual(yt.getLastLogs().slice(-1)[0].outcome, 'OK');

  console.log('ALL 43 PROVIDERS + YOUTUBE + DIAGNOSTIC LOGGER PASSED v2.3.0 VERIFICATION!');
}).catch((err) => {
  global.fetch = origFetch;
  console.error(err);
  process.exit(1);
});
