# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A Chrome/Edge Manifest V3 extension that runs inside Outlook Web (Microsoft 365) to archive mailboxes (M365 groups or the user's own mailbox) as `.eml` files to a local folder, verify them, optionally delete them from the server, and import them back as *received* mail. Plain JavaScript, no build step, no dependencies, no package.json, no test suite.

Code comments, commit messages and the primary README/docs are in **Portuguese**; keep that convention. English docs (`README.en.md`, `docs/HELP.md`) mirror the Portuguese ones (`README.md`, `docs/AJUDA.md`) and should be updated together.

## Hard rule: no real mail data in the repo

Nothing from the user's real mail or environment goes into the repo. This covers code, comments, docs, examples,
commit messages, tags and release notes. Do not include:
- the user's company or group names, domains, mailbox or group addresses, people's names or Windows user names;
- clients, funds, suppliers, banks or other counterparties seen in the mail;
- subjects, ids, amounts, account or invoice numbers taken from real emails.

**What to use instead:** generic placeholders such as `empresa.com.br`, `grupo@empresa.com.br`, `<você>` / `<you>`, and
generic wording ("seen live in a group mailbox").

**Before every commit:** grep the staged diff and the commit message for names from the session
(`git diff --cached | grep -i -E "<names>"`) and remove any hit.

**If something slipped into history:** tell the user and ask before acting. Force-pushing is not enough: GitHub's
Activity page keeps the old commits reachable, so the repository has to be recreated.

This repository is public, so anything pushed is published for good. Push after every commit.

## Running / developing

- Load unpacked: `chrome://extensions` (or `edge://extensions`) → Developer mode → "Load unpacked" → repo root. Then open/reload `https://outlook.cloud.microsoft`.
- After code changes: right-click the extension icon → "Recarregar extensão e Outlook" (reloads the extension and all Outlook tabs via `onInstalled`). The panel title shows the loaded version, which must match `manifest.json` `version`.
- Bump `version` in `manifest.json` on releases; the README "Status" section tracks what is tested vs. pending manual testing in Outlook.
- Distribution: `instalar.cmd` (wrapper) or `powershell -NoProfile -ExecutionPolicy Bypass -File tools\instalar.ps1 [-Destination <dir>] [-Language pt|en] [-NoOpen] [-Force]` copies `manifest.json`, `src`, `icons`, `_locales`, `docs` to `%LOCALAPPDATA%\OutlookEmailArchiver`, verifies SHA-256 and writes `INSTALAR.txt`/`INSTALL.txt`. If the extension gains a new top-level folder, add it to `$Items` in the script. Keep the script compatible with Windows PowerShell 5.1 (no `??`/ternary) and saved as UTF-8 **with BOM** (5.1 misreads accents otherwise).
- Regenerate icons: `python tools/make_icons.py` (stdlib only).
- The only way to test is manually in a real Outlook Web session. `poc/teste_eml.js` is a DevTools-console snippet from the original proof of concept.

## Architecture

**Script worlds (see `manifest.json` content_scripts — load order matters):**
- `src/auth-hook.js` — MAIN world, `document_start`. Monkey-patches `fetch`/`XMLHttpRequest` to capture the `Authorization` header (plus `x-owa-sessionid`, `x-client-version`) from OWA's own calls to `/owa/service.svc`, keyed by account (`upn` from the JWT) in `window.__ggaAuths`. Saves the unpatched fetch as `window.__ggaFetch` so the extension's own calls aren't captured. Must never break OWA (all hooks wrapped in try/catch).
- `src/version.js` — isolated world; exposes the extension version via `document.documentElement.dataset.ggaVersion` (MAIN world can't read `chrome.runtime`).
- Everything else (`i18n → mime → owa-api → fs → zip → archiver → importer → ui`) — MAIN world, `document_idle`. Each file is an IIFE that registers a module on the shared namespace `window.__gga` (`G.i18n`, `G.mime`, `G.api`, `G.fs`, `G.zip`, `G.archiver`, `G.importer`, `G.ui`) and reads its dependencies from `G` at load time, so the manifest order is the dependency order.
- `src/background.js` — service worker: icon click toggles `__gga.ui` via `chrome.scripting.executeScript` (MAIN world); context-menu reload.

**Shared state on `G`:** `G.cancelled` (stop flag polled by long operations), `G.account` (account chosen in the panel; `owa-api.pickAuth` falls back to same-domain account, then most recent token), `G.metaMode`/`G.metaFetchOff` (fallbacks when the server rejects metadata fields).

**Data flow:**
- Archive (`archiver.js`): FindItem with server-side date filter → GetItem with MimeContent in batches of 5, N in parallel (`pool`) → `fs.writeVerified` (re-reads file and checks SHA-256) → append to `manifest.jsonl` → optional metadata refresh, period `.zip`, and removal (only of verified items, after confirmation). Resuming is cheap because existing manifest keys are skipped. Item key = `keyOf(folder, message_id, received)`.
- Import (`importer.js`): reads `.eml` headers and the manifest (also from inside `.zip`), dedupes by Message-ID per destination folder, CreateItem with MimeContent + extended props so items appear as received.
- `manifest.jsonl` is append-only with event lines `archived` / `meta` (last wins) / `removed`; schema documented in README. Metadata not present in the `.eml` (categories, flag, importance, read state) lives only in the manifest.
- `fs.js` uses the File System Access API; the chosen directory handle is persisted in IndexedDB.
- `zip.js` is a hand-written streaming ZIP writer/reader (CompressionStream/DecompressionStream, CRC-32, ZIP64) — no libraries.

**UI (`ui.js`):** panel in Shadow DOM built with a small `h(tag, props, ...kids)` helper. **Never use `innerHTML`** — OWA enforces Trusted Types. Preferences persist in `localStorage` under the `gga.` prefix.

**i18n (`i18n.js`):** all user-visible strings and log messages go through `t(key, vars)` with `{var}` placeholders; every key must exist in both `pt` and `en` in `DICT`. Errors are created with `err(CODE, msg)` and logic must test `e.code` (`CANCELLED`, `NOACCESS`, `RETRIES`, `SESSION`, …), never the message text. Chrome-level strings (extension name, menu) are in `_locales/{en,pt_BR}/messages.json`.

## OWA API gotchas (undocumented internal API, `src/owa-api.js`)

- Every request must send `prefer: IdType="EntryId"`; otherwise immutable IDs (`AAkA…`) come back and Move/Delete fail with `ErrorItemNotFound`.
- Group mailboxes: set `x-owa-explicitlogonuser` and `x-anchormailbox` to the group address.
- FindFolder needs `BaseShape: 'Default'` (with `IdOnly`, `DisplayName` is missing).
- To create mail as received (not draft): set `PR_MESSAGE_FLAGS` (0x0E07) without the unsent bit (8); dates go in 0x0E06 and 0x0039.
- 401/440 responses mean the token expired: `call` waits for OWA to issue a fresh one (user clicks any folder) and retries.
- If Microsoft changes OWA, capture a HAR of the equivalent action in the real UI and compare. Never commit `.har` files or token/cookie/canary values.
- Office.js, Graph, EWS and REST v2 were ruled out (can't export group MIME / import EML as received / decommissioned) — don't suggest migrating to them.
