import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import pngjs from 'pngjs';

const { PNG } = pngjs;

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  return process.argv[index + 1] ?? fallback;
}

const targets = [
  'google',
  'facebook',
  'x',
  'linkedin',
  'whatsapp',
  'discord',
  'slack',
];
const target = arg('target');
const fixture = arg('fixture', 'default');
const force = process.argv.includes('--force');

if (!target || !targets.includes(target)) {
  console.error(
    `Usage: npm run promote -- --target <${targets.join('|')}> [--fixture default] [--candidate path.png] [--force]`,
  );
  process.exit(1);
}

const candidatePath = resolve(
  arg(
    'candidate',
    join('public', 'designs', 'candidates', `${target}-${fixture}.png`),
  ),
);
const baselinePath = resolve(
  join('public', 'designs', 'baselines', `${target}-${fixture}.png`),
);

async function main() {
  const candidateBuffer = await readFile(candidatePath);
  const candidate = PNG.sync.read(candidateBuffer);

  let existing;
  try {
    existing = PNG.sync.read(await readFile(baselinePath));
  } catch {
    existing = undefined;
  }

  if (
    existing &&
    (existing.width !== candidate.width || existing.height !== candidate.height) &&
    !force
  ) {
    throw new Error(
      `Candidate is ${candidate.width}x${candidate.height}, baseline is ${existing.width}x${existing.height}. Use --force to replace the baseline anyway.`,
    );
  }

  await mkdir(dirname(baselinePath), { recursive: true });
  await copyFile(candidatePath, baselinePath);

  const provenancePath = resolve(
    join('public', 'designs', 'baselines', 'provenance.json'),
  );
  let provenance = { entries: [] };
  try {
    provenance = JSON.parse(await readFile(provenancePath, 'utf8'));
  } catch {
    // First promoted baseline.
  }
  provenance.entries.push({
    target,
    fixture,
    promotedAt: new Date().toISOString(),
    width: candidate.width,
    height: candidate.height,
    candidate: relative(resolve('.'), candidatePath),
    candidateSha256: createHash('sha256').update(candidateBuffer).digest('hex'),
    baseline: relative(resolve('.'), baselinePath),
  });
  await writeFile(provenancePath, `${JSON.stringify(provenance, null, 2)}\n`);

  console.log(`Promoted ${candidatePath}`);
  console.log(`Baseline  ${baselinePath}`);
  console.log('Run npm run test:visual, then npm run build.');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
