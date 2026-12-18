![GitHub language](https://img.shields.io/github/languages/top/tangoman75/cardproof)
[![GitHub release](https://img.shields.io/github/v/release/tangoman75/cardproof?sort=semver)](https://github.com/tangoman75/cardproof/releases/)
![GitHub commit activity](https://img.shields.io/github/commit-activity/m/tangoman75/cardproof)
![GitHub stars](https://img.shields.io/github/stars/tangoman75/cardproof)
![Visitors](https://api.visitorbadge.io/api/visitors?path=https%3A%2F%2Fgithub.com%2Ftangoman75%2Fcardproof&labelColor=%23697689&countColor=%2337d67a&style=flat)

Cardproof
===

<p align="center">
  <img src="public/icons/icon-128.png" alt="Cardproof icon" width="96" height="96">
</p>

See every card before you publish.
----------------

Cardproof is a Manifest V3 Chrome extension that extracts page metadata and renders local previews for Google, Facebook, X, LinkedIn, WhatsApp, Discord, and Slack.

🌐 [github.com/tangoman75/cardproof](https://github.com/tangoman75/cardproof)
-------------

![X card preview](public/designs/baselines/x-default.png)

📚 Extra Documentation
----------------------

Documentation and supporting assets:

- [Gherkin behaviour specifications](./specs)
- [Versioned design packs](./public/designs/packs)
- [Approved pixel baselines](./public/designs/baselines)

🚀 Features
-----------

### ⚡ Seven local target previews

1. **Google search snippet:** favicon, site name, breadcrumb, title, and description.
2. **Social and chat cards:** Facebook, X, LinkedIn, WhatsApp, Discord, and Slack layouts.
3. **Target fallback chains:** X prefers `twitter:*`, then Open Graph, then HTML; Facebook ignores Twitter-only fields.

### 🧭 Metadata coverage

1. **Social metadata:** Open Graph, Twitter Cards, and oEmbed discovery.
2. **Structured metadata:** Schema.org JSON-LD with arrays, `@graph`, and nested entities.
3. **Document metadata:** standard HTML, Dublin Core, canonical URLs, icons, and web app manifests.

### 🧪 Design Lab and pixel regression

1. **Version checks:** compare installed packs with the registry and official source hashes.
2. **Safe retrieval:** checksum-validated packs, atomic install, and rollback.
3. **Visual tests:** 44 canonical fixtures compared against approved baselines at zero-pixel tolerance.
4. **Capture workflow:** capture a target card, review it, and promote it to a baseline.

### 🔒 Privacy-first network policy

1. **Active tab only:** host access is used when the popup scans the current page.
2. **No telemetry:** no analytics, background scanning, or browsing-history collection.
3. **Controlled requests:** images omit credentials and referrers; oEmbed is contacted only on request.

🧩 Extension Surfaces
---------------------

1. **Popup (`popup.html`):** target tabs, previews, Metadata tab, copy/export, and developer-mode toggle.
2. **Design Lab (`design-lab.html`):** pack status, retrieval, rollback, source checks, and visual reports.
3. **Visual page (`visual.html`):** full-size canonical render used by the screenshot runner.
4. **Background worker (`public/background.js`):** minimal install hook; no background collection.

📦 Installation
---------------

1. **Check requirements:** install Node.js 22.12+ LTS (or Node 26+) and Chrome 120+; npm is bundled with Node.js.
2. **Clone the repository:**

   ```bash
   git clone git@github.com:tangoman75/cardproof.git
   cd cardproof
   ```

3. **Install dependencies:**

   ```bash
   npm install
   ```

4. **Build the extension:**

   ```bash
   npm run build
   ```

5. **Load the extension:** open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the generated `dist/` directory.

6. **Optional visual browser:** install Playwright's pinned Chromium:

   ```bash
   npx --yes playwright@1.66.0 install chromium
   ```

🛠️ Usage
--------

1. **Open the popup:** click the Cardproof icon on any HTTP or HTTPS page.
2. **Inspect a target:** use the Google, Facebook, X, LinkedIn, WhatsApp, Discord, or Slack tab.
3. **Read the raw data:** open the Metadata tab for HTML, Open Graph, Twitter Cards, JSON-LD, oEmbed, Dublin Core, and manifest values.
4. **Open the Design Lab:** enable **Developer mode** in the popup footer, select the Design Lab tab, then choose **Open Design Lab**.
5. **Run visual checks:**

   ```bash
   npm run test:visual
   ```

6. **Capture and promote a reference:**

   ```bash
   npm run capture -- \
     --url 'https://x.com/' \
     --selector 'article' \
     --out public/designs/candidates/x-default.png

   npm run promote -- --target x
   npm run test:visual
   npm run build
   ```

   Add `--timeout 120000` when the card takes longer to appear and `--wait 5000` to settle animations before the screenshot. Pages behind a captcha or consent wall need a persistent `--profile` that you solve once interactively; see Troubleshoot 8.

🖇️ Dependencies / Requirements
------------------------------

**Cardproof** requires the following dependencies:

1. **Node.js 22.12+:** required by Vite 8 and Vitest 5; use Node 22 LTS, 24 LTS, or 26+ (the repository is verified on Node 26).
2. **Chrome 120+:** Manifest V3, `chrome.scripting`, and extension pages.
3. **npm:** dependency installation and project scripts.
4. **Chromium or Chrome for Testing:** recommended for deterministic visual regression; set `CHROME_PATH` to pin a browser.
5. **Playwright Chromium (optional):** downloaded with `npx --yes playwright@1.66.0 install chromium`.

The extension itself has no runtime npm dependencies; it uses Chrome platform APIs and locally bundled assets.

🐞 Troubleshoot
---------------

1. **The extension is not in `chrome://extensions`:** build first with `npm run build`, then load `dist/`, not the repository root.
2. **The popup cannot inspect a page:** browser internal pages, the New Tab page, the Chrome Web Store, and extension pages are restricted. Open a normal HTTP or HTTPS page.
3. **Automation ignores `--load-extension`:** branded Chrome builds may ignore the flag. Load through `chrome://extensions` or use Chrome for Testing / Chromium.
4. **The visual runner cannot find Chrome:** run the Playwright install command above or set `CHROME_PATH=/path/to/chrome`.
5. **Visual tests fail after an intentional design change:** review the diff, run `npm run test:visual:update`, then rerun `npm run test:visual`.
6. **A remote image or manifest does not load:** the extension falls back to the target's no-image layout or reports a section-level error; check network access, credentials, and content type.
7. **Badges do not render:** GitHub badges resolve after the repository is pushed and publicly visible.
8. **Capture times out on a captcha or consent page:** search and social targets may show a robot check to a fresh profile. Run with a persistent profile (`--profile ~/.cache/cardproof-chrome`), solve the check once in the headed window, then the next run reuses the cookies. Raise the selector wait with `--timeout 120000` and add `--wait 5000` if the card renders late.

🧪 Testing Strategy
-------------------

1. **Unit tests:** `npm test` covers metadata extraction, fallback precedence, JSON-LD handling, Dublin Core, and design-pack validation.
2. **Visual regression:** `npm run test:visual` renders 44 canonical fixtures in Chrome and compares each card against its baseline with a zero-pixel threshold.
3. **Full verification:** `npm run verify` runs typechecking, unit tests, the production build, and visual regression.
4. **Behaviour specifications:** the Gherkin files under `specs/` define the expected popup, extraction, preview, and Design Lab behaviour.
5. **Manual smoke test:** load `dist/`, scan a page with Open Graph and JSON-LD, switch every target tab, and verify Design Lab retrieval and rollback.

🐛 Limitations
--------------

1. ⚠️ **Local simulations:** previews are not official platform output and may differ from a live target page.
2. ⚠️ **Canonical pixel identity only:** zero-pixel results apply to the pinned Chromium environment; different OS, fonts, DPR, locale, or themes are **Unverified**.
3. ⚠️ **Initial baselines are generated:** bundled baselines prove renderer stability, not live target fidelity. Capture and promote target references for verified baselines.
4. ⚠️ **No unattended authenticated scraping:** signed-in target captures require a developer-supplied Chrome profile or storage state.
5. ⚠️ **Target design changes are not automatic:** the Design Lab watches official sources and reports changes, but a developer must review and capture updates.
6. ⚠️ **Limited extraction scope:** only the top-level document is scanned; Schema.org Microdata/RDFa and HTTP `Link`-header oEmbed discovery are out of scope.
7. ⚠️ **Limited card variants:** dark, mobile, and localized variants exist only when a design pack declares them.
8. ⚠️ **Trademarks:** target names, marks, fonts, and card designs belong to their owners; the project is not affiliated with or endorsed by the platforms.

📝 Notes
--------

- Design packs are data-only JSON tokens plus PNG/WebP assets and optional WOFF2 fonts. They contain no executable HTML, CSS, or JavaScript.
- Retrieval verifies the SHA-256 checksum and renderer range before an atomic install; the previous pack is retained for rollback.
- Visual reports and baselines are local artifacts and contain no cookies, sessions, or scanned page content.
- Chrome branded automation builds may require manual extension loading; Chrome for Testing and Chromium support automated loading.
- See [`specs/`](specs/) for the complete behaviour contract.

🤝 Contributing
---------------

Thank you for your interest in contributing to **Cardproof**.

There are no dedicated `CONTRIBUTING.md` or `CODE_OF_CONDUCT.md` files yet. For substantial changes, please open an issue first to discuss the approach. Check the [existing issues](https://github.com/tangoman75/cardproof/issues) before creating a new one.

Pull requests should include typechecking, unit tests, a production build, and a visual regression run.

📜 License
----------

Copyright (c) 2026 Matthias Morin <mat@tangoman.io>

No license file is currently included in this repository. Until a license is added, the code is not granted for redistribution. If this project is intended to be MIT licensed, add a `LICENSE` file with the appropriate copyright line and update this section.

🙏 Acknowledgements
-------------------

- **Open Graph Protocol:** link-preview metadata used by Facebook, LinkedIn, WhatsApp, Discord, and Slack.
- **X Cards:** summary, large-image, player, and app card metadata.
- **Schema.org:** structured data vocabulary used for search and rich results.
- **oEmbed and Dublin Core:** discovery and archival metadata standards.
- **Vite, TypeScript, Vitest, Playwright, pixelmatch, and pngjs:** build, test, capture, and visual-diff tooling.
- **Chrome and Chromium:** extension runtime and deterministic visual testing.

👋 Let's Build Your Next Project Together !
-------------------------------------------

Clean code. Clear communication.

From first sketch to final launch, I've got your back.

[![tangoman.io](https://img.shields.io/badge/✉️%20Get%20in%20touch%20now%20!-FD9400?style=for-the-badge)](https://tangoman.io)
