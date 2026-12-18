import {
  DEFAULT_REGISTRY_URL,
  checkPackSources,
  ensureBundledPacks,
  fetchRegistry,
  getPackStatuses,
  getRegistryUrl,
  getSourceState,
  installPack,
  loadVisualReport,
  rollbackPack,
  semverSatisfies,
  setRegistryUrl,
} from '../core/design-packs';
import { copyText, h } from '../core/dom';
import {
  TARGETS,
  TARGET_LABELS,
  type InstalledPack,
  type RegistryIndex,
  type SourceCheckState,
  type TargetId,
  type VisualTestReport,
} from '../core/types';
import './design-lab.css';

interface LabState {
  registryUrl: string;
  registry?: RegistryIndex;
  installed: Partial<Record<TargetId, InstalledPack>>;
  previous: Partial<Record<TargetId, InstalledPack>>;
  sources: Partial<Record<TargetId, SourceCheckState>>;
  visual?: VisualTestReport;
  busy?: string;
  message?: { tone: 'ok' | 'error' | 'info'; text: string };
}

const RENDERER_VERSION = chrome.runtime.getManifest().version;
const state: LabState = {
  registryUrl: DEFAULT_REGISTRY_URL(),
  installed: {},
  previous: {},
  sources: {},
};

const appElement = document.querySelector<HTMLElement>('#app');
if (!appElement) throw new Error('Missing #app');
const app = appElement;

type Tone = 'ok' | 'warn' | 'error' | 'neutral' | 'info' | 'purple';

interface TargetStatus {
  label: string;
  tone: Tone;
  reason: string;
}

function targetResult(
  report: VisualTestReport | undefined,
  target: TargetId,
  version: string | undefined,
): { label: string; tone: Tone } {
  if (!report) return { label: 'No report', tone: 'neutral' };
  const results = report.results.filter((result) => result.target === target);
  if (results.length === 0) return { label: 'Not tested', tone: 'neutral' };
  const failures = results.filter((result) => result.status === 'fail');
  if (failures.length > 0) {
    return { label: `${failures.length} failed`, tone: 'error' };
  }
  if (version && results.some((result) => result.version !== version)) {
    return { label: 'Stale report', tone: 'warn' };
  }
  return { label: `${results.length} passed`, tone: 'ok' };
}

function sourceResult(
  source: SourceCheckState | undefined,
): { label: string; tone: Tone } {
  if (!source) return { label: 'Not checked', tone: 'neutral' };
  if (Object.keys(source.errors).length > 0) {
    return { label: 'Unavailable', tone: 'error' };
  }
  if (source.changed.length > 0) {
    return { label: 'Changed', tone: 'warn' };
  }
  return { label: 'Unchanged', tone: 'ok' };
}

function targetStatus(target: TargetId): TargetStatus {
  const installed = state.installed[target];
  const entry = state.registry?.packs.find((pack) => pack.target === target);
  if (!installed) {
    return { label: 'Not installed', tone: 'neutral', reason: 'No design pack is installed.' };
  }
  if (!entry) {
    return {
      label: 'No registry entry',
      tone: 'warn',
      reason: 'The registry does not list this target.',
    };
  }
  const rendererOk =
    semverSatisfies(RENDERER_VERSION, installed.pack.rendererRange) &&
    semverSatisfies(RENDERER_VERSION, entry.rendererRange);
  if (!rendererOk) {
    return {
      label: 'Extension update required',
      tone: 'purple',
      reason: `Latest pack requires ${entry.rendererRange}; extension is ${RENDERER_VERSION}.`,
    };
  }
  if (installed.pack.version !== entry.latest) {
    return {
      label: 'Outdated',
      tone: 'warn',
      reason: `Installed ${installed.pack.version}, latest ${entry.latest}.`,
    };
  }
  const source = state.sources[target];
  if (source && Object.keys(source.errors).length > 0) {
    return {
      label: 'Source unavailable',
      tone: 'error',
      reason: 'One or more official source URLs could not be checked.',
    };
  }
  if (source && source.changed.length > 0) {
    return {
      label: 'Source changed',
      tone: 'warn',
      reason: 'An official source changed. Capture and review a new reference.',
    };
  }
  const visual = targetResult(state.visual, target, installed.pack.version);
  if (visual.tone === 'error') {
    return {
      label: 'Drifted',
      tone: 'error',
      reason: 'One or more visual fixtures differ from the approved baseline.',
    };
  }
  if (visual.tone === 'warn') {
    return {
      label: 'Untested',
      tone: 'warn',
      reason: 'The visual report predates the installed pack.',
    };
  }
  if (visual.tone === 'neutral') {
    return {
      label: 'Untested',
      tone: 'neutral',
      reason: 'No visual regression report covers this pack.',
    };
  }
  if (!source) {
    return {
      label: 'Sources unchecked',
      tone: 'info',
      reason: 'Run Check sources to verify official design sources.',
    };
  }
  return { label: 'Up to date', tone: 'ok', reason: 'Version, sources, and visual checks pass.' };
}

