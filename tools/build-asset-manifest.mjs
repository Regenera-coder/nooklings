// Scans apps/client/public/assets for PNG and WebP images and writes two lists of them, picking the highest _vN
// version when several exist:
//   public/assets/manifest.json     art key -> file. For the tools and for checking that nothing is missing.
//   src/art.generated.json          art key -> [file, content hash, width, height, foot position]. Built into the game,
//                                   so it always matches the code, and the hash lets phones keep each picture for good.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = new URL('../apps/client/public/assets/', import.meta.url).pathname;
const generated = new URL('../apps/client/src/art.generated.json', import.meta.url).pathname;

/** Width and height from the file header. */
function size(b, file) {
  if (b.toString('latin1', 1, 4) === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    const kind = b.toString('latin1', 12, 16);
    if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (kind === 'VP8L') {
      const bits = b.readUInt32LE(21);
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
    }
  }
  throw new Error(`${file}: not a PNG or WebP image`);
}

const best = new Map();
for (const file of readdirSync(dir).sort()) {
  const ext = file.toLowerCase().match(/\.(png|webp)$/)?.[0];
  if (!ext || !statSync(join(dir, file)).isFile()) continue;
  const m = file.slice(0, -ext.length).match(/^(.*?)(?:_v(\d+))?$/);
  const key = m[1];
  const version = m[2] ? Number(m[2]) : 1;
  const prev = best.get(key);
  if (!prev || version > prev.version) best.set(key, { version, file });
}
const entries = [...best.entries()].sort();
const anchorsFile = join(dir, 'anchors.json');
const anchors = existsSync(anchorsFile) ? JSON.parse(readFileSync(anchorsFile, 'utf8')) : {};

const manifest = Object.fromEntries(entries.map(([k, v]) => [k, `assets/${v.file}`]));
writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

const lines = entries.map(([k, v]) => {
  const bytes = readFileSync(join(dir, v.file));
  const [w, h] = size(bytes, v.file);
  const row = [v.file, createHash('sha256').update(bytes).digest('hex').slice(0, 8), w, h];
  const foot = anchors[k]?.footX;
  if (typeof foot === 'number' && foot !== 0.5) row.push(foot);
  return `  ${JSON.stringify(k)}: ${JSON.stringify(row)}`;
});
writeFileSync(generated, `{\n${lines.join(',\n')}\n}\n`);
console.log(`asset manifest: ${entries.length} image(s)`);
