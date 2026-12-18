import type { CardModel, DesignPack, TargetId } from '../core/types';
import { safeUrl } from '../core/urls';
import './cards.css';

type Child = Node | string | null | undefined | false;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function link(text: string, url: string | undefined, className: string): HTMLElement {
  const href = safeUrl(url);
  if (!href) return el('span', className, text);
  const anchor = el('a', className, text);
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noreferrer noopener';
  return anchor;
}

function media(
  model: CardModel,
  className: string,
  player = false,
): HTMLElement | undefined {
  if (!model.imageUrl) return undefined;
  const wrapper = el('div', `card-media ${className}`);
  wrapper.dataset.imageState = 'loading';
  const image = el('img', 'card-image');
  image.src = model.imageUrl;
  image.alt = model.imageAlt ?? '';
  image.decoding = 'async';
  image.referrerPolicy = 'no-referrer';
  image.addEventListener('load', () => {
    wrapper.dataset.imageState = 'loaded';
  });
  image.addEventListener('error', () => {
    wrapper.dataset.imageState = 'error';
    wrapper.classList.add('is-broken');
  });
  wrapper.append(image);
  if (player) {
    const overlay = el('div', 'player-overlay');
    overlay.append(el('span', 'player-play'));
    wrapper.append(overlay);
  }
  const fallback = el('div', 'media-fallback', 'Preview unavailable');
  wrapper.append(fallback);
  return wrapper;
}

function favicon(url: string | undefined, className = 'favicon'): HTMLElement | undefined {
  if (!url) return undefined;
  const image = el('img', className);
  image.src = url;
  image.alt = '';
  image.decoding = 'async';
  image.referrerPolicy = 'no-referrer';
  image.addEventListener('error', () => {
    image.style.display = 'none';
  });
  return image;
}

function applyTokens(card: HTMLElement, pack: DesignPack): void {
  const style = card.style;
  style.setProperty('--card-width', `${pack.canonical.width}px`);
  style.setProperty('--font-family', pack.tokens.fontFamily);
  style.setProperty('--bg', pack.tokens.background);
  style.setProperty('--page-bg', pack.tokens.pageBackground);
  style.setProperty('--text', pack.tokens.text);
  style.setProperty('--muted', pack.tokens.muted);
  style.setProperty('--title', pack.tokens.title);
  style.setProperty('--border', pack.tokens.border);
  style.setProperty('--radius', pack.tokens.radius);
  style.setProperty('--card-padding', pack.tokens.padding);
  style.setProperty('--title-size', pack.tokens.titleSize);
  style.setProperty('--title-weight', pack.tokens.titleWeight);
  style.setProperty('--title-lines', String(pack.tokens.titleLineClamp));
  style.setProperty('--desc-size', pack.tokens.descriptionSize);
  style.setProperty('--desc-lines', String(pack.tokens.descriptionLineClamp));
  style.setProperty('--image-ratio', pack.tokens.imageRatio);
  style.setProperty('--image-radius', pack.tokens.imageRadius);
  style.setProperty('--accent', pack.tokens.accent);
  style.setProperty('--shadow', pack.tokens.shadow);
}

function cardRoot(target: TargetId, pack: DesignPack): HTMLElement {
  const card = el('article', `card card--${target}`);
  card.dataset.target = target;
  card.dataset.designVersion = pack.version;
  applyTokens(card, pack);
  return card;
}

function googleCard(model: CardModel, pack: DesignPack): HTMLElement {
  const card = cardRoot('google', pack);
  const site = el('div', 'g-site');
  const icon = favicon(model.faviconUrl, 'g-favicon');
  if (icon) site.append(icon);
  const meta = el('div', 'g-site-meta');
  if (model.siteName) meta.append(el('div', 'g-site-name', model.siteName));
  if (model.breadcrumb) meta.append(el('div', 'g-breadcrumb', model.breadcrumb));
  site.append(meta);
  card.append(site);
  card.append(link(model.title ?? 'Untitled result', model.url, 'g-title clamp-title'));
  if (model.description) {
    card.append(el('div', 'g-description clamp-desc', model.description));
  }
  return card;
}

function facebookCard(model: CardModel, pack: DesignPack): HTMLElement {
  const card = cardRoot('facebook', pack);
  const image = media(model, 'fb-media');
  if (image) card.append(image);
  const body = el('div', 'fb-body');
  if (model.domain) body.append(el('div', 'fb-domain', model.domain.toUpperCase()));
  body.append(link(model.title ?? 'Untitled link', model.url, 'fb-title clamp-title'));
  if (model.description) {
    body.append(el('div', 'fb-description clamp-desc', model.description));
  }
  card.append(body);
  return card;
}

