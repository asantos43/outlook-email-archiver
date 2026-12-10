// Roda no contexto da página (world MAIN), antes do Outlook Web carregar.
// Observa as chamadas do próprio OWA para /owa/service.svc e guarda o último cabeçalho Authorization
// (o OWA renova o token sozinho; sempre usamos o mais recente). Nada sai do navegador.
(() => {
  if (window.__ggaAuthHooked) return;
  window.__ggaAuthHooked = true;

  const isOwa = (u) => !!u && String(u).includes('/owa/service.svc');
  // Conta dona do token (o Outlook pode ter mais de uma conta aberta): lê o "upn" do JWT, só localmente.
  const accountOf = (auth) => {
    try {
      const p = auth.split(' ')[1].split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const j = JSON.parse(atob(p + '==='.slice((p.length + 3) % 4)));
      return String(j.upn || j.preferred_username || j.unique_name || j.email || '?').toLowerCase();
    } catch (e) { return '?'; }
  };
  window.__ggaAuths = window.__ggaAuths || {};
  const store = (auth, sid, ver) => {
    if (!auth || !/^bearer /i.test(auth)) return;
    const acct = accountOf(auth);
    const prev = window.__ggaAuths[acct] || {};
    const a = { account: acct, authorization: auth, sessionId: sid || prev.sessionId, clientVersion: ver || prev.clientVersion, at: Date.now() };
    window.__ggaAuths[acct] = a;
    window.__ggaAuth = a;                               // mais recente (qualquer conta)
  };

  const origFetch = window.fetch;
  window.__ggaFetch = origFetch.bind(window);          // a extensão usa o fetch original (não se auto-captura)
  window.fetch = function (input, init) {
    try {
      const url = typeof input === 'string' || input instanceof URL ? String(input) : input && input.url;
      if (isOwa(url)) {
        const h = new Headers((init && init.headers) || (input instanceof Request ? input.headers : undefined));
        store(h.get('authorization'), h.get('x-owa-sessionid'), h.get('x-client-version'));
      }
    } catch (e) { /* nunca atrapalhar o OWA */ }
    return origFetch.apply(this, arguments);
  };

  const xo = XMLHttpRequest.prototype.open, xs = XMLHttpRequest.prototype.setRequestHeader, xsend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__ggaUrl = u; this.__ggaH = null; return xo.apply(this, arguments); };
  XMLHttpRequest.prototype.setRequestHeader = function (k, v) {
    try { if (isOwa(this.__ggaUrl)) { (this.__ggaH = this.__ggaH || {})[String(k).toLowerCase()] = v; } } catch (e) {}
    return xs.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    try { const h = this.__ggaH; if (h) store(h['authorization'], h['x-owa-sessionid'], h['x-client-version']); } catch (e) {}
    return xsend.apply(this, arguments);
  };
})();
