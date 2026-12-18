import fixtureConfig from './fixtures.json';
import type {
  PageReport,
  SchemaEntity,
  SectionStatus,
  TargetId,
} from './types';

export interface FixtureConfig {
  baseFixtures: string[];
  targetSpecific: Partial<Record<TargetId, string[]>>;
}

export const FIXTURE_CONFIG = fixtureConfig as FixtureConfig;

export function fixturesForTarget(target: TargetId): string[] {
  return [
    ...FIXTURE_CONFIG.baseFixtures,
    ...(FIXTURE_CONFIG.targetSpecific[target] ?? []),
  ];
}

export function allFixturePairs(): Array<{ target: TargetId; fixture: string }> {
  const targets: TargetId[] = [
    'google',
    'facebook',
    'x',
    'linkedin',
    'whatsapp',
    'discord',
    'slack',
  ];
  return targets.flatMap((target) =>
    fixturesForTarget(target).map((fixture) => ({ target, fixture })),
  );
}

function section<T>(data: T, status: SectionStatus = 'ok'): { data: T; status: SectionStatus; warnings: string[] } {
  return { data, status, warnings: [] };
}

function schemaEntity(type: string, data: Record<string, unknown>): SchemaEntity {
  return {
    types: [type],
    primaryType: type,
    data,
    raw: JSON.stringify({ '@context': 'https://schema.org', '@type': type, ...data }, null, 2),
    warnings: [],
  };
}

export function buildFixtureReport(
  fixture: string,
  assetBase = window.location.href,
): PageReport {
  const asset = (name: string): string => new URL(`fixtures/${name}`, assetBase).href;
  const pageUrl = 'https://example.com/articles/example';
  const image = asset('cover.svg');
  const square = asset('square.svg');
  const favicon = asset('favicon.svg');

  let title = 'How metadata shapes link previews';
  let description =
    'A practical guide to Open Graph, Twitter Cards, structured data, and the previews they produce.';
  let currentImage: string | undefined = image;
  let twitterCard = 'summary_large_image';
  let playerUrl: string | undefined;
  let playerWidth: number | undefined;
  let playerHeight: number | undefined;

  if (fixture === 'long') {
    title =
      'How metadata shapes link previews across search engines, social networks, chat apps, and every other place a URL can appear';
    description =
      'A long-form guide to Open Graph, Twitter Cards, Schema.org JSON-LD, oEmbed, Dublin Core, and web app manifests, including fallback rules, truncation limits, image crops, and the exact places where each target displays your content.';
  } else if (fixture === 'minimal') {
    title = 'Minimal title only';
    description = '';
    currentImage = undefined;
    twitterCard = '';
  } else if (fixture === 'no-image') {
    currentImage = undefined;
  } else if (fixture === 'broken-image') {
    currentImage = 'data:image/png;base64,AAAA';
  } else if (fixture === 'non-latin') {
    title = 'Café 東京 مرحبا — メタデータのプレビュー';
    description =
      'Une description avec des accents, des caractères CJK, et un texte arabe pour vérifier le rendu.';
  } else if (fixture === 'x-summary') {
    twitterCard = 'summary';
    currentImage = square;
  } else if (fixture === 'x-player') {
    twitterCard = 'player';
    playerUrl = 'https://example.com/embed/42';
    playerWidth = 1280;
    playerHeight = 720;
  }

  const html = {
    title,
    description: description || undefined,
    author: 'Jane Doe',
    keywords: 'metadata, previews, open graph',
    robots: 'index, follow',
    canonicalUrl: pageUrl,
    faviconUrl: favicon,
    touchIconUrl: favicon,
    language: 'en',
    charset: 'UTF-8',
    themeColor: '#0b57d0',
  };

  const openGraph = {
    title,
    type: 'article',
    url: pageUrl,
    description: description || undefined,
    siteName: 'Example Site',
    locale: 'en_US',
    images: currentImage
      ? [
          {
            url: currentImage,
            secureUrl: currentImage,
            type: currentImage.startsWith('data:') ? 'image/png' : 'image/svg+xml',
            width: 1200,
            height: 630,
            alt: 'Cardproof card artwork',
          },
        ]
      : [],
  };

  const twitter = {
    card: twitterCard || undefined,
    title,
    description: description || undefined,
    image: currentImage,
    imageAlt: 'Cardproof card artwork',
    site: '@example',
    creator: '@jane',
    player: playerUrl,
    playerWidth,
    playerHeight,
  };

  return {
    url: pageUrl,
    baseUrl: pageUrl,
    title,
    capturedAt: new Date().toISOString(),
    standards: {
      html: section(html),
      openGraph: section(openGraph),
      twitter: section(twitter),
      schemaOrg: {
        status: 'ok',
        warnings: [],
        blockCount: 1,
        errors: [],
        entities: [
          schemaEntity('WebSite', { name: 'Example Site', url: pageUrl }),
          schemaEntity('Article', {
            headline: title,
            datePublished: '2026-12-12',
            author: { '@type': 'Person', name: 'Jane Doe' },
          }),
        ],
      },
      oembed: {
        status: 'ok',
        warnings: [],
        endpoints: [
          {
            type: 'application/json+oembed',
            href: 'https://example.com/oembed?url=https%3A%2F%2Fexample.com%2Farticles%2Fexample',
          },
        ],
      },
      dublinCore: {
        status: 'ok',
        warnings: [],
        data: {
          terms: { title, creator: 'Jane Doe', date: '2026-12-12' },
          other: {},
        },
      },
      manifest: {
        status: 'ok',
        warnings: [],
        data: {
          url: new URL('manifest.json', assetBase).href,
          name: 'Example App',
          shortName: 'Example',
          startUrl: pageUrl,
          display: 'standalone',
          themeColor: '#0b57d0',
          icons: [],
          fetched: false,
        },
      },
    },
    rawMeta: [],
    rawLinks: [],
  };
}
