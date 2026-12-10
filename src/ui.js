// Painel lateral dentro do Outlook Web (Shadow DOM, sem innerHTML por causa de Trusted Types). Textos via G.t (pt/en).
(() => {
  const G = (window.__gga = window.__gga || {});
  if (G.ui) return;
  const { t } = G.i18n;
  const APP = 'Outlook Email Archiver';

  const ls = {
    get(k, d) { try { const v = localStorage.getItem('gga.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('gga.' + k, JSON.stringify(v)); } catch (e) {} },
  };
  // Grupos (encontrados, recentes, último escolhido) ficam separados por conta: cada conta tem os seus.
  const acct = () => G.api.currentAccount() || '';
  const domainOf = (a) => (a || '').split('@')[1] || '';
  const lsA = {
    get: (k, d) => ls.get(`${k}:${acct()}`, d),
    set: (k, v) => ls.set(`${k}:${acct()}`, v),
  };
  // recentes desta conta; na 1ª vez, aproveita os da versão antiga (sem conta) que são do mesmo domínio
  const recentGroups = () => lsA.get('groups', null) ?? ls.get('groups', []).filter((g) => domainOf(g) === domainOf(acct()));
  const addRecentGroup = (g) => lsA.set('groups', [g, ...recentGroups().filter((x) => x !== g)].slice(0, 30));

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v);
    }
    for (const c of kids.flat()) if (c != null) el.append(c);
    return el;
  }
  const opt = (value, text) => h('option', { value, text });

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, "Segoe UI Variable Text", Arial, sans-serif; }
    .launch { position: fixed; right: 16px; bottom: 16px; z-index: 2147483646; width: 44px; height: 44px; border-radius: 50%;
      border: 0; background: #0f5c4d; color: #fff; font: 600 14px system-ui, Arial, sans-serif; cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,.25); }
    .panel { position: fixed; top: 56px; right: 16px; bottom: 72px; width: 420px; max-width: calc(100vw - 32px); z-index: 2147483647;
      background: #fff; color: #1b1b1b; border: 1px solid #d0d0d0; border-radius: 8px; box-shadow: 0 6px 24px rgba(0,0,0,.18);
      display: flex; flex-direction: column; font-size: 13px; }
    .panel[hidden], [hidden] { display: none !important; }
    .panel, .panel * { -webkit-user-select: text; user-select: text; }
    button, select, .tabs, header { -webkit-user-select: none; user-select: none; }
    header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 14px; border-bottom: 1px solid #e5e5e5; }
    header b { font-size: 14px; flex: 1; } .ver { font-weight: 400; font-size: 11px; color: #888; }
    header select.lang { width: auto; padding: 2px 4px; font-size: 12px; }
    .x { border: 0; background: none; font-size: 18px; cursor: pointer; color: #555; }
    .body { padding: 10px 14px; overflow: auto; display: flex; flex-direction: column; gap: 10px; flex: 1; }
    .body > * { flex-shrink: 0; }
    .auth { font-size: 12px; color: #555; } .auth.ok::before { content: "● "; color: #138a36; } .auth.wait::before { content: "● "; color: #c77700; }
    label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: #444; }
    input[type=text], input[type=date], select { font-size: 13px; padding: 6px 8px; border: 1px solid #bbb; border-radius: 4px; width: 100%; background: #fff; color: #1b1b1b; }
    .row { display: flex; gap: 8px; align-items: center; } .row > * { flex: 1; } .row > .fit { flex: 0 0 auto; }
    .stack { display: flex; flex-direction: column; gap: 4px; }
    .cap { font-size: 12px; color: #444; }
    button { margin: 0; font-family: system-ui, "Segoe UI Variable Text", Arial, sans-serif; font-size: 13px; text-align: center;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; vertical-align: middle; }
    button.btn { height: 32px !important; line-height: 30px !important; padding: 0 10px !important; }
    .tabs button { height: 34px !important; line-height: 32px !important; padding: 0 8px !important; }
    .chk { flex-direction: row; align-items: center; gap: 6px; color: #1b1b1b; font-size: 13px; }
    .tabs { display: flex; border-bottom: 1px solid #e5e5e5; }
    .tabs button { flex: 1; border: 0; background: none; cursor: pointer; font-size: 13px; border-bottom: 2px solid transparent; color: #555; }
    .tabs button:focus, .tabs button:focus-visible { outline: none; }
    .tabs button.on { border-bottom-color: #0f5c4d; color: #0f5c4d; font-weight: 600; }
    .tab { display: flex; flex-direction: column; gap: 10px; }
    button.btn { border-radius: 4px; border: 1px solid #0f5c4d; background: #fff; color: #0f5c4d; cursor: pointer; font-size: 13px; }
    button.btn.primary { background: #0f5c4d; color: #fff; } button.btn.danger { border-color: #b3261e; background: #b3261e; color: #fff; }
    button.btn:disabled { opacity: .5; cursor: default; }
    select:disabled { opacity: .5; cursor: default; }
    .muted { color: #666; font-size: 12px; }
    .bar { height: 8px; min-height: 8px; background: #eee; border-radius: 3px; overflow: hidden; } .bar > div { height: 100%; width: 0; background: #0f5c4d; transition: width .2s; }
    .status { font-size: 12px; color: #333; min-height: 16px; line-height: 1.4; overflow-wrap: anywhere; }
    details.logbox { border-top: 1px solid #e5e5e5; padding-top: 4px; }
    details.logbox > summary { cursor: pointer; font-size: 12px; color: #444; padding: 4px 0; list-style: none; -webkit-user-select: none; user-select: none; }
    details.logbox > summary::-webkit-details-marker { display: none; }
    details.logbox > summary::before { content: "▸ "; } details.logbox[open] > summary::before { content: "▾ "; }
    details.logbox > .row { margin: 6px 0; }
    .log { cursor: text; height: 260px; min-height: 120px; resize: vertical; background: #f6f6f6; border: 1px solid #e5e5e5; border-radius: 4px; padding: 6px 8px;
      font: 11px/1.4 Consolas, monospace; white-space: pre-wrap; overflow: auto; outline: none; }
    .confirm { border: 1px solid #b3261e; background: #fdf0ef; border-radius: 6px; padding: 10px; display: flex; flex-direction: column; gap: 8px; white-space: pre-wrap; }
  `;

  const host = h('div', { id: 'gga-root' });
  const root = host.attachShadow({ mode: 'open' });
  try { const s = new CSSStyleSheet(); s.replaceSync(CSS); root.adoptedStyleSheets = [s]; }
  catch (e) { root.append(h('style', { text: CSS })); }

  const st = { mode: 'group', folders: null, archiveDir: null, importSources: null, importManifests: [], busy: false };

  // ---- origem: grupo ou minha caixa ----
  // Lista de grupos num <select> (sempre mostra todos, ao contrário do datalist, que filtra pelo texto digitado).
  // A última opção, "Outro endereço…", mostra um campo de texto.
  const OTHER = '__other__';
  const selGroup = h('select', {});
  const inGroup = h('input', { type: 'text', placeholder: t('placeholderGroup'), autocomplete: 'off', hidden: true });
  const refreshGroups = () => {
    const found = lsA.get('myGroups', []);
    const names = new Map(found.map((g) => [g.address, g.name]));
    const recent = recentGroups().filter((g) => !names.has(g));
    const keep = selGroup.value;
    const opts = [opt('', found.length ? t('groupPickN', { n: found.length }) : t('groupPick'))];
    found.forEach((g) => opts.push(opt(g.address, `${g.name} — ${g.address}`)));
    recent.forEach((g) => opts.push(opt(g, g)));
    opts.push(opt(OTHER, t('otherAddress')));
    selGroup.replaceChildren(...opts);
    const last = keep || lsA.get('lastGroup', '');
    if (last && [...selGroup.options].some((o) => o.value === last)) selGroup.value = last;
    inGroup.hidden = selGroup.value !== OTHER;
  };
  selGroup.addEventListener('change', () => {
    inGroup.hidden = selGroup.value !== OTHER;
    if (selGroup.value === OTHER) inGroup.focus();
    else if (selGroup.value) lsA.set('lastGroup', selGroup.value);
  });
  const btnLoadGroups = h('button', { class: 'btn fit', text: t('btnMyGroups'), title: t('titleMyGroups'), onclick: () => loadGroups() });
  const segGroup = h('button', { class: 'on', text: t('tabGroup'), onclick: () => setMode('group') });
  const segMe = h('button', { text: t('tabMe'), onclick: () => setMode('me') });
  const selFolder = h('select', {});
  const btnLoadFolders = h('button', { class: 'btn fit', text: '↻', title: t('titleReloadFolders'), onclick: () => loadFolders(true) });
  const caption = (s) => h('div', { class: 'cap', text: s });
  const groupBox = h('div', { class: 'stack' }, caption(t('capGroup')), h('div', { class: 'row' }, selGroup, btnLoadGroups), inGroup);
  const meBox = h('div', { class: 'stack', hidden: true }, caption(t('capFolders')), h('div', { class: 'row' }, selFolder, btnLoadFolders));
  const auth = h('div', { class: 'auth wait', text: t('sessionWaiting') });

  // ---- arquivar ----
  const inFrom = h('input', { type: 'date' }), inTo = h('input', { type: 'date' });
  const dirLabel = h('span', { class: 'muted', text: t('noFolder') });
  const chkRemove = h('input', { type: 'checkbox' });
  const chkMeta = h('input', { type: 'checkbox' });
  const chkZip = h('input', { type: 'checkbox', checked: ls.get('zip', false) });
  chkZip.addEventListener('change', () => ls.set('zip', chkZip.checked));
  const selDelete = h('select', { disabled: true }, opt('MoveToDeletedItems', t('delDeleted')), opt('SoftDelete', t('delSoft')));
  chkRemove.addEventListener('change', () => { selDelete.disabled = !chkRemove.checked; });   // destino só vale com "Remover"
  const selConc = h('select', {}, ...[1, 2, 4, 6, 8].map((n) => opt(String(n), t('parallel', { n }))));
  selConc.value = String(ls.get('concurrency', 4));
  selConc.addEventListener('change', () => ls.set('concurrency', +selConc.value));
  const btnPickArchive = h('button', { class: 'btn', text: t('pickFolder'), onclick: pickArchiveDir });
  const btnSim = h('button', { class: 'btn', text: t('btnSimulate'), onclick: () => runArchive(true) });
  const btnArchive = h('button', { class: 'btn primary', text: t('btnArchive'), onclick: () => runArchive(false) });

  // ---- importar ----
  const srcLabel = h('span', { class: 'muted', text: t('noFilesChosen') });
  const fileInput = h('input', { type: 'file', multiple: true, accept: '.eml,.zip,message/rfc822,application/zip', hidden: true, onchange: onFilesChosen });
  const chkRead = h('input', { type: 'checkbox', checked: true });
  const selImpFolder = h('select', {});
  const impFolderBox = h('label', { hidden: true }, t('impFolder'), selImpFolder);
  const btnPickImpDir = h('button', { class: 'btn', text: t('pickFolder'), onclick: pickImportDir });
  const btnPickImpFiles = h('button', { class: 'btn', text: t('btnFiles'), title: t('btnFilesTitle'), onclick: () => fileInput.click() });
  const btnImport = h('button', { class: 'btn primary', text: t('btnImport'), onclick: runImport });

  // ---- progresso / log ----
  const bar = h('div'), statusEl = h('div', { class: 'status' }), logEl = h('div', { class: 'log', tabindex: '0' });
  const btnStop = h('button', { class: 'btn', text: t('btnStop'), disabled: true, onclick: () => { G.cancelled = true; status(t('stopping')); } });
  const btnCopyLog = h('button', { class: 'btn', text: t('copyLog'), onclick: () => copyLog() });
  const btnSaveLog = h('button', { class: 'btn', text: t('saveLog'), onclick: () => saveLog() });
  const btnClearLog = h('button', { class: 'btn', text: t('clearLog'), onclick: () => { logLines.length = 0; logEl.replaceChildren(); logSummary.textContent = t('logTitle'); status(''); progress(0, 0); } });
  // log colapsável (estado lembrado); abre sozinho quando aparece erro/falha/aviso
  const logSummary = h('summary', { text: t('logTitle') });
  const logBox = h('details', { class: 'logbox' }, logSummary, h('div', { class: 'row' }, btnCopyLog, btnSaveLog, btnClearLog), logEl);
  logBox.open = ls.get('logOpen', false);
  logBox.addEventListener('toggle', () => ls.set('logOpen', logBox.open));
  const confirmText = h('div'), btnYes = h('button', { class: 'btn danger', text: t('confirmRemoveBtn') }), btnNo = h('button', { class: 'btn', text: t('cancel') });
  const confirmBox = h('div', { class: 'confirm', hidden: true }, confirmText, h('div', { class: 'row' }, btnYes, btnNo));

  const tabA = h('div', { class: 'tab' },
    h('div', { class: 'row' }, h('label', {}, t('from'), inFrom), h('label', {}, t('to'), inTo)),
    h('label', {}, t('destFolder'), h('div', { class: 'row' }, btnPickArchive, dirLabel)),
    h('label', { class: 'chk', title: t('optMetaTitle') }, chkMeta, t('optMeta')),
    h('label', { class: 'chk', title: t('optZipTitle') }, chkZip, t('optZip')),
    h('label', { class: 'chk' }, chkRemove, t('optRemove')),
    selDelete,
    h('div', { class: 'row' }, btnSim, btnArchive),
    h('div', { class: 'muted', text: t('archiveHint') }));
  const tabI = h('div', { class: 'tab', hidden: true },
    h('div', { class: 'row' }, btnPickImpDir, btnPickImpFiles), srcLabel, fileInput,
    impFolderBox,
    h('label', { class: 'chk' }, chkRead, t('markRead')),
    btnImport,
    h('div', { class: 'muted', text: t('importHint') }));
  const tA = h('button', { class: 'on', text: t('tabArchive'), onclick: () => tab(true) });
  const tI = h('button', { text: t('tabImport'), onclick: () => tab(false) });
  function tab(a) { tA.classList.toggle('on', a); tI.classList.toggle('on', !a); tabA.hidden = !a; tabI.hidden = a; }

  // idioma: troca e recarrega o Outlook (o painel é montado uma vez, já no idioma escolhido)
  const selLang = h('select', { class: 'lang', title: t('languageTitle') }, opt('pt', 'PT'), opt('en', 'EN'));
  selLang.value = G.i18n.lang;
  selLang.addEventListener('change', () => {
    if (st.busy) { selLang.value = G.i18n.lang; return; }
    G.i18n.setLang(selLang.value); location.reload();
  });

  const panel = h('div', { class: 'panel', hidden: true },
    h('header', {}, h('b', {}, APP, h('span', { class: 'ver', text: ' v' + (document.documentElement.dataset.ggaVersion || '?') })),
      selLang, h('button', { class: 'x', text: '×', title: t('close'), onclick: () => toggle(false) })),
    h('div', { class: 'body' },
      auth, h('div', { class: 'tabs' }, segGroup, segMe), groupBox, meBox,
      h('label', {}, t('speed'), selConc),
      h('div', { class: 'tabs' }, tA, tI), tabA, tabI, confirmBox,
      h('div', { class: 'bar' }, bar), statusEl, h('div', { class: 'row' }, btnStop), logBox));
  const launch = h('button', { class: 'launch', text: 'GA', title: APP, onclick: () => toggle() });
  root.append(launch, panel);

  // ---- API de UI usada pelos módulos ----
  const logLines = [];
  function log(m) {
    logLines.push(`${new Date().toISOString()}  ${m}`);
    logEl.append(`${new Date().toLocaleTimeString()}  ${m}\n`); logEl.scrollTop = logEl.scrollHeight; console.log('[gga]', m);
    logSummary.textContent = t('logTitleN', { n: logLines.length });
    if (/^(ERRO|FALHA|Aviso|ERROR|FAILED|Warning)/.test(m)) logBox.open = true;
  }
  function status(m) { statusEl.textContent = m; }
  function progress(n, total, m) { bar.style.width = total ? `${Math.round((100 * n) / total)}%` : '0'; if (m) status(m); }
  function confirm(text) {
    confirmText.textContent = text; confirmBox.hidden = false;
    return new Promise((res) => {
      const done = (v) => { confirmBox.hidden = true; btnYes.onclick = btnNo.onclick = null; res(v); };
      btnYes.onclick = () => done(true); btnNo.onclick = () => done(false);
    });
  }
  function toggle(show) {
    panel.hidden = show === undefined ? !panel.hidden : !show;
    if (panel.hidden) return;
    refreshGroups();
    if (!lsA.get('myGroups', []).length && !st.busy && window.__ggaAuth) loadGroups();   // 1ª vez: busca os grupos sozinho
  }

  setInterval(() => {
    const accts = Object.values(window.__ggaAuths || {});
    if (accts.length) {
      auth.className = 'auth ok';
      auth.textContent = t('sessionPrefix') + accts.map((a) => t('minutesAgo', { a: a.account, m: Math.round((Date.now() - a.at) / 60000) })).join(' · ');
    }
    // trocou de conta: grupos e pastas passam a ser os da conta nova
    const cur = acct();
    if (cur && cur !== st.account && !st.busy) {
      const prev = st.account;
      st.account = cur;
      if (prev) {
        log(t('accountChanged', { a: cur }));
        st.folders = null; selFolder.replaceChildren(); selImpFolder.replaceChildren();
        selGroup.value = ''; inGroup.value = '';
      }
      refreshGroups();
      if (!panel.hidden && !lsA.get('myGroups', []).length) loadGroups();
      else if (!panel.hidden && prev && st.mode === 'me') loadFolders(false);
    }
  }, 2000);

  // ---- modo / pastas / grupos ----
  function setMode(m) {
    st.mode = m;
    segGroup.classList.toggle('on', m === 'group'); segMe.classList.toggle('on', m === 'me');
    groupBox.hidden = m !== 'group'; meBox.hidden = m !== 'me'; impFolderBox.hidden = m !== 'me';
    if (m === 'me' && !st.folders && !st.busy) loadFolders(false);
  }

  function fillFolderSelects() {
    const fs = st.folders || [];
    const normal = fs.filter((f) => !f.system);
    const total = normal.reduce((a, f) => a + f.total, 0);
    selFolder.replaceChildren(opt('__all__', t('allFolders', { n: normal.length, t: total })),
      ...fs.map((f, i) => opt(String(i), `${f.path} (${f.total})${f.system ? t('systemTag') : ''}`)));
    const inbox = fs.findIndex((f) => /^(inbox|caixa de entrada)$/i.test(f.path));
    selImpFolder.replaceChildren(opt('__original__', t('originalFolder')), ...fs.map((f, i) => opt(String(i), f.path)));
    if (inbox >= 0) selFolder.value = String(inbox);
  }

  function loadFolders(force) {
    if (st.folders && !force) return;
    return run(async () => {
      log(t('readingFolders'));
      st.folders = await G.api.listFolders(null);
      fillFolderSelects();
      log(t('foldersFound', { n: st.folders.length }));
    });
  }

  function loadGroups() {
    return run(async () => {
      log(t('searchingGroups'));
      try {
        const r = await G.api.listMyGroups();
        ls.set(`myGroups:${r.account}`, r.groups); refreshGroups();
        log(t('groupsFound', { n: r.groups.length, a: r.action }));
        r.groups.forEach((g) => log(`  ${g.name} <${g.address}>`));
      } catch (e) {
        log(t('groupsFailed', { err: e.message }));
        log(t('groupsFailedHint'));
      }
    });
  }

  // ---- ações ----
  function source() {
    if (st.mode === 'me') {
      const acct = G.api.currentAccount();
      if (!acct) throw new Error(t('needSession'));
      return { mailbox: null, label: acct.split('@')[0], acct };
    }
    const g = (selGroup.value === OTHER ? inGroup.value : selGroup.value).trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(g)) throw new Error(t('needGroup'));
    return { mailbox: g, label: g.split('@')[0] };
  }
  const day = (v, plus) => { const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d + (plus ? 1 : 0)); };
  const allButtons = () => [btnSim, btnArchive, btnImport, btnPickArchive, btnPickImpDir, btnPickImpFiles, btnLoadGroups, btnLoadFolders, segGroup, segMe, selGroup, selLang];

  async function run(fn) {
    if (st.busy) return;
    st.busy = true; G.cancelled = false;
    allButtons().forEach((b) => (b.disabled = true));
    btnStop.disabled = false; progress(0, 0, '');
    try { await fn(); }
    catch (e) { log(t('error', { e: e.message })); console.error('[gga]', e); }
    finally {
      st.busy = false; btnStop.disabled = true;
      allButtons().forEach((b) => (b.disabled = false));
      status(G.cancelled ? t('interrupted') : t('ready'));
    }
  }

  async function pickArchiveDir() {
    try { st.archiveDir = await G.fs.pickDir('readwrite'); dirLabel.textContent = st.archiveDir.name; G.fs.saveHandle('archiveDir', st.archiveDir); }
    catch (e) { if (e.name !== 'AbortError') log(t('error', { e: e.message })); }
  }

  function runArchive(simulate) {
    return run(async () => {
      const src = source();
      if (!inFrom.value || !inTo.value) throw new Error(t('needRange'));
      const from = day(inFrom.value), to = day(inTo.value, true);
      if (to <= from) throw new Error(t('badRange'));
      if (!simulate && !st.archiveDir) throw new Error(t('needDest'));
      if (st.archiveDir && !(await G.fs.ensurePermission(st.archiveDir, 'readwrite'))) throw new Error(t('noWritePerm'));
      let folders = null;
      if (!src.mailbox) {
        if (!st.folders) { st.folders = await G.api.listFolders(null); fillFolderSelects(); }
        folders = selFolder.value === '__all__' ? st.folders.filter((f) => !f.system) : [st.folders[+selFolder.value]];
      } else addRecentGroup(src.mailbox);
      const what = src.mailbox || t('yourMailboxFolder', { f: folders.length === 1 ? folders[0].path : t('allFoldersShort') });
      log(t('runHeader', { kind: simulate ? t('kindSim') : t('kindArch'), what, from: inFrom.value, to: inTo.value,
        rm: chkRemove.checked && !simulate ? t('withRemoval') : '', n: selConc.value }));
      const r = await G.archiver.archive({ mailbox: src.mailbox, label: src.label, folders, from, to, dir: st.archiveDir, simulate,
        remove: chkRemove.checked, deleteType: selDelete.value, concurrency: +selConc.value, refreshMeta: chkMeta.checked, makeZip: chkZip.checked });
      log(t('result', { r: JSON.stringify(r) }));
    });
  }

  async function pickImportDir() {
    try {
      const dir = await G.fs.pickDir('read');
      const sources = [], manifests = [];
      srcLabel.textContent = t('readingDir');
      for await (const f of G.fs.walk(dir)) {
        if (f.name === 'manifest.jsonl') manifests.push(await (await f.handle.getFile()).text());
        else sources.push({ rel: f.rel, getFile: () => f.handle.getFile() });
      }
      st.importSources = sources; st.importManifests = manifests;
      srcLabel.textContent = t('dirSummary', { d: dir.name, n: sources.length, m: manifests.length ? t('dirManifests', { k: manifests.length }) : '' });
    } catch (e) { if (e.name !== 'AbortError') log(t('error', { e: e.message })); }
  }

  function onFilesChosen() {
    const files = [...fileInput.files];
    st.importSources = files.map((f) => ({ rel: f.name, getFile: async () => f }));
    st.importManifests = [];
    const zips = files.filter((f) => /\.zip$/i.test(f.name)).length;
    srcLabel.textContent = t('filesChosen', { n: files.length - zips, z: zips ? t('filesChosenZip', { k: zips }) : '' });
    fileInput.value = '';
  }

  function runImport() {
    return run(async () => {
      const src = source();
      if (!st.importSources?.length) throw new Error(t('needSources'));
      let target = null;
      if (!src.mailbox) {
        if (!st.folders) { st.folders = await G.api.listFolders(null); fillFolderSelects(); }
        target = selImpFolder.value === '__original__' ? 'original' : st.folders[+selImpFolder.value];
      } else addRecentGroup(src.mailbox);
      const what = src.mailbox || t('yourMailboxFolder', { f: target === 'original' ? t('originalFolders') : target.path });
      log(t('importHeader', { n: st.importSources.length, what }));
      const r = await G.importer.importEml({ mailbox: src.mailbox, label: src.mailbox || src.acct, target, sources: st.importSources,
        manifests: st.importManifests, markReadDefault: chkRead.checked, concurrency: +selConc.value });
      log(t('result', { r: JSON.stringify(r) }));
    });
  }

  // ---- log: copiar / salvar ----
  const logText = () => logLines.join('\r\n') + '\r\n';
  async function copyLog() {
    try { await navigator.clipboard.writeText(logText()); status(t('logCopied')); }
    catch (e) { status(t('copyFailed')); }
  }
  async function saveLog() {
    if (!logLines.length) { status(t('logEmpty')); return; }
    const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '_');
    const name = `gga_log_${stamp}.txt`;
    try {
      if (st.archiveDir && (await G.fs.ensurePermission(st.archiveDir, 'readwrite'))) {
        const d = await G.fs.subdir(st.archiveDir, ['logs']);
        const w = await (await d.getFileHandle(name, { create: true })).createWritable();
        await w.write(logText()); await w.close();
        status(t('logSaved', { p: `${st.archiveDir.name}/logs/${name}` })); return;
      }
    } catch (e) { log(t('logSaveFailed', { e: e.message })); }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([logText()], { type: 'text/plain;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    status(t('logDownloaded', { n: name }));
  }

  // O Outlook Web intercepta seleção, Ctrl+A/Ctrl+C e outros atalhos na página: isola o painel.
  ['mousedown', 'mouseup', 'click', 'dblclick', 'selectstart', 'keydown', 'keyup', 'keypress', 'copy', 'contextmenu', 'dragstart']
    .forEach((ev) => panel.addEventListener(ev, (e) => e.stopPropagation()));
  logEl.addEventListener('keydown', (e) => {          // Ctrl+A dentro do log seleciona só o log
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      const r = document.createRange(); r.selectNodeContents(logEl);
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    }
  });

  // restaura a última pasta de destino (a permissão de escrita é confirmada no clique em Arquivar)
  G.fs.loadHandle('archiveDir').then((d) => { if (d && !st.archiveDir) { st.archiveDir = d; dirLabel.textContent = t('lastUsed', { n: d.name }); } });

  G.ui = { log, status, progress, confirm, toggle };
  (document.body || document.documentElement).append(host);
})();
