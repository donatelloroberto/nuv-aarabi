# Nuv-Aarabi + EN — Nuvio Plugin Repository (v2.3.0)

**43 Hermes/QuickJS-safe Nuvio providers**: 30 Arabic Movie/Series/Drama/Anime scrapers, 12 English Movie/TV scrapers (from `phisher98/nuvio-providers`, GPLv3), and 1 YouTube provider—all instrumented with a structured diagnostic logger.

## Install Raw Manifest in Nuvio

1. Extract this zip into the **root** of `donatelloroberto/nuv-aarabi`.
2. Verify locally and push to GitHub:
   ```powershell
   node test-nuvio-plugins.js
   git add manifest.json providers test-nuvio-plugins.js diagnose-providers.js README_NUVIO.md
   git commit -m "v2.3.0: 43 providers (30 AR + 12 EN + YouTube) with diagnostic logger"
   git push origin main
   ```
3. Import in **Nuvio** → **Settings → Plugins → Add Repository**:
   ```text
   https://raw.githubusercontent.com/donatelloroberto/nuv-aarabi/main/manifest.json
   ```

## Diagnostic Logger (Find Exact Failure Causes)

- **Inside Nuvio**: Every provider logs structured `[NuvioDiag][<id>]` lines with exact failure codes (`META_FAIL`, `HTTP_FAIL`, `CLOUDFLARE_BLOCK`, `SEARCH_NO_MATCH`, `EXTRACT_EMPTY`, `EMPTY_RESULT`, `RUNTIME_ERROR`) and stores the latest 200 runs in `global.__NUVIO_DIAG_LOGS__` (and per-provider `getLastLogs()`).
- **Local PowerShell Diagnostics**: Test any single provider or all 43 providers live and export `nuvio-diagnostics.json`:
  ```powershell
  node diagnose-providers.js --tmdb 27205 --type movie
  node diagnose-providers.js --provider ar-faselhd --tmdb 27205 --type movie
  node diagnose-providers.js --provider en-youtube --tmdb 27205 --type movie
  ```
