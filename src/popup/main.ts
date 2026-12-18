import {
  ensureBundledPacks,
  getInstalledPack,
  loadVisualReport,
  semverSatisfies,
} from '../core/design-packs';
import {
  copyText,
  downloadJson,
  h,
  jsonBlock,
  statusBadge,
  clear,
} from '../core/dom';
import { extractPageMetadata } from '../core/extract-page';
import { hydrateManifest, resolveOEmbed } from '../core/hydrate';
import { prepareCardImages } from '../core/image-cache';
import { buildAllCardModels } from '../core/preview-model';
import {
  TARGETS,
  TARGET_LABELS,
  type CardModel,
  type DesignPack,
  type PageReport,
  type TargetId,
} from '../core/types';
import { hostnameOf } from '../core/urls';
import { renderCard } from '../previews/cards';
import './popup.css';

type TabId = TargetId | 'metadata' | 'design';

interface State {
  tab?: chrome.tabs.Tab;
  report?: PageReport;
  packs: Partial<Record<TargetId, DesignPack>>;
  models: Partial<Record<TargetId, CardModel>>;
  selectedTab: TabId;
  developerMode: boolean;
  loading: boolean;
  restricted?: string;
  error?: string;
}

const state: State = {
  packs: {},
  models: {},
  selectedTab: 'google',
  developerMode: false,
  loading: true,
};

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app');

const popup = h('div', 'popup');
const brandIcon = h('img', 'brand-icon');
brandIcon.src = chrome.runtime.getURL('icons/icon-32.png');
brandIcon.alt = '';
const statusText = h('span', 'status-text', 'Scanning active tab...');
const statusDetail = h('span', 'status-detail', '');
const statusLine = h('div', 'status-line', statusText, statusDetail);

const refreshButton = actionButton('Refresh', 'refresh');
const copyButton = actionButton('Copy JSON', 'copy');
const downloadButton = actionButton('Download', 'download');

const tabBar = h('nav', 'tabs');
tabBar.setAttribute('role', 'tablist');
tabBar.setAttribute('aria-label', 'Preview target');

const content = h('main', 'content');
const devToggle = h('input', 'dev-checkbox') as HTMLInputElement;
devToggle.type = 'checkbox';
devToggle.id = 'developer-mode';
const devLabel = h('label', 'dev-toggle');
devLabel.htmlFor = 'developer-mode';
devLabel.append(devToggle, h('span', 'dev-label', 'Developer mode'));

const footer = h('footer', 'footer');
const footerVersion = h('span', 'footer-version', '');
footer.append(devLabel, footerVersion);

const header = h(
  'header',
  'topbar',
  h('div', 'brand', brandIcon, h('div', 'brand-copy', h('strong', 'brand-name', 'Cardproof'), h('span', 'brand-sub', 'link preview inspector'))),
  h('div', 'actions', refreshButton, copyButton, downloadButton),
);

popup.append(header, statusLine, tabBar, content, footer);
app.append(popup);

let renderGeneration = 0;
let currentObjectUrls: string[] = [];

function actionButton(label: string, action: string): HTMLButtonElement {
  const button = h('button', `icon-button icon-button--${action}`, label);
  button.type = 'button';
  button.title = label;
  return button;
}