function formatDate(value: string | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function button(
  label: string,
  className: string,
  onClick: () => void,
  disabled = false,
): HTMLButtonElement {
  const element = h('button', className, label);
  element.type = 'button';
  element.disabled = disabled || Boolean(state.busy);
  element.addEventListener('click', onClick);
  return element;
}

function toneBadge(status: TargetStatus): HTMLElement {
  return h('span', `lab-badge lab-badge--${status.tone}`, status.label);
}

function messageBlock(): HTMLElement | undefined {
  if (!state.message) return undefined;
  return h('div', `lab-message lab-message--${state.message.tone}`, state.message.text);
}

function statusCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const target of TARGETS) {
    const status = targetStatus(target);
    counts[status.label] = (counts[status.label] ?? 0) + 1;
  }
  return counts;
}

function renderControls(): HTMLElement {
  const section = h('section', 'lab-panel');
  section.append(
    h('div', 'lab-panel-heading', h('h2', '', 'Registry'), h('span', 'lab-kicker', state.registry?.updatedAt ? `index ${formatDate(state.registry.updatedAt)}` : 'not loaded')),
  );

  const row = h('div', 'lab-controls');
  const input = h('input', 'lab-input') as HTMLInputElement;
  input.type = 'url';
  input.value = state.registryUrl;
  input.placeholder = 'https://example.com/designs/registry.json';
  input.spellcheck = false;

  const save = button('Save and check', 'lab-button lab-button--primary', () => {
    void saveRegistry(input.value);
  });
  const check = button('Check for updates', 'lab-button', () => void checkUpdates());
  const sources = button('Check sources', 'lab-button', () => void checkSources());
  const retrieve = button('Retrieve all', 'lab-button', () => void retrieveAll());
  const report = button('Reload report', 'lab-button', () => void reloadReport());
  const copy = button('Copy visual command', 'lab-button', async () => {
    await copyText('npm run test:visual');
    state.message = { tone: 'ok', text: 'Command copied. Run it from the repository root.' };
    render();
  });

  row.append(input, save, check, sources, retrieve, report, copy);
  section.append(row);
  const note = h(
    'p',
    'lab-note',
    'Design packs are data-only (JSON, PNG, WebP, WOFF2). Retrieval verifies the registry checksum and renderer range before an atomic install.',
  );
  section.append(note);
  const message = messageBlock();
  if (message) section.append(message);
  if (state.busy) {
    section.append(h('div', 'lab-busy', h('span', 'spinner spinner--small'), state.busy));
  }
  return section;
}

function renderSummary(): HTMLElement {
  const section = h('section', 'lab-summary');
  const counts = statusCounts();
  for (const [label, count] of Object.entries(counts)) {
    const item = h('div', 'lab-stat');
    item.append(h('strong', 'lab-stat-number', String(count)), h('span', 'lab-stat-label', label));
    section.append(item);
  }
  return section;
}

