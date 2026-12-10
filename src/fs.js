// Gravação/leitura em pasta local via File System Access API (o usuário escolhe a pasta).
(() => {
  const G = (window.__gga = window.__gga || {});
  const { sha256 } = G.mime;

  async function pickDir(mode) {
    if (!window.showDirectoryPicker) throw new Error(G.t('noDirPicker'));
    return window.showDirectoryPicker({ id: 'gga-' + mode, mode });
  }

  async function ensurePermission(dir, mode) {
    if ((await dir.queryPermission({ mode })) === 'granted') return true;
    return (await dir.requestPermission({ mode })) === 'granted';
  }

  async function subdirIfExists(dir, parts) {
    try { let d = dir; for (const p of parts) d = await d.getDirectoryHandle(p); return d; } catch (e) { return null; }
  }

  async function subdir(dir, parts) {
    let d = dir;
    for (const p of parts) d = await d.getDirectoryHandle(p, { create: true });
    return d;
  }

  async function fileAt(dir, relPath) {
    const parts = relPath.split('/');
    let d = dir;
    for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p);
    return d.getFileHandle(parts[parts.length - 1]);
  }

  // Grava e confere: relê o arquivo do disco e compara tamanho e SHA-256.
  async function writeVerified(dir, relPath, bytes) {
    const parts = relPath.split('/');
    const d = await subdir(dir, parts.slice(0, -1));
    const fh = await d.getFileHandle(parts[parts.length - 1], { create: true });
    const w = await fh.createWritable();
    await w.write(bytes); await w.close();
    const expected = await sha256(bytes);
    const back = new Uint8Array(await (await fh.getFile()).arrayBuffer());
    const got = await sha256(back);
    if (back.length !== bytes.length || got !== expected) throw new Error(G.t('verifyFailed', { f: relPath }));
    return { sha256: expected, size: bytes.length };
  }

  async function existsWithSize(dir, relPath, size) {
    try { const f = await (await fileAt(dir, relPath)).getFile(); return f.size === size; } catch (e) { return false; }
  }

  async function readText(dir, name) {
    try { return await (await (await dir.getFileHandle(name)).getFile()).text(); } catch (e) { return ''; }
  }

  async function appendLines(dir, name, objs) {
    if (!objs.length) return;
    const fh = await dir.getFileHandle(name, { create: true });
    const size = (await fh.getFile()).size;
    const w = await fh.createWritable({ keepExistingData: true });
    await w.seek(size);
    await w.write(objs.map((o) => JSON.stringify(o)).join('\n') + '\n');
    await w.close();
  }

  // Percorre a pasta recursivamente: arquivos .eml e manifest.jsonl.
  async function* walk(dir, prefix = '') {
    for await (const [name, h] of dir.entries()) {
      const rel = prefix ? `${prefix}/${name}` : name;
      if (h.kind === 'directory') yield* walk(h, rel);
      else if (/\.eml$/i.test(name) || name === 'manifest.jsonl') yield { rel, name, handle: h };
    }
  }

  // Guarda/recupera o handle da última pasta escolhida (IndexedDB aceita FileSystemDirectoryHandle).
  function idb(mode, fn) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('gga', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('kv');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('kv', mode), store = tx.objectStore('kv');
        const r = fn(store);
        tx.oncomplete = () => resolve(r && r.result); tx.onerror = () => reject(tx.error);
      };
    });
  }
  const saveHandle = (k, h) => idb('readwrite', (s) => s.put(h, k)).catch(() => {});
  const loadHandle = (k) => idb('readonly', (s) => s.get(k)).catch(() => null);

  G.fs = { subdirIfExists, saveHandle, loadHandle, pickDir, ensurePermission, subdir, fileAt, writeVerified, existsWithSize, readText, appendLines, walk };
})();
