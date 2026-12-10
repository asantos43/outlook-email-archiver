// Utilitários de MIME/EML: leitura de cabeçalhos, base64, hash.
(() => {
  const G = (window.__gga = window.__gga || {});

  // Cabeçalhos do .eml (só o bloco antes da primeira linha em branco), com dobras desfeitas.
  function headerBlock(bytes) {
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 256 * 1024)));
    const end = head.search(/\r?\n\r?\n/);
    return (end >= 0 ? head.slice(0, end) : head).replace(/\r?\n[ \t]+/g, ' ');
  }

  function decodeWords(s) {
    if (!s) return s;
    return s.replace(/=\?([^?]+)\?([bqBQ])\?([^?]*)\?=\s*/g, (m, cs, enc, txt) => {
      try {
        let bytes;
        if (enc.toUpperCase() === 'B') bytes = Uint8Array.from(atob(txt), (c) => c.charCodeAt(0));
        else {
          const t = txt.replace(/_/g, ' ');
          const arr = [];
          for (let i = 0; i < t.length; i++) {
            if (t[i] === '=' && /^[0-9a-f]{2}$/i.test(t.substr(i + 1, 2))) { arr.push(parseInt(t.substr(i + 1, 2), 16)); i += 2; }
            else arr.push(t.charCodeAt(i));
          }
          bytes = Uint8Array.from(arr);
        }
        return new TextDecoder(cs.toLowerCase()).decode(bytes);
      } catch (e) { return m; }
    });
  }

  const toIso = (s) => { const d = s ? new Date(s.trim()) : null; return d && !isNaN(d) ? d.toISOString() : null; };

  // Data/hora de chegada: o "Received:" mais de cima (último salto) tem a data após o último ';'.
  function parseHeaders(bytes) {
    const h = headerBlock(bytes);
    const get = (name) => { const m = h.match(new RegExp('^' + name + ':[ \\t]*(.*)$', 'mi')); return m ? m[1].trim() : null; };
    const rec = h.match(/^Received:(.*)$/mi);
    const recDate = rec && rec[1].includes(';') ? toIso(rec[1].slice(rec[1].lastIndexOf(';') + 1)) : null;
    const mid = get('Message-ID');
    return {
      messageId: mid ? mid.replace(/^.*?<?([^<>\s]+)>?.*$/, '$1') : null,
      date: toIso(get('Date')),
      received: recDate,
      subject: decodeWords(get('Subject')) || '',
      from: decodeWords(get('From')) || '',
    };
  }

  const normId = (s) => (s || '').trim().replace(/^<|>$/g, '').toLowerCase();

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bytesToB64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  async function sha256(bytes) {
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  const safeName = (s, n = 60) => (s || 'sem-assunto').replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, n).replace(/[. ]+$/, '') || 'sem-assunto';

  G.mime = { parseHeaders, decodeWords, normId, b64ToBytes, bytesToB64, sha256, safeName };
})();
