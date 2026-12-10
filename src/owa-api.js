// Chamadas internas do Outlook Web (/owa/service.svc). Validadas em 30/11/2026:
//  - cabeçalhos x-owa-explicitlogonuser + x-anchormailbox = endereço do grupo
//  - prefer IdType="EntryId" em TODAS as chamadas (senão vêm IDs imutáveis AAkA… e Move/Delete falham)
(() => {
  const G = (window.__gga = window.__gga || {});
  const ENTRYID = 'IdType="EntryId", exchange.behavior="IncludeThirdPartyOnlineMeetingProviders"';
  const HDR = {
    __type: 'JsonRequestHeaders:#Exchange', RequestServerVersion: 'V2018_01_08',
    TimeZoneContext: { __type: 'TimeZoneContext:#Exchange', TimeZoneDefinition: { __type: 'TimeZoneDefinitionType:#Exchange', Id: 'E. South America Standard Time' } },
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const P = (f) => ({ __type: 'PropertyUri:#Exchange', FieldURI: f });
  const XP = (tag, type) => ({ __type: 'ExtendedPropertyUri:#Exchange', PropertyTag: tag, PropertyType: type });
  const status = (m) => G.ui && G.ui.status(m);
  const { t, err } = G.i18n;

  // Token a usar: o da conta escolhida no painel; senão, o de uma conta do mesmo domínio do grupo; senão, o mais recente.
  function pickAuth(mailbox) {
    const all = Object.values(window.__ggaAuths || {});
    if (!all.length) return window.__ggaAuth || null;
    if (G.account && window.__ggaAuths[G.account]) return window.__ggaAuths[G.account];
    const dom = (mailbox || '').split('@')[1];
    const same = all.filter((a) => dom && a.account.endsWith('@' + dom)).sort((x, y) => y.at - x.at);
    return same[0] || all.sort((x, y) => y.at - x.at)[0];
  }

  async function waitAuth(after, mailbox) {
    const t0 = Date.now();
    status(t('waitSession'));
    while (!((pickAuth(mailbox) || {}).at > after)) {
      if (G.cancelled) throw err('CANCELLED', t('cancelled'));
      if (Date.now() - t0 > 10 * 60 * 1000) throw err('SESSION', t('sessionTimeout'));
      await sleep(1000);
    }
    status(t('sessionOk'));
  }

  async function call(action, body, mailbox) {
    const doFetch = window.__ggaFetch || window.fetch.bind(window);
    let last = '';
    for (let attempt = 0; attempt < 6; attempt++) {
      if (!pickAuth(mailbox)) await waitAuth(0, mailbox);
      const A = pickAuth(mailbox);
      if (attempt === 0 && G.ui && G.lastAccount !== A.account) { G.lastAccount = A.account; G.ui.log(t('usingAccount', { a: A.account })); }
      const headers = {
        action, 'content-type': 'application/json; charset=utf-8', authorization: A.authorization,
        'x-req-source': 'Mail', 'x-owa-actionsource': action, prefer: ENTRYID,
      };
      if (A.sessionId) headers['x-owa-sessionid'] = A.sessionId;
      if (A.clientVersion) headers['x-client-version'] = A.clientVersion;
      if (mailbox) { headers['x-owa-explicitlogonuser'] = mailbox; headers['x-anchormailbox'] = mailbox; }
      let r;
      try {
        r = await doFetch(`/owa/service.svc?action=${action}&app=Mail`, {
          method: 'POST', headers, credentials: 'include',
          body: JSON.stringify({ __type: `${action}JsonRequest:#Exchange`, Header: HDR, Body: body }),
        });
      } catch (e) { last = t('network') + ': ' + e.message; await sleep(3000 * (attempt + 1)); continue; }
      if (r.status === 401 || r.status === 440) { await waitAuth(A.at, mailbox); continue; }
      const text = await r.text();
      if (/OwaExplicitLogonException|ErrorAccessDenied|ErrorNonExistentMailbox/i.test(text)) {
        throw err('NOACCESS', t('noAccess', { mb: mailbox || '', action, status: r.status }));
      }
      if (r.status === 429 || r.status >= 500) {
        last = `HTTP ${r.status}: ${text.slice(0, 200)}`;
        G.ui && G.ui.log(t('attempt', { action, err: last, n: attempt + 1 }));
        const ra = parseInt(r.headers.get('retry-after') || '0', 10);
        await sleep(Math.max(ra * 1000, 3000 * (attempt + 1))); continue;
      }
      if (!r.ok) throw new Error(`${action} HTTP ${r.status}: ${text.slice(0, 300)}`);
      return (JSON.parse(text).Body?.ResponseMessages?.Items) || [];
    }
    throw err('RETRIES', t('tooManyRetries', { action, err: last }));
  }

  const ok = (m, what) => {
    if (m?.ResponseClass !== 'Success') throw new Error(`${what}: ${m?.ResponseCode || '?'} ${m?.MessageText || ''}`);
    return m;
  };

  async function inboxId(mailbox) {
    const r = await call('GetFolder', {
      __type: 'GetFolderRequest:#Exchange',
      FolderShape: { __type: 'FolderResponseShape:#Exchange', BaseShape: 'IdOnly', AdditionalProperties: [P('TotalCount')] },
      FolderIds: [{ __type: 'DistinguishedFolderId:#Exchange', Id: 'inbox' }],
    }, mailbox);
    const f = r[0]?.Folders?.[0];
    if (!f) throw new Error(t('inboxUnreachable', { mb: mailbox || t('yourMailbox'), code: r[0]?.ResponseCode || '?' }) + (mailbox ? t('groupHint') : ''));
    return { id: f.FolderId.Id, total: f.TotalCount };
  }

  const cmp = (type, field, value) => ({
    __type: `${type}:#Exchange`, Item: P(field),
    FieldURIOrConstant: { __type: 'FieldURIOrConstantType:#Exchange', Item: { __type: 'Constant:#Exchange', Value: value } },
  });

  // Itens da pasta com DateTimeReceived em [from, to). Tenta filtrar no servidor; se não aceitar,
  // varre do mais novo para o mais antigo e para ao passar de `from`. Sempre confere a data no cliente.
  async function findRange(folderId, mailbox, from, to, props, onProgress) {
    const extra = Array.from(new Set(['DateTimeReceived', ...(props || [])])).map(P);
    let useRestriction = true, off = 0;
    const out = [];
    for (;;) {
      if (G.cancelled) throw err('CANCELLED', t('cancelled'));
      const req = {
        __type: 'FindItemRequest:#Exchange', Traversal: 'Shallow',
        ItemShape: { __type: 'ItemResponseShape:#Exchange', BaseShape: 'IdOnly', AdditionalProperties: extra },
        ParentFolderIds: [{ __type: 'FolderId:#Exchange', Id: folderId }],
        SortOrder: [{ __type: 'SortResults:#Exchange', Order: 'Descending', Path: P('DateTimeReceived') }],
        Paging: { __type: 'IndexedPageView:#Exchange', BasePoint: 'Beginning', Offset: off, MaxEntriesReturned: 1000 },
      };
      if (useRestriction) {
        req.Restriction = { __type: 'RestrictionType:#Exchange', Item: { __type: 'And:#Exchange', Items: [
          cmp('IsGreaterThanOrEqualTo', 'DateTimeReceived', from.toISOString()),
          cmp('IsLessThan', 'DateTimeReceived', to.toISOString()),
        ] } };
      }
      let root;
      try { root = ok((await call('FindItem', req, mailbox))[0], 'FindItem').RootFolder; }
      catch (e) {
        if (useRestriction && off === 0 && !e.code) {
          useRestriction = false;
          G.ui && G.ui.log(t('dateFilterRefused', { err: e.message }));
          continue;
        }
        throw e;
      }
      const items = root.Items || [];
      let passed = false;
      for (const it of items) {
        const d = new Date(it.DateTimeReceived);
        if (d >= from && d < to) out.push(it); else if (d < from) passed = true;
      }
      off += items.length;
      onProgress && onProgress(off, out.length);
      if (!items.length || root.IncludesLastItemInRange || (!useRestriction && passed)) break;
    }
    return out;
  }

  // GetItem em lote; devolve um resultado por id, na mesma ordem: {item} ou {error}.
  async function getItems(ids, mailbox, withMime, props) {
    const r = await call('GetItem', {
      __type: 'GetItemRequest:#Exchange',
      ItemShape: { __type: 'ItemResponseShape:#Exchange', BaseShape: 'IdOnly', IncludeMimeContent: !!withMime, AdditionalProperties: (props || []).map(P) },
      ItemIds: ids.map((id) => ({ __type: 'ItemId:#Exchange', Id: id })),
    }, mailbox);
    return ids.map((id, i) => {
      const m = r[i];
      return m?.ResponseClass === 'Success' ? { item: m.Items[0] } : { error: `${m?.ResponseCode || '?'} ${m?.MessageText || ''}` };
    });
  }

  // Cria um e-mail recebido (não rascunho) a partir do MIME. PR_MESSAGE_FLAGS sem o bit 8 (unsent).
  // Categorias e sinalizador: tenta o campo nativo (Flag); se o servidor recusar, usa PR_FLAG_STATUS (0x1090);
  // se ainda recusar, cria sem eles. O modo que funcionou fica guardado para os próximos itens.
  const XV = (tag, type, value) => ({ __type: 'ExtendedPropertyType:#Exchange', ExtendedFieldURI: XP(tag, type), Value: value });
  async function createFromMime(folderId, mailbox, b64, { isRead, received, sent, categories, flag }) {
    const baseExt = [XV('0x0E07', 'Integer', isRead ? '1' : '0')];
    if (received) baseExt.push(XV('0x0E06', 'SystemTime', received));
    if (sent || received) baseExt.push(XV('0x0039', 'SystemTime', sent || received));
    const cats = (categories || []).filter(Boolean);
    const hasFlag = flag && /^(Flagged|Complete)$/.test(flag.status);
    const build = (mode) => {
      const msg = { __type: 'Message:#Exchange', MimeContent: { CharacterSet: 'UTF-8', Value: b64 }, ExtendedProperty: [...baseExt] };
      if (mode !== 'none' && cats.length) msg.Categories = cats;
      if (hasFlag && mode === 'native') {
        msg.Flag = { __type: 'FlagType:#Exchange', FlagStatus: flag.status };
        if (flag.start) msg.Flag.StartDate = flag.start;
        if (flag.due) msg.Flag.DueDate = flag.due;
        if (flag.completed) msg.Flag.CompleteDate = flag.completed;
      }
      if (hasFlag && mode === 'ext') {
        msg.ExtendedProperty.push(XV('0x1090', 'Integer', flag.status === 'Complete' ? '1' : '2'));   // PR_FLAG_STATUS
        if (flag.completed) msg.ExtendedProperty.push(XV('0x1091', 'SystemTime', flag.completed));      // PR_FLAG_COMPLETE_TIME
      }
      return msg;
    };
    const send = async (mode) => {
      const r = await call('CreateItem', {
        __type: 'CreateItemRequest:#Exchange', MessageDisposition: 'SaveOnly',
        SavedItemFolderId: { __type: 'TargetFolderId:#Exchange', BaseFolderId: { __type: 'FolderId:#Exchange', Id: folderId } },
        Items: [build(mode)],
      }, mailbox);
      return ok(r[0], 'CreateItem').Items[0].ItemId.Id;
    };
    if (!cats.length && !hasFlag) return send('none');
    const modes = ['native', 'ext', 'none'].slice(['native', 'ext', 'none'].indexOf(G.metaMode || 'native'));
    let lastErr;
    for (const mode of modes) {
      try {
        const id = await send(mode);
        if ((G.metaMode || 'native') !== mode) {
          G.metaMode = mode;
          G.ui && G.ui.log(mode === 'none' ? t('metaRefusedImport', { err: lastErr && lastErr.message }) : t('flagAltMode'));
        }
        return id;
      } catch (e) {
        if (e.code) throw e;                             // cancelado, sem acesso, tentativas esgotadas: não é problema de propriedade
        lastErr = e;
      }
    }
    throw lastErr;
  }

  // deleteType: 'MoveToDeletedItems' (Itens Excluídos do grupo) ou 'SoftDelete' (Itens Recuperáveis).
  async function deleteItems(ids, mailbox, deleteType) {
    const r = await call('DeleteItem', {
      __type: 'DeleteItemRequest:#Exchange', DeleteType: deleteType,
      SendMeetingCancellations: 'SendToNone', AffectedTaskOccurrences: 'AllOccurrences', SuppressReadReceipts: true,
      ItemIds: ids.map((id) => ({ __type: 'ItemId:#Exchange', Id: id })),
    }, mailbox);
    return ids.map((id, i) => (r[i]?.ResponseClass === 'Success' ? null : `${r[i]?.ResponseCode || '?'} ${r[i]?.MessageText || ''}`));
  }

  // ---- pastas (caixa do usuário) ----
  // Todas as pastas de e-mail abaixo da raiz visível, com caminho "Pai/Filha" e total de itens.
  async function listFolders(mailbox) {
    const all = [];
    let off = 0;
    for (;;) {
      const r = await call('FindFolder', {
        __type: 'FindFolderRequest:#Exchange', Traversal: 'Deep',
        // BaseShape 'Default' traz DisplayName e TotalCount (com 'IdOnly' o OWA não devolve o DisplayName)
        FolderShape: { __type: 'FolderResponseShape:#Exchange', BaseShape: 'Default',
          AdditionalProperties: ['FolderClass', 'ParentFolderId'].map(P) },
        ParentFolderIds: [{ __type: 'DistinguishedFolderId:#Exchange', Id: 'msgfolderroot' }],
        Paging: { __type: 'IndexedPageView:#Exchange', BasePoint: 'Beginning', Offset: off, MaxEntriesReturned: 1000 },
      }, mailbox);
      const rf = ok(r[0], 'FindFolder').RootFolder;
      const fs = rf.Folders || [];
      all.push(...fs); off += fs.length;
      if (!fs.length || rf.IncludesLastItemInRange) break;
    }
    const byId = new Map(all.map((f) => [f.FolderId.Id, f]));
    const pathOf = (f) => {
      const parts = []; let cur = f, guard = 0;
      while (cur && guard++ < 64) { parts.unshift(String(cur.DisplayName || '?').replace(/\//g, '∕')); cur = cur.ParentFolderId && byId.get(cur.ParentFolderId.Id); }
      return parts.join('/');
    };
    // Pastas de sistema pelo id "distinguished" (independe do idioma): ficam fora de "Todas as pastas", com as subpastas.
    const SYSTEM = ['deleteditems', 'junkemail', 'drafts', 'outbox', 'conversationhistory', 'syncissues', 'conflicts', 'localfailures', 'serverfailures'];
    const sys = new Set();
    try {
      const r = await call('GetFolder', { __type: 'GetFolderRequest:#Exchange',
        FolderShape: { __type: 'FolderResponseShape:#Exchange', BaseShape: 'IdOnly' },
        FolderIds: SYSTEM.map((Id) => ({ __type: 'DistinguishedFolderId:#Exchange', Id })) }, mailbox);
      r.forEach((m) => { const f = m?.Folders?.[0]; if (m?.ResponseClass === 'Success' && f) sys.add(f.FolderId.Id); });
    } catch (e) { G.ui && G.ui.log(t('systemFoldersWarn', { err: e.message })); }
    const isSystem = (f) => {
      let cur = f, guard = 0;
      while (cur && guard++ < 64) { if (sys.has(cur.FolderId.Id)) return true; cur = cur.ParentFolderId && byId.get(cur.ParentFolderId.Id); }
      return false;
    };
    return all
      .filter((f) => !f.FolderClass || /^IPF\.Note/i.test(f.FolderClass))     // só pastas de e-mail
      .map((f) => ({ id: f.FolderId.Id, path: pathOf(f), total: f.TotalCount || 0, system: isSystem(f) }))
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  // Garante a pasta "A/B/C" sob a raiz da caixa (cria o que faltar); devolve o id.
  async function ensureFolderPath(path, mailbox) {
    let parent = { __type: 'DistinguishedFolderId:#Exchange', Id: 'msgfolderroot' };
    let id = null;
    for (const name of path.split('/').filter(Boolean)) {
      const r = await call('FindFolder', {
        __type: 'FindFolderRequest:#Exchange', Traversal: 'Shallow',
        FolderShape: { __type: 'FolderResponseShape:#Exchange', BaseShape: 'Default' }, ParentFolderIds: [parent],
        Paging: { __type: 'IndexedPageView:#Exchange', BasePoint: 'Beginning', Offset: 0, MaxEntriesReturned: 1000 },
      }, mailbox);
      const found = (ok(r[0], 'FindFolder').RootFolder.Folders || []).find((f) => f.DisplayName === name);
      if (found) id = found.FolderId.Id;
      else {
        const c = await call('CreateFolder', {
          __type: 'CreateFolderRequest:#Exchange', ParentFolderId: { __type: 'TargetFolderId:#Exchange', BaseFolderId: parent },
          Folders: [{ __type: 'Folder:#Exchange', DisplayName: name }],
        }, mailbox);
        id = ok(c[0], 'CreateFolder').Folders[0].FolderId.Id;
      }
      parent = { __type: 'FolderId:#Exchange', Id: id };
    }
    return id;
  }

  // ---- grupos dos quais o usuário participa ----
  // A API do OWA para isso não é documentada: tenta as ações conhecidas e extrai os endereços da resposta.
  async function listMyGroups() {
    const attempts = [
      ['GetModernGroups', { __type: 'GetModernGroupsRequest:#Exchange' }],
      ['GetUserUnifiedGroups', { __type: 'GetUserUnifiedGroupsRequest:#Exchange', RequestedGroupsSets: ['Favorites', 'Recent', 'Joined'] }],
      ['GetUserUnifiedGroups', { __type: 'GetUserUnifiedGroupsRequest:#Exchange' }],
    ];
    const errors = [];
    for (const [action, body] of attempts) {
      try {
        const doFetch = window.__ggaFetch || window.fetch.bind(window);
        const A = pickAuth(null);
        if (!A) throw new Error(t('noSession'));
        const headers = { action, 'content-type': 'application/json; charset=utf-8', authorization: A.authorization, 'x-req-source': 'Mail', 'x-owa-actionsource': action, prefer: ENTRYID };
        if (A.sessionId) headers['x-owa-sessionid'] = A.sessionId;
        if (A.clientVersion) headers['x-client-version'] = A.clientVersion;
        const r = await doFetch(`/owa/service.svc?action=${action}&app=Mail`, { method: 'POST', headers, credentials: 'include',
          body: JSON.stringify({ __type: `${action}JsonRequest:#Exchange`, Header: HDR, Body: body }) });
        const text = await r.text();
        if (!r.ok) throw new Error(`HTTP ${r.status}: ${text.slice(0, 120)}`);
        const found = new Map();
        const walk = (o) => {
          if (!o || typeof o !== 'object') return;
          if (Array.isArray(o)) { o.forEach(walk); return; }
          const addr = o.SmtpAddress || o.PrimarySmtpAddress || o.EmailAddress?.EmailAddress || (typeof o.EmailAddress === 'string' ? o.EmailAddress : null);
          if (typeof addr === 'string' && addr.includes('@')) found.set(addr.toLowerCase(), o.DisplayName || o.Name || addr);
          Object.values(o).forEach(walk);
        };
        walk(JSON.parse(text));
        if (found.size) return { action, account: A.account, groups: [...found].map(([address, name]) => ({ address, name })).sort((a, b) => a.name.localeCompare(b.name)) };
        errors.push(`${action}: ${t('noGroupsInResponse')}`);
      } catch (e) { errors.push(`${action}: ${e.message}`); }
    }
    throw new Error(t('groupsListFailed', { errs: errors.join(' | ') }));
  }

  const currentAccount = () => (pickAuth(null) || {}).account || null;

  G.api = { call, inboxId, findRange, getItems, createFromMime, deleteItems, listFolders, ensureFolderPath, listMyGroups, currentAccount };
})();
