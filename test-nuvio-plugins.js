'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));
assert.strictEqual(typeof manifest.name, 'string');
assert.strictEqual(manifest.version, '2.1.0');
assert(Array.isArray(manifest.scrapers));
assert.strictEqual(manifest.scrapers.length, 30, 'Expected 30 Arabic providers');

const VALID_TYPES = new Set(['movie', 'tv']);

for (const s of manifest.scrapers) {
  const full = path.join(__dirname, s.filename);
  assert(fs.existsSync(full), `Missing ${s.filename}`);
  for (const t of s.supportedTypes) {
    assert(VALID_TYPES.has(t), `Invalid supportedType "${t}" in ${s.id}`);
  }
  const src = fs.readFileSync(full, 'utf8');
  assert(!/\basync\s+function\b|\basync\s*\(|\bawait\s+/.test(src), `Hermes async/await violation in ${s.filename}`);
  assert(src.includes('global.getStreams = getStreams'), `Missing global.getStreams guard in ${s.filename}`);
  const mod = require(full);
  assert.strictEqual(typeof mod.getStreams, 'function', `getStreams missing in ${s.filename}`);
}

// Test global.getStreams fallback in a sandbox without `module`
const faselSrc = fs.readFileSync(path.join(__dirname, 'providers', 'faselhd.js'), 'utf8');
const sandbox = { global: {}, console, fetch: () => Promise.reject(new Error('offline')) };
vm.runInNewContext(faselSrc, sandbox);
assert.strictEqual(typeof sandbox.global.getStreams, 'function', 'global.getStreams fallback failed');

const { _internal } = require(path.join(__dirname, 'providers', 'faselhd.js'));

// 1. Base-62 unpacker test
const packed = `eval(function(p,a,c,k,e,d){while(c--)if(k[c])p=p.replace(new RegExp('\\\\b'+c.toString(a)+'\\\\b','g'),k[c]);return p}('0 1={"2":"3://4.5/6.7"};',62,8,'var|links|hls|https|cdn|example|video|m3u8'.split('|'),0,{}))`;
assert(_internal.unpackPacker(packed).includes('https://cdn.example/video.m3u8'));

// 2. Uqload + formatResults (provider & type fields) test
const found = {};
_internal.extractSync('https://uqload.to/embed-1.html', `sources: ["https://m1.uqload.to/v/movie_1080p.mp4"]`, found);
assert(found['https://m1.uqload.to/v/movie_1080p.mp4']);
const formatted = _internal.formatResults(found);
assert.strictEqual(formatted.length, 1);
assert.strictEqual(formatted[0].provider, 'ar-faselhd');
assert.strictEqual(formatted[0].type, 'direct');
assert.strictEqual(formatted[0].quality, '1080p');

// 3. Arabic episode matcher test
const epHtml = `<a href="/watch/ep-1">الحلقة 1</a><a href="/watch/ep-5">الحلقة 5</a>`;
assert.strictEqual(_internal.matchEpisodeUrl(epHtml, 'https://web11118x.faselhdx.life/series/test', 1, 5), 'https://web11118x.faselhdx.life/watch/ep-5');

// 4. TMDB v3 JSON + Arabic title resolution test (mocked fetch)
const origFetch = global.fetch;
global.fetch = (url) => {
  if (url.includes('language=en-US')) {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ title: 'Inception', original_title: 'Inception', release_date: '2010-07-15' })
    });
  }
  if (url.includes('language=ar-SA')) {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ title: 'بداية', original_title: 'Inception', release_date: '2010-07-15' })
    });
  }
  return Promise.reject(new Error('unexpected url: ' + url));
};

_internal.resolveMeta('27205', 'movie').then((meta) => {
  global.fetch = origFetch;
  assert.strictEqual(meta.title, 'Inception');
  assert.strictEqual(meta.year, '2010');
  assert.deepStrictEqual(meta.titles, ['Inception', 'بداية']);
  console.log('ALL 30 NUV-AARABI PROVIDERS PASSED v2.1.0 VERIFICATION!');
}).catch((err) => {
  global.fetch = origFetch;
  console.error(err);
  process.exit(1);
});
