import { describe, expect, it } from 'vitest';
import { buildFixtureReport } from './fixtures';
import { buildCardModel } from './preview-model';

const base = 'https://example.com/visual.html';

describe('buildCardModel', () => {
  it('uses HTML title and description for Google, plus the WebSite site name', () => {
    const report = buildFixtureReport('default', base);
    const model = buildCardModel('google', report);

    expect(model.title).toBe('How metadata shapes link previews');
    expect(model.description).toContain('A practical guide');
    expect(model.siteName).toBe('Example Site');
    expect(model.breadcrumb).toBe('example.com › articles › example');
    expect(model.imageUrl).toBeUndefined();
  });

  it('uses Open Graph for Facebook and uppercases the domain in the renderer', () => {
    const report = buildFixtureReport('default', base);
    report.standards.openGraph.data.title = 'OG only title';
    const model = buildCardModel('facebook', report);

    expect(model.title).toBe('OG only title');
    expect(model.domain).toBe('example.com');
    expect(model.imageUrl).toContain('cover.svg');
  });

  it('uses Twitter first for X', () => {
    const report = buildFixtureReport('default', base);
    report.standards.twitter.data.title = 'Twitter title';
    const model = buildCardModel('x', report);

    expect(model.title).toBe('Twitter title');
    expect(model.cardType).toBe('summary_large_image');
    expect(model.siteHandle).toBe('@example');
    expect(model.creatorHandle).toBe('@jane');
  });

  it('falls back to Open Graph for Google when HTML title is missing', () => {
    const report = buildFixtureReport('default', base);
    report.standards.html.data.title = undefined;
    const model = buildCardModel('google', report);

    expect(model.title).toBe('How metadata shapes link previews');
    expect(model.fields.title?.source).toBe('og:title');
  });

  it('does not use a Twitter-only image for Facebook', () => {
    const report = buildFixtureReport('no-image', base);
    report.standards.twitter.data.image = 'https://example.com/twitter-only.jpg';
    const model = buildCardModel('facebook', report);

    expect(model.imageUrl).toBeUndefined();
    expect(model.warnings.join(' ')).toContain('No Open Graph image');
  });

  it('warns when X has no card type', () => {
    const report = buildFixtureReport('minimal', base);
    report.standards.twitter.data.card = undefined;
    const model = buildCardModel('x', report);

    expect(model.cardType).toBeUndefined();
    expect(model.warnings.join(' ')).toContain('twitter:card is missing');
  });

  it('keeps X summary cards on the summary layout', () => {
    const report = buildFixtureReport('x-summary', base);
    const model = buildCardModel('x', report);

    expect(model.cardType).toBe('summary');
    expect(model.imageUrl).toContain('square.svg');
  });
});