function isInspectable(url: string | undefined): boolean {
  return Boolean(url && /^https?:\/\//i.test(url));
}

function setLoading(loading: boolean, message?: string): void {
  state.loading = loading;
  popup.classList.toggle('is-loading', loading);
  if (message) statusText.textContent = message;
  updateHeaderState();
}

function updateHeaderState(): void {
  const hasReport = Boolean(state.report);
  refreshButton.disabled = state.loading;
  copyButton.disabled = !hasReport || state.loading;
  downloadButton.disabled = !hasReport || state.loading;
}

function renderStatus(): void {
  if (state.restricted) {
    statusText.textContent = 'Restricted page';
    statusDetail.textContent = state.restricted;
    return;
  }
  if (state.error) {
    statusText.textContent = 'Could not inspect this page';
    statusDetail.textContent = state.error;
    return;
  }
  if (!state.report) {
    statusText.textContent = 'Scanning active tab...';
    statusDetail.textContent = '';
    return;
  }
  const host = hostnameOf(state.report.url) ?? state.report.url;
  statusText.textContent = host;
  const detected = Object.values(state.report.standards).filter(
    (section) => section.status !== 'empty',
  ).length;
  statusDetail.textContent = `${detected} standards detected · ${new Date(
    state.report.capturedAt,
  ).toLocaleTimeString()}`;
}

function tabLabel(tab: TabId): string {
  if (tab === 'metadata') return 'Metadata';
  if (tab === 'design') return 'Design Lab';
  return TARGET_LABELS[tab];
}

function visibleTabs(): TabId[] {
  const tabs: TabId[] = [...TARGETS, 'metadata'];
  if (state.developerMode) tabs.push('design');
  return tabs;
}

function renderTabs(): void {
  clear(tabBar);
  tabBar.hidden = Boolean(state.restricted || state.error || !state.report);
  if (tabBar.hidden) return;

  const tabs = visibleTabs();
  if (!tabs.includes(state.selectedTab)) {
    state.selectedTab = tabs[0] ?? 'google';
  }

  for (const tab of tabs) {
    const button = h('button', 'tab', tabLabel(tab));
    button.type = 'button';
    button.id = `tab-${tab}`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', String(tab === state.selectedTab));
    button.tabIndex = tab === state.selectedTab ? 0 : -1;
    button.dataset.tab = tab;
    button.addEventListener('click', () => selectTab(tab));
    tabBar.append(button);
  }
}

function selectTab(tab: TabId): void {
  state.selectedTab = tab;
  void chrome.storage.local.set({ lastTab: tab });
  renderTabs();
  renderContent();
}

function renderContent(): void {
  clear(content);
  content.scrollTop = 0;
  updateHeaderState();

  if (state.restricted) {
    content.append(
      emptyState(
        'This page cannot be inspected',
        state.restricted,
        'Open a normal HTTP or HTTPS page and try again.',
      ),
    );
    return;
  }
  if (state.error) {
    content.append(
      emptyState(
        'Inspection failed',
        state.error,
        'Chrome blocks extensions on some pages. Try refreshing or another page.',
      ),
    );
    return;
  }
  if (state.loading && !state.report) {
    content.append(loadingState());
    return;
  }
  if (!state.report) {
    content.append(emptyState('No page data', 'Open a page and refresh.', ''));
    return;
  }

  if (state.selectedTab === 'metadata') {
    renderMetadata(state.report);
    return;
  }
  if (state.selectedTab === 'design') {
    renderDesignTab();
    return;
  }
  renderPreview(state.selectedTab);
}

function loadingState(): HTMLElement {
  return h(
    'div',
    'loading-state',
    h('div', 'spinner'),
    h('p', '', 'Reading metadata and resolving target fallbacks...'),
  );
}

function emptyState(title: string, message: string, hint: string): HTMLElement {
  return h(
    'div',
    'empty-state',
    h('div', 'empty-mark', 'C'),
    h('h2', '', title),
    h('p', '', message),
    hint ? h('p', 'hint', hint) : null,
  );
}

async function loadPacks(): Promise<Partial<Record<TargetId, DesignPack>>> {
  try {
    return await ensureBundledPacks();
  } catch {
    const packs: Partial<Record<TargetId, DesignPack>> = {};
    const rendererVersion = chrome.runtime.getManifest().version;
    for (const target of TARGETS) {
      const installed = await getInstalledPack(target);
      if (
        installed &&
        semverSatisfies(rendererVersion, installed.pack.rendererRange)
      ) {
        packs[target] = installed.pack;
      }
    }
    return packs;
  }
}

async function scan(): Promise<void> {
  renderGeneration += 1;
  const generation = renderGeneration;
  for (const url of currentObjectUrls) URL.revokeObjectURL(url);
  currentObjectUrls = [];
  state.report = undefined;
  state.models = {};
  state.restricted = undefined;
  state.error = undefined;
  setLoading(true, 'Scanning active tab...');
  renderStatus();
  renderTabs();
  renderContent();

  try {
    const debugTabId = Number(
      new URLSearchParams(window.location.search).get('tabId'),
    );
    const tab = Number.isFinite(debugTabId) && debugTabId > 0
      ? await chrome.tabs.get(debugTabId)
      : (
          await chrome.tabs.query({
            active: true,
            currentWindow: true,
          })
        )[0];
    state.tab = tab;
    if (!tab?.id || !isInspectable(tab.url)) {
      state.restricted =
        'Browser internal pages, the New Tab page, and extension pages do not expose page metadata.';
      setLoading(false);
      renderStatus();
      renderTabs();
      renderContent();
      return;
    }

    setLoading(true, 'Extracting metadata...');
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPageMetadata,
    });
    const report = results[0]?.result as PageReport | undefined;
    if (!report) throw new Error('The page returned no metadata.');
    if (generation !== renderGeneration) return;

    setLoading(true, 'Loading manifest and design packs...');
    await hydrateManifest(report);
    const packs = await loadPacks();
    if (generation !== renderGeneration) return;

    state.report = report;
    state.packs = packs;
    state.models = buildAllCardModels(report);
    setLoading(false, 'Ready');
    renderStatus();
    renderTabs();
    renderContent();
  } catch (error) {
    if (generation !== renderGeneration) return;
    state.error =
      error instanceof Error ? error.message : 'Unknown inspection error.';
    setLoading(false);
    renderStatus();
    renderTabs();
    renderContent();
  }
}

