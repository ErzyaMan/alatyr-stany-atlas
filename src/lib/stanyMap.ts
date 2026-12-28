import type {
  Stan,
  StanyBackdrop,
  StanyBoundary,
  StanyBoundaryGeometry,
  StanyBortny,
  StanyData,
  StanyMark,
  StanyRevision,
  StanySettlement,
  StanyShared,
  StanyStatus,
  StanyUyezd,
  StanyVillage,
} from '../types';

/** Web Mercator projection of a lon/lat point into the backdrop canvas coordinates. */
export function projectToCanvas(
  lon: number,
  lat: number,
  b: StanyBackdrop,
): { x: number; y: number } {
  const world = 2 ** b.zoom;
  const tx = ((lon + 180) / 360) * world;
  const latRad = (lat * Math.PI) / 180;
  const ty = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * world;
  const x = ((tx - b.xTileMin) / (b.xTileMax - b.xTileMin + 1)) * b.width;
  const y = ((ty - b.yTileMin) / (b.yTileMax - b.yTileMin + 1)) * b.height;
  return { x, y };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** SVG path for a closed polygon; returns '' for fewer than three points. */
export function polygonToPath(points: ReadonlyArray<readonly [number, number]>, b: StanyBackdrop): string {
  if (points.length < 3) {
    return '';
  }
  const parts = points.map(([lon, lat]) => {
    const p = projectToCanvas(lon, lat, b);
    return `${round1(p.x)} ${round1(p.y)}`;
  });
  return `M ${parts.join(' L ')} Z`;
}

/** SVG path for an open polyline; returns '' for fewer than two points. */
export function polylineToPath(points: ReadonlyArray<readonly [number, number]>, b: StanyBackdrop): string {
  if (points.length < 2) {
    return '';
  }
  const parts = points.map(([lon, lat]) => {
    const p = projectToCanvas(lon, lat, b);
    return `${round1(p.x)} ${round1(p.y)}`;
  });
  return `M ${parts.join(' L ')}`;
}

/** Ray-casting point-in-polygon test in lon/lat coordinates. */
export function pointInPolygon(
  lon: number,
  lat: number,
  polygon: ReadonlyArray<readonly [number, number]>,
): boolean {
  if (polygon.length < 3) {
    return false;
  }
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersects = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

/** Finds the stan whose Voronoi cell contains the point, or null. */
export function findStanAt(revision: StanyRevision, lon: number, lat: number): Stan | null {
  for (const stan of revision.stany) {
    for (const cell of stan.cells) {
      if (pointInPolygon(lon, lat, cell)) {
        return stan;
      }
    }
  }
  return null;
}

/** Default revision: 1762 when present, otherwise the last one. */
export function pickDefaultRevision(data: StanyData): StanyRevision | null {
  if (data.revisions.length === 0) {
    return null;
  }
  return data.revisions.find((r) => r.year === 1762) ?? data.revisions[data.revisions.length - 1];
}

/** Boundaries belonging to one revision; missing boundaries are treated as empty. */
export function boundariesForRevision(
  boundaries: ReadonlyArray<StanyBoundary> | null | undefined,
  revisionId: string,
): StanyBoundary[] {
  if (boundaries === null || boundaries === undefined) {
    return [];
  }
  return boundaries.filter((boundary) => boundary.revision === revisionId);
}

/** Titles of the Mordvin divisions whose mezhii are reconstructed on the map. */
export const STANY_MEZHII_GROUP_TITLES: Readonly<Record<string, string>> = {
  verkhopyanskaya: 'Верхопьянская мордва (№ 1–33, 32*)',
  verkhoolatyrskaya: 'Верхолатырская мордва (№ 33*–49, 49а, 49а*)',
  verkhosurskaya: 'Верхосурская мордва (№ 50–110)',
};

export function mezhiiGroupTitle(group: string): string {
  return STANY_MEZHII_GROUP_TITLES[group] ?? group;
}

export interface MezhiiGroup {
  id: string;
  title: string;
  color: string;
  boundaries: StanyBoundary[];
}

/** Groups mezhii by their Mordvin division, keeping first-seen group and record order. */
export function groupBoundaries(boundaries: ReadonlyArray<StanyBoundary>): MezhiiGroup[] {
  const groups = new Map<string, MezhiiGroup>();
  for (const boundary of boundaries) {
    const existing = groups.get(boundary.group);
    if (existing !== undefined) {
      existing.boundaries.push(boundary);
      continue;
    }
    groups.set(boundary.group, {
      id: boundary.group,
      title: mezhiiGroupTitle(boundary.group),
      color: boundary.color,
      boundaries: [boundary],
    });
  }
  return [...groups.values()];
}

/** True when the boundary has a drawn contour on the map. */
export function hasBoundaryGeometry(boundary: StanyBoundary): boolean {
  return boundary.geometry !== 'none' && boundary.polygons.length > 0;
}

export function mezhiiGeometryLabel(geometry: StanyBoundaryGeometry): string {
  if (geometry === 'solid') {
    return 'Сплошной контур: опорные пункты опознаны';
  }
  if (geometry === 'dashed') {
    return 'Условный пунктир: опорные пункты опознаны не все';
  }
  return 'Без контура: надёжных опорных пунктов нет, контур не строится';
}

/** Uyezd borders belonging to one revision; missing uyezds are treated as empty. */
export function uyezdsForRevision(
  uyezds: ReadonlyArray<StanyUyezd> | null | undefined,
  revisionId: string,
): StanyUyezd[] {
  if (uyezds === null || uyezds === undefined) {
    return [];
  }
  return uyezds.filter((uyezd) => uyezd.revision === revisionId);
}

/** Titles of the groups of bortnye uhozhya records. */
export const STANY_BORTNYE_GROUP_TITLES: Readonly<Record<string, string>> = {
  syresi: 'Бортные ухожья Сыресей (№ 158–162, 181)',
  verkhosursky: 'Бортные ухожья Верхосурского стана (№ 1–47)',
  napolnoye: 'Бортные ухожья Напольного (Нижней) (№ 166, 167, 168, 219)',
  verkhalatyrsky: 'Бортные ухожья Верхолатырского стана (№ 48–65, 67–85)',
  nizsursky: 'Бортные ухожья Низсурского стана (прочие, № 86–220)',
};

export function bortnyeGroupTitle(group: string): string {
  return STANY_BORTNYE_GROUP_TITLES[group] ?? group;
}

/** Bortnye uhozhya records of one revision; missing layers are treated as empty. */
export function bortnyeForRevision(
  bortnye: ReadonlyArray<StanyBortny> | null | undefined,
  revisionId: string,
): StanyBortny[] {
  if (bortnye === null || bortnye === undefined) {
    return [];
  }
  return bortnye.filter((record) => record.revision === revisionId);
}

export interface BortnyeGroup {
  id: string;
  title: string;
  color: string;
  records: StanyBortny[];
}

/** Groups bortnye uhozhya by their village group, keeping first-seen group and record order. */
export function groupBortnye(bortnye: ReadonlyArray<StanyBortny>): BortnyeGroup[] {
  const groups = new Map<string, BortnyeGroup>();
  for (const record of bortnye) {
    const existing = groups.get(record.group);
    if (existing !== undefined) {
      existing.records.push(record);
      continue;
    }
    groups.set(record.group, {
      id: record.group,
      title: bortnyeGroupTitle(record.group),
      color: record.color,
      records: [record],
    });
  }
  return [...groups.values()];
}

/** Point marks of one revision; missing layers are treated as empty. */
export function marksForRevision(
  marks: ReadonlyArray<StanyMark> | null | undefined,
  revisionId: string,
): StanyMark[] {
  if (marks === null || marks === undefined) {
    return [];
  }
  return marks.filter((mark) => mark.revision === revisionId);
}

/** Explanation of the source terms for co-owners of a bortnye uhozhye and neighbours along a border. */
export const STANY_SHARED_TERMS =
  'Судеревщики — совладельцы одного бортного ухожья: доли, оброк, знамёна. ' +
  'Сумещики — соседи по меже.';

/** Titles of the groups of shared bortnye uhozhya records. */
export const STANY_SHARED_GROUP_TITLES: Readonly<Record<string, string>> = {
  'syresi-napolnoye': 'Общие ухожья Сыресей и Напольного (Нижней)',
};

export function sharedGroupTitle(group: string): string {
  return STANY_SHARED_GROUP_TITLES[group] ?? group;
}

/** Shared bortnye uhozhya records of one revision; missing layers are treated as empty. */
export function sharedForRevision(
  shared: ReadonlyArray<StanyShared> | null | undefined,
  revisionId: string,
): StanyShared[] {
  if (shared === null || shared === undefined) {
    return [];
  }
  return shared.filter((record) => record.revision === revisionId);
}

/** True when the shared uhozhya record has a closed ring drawn as a verbal scheme. */
export function hasSharedGeometry(record: StanyShared): boolean {
  return record.ring.length >= 3;
}

/** Whole square kilometres with a non-breaking space between thousands: 15100.3 -> «15 100». */
export function formatAreaKm2(areaKm2: number): string {
  return String(Math.round(areaKm2)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
}

/** Default stan: nizsursky when present, otherwise the first one. */
export function pickDefaultStan(revision: StanyRevision): Stan | null {
  if (revision.stany.length === 0) {
    return null;
  }
  return revision.stany.find((s) => s.id === 'nizsursky') ?? revision.stany[0];
}

export function isPlaced(v: StanyVillage): boolean {
  return v.status !== 'lost' && v.lat !== null && v.lon !== null;
}

export function placedVillages(stan: Stan): StanyVillage[] {
  return stan.villages.filter(isPlaced);
}

/** Page label of a village: `с. N` for printed pages, `л. N` for folios, null if empty. */
export function villagePagesLabel(village: StanyVillage): string | null {
  if (village.pages.trim() === '') {
    return null;
  }
  return village.pagesKind === 'page' ? `с. ${village.pages}` : `л. ${village.pages}`;
}

export const STANY_STATUS_LABELS: Partial<Record<StanyStatus, string>> = {
  probable: 'предположительно',
  lost: 'не найдена на карте',
};

/** Normalize a visualViewport scale: finite, > 0, rounded to 0.01, at least 1. */
export function normalizeZoom(scale: number | null | undefined): number {
  if (typeof scale !== 'number' || !Number.isFinite(scale) || scale <= 0) {
    return 1;
  }
  const rounded = Math.round(scale * 100) / 100;
  return Number.isFinite(rounded) ? Math.max(1, rounded) : 1;
}

/**
 * Canvas (viewBox) units per CSS pixel, adjusted for browser pinch zoom.
 * Keeps SVG markers at a constant on-screen size so they shrink relative to the
 * map when the page is zoomed in.
 */
export function markerUnit(backdropWidth: number, mapWidth: number, zoom: number): number {
  return backdropWidth / mapWidth / normalizeZoom(zoom);
}

export interface SettlementRecord {
  year: number;
  revisionId: string;
  period: string;
  stanId: string;
  stanName: string;
  index: number;
  key: string;
  village: StanyVillage;
}

/** Settlement lookup by id. */
export function settlementsById(data: StanyData): Map<string, StanySettlement> {
  const byId = new Map<string, StanySettlement>();
  for (const settlement of data.settlements) {
    byId.set(settlement.id, settlement);
  }
  return byId;
}

/**
 * Records of every linked village grouped by settlement id, in revision order,
 * then stan and village order within the revision. Lost entries are skipped.
 */
export function settlementIndex(data: StanyData): Map<string, SettlementRecord[]> {
  const index = new Map<string, SettlementRecord[]>();
  for (const revision of data.revisions) {
    for (const stan of revision.stany) {
      stan.villages.forEach((village, i) => {
        if (village.settlement === null) {
          return;
        }
        const record: SettlementRecord = {
          year: revision.year,
          revisionId: revision.id,
          period: revision.period,
          stanId: stan.id,
          stanName: stan.name,
          index: i,
          key: `${stan.id}:${i}`,
          village,
        };
        const list = index.get(village.settlement);
        if (list === undefined) {
          index.set(village.settlement, [record]);
        } else {
          list.push(record);
        }
      });
    }
  }
  return index;
}

/** Records of the whole settlement (part === null) or of one of its parts. */
export function filterSettlementRecords(
  records: ReadonlyArray<SettlementRecord>,
  part: string | null,
): SettlementRecord[] {
  if (part === null) {
    return [...records];
  }
  return records.filter((record) => record.village.part === part);
}

/** Unique village names in the order they first appear. */
export function uniqueVillageNames(records: ReadonlyArray<SettlementRecord>): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const record of records) {
    if (!seen.has(record.village.name)) {
      seen.add(record.village.name);
      names.push(record.village.name);
    }
  }
  return names;
}

/**
 * Modern name annotation for a village list row. Linked entries derive it from
 * the settlement and the selected part; lost entries keep the legacy behaviour
 * based on the record's own `modern` field.
 */
export function villageAnnotation(
  village: StanyVillage,
  settlement: StanySettlement | null,
): string | null {
  if (settlement === null) {
    if (village.modern === null || village.modern === '' || village.modern === village.name) {
      return null;
    }
    const prefix = `${village.name} (`;
    if (village.modern.startsWith(prefix) && village.modern.endsWith(')')) {
      return village.modern.slice(prefix.length, -1);
    }
    return village.modern;
  }
  const base = settlement.name;
  const partName = settlement.parts.find((p) => p.id === village.part)?.name ?? null;
  if (partName !== null && partName !== base) {
    return `${base} · ${partName}`;
  }
  if (village.name === base) {
    return null;
  }
  const prefix = `${village.name} (`;
  if (base.startsWith(prefix) && base.endsWith(')')) {
    return base.slice(prefix.length, -1);
  }
  return base;
}

export interface LabelItem {
  key: string;
  x: number;
  y: number;
  text: string;
}

export interface LabelPlacement {
  x: number;
  y: number;
  anchor: 'start' | 'end' | 'middle';
}

interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const LABEL_OFFSET = 7;
const LABEL_HEIGHT = 14;
const LABEL_FONT_SIZE = 12;
const LABEL_CHAR_WIDTH = LABEL_FONT_SIZE * 0.61;
const LABEL_MARGIN = 4;
const LABEL_GAP = 2;

interface LabelMetrics {
  offset: number;
  height: number;
  charWidth: number;
  margin: number;
  gap: number;
}

/**
 * Label geometry in canvas units. `unit` is the number of canvas units per CSS
 * pixel (backdrop width / rendered map width), so the rendered label keeps its
 * CSS size when the map is scaled down; `unit = 1` is the legacy 1600 px canvas.
 */
function labelMetrics(unit: number, fontSize: number): LabelMetrics {
  const fontScale = unit * (fontSize / LABEL_FONT_SIZE);
  return {
    offset: LABEL_OFFSET * unit,
    height: LABEL_HEIGHT * fontScale,
    charWidth: LABEL_CHAR_WIDTH * fontScale,
    margin: LABEL_MARGIN * unit,
    gap: LABEL_GAP * unit,
  };
}

function labelRect(item: LabelItem, candidate: LabelPlacement, m: LabelMetrics): Rect {
  const width = item.text.length * m.charWidth;
  const x1 =
    candidate.anchor === 'start'
      ? candidate.x
      : candidate.anchor === 'end'
        ? candidate.x - width
        : candidate.x - width / 2;
  return {
    x1,
    y1: candidate.y - m.height / 2,
    x2: x1 + width,
    y2: candidate.y + m.height / 2,
  };
}

function insideField(rect: Rect, width: number, height: number, margin: number): boolean {
  return (
    rect.x1 >= margin &&
    rect.y1 >= margin &&
    rect.x2 <= width - margin &&
    rect.y2 <= height - margin
  );
}

function overlaps(a: Rect, b: Rect, gap: number): boolean {
  return (
    a.x1 < b.x2 + gap &&
    a.x2 > b.x1 - gap &&
    a.y1 < b.y2 + gap &&
    a.y2 > b.y1 - gap
  );
}

/**
 * Greedy village label placement: candidates to the right, left, above and
 * below each point. Labels outside the field or overlapping earlier labels
 * are skipped.
 */
export function placeVillageLabels(
  items: ReadonlyArray<LabelItem>,
  width: number,
  height: number,
  unit = 1,
  fontSize = LABEL_FONT_SIZE,
): Record<string, LabelPlacement> {
  const metrics = labelMetrics(unit, fontSize);
  const placed: Record<string, LabelPlacement> = {};
  const taken: Rect[] = [];
  for (const item of items) {
    const candidates: LabelPlacement[] = [
      { x: item.x + metrics.offset, y: item.y, anchor: 'start' },
      { x: item.x - metrics.offset, y: item.y, anchor: 'end' },
      { x: item.x, y: item.y - metrics.offset - metrics.height / 2, anchor: 'middle' },
      { x: item.x, y: item.y + metrics.offset + metrics.height / 2, anchor: 'middle' },
    ];
    for (const candidate of candidates) {
      const rect = labelRect(item, candidate, metrics);
      if (!insideField(rect, width, height, metrics.margin)) {
        continue;
      }
      if (taken.some((other) => overlaps(rect, other, metrics.gap))) {
        continue;
      }
      placed[item.key] = candidate;
      taken.push(rect);
      break;
    }
  }
  return placed;
}

/**
 * Anchor for a stan name on the map: the centroid of the stan's largest Voronoi
 * cell. Clipped Voronoi cells are convex, so the centroid always lies inside
 * the stan's own territory; the largest cell keeps it away from the dense
 * cluster of villages.
 */
export function stanLabelPoint(stan: Stan, b: StanyBackdrop): { x: number; y: number } | null {
  let best: { area: number; x: number; y: number } | null = null;
  for (const cell of stan.cells) {
    if (cell.length < 3) {
      continue;
    }
    const points = cell.map(([lon, lat]) => projectToCanvas(lon, lat, b));
    let twiceArea = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < points.length; i += 1) {
      const p1 = points[i];
      const p2 = points[(i + 1) % points.length];
      const cross = p1.x * p2.y - p2.x * p1.y;
      twiceArea += cross;
      cx += (p1.x + p2.x) * cross;
      cy += (p1.y + p2.y) * cross;
    }
    if (twiceArea === 0) {
      continue;
    }
    const area = Math.abs(twiceArea) / 2;
    const x = cx / (3 * twiceArea);
    const y = cy / (3 * twiceArea);
    if (best === null || area > best.area) {
      best = { area, x, y };
    }
  }
  return best === null ? null : { x: best.x, y: best.y };
}
