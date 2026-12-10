// Arquivar: caixa (grupo ou a do usuário) + pastas + período -> .eml + manifest.jsonl; remoção opcional após conferência.
// Estrutura:  grupo:      <pasta>/<alias>/<AAAA-MM>/*.eml
//             sua caixa:  <pasta>/<alias>/<Pasta/Subpasta>/<AAAA-MM>/*.eml
// Metadados que não estão no .eml (categorias, sinalizador, importância, lido) vão no manifesto.
(() => {
  const G = (window.__gga = window.__gga || {});
  const { normId, b64ToBytes, sha256, safeName } = G.mime;
  const { t, err } = G.i18n;
  const PROPS = ['Subject', 'DateTimeReceived', 'DateTimeSent', 'IsRead', 'InternetMessageId', 'HasAttachments', 'From', 'Size'];
  const META_PROPS = ['Categories', 'Flag', 'Importance'];
  const MANIFEST = 'manifest.jsonl';
  const BATCH = 5;                                       // itens por GetItem com MIME (pode ser grande)
  const META_BATCH = 50;                                 // itens por GetItem só de metadados
  // chave estável de um e-mail arquivado; entradas antigas (só grupos) não tinham "folder" = Inbox
  const keyOf = (folder, mid, recv) => `${folder || 'Inbox'}|${normId(mid)}|${new Date(recv).toISOString()}`;

  // ---- metadados ----
  function metaOf(m) {
    const f = m.Flag, st = f && f.FlagStatus;
    return {
      categories: Array.isArray(m.Categories) ? m.Categories.filter(Boolean) : [],
      flag: st && st !== 'NotFlagged' ? { status: st, start: f.StartDate || null, due: f.DueDate || null, completed: f.CompleteDate || null } : null,
      importance: m.Importance || null,
      is_read: !!m.IsRead,
    };
  }
  const metaSig = (o) => JSON.stringify([o.categories || [], o.flag || null, o.importance || null, !!o.is_read]);
  const hasMeta = (o) => Array.isArray(o.categories);

  // GetItem pedindo também os metadados; se o servidor recusar esses campos, segue sem eles (avisa uma vez).
  async function getItemsWithMeta(ids, mailbox, withMime, base) {
    if (G.metaFetchOff) return G.api.getItems(ids, mailbox, withMime, base);
    try {
      const res = await G.api.getItems(ids, mailbox, withMime, [...base, ...META_PROPS]);
      if (!res.every((r) => r.error)) return res;
      throw new Error(res[0].error);
    } catch (e) {
      if (e.code) throw e;                               // cancelado / sem acesso / tentativas esgotadas
      const res = await G.api.getItems(ids, mailbox, withMime, base);       // confirma que o problema eram os campos extras
      if (res.every((r) => r.error)) throw e;
      G.metaFetchOff = true;
      G.ui.log(t('metaRefusedArchive', { err: e.message }));
      return res;
    }
  }

  async function loadManifest(gdir) {
    const archived = new Map(), metas = [];
    for (const line of (await G.fs.readText(gdir, MANIFEST)).split('\n')) {
      if (!line.trim()) continue;
      try {
        const o = JSON.parse(line);
        if (o.type === 'archived') archived.set(keyOf(o.folder, o.message_id, o.received), o);
        else if (o.type === 'meta') metas.push(o);
      } catch (e) {}
    }
    for (const m of metas) {                             // atualizações de metadados: a última vence
      const e = archived.get(m.key);
      if (!e) continue;
      for (const k of ['categories', 'flag', 'importance', 'is_read']) if (k in m) e[k] = m[k];
      e.meta_at = m.at;
    }
    return archived;
  }

  // Executa tarefas com no máximo n em paralelo.
  async function pool(items, n, worker) {
    let next = 0;
    const run = async () => { while (next < items.length && !G.cancelled) { const i = next++; await worker(items[i], i); } };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(n, items.length)) }, run));
  }

  const ymd = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const secs = (t0) => ((Date.now() - t0) / 1000).toFixed(0);

  async function archive({ mailbox, label, folders, from, to, dir, simulate, remove, deleteType, concurrency, refreshMeta, makeZip }) {
    const ui = G.ui;
    const isGroup = !!mailbox;
    if (isGroup) {
      const inbox = await G.api.inboxId(mailbox);
      folders = [{ id: inbox.id, path: 'Inbox', total: inbox.total }];
    }
    ui.log(t('listing', { label, n: folders.length, from: from.toLocaleDateString(), to: new Date(to - 1).toLocaleDateString() }));

    const list = [];                                     // {it, folder}
    for (const f of folders) {
      if (G.cancelled) break;
      const items = await G.api.findRange(f.id, mailbox, from, to, ['InternetMessageId'],
        (scanned, found) => ui.status(t('listingFolder', { f: f.path, n: found })));
      items.forEach((it) => list.push({ it, folder: f.path }));
      if (items.length && !isGroup) ui.log(`  ${f.path}: ${items.length}`);
    }
    ui.log(t('inRange', { n: list.length }));

    // só cria <pasta>/<caixa> quando houver o que gravar (simulação e período vazio não criam nada)
    const dirName = safeName(label, 80);
    const empty = { total: 0, saved: 0, skipped: 0, failed: 0, metaUpdated: 0, removed: 0, removeFailed: 0 };
    if (!simulate && !list.length) return empty;
    const gdir = !dir ? null : simulate ? await G.fs.subdirIfExists(dir, [dirName]) : await G.fs.subdir(dir, [dirName]);
    const archived = gdir ? await loadManifest(gdir) : new Map();

    if (simulate) {
      const byMonth = {};
      let already = 0, noMeta = 0;
      for (const { it, folder } of list) {
        const m = it.DateTimeReceived.slice(0, 7);
        byMonth[m] = (byMonth[m] || 0) + 1;
        const prev = archived.get(keyOf(folder, it.InternetMessageId, it.DateTimeReceived));
        if (prev) { already++; if (!hasMeta(prev)) noMeta++; }
      }
      Object.keys(byMonth).sort().forEach((m) => ui.log(`  ${m}: ${byMonth[m]}`));
      ui.log(t('simResult', { n: list.length, already: gdir ? t('simAlready', { n: already }) : '', nometa: noMeta ? t('simNoMeta', { n: noMeta }) : '' }));
      return { total: list.length };
    }

    const verified = [];                                 // conferidos no disco: os únicos elegíveis para remoção
    const skippedRefs = [];                              // já arquivados (candidatos a atualizar metadados)
    let saved = 0, skipped = 0, failed = 0, done = 0;
    let manifestQueue = Promise.resolve();               // gravações no manifesto em série
    const appendManifest = async (lines) => { if (!lines.length) return; manifestQueue = manifestQueue.then(() => G.fs.appendLines(gdir, MANIFEST, lines)); await manifestQueue; };
    const t0 = Date.now();
    const batches = [];
    for (let i = 0; i < list.length; i += BATCH) batches.push(list.slice(i, i + BATCH));

    await pool(batches, concurrency || 4, async (batch) => {
      const need = [];
      for (const { it, folder } of batch) {
        const key = keyOf(folder, it.InternetMessageId, it.DateTimeReceived);
        const prev = archived.get(key);
        if (prev && (await G.fs.existsWithSize(gdir, prev.file, prev.bytes))) {
          verified.push({ id: it.ItemId.Id, key }); skippedRefs.push({ id: it.ItemId.Id, key }); skipped++;
        } else need.push({ it, folder, key });
      }
      const lines = [];
      if (need.length) {
        let res;
        try { res = await getItemsWithMeta(need.map((n) => n.it.ItemId.Id), mailbox, true, PROPS); }
        catch (e) { res = need.map(() => ({ error: e.message })); }
        for (let j = 0; j < need.length; j++) {
          const { it, folder, key } = need[j], r = res[j];
          try {
            if (r.error) throw new Error(r.error);
            const m = r.item;
            if (!m.MimeContent?.Value) throw new Error(t('noMime'));
            const bytes = b64ToBytes(m.MimeContent.Value);
            const recv = m.DateTimeReceived;
            const tag = (await sha256(new TextEncoder().encode(key))).slice(0, 8);
            const folderPart = isGroup ? '' : folder.split('/').map((s) => safeName(s, 60)).join('/') + '/';
            const file = `${folderPart}${recv.slice(0, 7)}/${recv.slice(0, 10)}_${recv.slice(11, 19).replace(/:/g, '')}_${safeName(m.Subject)}_${tag}.eml`;
            const w = await G.fs.writeVerified(gdir, file, bytes);
            const entry = {
              type: 'archived', key, mailbox: mailbox || label, folder, message_id: m.InternetMessageId || null, received: recv,
              sent: m.DateTimeSent || null, subject: m.Subject || '', from: m.From?.Mailbox?.EmailAddress || null,
              has_attachments: !!m.HasAttachments, file, bytes: w.size, sha256: w.sha256, archived_at: new Date().toISOString(),
              ...(G.metaFetchOff ? { is_read: !!m.IsRead } : metaOf(m)),
            };
            lines.push(entry); archived.set(key, entry);
            verified.push({ id: it.ItemId.Id, key }); saved++;
          } catch (e) { failed++; ui.log(t('failedItem', { f: folder, d: it.DateTimeReceived, mid: it.InternetMessageId || '', err: e.message })); }
        }
      }
      await appendManifest(lines);
      done = saved + skipped + failed;
      const rate = (done / Math.max(1, (Date.now() - t0) / 1000)).toFixed(1);
      ui.progress(done, list.length, t('archivingProgress', { label, done, total: list.length, saved, skipped, failed, rate }));
    });
    await manifestQueue;
    if (G.cancelled) ui.log(t('interruptedArchive'));
    ui.log(t('archiveSummary', { saved, skipped, failed, s: secs(t0) }));

    // ---- atualizar metadados dos já arquivados (só lê do servidor; não baixa o .eml de novo) ----
    let metaUpdated = 0;
    if (refreshMeta && skippedRefs.length && !G.cancelled) {
      ui.log(t('metaStart', { n: skippedRefs.length }));
      const chunks = [];
      for (let i = 0; i < skippedRefs.length; i += META_BATCH) chunks.push(skippedRefs.slice(i, i + META_BATCH));
      let checked = 0;
      await pool(chunks, concurrency || 4, async (chunk) => {
        let res;
        try { res = await getItemsWithMeta(chunk.map((c) => c.id), mailbox, false, ['IsRead']); }
        catch (e) { ui.log(t('metaReadFailed', { err: e.message })); return; }
        const lines = [];
        chunk.forEach((c, i) => {
          const r = res[i];
          if (!r || r.error) return;
          const prev = archived.get(c.key);
          if (!prev) return;
          let meta;
          if (G.metaFetchOff) {                          // servidor sem categorias/sinalizador: só o estado de lido
            meta = { is_read: !!r.item.IsRead };
            if (prev.is_read === meta.is_read) return;
          } else {
            meta = metaOf(r.item);
            if (hasMeta(prev) && metaSig(prev) === metaSig(meta)) return;              // nada mudou
          }
          lines.push({ type: 'meta', key: c.key, ...meta, at: new Date().toISOString() });
          Object.assign(prev, meta); metaUpdated++;
        });
        await appendManifest(lines);
        checked += chunk.length;
        ui.progress(checked, skippedRefs.length, t('metaProgress', { c: checked, n: skippedRefs.length, u: metaUpdated }));
      });
      await manifestQueue;
      ui.log(t('metaSummary', { u: metaUpdated, k: skippedRefs.length - metaUpdated }));
    }

    // ---- .zip do período (além dos arquivos soltos) ----
    if (makeZip && verified.length && !G.cancelled) {
      const name = `${dirName}_${ymd(from)}-${ymd(new Date(to - 1))}.zip`;
      ui.log(t('zipStart', { name, n: verified.length }));
      const zt0 = Date.now();
      const zfh = await dir.getFileHandle(name, { create: true });
      const zw = new G.zip.ZipWriter(await zfh.createWritable());
      const keys = new Set(verified.map((v) => v.key));
      const entries = [...archived.entries()].filter(([k]) => keys.has(k)).map(([, e]) => e);
      let zdone = 0;
      try {
        for (const e of entries) {
          if (G.cancelled) throw err('CANCELLED', t('cancelled'));
          const bytes = new Uint8Array(await (await (await G.fs.fileAt(gdir, e.file)).getFile()).arrayBuffer());
          if ((await sha256(bytes)) !== e.sha256) throw new Error(t('zipChanged', { f: e.file }));
          await zw.add(`${dirName}/${e.file}`, bytes, new Date(e.received));
          ui.progress(++zdone, entries.length, t('zipProgress', { d: zdone, n: entries.length }));
        }
        // manifesto só com os e-mails do .zip (com os metadados atuais)
        const man = entries.map((e) => JSON.stringify(e)).join('\n') + '\n';
        await zw.add(`${dirName}/manifest.jsonl`, new TextEncoder().encode(man), new Date());
        const z = await zw.close();
        // conferência: relê o diretório central e confere a quantidade de itens
        const check = await G.zip.readZip(await zfh.getFile());
        if (check.length !== entries.length + 1) throw new Error(t('zipCheckFailed', { got: check.length, exp: entries.length + 1 }));
        ui.log(t('zipDone', { name, mb: (z.bytes / 1e6).toFixed(1), n: entries.length, s: secs(zt0) }));
      } catch (e) {
        try { await zw.w.abort(); } catch (x) {}
        ui.log(t('zipFailed', { err: e.message }));
      }
    }

    let removed = 0, removeFailed = 0;
    if (remove && verified.length && !G.cancelled) {
      const where = deleteType === 'SoftDelete' ? t('whereSoft') : t('whereDeleted');
      const yes = await ui.confirm(t('confirmRemove', { n: verified.length, label, where }));
      if (!yes) ui.log(t('removeCancelled'));
      else {
        const chunks = [];
        for (let i = 0; i < verified.length; i += 50) chunks.push(verified.slice(i, i + 50));
        await pool(chunks, 2, async (b) => {
          let errs;
          try { errs = await G.api.deleteItems(b.map((x) => x.id), mailbox, deleteType); } catch (e) { errs = b.map(() => e.message); }
          const lines = [];
          b.forEach((x, k) => {
            if (errs[k]) { removeFailed++; ui.log(t('removeFailedItem', { k: x.key, err: errs[k] })); }
            else { removed++; lines.push({ type: 'removed', key: x.key, mailbox: mailbox || label, delete_type: deleteType, at: new Date().toISOString() }); }
          });
          await appendManifest(lines);
          ui.progress(removed + removeFailed, verified.length, t('removeProgress', { r: removed, n: verified.length }));
        });
        ui.log(t('removeSummary', { r: removed, f: removeFailed }));
      }
    }
    return { total: list.length, saved, skipped, failed, metaUpdated, removed, removeFailed };
  }

  G.archiver = { archive, pool, keyOf };
})();
