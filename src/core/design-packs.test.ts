import { describe, expect, it } from 'vitest';
import { semverSatisfies, validateDesignPack } from './design-packs';
import type { DesignPack } from './types';

const validPack: DesignPack = {
  target: 'google',
  version: '1.0.0',
  schemaVersion: 1,
  rendererRange: '>=1.0.0 <2.0.0',
  canonical: { width: 600, dpr: 1, locale: 'en-US', theme: 'light' },
  tokens: {
    fontFamily: 'Arial, sans-serif',
    background: '#fff',
    pageBackground: '#fff',
    text: '#202124',
    muted: '#4d5156',
    title: '#1a0dab',
    border: '#fff',
    radius: '0px',
    padding: '0px',
    titleSize: '20px',
    titleWeight: '400',
    titleLineClamp: 2,
    descriptionSize: '14px',
    descriptionLineClamp: 2,
    imageRatio: '1.91 / 1',
    imageRadius: '8px',
    accent: '#1a0dab',
    shadow: 'none',
  },
  provenance: {
    sourceUrls: ['https://developers.google.com/search/docs/appearance/snippet'],
    captureProfiles: [],
    capturedAt: '2026-12-12',
  },
};

describe('semverSatisfies', () => {
  it('accepts a version inside a range', () => {
    expect(semverSatisfies('1.4.2', '>=1.0.0 <2.0.0')).toBe(true);
  });

  it('rejects versions outside the range and malformed ranges', () => {
    expect(semverSatisfies('2.0.0', '>=1.0.0 <2.0.0')).toBe(false);
    expect(semverSatisfies('1.0.0', 'nonsense')).toBe(false);
  });
});

describe('validateDesignPack', () => {
  it('accepts a complete data-only pack', () => {
    const result = validateDesignPack(structuredClone(validPack));
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects a pack with a missing token and bad target', () => {
    const pack = structuredClone(validPack) as Partial<DesignPack>;
    pack.target = 'myspace' as DesignPack['target'];
    delete (pack.tokens as unknown as Record<string, unknown>).shadow;
    const result = validateDesignPack(pack);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('Unknown or missing target');
    expect(result.errors.join(' ')).toContain('Missing token: shadow');
  });

  it('rejects a pack without provenance', () => {
    const pack = structuredClone(validPack) as Partial<DesignPack>;
    delete pack.provenance;
    const result = validateDesignPack(pack);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('provenance');
  });

  it('rejects unsafe CSS token values', () => {
    const pack = structuredClone(validPack);
    pack.tokens.background = 'url(javascript:alert(1))';
    const result = validateDesignPack(pack);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('unsafe CSS value');
  });
});