function provenanceDetails(target: TargetId): HTMLElement {
  const installed = state.installed[target];
  const entry = state.registry?.packs.find((pack) => pack.target === target);
  const details = h('details', 'lab-provenance');
  details.append(h('summary', '', 'Provenance'));
  if (!installed) {
    details.append(h('p', 'lab-note', 'No installed pack.'));
    return details;
  }
  const list = h('dl', 'lab-kv');
  list.append(
    h('dt', '', 'Installed'),
    h('dd', '', `v${installed.pack.version}`),
    h('dt', '', 'Checksum'),
    h('dd', 'lab-mono', installed.checksum),
    h('dt', '', 'Source'),
    h('dd', 'lab-mono', installed.sourceUrl),
    h('dt', '', 'Installed at'),
    h('dd', '', formatDate(installed.installedAt)),
    h('dt', '', 'Renderer range'),
    h('dd', 'lab-mono', installed.pack.rendererRange),
  );
  details.append(list);
  if (entry) {
    details.append(h('h3', 'lab-subhead', 'Official sources'));
    for (const url of entry.sourceUrls) {
      const line = h('div', 'lab-url');
      line.append(h('span', '', url));
      const source = state.sources[target];
      if (source?.hashes[url]) {
        line.append(h('span', 'lab-hash', source.hashes[url].slice(0, 10)));
      }
      details.append(line);
    }
  }
  details.append(h('h3', 'lab-subhead', 'Capture profiles'));
  for (const profile of installed.pack.provenance.captureProfiles) {
    details.append(
      h(
        'p',
        'lab-capture',
        `${profile.label ?? 'Capture'} · ${profile.url} · ${profile.selector}`,
      ),
    );
  }
  if (installed.pack.provenance.notes) {
    details.append(h('p', 'lab-note', installed.pack.provenance.notes));
  }
  return details;
}

function renderTable(): HTMLElement {
  const section = h('section', 'lab-panel');
  section.append(h('div', 'lab-panel-heading', h('h2', '', 'Target status'), h('span', 'lab-kicker', `renderer v${RENDERER_VERSION}`)));

  const table = h('table', 'lab-table');
  const head = h('thead');
  const headRow = h('tr');
  for (const label of ['Target', 'Installed', 'Latest', 'Sources', 'Visual', 'Status', 'Actions']) {
    headRow.append(h('th', '', label));
  }
  head.append(headRow);
  const body = h('tbody');

  for (const target of TARGETS) {
    const installed = state.installed[target];
    const entry = state.registry?.packs.find((pack) => pack.target === target);
    const source = state.sources[target];
    const sourceStatus = sourceResult(source);
    const visualStatus = targetResult(state.visual, target, installed?.pack.version);
    const status = targetStatus(target);
    const row = h('tr');

    const targetCell = h('td');
    targetCell.append(
      h('strong', '', TARGET_LABELS[target]),
      h('code', 'lab-target-id', target),
      provenanceDetails(target),
    );
    row.append(targetCell);

    row.append(h('td', 'lab-mono', installed ? `v${installed.pack.version}` : '—'));
    row.append(h('td', 'lab-mono', entry ? `v${entry.latest}` : '—'));

    const sourceCell = h('td');
    sourceCell.append(h('span', `lab-badge lab-badge--${sourceStatus.tone}`, sourceStatus.label));
    if (source) sourceCell.append(h('span', 'lab-cell-note', formatDate(source.checkedAt)));
    row.append(sourceCell);

    const visualCell = h('td');
    visualCell.append(h('span', `lab-badge lab-badge--${visualStatus.tone}`, visualStatus.label));
    row.append(visualCell);

    const statusCell = h('td');
    statusCell.append(toneBadge(status), h('span', 'lab-cell-note', status.reason));
    row.append(statusCell);

    const actions = h('td', 'lab-actions');
    if (installed) {
      const preview = button('Preview', 'lab-button lab-button--small', () => {
        void chrome.tabs.create({
          url: chrome.runtime.getURL(`visual.html?target=${target}&fixture=default`),
        });
      });
      actions.append(preview);
    }
    if (installed && entry && installed.pack.version !== entry.latest) {
      actions.append(
        button('Retrieve', 'lab-button lab-button--small lab-button--primary', () => {
          void retrieveTarget(target);
        }),
      );
    } else if (!installed && entry) {
      actions.append(
        button('Retrieve', 'lab-button lab-button--small lab-button--primary', () => {
          void retrieveTarget(target);
        }),
      );
    }
    if (state.previous[target]) {
      actions.append(
        button('Rollback', 'lab-button lab-button--small', () => {
          void rollbackTarget(target);
        }),
      );
    }
    const check = button('Sources', 'lab-button lab-button--small', () => {
      void checkSourceForTarget(target);
    });
    actions.append(check);
    row.append(actions);
    body.append(row);
  }

  table.append(head, body);
  section.append(table);
  return section;
}

