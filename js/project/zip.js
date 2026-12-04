/*
 * project/zip.js – minimalny zapis/odczyt archiwów ZIP bez zewnętrznych bibliotek.
 * Kompresja: deflate-raw przez CompressionStream (jeśli dostępny), w przeciwnym razie "store".
 */
(function () {
  'use strict';
  const CC = window.CC;

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  async function streamBytes(bytes, stream) {
    const s = new Blob([bytes]).stream().pipeThrough(stream);
    return new Uint8Array(await new Response(s).arrayBuffer());
  }

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function dosDateTime(d) {
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return { time, date };
  }

  CC.zip = {
    crc32,

    /** files: { 'sciezka/plik.txt': string | Uint8Array } → Promise<Blob> */
    async write(files, opts) {
      const exec = new Set((opts && opts.executable) || []);
      const canDeflate = typeof CompressionStream !== 'undefined';
      const { time, date } = dosDateTime(new Date());
      const parts = [];
      const central = [];
      let offset = 0;

      for (const [path, content] of Object.entries(files)) {
        const name = enc.encode(path);
        const raw = typeof content === 'string' ? enc.encode(content) : content;
        const crc = crc32(raw);
        let data = raw;
        let method = 0;
        if (canDeflate && raw.length > 64) {
          try {
            const c = await streamBytes(raw, new CompressionStream('deflate-raw'));
            if (c.length < raw.length) { data = c; method = 8; }
          } catch { /* zostaw store */ }
        }
        const lh = new DataView(new ArrayBuffer(30));
        lh.setUint32(0, 0x04034b50, true);
        lh.setUint16(4, 20, true);
        lh.setUint16(6, 0x0800, true); // UTF-8
        lh.setUint16(8, method, true);
        lh.setUint16(10, time, true);
        lh.setUint16(12, date, true);
        lh.setUint32(14, crc, true);
        lh.setUint32(18, data.length, true);
        lh.setUint32(22, raw.length, true);
        lh.setUint16(26, name.length, true);
        lh.setUint16(28, 0, true);
        parts.push(new Uint8Array(lh.buffer), name, data);

        const ch = new DataView(new ArrayBuffer(46));
        ch.setUint32(0, 0x02014b50, true);
        ch.setUint16(4, 0x031e, true); // unix, v3.0
        ch.setUint16(6, 20, true);
        ch.setUint16(8, 0x0800, true);
        ch.setUint16(10, method, true);
        ch.setUint16(12, time, true);
        ch.setUint16(14, date, true);
        ch.setUint32(16, crc, true);
        ch.setUint32(20, data.length, true);
        ch.setUint32(24, raw.length, true);
        ch.setUint16(28, name.length, true);
        ch.setUint32(38, ((exec.has(path) ? 0o100755 : 0o100644) << 16) >>> 0, true);
        ch.setUint32(42, offset, true);
        central.push(new Uint8Array(ch.buffer), name);

        offset += 30 + name.length + data.length;
      }

      const cdSize = central.reduce((s, p) => s + p.length, 0);
      const end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true);
      const count = Object.keys(files).length;
      end.setUint16(8, count, true);
      end.setUint16(10, count, true);
      end.setUint32(12, cdSize, true);
      end.setUint32(16, offset, true);
      return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
    },

    /** Odczyt ZIP → { sciezka: Uint8Array } */
    async read(buffer) {
      const u8 = new Uint8Array(buffer);
      const dv = new DataView(buffer);
      let eocd = -1;
      for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
        if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
      }
      if (eocd < 0) throw new Error('ZIP: brak katalogu centralnego');
      const count = dv.getUint16(eocd + 10, true);
      let p = dv.getUint32(eocd + 16, true);
      const out = {};
      for (let n = 0; n < count; n++) {
        if (dv.getUint32(p, true) !== 0x02014b50) break;
        const method = dv.getUint16(p + 10, true);
        const csize = dv.getUint32(p + 20, true);
        const nlen = dv.getUint16(p + 28, true);
        const xlen = dv.getUint16(p + 30, true);
        const clen = dv.getUint16(p + 32, true);
        const loff = dv.getUint32(p + 42, true);
        const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
        p += 46 + nlen + xlen + clen;
        if (name.endsWith('/')) continue;
        const lnlen = dv.getUint16(loff + 26, true);
        const lxlen = dv.getUint16(loff + 28, true);
        const start = loff + 30 + lnlen + lxlen;
        const data = u8.slice(start, start + csize);
        if (method === 0) out[name] = data;
        else if (method === 8) out[name] = await streamBytes(data, new DecompressionStream('deflate-raw'));
      }
      return out;
    },

    text(bytes) { return dec.decode(bytes); }
  };
})();
