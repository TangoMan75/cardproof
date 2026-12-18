# Cardproof — Gherkin specifications

Behaviour specifications for Cardproof, a Chrome extension that:

- inspects the active page on demand with access to all HTTP and HTTPS websites,
- reports the metadata standards the page exposes,
- renders pixel-perfect card previews for search and social targets,
- includes a Design Lab for retrieving target design updates and running visual regression tests.

## Preview targets

| Tab | Card rendered | Main metadata source |
| --- | --- | --- |
| Google | Search result snippet | HTML title and description, canonical URL, favicon, WebSite or `og:site_name` |
| Facebook | Link card | Open Graph, HTML fallback |
| X | Summary, large image, or player card | Twitter Cards, Open Graph, HTML fallback |
| LinkedIn | Link card | Open Graph, HTML fallback |
| WhatsApp | Chat link bubble | Open Graph, HTML fallback |
| Discord | Embed | Open Graph, HTML fallback |
| Slack | Unfurl | Open Graph, HTML fallback |
| Metadata | Standard metadata sections | All standards below |

The cards are rendered locally from page metadata and a versioned design pack.
The extension never embeds a target page or asks a target platform to render a
preview. Previews are simulations, not official platform output.

## Standards covered

| Standard | Page source | Primary consumer |
| --- | --- | --- |
| Standard HTML | `<title>`, `<meta>`, `<link>` | Browsers, search engines |
| Open Graph | `<meta property="og:...">` | Facebook, LinkedIn, WhatsApp, Discord |
| Twitter Cards | `<meta name="twitter:...">` | X (Twitter) |
| Schema.org | `<script type="application/ld+json">` | Google, Bing, Pinterest, AI search |
| oEmbed | `<link rel="alternate" type="application/json+oembed">` | WordPress, Reddit, Discord, Slack, Notion |
| Dublin Core | `<meta name="DC....">`, `<meta name="DCTERMS....">` | Libraries, archives, academic repositories |
| Web App Manifest | `<link rel="manifest">` + `manifest.json` | Chrome, Safari, iOS, Android |

## Pixel-perfect definition

A preview is pixel-perfect when it matches the approved baseline for its target
design pack with **zero differing pixels** in the canonical environment:

- desktop Chromium,
- 100% zoom,
- `en-US` locale,
- light theme,
- the viewport and device pixel ratio declared by the pack,
- the pack-declared font stack and bundled assets.

A render produced with a different OS, browser, font stack, viewport, DPR,
locale, or theme is reported as **Unverified**, never as **Up to date**.

## Design packs and Design Lab

A design pack is versioned, immutable, target-specific data:

- layout tokens, typography, colors, spacing, line clamps, aspect ratios;
- PNG/WebP assets and WOFF2 fonts;
- approved baseline images and checksums;
- provenance: official source URLs, capture URL, target version, capture date.

Design packs never contain HTML, CSS, JavaScript, or other executable content.
Renderer code ships with the extension. A design change that needs new renderer
structure requires an extension release and is reported as
**Extension update required**.

The Design Lab:

1. checks a registry index and the targets' official watch URLs;
2. retrieves and validates newer packs, with rollback;
3. assists the capture of a reference card from a target, using a
   developer-supplied session when authentication is required;
4. turns a reviewed capture into an approved baseline;
5. renders the canonical fixture suite and compares screenshots pixel by pixel;
6. reports **Outdated**, **Source changed**, **Drifted**, **Unverified**, and
   **Untested** states instead of guessing.

Authenticated captures and deterministic screenshot comparisons run in a local
developer runner. The in-extension Design Lab displays status and reports; it
never receives the browser profile, session cookies, or target page content.

CI runs the same fixtures, renderer, canonical environment, and zero-pixel
threshold as the Design Lab.

Target names, marks, fonts, and card designs remain the property of their
owners. Design packs include third-party assets only under their applicable
licenses. Previews are unaffiliated simulations.

## Files

| File | Scope |
| --- | --- |
| `00-extension-shell.feature` | Popup lifecycle, scanning, Metadata tab, copy, export, errors |
| `01-standard-html.feature` | Basic document metadata |
| `02-open-graph.feature` | Open Graph properties and image structures |
| `03-twitter-cards.feature` | Twitter Card types and fallbacks |
| `04-schema-org.feature` | JSON-LD parsing, `@graph`, multiple entities |
| `05-oembed.feature` | oEmbed discovery and opt-in resolution |
| `06-dublin-core.feature` | Dublin Core terms and repeatable values |
| `07-web-app-manifest.feature` | Manifest discovery, fetch, and URL resolution |
| `08-extraction-rules.feature` | Rules shared by every standard, permissions, privacy, network |
| `09-preview-tabs.feature` | Tab bar, preview rendering, truncation, images, isolation |
| `10-preview-targets.feature` | Per-target data priority and card contracts |
| `11-design-lab.feature` | Design sources, pack lifecycle, captures, visual regression, CI |

## Vocabulary

- **Active page**: the top-level document of the active tab.
- **Declared value**: a value written directly in the page metadata.
- **Fallback value**: a value borrowed from another standard when the primary
  standard is missing. Fallbacks are always labelled with their source.
- **Normalized URL**: an absolute URL resolved against the document base URL.
- **Raw tag**: the original element attributes, retained for inspection.
- **Report**: the JSON object keyed by standard, including status, declared
  values, fallback values, warnings, and raw data.
- **Design pack**: a versioned, data-only bundle that parameterizes a target
  renderer and supplies its approved baselines.
- **Canonical environment**: the fixed browser, locale, theme, viewport, DPR,
  and font set used for pixel comparisons.
- **Candidate baseline**: a captured reference that a developer has not yet
  approved.
- **Drift**: a rendered fixture that differs from its approved baseline.
- **Up to date**: installed pack equals the latest compatible version, the
  baseline matches, visual tests pass, and watched sources are unchanged and
  reachable.

## Out of scope

- Schema.org Microdata and RDFa (JSON-LD only)
- oEmbed discovery through the HTTP `Link` response header (`<link>` discovery only)
- Metadata inside iframes and shadow roots
- Editing, injecting, or repairing page metadata
- Storing scan history
- Rendering live by third-party platforms, or embedding target pages in iframes
- Whole-feed chrome; only the target card is reproduced
- Pixel identity outside the canonical environment
- Automatic sign-in to target websites; capture assist requires a
  developer-supplied browser profile or storage state
- Dark, mobile, or localized card variants unless the design pack declares them

These specifications are implementation-independent and can be executed with a
Cucumber runner once the step definitions are wired to the extension's extractor,
preview renderer, and Design Lab.
