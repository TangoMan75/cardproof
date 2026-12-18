import type { CardModel } from './types';

const cache = new Map<string, Promise<string | undefined>>();

function isLocal(url: string): boolean {
  return (
    url.startsWith('data:') ||
    url.startsWith('blob:') ||
    url.startsWith('chrome-extension://')
  );
}

async function fetchToObjectUrl(url: string | undefined): Promise<string | undefined> {
  if (!url) return undefined;
  if (isLocal(url)) return url;
  try {
    const response = await fetch(url, {
      cache: 'force-cache',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return undefined;
    const blob = await response.blob();
    if (!blob.type.startsWith('image/')) {
      // Some CDNs return octet-stream for images. The <img> element can still
      // decode it, so keep the blob when it has bytes.
      if (blob.size === 0) return undefined;
    }
    return URL.createObjectURL(blob);
  } catch {
    return undefined;
  }
}

export function prepareImage(url: string | undefined): Promise<string | undefined> {
  if (!url) return Promise.resolve(undefined);
  const existing = cache.get(url);
  if (existing) return existing;
  const promise = fetchToObjectUrl(url);
  cache.set(url, promise);
  return promise;
}

export async function prepareCardImages(model: CardModel): Promise<CardModel> {
  const [imageUrl, faviconUrl] = await Promise.all([
    prepareImage(model.imageUrl),
    prepareImage(model.faviconUrl),
  ]);
  return {
    ...model,
    imageUrl,
    faviconUrl,
  };
}
