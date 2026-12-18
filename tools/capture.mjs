import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { chromium } from 'playwright-core';
function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  return process.argv[index + 1] ?? fallback;
}

const url = arg('url');
const selector = arg('selector');
const out = arg('out', 'public/designs/baselines/capture.png');
const profile = arg('profile');
const storageState = arg('storage-state');
const headless = process.argv.includes('--headless');
const selectorTimeout = Number(arg('timeout', '20000'));
const settleDelay = Number(arg('wait', '0'));

if (!url || !selector) {
  console.error(
    'Usage: npm run capture -- --url <target-url> --selector <card-selector> --out <file.png> [--profile <dir> | --storage-state <file>] [--timeout <ms>] [--wait <ms>] [--headless]',
  );
  process.exit(1);
}

if (!Number.isFinite(selectorTimeout) || selectorTimeout < 0) {
  console.error('--timeout must be a number of milliseconds');
  process.exit(1);
}

if (!Number.isFinite(settleDelay) || settleDelay < 0) {
  console.error('--wait must be a number of milliseconds');
  process.exit(1);
}

const executablePath =
  process.env.CHROME_PATH ||
  (existsSync(chromium.executablePath())
    ? chromium.executablePath()
    : '/usr/bin/google-chrome');
const viewport = { width: 1440, height: 1000 };
const contextOptions = {
  viewport,
  deviceScaleFactor: 1,
  locale: 'en-US',
  colorScheme: 'light',
};

async function main() {
  let browser;
  let context;
  if (profile) {
    context = await chromium.launchPersistentContext(resolve(profile), {
      executablePath,
      headless,
      args: ['--no-sandbox'],
      ...contextOptions,
    });
  } else {
    browser = await chromium.launch({
      executablePath,
      headless,
      args: ['--no-sandbox'],
    });
    context = await browser.newContext({
      ...contextOptions,
      ...(storageState
        ? { storageState: JSON.parse(await readFile(resolve(storageState), 'utf8')) }
        : {}),
    });
  }

  try {
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    const card = page.locator(selector).first();
    try {
      await card.waitFor({ state: 'visible', timeout: selectorTimeout });
    } catch {
      const title = await page.title().catch(() => '');
      throw new Error(
        `Selector "${selector}" was not visible after ${selectorTimeout}ms` +
          (title ? ` (page title: "${title}")` : '') +
          '. If the page shows a consent or captcha wall, rerun with a persistent --profile, solve it manually, and raise --timeout/--wait.',
      );
    }
    if (settleDelay > 0) await page.waitForTimeout(settleDelay);
    await page.evaluate(async () => {
      await document.fonts.ready;
      const images = Array.from(document.images);
      await Promise.all(
        images.map(
          (image) =>
            new Promise((resolveImage) => {
              if (image.complete) resolveImage(undefined);
              else {
                image.addEventListener('load', () => resolveImage(undefined), {
                  once: true,
                });
                image.addEventListener('error', () => resolveImage(undefined), {
                  once: true,
                });
                window.setTimeout(() => resolveImage(undefined), 1500);
              }
            }),
        ),
      );
    });
    await mkdir(dirname(resolve(out)), { recursive: true });
    await card.screenshot({ path: resolve(out), animations: 'disabled' });
    console.log(`Captured ${selector} from ${url}`);
    console.log(`Wrote ${resolve(out)}`);
    console.log('Review the image, then promote it to a baseline.');
  } finally {
    await context.close();
    if (browser) await browser.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
