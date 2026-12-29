import type { StanyBackdrop, StanyRegion } from '../types';
import { MAP_ZOOM_MAX, MAP_ZOOM_MIN } from './mapView';
import { projectToCanvas } from './stanyMap';

export type MapLayerId = 'osm' | 'topo' | 'satellite' | 'mende' | 'pgm' | 'yandex';

/** Pan/zoom state of the map sheet in CSS pixels, as returned by mapView.ts. */
export interface MapViewTransform {
  zoom: number;
  x: number;
  y: number;
}

export interface MapLayer {
  id: MapLayerId;
  /** Short label for the layer picker. */
  label: string;
  /** Full layer name for a tooltip or accessible description. */
  title: string;
  /** Attribution required by the tile provider; shown on the map and in the footer. */
  attribution: string;
  attributionUrl: string;
  maxZoom: number;
  /**
   * True for layers rendered from a fixed set of native-resolution sheets
   * (Mende, PGM): zooming past the 1:1 tile resolution only magnifies pixels,
   * so the UI caps such layers at maxViewZoom() instead of MAP_ZOOM_MAX.
   */
  nativeZoomLimit?: boolean;
  /**
   * Optional minimum zoom ceiling for a native layer on small screens: Mende
   * lets phones crop to ×50 even where the 1:1 tile resolution would stop near
   * ×32. The tile level still stays capped at maxZoom.
   */
  zoomFloor?: number;
  tileUrl: (x: number, y: number, z: number) => string;
  /** Alternate tile URL used when the primary format is unsupported or fails to load. */
  fallbackTileUrl?: (x: number, y: number, z: number) => string;
  /** True for the Yandex layer, which additionally requires the logo and «Открыть в Картах». */
  yandex?: boolean;
}

const OSM_ATTRIBUTION = '© OpenStreetMap contributors';
const TOPO_SUBDOMAINS = ['a', 'b', 'c'] as const;

/**
 * Quiet period (ms) after the last pan or zoom before tiles for the new view
 * are requested. Rapid clicks, wheel steps and drags skip intermediate tile
 * zooms, which keeps OSM and the rate-limited Yandex Tiles API from flooding.
 */
export const TILE_SETTLE_MS = 240;

/**
 * Pauses (ms) before retrying a tile that failed to load. A burst of fresh
 * tiles can exceed the free Yandex Tiles API rate and come back as HTTP 429,
 * which the browser only reports as an image error; a tile gets this many
 * retries after short pauses before it is treated as unavailable.
 */
export const TILE_RETRY_DELAYS_MS = [600, 1500] as const;

/**
 * Tile URL for a retry attempt. Later attempts add a marker so a rate-limited
 * or failed response cannot be answered from the browser's HTTP cache.
 */
export function retryTileUrl(url: string, attempt: number): string {
  if (!(attempt > 0)) {
    return url;
  }
  return `${url}${url.includes('?') ? '&' : '?'}_retry=${attempt}`;
}

/**
 * URL for the given attempt of a tile. Attempt 0 is the primary URL; a layer
 * with a fallback format switches to it at attempt 1 without a marker, and
 * later attempts add a cache-busting marker. Layers without a fallback retry
 * the primary URL with a marker from attempt 1.
 */
export function tileAttemptUrl(
  tile: { url: string; fallbackUrl?: string },
  attempt: number,
): string {
  if (!(attempt > 0)) {
    return tile.url;
  }
  if (tile.fallbackUrl) {
    return retryTileUrl(tile.fallbackUrl, attempt - 1);
  }
  return retryTileUrl(tile.url, attempt);
}

/**
 * Next retry step for a tile that failed to load. A layer with a fallback
 * format switches to it immediately (no pause), then backs off; a layer
 * without a fallback waits before each retry. Returns null when out of attempts.
 */
