export const TARGETS = [
  'google',
  'facebook',
  'x',
  'linkedin',
  'whatsapp',
  'discord',
  'slack',
] as const;

export type TargetId = (typeof TARGETS)[number];

export const TARGET_LABELS: Record<TargetId, string> = {
  google: 'Google',
  facebook: 'Facebook',
  x: 'X',
  linkedin: 'LinkedIn',
  whatsapp: 'WhatsApp',
  discord: 'Discord',
  slack: 'Slack',
};

export type SectionStatus = 'ok' | 'partial' | 'empty' | 'error';

export interface SectionBase {
  status: SectionStatus;
  warnings: string[];
}

export interface RawMeta {
  name?: string;
  property?: string;
  content: string;
  httpEquiv?: string;
  charset?: string;
}

export interface RawLink {
  rel: string;
  href: string;
  type?: string;
  sizes?: string;
  title?: string;
}

export interface HtmlData {
  title?: string;
  description?: string;
  author?: string;
  keywords?: string;
  robots?: string;
  canonicalUrl?: string;
  faviconUrl?: string;
  touchIconUrl?: string;
  language?: string;
  charset?: string;
  themeColor?: string;
}

export interface OpenGraphImage {
  url?: string;
  secureUrl?: string;
  type?: string;
  width?: number;
  height?: number;
  alt?: string;
}

export interface OpenGraphData {
  title?: string;
  type?: string;
  url?: string;
  description?: string;
  siteName?: string;
  locale?: string;
  images: OpenGraphImage[];
}

export interface TwitterData {
  card?: string;
  title?: string;
  description?: string;
  image?: string;
  imageAlt?: string;
  site?: string;
  creator?: string;
  player?: string;
  playerWidth?: number;
  playerHeight?: number;
}

export interface SchemaEntity {
  types: string[];
  primaryType?: string;
  data: Record<string, unknown>;
  raw: string;
  warnings: string[];
}

export interface SchemaError {
  blockIndex: number;
  message: string;
}

export interface OEmbedEndpoint {
  type: string;
  href: string;
  title?: string;
}

export interface DublinCoreData {
  terms: Record<string, string | string[]>;
  other: Record<string, string | string[]>;
}

export interface ManifestIcon {
  src: string;
  sizes?: string;
  type?: string;
  purpose?: string;
}

export interface ManifestData {
  url?: string;
  name?: string;
  shortName?: string;
  description?: string;
  startUrl?: string;
  scope?: string;
  display?: string;
  themeColor?: string;
  backgroundColor?: string;
  icons: ManifestIcon[];
  fetched: boolean;
  contentType?: string;
}

export interface PageReport {
  url: string;
  baseUrl: string;
  title: string;
  capturedAt: string;
  standards: {
    html: SectionBase & { data: HtmlData };
    openGraph: SectionBase & { data: OpenGraphData };
    twitter: SectionBase & { data: TwitterData };
    schemaOrg: SectionBase & {
      entities: SchemaEntity[];
      errors: SchemaError[];
      blockCount: number;
    };
    oembed: SectionBase & { endpoints: OEmbedEndpoint[] };
    dublinCore: SectionBase & { data: DublinCoreData };
    manifest: SectionBase & { data: ManifestData };
  };
  rawMeta: RawMeta[];
  rawLinks: RawLink[];
}

export interface FieldValue {
  value?: string;
  source: string;
}

export interface CardModel {
  target: TargetId;
  title?: string;
  description?: string;
  imageUrl?: string;
  imageAlt?: string;
  url?: string;
  domain?: string;
  siteName?: string;
  faviconUrl?: string;
  breadcrumb?: string;
  cardType?: string;
  playerUrl?: string;
  playerWidth?: number;
  playerHeight?: number;
  siteHandle?: string;
  creatorHandle?: string;
  themeColor?: string;
  fields: Record<string, FieldValue>;
  warnings: string[];
}

export interface DesignTokens {
  fontFamily: string;
  background: string;
  pageBackground: string;
  text: string;
  muted: string;
  title: string;
  border: string;
  radius: string;
  padding: string;
  titleSize: string;
  titleWeight: string;
  titleLineClamp: number;
  descriptionSize: string;
  descriptionLineClamp: number;
  imageRatio: string;
  imageRadius: string;
  accent: string;
  shadow: string;
}

export interface CanonicalEnvironment {
  width: number;
  dpr: number;
  locale: string;
  theme: 'light' | 'dark';
}

export interface CaptureProfile {
  url: string;
  selector: string;
  label?: string;
}

export interface DesignProvenance {
  sourceUrls: string[];
  captureProfiles: CaptureProfile[];
  capturedAt: string;
  notes?: string;
}

export interface DesignPack {
  target: TargetId;
  version: string;
  schemaVersion: number;
  rendererRange: string;
  canonical: CanonicalEnvironment;
  tokens: DesignTokens;
  provenance: DesignProvenance;
}

export interface RegistryPackEntry {
  target: TargetId;
  latest: string;
  packUrl: string;
  sha256: string;
  rendererRange: string;
  sourceUrls: string[];
}

export interface RegistryIndex {
  schemaVersion: number;
  updatedAt: string;
  packs: RegistryPackEntry[];
}

export interface InstalledPack {
  pack: DesignPack;
  sourceUrl: string;
  checksum: string;
  installedAt: string;
}

export interface SourceCheckState {
  checkedAt: string;
  hashes: Record<string, string>;
  errors: Record<string, string>;
  changed: string[];
}

export interface VisualTestResult {
  target: TargetId;
  fixture: string;
  version: string;
  status: 'pass' | 'fail';
  diffPixels: number;
  totalPixels: number;
  width: number;
  height: number;
  baseline: string;
  actual: string;
  diff?: string;
  message?: string;
}

export interface VisualTestReport {
  generatedAt: string;
  environment: {
    browser: string;
    viewport: string;
    dpr: number;
    locale: string;
    theme: string;
  };
  threshold: {
    maxDiffPixels: number;
    pixelThreshold: number;
  };
  results: VisualTestResult[];
  summary: {
    pass: number;
    fail: number;
  };
}

export interface PopupSettings {
  developerMode: boolean;
  lastTab: string;
  registryUrl?: string;
}