function fitPreview(card: HTMLElement, stage: HTMLElement): void {
  const available = Math.max(200, stage.clientWidth - 32);
  const width = Number.parseFloat(card.style.getPropertyValue('--card-width'));
  const scale = Math.min(1, available / (Number.isFinite(width) ? width : 600));
  card.style.zoom = String(scale);
}

async function renderPreview(target: TargetId): Promise<void> {
  const generation = renderGeneration;
  const model = state.models[target];
  const pack = state.packs[target];
  clear(content);

  if (!model || !pack) {
    content.append(
      emptyState(
        'Preview unavailable',
        `No design pack is installed for ${TARGET_LABELS[target]}.`,
        state.developerMode
          ? 'Open the Design Lab to retrieve or reset the pack.'
          : 'Enable developer mode to open the Design Lab.',
      ),
    );
    return;
  }

  const stage = h('div', 'preview-stage');
  stage.style.background = pack.tokens.pageBackground;
  const loading = h('div', 'preview-loading', h('div', 'spinner'));
  stage.append(loading);
  content.append(stage);

  const prepared = await prepareCardImages(model);
  if (generation !== renderGeneration || state.selectedTab !== target) return;

  if (prepared.imageUrl?.startsWith('blob:')) {
    currentObjectUrls.push(prepared.imageUrl);
  }
  if (prepared.faviconUrl?.startsWith('blob:')) {
    currentObjectUrls.push(prepared.faviconUrl);
  }

  const card = renderCard(target, prepared, pack);
  loading.remove();
  stage.append(card);
  requestAnimationFrame(() => fitPreview(card, stage));

  const notes = h('div', 'preview-notes');
  notes.append(
    h('span', 'preview-source', `Rendered locally · ${TARGET_LABELS[target]} · design v${pack.version}`),
  );
  if (model.warnings.length > 0) {
    const warningDetails = h('details', 'preview-warnings');
    warningDetails.append(
      h('summary', '', `${model.warnings.length} preview warning${model.warnings.length === 1 ? '' : 's'}`),
    );
    const list = h('ul', '');
    for (const warning of model.warnings) list.append(h('li', '', warning));
    warningDetails.append(list);
    notes.append(warningDetails);
  }
  content.append(notes);
}

