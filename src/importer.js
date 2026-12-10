// Importar: .eml (pasta, arquivos ou .zip) -> grupo (Inbox) ou sua caixa (pasta escolhida ou a pasta original do manifesto).
// Entra como e-mail recebido, com a data original; categorias, sinalizador e lido vêm do manifesto, quando houver.
// O que já existe na pasta de destino (Message-ID) é pulado.
(() => {
  const G = (window.__gga = window.__gga || {});
  const { parseHeaders, normId, bytesToB64 } = G.mime;
  const { t, err } = G.i18n;
  const DAY = 86400000;
  const base = (p) => String(p).split('/').pop();

  // Junta as linhas "archived" com as atualizações "meta" (a última vence).
  function indexManifests(manifests) {
    const byKey = new Map(), metas = [];
    for (const txt of manifests || []) for (const line of txt.split('\n')) {
      if (!line.trim()) continue;
      try {
        const o = JSON.parse(line);
        if (o.type === 'archived') byKey.set(G.archiver.keyOf(o.folder, o.message_id, o.received), o);
        else if (o.type === 'meta') metas.push(o);
      } catch (e) {}
    }
    for (const m of metas) {
      const e = byKey.get(m.key);
      if (e) for (const k of ['categories', 'flag', 'importance', 'is_read']) if (k in m) e[k] = m[k];
    }
    const byFile = new Map(), byMid = new Map();
    for (const o of byKey.values()) {
      if (o.file) byFile.set(base(o.file), o);
      if (o.message_id) byMid.set(normId(o.message_id), o);
    }
    return { byFile, byMid };
  }

  // Expande .zip escolhidos em fontes .eml + textos de manifest.jsonl.
  async function expandZips(sources) {
    const out = [], manifests = [];
    for (const s of sources) {
      if (!/\.zip$/i.test(s.rel)) { out.push(s); continue; }
      const entries = await G.zip.readZip(await s.getFile());
      for (const e of entries) {
        if (/(^|\/)manifest\.jsonl$/.test(e.name)) manifests.push(new TextDecoder().decode(await e.read()));
        else if (/\.eml$/i.test(e.name)) out.push({ rel: `${s.rel}:${e.name}`, getFile: async () => new File([await e.read()], base(e.name)) });
      }
      G.ui.log(t('zipEntries', { f: s.rel, n: entries.length }));
    }
    return { sources: out, manifests };
  }

  // target: {id, path} | 'original' (só sua caixa) ; mailbox: endereço do grupo ou null (sua caixa)
  async function importEml({ mailbox, label, target, sources, manifests, markReadDefault, concurrency }) {
    const ui = G.ui;
    const z = await expandZips(sources);
    sources = z.sources;
    const { byFile, byMid } = indexManifests([...(manifests || []), ...z.manifests]);

    ui.log(t('readingHeaders', { n: sources.length }));
    const files = [];
    for (let i = 0; i < sources.length; i++) {
      if (G.cancelled) throw err('CANCELLED', t('cancelled'));
      const f = await sources[i].getFile();
      const h = parseHeaders(new Uint8Array(await f.slice(0, 256 * 1024).arrayBuffer()));
      const m = byFile.get(base(sources[i].rel)) || byMid.get(normId(h.messageId));
      const received = m?.received ? new Date(m.received).toISOString() : (h.received || h.date);
      const folder = mailbox ? 'Inbox' : target === 'original' ? (m?.folder && m.folder !== 'Inbox' ? m.folder : (m ? 'Inbox' : t('importedFolder'))) : target.path;
      // não guarda o File: num .zip ele fica em memória; lê de novo na hora de criar
      files.push({ src: sources[i], date: h.date, mid: normId(h.messageId), received, folder,
        isRead: m && 'is_read' in m ? !!m.is_read : markReadDefault, categories: m?.categories || [], flag: m?.flag || null });
      if (i % 50 === 0) ui.progress(i, sources.length, t('readingHeadersProg', { i, n: sources.length }));
    }
    const withMeta = files.filter((f) => f.categories.length || f.flag).length;
    if (withMeta) ui.log(t('withMeta', { n: withMeta }));

    // agrupa por pasta de destino
    const byFolder = new Map();
    files.forEach((f) => { if (!byFolder.has(f.folder)) byFolder.set(f.folder, []); byFolder.get(f.folder).push(f); });

    let created = 0, dup = 0, failed = 0, done = 0;
    const t0 = Date.now();
    for (const [folderPath, group] of byFolder) {
      if (G.cancelled) break;
      let folderId;
      if (mailbox) folderId = (await G.api.inboxId(mailbox)).id;
      else if (target !== 'original' && target.id) folderId = target.id;
      else if (folderPath === 'Inbox') folderId = (await G.api.inboxId(null)).id;
      else folderId = await G.api.ensureFolderPath(folderPath, null);

      // o que já existe nessa pasta, no período dos arquivos
      const existing = new Set();
      const dates = group.map((f) => f.received).filter(Boolean).map((d) => +new Date(d));
      if (dates.length) {
        const lo = dates.reduce((a, b) => Math.min(a, b)), hi = dates.reduce((a, b) => Math.max(a, b));
        const have = await G.api.findRange(folderId, mailbox, new Date(lo - 3 * DAY), new Date(hi + 3 * DAY), ['InternetMessageId'],
          (s, found) => ui.status(t('readingMids', { f: folderPath, n: found })));
        have.forEach((it) => it.InternetMessageId && existing.add(normId(it.InternetMessageId)));
      }
      ui.log(t('folderSummary', { f: folderPath, n: group.length, e: existing.size }));

      const seen = new Set();
      const todo = group.filter((f) => {
        if (f.mid && (existing.has(f.mid) || seen.has(f.mid))) { dup++; done++; return false; }
        if (f.mid) seen.add(f.mid);
        return true;
      });
      await G.archiver.pool(todo, concurrency || 4, async (f) => {
        try {
          const bytes = new Uint8Array(await (await f.src.getFile()).arrayBuffer());
          await G.api.createFromMime(folderId, mailbox, bytesToB64(bytes),
            { isRead: f.isRead, received: f.received, sent: f.date, categories: f.categories, flag: f.flag });
          created++;
        } catch (e) { failed++; ui.log(t('failedFile', { f: f.src.rel, err: e.message })); }
        done++;
        const rate = (done / Math.max(1, (Date.now() - t0) / 1000)).toFixed(1);
        ui.progress(done, files.length, t('importProgress', { label, d: done, n: files.length, c: created, dup, f: failed, rate }));
      });
    }
    if (G.cancelled) ui.log(t('interruptedImport'));
    ui.log(t('importSummary', { c: created, dup, f: failed, s: ((Date.now() - t0) / 1000).toFixed(0) }));
    return { created, dup, failed };
  }

  G.importer = { importEml };
})();
