import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packsDir = join(root, 'public', 'designs', 'packs');
const targetOrder = [
  'google',
  'facebook',
  'x',
  'linkedin',
  'whatsapp',
  'discord',
  'slack',
];

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

const files = (await readdir(packsDir))
  .filter((file) => file.endsWith('.json'))
  .sort();

const packs = [];
for (const file of files) {
  const buffer = await readFile(join(packsDir, file));
  const pack = JSON.parse(buffer.toString('utf8'));
  if (!targetOrder.includes(pack.target)) {
    throw new Error(`Unknown target "${pack.target}" in ${file}`);
  }
  if (!pack.version || !pack.rendererRange || !pack.provenance) {
    throw new Error(`Pack ${file} is missing version, rendererRange, or provenance`);
  }
  packs.push({
    entry: {
      target: pack.target,
      latest: pack.version,
      packUrl: `packs/${file}`,
      sha256: sha256(buffer),
      rendererRange: pack.rendererRange,
      sourceUrls: pack.provenance.sourceUrls ?? [],
    },
    order: targetOrder.indexOf(pack.target),
    capturedAt: pack.provenance.capturedAt,
  });
}

packs.sort((a, b) => a.order - b.order);

const latestCapture = packs
  .map(({ capturedAt }) => capturedAt)
  .filter(Boolean)
  .sort()
  .at(-1);
const parsedCapture = latestCapture ? new Date(latestCapture) : new Date(0);
const updatedAt = Number.isNaN(parsedCapture.valueOf())
  ? new Date(0).toISOString()
  : parsedCapture.toISOString();

const registry = {
  schemaVersion: 1,
  updatedAt,
  packs: packs.map(({ entry }) => entry),
};

await writeFile(
  join(root, 'public', 'designs', 'registry.json'),
  `${JSON.stringify(registry, null, 2)}\n`,
);

console.log(`Design registry written with ${packs.length} pack(s).`);
