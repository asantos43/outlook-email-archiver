// ZIP sem dependências: gravação em fluxo (deflate via CompressionStream, ZIP64 quando passa de 4 GB / 65535 itens)
// e leitura (para importar de um .zip). Nomes em UTF-8.
(() => {
  const G = (window.__gga = window.__gga || {});

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
  const deflateRaw = (b) => pipe(b, new CompressionStream('deflate-raw'));
  const inflateRaw = (b) => pipe(b, new DecompressionStream('deflate-raw'));

  function dos(date) {
    const d = date instanceof Date && !isNaN(date) ? date : new Date();
    return {
      time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
      date: (Math.max(1980, d.getFullYear()) - 1980) << 9 | ((d.getMonth() + 1) << 5) | d.getDate(),
    };
  }
  const MAX32 = 0xffffffff, MAX16 = 0xffff;

  // writable: FileSystemWritableFileStream (grava em sequência)
  class ZipWriter {
    constructor(writable) { this.w = writable; this.offset = 0; this.entries = []; }
    async add(name, bytes, date) {
      const nameBytes = new TextEncoder().encode(name);
      const crc = crc32(bytes);
      let data = await deflateRaw(bytes), method = 8;
      if (data.length >= bytes.length) { data = bytes; method = 0; }   // não compensa comprimir
      const t = dos(date);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, method, true);
      h.setUint16(10, t.time, true); h.setUint16(12, t.date, true); h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true); h.setUint32(22, bytes.length, true); h.setUint16(26, nameBytes.length, true); h.setUint16(28, 0, true);
      this.entries.push({ nameBytes, crc, csize: data.length, usize: bytes.length, method, t, offset: this.offset });
      await this.w.write(new Uint8Array(h.buffer)); await this.w.write(nameBytes); await this.w.write(data);
      this.offset += 30 + nameBytes.length + data.length;
    }
    async close() {
      const cdStart = this.offset;
      let cdSize = 0;
      for (const e of this.entries) {
        const z64 = e.offset >= MAX32;
        const h = new DataView(new ArrayBuffer(46));
        h.setUint32(0, 0x02014b50, true); h.setUint16(4, 45, true); h.setUint16(6, z64 ? 45 : 20, true); h.setUint16(8, 0x0800, true);
        h.setUint16(10, e.method, true); h.setUint16(12, e.t.time, true); h.setUint16(14, e.t.date, true); h.setUint32(16, e.crc, true);
        h.setUint32(20, e.csize, true); h.setUint32(24, e.usize, true); h.setUint16(28, e.nameBytes.length, true);
        h.setUint16(30, z64 ? 12 : 0, true); h.setUint32(42, z64 ? MAX32 : e.offset, true);
        await this.w.write(new Uint8Array(h.buffer)); await this.w.write(e.nameBytes);
        let extra = 0;
        if (z64) {
          const x = new DataView(new ArrayBuffer(12));
          x.setUint16(0, 0x0001, true); x.setUint16(2, 8, true); x.setBigUint64(4, BigInt(e.offset), true);
          await this.w.write(new Uint8Array(x.buffer)); extra = 12;
        }
        cdSize += 46 + e.nameBytes.length + extra;
      }
      const n = this.entries.length;
      const need64 = n >= MAX16 || cdStart >= MAX32 || cdSize >= MAX32;
      if (need64) {
        const z = new DataView(new ArrayBuffer(56 + 20));
        const at = cdStart + cdSize;
        z.setUint32(0, 0x06064b50, true); z.setBigUint64(4, 44n, true); z.setUint16(12, 45, true); z.setUint16(14, 45, true);
        z.setBigUint64(24, BigInt(n), true); z.setBigUint64(32, BigInt(n), true); z.setBigUint64(40, BigInt(cdSize), true); z.setBigUint64(48, BigInt(cdStart), true);
        z.setUint32(56, 0x07064b50, true); z.setBigUint64(64, BigInt(at), true); z.setUint32(72, 1, true);
        await this.w.write(new Uint8Array(z.buffer));
      }
      const e = new DataView(new ArrayBuffer(22));
      e.setUint32(0, 0x06054b50, true);
      e.setUint16(8, Math.min(n, MAX16), true); e.setUint16(10, Math.min(n, MAX16), true);
      e.setUint32(12, Math.min(cdSize, MAX32), true); e.setUint32(16, Math.min(cdStart, MAX32), true);
      await this.w.write(new Uint8Array(e.buffer));
      await this.w.close();
      return { entries: n, bytes: cdStart + cdSize + (need64 ? 76 : 0) + 22 };
    }
  }

  // Lê o diretório central de um .zip (File/Blob). Devolve [{name, size, read: () => Promise<Uint8Array>}].
  async function readZip(file) {
    const ab = async (start, end) => new Uint8Array(await file.slice(start, end).arrayBuffer());
    const tailLen = Math.min(file.size, 65557);
    const tail = await ab(file.size - tailLen, file.size);
    let p = -1;
    for (let i = tail.length - 22; i >= 0; i--) if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 5 && tail[i + 3] === 6) { p = i; break; }
    const T = (k, v) => (G.t ? G.t(k, v) : k);
    if (p < 0) throw new Error(T('zipInvalid', { f: file.name }));
    const ev = new DataView(tail.buffer, tail.byteOffset + p);
    let n = ev.getUint16(10, true), cdSize = ev.getUint32(12, true), cdStart = ev.getUint32(16, true);
    if (n === MAX16 || cdSize === MAX32 || cdStart === MAX32) {          // ZIP64
      const loc = new DataView(tail.buffer, tail.byteOffset + p - 20);
      if (loc.getUint32(0, true) !== 0x07064b50) throw new Error(T('zip64NoLocator', { f: file.name }));
      const z = new DataView((await ab(Number(loc.getBigUint64(8, true)), Number(loc.getBigUint64(8, true)) + 56)).buffer);
      n = Number(z.getBigUint64(32, true)); cdSize = Number(z.getBigUint64(40, true)); cdStart = Number(z.getBigUint64(48, true));
    }
    const cd = await ab(cdStart, cdStart + cdSize);
    const dv = new DataView(cd.buffer);
    const out = [];
    let q = 0;
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(q, true) !== 0x02014b50) throw new Error(T('zipCdCorrupt', { f: file.name }));
      const method = dv.getUint16(q + 10, true);
      let csize = dv.getUint32(q + 20, true), usize = dv.getUint32(q + 24, true), off = dv.getUint32(q + 42, true);
      const nl = dv.getUint16(q + 28, true), xl = dv.getUint16(q + 30, true), cl = dv.getUint16(q + 32, true);
      const name = new TextDecoder().decode(cd.subarray(q + 46, q + 46 + nl));
      for (let x = q + 46 + nl; x < q + 46 + nl + xl;) {                 // campos ZIP64 (só os que estão em 0xFFFFFFFF)
        const id = dv.getUint16(x, true), sz = dv.getUint16(x + 2, true);
        if (id === 0x0001) {
          let y = x + 4;
          if (usize === MAX32) { usize = Number(dv.getBigUint64(y, true)); y += 8; }
          if (csize === MAX32) { csize = Number(dv.getBigUint64(y, true)); y += 8; }
          if (off === MAX32) { off = Number(dv.getBigUint64(y, true)); }
        }
        x += 4 + sz;
      }
      const entryOff = off, entryC = csize, entryMethod = method;
      out.push({
        name, size: usize,
        read: async () => {
          const lh = new DataView((await ab(entryOff, entryOff + 30)).buffer);
          const start = entryOff + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
          const raw = await ab(start, start + entryC);
          if (entryMethod === 0) return raw;
          if (entryMethod === 8) return inflateRaw(raw);
          throw new Error(T('zipMethod', { f: name, m: entryMethod }));
        },
      });
      q += 46 + nl + xl + cl;
    }
    return out;
  }

  G.zip = { ZipWriter, readZip, crc32 };
})();
