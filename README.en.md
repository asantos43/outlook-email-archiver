# Outlook Email Archiver

*Versão em português: [README.md](README.md)*

A Chrome/Edge extension that runs inside **Outlook on the web** to **archive and restore Microsoft 365 email**.

* **Archive:** downloads the emails of a **Microsoft 365 group** or of **your own mailbox** (folders and subfolders), by
  date range, as `.eml` files. The files hold the complete original MIME: headers, attachments and Message-ID.
* **Verify:** each file is read back from disk and checked with SHA-256 before it is added to `manifest.jsonl`.
* **Remove (optional):** only removes from the mailbox what was saved and verified, and asks for confirmation first.
* **Import back:** `.eml` files come back as **received emails** (not drafts), with the original date and read state,
  categories and flag. In your mailbox they can go back to their original folder. Anything already in the destination is
  skipped by Message-ID.
* **Zip (optional):** creates a `.zip` of the archived range. Import reads `.zip` files directly.

> **How to use it:** see the full guide in **[docs/HELP.md](docs/HELP.md)** (in Portuguese: [docs/AJUDA.md](docs/AJUDA.md)).
>
> **Languages:** the panel and the log are available in **English and Portuguese**. The language follows the browser and
> can be changed with the PT/EN selector in the panel.

---

## Installation

### With the script (recommended)

