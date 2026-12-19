'use strict';

// Hermes & QuickJS safe YouTube Nuvio provider with diagnostic logger (zero async/await, zero Node built-ins)
var PROVIDER_ID = 'en-youtube';
var PROVIDER_NAME = 'YouTube';
var TMDB_API_KEY = '439c478a771f35c05022f9feabcca01c';
var TMDB_BASE_URL = 'https://api.themoviedb.org/3';
var DEFAULT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

var PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.adminforge.de',
  'https://api.piped.private.coffee'
];

var INVIDIOUS_INSTANCES = [
  'https://inv.nadeko.net',
  'https://yewtu.be',
  'https://invidious.nerdvpn.de'
];

var LAST_LOGS = [];

function createDiag(tmdbId, mediaType, season, episode) {
  var run = {
    provider: PROVIDER_ID,
    name: PROVIDER_NAME,
    tmdbId: String(tmdbId || ''),
    mediaType: String(mediaType || ''),
    season: season || null,
    episode: episode || null,
    startedAt: new Date().toISOString(),
    durationMs: 0,
    outcome: 'PENDING',
    failureCode: null,
    failureReason: null,
    streamCount: 0,
    events: []
  };
  var t0 = Date.now();
  return {
    run: run,
    step: function(stage, detail) { run.events.push({ t: Date.now() - t0, stage: stage, detail: detail }); },
    fail: function(code, reason, detail) {
      if (!run.failureCode) { run.failureCode = code; run.failureReason = reason; }
      run.events.push({ t: Date.now() - t0, stage: code, reason: reason, detail: detail || null });
      console.warn('[NuvioDiag][' + PROVIDER_ID + '] ' + code + ': ' + reason + (detail ? ' | ' + JSON.stringify(detail) : ''));
    },
    finish: function(streams) {
      run.durationMs = Date.now() - t0;
      run.streamCount = streams ? streams.length : 0;
      if (run.streamCount > 0) {
        run.outcome = 'OK';
        run.failureCode = null;
        run.failureReason = null;
      } else {
        run.outcome = run.failureCode === 'RUNTIME_ERROR' ? 'ERROR' : 'NO_STREAMS';
        if (!run.failureCode) {
          run.failureCode = 'EXTRACT_EMPTY';
          run.failureReason = 'No playable YouTube streams resolved across Piped/Invidious instances';
        }
        console.warn('[NuvioDiag][' + PROVIDER_ID + '] RESULT=' + run.outcome + ' CODE=' + run.failureCode + ' REASON=' + run.failureReason + ' (' + run.durationMs + 'ms)');
      }
      LAST_LOGS.push(run);
      if (LAST_LOGS.length > 25) LAST_LOGS.shift();
      try {
        var g = typeof globalThis !== 'undefined' ? globalThis : (typeof global !== 'undefined' ? global : null);
        if (g) {
          if (!Array.isArray(g.__NUVIO_DIAG_LOGS__)) g.__NUVIO_DIAG_LOGS__ = [];
          g.__NUVIO_DIAG_LOGS__.push(run);
          if (g.__NUVIO_DIAG_LOGS__.length > 200) g.__NUVIO_DIAG_LOGS__.shift();
        }
      } catch (e) {}
      return streams || [];
    }
  };
}

function getLastLogs() { return LAST_LOGS.slice(); }

function fetchJson(url) {
  return fetch(url, {
    method: 'GET',
    headers: { 'User-Agent': DEFAULT_UA, 'Accept': 'application/json' }
  })
    .then(function(res) {
      if (!res.ok) return { ok: false, status: res.status, data: null };
      return res.json().then(function(data) { return { ok: true, status: res.status, data: data }; })
        .catch(function() { return { ok: false, status: res.status, data: null }; });
    })
    .catch(function(err) {
      return { ok: false, status: 0, data: null, error: err && err.message ? err.message : String(err) };
    });
}

function extractVideoId(input) {
  var s = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  var m = s.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
  return m ? m[1] : null;
}

function tryPipedStreams(videoId, label, idx, diag) {
  if (idx >= PIPED_INSTANCES.length) return Promise.resolve([]);
  var url = PIPED_INSTANCES[idx] + '/streams/' + videoId;
  return fetchJson(url).then(function(r) {
    if (!r.ok || !r.data) {
      if (diag) diag.step('PIPED_SKIP', { instance: PIPED_INSTANCES[idx], status: r.status, error: r.error || null });
      return tryPipedStreams(videoId, label, idx + 1, diag);
    }
    var out = [];
    var d = r.data;
    var title = label || d.title || ('YouTube (' + videoId + ')');
    if (d.hls) {
      out.push({
        name: PROVIDER_NAME + ' HLS',
        title: title + ' [HLS Auto]',
        url: d.hls,
        quality: 'Auto',
        type: 'direct',
        provider: PROVIDER_ID,
        headers: { 'User-Agent': DEFAULT_UA }
      });
    }
    if (Array.isArray(d.videoStreams)) {
      var muxed = d.videoStreams.filter(function(v) { return v && v.url && !v.videoOnly; });
      muxed.forEach(function(v) {
        out.push({
          name: PROVIDER_NAME + ' ' + (v.quality || 'MP4'),
          title: title + ' [' + (v.quality || 'MP4') + ']',
          url: v.url,
          quality: v.quality || '720p',
          type: 'direct',
          provider: PROVIDER_ID,
          headers: { 'User-Agent': DEFAULT_UA }
        });
      });
    }
    if (out.length) return out;
    return tryPipedStreams(videoId, label, idx + 1, diag);
  });
}

