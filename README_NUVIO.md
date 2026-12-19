# Nuv-Aarabi — Nuvio Plugin Repository (v2.1.0)

Upgraded, debugged Nuvio plugin repository converted from `donatelloroberto/nuv-aarabi` (30 Arabic Movie, Series, Turkish/Asian Drama, and Anime providers), aligned with `phisher98/nuvio-providers` runtime conventions.

## Install Raw Manifest in Nuvio

1. Extract this zip into the **root** of `donatelloroberto/nuv-aarabi`.
2. Verify locally and push to GitHub:
   ```powershell
   node test-nuvio-plugins.js
   git add manifest.json providers test-nuvio-plugins.js README_NUVIO.md
   git commit -m "Add Nuvio manifest.json and 30 Hermes-safe Arabic providers (v2.1.0)"
   git push origin main
   ```
3. In **Nuvio**, go to **Settings → Plugins → Add Repository** (or your Nuvio Account Dashboard → Plugins) and paste:
   ```text
   https://raw.githubusercontent.com/donatelloroberto/nuv-aarabi/main/manifest.json
   ```

## Bugs Fixed & v2.1.0 Upgrades
- **Strict Nuvio manifest schema**: All 30 entries use `supportedTypes` restricted to `["movie", "tv"]` (anime-focused providers marked `"limited": true`).
- **Dual React Native/Hermes export guard**: Every provider exports via `module.exports` with a `global.getStreams` fallback, and uses 100% pure Promise chains (zero `async`/`await`, zero Node built-ins).
- **Standardized stream objects**: Every stream includes `provider` (matching `manifest.json` scraper `id`) and `type: 'direct'` alongside `name`, `title`, `url`, `quality`, and `headers`.
- **TMDB v3 JSON + Arabic Title Resolution**: Queries TMDB v3 in both `en-US` and `ar-SA` (automatically falling back across English, Arabic, and original titles when searching, with Arabic-first priority on Arabic/Turkish-only sites like LarozaTV, CimaLight, Bristege, ShahidWBas, 3isk, Krmzy, and Eseek), plus `themoviedb.org` HTML scrape fallback.
- **Fixed broken/typo domains & trailing slashes**: Fixed `CimaClub` (`cimacub.com` → `cimaclub.com`), stripped trailing slashes from `EgyDead` (`https://egydead.life`) and `Shahid4u` (`https://shahheed4u.co`), normalized `Aia2tv 2` → `asia2tv`.
- **Full Embed Resolver Suite + Proxy Fallback**: Base-62 Dean Edwards unpacker, Uqload, VOE, DoodStream, MixDrop, Vidbom/Vidshare/Govid/StreamWish/VidHide/Filemoon, plus automatic Cloudflare fallback to `faselhd-unified-one.vercel.app/api/fetch` on `faselhd.js`.