function renderVisual(): HTMLElement {
  const section = h('section', 'lab-panel');
  section.append(
    h('div', 'lab-panel-heading', h('h2', '', 'Visual regression'), h('span', 'lab-kicker', state.visual ? `generated ${formatDate(state.visual.generatedAt)}` : 'no report')),
  );

  if (!state.visual) {
    section.append(
      h(
        'p',
        'lab-note',
        'No visual report is available. Run npm run test:visual, then reload the report.',
      ),
    );
  } else {
    const summary = h('div', 'lab-visual-summary');
    summary.append(
      h('span', 'lab-badge lab-badge--ok', `${state.visual.summary.pass} passed`),
      h('span', 'lab-badge lab-badge--error', `${state.visual.summary.fail} failed`),
      h('span', 'lab-cell-note', `${state.visual.environment.browser} · DPR ${state.visual.environment.dpr} · ${state.visual.environment.locale}`),
    );
    section.append(summary);

    const results = h('div', 'lab-results');
    for (const target of TARGETS) {
      const targetResults = state.visual.results.filter((result) => result.target === target);
      if (targetResults.length === 0) continue;
      const failures = targetResults.filter((result) => result.status === 'fail');
      const targetBlock = h('details', 'lab-result');
      targetBlock.append(
        h(
          'summary',
          '',
          `${TARGET_LABELS[target]} · ${targetResults.length - failures.length}/${targetResults.length} passed`,
        ),
      );
      const list = h('div', 'lab-fixture-list');
      for (const result of targetResults) {
        const line = h('div', `lab-fixture-row lab-fixture-row--${result.status}`);
        line.append(
          h('span', 'lab-fixture-name', result.fixture),
          h('span', 'lab-mono', `${result.diffPixels} px diff`),
          h('span', 'lab-cell-note', `${result.width}×${result.height}`),
        );
        if (result.message) line.append(h('span', 'lab-cell-note', result.message));
        list.append(line);
      }
      targetBlock.append(list);
      results.append(targetBlock);
    }
    section.append(results);
  }

  const note = h(
    'p',
    'lab-note',
    'The local runner captures each canonical fixture in Chrome, compares it pixel by pixel with the approved baseline, and writes designs/visual-report.json. The extension only reads that report; it never receives a browser profile or target page content. Bundled baselines are initial generated references; promote a captured target card with npm run promote for a target-verified baseline.',
  );
  section.append(note);
  return section;
}

function renderCapture(): HTMLElement {
  const section = h('section', 'lab-panel');
  section.append(h('div', 'lab-panel-heading', h('h2', '', 'Capture assist'), h('span', 'lab-kicker', 'local runner')));
  section.append(
    h(
      'p',
      'lab-note',
      'To refresh a reference from a target, run the capture helper. Add --profile ./chrome-profile for a signed-in target. The captured image is a candidate; review it before replacing a baseline.',
    ),
  );
  const quote = (value: string): string =>
    `'${value.replace(/'/g, "'\\''")}'`;
  for (const target of TARGETS) {
    const installed = state.installed[target];
    if (!installed) continue;
    const profile = installed.pack.provenance.captureProfiles[0];
    if (!profile) continue;
    const block = h('div', 'lab-capture-row');
    block.append(
      h('strong', '', TARGET_LABELS[target]),
      h(
        'code',
        'lab-command',
        `npm run capture -- --url ${quote(profile.url)} --selector ${quote(profile.selector)} --out ${quote(`public/designs/candidates/${target}-default.png`)}`,
      ),
    );
    section.append(block);
  }
  return section;
}

