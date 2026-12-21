// Writes the generated placeholder pictures used for README screenshots (no real photos).
// Run: npm run screenshots:pictures   -> .scratch/placeholder/*.png (git-ignored)
// Then open that folder in the app, crop "sunrise-over-the-bay" to 1:1 and 9:16, and capture
// the start, crop and export screens at 1440x860 (see docs/screenshots/README.md).
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

type Spec = [name: string, w: number, h: number, palette: [string, string, string], horizon: number, layers: number];

export const SPECS: Spec[] = [
  ["sunrise-over-the-bay", 1600, 1067, ["#1b2a49", "#e8805a", "#f6c177"], 0.62, 3],
  ["quiet-forest-path", 1067, 1600, ["#0f2a22", "#3d7a5c", "#bfe3c0"], 0.7, 4],
  ["harbour-evening", 1600, 1067, ["#2b1e4a", "#c0507a", "#ffb88a"], 0.58, 3],
  ["mountain-lake", 1600, 1067, ["#16324f", "#5b8db8", "#e6f1f7"], 0.55, 5],
  ["desert-road", 1600, 1067, ["#4a2a1a", "#d9884a", "#fbe3b0"], 0.66, 3],
  ["city-skyline", 1600, 900, ["#0c1226", "#34406e", "#9aa7d9"], 0.72, 6],
  ["wildflower-field", 1400, 1400, ["#2a4d3a", "#9cc36b", "#f4f0b8"], 0.6, 4],
];

const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

export function encodePng(w: number, h: number, pixels: Uint8Array): Buffer {
  const rows = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    rows[y * (w * 3 + 1)] = 0;
    Buffer.from(pixels.buffer, pixels.byteOffset + y * w * 3, w * 3).copy(rows, y * (w * 3 + 1) + 1);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// Sky gradient, a sun and layered hills; deterministic (fixed seed) so reruns are identical.
export function render([, w, h, pal, horizon, layers]: Spec, seed: number): Uint8Array {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const [c0, c1, c2] = pal.map(rgb);
  const px = new Uint8Array(w * h * 3);
  const sx = w * (0.25 + rnd() * 0.5);
  const sy = h * horizon * 0.72;
  const sunR = h * 0.22;
  const hills = Array.from({ length: layers }, (_, l) => {
    const t = l / (layers - 1 || 1);
    return { t, base: h * (horizon + 0.02 + t * (1 - horizon) * 0.7), amp: h * (0.07 - t * 0.04), f1: 2 + rnd() * 3, f2: 5 + rnd() * 6, p1: rnd() * 6, p2: rnd() * 6 };
  });
  for (let y = 0; y < h; y++) {
    const v = Math.min(y / (h * horizon), 1);
    const sky = v < 0.6 ? c0.map((c, i) => lerp(c, c1[i], v / 0.6)) : c1.map((c, i) => lerp(c, c2[i], (v - 0.6) / 0.4));
    for (let x = 0; x < w; x++) {
      const u = x / w;
      let col = sky;
      const d = Math.hypot(x - sx, y - sy) / sunR;
      if (d < 1) col = col.map((c) => lerp(c, 255, (1 - d) ** 2));
      for (const hl of hills) {
        const top = hl.base - hl.amp * (0.7 * Math.sin(u * hl.f1 * 3 + hl.p1) + 0.3 * Math.sin(u * hl.f2 * 3 + hl.p2));
        if (y >= top) {
          const k = 0.25 + hl.t * 0.7;
          col = c1.map((c, i) => lerp(c, c0[i], k) * (1 - hl.t * 0.5));
        }
      }
      px.set(col.map((c) => Math.max(0, Math.min(255, Math.round(c)))), (y * w + x) * 3);
    }
  }
  return px;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = join(dirname(fileURLToPath(import.meta.url)), "..", "..", ".scratch", "placeholder");
  mkdirSync(out, { recursive: true });
  SPECS.forEach((spec, i) => {
    writeFileSync(join(out, `${spec[0]}.png`), encodePng(spec[1], spec[2], render(spec, 12345 + i * 977)));
    console.log(`${spec[0]}.png ${spec[1]}x${spec[2]}`);
  });
}
