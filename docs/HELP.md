# Outlook Email Archiver: user guide

*Versão em português: [AJUDA.md](AJUDA.md)*

This guide shows how to **archive** emails (save them as `.eml` files on your computer or a network share and, if you
want, remove them from the mailbox) and how to **restore** archived emails.

---

## 1. Before you start

* Use **Chrome** or **Edge** with the extension installed. The easiest way is to double-click `instalar.cmd` and
  follow the `INSTALL.txt` it opens (details in the [README](../README.en.md#installation)).
* Open **Outlook on the web**: <https://outlook.cloud.microsoft> (it also works on `outlook.office.com` and `outlook.office365.com`).
* To archive a **group**, you must be a **member** of it. If you were just added, wait about 15 minutes.
* Have a **destination folder** with enough space. For reference, 736 emails from one group took 369 MB.

## 2. Opening the panel

Click the extension icon in the browser toolbar, or the round **GA** button in the bottom-right corner of Outlook.

At the top of the panel:
* **PT | EN:** the language of the panel and the log. The first time, it follows the browser language. When you change
  it, Outlook reloads with the panel in the new language. It cannot be changed while an archive is running.
* **Outlook session:** shows your account with a green dot. If it says "waiting", **click any Outlook folder** (for
  example, the Inbox) and the session is captured right away.
* **Group | My mailbox:** where to archive from, or where to import to.
* **Speed:** how many batches run at the same time. Use **4** day to day, or **8** for large volumes.
  If errors with "429" show up in the log, lower it.

## 3. Choosing the source

### Group
* Pick the group from the list. The first time the panel opens, it looks up the groups you are a member of on its own.
  Until that lookup works, the list shows recently used groups.
  Each Microsoft 365 account has its own list: when you sign in with another account, the panel shows that account's groups.
* **My groups** refreshes the list, for example after you join a new group.
* For a group, its **Inbox** is archived, which is where the group's conversations are kept.
* For a group that is not in the list, choose **"Other address…"** and type the full address.

### My mailbox
* Pick a **folder** (the number in parentheses is the item count) or **"All mail folders"**.
* **"All mail folders"** skips the system folders: Deleted Items, Junk Email, Drafts, Outbox and Conversation History.
  In the list they are marked **"· system"**, and you can still pick one of them on its own.
* **↻** reloads the folder list, for example after you create a new folder.

## 4. Archiving

1. **Archive** tab.
2. Fill in **From** and **To**. "To" is inclusive: 11/23 to 11/27 takes all five days.
3. Click **Simulate**. It shows how many emails there are in each month and how many are already archived in the chosen
   folder. **It does not save or remove anything.**
4. **Choose folder…:** select the destination folder (e.g. `D:\Email-Archive`).
   * The panel remembers the last folder used.
   * The browser may ask you to **allow editing** of the folder. Click **Allow**.
5. Click **Archive**.
   * The bar and the text below it show the progress, e.g. "Archiving sales: 340/736 … · 4.0/s".
   * At the end, the log shows **"N saved and verified, M already in the folder, 0 failed"**.

### Archive options
* **Update categories/flag of already archived emails:** for emails already in the folder, it reads the
  **categories**, the **flag** (with its dates), the **importance** and the **read/unread** state again, without downloading
  the `.eml`, and records them in the manifest. Use it to complete archives made before v0.3, or when someone changed
  categories or flags after archiving. It only works while the email is still in the mailbox, that is, **before** removal.
* **Create a .zip of the range:** at the end, it creates `<mailbox>_<from>-<to>.zip` (e.g.
  `sales_20261123-20261127.zip`) in the destination folder, with the range's `.eml` files and a manifest for them.
  * Each file is verified (SHA-256) before going into the zip, and the zip is read back at the end.
  * The individual files stay in the folder. The zip is a handy copy to store or send.
  * Zips over 4 GB or with more than 65,535 emails use ZIP64, which Windows 10/11 opens normally.
  * The zip is created **before** removal. Running the same range again replaces it with the updated version.

**Can I stop it?** Yes. Click **Stop**, or close the tab if you have to. Everything already saved is recorded.
Running again **with the same folder and the same range** resumes where it stopped and skips what is already archived.

### Archive and remove from the mailbox
1. Check **"Remove from the mailbox after saving and verifying"**.
2. Choose where the removed emails go (the list is only enabled when the option is checked):
   * **to Deleted Items (recoverable):** recommended. You can still recover them in Outlook itself.
   * **to Recoverable Items:** they also leave Deleted Items. Only an administrator can recover them, for a limited
     time (usually 14 days).
3. Click **Archive**. When saving finishes, a red box asks for confirmation: **"Remove N emails from …?"**.
   Click **Confirm removal** or **Cancel**.

Only emails that **were saved and verified** in this run, or that were already archived in the folder, are removed.
If saving an email fails, that email is **not** removed.

> **Tip:** run it first **without** removal, check the files, then run again **with** removal. It downloads nothing
> new, it only removes.

## 5. Importing (restoring)

1. At the top, choose **Group** (and which group) or **My mailbox**.
2. **Import** tab.
3. Choose what to import:
   * **Choose folder…:** an archive folder, e.g. `D:\Email-Archive\sales`. It reads every `.eml` in its
     subfolders, plus the `manifest.jsonl`.
   * **.eml/.zip files…:** individual `.eml` files, or one or more **`.zip` files created by the extension**. The zip
     is read directly, with no need to extract it, along with the manifest inside it.
4. **My mailbox:** choose the **destination folder**.
   * **"Original folder (from manifest.jsonl)":** each email goes back to the folder it came from, which is created if it
     no longer exists. An `.eml` that is not in any manifest goes to an **"Imported"** folder, created if needed.
   * Or pick a specific folder.
   * For **groups**, emails always go to the group's Inbox.
5. **Mark as read** only applies to files without a manifest. With a manifest, each email comes back as it was: read or
   unread, with its **categories** and **flag** (flagged or completed, with the dates).
6. Click **Import**.

Emails come back **as received**, with the original sender, date, time and attachments. If an email **already exists**
in the destination (same Message-ID), it is **skipped**, so you can run the import again without creating duplicates.

## 6. The log

* It is in the **"▸ Log (N lines)"** section at the bottom of the panel. Click to open or close it.
* It **opens by itself** when an **ERROR**, a **FAILED** item or a **Warning** shows up.
* **Copy log** copies everything to the clipboard.
* **Save log** writes `<destination folder>/logs/gga_log_<date_time>.txt`, or downloads the file if no folder was chosen.
* **Clear log** clears the log on screen. Save it first if you want to keep it.
* You can select the text with the mouse, or click the log and press **Ctrl+A** and **Ctrl+C**.
* You can change the height of the log by dragging its bottom-right corner.

## 7. Good practices

* **Work by date range**, e.g. one month at a time for large groups. It is easier to check and to resume.
* **Always use the same destination folder** for the same mailbox, because it keeps track of what was done (`manifest.jsonl`).
* **Do not rename or move** the `.eml` files inside the archive folder. The manifest points to them.
* **Keep the archive somewhere with backup**, such as a file server or the company's OneDrive/SharePoint, before removing
  anything from the mailbox.
* **Save the log** of every archive run with removal. It is the record of what was done.

## 8. Common problems

| Message or symptom | What to do |
|---|---|
| "Outlook session: waiting" | Click any Outlook folder. |
| "no access to mailbox …: you must be a MEMBER of the group" | Ask to be added to the group and wait about 15 min. |
| "Choose the destination folder" | Click **Choose folder…** before Archive. |
| "No write permission on the folder" | Click Archive again and choose **Allow** in the browser prompt. |
| Errors with **429** in the log | Microsoft is throttling: lower the **Speed** and run again (it resumes where it stopped). |
| "too many failed attempts" | Temporary instability. Run again. If it persists, save the log and send it to support. |
| The panel does not show up or is outdated | Right-click the icon → **Reload extension and Outlook**. |
| The group list does not load | Use "Other address…" and type the group address. |
| An imported email does not show up | Check whether the log says "already existed (skipped)": it was already in the destination. |

## 9. FAQ

**What opens `.eml` files?**
Classic Outlook (double-click), Thunderbird or any email reader. They are the complete original email.

**What happens to conversations, categories and flags?**
* **Conversations:** Outlook groups conversations using the email headers (`In-Reply-To`, `References`, `Thread-Index`),
  which are kept in full in the `.eml`. When imported back, conversations should regroup on their own.
* **Categories, flag, importance and read state:** these live in Exchange, not in the `.eml`. That is why the extension
  saves them in `manifest.jsonl` and restores them on import.
* **Category colors:** they belong to each mailbox's category list. If the destination mailbox has no category with that
  name, the email comes back with the category but without a color, until someone creates it with the same name.
* **Opening the `.eml` directly** (classic Outlook, Thunderbird), categories and flags do not show. They only come back
  through the extension's import.

**I archived before v0.3. Can I get the categories of those emails?**
Yes, as long as they are still in the mailbox. Run the archive for the same range, in the same folder, with
**"Update categories/flag of already archived emails"** checked. It downloads nothing new, it only completes the manifest.
**Simulate** tells you how many archived emails are missing this data.

**Are calendar, contacts and tasks archived?**
No. Only mail folders.

**Can anyone else see my files?**
No. Everything happens in your browser: the Outlook token is never saved or sent, and the files go straight to the folder
you chose.
