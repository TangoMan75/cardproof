const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'chrome-extension:']);

export function safeUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return SAFE_PROTOCOLS.has(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function safeImageUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
    if (
      url.protocol === 'data:' ||
      url.protocol === 'blob:' ||
      url.protocol === 'chrome-extension:'
    ) {
      return url.href;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function hostnameOf(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return new URL(value).hostname.replace(/^www\./, '');
  } catch {
    return undefined;
  }
}

export function originFavicon(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return new URL('/favicon.ico', value).href;
  } catch {
    return undefined;
  }
}

export function breadcrumbFor(
  pageUrl: string | undefined,
  domain: string | undefined,
): string | undefined {
  if (!pageUrl) return domain;
  try {
    const url = new URL(pageUrl);
    const parts = url.pathname
      .split('/')
      .filter(Boolean)
      .slice(0, 5)
      .map((part) => {
        try {
          return decodeURIComponent(part);
        } catch {
          return part;
        }
      });
    return [domain ?? url.hostname, ...parts].filter(Boolean).join(' › ');
  } catch {
    return domain;
  }
}

export function displayHandle(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
}
