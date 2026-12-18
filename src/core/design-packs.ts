import {
  TARGETS,
  type DesignPack,
  type InstalledPack,
  type RegistryIndex,
  type RegistryPackEntry,
  type SourceCheckState,
  type TargetId,
  type VisualTestReport,
} from './types';

const REGISTRY_KEY = 'registryUrl';
const PACK_PREFIX = 'designPack:';
const PREVIOUS_PREFIX = 'designPackPrevious:';
const SOURCE_PREFIX = 'sourceCheck:';

export const DEFAULT_REGISTRY_URL = () =>
  chrome.runtime.getURL('designs/registry.json');

async function sha256Hex(buffer: BufferSource): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function parseVersion(version: string): [number, number, number] | undefined {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(version.trim());
  if (!match) return undefined;
  return [
    Number.parseInt(match[1] ?? '0', 10),
    Number.parseInt(match[2] ?? '0', 10),
    Number.parseInt(match[3] ?? '0', 10),
  ];
}

function compareVersions(a: string, b: string): number | undefined {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) return undefined;
  for (let index = 0; index < 3; index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function semverSatisfies(version: string, range: string): boolean {
  const trimmed = range.trim();
  if (!trimmed) return true;
  return trimmed.split(/\s+/).every((token) => {
    if (token === '*' || token === 'x') return true;
    const match = /^(>=|<=|>|<|=)?(.+)$/.exec(token);
    if (!match) return false;
    const operator = match[1] ?? '=';
    const target = match[2] ?? '';
    const diff = compareVersions(version, target);
    if (diff === undefined) return false;
    switch (operator) {
      case '>=':
        return diff >= 0;
      case '<=':
        return diff <= 0;
      case '>':
        return diff > 0;
      case '<':
        return diff < 0;
      case '=':
        return diff === 0;
      default:
        return false;
    }
  });
}

export function validateDesignPack(value: unknown): {
  ok: boolean;
  errors: string[];
  pack?: DesignPack;
} {
  const errors: string[] = [];
  if (!value || typeof value !== 'object') {
    return { ok: false, errors: ['Pack is not an object.'] };
  }
  const pack = value as Partial<DesignPack>;
  if (!pack.target || !TARGETS.includes(pack.target)) {
    errors.push('Unknown or missing target.');
  }
  if (typeof pack.version !== 'string' || !parseVersion(pack.version)) {
    errors.push('Pack version is not semver.');
  }
  if (pack.schemaVersion !== 1) {
    errors.push('Unsupported pack schema version.');
  }
  if (typeof pack.rendererRange !== 'string') {
    errors.push('Missing rendererRange.');
  }
  if (
    !pack.canonical ||
    typeof pack.canonical.width !== 'number' ||
    pack.canonical.width <= 0
  ) {
    errors.push('Missing canonical width.');
  }
  const tokens = pack.tokens;
  const requiredTokens = [
    'fontFamily',
    'background',
    'pageBackground',
    'text',
    'muted',
    'title',
    'border',
    'radius',
    'padding',
    'titleSize',
    'titleWeight',
    'titleLineClamp',
    'descriptionSize',
    'descriptionLineClamp',
    'imageRatio',
    'imageRadius',
    'accent',
    'shadow',
  ];
  if (!tokens) {
    errors.push('Missing tokens.');
  } else {
    for (const token of requiredTokens) {
      if (!(token in tokens)) errors.push(`Missing token: ${token}.`);
    }
    for (const [key, value] of Object.entries(tokens)) {
      if (typeof value === 'number') continue;
      if (typeof value !== 'string') {
        errors.push(`Token ${key} must be a string or number.`);
        continue;
      }
      if (/url\s*\(|javascript:|expression\s*\(|[@;{}]/i.test(value)) {
        errors.push(`Token ${key} contains an unsafe CSS value.`);
      }
    }
  }
  if (
    pack.tokens &&
    typeof pack.tokens.imageRatio === 'string' &&
    !/^\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?$/.test(pack.tokens.imageRatio)
  ) {
    errors.push('imageRatio must be a numeric ratio such as 1.91 / 1.');
  }
  if (
    !pack.provenance ||
    !Array.isArray(pack.provenance.sourceUrls) ||
    !Array.isArray(pack.provenance.captureProfiles) ||
    typeof pack.provenance.capturedAt !== 'string'
  ) {
    errors.push('Missing pack provenance.');
  }
  return { ok: errors.length === 0, errors, pack: pack as DesignPack };
}

function validateRegistry(value: unknown): RegistryIndex | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const index = value as Partial<RegistryIndex>;
  if (index.schemaVersion !== 1 || !Array.isArray(index.packs)) {
    return undefined;
  }
  const packs = index.packs.filter(
    (entry): entry is RegistryPackEntry =>
      Boolean(
        entry &&
          typeof entry === 'object' &&
          TARGETS.includes((entry as RegistryPackEntry).target) &&
          typeof (entry as RegistryPackEntry).latest === 'string' &&
          typeof (entry as RegistryPackEntry).packUrl === 'string' &&
          typeof (entry as RegistryPackEntry).sha256 === 'string',
      ),
  );
  return {
    schemaVersion: 1,
    updatedAt:
      typeof index.updatedAt === 'string'
        ? index.updatedAt
        : new Date(0).toISOString(),
    packs,
  };
}

export async function getRegistryUrl(): Promise<string> {
  const stored = await chrome.storage.local.get(REGISTRY_KEY);
  const value = stored[REGISTRY_KEY];
  return typeof value === 'string' && value.trim()
    ? value.trim()
    : DEFAULT_REGISTRY_URL();
}

export async function setRegistryUrl(value: string): Promise<void> {
  await chrome.storage.local.set({ [REGISTRY_KEY]: value.trim() });
}

export async function fetchRegistry(
  registryUrl?: string,
): Promise<RegistryIndex> {
  const url = registryUrl ?? (await getRegistryUrl());
  const response = await fetch(url, {
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error(`Registry request failed with HTTP ${response.status}.`);
  }
  const parsed: unknown = await response.json();
  const registry = validateRegistry(parsed);
  if (!registry) throw new Error('Registry index is invalid.');
  return registry;
}

export async function fetchPackBytes(
  entry: RegistryPackEntry,
  registryUrl: string,
): Promise<{ pack: DesignPack; checksum: string; sourceUrl: string }> {
  const sourceUrl = new URL(entry.packUrl, registryUrl).href;
  const packUrl = new URL(sourceUrl);
  if (
    packUrl.protocol !== 'https:' &&
    packUrl.protocol !== 'chrome-extension:' &&
    !(
      packUrl.protocol === 'http:' &&
      (packUrl.hostname === 'localhost' || packUrl.hostname === '127.0.0.1')
    )
  ) {
    throw new Error('Design packs must be served over HTTPS.');
  }
  const response = await fetch(sourceUrl, {
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    throw new Error(`Pack request failed with HTTP ${response.status}.`);
  }
  const buffer = await response.arrayBuffer();
  const checksum = await sha256Hex(buffer);
  if (checksum !== entry.sha256) {
    throw new Error('Pack checksum does not match the registry.');
  }
  const parsed: unknown = JSON.parse(new TextDecoder().decode(buffer));
  const validation = validateDesignPack(parsed);
  if (!validation.ok || !validation.pack) {
    throw new Error(`Pack is invalid: ${validation.errors.join(' ')}`);
  }
  if (validation.pack.target !== entry.target) {
    throw new Error('Pack target does not match the registry entry.');
  }
  if (
    !semverSatisfies(
      chrome.runtime.getManifest().version,
      validation.pack.rendererRange,
    )
  ) {
    throw new Error(
      `Pack requires renderer ${validation.pack.rendererRange}; this extension is ${chrome.runtime.getManifest().version}.`,
    );
  }
  return { pack: validation.pack, checksum, sourceUrl };
}

export async function getInstalledPack(
  target: TargetId,
): Promise<InstalledPack | undefined> {
  const key = `${PACK_PREFIX}${target}`;
  const stored = await chrome.storage.local.get(key);
  const value = stored[key] as InstalledPack | undefined;
  return value?.pack ? value : undefined;
}

async function storePack(installed: InstalledPack): Promise<void> {
  const currentKey = `${PACK_PREFIX}${installed.pack.target}`;
  const previousKey = `${PREVIOUS_PREFIX}${installed.pack.target}`;
  const stored = await chrome.storage.local.get(currentKey);
  const current = stored[currentKey] as InstalledPack | undefined;
  if (current) {
    await chrome.storage.local.set({ [previousKey]: current });
  }
  await chrome.storage.local.set({ [currentKey]: installed });
}

export async function installPack(
  entry: RegistryPackEntry,
  registryUrl: string,
): Promise<InstalledPack> {
  const { pack, checksum, sourceUrl } = await fetchPackBytes(
    entry,
    registryUrl,
  );
  const installed: InstalledPack = {
    pack,
    sourceUrl,
    checksum,
    installedAt: new Date().toISOString(),
  };
  await storePack(installed);
  return installed;
}

export async function rollbackPack(
  target: TargetId,
): Promise<InstalledPack | undefined> {
  const previousKey = `${PREVIOUS_PREFIX}${target}`;
  const currentKey = `${PACK_PREFIX}${target}`;
  const stored = await chrome.storage.local.get([previousKey, currentKey]);
  const previous = stored[previousKey] as InstalledPack | undefined;
  const current = stored[currentKey] as InstalledPack | undefined;
  if (!previous) return undefined;
  await chrome.storage.local.set({
    [currentKey]: previous,
    [previousKey]: current,
  });
  return previous;
}

export async function ensureBundledPacks(): Promise<
  Record<TargetId, DesignPack>
> {
  const registryUrl = DEFAULT_REGISTRY_URL();
  const registry = await fetchRegistry(registryUrl);
  const packs = {} as Record<TargetId, DesignPack>;
  const rendererVersion = chrome.runtime.getManifest().version;

  for (const target of TARGETS) {
    const installed = await getInstalledPack(target);
    if (
      installed &&
      semverSatisfies(rendererVersion, installed.pack.rendererRange)
    ) {
      packs[target] = installed.pack;
      continue;
    }
    const entry = registry.packs.find((pack) => pack.target === target);
    if (!entry) continue;
    const { pack, checksum, sourceUrl } = await fetchPackBytes(
      entry,
      registryUrl,
    );
    const stored: InstalledPack = {
      pack,
      sourceUrl,
      checksum,
      installedAt: new Date().toISOString(),
    };
    await storePack(stored);
    packs[target] = pack;
  }
  return packs;
}

export async function getPackStatuses(): Promise<
  Record<
    string,
    { installed?: InstalledPack; previous?: InstalledPack }
  >
> {
  const stored = await chrome.storage.local.get(null);
  const statuses: Record<
    string,
    { installed?: InstalledPack; previous?: InstalledPack }
  > = {};
  for (const target of TARGETS) {
    statuses[target] = {
      installed: stored[`${PACK_PREFIX}${target}`] as InstalledPack | undefined,
      previous: stored[`${PREVIOUS_PREFIX}${target}`] as
        | InstalledPack
        | undefined,
    };
  }
  return statuses;
}

export async function checkPackSources(
  pack: DesignPack,
): Promise<SourceCheckState> {
  const key = `${SOURCE_PREFIX}${pack.target}`;
  const stored = await chrome.storage.local.get(key);
  const previous = stored[key] as SourceCheckState | undefined;
  const hashes: Record<string, string> = {};
  const errors: Record<string, string> = {};
  const changed: string[] = [];

  for (const url of pack.provenance.sourceUrls) {
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const text = await response.text();
      const hash = await sha256Hex(new TextEncoder().encode(text));
      hashes[url] = hash;
      if (previous?.hashes[url] && previous.hashes[url] !== hash) {
        changed.push(url);
      }
    } catch (error) {
      errors[url] = error instanceof Error ? error.message : 'Request failed.';
    }
  }

  const state: SourceCheckState = {
    checkedAt: new Date().toISOString(),
    hashes,
    errors,
    changed,
  };
  await chrome.storage.local.set({ [key]: state });
  return state;
}

export async function getSourceState(
  target: TargetId,
): Promise<SourceCheckState | undefined> {
  const key = `${SOURCE_PREFIX}${target}`;
  const stored = await chrome.storage.local.get(key);
  return stored[key] as SourceCheckState | undefined;
}

export async function loadVisualReport(): Promise<
  VisualTestReport | undefined
> {
  try {
    const response = await fetch(
      `${chrome.runtime.getURL('designs/visual-report.json')}?t=${Date.now()}`,
      {
        cache: 'no-store',
        credentials: 'omit',
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!response.ok) return undefined;
    return (await response.json()) as VisualTestReport;
  } catch {
    return undefined;
  }
}