function formatValue(value: unknown): string {
  if (Array.isArray(value)) return value.join(', ');
  if (value && typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function kv(entries: Array<[string, unknown]>): HTMLElement {
  const list = h('dl', 'kv');
  for (const [label, value] of entries) {
    if (value === undefined || value === null || value === '') continue;
    list.append(h('dt', '', label), h('dd', '', formatValue(value)));
  }
  return list;
}

function warningsBlock(warnings: string[], errors: string[] = []): HTMLElement | undefined {
  if (warnings.length === 0 && errors.length === 0) return undefined;
  const block = h('div', 'warnings');
  for (const warning of warnings) block.append(h('div', 'warning-row', warning));
  for (const error of errors) block.append(h('div', 'warning-row warning-row--error', error));
  return block;
}

function section(
  title: string,
  status: string,
  body: HTMLElement,
  copyData: unknown,
  warnings: string[] = [],
  errors: string[] = [],
): HTMLElement {
  const details = h('details', 'meta-section');
  details.open = true;
  const summary = h('summary', 'meta-summary');
  summary.append(
    h('span', `section-dot section-dot--${status}`),
    h('span', 'meta-title', title),
    statusBadge(status),
  );
  details.append(summary);

  const inner = h('div', 'meta-body');
  const warning = warningsBlock(warnings, errors);
  if (warning) inner.append(warning);

  const copy = h('button', 'small-button', 'Copy JSON');
  copy.type = 'button';
  copy.addEventListener('click', async () => {
    await copyText(JSON.stringify(copyData, null, 2));
    copy.textContent = 'Copied';
    setTimeout(() => {
      copy.textContent = 'Copy JSON';
    }, 1200);
  });
  inner.append(h('div', 'meta-tools', copy), body);
  details.append(inner);
  return details;
}

function renderMetadata(report: PageReport): void {
  const standards = report.standards;

  const htmlEntries: Array<[string, unknown]> = [
    ['Title', standards.html.data.title],
    ['Description', standards.html.data.description],
    ['Author', standards.html.data.author],
    ['Keywords', standards.html.data.keywords],
    ['Robots', standards.html.data.robots],
    ['Canonical', standards.html.data.canonicalUrl],
    ['Favicon', standards.html.data.faviconUrl],
    ['Touch icon', standards.html.data.touchIconUrl],
    ['Language', standards.html.data.language],
    ['Charset', standards.html.data.charset],
    ['Theme color', standards.html.data.themeColor],
  ];

  const og = standards.openGraph.data;
  const ogBody = h('div');
  ogBody.append(
    kv([
      ['Title', og.title],
      ['Type', og.type],
      ['URL', og.url],
      ['Description', og.description],
      ['Site name', og.siteName],
      ['Locale', og.locale],
    ]),
  );
  if (og.images.length > 0) {
    const images = h('div', 'image-list');
    og.images.forEach((image, index) => {
      const item = h('div', 'image-item');
      item.append(
        h('div', 'image-index', `Image ${index + 1}`),
        kv([
          ['URL', image.secureUrl ?? image.url],
          ['Type', image.type],
          ['Size', image.width && image.height ? `${image.width} × ${image.height}` : undefined],
          ['Alt', image.alt],
        ]),
      );
      images.append(item);
    });
    ogBody.append(images);
  }

  const twitter = standards.twitter.data;
  const schema = standards.schemaOrg;
  const schemaBody = h('div');
  schemaBody.append(
    h('p', 'meta-lead', `${schema.blockCount} JSON-LD block(s), ${schema.entities.length} entity(ies).`),
  );
  schema.entities.forEach((entity, index) => {
    const entityBlock = h('div', 'schema-entity');
    const typeRow = h('div', 'schema-types');
    typeRow.append(h('span', 'entity-index', `#${index + 1}`));
    for (const type of entity.types) typeRow.append(h('span', 'type-pill', type));
    entityBlock.append(typeRow);
    const entries: Array<[string, unknown]> = [
      ['Name', entity.data.name],
      ['Headline', entity.data.headline],
      ['URL', entity.data.url],
      ['Date published', entity.data.datePublished],
      ['Author', entity.data.author],
    ];
    entityBlock.append(kv(entries));
    entityBlock.append(jsonBlock(entity.data));
    schemaBody.append(entityBlock);
  });

  const oembedBody = h('div');
  if (standards.oembed.endpoints.length === 0) {
    oembedBody.append(h('p', 'meta-lead', 'No oEmbed discovery link found.'));
  }
  for (const endpoint of standards.oembed.endpoints) {
    const endpointBlock = h('div', 'oembed-endpoint');
    endpointBlock.append(
      kv([
        ['Type', endpoint.type],
        ['URL', endpoint.href],
      ]),
    );
    const load = h('button', 'small-button', 'Load oEmbed');
    load.type = 'button';
    const result = h('div', 'oembed-result');
    load.addEventListener('click', async () => {
      load.disabled = true;
      load.textContent = 'Loading...';
      result.replaceChildren();
      const resolved = await resolveOEmbed(endpoint);
      if (!resolved.ok) {
        result.append(h('div', 'warning-row warning-row--error', resolved.error ?? 'Request failed.'));
        load.disabled = false;
        load.textContent = 'Retry';
        return;
      }
      const data = resolved.data ?? {};
      const fields: Array<[string, unknown]> = [
        ['Type', data.type],
        ['Version', data.version],
        ['Title', data.title],
        ['Author', data.author_name],
        ['Provider', data.provider_name],
        ['Thumbnail', data.thumbnail_url],
      ];
      result.append(kv(fields));
      if (resolved.raw) {
        const raw = h('details', 'raw-details');
        raw.append(h('summary', '', 'Raw response'), jsonBlock(resolved.raw));
        result.append(raw);
      }
      load.textContent = 'Reload';
      load.disabled = false;
    });
    endpointBlock.append(load, result);
    oembedBody.append(endpointBlock);
  }

  const dc = standards.dublinCore.data;
  const dcBody = h('div');
  const dcRows: Array<[string, unknown]> = Object.entries(dc.terms);
  const otherRows: Array<[string, unknown]> = Object.entries(dc.other);
  if (dcRows.length > 0) dcBody.append(kv(dcRows));
  if (otherRows.length > 0) {
    dcBody.append(h('h3', 'subhead', 'Other terms'), kv(otherRows));
  }

  const manifest = standards.manifest.data;
  const manifestBody = h('div');
  manifestBody.append(
    kv([
      ['URL', manifest.url],
      ['Name', manifest.name],
      ['Short name', manifest.shortName],
      ['Description', manifest.description],
      ['Start URL', manifest.startUrl],
      ['Scope', manifest.scope],
      ['Display', manifest.display],
      ['Theme color', manifest.themeColor],
      ['Background', manifest.backgroundColor],
      ['Content type', manifest.contentType],
    ]),
  );
  if (manifest.icons.length > 0) {
    manifestBody.append(
      h('h3', 'subhead', `Icons (${manifest.icons.length})`),
      kv(
        manifest.icons.map((icon, index) => [
          `Icon ${index + 1}`,
          `${icon.src}${icon.sizes ? ` · ${icon.sizes}` : ''}`,
        ]),
      ),
    );
  }

  const rawBody = h('div');
  rawBody.append(
    h('h3', 'subhead', `Meta tags (${report.rawMeta.length})`),
    jsonBlock(report.rawMeta),
    h('h3', 'subhead', `Links (${report.rawLinks.length})`),
    jsonBlock(report.rawLinks),
  );

  content.append(
    section('Standard HTML', standards.html.status, h('div', '', kv(htmlEntries)), standards.html.data, standards.html.warnings),
    section('Open Graph', standards.openGraph.status, ogBody, og, standards.openGraph.warnings),
    section(
      'Twitter Cards',
      standards.twitter.status,
      kv([
        ['Card', twitter.card],
        ['Title', twitter.title],
        ['Description', twitter.description],
        ['Image', twitter.image],
        ['Image alt', twitter.imageAlt],
        ['Site', twitter.site],
        ['Creator', twitter.creator],
        ['Player', twitter.player],
        ['Player size', twitter.playerWidth && twitter.playerHeight ? `${twitter.playerWidth} × ${twitter.playerHeight}` : undefined],
      ]),
      twitter,
      standards.twitter.warnings,
    ),
    section('Schema.org JSON-LD', schema.status, schemaBody, { entities: schema.entities, errors: schema.errors }, schema.warnings, schema.errors.map((error) => `Block ${error.blockIndex + 1}: ${error.message}`)),
    section('oEmbed', standards.oembed.status, oembedBody, standards.oembed.endpoints, standards.oembed.warnings),
    section('Dublin Core', standards.dublinCore.status, dcBody, dc, standards.dublinCore.warnings),
    section('Web App Manifest', standards.manifest.status, manifestBody, manifest, standards.manifest.warnings),
    section('Raw tags', 'ok', rawBody, { meta: report.rawMeta, links: report.rawLinks }),
  );
}

async function renderDesignTab(): Promise<void> {
  clear(content);
  const panel = h('div', 'design-teaser');
  panel.append(
    h('h2', '', 'Design Lab'),
    h(
      'p',
      '',
      'Check registry versions, retrieve validated design packs, roll back, capture references, and inspect the latest pixel-regression report.',
    ),
  );
  const open = h('button', 'primary-button', 'Open Design Lab');
  open.type = 'button';
  open.addEventListener('click', () => {
    void chrome.tabs.create({
      url: chrome.runtime.getURL('design-lab.html'),
    });
  });
  panel.append(open);

  const versions = h('div', 'version-list');
  for (const target of TARGETS) {
    const pack = state.packs[target];
    const row = h('div', 'version-row');
    row.append(
      h('span', 'version-target', TARGET_LABELS[target]),
      h('span', 'version-number', pack ? `v${pack.version}` : 'not installed'),
    );
    versions.append(row);
  }
  panel.append(h('h3', 'subhead', 'Installed packs'), versions);

  const report = await loadVisualReport();
  if (report) {
    panel.append(
      h('h3', 'subhead', 'Last visual run'),
      h(
        'p',
        'meta-lead',
        `${report.summary.pass} passed · ${report.summary.fail} failed · ${new Date(report.generatedAt).toLocaleString()}`,
      ),
    );
  } else {
    panel.append(
      h('h3', 'subhead', 'Last visual run'),
      h('p', 'meta-lead', 'No visual report yet. Run npm run test:visual.'),
    );
  }

  content.append(panel);
}

function bindEvents(): void {
  refreshButton.addEventListener('click', () => void scan());
  copyButton.addEventListener('click', async () => {
    if (!state.report) return;
    await copyText(JSON.stringify(state.report, null, 2));
    const original = copyButton.textContent;
    copyButton.textContent = 'Copied';
    setTimeout(() => {
      copyButton.textContent = original;
    }, 1200);
  });
  downloadButton.addEventListener('click', () => {
    if (!state.report) return;
    const host = hostnameOf(state.report.url) ?? 'page';
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .slice(0, 19);
    downloadJson(`metadata-${host}-${stamp}.json`, state.report);
  });
  devToggle.addEventListener('change', async () => {
    state.developerMode = devToggle.checked;
    await chrome.storage.local.set({ developerMode: state.developerMode });
    if (!state.developerMode && state.selectedTab === 'design') {
      state.selectedTab = 'metadata';
    }
    renderTabs();
    renderContent();
  });
  tabBar.addEventListener('keydown', (event) => {
    const tabs = Array.from(tabBar.querySelectorAll<HTMLButtonElement>('.tab'));
    const current = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
    if (current < 0) return;
    let next = current;
    if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    const nextTab = tabs[next];
    if (!nextTab) return;
    nextTab.focus();
    nextTab.click();
  });
  window.addEventListener('resize', () => {
    if (!state.report) return;
    if (state.selectedTab === 'metadata' || state.selectedTab === 'design') return;
    const card = content.querySelector<HTMLElement>('.card');
    const stage = content.querySelector<HTMLElement>('.preview-stage');
    if (card && stage) fitPreview(card, stage);
  });
}

async function init(): Promise<void> {
  const settings = await chrome.storage.local.get([
    'developerMode',
    'lastTab',
  ]);
  state.developerMode = Boolean(settings.developerMode);
  devToggle.checked = state.developerMode;
  const lastTab = settings.lastTab;
  if (typeof lastTab === 'string') {
    const valid: TabId[] = [...TARGETS, 'metadata', 'design'];
    if (valid.includes(lastTab as TabId)) {
      state.selectedTab = lastTab as TabId;
    }
  }
  if (!state.developerMode && state.selectedTab === 'design') {
    state.selectedTab = 'google';
  }
  footerVersion.textContent = `v${chrome.runtime.getManifest().version}`;
  bindEvents();
  renderStatus();
  renderContent();
  await scan();
}

void init();