function render(): void {
  app.replaceChildren();
  const page = h('div', 'lab-page');

  const header = h('header', 'lab-header');
  header.append(
    h(
      'div',
      'lab-title',
      h('div', 'lab-mark', 'C'),
      h('div', '', h('h1', '', 'Design Lab'), h('p', '', 'Keep local previews aligned with target designs.')),
    ),
    h('div', 'lab-meta', h('span', 'lab-kicker', `Cardproof v${RENDERER_VERSION}`), h('span', 'lab-kicker', 'developer mode')),
  );

  const summary = renderSummary();
  const controls = renderControls();
  const table = renderTable();
  const visual = renderVisual();
  const capture = renderCapture();

  page.append(header, summary, controls, table, visual, capture);
  app.append(page);
}

async function refreshStatuses(): Promise<void> {
  const statuses = await getPackStatuses();
  state.installed = {};
  state.previous = {};
  for (const target of TARGETS) {
    const entry = statuses[target];
    if (entry?.installed) state.installed[target] = entry.installed;
    if (entry?.previous) state.previous[target] = entry.previous;
    state.sources[target] = await getSourceState(target);
  }
  state.visual = await loadVisualReport();
}

async function load(): Promise<void> {
  state.busy = 'Loading installed packs and registry...';
  render();
  try {
    await ensureBundledPacks();
  } catch {
    // Installed packs may still be usable if the bundled registry is missing.
  }
  state.registryUrl = await getRegistryUrl();
  try {
    state.registry = await fetchRegistry(state.registryUrl);
  } catch (error) {
    state.message = {
      tone: 'error',
      text: error instanceof Error ? error.message : 'Could not load the registry.',
    };
  }
  await refreshStatuses();
  state.busy = undefined;
  render();
}

async function saveRegistry(value: string): Promise<void> {
  const trimmed = value.trim();
  try {
    if (trimmed) {
      const url = new URL(trimmed);
      if (url.protocol !== 'https:' && url.protocol !== 'chrome-extension:') {
        throw new Error('The registry URL must use HTTPS or an extension URL.');
      }
    }
    await setRegistryUrl(trimmed);
    state.registryUrl = trimmed || DEFAULT_REGISTRY_URL();
    state.busy = 'Checking registry...';
    render();
    state.registry = await fetchRegistry(state.registryUrl);
    state.message = { tone: 'ok', text: 'Registry saved and loaded.' };
  } catch (error) {
    state.message = {
      tone: 'error',
      text: error instanceof Error ? error.message : 'Could not save the registry URL.',
    };
  } finally {
    state.busy = undefined;
    render();
  }
}

async function checkUpdates(): Promise<void> {
  state.busy = 'Checking the registry...';
  render();
  try {
    state.registry = await fetchRegistry(state.registryUrl);
    state.message = { tone: 'ok', text: 'Registry refreshed. Nothing was installed automatically.' };
  } catch (error) {
    state.message = {
      tone: 'error',
      text: error instanceof Error ? error.message : 'Could not check the registry.',
    };
  } finally {
    state.busy = undefined;
    render();
  }
}

