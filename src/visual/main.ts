import { buildFixtureReport, fixturesForTarget } from '../core/fixtures';
import { buildCardModel } from '../core/preview-model';
import {
  TARGETS,
  TARGET_LABELS,
  type DesignPack,
  type TargetId,
} from '../core/types';
import { renderCard } from '../previews/cards';
import './visual.css';

const params = new URLSearchParams(window.location.search);
const capture = params.get('capture') === '1';
const targetParam = params.get('target');
const fixtureParam = params.get('fixture') ?? 'default';

const target: TargetId = TARGETS.includes(targetParam as TargetId)
  ? (targetParam as TargetId)
  : 'google';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app');

if (capture) document.body.classList.add('capture');

const stage = document.createElement('div');
stage.className = 'visual-stage';
const frame = document.createElement('div');
frame.className = 'visual-frame';
stage.append(frame);
app.append(stage);

const toolbar = document.createElement('div');
toolbar.className = 'visual-toolbar';
app.append(toolbar);

function select<T extends string>(
  label: string,
  value: string,
  options: T[],
  onChange: (value: T) => void,
): HTMLLabelElement {
  const wrapper = document.createElement('label');
  wrapper.className = 'visual-field';
  wrapper.append(document.createTextNode(label));
  const element = document.createElement('select');
  for (const option of options) {
    const item = document.createElement('option');
    item.value = option;
    item.textContent = option;
    if (option === value) item.selected = true;
    element.append(item);
  }
  element.addEventListener('change', () => onChange(element.value as T));
  wrapper.append(element);
  return wrapper;
}

async function loadPack(): Promise<DesignPack> {
  const response = await fetch(`designs/packs/${target}.json`, {
    cache: 'no-store',
    credentials: 'omit',
  });
  if (!response.ok) throw new Error(`Pack request failed: ${response.status}`);
  return (await response.json()) as DesignPack;
}

function waitForImage(media: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    const image = media.querySelector('img');
    if (!image || image.complete) {
      resolve();
      return;
    }
    let settled = false;
    const done = (): void => {
      if (settled) return;
      settled = true;
      resolve();
    };
    image.addEventListener('load', done, { once: true });
    image.addEventListener('error', done, { once: true });
    window.setTimeout(done, 1500);
  });
}

async function waitForRender(): Promise<void> {
  await document.fonts.ready;
  await Promise.all(
    Array.from(document.querySelectorAll<HTMLElement>('.card-media')).map(
      waitForImage,
    ),
  );
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}

async function render(): Promise<void> {
  document.documentElement.dataset.visualReady = 'false';
  frame.replaceChildren();
  stage.style.background = '#ffffff';

  try {
    const pack = await loadPack();
    const available = fixturesForTarget(target);
    const fixture = available.includes(fixtureParam) ? fixtureParam : 'default';
    const report = buildFixtureReport(fixture, window.location.href);
    const model = buildCardModel(target, report);
    const card = renderCard(target, model, pack);
    card.id = 'card';
    frame.append(card);

    stage.style.background = pack.tokens.pageBackground;
    document.title = `${TARGET_LABELS[target]} · ${fixture}`;

    toolbar.replaceChildren();
    const targetSelect = select('Target', target, [...TARGETS], (value) => {
      const url = new URL(window.location.href);
      url.searchParams.set('target', value);
      url.searchParams.set('fixture', 'default');
      window.location.href = url.href;
    });
    const fixtureSelect = select('Fixture', fixture, available, (value) => {
      const url = new URL(window.location.href);
      url.searchParams.set('target', target);
      url.searchParams.set('fixture', value);
      window.location.href = url.href;
    });
    const info = document.createElement('div');
    info.className = 'visual-info';
    info.textContent = `${TARGET_LABELS[target]} design v${pack.version} · ${fixture} · ${pack.canonical.width}px`;
    const open = document.createElement('a');
    open.className = 'visual-link';
    open.href = `design-lab.html`;
    open.textContent = 'Open Design Lab';
    toolbar.append(targetSelect, fixtureSelect, info, open);

    if (model.warnings.length > 0) {
      const warning = document.createElement('div');
      warning.className = 'visual-warning';
      warning.textContent = model.warnings.join(' · ');
      toolbar.append(warning);
    }
  } catch (error) {
    const message = document.createElement('div');
    message.className = 'visual-error';
    message.textContent =
      error instanceof Error ? error.message : 'Could not render this preview.';
    frame.append(message);
  }

  await waitForRender();
  document.documentElement.dataset.visualReady = 'true';
}

void render();
