import type {
  DublinCoreData,
  HtmlData,
  ManifestData,
  OEmbedEndpoint,
  OpenGraphData,
  OpenGraphImage,
  PageReport,
  RawLink,
  RawMeta,
  SchemaEntity,
  SchemaError,
  SectionStatus,
  TwitterData,
} from './types';

/**
 * Extracts metadata from a page.
 *
 * This function is injected into the active tab with chrome.scripting, so it
 * must stay self-contained: no imports, module-level constants, or helper
 * functions may be referenced at runtime.
 */
export function extractPageMetadata(doc: Document = document): PageReport {
  const baseUri = doc.baseURI || doc.URL;
  const pageUrl = doc.URL || baseUri;
  const capturedAt = new Date().toISOString();

  const clean = (value: string | null | undefined): string | undefined => {
    if (value === null || value === undefined) return undefined;
    const trimmed = value.replace(/\u00a0/g, ' ').trim();
    return trimmed.length > 0 ? trimmed : undefined;
  };

  const absolute = (value: string | null | undefined): string | undefined => {
    const cleaned = clean(value);
    if (!cleaned) return undefined;
    try {
      return new URL(cleaned, baseUri).href;
    } catch {
      return cleaned;
    }
  };

  const attribute = (element: Element, name: string): string | undefined =>
    clean(element.getAttribute(name));

  const relTokens = (element: Element): string[] =>
    (attribute(element, 'rel') ?? '')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

  const metaElements = Array.from(doc.querySelectorAll('meta'));
  const linkElements = Array.from(doc.querySelectorAll('link'));

  const metaItems: RawMeta[] = metaElements.map((element) => ({
    name: attribute(element, 'name')?.toLowerCase(),
    property: attribute(element, 'property')?.toLowerCase(),
    content: attribute(element, 'content') ?? '',
    httpEquiv: attribute(element, 'http-equiv'),
    charset: attribute(element, 'charset'),
  }));

  const rawLinks: RawLink[] = linkElements.map((element) => ({
    rel: attribute(element, 'rel') ?? '',
    href: attribute(element, 'href') ?? '',
    type: attribute(element, 'type'),
    sizes: attribute(element, 'sizes'),
    title: attribute(element, 'title'),
  }));

  const matchingMeta = (key: string): RawMeta[] =>
    metaItems.filter(
      (item) => item.name === key || item.property === key,
    );

  const firstMeta = (key: string): string | undefined =>
    matchingMeta(key).find((item) => item.content.length > 0)?.content;

  const statusFor = (
    hasData: boolean,
    warnings: string[],
    errors = 0,
  ): SectionStatus => {
    if (!hasData) return errors > 0 ? 'error' : 'empty';
    if (warnings.length > 0 || errors > 0) return 'partial';
    return 'ok';
  };

  const duplicateWarning = (
    key: string,
    label: string,
    warnings: string[],
  ): void => {
    const count = matchingMeta(key).filter(
      (item) => item.content.length > 0,
    ).length;
    if (count > 1) {
      warnings.push(`Duplicate ${label} tags found; the first value is used.`);
    }
  };

  const htmlWarnings: string[] = [];
  const htmlLinks = linkElements.map((element) => ({
    element,
    tokens: relTokens(element),
    href: absolute(attribute(element, 'href')),
  }));

  const canonicalLink = htmlLinks.find((link) =>
    link.tokens.includes('canonical'),
  );
  const iconLink =
    htmlLinks.find((link) => link.tokens.includes('icon')) ??
    htmlLinks.find((link) => link.tokens.includes('shortcut'));
  const touchIconLink = htmlLinks.find((link) =>
    link.tokens.includes('apple-touch-icon'),
  );

  const htmlData: HtmlData = {
    title: clean(doc.title),
    description: firstMeta('description'),
    author: firstMeta('author'),
    keywords: firstMeta('keywords'),
    robots: firstMeta('robots'),
    canonicalUrl: canonicalLink?.href,
    faviconUrl: iconLink?.href,
    touchIconUrl: touchIconLink?.href,
    language: clean(doc.documentElement.getAttribute('lang')),
    charset:
      clean(
        metaElements.find((element) => element.hasAttribute('charset'))
          ?.getAttribute('charset') ?? null,
      ) ?? clean(doc.characterSet),
    themeColor: firstMeta('theme-color'),
  };

  duplicateWarning('description', 'meta description', htmlWarnings);
  if (!htmlData.title) {
    htmlWarnings.push('The page has no title element.');
  }

  const htmlHasData = Boolean(
    htmlData.title ||
      htmlData.description ||
      htmlData.author ||
      htmlData.canonicalUrl ||
      htmlData.faviconUrl,
  );

  const ogItems = metaItems.filter((item) =>
    Boolean(item.property?.startsWith('og:')),
  );
  const ogWarnings: string[] = [];
  const ogScalars: Record<string, string | undefined> = {};

  const ogKeys: Record<string, string> = {
    'og:title': 'title',
    'og:type': 'type',
    'og:url': 'url',
    'og:description': 'description',
    'og:site_name': 'siteName',
    'og:locale': 'locale',
  };

  for (const [property, field] of Object.entries(ogKeys)) {
    const matches = ogItems.filter(
      (item) => item.property === property && item.content.length > 0,
    );
    if (matches.length > 1) {
      ogWarnings.push(
        `Duplicate ${property} tags found; the first value is used.`,
      );
    }
    if (matches[0]) {
      ogScalars[field] =
        field === 'url' ? absolute(matches[0].content) : matches[0].content;
    }
  }

  const ogImages: OpenGraphImage[] = [];
  let currentImage: OpenGraphImage | undefined;

  for (const item of ogItems) {
    const property = item.property;
    if (!property) continue;

    if (property === 'og:image' || property === 'og:image:url') {
      currentImage = { url: absolute(item.content) };
      ogImages.push(currentImage);
      continue;
    }

    if (property.startsWith('og:image:')) {
      if (!currentImage) {
        ogWarnings.push(`${property} appears before og:image and was ignored.`);
        continue;
      }
      switch (property) {
        case 'og:image:secure_url':
          currentImage.secureUrl = absolute(item.content);
          break;
        case 'og:image:type':
          currentImage.type = item.content || undefined;
          break;
        case 'og:image:alt':
          currentImage.alt = item.content || undefined;
          break;
        case 'og:image:width': {
          const width = Number.parseInt(item.content, 10);
          if (Number.isFinite(width)) currentImage.width = width;
          else ogWarnings.push('og:image:width is not a number.');
          break;
        }
        case 'og:image:height': {
          const height = Number.parseInt(item.content, 10);
          if (Number.isFinite(height)) currentImage.height = height;
          else ogWarnings.push('og:image:height is not a number.');
          break;
        }
        default:
          break;
      }
    }
  }

  const openGraphData: OpenGraphData = {
    title: ogScalars.title,
    type: ogScalars.type,
    url: ogScalars.url,
    description: ogScalars.description,
    siteName: ogScalars.siteName,
    locale: ogScalars.locale,
    images: ogImages,
  };

  if (ogItems.length > 0) {
    if (!openGraphData.type) ogWarnings.push('og:type is missing.');
    if (ogImages.length === 0) ogWarnings.push('og:image is missing.');
    if (!openGraphData.url) ogWarnings.push('og:url is missing.');
  }

  const ogHasData = Boolean(
    openGraphData.title ||
      openGraphData.type ||
      openGraphData.url ||
      openGraphData.description ||
      openGraphData.siteName ||
      openGraphData.locale ||
      ogImages.length,
  );

  const twitterItems = metaItems.filter((item) =>
    Boolean(item.name?.startsWith('twitter:')),
  );
  const twitterWarnings: string[] = [];

  const twitterScalar = (suffix: string): string | undefined => {
    const key = `twitter:${suffix}`;
    const matches = twitterItems.filter(
      (item) => item.name === key && item.content.length > 0,
    );
    if (matches.length > 1) {
      twitterWarnings.push(
        `Duplicate ${key} tags found; the first value is used.`,
      );
    }
    return matches[0]?.content;
  };

  const twitterData: TwitterData = {
    card: twitterScalar('card'),
    title: twitterScalar('title'),
    description: twitterScalar('description'),
    image: absolute(twitterScalar('image')),
    imageAlt: twitterScalar('image:alt'),
    site: twitterScalar('site'),
    creator: twitterScalar('creator'),
    player: absolute(twitterScalar('player')),
  };

  const playerWidth = twitterScalar('player:width');
  const playerHeight = twitterScalar('player:height');
  if (playerWidth) {
    const parsed = Number.parseInt(playerWidth, 10);
    if (Number.isFinite(parsed)) twitterData.playerWidth = parsed;
  }
  if (playerHeight) {
    const parsed = Number.parseInt(playerHeight, 10);
    if (Number.isFinite(parsed)) twitterData.playerHeight = parsed;
  }

  if (twitterItems.length > 0 && !twitterData.card) {
    twitterWarnings.push('twitter:card is missing.');
  } else if (twitterData.card) {
    const recognized = [
      'summary',
      'summary_large_image',
      'player',
      'app',
    ].includes(twitterData.card);
    if (!recognized) {
      twitterWarnings.push(
        `"${twitterData.card}" is not a recognized Twitter Card type.`,
      );
    }
  }

  if (twitterData.card === 'player') {
    if (!twitterData.player) {
      twitterWarnings.push('twitter:player is missing for a player card.');
    }
    if (!twitterData.playerWidth || !twitterData.playerHeight) {
      twitterWarnings.push(
        'twitter:player:width and twitter:player:height are required for a player card.',
      );
    }
  }

  const twitterHasData = Boolean(
    twitterData.card ||
      twitterData.title ||
      twitterData.description ||
      twitterData.image ||
      twitterData.site ||
      twitterData.creator,
  );

  const schemaErrors: SchemaError[] = [];
  const schemaEntities: SchemaEntity[] = [];
  const schemaWarnings: string[] = [];
  const schemaScripts = Array.from(
    doc.querySelectorAll('script[type]'),
  ).filter((script) => {
    const type = (script.getAttribute('type') ?? '').toLowerCase();
    return type.split(';')[0].trim() === 'application/ld+json';
  });

  const contextIsSchema = (context: unknown): boolean => {
    if (typeof context === 'string') {
      return context.toLowerCase().includes('schema.org');
    }
    if (Array.isArray(context)) return context.some(contextIsSchema);
    if (context && typeof context === 'object') {
      const vocab = (context as Record<string, unknown>)['@vocab'];
      return typeof vocab === 'string' && vocab.toLowerCase().includes('schema.org');
    }
    return false;
  };

  const resolveEntityUrls = (value: unknown, key?: string): unknown => {
    const urlKeys = new Set(['url', '@id', 'image', 'logo', 'sameAs']);
    if (typeof value === 'string' && key && urlKeys.has(key)) {
      return absolute(value) ?? value;
    }
    if (Array.isArray(value)) {
      return value.map((entry) => resolveEntityUrls(entry, key));
    }
    if (value && typeof value === 'object') {
      const output: Record<string, unknown> = {};
      for (const [childKey, childValue] of Object.entries(
        value as Record<string, unknown>,
      )) {
        output[childKey] = resolveEntityUrls(childValue, childKey);
      }
      return output;
    }
    return value;
  };

  const addEntity = (
    value: unknown,
    raw: string,
    blockIndex: number,
    inheritedContext: unknown,
  ): void => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      schemaWarnings.push(
        `JSON-LD block ${blockIndex + 1} does not contain an object entity.`,
      );
      return;
    }
    const entity = value as Record<string, unknown>;
    const typesValue = entity['@type'];
    const types = (
      typeof typesValue === 'string'
        ? [typesValue]
        : Array.isArray(typesValue)
          ? typesValue.filter((type): type is string => typeof type === 'string')
          : []
    ).filter(Boolean);

    const warnings: string[] = [];
    const context = entity['@context'] ?? inheritedContext;
    if (!context) {
      warnings.push('@context is missing.');
    } else if (!contextIsSchema(context)) {
      warnings.push('@context is not a Schema.org context.');
    }
    if (types.length === 0) {
      warnings.push('@type is missing.');
    }

    schemaEntities.push({
      types,
      primaryType: types[0],
      data: resolveEntityUrls(entity) as Record<string, unknown>,
      raw,
      warnings,
    });
  };

  schemaScripts.forEach((script, blockIndex) => {
    const raw = script.textContent ?? '';
    if (!raw.trim()) {
      schemaErrors.push({ blockIndex, message: 'JSON-LD block is empty.' });
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid JSON.';
      schemaErrors.push({ blockIndex, message });
      return;
    }

    const values = Array.isArray(parsed) ? parsed : [parsed];
    for (const value of values) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        schemaWarnings.push(
          `JSON-LD block ${blockIndex + 1} does not contain an object entity.`,
        );
        continue;
      }
      const graph = (value as Record<string, unknown>)['@graph'];
      const rootContext = (value as Record<string, unknown>)['@context'];
      if (Array.isArray(graph)) {
        if (graph.length === 0) {
          schemaWarnings.push(
            `JSON-LD block ${blockIndex + 1} has an empty @graph.`,
          );
        }
        for (const graphEntity of graph) {
          addEntity(graphEntity, raw, blockIndex, rootContext);
        }
      } else {
        addEntity(value, raw, blockIndex, rootContext);
      }
    }
  });

  if (schemaEntities.length > 0) {
    for (const entity of schemaEntities) {
      for (const warning of entity.warnings) {
        schemaWarnings.push(
          `${entity.primaryType ?? 'Entity'}: ${warning}`,
        );
      }
    }
  }

  const schemaHasData = schemaScripts.length > 0;
  const schemaStatus: SectionStatus =
    schemaHasData && schemaEntities.length === 0 && schemaErrors.length > 0
      ? 'error'
      : statusFor(schemaHasData, schemaWarnings, schemaErrors.length);

  const oembedEndpoints: OEmbedEndpoint[] = [];
  const oembedWarnings: string[] = [];
  const oembedTypes = new Set([
    'application/json+oembed',
    'text/xml+oembed',
  ]);

  for (const element of linkElements) {
    const tokens = relTokens(element);
    if (!tokens.includes('alternate')) continue;
    const type = (attribute(element, 'type') ?? '')
      .toLowerCase()
      .split(';')[0]
      .trim();
    if (!oembedTypes.has(type)) continue;
    const href = absolute(attribute(element, 'href'));
    if (!href) {
      oembedWarnings.push('An oEmbed link has no href.');
      continue;
    }
    oembedEndpoints.push({
      type,
      href,
      title: attribute(element, 'title'),
    });
  }

  const dublinCoreTerms: Record<string, string[]> = {};
  const dublinCoreOther: Record<string, string[]> = {};
  const coreTerms = new Set([
    'title',
    'creator',
    'date',
    'description',
    'subject',
    'publisher',
    'identifier',
  ]);

  for (const item of metaItems) {
    if (!item.name) continue;
    const match = /^(dc|dcterms)\.(.+)$/i.exec(item.name);
    if (!match || item.content.length === 0) continue;
    const term = (match[2] ?? '').toLowerCase();
    if (!term) continue;
    const target = coreTerms.has(term) ? dublinCoreTerms : dublinCoreOther;
    (target[term] ??= []).push(item.content);
  }

  const collapseValues = (
    source: Record<string, string[]>,
  ): Record<string, string | string[]> => {
    const output: Record<string, string | string[]> = {};
    for (const [term, values] of Object.entries(source)) {
      output[term] = values.length === 1 ? values[0]! : values;
    }
    return output;
  };

  const dublinCoreData: DublinCoreData = {
    terms: collapseValues(dublinCoreTerms),
    other: collapseValues(dublinCoreOther),
  };

  const manifestWarnings: string[] = [];
  const manifestLinks = linkElements.filter((element) =>
    relTokens(element).includes('manifest'),
  );
  if (manifestLinks.length > 1) {
    manifestWarnings.push(
      'Duplicate manifest links found; the first link is used.',
    );
  }
  const manifestHref = manifestLinks[0]
    ? absolute(attribute(manifestLinks[0], 'href'))
    : undefined;
  if (manifestLinks.length > 0 && !manifestHref) {
    manifestWarnings.push('The manifest link has no href.');
  }

  const manifestData: ManifestData = {
    url: manifestHref,
    icons: [],
    fetched: false,
  };

  return {
    url: pageUrl,
    baseUrl: baseUri,
    title: clean(doc.title) ?? '',
    capturedAt,
    standards: {
      html: {
        status: statusFor(htmlHasData, htmlWarnings),
        warnings: htmlWarnings,
        data: htmlData,
      },
      openGraph: {
        status: statusFor(ogHasData, ogWarnings),
        warnings: ogWarnings,
        data: openGraphData,
      },
      twitter: {
        status: statusFor(twitterHasData, twitterWarnings),
        warnings: twitterWarnings,
        data: twitterData,
      },
      schemaOrg: {
        status: schemaStatus,
        warnings: schemaWarnings,
        entities: schemaEntities,
        errors: schemaErrors,
        blockCount: schemaScripts.length,
      },
      oembed: {
        status:
          oembedEndpoints.length > 0
            ? statusFor(true, oembedWarnings)
            : oembedWarnings.length > 0
              ? 'partial'
              : 'empty',
        warnings: oembedWarnings,
        endpoints: oembedEndpoints,
      },
      dublinCore: {
        status: statusFor(
          Object.keys(dublinCoreData.terms).length > 0 ||
            Object.keys(dublinCoreData.other).length > 0,
          [],
        ),
        warnings: [],
        data: dublinCoreData,
      },
      manifest: {
        status: manifestData.url
          ? statusFor(true, manifestWarnings)
          : manifestWarnings.length > 0
            ? 'partial'
            : 'empty',
        warnings: manifestWarnings,
        data: manifestData,
      },
    },
    rawMeta: metaItems,
    rawLinks,
  };
}
