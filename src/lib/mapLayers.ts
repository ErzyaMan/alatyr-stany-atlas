import type { StanyBackdrop } from '../types';

export type MapLayerId = 'osm' | 'topo' | 'satellite' | 'yandex';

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
  tileUrl: (x: number, y: number, z: number) => string;
  /** True for the Yandex layer, which additionally requires the logo and «Открыть в Картах». */
  yandex?: boolean;
}

const OSM_ATTRIBUTION = '© OpenStreetMap contributors';
const TOPO_SUBDOMAINS = ['a', 'b', 'c'] as const;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Base layers available without extra build configuration. The Yandex layer is
 * appended only when a Tiles API key is supplied: the free Tiles API forbids
 * saving tiles, so it has to be loaded live with a key and the Yandex logo.
 */
export function availableMapLayers(yandexTilesKey?: string | null): MapLayer[] {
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
 * native resolution for the current map width, view zoom, browser pinch zoom and
 * device pixel ratio. At zoom 1 a desktop overview gets z9 tiles; deeper zoom
 * and high-DPI screens move to z10–z13.
 */
export function pickTileZoom(
  backdrop: StanyBackdrop,
  layer: MapLayer,
  mapWidth: number,
  zoom = 1,
  pageZoom = 1,
  pixelRatio = 1,
): number {
  const tilesAcross = backdrop.xTileMax - backdrop.xTileMin + 1;
  if (!(mapWidth > 0) || tilesAcross <= 0) {
    return clamp(backdrop.zoom, 0, layer.maxZoom);
  }
  const factor = (value: number) => (Number.isFinite(value) && value > 0 ? value : 1);
  const ratio =
    (mapWidth * factor(zoom) * factor(pageZoom) * factor(pixelRatio)) /
    (tilesAcross * 256);
  const ideal = backdrop.zoom + Math.log2(ratio);
  return clamp(Math.round(ideal), 0, layer.maxZoom);
}

export interface VisibleTile {
  key: string;
  url: string;
  x: number;
  y: number;
  z: number;
  /** Position and size as percentages of the backdrop canvas. */
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface VisibleTilesOptions {
  backdrop: StanyBackdrop;
  layer: MapLayer;
  mapWidth: number;
  mapHeight: number;
  /** View zoom (1 at the fitted overview, up to MAP_ZOOM_MAX). */
  zoom?: number;
  /** View translation in CSS pixels, as in MapView. */
  offsetX?: number;
  offsetY?: number;
  /** Browser pinch zoom from visualViewport. */
  pageZoom?: number;
  /** Device pixels per CSS pixel (window.devicePixelRatio). */
  pixelRatio?: number;
}

/**
 * Tiles covering the visible part of the map for the current view. The saved
 * backdrop spans an exact tile grid at `backdrop.zoom`, so every deeper or
 * shallower tile can be placed on the same canvas by simple powers of two.
 */
export function visibleTiles(options: VisibleTilesOptions): VisibleTile[] {
  const {
    backdrop,
    layer,
    mapWidth,
    mapHeight,
    zoom = 1,
    offsetX = 0,
    offsetY = 0,
    pageZoom = 1,
    pixelRatio = 1,
  } = options;
  if (!(mapWidth > 0) || !(mapHeight > 0) || !(zoom > 0)) {
    return [];
  }
  const z = pickTileZoom(backdrop, layer, mapWidth, zoom, pageZoom, pixelRatio);
  // Tile size in backdrop canvas units (256 px at the reference zoom).
  const tileCanvas = 256 * 2 ** (backdrop.zoom - z);
  const offX = backdrop.xTileMin * 256;
  const offY = backdrop.yTileMin * 256;
  const cssPerCanvasX = mapWidth / backdrop.width;
  const cssPerCanvasY = mapHeight / backdrop.height;
  const canvasX0 = Math.max(0, (-offsetX / zoom) / cssPerCanvasX);
  const canvasX1 = Math.min(
    backdrop.width,
    ((mapWidth - offsetX) / zoom) / cssPerCanvasX,
  );
  const canvasY0 = Math.max(0, (-offsetY / zoom) / cssPerCanvasY);
  const canvasY1 = Math.min(
    backdrop.height,
    ((mapHeight - offsetY) / zoom) / cssPerCanvasY,
  );
  if (!(canvasX1 > canvasX0) || !(canvasY1 > canvasY0)) {
    return [];
  }

  const baseTxMin = Math.floor(offX / tileCanvas);
  const baseTxMax = Math.ceil(((backdrop.xTileMax + 1) * 256) / tileCanvas) - 1;
  const baseTyMin = Math.floor(offY / tileCanvas);
  const baseTyMax = Math.ceil(((backdrop.yTileMax + 1) * 256) / tileCanvas) - 1;
  const txMin = Math.max(baseTxMin, Math.floor((offX + canvasX0) / tileCanvas));
  const txMax = Math.min(baseTxMax, Math.floor((offX + canvasX1 - 1e-6) / tileCanvas));
  const tyMin = Math.max(baseTyMin, Math.floor((offY + canvasY0) / tileCanvas));
  const tyMax = Math.min(baseTyMax, Math.floor((offY + canvasY1 - 1e-6) / tileCanvas));
  const world = 2 ** z;
  const width = (tileCanvas / backdrop.width) * 100;
  const height = (tileCanvas / backdrop.height) * 100;
  const tiles: VisibleTile[] = [];
  for (let y = Math.max(0, tyMin); y <= Math.min(world - 1, tyMax); y += 1) {
    for (let x = Math.max(0, txMin); x <= Math.min(world - 1, txMax); x += 1) {
      tiles.push({
        key: `${layer.id}:${z}:${x}:${y}`,
        url: layer.tileUrl(x, y, z),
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
  mapWidth: number,
  mapHeight: number,
  view: MapViewTransform = { zoom: 1, x: 0, y: 0 },
  pageZoom = 1,
  pixelRatio = 1,
): string {
  const width = mapWidth > 0 ? mapWidth : 1;
  const height = mapHeight > 0 ? mapHeight : (width * backdrop.height) / backdrop.width;
  const zoom = Number.isFinite(view.zoom) && view.zoom > 0 ? view.zoom : 1;
  const centerX = ((width / 2 - view.x) / zoom / width) * backdrop.width;
  const centerY = ((height / 2 - view.y) / zoom / height) * backdrop.height;
  const { lon, lat } = canvasPointToLonLat(centerX, centerY, backdrop);
  const z = clamp(pickTileZoom(backdrop, layer, mapWidth, zoom, pageZoom, pixelRatio), 2, 21);
  return `https://yandex.ru/maps/?ll=${lon.toFixed(6)}%2C${lat.toFixed(6)}&z=${z}`;
}