async function retrieveTarget(target: TargetId): Promise<void> {
  const entry = state.registry?.packs.find((pack) => pack.target === target);
  if (!entry) {
    state.message = { tone: 'error', text: 'No registry entry for this target.' };
    render();
    return;
  }
  state.busy = `Retrieving ${TARGET_LABELS[target]}...`;
  render();
  try {
    const installed = await installPack(entry, state.registryUrl);
    await refreshStatuses();
    state.message = {
      tone: 'ok',
      text: `${TARGET_LABELS[target]} v${installed.pack.version} installed from ${installed.sourceUrl}.`,
    };
  } catch (error) {
    state.message = {
      tone: 'error',
      text: error instanceof Error ? error.message : 'Retrieval failed.',
    };
  } finally {
    state.busy = undefined;
    render();
  }
}

async function retrieveAll(): Promise<void> {
  state.busy = 'Retrieving compatible updates...';
  render();
  const installed: string[] = [];
  const failed: string[] = [];
  try {
    for (const target of TARGETS) {
      const entry = state.registry?.packs.find((pack) => pack.target === target);
      if (!entry) continue;
      if (state.installed[target]?.pack.version === entry.latest) continue;
      if (!semverSatisfies(RENDERER_VERSION, entry.rendererRange)) {
        failed.push(`${TARGET_LABELS[target]} (renderer update required)`);
        continue;
      }
      state.busy = `Retrieving ${TARGET_LABELS[target]}...`;
      render();
      try {
        const pack = await installPack(entry, state.registryUrl);
        installed.push(`${TARGET_LABELS[target]} v${pack.pack.version}`);
      } catch (error) {
        failed.push(
          `${TARGET_LABELS[target]} (${error instanceof Error ? error.message : 'failed'})`,
        );
      }
    }
    await refreshStatuses();
    state.message = {
      tone: failed.length > 0 ? 'error' : 'ok',
      text: `Installed: ${installed.join(', ') || 'none'}.${failed.length ? ` Rejected: ${failed.join(', ')}.` : ''}`,
    };
  } finally {
    state.busy = undefined;
    render();
  }
}

async function rollbackTarget(target: TargetId): Promise<void> {
  state.busy = `Rolling back ${TARGET_LABELS[target]}...`;
  render();
  try {
    const restored = await rollbackPack(target);
    await refreshStatuses();
    state.message = restored
      ? {
          tone: 'ok',
          text: `${TARGET_LABELS[target]} restored to v${restored.pack.version}.`,
        }
      : { tone: 'error', text: 'No previous pack is available.' };
  } catch (error) {
    state.message = {
      tone: 'error',
      text: error instanceof Error ? error.message : 'Rollback failed.',
    };
  } finally {
    state.busy = undefined;
    render();
  }
}

async function checkSourceForTarget(target: TargetId): Promise<void> {
  const installed = state.installed[target];
  if (!installed) return;
  state.busy = `Checking sources for ${TARGET_LABELS[target]}...`;
  render();
  try {
    state.sources[target] = await checkPackSources(installed.pack);
    state.message = {
      tone: 'ok',
      text: `Checked ${installed.pack.provenance.sourceUrls.length} source(s) for ${TARGET_LABELS[target]}.`,
    };
  } catch (error) {
    state.message = {
      tone: 'error',
      text: error instanceof Error ? error.message : 'Source check failed.',
    };
  } finally {
    state.busy = undefined;
    render();
  }
}

async function checkSources(): Promise<void> {
  state.busy = 'Checking official sources...';
  render();
  let checked = 0;
  try {
    for (const target of TARGETS) {
      const installed = state.installed[target];
      if (!installed) continue;
      state.busy = `Checking sources for ${TARGET_LABELS[target]}...`;
      render();
      state.sources[target] = await checkPackSources(installed.pack);
      checked += 1;
    }
    state.message = { tone: 'ok', text: `Checked official sources for ${checked} target(s).` };
  } finally {
    state.busy = undefined;
    render();
  }
}

async function reloadReport(): Promise<void> {
  state.busy = 'Reloading the visual report...';
  render();
  state.visual = await loadVisualReport();
  state.busy = undefined;
  state.message = state.visual
    ? { tone: 'ok', text: 'Visual report reloaded.' }
    : { tone: 'info', text: 'No visual report was found. Run npm run test:visual first.' };
  render();
}

void load();
