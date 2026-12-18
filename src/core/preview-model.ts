import type {
  CardModel,
  FieldValue,
  PageReport,
  SchemaEntity,
  TargetId,
} from './types';
import {
  breadcrumbFor,
  displayHandle,
  hostnameOf,
  originFavicon,
  safeImageUrl,
  safeUrl,
} from './urls';

type Candidate = [value: string | undefined, source: string | undefined];

function pick(
  fields: Record<string, FieldValue>,
  key: string,
  candidates: Candidate[],
): string | undefined {
  const match = candidates.find(([value]) => Boolean(value));
  if (!match) return undefined;
  fields[key] = { value: match[0], source: match[1] ?? 'unknown' };
  return match[0];
}

function firstImage(report: PageReport): { url?: string; alt?: string } {
  const image = report.standards.openGraph.data.images[0];
  if (!image) return {};
  return {
    url: safeImageUrl(image.secureUrl ?? image.url),
    alt: image.alt,
  };
}

function schemaEntityName(
  entities: SchemaEntity[],
  typeName: string,
): string | undefined {
  const entity = entities.find((candidate) =>
    candidate.types.some((type) => type.toLowerCase() === typeName.toLowerCase()),
  );
  const name = entity?.data.name;
  return typeof name === 'string' ? name : undefined;
}

function baseModel(target: TargetId): CardModel {
  return {
    target,
    fields: {},
    warnings: [],
  };
}

export function buildCardModel(
  target: TargetId,
  report: PageReport,
): CardModel {
  const html = report.standards.html.data;
  const og = report.standards.openGraph.data;
  const twitter = report.standards.twitter.data;
  const model = baseModel(target);
  const pageUrl = report.url;
  const domain = hostnameOf(og.url ?? html.canonicalUrl ?? pageUrl);
  const ogImage = firstImage(report);
  const favicon = safeImageUrl(html.faviconUrl ?? originFavicon(pageUrl));

  if (target === 'google') {
    const schemaSite = schemaEntityName(
      report.standards.schemaOrg.entities,
      'WebSite',
    );
    model.title = pick(model.fields, 'title', [
      [html.title, 'HTML title'],
      [og.title, 'og:title'],
      [twitter.title, 'twitter:title'],
    ]);
    model.description = pick(model.fields, 'description', [
      [html.description, 'meta description'],
      [og.description, 'og:description'],
    ]);
    model.url = pick(model.fields, 'url', [
      [safeUrl(html.canonicalUrl), 'canonical'],
      [safeUrl(og.url), 'og:url'],
      [pageUrl, 'page URL'],
    ]);
    model.siteName = pick(model.fields, 'siteName', [
      [schemaSite, 'Schema.org WebSite'],
      [og.siteName, 'og:site_name'],
      [domain, 'page domain'],
    ]);
    model.breadcrumb = breadcrumbFor(model.url, domain);
    model.faviconUrl = pick(model.fields, 'favicon', [
      [favicon, html.faviconUrl ? 'link rel=icon' : '/favicon.ico fallback'],
    ]);
    if (!html.title) {
      model.warnings.push('The page has no title element.');
    }
    if (!model.description) {
      model.warnings.push('No description.');
    }
    return model;
  }

  if (target === 'facebook') {
    model.title = pick(model.fields, 'title', [
      [og.title, 'og:title'],
      [html.title, 'HTML title'],
    ]);
    model.description = pick(model.fields, 'description', [
      [og.description, 'og:description'],
      [html.description, 'meta description'],
    ]);
    model.imageUrl = pick(model.fields, 'image', [
      [ogImage.url, 'og:image'],
    ]);
    model.imageAlt = ogImage.alt ?? model.title;
    model.url = pick(model.fields, 'url', [
      [safeUrl(og.url), 'og:url'],
      [safeUrl(html.canonicalUrl), 'canonical'],
      [pageUrl, 'page URL'],
    ]);
    model.domain = domain;
    model.siteName = og.siteName;
    if (!og.title && !html.title) model.warnings.push('No title.');
    if (!og.description && !html.description) {
      model.warnings.push('No description.');
    }
    if (!model.imageUrl) {
      model.warnings.push('No Open Graph image; Facebook uses a text card.');
    }
    return model;
  }

  if (target === 'x') {
    model.cardType = twitter.card;
    model.title = pick(model.fields, 'title', [
      [twitter.title, 'twitter:title'],
      [og.title, 'og:title'],
      [html.title, 'HTML title'],
    ]);
    model.description = pick(model.fields, 'description', [
      [twitter.description, 'twitter:description'],
      [og.description, 'og:description'],
      [html.description, 'meta description'],
    ]);
    model.imageUrl = pick(model.fields, 'image', [
      [safeImageUrl(twitter.image), 'twitter:image'],
      [ogImage.url, 'og:image'],
    ]);
    model.imageAlt =
      twitter.imageAlt ?? ogImage.alt ?? model.title;
    model.url = pick(model.fields, 'url', [
      [safeUrl(og.url), 'og:url'],
      [safeUrl(html.canonicalUrl), 'canonical'],
      [pageUrl, 'page URL'],
    ]);
    model.domain = domain;
    model.siteHandle = displayHandle(twitter.site);
    model.creatorHandle = displayHandle(twitter.creator);
    model.playerUrl = safeUrl(twitter.player);
    model.playerWidth = twitter.playerWidth;
    model.playerHeight = twitter.playerHeight;
    if (!twitter.card) {
      model.warnings.push(
        'twitter:card is missing; X will show a plain link.',
      );
    }
    if (twitter.card === 'player' && !model.playerUrl) {
      model.warnings.push('Player card has no twitter:player URL.');
    }
    return model;
  }

  // LinkedIn, WhatsApp, Discord, and Slack all prefer Open Graph, then HTML.
  model.title = pick(model.fields, 'title', [
    [og.title, 'og:title'],
    [html.title, 'HTML title'],
  ]);
  model.description = pick(model.fields, 'description', [
    [og.description, 'og:description'],
    [html.description, 'meta description'],
  ]);
  model.imageUrl = pick(model.fields, 'image', [
    [ogImage.url, 'og:image'],
  ]);
  model.imageAlt = ogImage.alt ?? model.title;
  model.url = pick(model.fields, 'url', [
    [safeUrl(og.url), 'og:url'],
    [safeUrl(html.canonicalUrl), 'canonical'],
    [pageUrl, 'page URL'],
  ]);
  model.domain = domain;
  model.siteName = og.siteName ?? domain;
  model.faviconUrl = favicon;
  model.themeColor = html.themeColor;

  if (!model.title) model.warnings.push('No title.');
  if (!model.imageUrl) {
    model.warnings.push('No image; the target uses its no-image layout.');
  }

  return model;
}

export function buildAllCardModels(
  report: PageReport,
): Record<TargetId, CardModel> {
  return {
    google: buildCardModel('google', report),
    facebook: buildCardModel('facebook', report),
    x: buildCardModel('x', report),
    linkedin: buildCardModel('linkedin', report),
    whatsapp: buildCardModel('whatsapp', report),
    discord: buildCardModel('discord', report),
    slack: buildCardModel('slack', report),
  };
}