function tryInvidiousStreams(videoId, label, idx, diag) {
  if (idx >= INVIDIOUS_INSTANCES.length) return Promise.resolve([]);
  var url = INVIDIOUS_INSTANCES[idx] + '/api/v1/videos/' + videoId;
  return fetchJson(url).then(function(r) {
    if (!r.ok || !r.data) {
      if (diag) diag.step('INVIDIOUS_SKIP', { instance: INVIDIOUS_INSTANCES[idx], status: r.status, error: r.error || null });
      return tryInvidiousStreams(videoId, label, idx + 1, diag);
    }
    var out = [];
    var d = r.data;
    var title = label || d.title || ('YouTube (' + videoId + ')');
    if (d.hlsUrl) {
      out.push({
        name: PROVIDER_NAME + ' HLS',
        title: title + ' [HLS Auto]',
        url: d.hlsUrl,
        quality: 'Auto',
        type: 'direct',
        provider: PROVIDER_ID,
        headers: { 'User-Agent': DEFAULT_UA }
      });
    }
    if (Array.isArray(d.formatStreams)) {
      d.formatStreams.forEach(function(v) {
        if (!v || !v.url) return;
        out.push({
          name: PROVIDER_NAME + ' ' + (v.qualityLabel || 'MP4'),
          title: title + ' [' + (v.qualityLabel || 'MP4') + ']',
          url: v.url,
          quality: v.qualityLabel || '720p',
          type: 'direct',
          provider: PROVIDER_ID,
          headers: { 'User-Agent': DEFAULT_UA }
        });
      });
    }
    if (out.length) return out;
    return tryInvidiousStreams(videoId, label, idx + 1, diag);
  });
}

function resolveVideoIdToStreams(videoId, label, diag) {
  return tryPipedStreams(videoId, label, 0, diag).then(function(streams) {
    if (streams.length) return streams;
    return tryInvidiousStreams(videoId, label, 0, diag);
  });
}

function searchPiped(query, idx, diag) {
  if (idx >= PIPED_INSTANCES.length) return Promise.resolve([]);
  var url = PIPED_INSTANCES[idx] + '/search?q=' + encodeURIComponent(query) + '&filter=videos';
  return fetchJson(url).then(function(r) {
    if (!r.ok || !r.data || !Array.isArray(r.data.items)) {
      if (diag) diag.step('SEARCH_SKIP', { instance: PIPED_INSTANCES[idx], status: r.status });
      return searchPiped(query, idx + 1, diag);
    }
    var ids = [];
    r.data.items.slice(0, 3).forEach(function(it) {
      var id = extractVideoId(it && it.url ? ('https://youtube.com' + it.url) : '');
      if (id) ids.push({ id: id, title: it.title || query });
    });
    return ids;
  });
}

function getStreams(tmdbId, mediaType, season, episode) {
  var diag = createDiag(tmdbId, mediaType, season, episode);
  var directId = extractVideoId(tmdbId);
  if (directId) {
    return resolveVideoIdToStreams(directId, null, diag)
      .then(function(streams) { return diag.finish(streams); })
      .catch(function(err) {
        diag.fail('RUNTIME_ERROR', err && err.message ? err.message : String(err));
        return diag.finish([]);
      });
  }

  var tType = mediaType === 'tv' ? 'tv' : 'movie';
  var metaUrl = TMDB_BASE_URL + '/' + tType + '/' + tmdbId + '?api_key=' + TMDB_API_KEY + '&language=en-US&append_to_response=videos';
  return fetchJson(metaUrl).then(function(r) {
    if (!r.ok || !r.data) {
      diag.fail('META_FAIL', 'TMDB metadata request failed (' + r.status + ') for ' + tmdbId);
      return diag.finish([]);
    }
    var title = r.data.title || r.data.name || '';
    var year = String(r.data.release_date || r.data.first_air_date || '').slice(0, 4);
    var candidates = [];
    var seen = {};
    var vids = (r.data.videos && Array.isArray(r.data.videos.results)) ? r.data.videos.results : [];
    vids.forEach(function(v) {
      if (v && v.site === 'YouTube' && v.key && !seen[v.key]) {
        seen[v.key] = true;
        candidates.push({ id: v.key, title: (title ? title + ' - ' : '') + (v.name || v.type || 'Official Video') });
      }
    });

    var searchQuery = mediaType === 'tv' && season && episode
      ? (title + ' S' + season + 'E' + episode)
      : (title + (year ? ' ' + year : '') + ' full movie');

    return searchPiped(searchQuery, 0, diag).then(function(found) {
      found.forEach(function(item) {
        if (!seen[item.id]) {
          seen[item.id] = true;
          candidates.push(item);
        }
      });
      if (!candidates.length) {
        diag.fail('SEARCH_NO_MATCH', 'No YouTube videos found via TMDB or Piped search', { query: searchQuery });
        return diag.finish([]);
      }
      return Promise.all(candidates.slice(0, 3).map(function(c) {
        return resolveVideoIdToStreams(c.id, c.title, diag);
      })).then(function(groups) {
        var flat = [];
        groups.forEach(function(g) { flat = flat.concat(g); });
        if (!flat.length) {
          diag.fail('EXTRACT_EMPTY', 'All Piped/Invidious instances failed to resolve playable streams', { videoIds: candidates.slice(0, 3).map(function(c) { return c.id; }) });
        }
        return diag.finish(flat);
      });
    });
  }).catch(function(err) {
    diag.fail('RUNTIME_ERROR', err && err.message ? err.message : String(err));
    return diag.finish([]);
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { getStreams: getStreams, getLastLogs: getLastLogs, _internal: { extractVideoId: extractVideoId } };
} else {
  global.getStreams = getStreams;
}
