// =====================================================================
// PoC: Outlook Email Archiver. Valida no Outlook Web as duas operações que a extensão vai precisar:
//   1) EXPORT: baixar e-mails de um grupo do M365 como .eml, com o MIME original (somente leitura).
//   2) IMPORT: criar e-mails a partir de .eml numa Inbox, como mensagem recebida (não rascunho),
//              com a data original e o estado de lido.
// Cole no Console (F12) do Outlook Web (outlook.cloud.microsoft). Nenhum token sai do navegador.
// =====================================================================
(async () => {
  const CFG = {
    MODE: 'import',          // 'export' ou 'import'
    // export: grupo de onde baixar (somente leitura)
    SOURCE_GROUP: 'grupo@empresa.com.br',
    COUNT: 3,                // quantos e-mails mais recentes baixar
    // import: caixa de destino. null = sua própria caixa (recomendado no 1º teste); ou o endereço de um grupo
    TARGET: null,
    TARGET_FOLDER_NAME: 'Teste-Import',  // só p/ TARGET null: cria/usa esta pasta na sua caixa (grupos: vai p/ Inbox)
    MARK_READ: true,
  };
  const log = (...a) => console.log('%c[poc]', 'color:#a50;font-weight:bold', ...a);
  const ENTRYID = 'IdType="EntryId", exchange.behavior="IncludeThirdPartyOnlineMeetingProviders"';

  // ---- autenticação capturada de uma chamada do próprio OWA ----
  async function captureAuth() {
    log('Aguardando o Outlook fazer uma chamada... clique em qualquer pasta.');
    return new Promise((resolve) => {
      const orig = window.fetch, xo = XMLHttpRequest.prototype.open, xs = XMLHttpRequest.prototype.setRequestHeader;
      const restore = () => { window.fetch = orig; XMLHttpRequest.prototype.open = xo; XMLHttpRequest.prototype.setRequestHeader = xs; };
      XMLHttpRequest.prototype.open = function (m, u) { this.__u = u; return xo.apply(this, arguments); };
      XMLHttpRequest.prototype.setRequestHeader = function (k, v) {
        if (this.__u && String(this.__u).includes('/owa/service.svc')) {
          this.__h = this.__h || {}; this.__h[k.toLowerCase()] = v;
          if (k.toLowerCase() === 'authorization') { restore(); const h = this.__h; setTimeout(() => resolve({ authorization: v, sessionId: h['x-owa-sessionid'], clientVersion: h['x-client-version'] }), 0); }
        }
        return xs.apply(this, arguments);
      };
      window.fetch = function (input, init) {
        try {
          const url = typeof input === 'string' ? input : input.url;
          if (url && url.includes('/owa/service.svc')) {
            const h = new Headers((init && init.headers) || (input instanceof Request ? input.headers : {}));
            if (h.get('authorization')) { restore(); resolve({ authorization: h.get('authorization'), sessionId: h.get('x-owa-sessionid'), clientVersion: h.get('x-client-version') }); }
          }
        } catch (e) {}
        return orig.apply(this, arguments);
      };
    });
  }
  if (!window.__owaAuth) { window.__owaAuth = await captureAuth(); log('Autenticação capturada.'); }

  const HDR = { __type: 'JsonRequestHeaders:#Exchange', RequestServerVersion: 'V2018_01_08',
    TimeZoneContext: { __type: 'TimeZoneContext:#Exchange', TimeZoneDefinition: { __type: 'TimeZoneDefinitionType:#Exchange', Id: 'E. South America Standard Time' } } };

  async function call(action, body, mailbox) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const A = window.__owaAuth;
      const headers = { action, 'content-type': 'application/json; charset=utf-8', authorization: A.authorization,
        'x-req-source': 'Mail', 'x-owa-actionsource': action, prefer: ENTRYID };
      if (A.sessionId) headers['x-owa-sessionid'] = A.sessionId;
      if (A.clientVersion) headers['x-client-version'] = A.clientVersion;
      if (mailbox) { headers['x-owa-explicitlogonuser'] = mailbox; headers['x-anchormailbox'] = mailbox; }
      const r = await fetch(`/owa/service.svc?action=${action}&app=Mail`, { method: 'POST', headers, credentials: 'include',
        body: JSON.stringify({ __type: `${action}JsonRequest:#Exchange`, Header: HDR, Body: body }) });
      if (r.status === 401 || r.status === 440) { log('Sessão expirou; clique em uma pasta.'); window.__owaAuth = await captureAuth(); continue; }
      if (r.status === 429 || r.status >= 500) { await new Promise(s => setTimeout(s, 3000 * (attempt + 1))); continue; }
      const t = await r.text();
      if (!r.ok) throw new Error(`${action} HTTP ${r.status}: ${t.slice(0, 300)}`);
      return JSON.parse(t).Body?.ResponseMessages?.Items || [];
    }
    throw new Error(`${action}: muitas tentativas`);
  }
  const P = (f) => ({ __type: 'PropertyUri:#Exchange', FieldURI: f });
  const XP = (tag, type) => ({ __type: 'ExtendedPropertyUri:#Exchange', PropertyTag: tag, PropertyType: type });

  async function inboxId(mailbox) {
    const r = await call('GetFolder', { __type: 'GetFolderRequest:#Exchange',
      FolderShape: { __type: 'FolderResponseShape:#Exchange', BaseShape: 'IdOnly' },
      FolderIds: [{ __type: 'DistinguishedFolderId:#Exchange', Id: 'inbox' }] }, mailbox);
    const f = r[0]?.Folders?.[0];
    if (!f) throw new Error(`Inbox de ${mailbox || 'sua caixa'} inacessível: ${r[0]?.ResponseCode} ${r[0]?.MessageText || ''}`);
    return f.FolderId.Id;
  }

  async function ensureOwnFolder(name) {
    const root = { __type: 'DistinguishedFolderId:#Exchange', Id: 'msgfolderroot' };
    const r = await call('FindFolder', { __type: 'FindFolderRequest:#Exchange', Traversal: 'Shallow',
      FolderShape: { __type: 'FolderResponseShape:#Exchange', BaseShape: 'Default' }, ParentFolderIds: [root],
      Paging: { __type: 'IndexedPageView:#Exchange', BasePoint: 'Beginning', Offset: 0, MaxEntriesReturned: 1000 } });
    const f = (r[0]?.RootFolder?.Folders || []).find(x => x.DisplayName === name);
    if (f) return f.FolderId.Id;
    const c = await call('CreateFolder', { __type: 'CreateFolderRequest:#Exchange', ParentFolderId: { __type: 'TargetFolderId:#Exchange', BaseFolderId: root },
      Folders: [{ __type: 'Folder:#Exchange', DisplayName: name }] });
    if (c[0]?.ResponseClass !== 'Success') throw new Error(`CreateFolder: ${c[0]?.ResponseCode} ${c[0]?.MessageText || ''}`);
    return c[0].Folders[0].FolderId.Id;
  }

  async function getItems(ids, mailbox, mime) {
    const r = await call('GetItem', { __type: 'GetItemRequest:#Exchange',
      ItemShape: { __type: 'ItemResponseShape:#Exchange', BaseShape: 'IdOnly', IncludeMimeContent: !!mime,
        AdditionalProperties: ['Subject', 'DateTimeReceived', 'DateTimeSent', 'IsRead', 'IsDraft', 'InternetMessageId', 'HasAttachments', 'Size'].map(P) },
      ItemIds: ids.map(id => ({ __type: 'ItemId:#Exchange', Id: id })) }, mailbox);
    return r.map(m => { if (m.ResponseClass !== 'Success') throw new Error(`GetItem: ${m.ResponseCode} ${m.MessageText || ''}`); return m.Items[0]; });
  }

  const b64ToBytes = (b64) => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const safe = (s) => (s || 'sem-assunto').replace(/[\\/:*?"<>|\r\n]+/g, '_').slice(0, 80);
  const row = (i) => ({ assunto: (i.Subject || '').slice(0, 50), recebido: i.DateTimeReceived, enviado: i.DateTimeSent,
    lido: i.IsRead, rascunho: i.IsDraft, anexos: i.HasAttachments, tamanho: i.Size, message_id: i.InternetMessageId });

  // ------------------------------- EXPORT -------------------------------
  if (CFG.MODE === 'export') {
    const g = CFG.SOURCE_GROUP;
    const inbox = await inboxId(g);
    const r = await call('FindItem', { __type: 'FindItemRequest:#Exchange', Traversal: 'Shallow',
      ItemShape: { __type: 'ItemResponseShape:#Exchange', BaseShape: 'IdOnly' },
      ParentFolderIds: [{ __type: 'FolderId:#Exchange', Id: inbox }],
      SortOrder: [{ __type: 'SortResults:#Exchange', Order: 'Descending', Path: P('DateTimeReceived') }],
      Paging: { __type: 'IndexedPageView:#Exchange', BasePoint: 'Beginning', Offset: 0, MaxEntriesReturned: CFG.COUNT } }, g);
    const ids = (r[0]?.RootFolder?.Items || []).map(i => i.ItemId.Id);
    log(`${g}: baixando ${ids.length} e-mails com MIME...`);
    const items = await getItems(ids, g, true);
    const out = [];
    for (const it of items) {
      if (!it.MimeContent?.Value) { out.push({ ...row(it), status: 'SEM MimeContent' }); continue; }
      const bytes = b64ToBytes(it.MimeContent.Value);
      const name = `${(it.DateTimeReceived || '').slice(0, 10)}_${safe(it.Subject)}.eml`;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([bytes], { type: 'message/rfc822' }));
      a.download = name; document.body.appendChild(a); a.click(); a.remove();
      out.push({ ...row(it), arquivo: name, bytes: bytes.length, status: 'OK' });
      await new Promise(s => setTimeout(s, 800));
    }
    log('FIM export. Se o Chrome perguntar sobre "vários downloads", permita.'); console.table(out);
  }

  // ------------------------------- IMPORT -------------------------------
  if (CFG.MODE === 'import') {
    // o seletor de arquivos exige um clique do usuário: cria um botão na página
    const files = await new Promise((resolve) => {
      const inp = Object.assign(document.createElement('input'), { type: 'file', multiple: true, accept: '.eml,message/rfc822' });
      const btn = Object.assign(document.createElement('button'), { textContent: '📥 Escolher .eml para importar (PoC)' });
      Object.assign(btn.style, { position: 'fixed', top: '12px', left: '50%', transform: 'translateX(-50%)', zIndex: 999999,
        padding: '10px 16px', fontSize: '14px', background: '#a50', color: '#fff', border: 0, borderRadius: '6px', cursor: 'pointer' });
      btn.onclick = () => inp.click();
      inp.onchange = () => { btn.remove(); resolve([...inp.files]); };
      document.body.appendChild(btn);
      log('Clique no botão laranja no topo da página e escolha os .eml.');
    });
    const target = CFG.TARGET;
    const folderId = target ? await inboxId(target) : await ensureOwnFolder(CFG.TARGET_FOLDER_NAME);
    log(`Importando ${files.length} arquivo(s) em ${target ? 'Inbox de ' + target : 'sua pasta ' + CFG.TARGET_FOLDER_NAME}...`);
    const out = [];
    for (const f of files) {
      try {
        const buf = new Uint8Array(await f.arrayBuffer());
        let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
        const b64 = btoa(bin);
        const head = new TextDecoder('latin1').decode(buf.subarray(0, 64 * 1024)).split(/\r?\n\r?\n/)[0].replace(/\r?\n[ \t]+/g, ' ');
        const dm = head.match(/^Date:\s*(.+)$/mi);
        const when = dm && !isNaN(new Date(dm[1])) ? new Date(dm[1]).toISOString() : null;
        const ext = [
          // PR_MESSAGE_FLAGS: 1 = lido; sem o bit 8 (unsent) -> não é rascunho
          { __type: 'ExtendedPropertyType:#Exchange', ExtendedFieldURI: XP('0x0E07', 'Integer'), Value: CFG.MARK_READ ? '1' : '0' },
        ];
        if (when) {
          ext.push({ __type: 'ExtendedPropertyType:#Exchange', ExtendedFieldURI: XP('0x0E06', 'SystemTime'), Value: when }); // PR_MESSAGE_DELIVERY_TIME
          ext.push({ __type: 'ExtendedPropertyType:#Exchange', ExtendedFieldURI: XP('0x0039', 'SystemTime'), Value: when }); // PR_CLIENT_SUBMIT_TIME
        }
        const r = await call('CreateItem', { __type: 'CreateItemRequest:#Exchange', MessageDisposition: 'SaveOnly',
          SavedItemFolderId: { __type: 'TargetFolderId:#Exchange', BaseFolderId: { __type: 'FolderId:#Exchange', Id: folderId } },
          Items: [{ __type: 'Message:#Exchange', MimeContent: { CharacterSet: 'UTF-8', Value: b64 }, ExtendedProperty: ext }] }, target);
        const m = r[0];
        if (m?.ResponseClass !== 'Success') { out.push({ arquivo: f.name, status: `ERRO ${m?.ResponseCode}: ${m?.MessageText || ''}` }); continue; }
        const [it] = await getItems([m.Items[0].ItemId.Id], target, false);
        out.push({ arquivo: f.name, ...row(it), data_no_eml: when, status: it.IsDraft ? 'ATENÇÃO: virou rascunho' : 'OK' });
      } catch (e) { out.push({ arquivo: f.name, status: 'ERRO ' + e.message }); }
    }
    log('FIM import. Confira no Outlook: data, lido, remetente, anexos e se NÃO aparece como rascunho.'); console.table(out);
  }
})().catch(e => console.error('[poc] ERRO:', e));
