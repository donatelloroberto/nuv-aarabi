'use strict';

// Hermes & QuickJS safe Nuvio provider (zero async/await, zero Node built-ins)
var CONFIG = {
  "id": "shahid4u",
  "name": "Shahid4u",
  "baseUrl": "https://shahheed4u.co",
  "searchTemplate": "/search?s={query}",
  "searchMethod": "GET",
  "postField": "",
  "watchSuffix": "",
  "watchReplace": [
    "/film/",
    "/watch/",
    "/episode/",
    "/watch/"
  ],
  "proxyFallback": "",
  "preferArabicTitle": false
};

var TMDB_API_KEY = '439c478a771f35c05022f9feabcca01c';
var TMDB_BASE_URL = 'https://api.themoviedb.org/3';
var DEFAULT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
var AD_HOST_RE = /doubleclick|googlesyndication|googletagmanager|exoclick|juicyads|popads|adserver|banner|analytics|facebook\.com|twitter\.com|x\.com|t\.me|telegram|whatsapp|instagram/i;
var PREVIEW_RE = /(?:trailer|teaser|preview|sample|promo|thumb|sprite)/i;
var VIDEO_EXT_RE = /\.(mp4|m3u8|webm|mkv)(\?|#|$)/i;
var SKIP_LINK_RE = /(\/tag\/|\/tags\/|\/category\/|\/categories\/|\/genre\/|\/actor\/|\/cast\/|\/director\/|\/login|\/register|\/contact|\/dmca|\/privacy|\/page\/\d+|\?s=|\?q=|\/wp-content\/|\/wp-json\/|\/feed\/)/i;

function originOf(url) {
  var m = String(url || CONFIG.baseUrl).match(/^(https?:\/\/[^\/]+)/i);
  return m ? m[1] : CONFIG.baseUrl;
}

function absUrl(raw, base) {
  if (!raw) return '';
  var s = String(raw).trim().replace(/&amp;/g, '&').replace(/\\\//g, '/').replace(/^['"]|['"]$/g, '');
  if (!s || s === '#' || /^(javascript|mailto|tel|data):/i.test(s)) return '';
  if (s.indexOf('//') === 0) return 'https:' + s;
  if (/^https?:\/\//i.test(s)) return s;
  var root = String(base || CONFIG.baseUrl).replace(/\/$/, '');
  if (s.charAt(0) === '/') return originOf(root) + s;
  return root + '/' + s.replace(/^\.\//, '');
}

function fetchText(url, referer, postBody) {
  var headers = {
    'User-Agent': DEFAULT_UA,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8'
  };
  if (referer) headers['Referer'] = referer;
  var opts = { method: postBody ? 'POST' : 'GET', headers: headers };
  if (postBody) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    headers['X-Requested-With'] = 'XMLHttpRequest';
    opts.body = postBody;
  }
  return fetch(url, opts)
    .then(function(res) {
      return res.text().then(function(text) {
        if ((!res.ok || (text && text.indexOf('Just a moment') !== -1)) && CONFIG.proxyFallback && url.indexOf(CONFIG.proxyFallback) === -1 && !postBody) {
          return fetch(CONFIG.proxyFallback + encodeURIComponent(url), { method: 'GET' })
            .then(function(pr) {
              return pr.text().then(function(pt) {
                return { ok: pr.ok, status: pr.status, url: url, text: pt || '' };
              });
            })
            .catch(function() { return { ok: res.ok, status: res.status, url: res.url || url, text: text || '' }; });
        }
        return { ok: res.ok, status: res.status, url: res.url || url, text: text || '' };
      });
    })
    .catch(function() {
      if (CONFIG.proxyFallback && url.indexOf(CONFIG.proxyFallback) === -1 && !postBody) {
        return fetch(CONFIG.proxyFallback + encodeURIComponent(url), { method: 'GET' })
          .then(function(pr) {
            return pr.text().then(function(pt) { return { ok: pr.ok, status: pr.status, url: url, text: pt || '' }; });
          })
          .catch(function() { return { ok: false, status: 0, url: url, text: '' }; });
      }
      return { ok: false, status: 0, url: url, text: '' };
    });
}

function fetchJson(url) {
  return fetch(url, {
    method: 'GET',
    headers: { 'User-Agent': DEFAULT_UA, 'Accept': 'application/json' }
  })
    .then(function(res) {
      if (!res.ok) return null;
      return res.json().catch(function() { return null; });
    })
    .catch(function() { return null; });
}

function base64Decode(str) {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
  var input = String(str || '').replace(/[^A-Za-z0-9+/=]/g, '');
  var output = '';
  var i = 0;
  while (i < input.length) {
    var e1 = chars.indexOf(input.charAt(i++));
    var e2 = chars.indexOf(input.charAt(i++));
    var e3 = chars.indexOf(input.charAt(i++));
    var e4 = chars.indexOf(input.charAt(i++));
    var c1 = (e1 << 2) | (e2 >> 4);
    var c2 = ((e2 & 15) << 4) | (e3 >> 2);
    var c3 = ((e3 & 3) << 6) | e4;
    output += String.fromCharCode(c1);
    if (e3 !== 64 && e3 !== -1) output += String.fromCharCode(c2);
    if (e4 !== 64 && e4 !== -1) output += String.fromCharCode(c3);
  }
  return output;
}

function encodeBaseN(num, radix) {
  var alphabet = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (radix < 2 || radix > 62) return String(num);
  if (num === 0) return '0';
  var n = num;
  var out = '';
  while (n > 0) {
    out = alphabet.charAt(n % radix) + out;
    n = Math.floor(n / radix);
  }
  return out;
}

function unpackPacker(source) {
  if (!source || String(source).indexOf('eval(function(p,a,c,k,e,') === -1) return '';
  var out = [];
  var re = /eval\(function\(p,a,c,k,e,[dr]\)[\s\S]*?\}\('([\s\S]*?)',\s*(\d+),\s*(\d+),\s*'([\s\S]*?)'\.split\('\|'\)/g;
  var m;
  while ((m = re.exec(String(source))) !== null) {
    try {
      var payload = m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
      var radix = parseInt(m[2], 10);
      var count = parseInt(m[3], 10);
      var symtab = m[4].split('|');
      var dict = {};
      for (var i = 0; i < count; i++) {
        if (symtab[i]) dict[encodeBaseN(i, radix)] = symtab[i];
      }
      payload = payload.replace(/\b[0-9a-zA-Z]+\b/g, function(tok) {
        return Object.prototype.hasOwnProperty.call(dict, tok) ? dict[tok] : tok;
      });
      out.push(payload);
    } catch (e) {}
  }
  return out.join('\n');
}

function parseJsonLoose(text) {
  if (!text) return null;
  try { return JSON.parse(text); } catch (e) {}
  try {
    var cleaned = String(text)
      .replace(/\\\//g, '/')
      .replace(/,\s*]/g, ']')
      .replace(/,\s*}/g, '}')
      .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":');
    return JSON.parse(cleaned);
  } catch (e2) { return null; }
}

function inferQuality(url, label) {
  var s = String(label || '') + ' ' + String(url || '');
  if (/(?:^|[^0-9a-z])(2160p?|4k|uhd)(?:[^0-9a-z]|$)/i.test(s)) return '2160p';
  if (/(?:^|[^0-9a-z])1440p?(?:[^0-9a-z]|$)/i.test(s)) return '1440p';
  if (/(?:^|[^0-9a-z])(1080p?|fhd)(?:[^0-9a-z]|$)/i.test(s)) return '1080p';
  if (/(?:^|[^0-9a-z])(720p?|hd)(?:[^0-9a-z]|$)/i.test(s)) return '720p';
  if (/(?:^|[^0-9a-z])480p?(?:[^0-9a-z]|$)/i.test(s)) return '480p';
  if (/(?:^|[^0-9a-z])360p?(?:[^0-9a-z]|$)/i.test(s)) return '360p';
  return 'Auto';
}

function qualityRank(q) {
  var map = { '2160p': 7, '1440p': 6, '1080p': 5, '720p': 4, '480p': 3, '360p': 2, 'Auto': 3.5 };
  return map[q] || 0;
}

function addStream(found, rawUrl, origin, label, extraHeaders, allowAnyExt) {
  if (!rawUrl) return;
  var s = String(rawUrl).replace(/\\u0026/gi, '&').replace(/\\\//g, '/').replace(/&amp;/g, '&').trim().replace(/^['"]|['"]$/g, '');
  var url = absUrl(s, origin);
  if (!url || !/^https?:\/\//i.test(url)) return;
  if (!allowAnyExt && !VIDEO_EXT_RE.test(url) && !/\/hls\/|master\.m3u8|index\.m3u8|manifest\.m3u8/i.test(url)) return;
  var q = inferQuality(url, label);
  if (found[url] && qualityRank(found[url].quality) >= qualityRank(q)) return;
  found[url] = {
    url: url,
    label: label || (url.indexOf('.m3u8') !== -1 ? 'HLS' : 'MP4'),
    quality: q,
    isHls: /\.m3u8(\?|#|$)/i.test(url),
    isPreview: PREVIEW_RE.test(url),
    headers: extraHeaders || { 'Referer': origin || (CONFIG.baseUrl + '/'), 'User-Agent': DEFAULT_UA }
  };
}

function scanRegex(text, found, origin, label) {
  if (!text) return;
  var h = String(text).replace(/\\\//g, '/').replace(/&amp;/g, '&');
  var patterns = [
    /https?:\/\/[^'"<>\s\\]+?\.(?:mp4|m3u8|webm|mkv)(?:\?[^'"<>\s\\]*)?/gi,
    /(?:file|src|url|contentUrl|hls|media_url|wurl)\s*[:=]\s*['"]([^'"]+?\.(?:mp4|m3u8|webm|mkv)(?:\?[^'"]*)?)['"]/gi
  ];
  for (var p = 0; p < patterns.length; p++) {
    var re = patterns[p];
    var m;
    while ((m = re.exec(h)) !== null) {
      addStream(found, m[1] || m[0], origin, label || 'Direct');
    }
  }
}

function extractSync(pageUrl, html, found) {
  // 1. Uqload / JWPlayer sources: ["https://..."]
  var uq = String(html).match(/sources\s*:\s*\[\s*["'](https?:\/\/[^"']+\.(?:mp4|m3u8)[^"']*)["']/i);
  if (uq) addStream(found, uq[1], pageUrl, 'Uqload/JW', { 'Referer': originOf(pageUrl) + '/', 'User-Agent': DEFAULT_UA });

  // 2. VOE const sources = {...} & base64 hls
  var voe = String(html).match(/(?:const|var|let)\s+sources\s*=\s*(\{[\s\S]*?\})\s*;/i);
  if (voe) {
    var vobj = parseJsonLoose(voe[1].replace(/0,\s*}/g, '0}'));
    if (vobj) {
      if (vobj.hls) addStream(found, vobj.hls, pageUrl, 'VOE HLS');
      if (vobj.mp4) addStream(found, vobj.mp4, pageUrl, 'VOE MP4');
    }
  }
  var b64 = String(html).match(/'hls'\s*:\s*'(aHR0c[^']+)'/i);
  if (b64) {
    var dec = base64Decode(b64[1]);
    if (/^https?:\/\//i.test(dec)) addStream(found, dec, pageUrl, 'VOE HLS');
  }

  // 3. Base-62 Dean Edwards packed scripts (Vidbom, Vidshare, Govid, StreamWish, VidHide, Filemoon, MixDrop)
  var unpacked = unpackPacker(html);
  if (unpacked) {
    var md = unpacked.match(/MDCore\.wurl\s*=\s*["']([^"']+)["']/i);
    if (md) addStream(found, md[1], pageUrl, 'MixDrop', { 'Referer': originOf(pageUrl) + '/', 'User-Agent': DEFAULT_UA }, true);
    var lm = unpacked.match(/var\s+links\s*=\s*(\{[\s\S]*?\})\s*;/i);
    if (lm) {
      var lobj = parseJsonLoose(lm[1]);
      if (lobj) {
        Object.keys(lobj).forEach(function(k) {
          if (typeof lobj[k] === 'string') addStream(found, lobj[k], pageUrl, 'Mirror (' + k + ')', null, true);
        });
      }
    }
    scanRegex(unpacked, found, pageUrl, 'Packed');
  }

  // 4. Generic regex scan (HTML5 <source>, FaselHD player, JSON-LD, inline scripts)
  scanRegex(html, found, pageUrl, 'Direct');
}

function collectEmbedUrls(pageUrl, html) {
  var urls = [];
  var seen = {};
  function push(raw) {
    var u = absUrl(raw, pageUrl);
    if (!u || seen[u] || AD_HOST_RE.test(u)) return;
    seen[u] = true;
    urls.push(u);
  }
  var m;
  var patterns = [
    /<iframe[^>]+(?:src|data-src|data-lazy-src)=["']([^"']+)["']/gi,
    /data-(?:url|link|embed|embedd|src|server|player|watch)=["'](https?:\/\/[^"']+)["']/gi,
    /<link[^>]+itemprop=["']embedUrl["'][^>]+href=["']([^"']+)["']/gi,
    /player_iframe\.location\.href\s*=\s*["']([^"']+)["']/gi,
    /href=["']([^"']*\/(?:link|watch)\/[^"']+)["']/gi
  ];
  for (var i = 0; i < patterns.length; i++) {
    var re = patterns[i];
    while ((m = re.exec(html)) !== null) push(m[1]);
  }
  return urls.slice(0, 6);
}

function extractAsyncHooks(pageUrl, html, found) {
  var tasks = [];
  // DoodStream /pass_md5/
  var passMatch = String(html).match(/(\/pass_md5\/[^'"\s]+)/);
  if (passMatch) {
    var host = originOf(pageUrl);
    var token = passMatch[1].split('/').pop();
    tasks.push(
      fetchText(host + passMatch[1], pageUrl).then(function(r) {
        var baseStream = String(r.text || '').trim();
        if (/^https?:\/\//i.test(baseStream)) {
          var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
          var rand = '';
          for (var i = 0; i < 10; i++) rand += chars.charAt(Math.floor(Math.random() * chars.length));
          addStream(found, baseStream + rand + '?token=' + token + '&expiry=' + Date.now(), pageUrl, 'DoodStream', {
            'Referer': host + '/',
            'User-Agent': DEFAULT_UA
          }, true);
        }
      })
    );
  }
  return Promise.all(tasks);
}

function collectFromUrl(pageUrl, referer, found, depth, visited) {
  if (!pageUrl || visited[pageUrl] || depth > 2) return Promise.resolve();
  visited[pageUrl] = true;
  return fetchText(pageUrl, referer).then(function(res) {
    if (!res.text) return;
    extractSync(res.url || pageUrl, res.text, found);
    return extractAsyncHooks(res.url || pageUrl, res.text, found).then(function() {
      if (depth >= 2) return;
      var embeds = collectEmbedUrls(res.url || pageUrl, res.text);
      return Promise.all(embeds.map(function(eu) {
        return collectFromUrl(eu, res.url || pageUrl, found, depth + 1, visited);
      }));
    });
  });
}

function normalizeTitle(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ').trim();
}

function scoreTitleMatch(anchorText, href, targetTitle, year) {
  var hay = normalizeTitle(anchorText + ' ' + decodeURIComponent(String(href || '').replace(/%/g, '%25').replace(/%25([0-9A-Fa-f]{2})/g, '%$1')));
  var words = normalizeTitle(targetTitle).split(' ').filter(function(w) { return w.length > 1; });
  if (!words.length) return 0;
  var hits = 0;
  for (var i = 0; i < words.length; i++) {
    if (hay.indexOf(words[i]) !== -1) hits++;
  }
  var score = hits / words.length;
  if (year && hay.indexOf(String(year)) !== -1) score += 0.25;
  return score;
}

function findBestLinks(html, searchUrl, title, year) {
  var candidates = [];
  var seen = {};
  var re = /<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  var m;
  var host = originOf(CONFIG.baseUrl);
  while ((m = re.exec(html)) !== null) {
    var u = absUrl(m[1], searchUrl);
    if (!u || seen[u] || u.indexOf(host) !== 0 || u === CONFIG.baseUrl || u === CONFIG.baseUrl + '/' || SKIP_LINK_RE.test(u)) continue;
    seen[u] = true;
    var text = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    var sc = scoreTitleMatch(text, u, title, year);
    if (sc >= 0.45) candidates.push({ url: u, score: sc });
  }
  candidates.sort(function(a, b) { return b.score - a.score; });
  return candidates.slice(0, 2).map(function(c) { return c.url; });
}

function matchEpisodeUrl(html, pageUrl, season, episode) {
  if (!episode) return pageUrl;
  var ep = String(episode);
  var epPad = ep.length === 1 ? '0' + ep : ep;
  var s = season ? String(season) : '';
  var sPad = s.length === 1 ? '0' + s : s;
  var re = /<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  var m;
  var best = null;
  var bestScore = 0;
  while ((m = re.exec(html)) !== null) {
    var u = absUrl(m[1], pageUrl);
    if (!u || SKIP_LINK_RE.test(u)) continue;
    var label = (m[2].replace(/<[^>]+>/g, ' ') + ' ' + u).toLowerCase();
    var score = 0;
    if (s && (label.indexOf('s' + sPad + 'e' + epPad) !== -1 || label.indexOf('s' + s + 'e' + ep) !== -1)) score = 5;
    else if (new RegExp('(?:episode|ep|الحلقة|حلقة)[\\s\\-_/:]*0?' + ep + '(?:\\b|[^0-9])', 'i').test(label)) score = 4;
    else if (new RegExp('[\\-/]0?' + ep + '/?$').test(u)) score = 2;
    if (score > bestScore) {
      bestScore = score;
      best = u;
    }
  }
  return best || pageUrl;
}

function applyWatchTransform(url) {
  var u = String(url || '');
  if (CONFIG.watchReplace && CONFIG.watchReplace.length >= 2) {
    for (var i = 0; i < CONFIG.watchReplace.length; i += 2) {
      if (u.indexOf(CONFIG.watchReplace[i]) !== -1) {
        return u.replace(CONFIG.watchReplace[i], CONFIG.watchReplace[i + 1]);
      }
    }
  }
  if (CONFIG.watchSuffix && u.indexOf(CONFIG.watchSuffix) === -1) {
    if (CONFIG.watchSuffix.charAt(0) === '?') return u + CONFIG.watchSuffix;
    return u.replace(/\/$/, '') + CONFIG.watchSuffix;
  }
  return u;
}

function dedupeTitles(list) {
  var out = [];
  var seen = {};
  for (var i = 0; i < list.length; i++) {
    var t = String(list[i] || '').trim();
    var key = t.toLowerCase();
    if (t && !seen[key]) {
      seen[key] = true;
      out.push(t);
    }
  }
  return out;
}

function resolveMeta(tmdbId, mediaType) {
  var raw = String(tmdbId || '').trim();
  if (!raw) return Promise.resolve({ title: '', titles: [], year: '' });
  if (/^https?:\/\//i.test(raw)) return Promise.resolve({ directUrl: raw, title: '', titles: [], year: '' });
  if (/^tt\d+$/i.test(raw)) {
    var stType = mediaType === 'tv' ? 'series' : 'movie';
    return fetchText('https://v3-cinemeta.strem.io/meta/' + stType + '/' + raw + '.json')
      .then(function(r) {
        var j = parseJsonLoose(r.text);
        if (j && j.meta && j.meta.name) {
          var t = String(j.meta.name).trim();
          return { title: t, titles: [t], year: String(j.meta.releaseInfo || j.meta.year || '').slice(0, 4) };
        }
        return { title: raw, titles: [raw], year: '' };
      });
  }
  if (/^\d+$/.test(raw)) {
    var tType = mediaType === 'tv' ? 'tv' : 'movie';
    var enUrl = TMDB_BASE_URL + '/' + tType + '/' + raw + '?api_key=' + TMDB_API_KEY + '&language=en-US';
    var arUrl = TMDB_BASE_URL + '/' + tType + '/' + raw + '?api_key=' + TMDB_API_KEY + '&language=ar-SA';
    return Promise.all([fetchJson(enUrl), fetchJson(arUrl)]).then(function(pair) {
      var enData = pair[0];
      var arData = pair[1];
      if (enData || arData) {
        var enTitle = enData ? (enData.title || enData.name || '') : '';
        var arTitle = arData ? (arData.title || arData.name || '') : '';
        var origTitle = (enData && (enData.original_title || enData.original_name)) ||
                        (arData && (arData.original_title || arData.original_name)) || '';
        var dateStr = (enData && (enData.release_date || enData.first_air_date)) ||
                      (arData && (arData.release_date || arData.first_air_date)) || '';
        var year = dateStr ? String(dateStr).slice(0, 4) : '';
        var titles = CONFIG.preferArabicTitle
          ? dedupeTitles([arTitle, enTitle, origTitle])
          : dedupeTitles([enTitle, arTitle, origTitle]);
        if (titles.length) {
          return { title: titles[0], titles: titles, year: year };
        }
      }
      // Fallback to themoviedb.org HTML og:title if TMDB JSON API is unreachable
      return fetchText('https://www.themoviedb.org/' + tType + '/' + raw)
        .then(function(r) {
          var tm = String(r.text || '').match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i);
          var title = tm ? tm[1].trim() : raw;
          var ym = title.match(/\((\d{4})\)\s*$/);
          var year = ym ? ym[1] : '';
          title = title.replace(/\s*\(\d{4}\)\s*$/, '').trim();
          return { title: title, titles: title ? [title] : [], year: year };
        });
    });
  }
  return Promise.resolve({ title: raw, titles: [raw], year: '' });
}

function searchSiteForTitle(queryTitle, year) {
  var enc = encodeURIComponent(queryTitle);
  var plus = enc.replace(/%20/g, '+');
  var searchPath = CONFIG.searchTemplate.replace('{query}', enc).replace('{queryPlus}', plus);
  var searchUrl = /^https?:\/\//i.test(searchPath) ? searchPath : (CONFIG.baseUrl.replace(/\/$/, '') + searchPath);
  var postBody = CONFIG.searchMethod === 'POST' ? ((CONFIG.postField || 'q') + '=' + enc) : null;
  return fetchText(searchUrl, CONFIG.baseUrl + '/', postBody).then(function(res) {
    if (!res.text) return { searchUrl: searchUrl, matches: [] };
    return {
      searchUrl: res.url || searchUrl,
      matches: findBestLinks(res.text, res.url || searchUrl, queryTitle, year)
    };
  });
}

function searchWithFallbacks(titles, year, idx) {
  if (!titles || idx >= titles.length) return Promise.resolve({ searchUrl: CONFIG.baseUrl + '/', matches: [] });
  return searchSiteForTitle(titles[idx], year).then(function(res) {
    if (res.matches && res.matches.length) return res;
    return searchWithFallbacks(titles, year, idx + 1);
  });
}

function formatResults(found) {
  var list = Object.keys(found).map(function(k) { return found[k]; });
  var full = list.filter(function(s) { return !s.isPreview; });
  if (full.length > 0) list = full;
  list.sort(function(a, b) {
    var d = qualityRank(b.quality) - qualityRank(a.quality);
    return d !== 0 ? d : (Number(b.isHls) - Number(a.isHls));
  });
  return list.map(function(s) {
    return {
      name: CONFIG.name,
      title: CONFIG.name + ' • ' + s.quality + ' [' + (s.isHls ? 'HLS' : 'MP4') + '] • ' + s.label,
      url: s.url,
      quality: s.quality,
      type: 'direct',
      provider: 'ar-' + CONFIG.id,
      headers: s.headers
    };
  });
}

function getStreams(tmdbId, mediaType, season, episode) {
  return resolveMeta(tmdbId, mediaType)
    .then(function(meta) {
      var found = {};
      var visited = {};
      if (meta.directUrl) {
        return collectFromUrl(applyWatchTransform(meta.directUrl), CONFIG.baseUrl + '/', found, 0, visited)
          .then(function() { return formatResults(found); });
      }
      var queryTitles = (meta.titles && meta.titles.length) ? meta.titles : (meta.title ? [meta.title] : []);
      if (!queryTitles.length) return [];

      return searchWithFallbacks(queryTitles, meta.year, 0).then(function(searchRes) {
        var matches = searchRes.matches || [];
        var searchUrl = searchRes.searchUrl || (CONFIG.baseUrl + '/');
        if (!matches.length) return [];
        return Promise.all(matches.map(function(pageUrl) {
          if (mediaType === 'tv' || episode) {
            return fetchText(pageUrl, searchUrl).then(function(pRes) {
              var epUrl = matchEpisodeUrl(pRes.text || '', pRes.url || pageUrl, season, episode);
              return collectFromUrl(applyWatchTransform(epUrl), pageUrl, found, 0, visited);
            });
          }
          return collectFromUrl(applyWatchTransform(pageUrl), searchUrl, found, 0, visited);
        })).then(function() {
          return formatResults(found);
        });
      });
    })
    .catch(function(err) {
      console.error('[' + CONFIG.name + '] Error:', err && err.message ? err.message : err);
      return [];
    });
}

// Export for React Native / Hermes & Node compatibility
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    getStreams: getStreams,
    _internal: {
      unpackPacker: unpackPacker,
      extractSync: extractSync,
      matchEpisodeUrl: matchEpisodeUrl,
      scoreTitleMatch: scoreTitleMatch,
      applyWatchTransform: applyWatchTransform,
      formatResults: formatResults,
      resolveMeta: resolveMeta,
      dedupeTitles: dedupeTitles
    }
  };
} else {
  global.getStreams = getStreams;
}
