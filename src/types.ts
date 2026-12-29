// Domain types matching the «Станы» data contract (public/data/stany.json).

export type StanyStatus = 'exact' | 'probable' | 'lost';

export type StanyPageKind = 'folio' | 'page';

export interface StanyMerge {
  date: string;
  text: string;
  source: string;
}

export interface StanySettlementPart {
  id: string;
  name: string;
  note: string | null;
}

export interface StanySettlement {
  id: string;
  stan: string;
  name: string;
  merge: StanyMerge | null;
  parts: StanySettlementPart[];
}

export interface StanyVillage {
  name: string;
  modern: string | null;
  settlement: string | null;
  part: string | null;
  lat: number | null;
  lon: number | null;
  status: StanyStatus;
  pages: string;
  pagesKind: StanyPageKind;
  files: string | null;
  delo: string;
  afterCensus: boolean;
}

export interface StanyAnchor {
  name: string;
  modern: string;
  lat: number;
  lon: number;
}

export type StanyBoundaryConfidence = 'средняя' | 'низкая';

export type StanyBoundaryGeometry = 'solid' | 'dashed' | 'none';

export type StanyHydronymStatus = 'опознан' | 'предположительно' | 'не опознан';

export interface StanyHydronym {
  old: string;
  modern: string;
  status: StanyHydronymStatus;
  source: string;
}

export interface StanyQuote {
  entry: string;
  pages: string;
  label: string;
  quote: string;
  note: string;
}

export interface StanyQuoteBlock {
  quotes: StanyQuote[];
}

export interface StanyBoundary {
  id: string;
  revision: 'r1624';
  stan: string;
  group: string;
  color: string;
  title: string;
  entries: string[];
  pages: string;
  villageNames: string[];
  quote: string;
  confidence: StanyBoundaryConfidence;
  geometry: StanyBoundaryGeometry;
  anchors: StanyAnchor[];
  hydronyms: StanyHydronym[];
  polygons: [number, number][][];
  note: string;
  common?: StanyQuoteBlock;
}

export type StanyBortnyHydronym = StanyHydronym;

export interface StanyBortny {
  id: string;
  revision: 'r1624';
  stan: string;
  group: string;
  color: string;
  title: string;
  entries: string[];
  pages: string;
  villageNames: string[];
  holders: string[];
  uhozhya: string[];
  quote: string;
  hydronyms: StanyBortnyHydronym[];
  note: string;
}

export interface StanyMark {
  id: string;
  revision: 'r1624';
  kind: 'village';
  color: string;
  title: string;
  modern: string;
  status: 'exact' | 'probable';
  lat: number;
  lon: number;
  book: string;
  bookStan: string;
  entries: string[];
  pages: string;
  quote: string;
  bortnye: string;
  note: string;
  source: string;
  disclaimer: string;
  quotes: StanyQuote[];
}

export interface StanySharedText {
  id: string;
  title: string;
  entries: string[];
  pages: string;
  quote: string;
  note: string;
}

export interface StanySharedUnresolved {
  name: string;
  note: string;
}

export interface StanyShared {
  id: string;
  revision: 'r1624';
  stan: string;
  group: string;
  color: string;
  title: string;
  entries: string[];
  pages: string;
  quote: string;
  anchors: StanyAnchor[];
  hydronyms: StanyHydronym[];
  unresolved: StanySharedUnresolved[];
  ring: [number, number][];
  textOnly: StanySharedText[];
  note: string;
  disclaimer: string;
}

export interface StanyUyezd {
  id: string;
  revision: 'r1624';
  title: string;
  source: string;
  disclaimer: string;
  note: string;
  areaKm2: number;
  anchors: StanyAnchor[];
  ring: [number, number][];
}

export interface Stan {
  id: string;
  name: string;
  color: string;
  cells: [number, number][][];
  borders: [number, number][][];
  villages: StanyVillage[];
}

export interface StanyRevision {
  id: string;
  year: number;
  label: string;
  tabLabel: string;
  period: string;
  delo: string;
  notice: string | null;
  note: string | null;
  stany: Stan[];
}

export interface StanyBackdrop {
  image: string;
  zoom: number;
  xTileMin: number;
  xTileMax: number;
  yTileMin: number;
  yTileMax: number;
  width: number;
  height: number;
  attribution: string;
}

export interface StanyRegionBbox {
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
}

/** Region of the atlas underlay (public/data/stany-region.json): 1624 uyezd border + 1745/1762 villages + buffer. */
export interface StanyRegion {
  kind: 'stany_region_v1';
  revision: number;
  bufferKm: number;
  source: {
    uyezd: string;
    ringPoints: number;
    areaKm2: number;
  };
  areaKm2: number;
  bbox: StanyRegionBbox;
  ring: [number, number][];
}

export interface StanyData {
  version: number;
  backdrop: StanyBackdrop;
  settlements: StanySettlement[];
  boundaries: StanyBoundary[];
  uyezds: StanyUyezd[];
  bortnye: StanyBortny[];
  shared: StanyShared[];
  marks: StanyMark[];
  revisions: StanyRevision[];
}
