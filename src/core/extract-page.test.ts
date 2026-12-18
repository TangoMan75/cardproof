import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { extractPageMetadata } from './extract-page';

function documentFor(html: string, url = 'https://example.com/articles/example'): Document {
  const dom = new JSDOM(html, { url });
  return dom.window.document as unknown as Document;
}

describe('extractPageMetadata', () => {
  it('extracts HTML, Open Graph, Twitter, Dublin Core, oEmbed, manifest, and JSON-LD', () => {
    const report = extractPageMetadata(
      documentFor(`<!doctype html>
        <html lang="en-GB">
          <head>
            <base href="https://cdn.example.com/assets/">
            <title>Example Article</title>
            <meta name="description" content="  A &amp; B  ">
            <meta name="author" content="Jane Doe">
            <meta name="keywords" content="metadata, previews">
            <meta name="robots" content="index, follow">
            <meta name="theme-color" content="#0b57d0">
            <link rel="canonical" href="https://example.com/articles/1">
            <link rel="icon" href="/favicon.ico">
            <link rel="apple-touch-icon" href="/touch.png">
            <link rel="manifest" href="/manifest.json">
            <link rel="alternate" type="application/json+oembed" href="/oembed?url=1">
            <meta property="og:title" content="OG Title">
            <meta property="og:type" content="article">
            <meta property="og:url" content="https://example.com/articles/1">
            <meta property="og:description" content="OG description">
            <meta property="og:site_name" content="Example Site">
            <meta property="og:image" content="cover.jpg">
            <meta property="og:image:width" content="1200">
            <meta property="og:image:height" content="630">
            <meta property="og:image:alt" content="Cover">
            <meta name="twitter:card" content="summary_large_image">
            <meta name="twitter:image" content="cover.jpg">
            <meta name="twitter:site" content="@example">
            <meta name="DC.title" content="Research Paper">
            <meta name="DC.creator" content="Jane Doe">
            <meta name="DC.creator" content="John Doe">
            <meta name="DCTERMS.language" content="en">
            <script type="application/ld+json">
              {
                "@context": "https://schema.org",
                "@graph": [
                  { "@type": "WebSite", "name": "Example Site" },
                  { "@type": "Article", "headline": "Example" }
                ]
              }
            </script>
          </head>
        </html>`),
    );

    expect(report.standards.html.data.title).toBe('Example Article');
    expect(report.standards.html.data.description).toBe('A & B');
    expect(report.standards.html.data.language).toBe('en-GB');
    expect(report.standards.html.data.canonicalUrl).toBe('https://example.com/articles/1');
    expect(report.standards.html.data.faviconUrl).toBe('https://cdn.example.com/favicon.ico');
    expect(report.standards.html.data.touchIconUrl).toBe('https://cdn.example.com/touch.png');

    expect(report.standards.openGraph.data.title).toBe('OG Title');
    expect(report.standards.openGraph.data.siteName).toBe('Example Site');
    expect(report.standards.openGraph.data.images[0]).toMatchObject({
      url: 'https://cdn.example.com/assets/cover.jpg',
      width: 1200,
      height: 630,
      alt: 'Cover',
    });

    expect(report.standards.twitter.data.card).toBe('summary_large_image');
    expect(report.standards.twitter.data.image).toBe('https://cdn.example.com/assets/cover.jpg');

    expect(report.standards.dublinCore.data.terms.creator).toEqual([
      'Jane Doe',
      'John Doe',
    ]);
    expect(report.standards.dublinCore.data.other.language).toBe('en');

    expect(report.standards.schemaOrg.entities).toHaveLength(2);
    expect(report.standards.schemaOrg.entities.map((entity) => entity.primaryType)).toEqual([
      'WebSite',
      'Article',
    ]);
    expect(report.standards.schemaOrg.warnings).toEqual([]);

    expect(report.standards.oembed.endpoints[0]?.href).toBe(
      'https://cdn.example.com/oembed?url=1',
    );
    expect(report.standards.manifest.data.url).toBe(
      'https://cdn.example.com/manifest.json',
    );
  });

  it('reports duplicates and missing required Open Graph fields', () => {
    const report = extractPageMetadata(
      documentFor(`<!doctype html>
        <html>
          <head>
            <meta name="description" content="First">
            <meta name="description" content="Second">
            <meta property="og:title" content="OG Title">
            <meta name="twitter:title" content="Twitter Title">
            <link rel="manifest" href="">
            <link rel="alternate" type="application/json+oembed" href="">
          </head>
        </html>`),
    );

    expect(report.standards.html.data.description).toBe('First');
    expect(report.standards.html.warnings.join(' ')).toContain('Duplicate');
    expect(report.standards.openGraph.warnings.join(' ')).toContain('og:type is missing');
    expect(report.standards.twitter.warnings.join(' ')).toContain('twitter:card is missing');
    expect(report.standards.oembed.status).toBe('partial');
    expect(report.standards.manifest.status).toBe('partial');
    expect(report.standards.manifest.data.url).toBeUndefined();
  });

  it('isolates malformed JSON-LD blocks and keeps valid entities', () => {
    const report = extractPageMetadata(
      documentFor(`<!doctype html>
        <html>
          <head>
            <script type="application/ld+json">{ invalid }</script>
            <script type="application/ld+json">
              { "@context": "https://schema.org", "@type": ["Article", "NewsArticle"], "headline": "Valid" }
            </script>
          </head>
        </html>`),
    );

    expect(report.standards.schemaOrg.status).toBe('partial');
    expect(report.standards.schemaOrg.errors).toHaveLength(1);
    expect(report.standards.schemaOrg.entities).toHaveLength(1);
    expect(report.standards.schemaOrg.entities[0]?.types).toEqual([
      'Article',
      'NewsArticle',
    ]);
  });

  it('returns an error status when every JSON-LD block is invalid', () => {
    const report = extractPageMetadata(
      documentFor(`<!doctype html>
        <html>
          <head>
            <script type="application/ld+json">{ nope }</script>
          </head>
        </html>`),
    );

    expect(report.standards.schemaOrg.status).toBe('error');
    expect(report.standards.schemaOrg.errors).toHaveLength(1);
  });

  it('warns about missing and unrecognized JSON-LD contexts', () => {
    const report = extractPageMetadata(
      documentFor(`<!doctype html>
        <html>
          <head>
            <script type="application/ld+json">{ "@type": "Person", "name": "Jane" }</script>
            <script type="application/ld+json">
              { "@context": "https://example.com/context", "@type": "Person", "name": "John" }
            </script>
          </head>
        </html>`),
    );

    expect(report.standards.schemaOrg.entities).toHaveLength(2);
    expect(report.standards.schemaOrg.warnings.join(' ')).toContain('@context is missing');
    expect(report.standards.schemaOrg.warnings.join(' ')).toContain(
      'not a Schema.org context',
    );
  });

  it('flags player cards without player dimensions', () => {
    const report = extractPageMetadata(
      documentFor(`<!doctype html>
        <html>
          <head>
            <meta name="twitter:card" content="player">
            <meta name="twitter:player" content="https://example.com/embed/1">
          </head>
        </html>`),
    );

    expect(report.standards.twitter.warnings.join(' ')).toContain(
      'twitter:player:width',
    );
  });

  it('resolves relative URLs against the document base element', () => {
    const report = extractPageMetadata(
      documentFor(`<!doctype html>
        <html>
          <head>
            <base href="https://cdn.example.com/assets/">
            <meta property="og:image" content="cover.jpg">
          </head>
        </html>`),
    );

    expect(report.standards.openGraph.data.images[0]?.url).toBe(
      'https://cdn.example.com/assets/cover.jpg',
    );
  });
});