1. Download the version `.zip` from [Releases](https://github.com/asantos43/outlook-email-archiver/releases) and
   extract it, or use the repository. Double-click **`instalar.cmd`** at the root of the folder. If you prefer PowerShell:
   `powershell -NoProfile -ExecutionPolicy Bypass -File tools\instalar.ps1 -Language en`
2. The script copies the extension to **`%LOCALAPPDATA%\OutlookEmailArchiver`**, verifies every file with SHA-256,
   copies the folder path to the clipboard and opens **`INSTALL.txt`** (or `INSTALAR.txt` on a Portuguese Windows),
   with step-by-step instructions for Chrome and Edge.
3. Follow the instructions: in `chrome://extensions` (in Edge: `edge://extensions`), turn on **Developer mode**, click
   **Load unpacked** and choose that folder.

Script options: `-Destination <folder>` (another destination folder), `-Language pt|en` (language of the instructions;
defaults to the Windows language), `-NoOpen` (do not open the instructions) and `-Force` (accept a folder that already
has other files). It only copies what the extension needs (`manifest.json`, `src`, `icons`, `_locales` and `docs`) and
works in Windows PowerShell 5.1 and PowerShell 7.

**Updating:** run the script again (it replaces the files in the same folder), then right-click the icon in the browser
and choose **"Reload extension and Outlook"**. Do not move or delete the installed folder: the browser loads the
extension straight from it.

### Straight from the repository (for development)

1. Open `chrome://extensions` (in Edge: `edge://extensions`) and turn on **Developer mode**.
2. Click **Load unpacked** and choose the repository folder.
3. Open or reload (F5) Outlook on the web at `https://outlook.cloud.microsoft` (it also works on `outlook.office.com`
   and `outlook.office365.com`).
4. Click the extension icon (an archive box with an envelope) or the **GA** button in the bottom-right corner.

**Updating after a code change:** right-click the icon and choose **"Reload extension and Outlook"**.
The loaded version is shown in the panel title; it should match `version` in `manifest.json`.

## Requirements

* Chrome or Edge 111 or later (writing to a local folder uses the File System Access API).
* Signed in to Outlook on the web with the Microsoft 365 account.
* For groups: being a **member** of the group.

## Archive layout

```
<chosen folder>/
├── <group>/                         e.g. sales/
│   ├── 2026-11/2026-11-27_142233_<subject>_<hash>.eml
│   └── manifest.jsonl
├── <you>/                           e.g. john.smith/
│   ├── Inbox/2026-11/…eml
│   ├── Inbox/Phishing/2026-11/…eml
│   └── manifest.jsonl
├── <mailbox>_<YYYYMMDD>-<YYYYMMDD>.zip   ("Create a .zip of the range")
└── logs/gga_log_<date_time>.txt     ("Save log" button)
```

`manifest.jsonl` has one line per event:
* `{"type":"archived", key, mailbox, folder, message_id, received, sent, subject, from, has_attachments, file, bytes, sha256, archived_at, is_read, categories, flag, importance}`
  * `flag` = `null` or `{status: "Flagged"|"Complete", start, due, completed}`
* `{"type":"meta", key, categories, flag, importance, is_read, at}`: metadata update for an archived email (the last one wins)
* `{"type":"removed", key, mailbox, delete_type, at}`

## How it works

| File | Role |
|---|---|
| `src/auth-hook.js` | Runs before Outlook on the web loads (MAIN world). Keeps the `Authorization` header of OWA's own calls, per account (`upn` from the token). **Nothing leaves the browser.** |
| `src/i18n.js` | Panel and log strings in English and Portuguese (`G.t(key, vars)`). Errors carry a code (`CANCELLED`, `NOACCESS`, `RETRIES`, `SESSION`) so the logic does not depend on the language. |
| `_locales/` | Extension name, description and menu in Chrome (`en` and `pt_BR`). |
| `src/version.js` | Isolated world: publishes the extension version to the panel. |
| `src/owa-api.js` | Calls to `/owa/service.svc`: FindItem (server-side date filter), GetItem with MimeContent, CreateItem with MimeContent and `PR_MESSAGE_FLAGS`, DeleteItem, FindFolder/CreateFolder, group list. |
| `src/mime.js` | MIME helpers: `.eml` headers (Message-ID, dates, subject), base64, SHA-256 and safe file names. |
| `src/fs.js` | Verified writes, manifest reading and the remembered folder (handle in IndexedDB). |
| `src/zip.js` | Streaming ZIP writer (deflate via `CompressionStream`, CRC-32, ZIP64) and ZIP reader (`DecompressionStream`), no dependencies. |
| `src/archiver.js` | List by range → batches of 5 with N in parallel → save, verify and record (with categories, flag, importance and read state) → refresh metadata of archived emails (optional) → zip (optional) → removal (optional). |
| `src/importer.js` | Reads headers and manifest (also from inside `.zip` files) → deduplicates per destination folder → creates in parallel, with categories and flag. |
| `src/ui.js` | Panel in Shadow DOM, built without innerHTML (OWA uses Trusted Types). |
| `src/background.js` | Icon click (open/close the panel) and the "Reload extension and Outlook" menu. |
| `instalar.cmd`, `tools/instalar.ps1` | Distribution: copy the extension to a user folder, verify it with SHA-256 and create the install instructions (`INSTALAR.txt` / `INSTALL.txt`). |
| `tools/make_icons.py` | Generates the PNG icons with no dependencies: `python tools/make_icons.py`. |
| `poc/teste_eml.js` | Console snippet used to validate the approach before the extension. |

**OWA API notes (undocumented):**
* Groups: `x-owa-explicitlogonuser` and `x-anchormailbox` headers set to the group address.
* Always send `prefer: IdType="EntryId"`. Without it you get immutable IDs (`AAkA…`) and Move/Delete fail with `ErrorItemNotFound`.
* In FindFolder, use `BaseShape: 'Default'`; with `IdOnly`, `DisplayName` is not returned.
* To create a received email instead of a draft, set `PR_MESSAGE_FLAGS` (0x0E07) without bit 8 (unsent). Dates go in 0x0E06 and 0x0039.
* Flags: the native `Flag` field is tried first, then `PR_FLAG_STATUS` (0x1090), then none (with a warning in the log).
* If Microsoft changes Outlook on the web, capture a HAR (F12 → Network) of an equivalent action and compare.

**Why not an official add-in:**
* Office.js only exports the open item;
* Graph does not expose group MIME and does not import EML as a received email;
* EWS and REST v2 have been turned off in Exchange Online.

## Measured performance

| Test | Result |
|---|---|
| List a range in a 112,000-item group | under 1 s (server-side date filter) |
| Archive, 1 at a time (v0.1) | ~1.4 emails/s |
| Archive, 4 in parallel | 736 emails / 369 MB in 184 s (~4/s) |
| Archive, 8 in parallel | 854 emails in 119 s (~7/s), 0 failures |
| Resume an already archived range | under 1 s (nothing is downloaded again) |
| Zip (36 real emails) | 4.7 MB → 2.85 MB; CRCs confirmed by Python's zipfile |

## Security

* The Outlook token is only used inside the tab itself and is never saved or sent anywhere.
* Never share the values of `Authorization`, `Cookie` and `x-owa-canary`, nor `.har` files.
* Archived `.eml` files contain the complete emails. Protect the archive folder as carefully as the mailbox itself.

## License

[Mozilla Public License 2.0](LICENSE).
