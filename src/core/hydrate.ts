import type { ManifestIcon, OEmbedEndpoint, PageReport } from './types';

function absolute(value: unknown, base: string): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  try {
    return new URL(value, base).href;
  } catch {
    return undefined;
  }
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export async function hydrateManifest(report: PageReport): Promise<void> {
  const section = report.standards.manifest;
  const data = section.data;
  if (!data.url) return;

  try {
    const response = await fetch(data.url, {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(10000),
    });
    data.fetched = true;
    data.contentType = response.headers.get('content-type') ?? undefined;
    if (!response.ok) {
      section.status = 'error';
      section.warnings.push(
        `The manifest could not be loaded (HTTP ${response.status}).`,
      );
      return;
    }
    const body = await response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      section.status = 'error';
      section.warnings.push('The manifest is not valid JSON.');
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      section.status = 'error';
      section.warnings.push('The manifest is not a JSON object.');
      return;
    }

    const manifest = parsed as Record<string, unknown>;
    data.name = stringValue(manifest.name);
    data.shortName = stringValue(manifest.short_name);
    data.description = stringValue(manifest.description);
    data.startUrl = absolute(manifest.start_url, data.url);
    data.scope = absolute(manifest.scope, data.url);
    data.display = stringValue(manifest.display);
    data.themeColor = stringValue(manifest.theme_color);
    data.backgroundColor = stringValue(manifest.background_color);
    data.icons = Array.isArray(manifest.icons)
      ? manifest.icons
          .map((entry): ManifestIcon | undefined => {
            if (!entry || typeof entry !== 'object') return undefined;
            const icon = entry as Record<string, unknown>;
            const src = absolute(icon.src, data.url!);
            if (!src) return undefined;
            return {
              src,
              sizes: stringValue(icon.sizes),
              type: stringValue(icon.type),
              purpose: stringValue(icon.purpose),
            };
          })
          .filter((icon): icon is ManifestIcon => Boolean(icon))
      : [];

    if (!data.name && !data.shortName) {
      section.warnings.push('The manifest has no name or short_name.');
    } else if (!data.shortName) {
      section.warnings.push('short_name is recommended but missing.');
    }
    if (data.icons.length === 0) {
      section.warnings.push('The manifest declares no icons.');
    }
    if (!data.startUrl) {
      section.warnings.push('The manifest has no start_url.');
    }
    const contentType = data.contentType?.toLowerCase() ?? '';
    if (
      contentType &&
      !contentType.includes('application/manifest+json') &&
      !contentType.includes('application/json')
    ) {
      section.warnings.push(
        'The manifest content type is not application/manifest+json.',
      );
    }
    section.status = section.warnings.length > 0 ? 'partial' : 'ok';
  } catch (error) {
    data.fetched = true;
    section.status = 'error';
    section.warnings.push(
      error instanceof Error
        ? `The manifest could not be loaded: ${error.message}`
        : 'The manifest could not be loaded.',
    );
  }
}

export interface OEmbedResult {
  ok: boolean;
  data?: Record<string, string>;
  raw?: string;
  error?: string;
}

function parseXml(raw: string): Record<string, string> | undefined {
  const document = new DOMParser().parseFromString(raw, 'application/xml');
  if (document.querySelector('parsererror')) return undefined;
  const root = document.documentElement;
  if (!root || root.localName !== 'oembed') return undefined;
  const output: Record<string, string> = {};
  for (const child of Array.from(root.children)) {
    output[child.localName] = child.textContent?.trim() ?? '';
  }
  return output;
}

export async function resolveOEmbed(endpoint: OEmbedEndpoint): Promise<OEmbedResult> {
  try {
    const response = await fetch(endpoint.href, {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      return { ok: false, error: `HTTP ${response.status}` };
    }
    const contentType = response.headers.get('content-type') ?? '';
    const raw = await response.text();
    if (contentType.includes('xml') || endpoint.type.includes('xml')) {
      const parsed = parseXml(raw);
      return parsed
        ? { ok: true, data: parsed, raw }
        : { ok: false, error: 'The response is not valid oEmbed XML.', raw };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'The response is not an oEmbed object.', raw };
    }
    const data: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string') data[key] = value;
      else if (typeof value === 'number') data[key] = String(value);
    }
    return { ok: true, data, raw };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'The request failed.',
    };
  }
}