export function nextTileAttempt(
  attempt: number,
  hasFallback: boolean,
): { attempt: number; delay: number } | null {
  if (hasFallback) {
    if (!(attempt > 0)) {
      return { attempt: 1, delay: 0 };
    }
    if (attempt === 1) {
      return { attempt: 2, delay: TILE_RETRY_DELAYS_MS[0] };
    }
    if (attempt === 2) {
      return { attempt: 3, delay: TILE_RETRY_DELAYS_MS[1] };
    }
    return null;
  }
  if (!(attempt > 0)) {
    return { attempt: 1, delay: TILE_RETRY_DELAYS_MS[0] };
  }
  if (attempt === 1) {
    return { attempt: 2, delay: TILE_RETRY_DELAYS_MS[1] };
  }
  return null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function joinBaseUrl(baseUrl: string): string {
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

/**
 * Base layers available without extra build configuration. The Mende and PGM
 * layers are served from the atlas's own tile tree under `baseUrl` (AVIF with
 * a WebP fallback). The Yandex layer is appended only when a Tiles API key is
 * supplied: the free Tiles API forbids saving tiles, so it has to be loaded
 * live with a key and the Yandex logo.
 */
export function availableMapLayers(
  yandexTilesKey?: string | null,
  baseUrl = './',
): MapLayer[] {
  const stanyBase = `${joinBaseUrl(baseUrl)}stany`;
  const mendeBase = `${stanyBase}/mende`;
  const pgmBase = `${stanyBase}/pgm`;
  const layers: MapLayer[] = [
    {
      id: 'osm',
      label: 'OSM',
      title: 'OpenStreetMap — схема',
      attribution: OSM_ATTRIBUTION,
      attributionUrl: 'https://www.openstreetmap.org/copyright',
      maxZoom: 19,
      tileUrl: (x, y, z) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
    },
    {
      id: 'topo',
      label: 'Топо',
      title: 'OpenTopoMap — топографическая карта',
      attribution: '© OpenStreetMap contributors, SRTM | © OpenTopoMap (CC-BY-SA)',
      attributionUrl: 'https://opentopomap.org/about',
      maxZoom: 17,
      tileUrl: (x, y, z) => {
        const subdomain = TOPO_SUBDOMAINS[(x + y) % TOPO_SUBDOMAINS.length];
        return `https://${subdomain}.tile.opentopomap.org/${z}/${x}/${y}.png`;
      },
    },
    {
      id: 'satellite',
      label: 'Спутник',
      title: 'Esri World Imagery — спутниковый снимок',
      attribution:
        'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
      attributionUrl:
        'https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9',
      maxZoom: 19,
      tileUrl: (x, y, z) =>
        `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
    },
    {
      id: 'mende',
      label: 'Менде',
      title: 'Карта Менде 1859–1861 гг.',
      attribution: 'Карта Менде 1859–1861 гг. · © OpenStreetMap contributors',
      attributionUrl: 'https://www.openstreetmap.org/copyright',
      maxZoom: 14,
      nativeZoomLimit: true,
      zoomFloor: 50,
      tileUrl: (x, y, z) => `${mendeBase}/${z}/${x}/${y}.avif`,
      fallbackTileUrl: (x, y, z) => `${mendeBase}/${z}/${x}/${y}.webp`,
    },
    {
      id: 'pgm',
      label: 'ПГМ',
      title: 'Планы генерального межевания 1805–1809 гг.',
      attribution: 'Планы генерального межевания 1805–1809 гг. · © OpenStreetMap contributors',
      attributionUrl: 'https://www.openstreetmap.org/copyright',
      maxZoom: 13,
      nativeZoomLimit: true,
      tileUrl: (x, y, z) => `${pgmBase}/${z}/${x}/${y}.avif`,
      fallbackTileUrl: (x, y, z) => `${pgmBase}/${z}/${x}/${y}.webp`,
    },
  ];
  const key = (yandexTilesKey ?? '').trim();
  if (key !== '') {
    layers.push({
      id: 'yandex',
      label: 'Яндекс',
      title: 'Яндекс.Карты — схема',
      attribution: '© Яндекс',
      attributionUrl: 'https://yandex.ru/legal/maps_api/',
      maxZoom: 20,
      yandex: true,
      tileUrl: (x, y, z) =>
        'https://tiles.api-maps.yandex.ru/v1/tiles/' +
        `?apikey=${encodeURIComponent(key)}&lang=ru_RU&l=map&projection=web_mercator` +
        `&x=${x}&y=${y}&z=${z}`,
    });
  }
  return layers;
}

/**
 * Picks the tile zoom whose 256 px tiles are closest in on-screen size to their
 * native resolution for the current on-screen sheet width, view zoom, browser
 * pinch zoom and device pixel ratio. The choice is nudged half a step towards
 * crisper tiles: an overview on 1366×905 picks z9 rather than slightly blurry
 * z8 tiles, and deeper zoom or HiDPI screens move to z10–z16.
 */
export function pickTileZoom(
  backdrop: StanyBackdrop,
  layer: MapLayer,
  sheetWidth: number,
  zoom = 1,
  pageZoom = 1,
  pixelRatio = 1,
): number {
  const tilesAcross = backdrop.xTileMax - backdrop.xTileMin + 1;
  if (!(sheetWidth > 0) || tilesAcross <= 0) {
    return clamp(backdrop.zoom, 0, layer.maxZoom);
  }
  const factor = (value: number) => (Number.isFinite(value) && value > 0 ? value : 1);
  const ratio =
    (sheetWidth * factor(zoom) * factor(pageZoom) * factor(pixelRatio)) /
    (tilesAcross * 256);
  const ideal = backdrop.zoom + Math.log2(ratio);
  return clamp(Math.ceil(ideal - 0.35), 0, layer.maxZoom);
}

/**
 * Zoom ceiling for a layer at the current on-screen sheet width: native-sheet
 * layers stop where their deepest tile level becomes 1:1 with device pixels
 * (unless a layer sets a higher zoomFloor, e.g. Mende on phones), live tile
 * layers (OSM, topo, satellite, Yandex) keep MAP_ZOOM_MAX.
 */
export function maxViewZoom(
  backdrop: StanyBackdrop,
  layer: MapLayer,
  sheetWidth: number,
  pageZoom = 1,
  pixelRatio = 1,
): number {
  if (!layer.nativeZoomLimit) {
    return MAP_ZOOM_MAX;
  }
  const tilesAcross = backdrop.xTileMax - backdrop.xTileMin + 1;
  if (!(sheetWidth > 0) || tilesAcross <= 0) {
    return MAP_ZOOM_MAX;
  }
  const factor = (value: number) => (Number.isFinite(value) && value > 0 ? value : 1);
  const raw =
    (2 ** (layer.maxZoom - backdrop.zoom) * (tilesAcross * 256)) /
    (sheetWidth * factor(pageZoom) * factor(pixelRatio));
  const floor = factor(layer.zoomFloor ?? MAP_ZOOM_MIN);
  return clamp(Math.max(raw, floor), MAP_ZOOM_MIN, MAP_ZOOM_MAX);
}

export interface VisibleRegion {
  /** Region polygon in backdrop canvas pixels. */
  ring: ReadonlyArray<readonly [number, number]>;
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
}

/** Project a lon/lat region into backdrop canvas pixels with its bounding box. */
export function regionToCanvas(region: StanyRegion, backdrop: StanyBackdrop): VisibleRegion {
  const ring: Array<readonly [number, number]> = region.ring.map(([lon, lat]) => {
    const point = projectToCanvas(lon, lat, backdrop);
    return [point.x, point.y] as const;
  });
  if (ring.length === 0) {
    return { ring, xMin: 0, yMin: 0, xMax: 0, yMax: 0 };
  }
  let xMin = Infinity;
  let yMin = Infinity;
  let xMax = -Infinity;
  let yMax = -Infinity;
  for (const [x, y] of ring) {
    if (x < xMin) xMin = x;
    if (x > xMax) xMax = x;
    if (y < yMin) yMin = y;
    if (y > yMax) yMax = y;
  }
  return { ring, xMin, yMin, xMax, yMax };
}

function pointInRing(px: number, py: number, ring: ReadonlyArray<readonly [number, number]>): boolean {
  let inside = false;
  const n = ring.length;
  for (let i = 0; i < n; i += 1) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    if (y1 > py !== y2 > py) {
      const xi = x1 + ((py - y1) * (x2 - x1)) / (y2 - y1);
      if (xi > px) {
        inside = !inside;
      }
    }
  }
  return inside;
}

function orient(
  a: readonly [number, number],
  b: readonly [number, number],
  c: readonly [number, number],
): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function segmentsIntersect(
  a: readonly [number, number],
  b: readonly [number, number],
  c: readonly [number, number],
  d: readonly [number, number],
): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  return (
    ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) &&
    ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))
  );
}

/**
 * True when the axis-aligned rectangle [x0..x1] × [y0..y1] intersects the
 * region polygon (inclusive of edge/corner touches). Same predicate as
 * rect_intersects_polygon in build_stany_mende_tiles.py, so the client never
 * asks for a tile the generators did not render.
 */
export function tileIntersectsRegion(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  region: VisibleRegion,
): boolean {
  const { ring } = region;
  if (ring.length === 0) {
    return false;
  }
  if (x1 < region.xMin || x0 > region.xMax || y1 < region.yMin || y0 > region.yMax) {
    return false;
  }
  const corners: ReadonlyArray<readonly [number, number]> = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  const n = ring.length;
  for (let i = 0; i < n; i += 1) {
    const p = ring[i];
    if (p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1) {
      return true;
    }
    const q = ring[(i + 1) % n];
    for (let k = 0; k < 4; k += 1) {
      if (segmentsIntersect(p, q, corners[k], corners[(k + 1) % 4])) {
        return true;
      }
    }
  }
  for (const corner of corners) {
    if (pointInRing(corner[0], corner[1], ring)) {
      return true;
    }
  }
  return false;
}

export interface VisibleTile {
  key: string;
  url: string;
  /** Alternate format URL when the primary one cannot be decoded or loaded. */
  fallbackUrl?: string;
  x: number;
  y: number;
  z: number;
  /** Position and size as percentages of the map sheet (backdrop canvas). */
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface VisibleTilesOptions {
  backdrop: StanyBackdrop;
  layer: MapLayer;
  /** Map frame (viewport) size in CSS pixels. */
  frameWidth: number;
  frameHeight: number;
  /** Contain-fitted map sheet size at zoom 1, in CSS pixels. */
  sheetWidth: number;
  sheetHeight: number;
  /** View zoom (1 at the fitted overview, up to MAP_ZOOM_MAX). */
  zoom?: number;
  /** Map sheet offset from the frame centre in CSS pixels (MapView.x/y). */
  offsetX?: number;
  offsetY?: number;
  /** Browser pinch zoom from visualViewport. */
  pageZoom?: number;
  /** Device pixels per CSS pixel (window.devicePixelRatio). */
  pixelRatio?: number;
  /** Optional region polygon in canvas pixels; tiles outside it are dropped. */
  region?: VisibleRegion;
}

/**
 * Tiles covering the visible part of the map sheet for the current view. The
 * saved backdrop spans an exact tile grid at `backdrop.zoom`, so every deeper
 * or shallower tile can be placed on the same canvas by simple powers of two.
 * Percentages are relative to the sheet, which is the backdrop canvas.
 */
export function visibleTiles(options: VisibleTilesOptions): VisibleTile[] {
  const {
    backdrop,
    layer,
    frameWidth,
    frameHeight,
    sheetWidth,
    sheetHeight,
    zoom = 1,
    offsetX = 0,
    offsetY = 0,
    pageZoom = 1,
    pixelRatio = 1,
    region,
  } = options;
  if (
    !(frameWidth > 0) ||
    !(frameHeight > 0) ||
    !(sheetWidth > 0) ||
    !(sheetHeight > 0) ||
    !(zoom > 0)
  ) {
    return [];
  }
  // The sheet is centred in the frame, offset by the view and scaled around
  // its centre. Find which part of the sheet (in zoom-1 CSS pixels) is inside
  // the frame, then map it onto the backdrop canvas.
  const left = frameWidth / 2 + offsetX - (sheetWidth * zoom) / 2;
  const top = frameHeight / 2 + offsetY - (sheetHeight * zoom) / 2;
  const sheetX0 = clamp(-left / zoom, 0, sheetWidth);
  const sheetX1 = clamp((frameWidth - left) / zoom, 0, sheetWidth);
  const sheetY0 = clamp(-top / zoom, 0, sheetHeight);
  const sheetY1 = clamp((frameHeight - top) / zoom, 0, sheetHeight);
  if (!(sheetX1 > sheetX0) || !(sheetY1 > sheetY0)) {
    return [];
  }
  const canvasX0 = (sheetX0 / sheetWidth) * backdrop.width;
  const canvasX1 = (sheetX1 / sheetWidth) * backdrop.width;
  const canvasY0 = (sheetY0 / sheetHeight) * backdrop.height;
  const canvasY1 = (sheetY1 / sheetHeight) * backdrop.height;

  const z = pickTileZoom(backdrop, layer, sheetWidth, zoom, pageZoom, pixelRatio);
  // Tile size in backdrop canvas units (256 px at the reference zoom).
  const tileCanvas = 256 * 2 ** (backdrop.zoom - z);
  const offX = backdrop.xTileMin * 256;
  const offY = backdrop.yTileMin * 256;
  const baseTxMin = Math.floor(offX / tileCanvas);
  const baseTxMax = Math.ceil(((backdrop.xTileMax + 1) * 256) / tileCanvas) - 1;
  const baseTyMin = Math.floor(offY / tileCanvas);
  const baseTyMax = Math.ceil(((backdrop.yTileMax + 1) * 256) / tileCanvas) - 1;
  const txMin = Math.max(baseTxMin, Math.floor((offX + canvasX0) / tileCanvas));
  const txMax = Math.min(baseTxMax, Math.floor((offX + canvasX1 - 1e-6) / tileCanvas));
  const tyMin = Math.max(baseTyMin, Math.floor((offY + canvasY0) / tileCanvas));
  const tyMax = Math.min(baseTyMax, Math.floor((offY + canvasY1 - 1e-6) / tileCanvas));
  if (!(txMax >= txMin) || !(tyMax >= tyMin)) {
    return [];
  }
  const world = 2 ** z;
  const width = (tileCanvas / backdrop.width) * 100;
  const height = (tileCanvas / backdrop.height) * 100;
  const tiles: VisibleTile[] = [];
  for (let y = Math.max(0, tyMin); y <= Math.min(world - 1, tyMax); y += 1) {
    for (let x = Math.max(0, txMin); x <= Math.min(world - 1, txMax); x += 1) {
      if (
        region &&
        !tileIntersectsRegion(
          x * tileCanvas - offX,
          y * tileCanvas - offY,
          (x + 1) * tileCanvas - offX,
          (y + 1) * tileCanvas - offY,
          region,
        )
      ) {
        continue;
      }
      const fallbackUrl = layer.fallbackTileUrl?.(x, y, z);
      tiles.push({
        key: `${layer.id}:${z}:${x}:${y}`,
        url: layer.tileUrl(x, y, z),
        ...(fallbackUrl ? { fallbackUrl } : {}),
        x,
        y,
        z,
        left: ((x * tileCanvas - offX) / backdrop.width) * 100,
        top: ((y * tileCanvas - offY) / backdrop.height) * 100,
        width,
        height,
      });
    }
  }
  return tiles;
}

/** Inverse of projectToCanvas: backdrop canvas coordinates to lon/lat. */
export function canvasPointToLonLat(
  canvasX: number,
  canvasY: number,
  backdrop: StanyBackdrop,
): { lon: number; lat: number } {
  const world = 2 ** backdrop.zoom;
  const tx =
    backdrop.xTileMin +
    (canvasX / backdrop.width) * (backdrop.xTileMax - backdrop.xTileMin + 1);
  const ty =
    backdrop.yTileMin +
    (canvasY / backdrop.height) * (backdrop.yTileMax - backdrop.yTileMin + 1);
  const lon = (tx / world) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * ty) / world;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lon, lat };
}

/**
 * Yandex Maps link for the «Открыть в Картах» button: centres on what is
 * visible in the map frame and picks the Yandex zoom closest to the current
 * tile zoom. Yandex expects lon,lat order and zoom levels 2–21.
 */
export function yandexMapsLink(
  backdrop: StanyBackdrop,
  layer: MapLayer,
  sheetWidth: number,
  sheetHeight: number,
  view: MapViewTransform = { zoom: 1, x: 0, y: 0 },
  pageZoom = 1,
  pixelRatio = 1,
): string {
  const width = sheetWidth > 0 ? sheetWidth : 1;
  const height = sheetHeight > 0 ? sheetHeight : (width * backdrop.height) / backdrop.width;
  const zoom = Number.isFinite(view.zoom) && view.zoom > 0 ? view.zoom : 1;
  const offsetX = Number.isFinite(view.x) ? view.x : 0;
  const offsetY = Number.isFinite(view.y) ? view.y : 0;
  // The frame centre in zoom-1 sheet coordinates: the sheet centre sits at
  // the frame centre shifted by the view offset, so the frame centre is half a
  // sheet minus offset/zoom away from the sheet's top-left corner.
  const centerX = clamp(width / 2 - offsetX / zoom, 0, width);
  const centerY = clamp(height / 2 - offsetY / zoom, 0, height);
  const { lon, lat } = canvasPointToLonLat(
    (centerX / width) * backdrop.width,
    (centerY / height) * backdrop.height,
    backdrop,
  );
  const z = clamp(pickTileZoom(backdrop, layer, sheetWidth, zoom, pageZoom, pixelRatio), 2, 21);
  return `https://yandex.ru/maps/?ll=${lon.toFixed(6)}%2C${lat.toFixed(6)}&z=${z}`;
}
