# Local-first, single-user web app with no backend

The app is a personal finance tool for one person, used from a browser, with all data stored locally in the browser (IndexedDB). We chose local-first over a hosted backend because the data is personal and single-user, it removes the need for servers, auth, and deploy, and it keeps the spreadsheet-like immediacy that the tool replaces.

**Considered Options**: hosted SPA + API + Postgres (heavier; needs auth and deploy); desktop app via Tauri (deferred); plain `localStorage` (rejected: too small, no indexing, synchronous).

**Consequences**: data lives on one device/browser; backup/export is mandatory from day 1; cross-device sync is out of scope for the MVP.
