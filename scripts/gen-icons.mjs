// Genera los iconos PNG de la PWA sin dependencias externas.
// Uso: node scripts/gen-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT = path.resolve('apps/web/public/icons');
fs.mkdirSync(OUT, { recursive: true });

const PAPER = [242, 234, 221];
const TERRA = [212, 87, 46];
const SEA = [14, 90, 80];
const INK = [24, 19, 16];

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bits per channel
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function drawIcon(size, padRatio) {
  const rgba = Buffer.alloc(size * size * 4);
  const pad = size * padRatio;
  const span = size - pad * 2;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const u = (px - pad) / span;
      const v = (py - pad) / span;

      let color = PAPER;

      // Sol
      const dxSun = u - 0.66;
      const dySun = v - 0.34;
      if (dxSun * dxSun + dySun * dySun <= 0.2 * 0.2) color = TERRA;

      // Ola del mar
      const waveTop = 0.82 + 0.04 * Math.sin(u * Math.PI * 3 + 0.6);
      if (v > waveTop) color = SEA;

      // Figura (cabeza + hombros)
      const dxHead = u - 0.5;
      const dyHead = v - 0.55;
      if (dxHead * dxHead + dyHead * dyHead <= 0.135 * 0.135) color = INK;
      const eShoulder = ((u - 0.5) / 0.3) ** 2 + ((v - 0.92) / 0.34) ** 2;
      if (eShoulder <= 1) color = INK;

      const i = (py * size + px) * 4;
      rgba[i] = color[0];
      rgba[i + 1] = color[1];
      rgba[i + 2] = color[2];
      rgba[i + 3] = 255;
    }
  }
  return encodePng(size, size, rgba);
}

const targets = [
  { file: 'icon-192.png', size: 192, pad: 0 },
  { file: 'icon-512.png', size: 512, pad: 0 },
  { file: 'maskable-512.png', size: 512, pad: 0.12 },
];

for (const t of targets) {
  const png = drawIcon(t.size, t.pad);
  fs.writeFileSync(path.join(OUT, t.file), png);
  console.log(`✓ ${t.file} (${png.length} bytes)`);
}
