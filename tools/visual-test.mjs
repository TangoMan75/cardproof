import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import pixelmatch from 'pixelmatch';
import pngjs from 'pngjs';

const { PNG } = pngjs;

const root = resolve('.');
const dist = join(root, 'dist');
const publicDir = join(root, 'public');
const baselineDir = join(publicDir, 'designs', 'baselines');
const diffDir = join(publicDir, 'designs', 'diffs');
const update = process.argv.includes('--update');
const targets = [
  'google',
  'facebook',
  'x',
  'linkedin',
  'whatsapp',
  'discord',
  'slack',
];

const fixtureConfig = JSON.parse(
  await readFile(join(root, 'src', 'core', 'fixtures.json'), 'utf8'),
);

function fixturesFor(target) {
  return [
    ...fixtureConfig.baseFixtures,
    ...(fixtureConfig.targetSpecific[target] ?? []),
  ];
}

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

async function serve() {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? '/', 'http://localhost');
      let pathname = decodeURIComponent(url.pathname);
      if (pathname.endsWith('/')) pathname += 'index.html';
      const file = resolve(join(dist, pathname));
      if (!file.startsWith(dist)) {
        response.writeHead(403);
        response.end('Forbidden');
        return;
      }
      const body = await readFile(file);
      response.writeHead(200, {
        'Content-Type': mime[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end('Not found');
    }
  });
  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Could not start the static server.');
  }
  return { server, origin: `http://127.0.0.1:${address.port}` };
}

async function ensureBuild() {
  try {
    await readFile(join(dist, 'visual.html'));
  } catch {
    throw new Error('dist/visual.html is missing. Run npm run build first.');
  }
}

async function readPack(target) {
  return JSON.parse(
    await readFile(join(publicDir, 'designs', 'packs', `${target}.json`), 'utf8'),
  );
}

async function compareImages(actualBuffer, baselinePath) {
  const actual = PNG.sync.read(actualBuffer);
  let expected;
  try {
    expected = PNG.sync.read(await readFile(baselinePath));
  } catch {
    return {
      missing: true,
      diffPixels: actual.width * actual.height,
      totalPixels: actual.width * actual.height,
      width: actual.width,
      height: actual.height,
    };
  }

  if (actual.width !== expected.width || actual.height !== expected.height) {
    return {
      diffPixels: actual.width * actual.height,
      totalPixels: actual.width * actual.height,
      width: actual.width,
      height: actual.height,
      sizeMismatch: `${expected.width}x${expected.height} -> ${actual.width}x${actual.height}`,
    };
  }

  const diff = new PNG({ width: actual.width, height: actual.height });
  const diffPixels = pixelmatch(
    expected.data,
    actual.data,
    diff.data,
    actual.width,
    actual.height,
    {
      threshold: 0,
      includeAA: true,
      alpha: 0.1,
      diffColor: [255, 0, 255],
    },
  );
  return {
    diffPixels,
    totalPixels: actual.width * actual.height,
    width: actual.width,
    height: actual.height,
    diffBuffer: PNG.sync.write(diff),
  };
}

async function main() {
  await ensureBuild();
  await mkdir(baselineDir, { recursive: true });
  await mkdir(diffDir, { recursive: true });

  const { server, origin } = await serve();
  const bundledChromium = chromium.executablePath();
  const executablePath =
    process.env.CHROME_PATH ||
    (existsSync(bundledChromium) ? bundledChromium : '/usr/bin/google-chrome');
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--font-render-hinting=none'],
  });
  const context = await browser.newContext({
    viewport: { width: 1000, height: 1000 },
    deviceScaleFactor: 1,
    locale: 'en-US',
    colorScheme: 'light',
  });

  const results = [];
  const start = Date.now();

  try {
    for (const target of targets) {
      const pack = await readPack(target);
      for (const fixture of fixturesFor(target)) {
        const page = await context.newPage();
        const url = `${origin}/visual.html?target=${target}&fixture=${fixture}&capture=1`;
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.waitForSelector('html[data-visual-ready="true"]', {
          timeout: 15000,
        });
        const card = page.locator('#card');
        await card.waitFor({ state: 'visible' });
        const buffer = await card.screenshot({
          animations: 'disabled',
          caret: 'hide',
        });

        const baselinePath = join(baselineDir, `${target}-${fixture}.png`);
        const relativeBaseline = `public/designs/baselines/${target}-${fixture}.png`;
        let status = 'pass';
        let diffPixels = 0;
        let totalPixels = 0;
        let width = 0;
        let height = 0;
        let message;

        if (update) {
          await writeFile(baselinePath, buffer);
          const image = PNG.sync.read(buffer);
          width = image.width;
          height = image.height;
          totalPixels = width * height;
          message = 'baseline updated';
        } else {
          const comparison = await compareImages(buffer, baselinePath);
          diffPixels = comparison.diffPixels;
          totalPixels = comparison.totalPixels;
          width = comparison.width;
          height = comparison.height;
          if (comparison.missing) {
            status = 'fail';
            message = 'baseline missing; run npm run test:visual:update';
          } else if (comparison.sizeMismatch) {
            status = 'fail';
            message = `size mismatch ${comparison.sizeMismatch}`;
          } else if (diffPixels > 0) {
            status = 'fail';
            await writeFile(
              join(diffDir, `${target}-${fixture}-diff.png`),
              comparison.diffBuffer,
            );
            await writeFile(
              join(diffDir, `${target}-${fixture}-actual.png`),
              buffer,
            );
          }
        }

        results.push({
          target,
          fixture,
          version: pack.version,
          status,
          diffPixels,
          totalPixels,
          width,
          height,
          baseline: relativeBaseline,
          actual: `public/designs/diffs/${target}-${fixture}-actual.png`,
          diff: `public/designs/diffs/${target}-${fixture}-diff.png`,
          ...(message ? { message } : {}),
        });

        const symbol = status === 'pass' ? 'PASS' : 'FAIL';
        console.log(
          `${symbol} ${target}/${fixture} (${width}x${height}, ${diffPixels} px diff)`,
        );
        await page.close();
      }
    }

    const report = {
      generatedAt: new Date().toISOString(),
      environment: {
        browser: `Chrome ${browser.version()}`,
        viewport: '1000x1000',
        dpr: 1,
        locale: 'en-US',
        theme: 'per-pack',
      },
      threshold: {
        maxDiffPixels: 0,
        pixelThreshold: 0,
      },
      results,
      summary: {
        pass: results.filter((result) => result.status === 'pass').length,
        fail: results.filter((result) => result.status === 'fail').length,
      },
    };

    const serialized = `${JSON.stringify(report, null, 2)}\n`;
    await writeFile(join(publicDir, 'designs', 'visual-report.json'), serialized);
    await mkdir(join(dist, 'designs'), { recursive: true });
    await writeFile(join(dist, 'designs', 'visual-report.json'), serialized);

    const seconds = ((Date.now() - start) / 1000).toFixed(1);
    console.log(
      `\n${report.summary.pass} passed, ${report.summary.fail} failed in ${seconds}s`,
    );
    if (report.summary.fail > 0) process.exitCode = 1;
  } finally {
    await context.close();
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