function xCard(model: CardModel, pack: DesignPack): HTMLElement {
  const type =
    model.cardType === 'summary' ||
    model.cardType === 'player' ||
    model.cardType === 'app'
      ? model.cardType
      : model.cardType === 'summary_large_image'
        ? 'large'
        : 'plain';
  const card = cardRoot('x', pack);
  card.classList.add(`x-card--${type}`);

  const body = el('div', 'x-body');
  if (model.domain) body.append(el('div', 'x-domain', model.domain));
  body.append(link(model.title ?? 'Untitled link', model.url, 'x-title clamp-title'));
  if (model.description) {
    body.append(el('div', 'x-description clamp-desc', model.description));
  }

  if (type === 'summary' || type === 'app') {
    const image = media(model, 'x-media x-media--square');
    if (image) {
      const row = el('div', 'x-summary-row');
      row.append(body, image);
      card.append(row);
    } else {
      card.append(body);
    }
  } else if (type === 'player') {
    const image = media(model, 'x-media x-media--player', true);
    if (image) card.append(image);
    card.append(body);
  } else {
    const image = media(model, 'x-media');
    if (image) card.append(image);
    card.append(body);
  }

  return card;
}

function linkedinCard(model: CardModel, pack: DesignPack): HTMLElement {
  const card = cardRoot('linkedin', pack);
  const image = media(model, 'li-media');
  if (image) card.append(image);
  const body = el('div', 'li-body');
  if (model.domain) body.append(el('div', 'li-domain', model.domain));
  body.append(link(model.title ?? 'Untitled link', model.url, 'li-title clamp-title'));
  if (model.description) {
    body.append(el('div', 'li-description clamp-desc', model.description));
  }
  card.append(body);
  return card;
}

function whatsappCard(model: CardModel, pack: DesignPack): HTMLElement {
  const card = cardRoot('whatsapp', pack);
  const linkCard = el('div', 'wa-link');
  const text = el('div', 'wa-text');
  text.append(link(model.title ?? 'Untitled link', model.url, 'wa-title clamp-title'));
  if (model.description) {
    text.append(el('div', 'wa-description clamp-desc', model.description));
  }
  if (model.domain) text.append(el('div', 'wa-domain', model.domain));
  linkCard.append(text);
  const image = media(model, 'wa-media');
  if (image) linkCard.append(image);
  card.append(linkCard);
  return card;
}

function discordCard(model: CardModel, pack: DesignPack): HTMLElement {
  const card = cardRoot('discord', pack);
  const body = el('div', 'dc-body');
  if (model.siteName) body.append(el('div', 'dc-site', model.siteName));
  body.append(link(model.title ?? 'Untitled link', model.url, 'dc-title clamp-title'));
  if (model.description) {
    body.append(el('div', 'dc-description clamp-desc', model.description));
  }
  const image = media(model, 'dc-media');
  if (image) body.append(image);
  if (model.domain) body.append(el('div', 'dc-footer', model.domain));
  card.append(body);
  return card;
}

function slackCard(model: CardModel, pack: DesignPack): HTMLElement {
  const card = cardRoot('slack', pack);
  const body = el('div', 'slack-body');
  const header = el('div', 'slack-header');
  const icon = favicon(model.faviconUrl, 'slack-favicon');
  if (icon) header.append(icon);
  if (model.siteName) header.append(el('span', 'slack-site', model.siteName));
  body.append(header);
  body.append(link(model.title ?? 'Untitled link', model.url, 'slack-title clamp-title'));
  if (model.description) {
    body.append(el('div', 'slack-description clamp-desc', model.description));
  }
  const image = media(model, 'slack-media');
  if (image) body.append(image);
  card.append(body);
  return card;
}

export function renderCard(
  target: TargetId,
  model: CardModel,
  pack: DesignPack,
): HTMLElement {
  switch (target) {
    case 'google':
      return googleCard(model, pack);
    case 'facebook':
      return facebookCard(model, pack);
    case 'x':
      return xCard(model, pack);
    case 'linkedin':
      return linkedinCard(model, pack);
    case 'whatsapp':
      return whatsappCard(model, pack);
    case 'discord':
      return discordCard(model, pack);
    case 'slack':
      return slackCard(model, pack);
  }
}
