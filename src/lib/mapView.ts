/** Pan/zoom state of the atlas map: offsets from the centred map sheet, in CSS px. */
export interface MapView {
  zoom: number;
  x: number;
  y: number;
}

/** Size of the map sheet at zoom 1 (contain-fitted into the frame) and its scale. */
export interface MapFit {
  width: number;
  height: number;
  scale: number;
}

/** Rectangle of the sheet (unscaled CSS pixels) that the view may pan within. */
export interface MapArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Frame and unscaled sheet sizes in CSS pixels, plus optional zoom and area limits. */
export interface MapBounds {
  frameWidth: number;
  frameHeight: number;
  contentWidth: number;
  contentHeight: number;
  /** Zoom ceiling (e.g. native 1:1 zoom of Mende/PGM); defaults to MAP_ZOOM_MAX. */
  maxZoom?: number;
  /** Pannable rectangle of the sheet; defaults to the whole sheet. */
  area?: MapArea;
}

export const MAP_ZOOM_MIN = 1;
/**
 * Deep enough for street-level tiles on every layer: on a 390 px phone sheet
 * OSM reaches z19 around 1940×, on a 1366 px desktop sheet around 1020×.
 */
export const MAP_ZOOM_MAX = 2048;
export const MAP_ZOOM_STEP = 2;
export const MAP_WHEEL_SENSITIVITY = 0.003;

export const MAP_VIEW_IDENTITY: MapView = { zoom: 1, x: 0, y: 0 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Zoom ceiling for the given bounds: bounds.maxZoom, clamped, or MAP_ZOOM_MAX. */
export function zoomLimit(bounds: MapBounds): number {
  const limit = bounds.maxZoom;
  if (typeof limit === 'number' && Number.isFinite(limit) && limit > 0) {
    return clamp(limit, MAP_ZOOM_MIN, MAP_ZOOM_MAX);
  }
  return MAP_ZOOM_MAX;
}

/** The bounds.area rectangle when it is finite and non-empty, else null. */
function validArea(bounds: MapBounds): MapArea | null {
  const area = bounds.area;
  if (
    area &&
    Number.isFinite(area.x) &&
    Number.isFinite(area.y) &&
    Number.isFinite(area.width) &&
    Number.isFinite(area.height) &&
    area.width > 0 &&
    area.height > 0
  ) {
    return area;
  }
  return null;
}

/** Pannable rectangle of the sheet; falls back to the whole sheet. */
function contentArea(bounds: MapBounds): MapArea {
  return validArea(bounds) ?? { x: 0, y: 0, width: bounds.contentWidth, height: bounds.contentHeight };
}

/**
 * Fits the pannable area (or the whole sheet) into the frame at the highest
 * zoom up to bounds.maxZoom, and centres on it.
 */
export function fitAreaView(bounds: MapBounds): MapView {
  const { frameWidth, frameHeight, contentWidth, contentHeight } = bounds;
  if (
    !(frameWidth > 0) ||
    !(frameHeight > 0) ||
    !(contentWidth > 0) ||
    !(contentHeight > 0)
  ) {
    return MAP_VIEW_IDENTITY;
  }
  const area = contentArea(bounds);
  if (!(area.width > 0) || !(area.height > 0)) {
    return MAP_VIEW_IDENTITY;
  }
  const zoom = clamp(
    Math.min(frameWidth / area.width, frameHeight / area.height),
    MAP_ZOOM_MIN,
    zoomLimit(bounds),
  );
  return clampView(
    {
      zoom,
      x: -(area.x + area.width / 2 - contentWidth / 2) * zoom,
      y: -(area.y + area.height / 2 - contentHeight / 2) * zoom,
    },
    bounds,
  );
}

/**
 * Fits the map sheet into the frame while keeping its aspect ratio (contain).
 * One of the resulting dimensions equals the corresponding frame dimension.
 */
export function fitMap(
  contentWidth: number,
  contentHeight: number,
  frameWidth: number,
  frameHeight: number,
): MapFit {
  if (
    !(contentWidth > 0) ||
    !(contentHeight > 0) ||
    !(frameWidth > 0) ||
    !(frameHeight > 0)
  ) {
    return { width: 0, height: 0, scale: 0 };
  }
  const scale = Math.min(frameWidth / contentWidth, frameHeight / contentHeight);
  return {
    width: contentWidth * scale,
    height: contentHeight * scale,
    scale,
  };
}

/**
 * Clamps zoom and translation. A sheet (or the bounds.area rectangle) that is
 * smaller than the frame in a dimension stays centred there; a larger one
 * cannot be dragged past the frame edge. At zoom 1 on the full sheet the only
 * valid translation is (0, 0).
 */
export function clampView(view: MapView, bounds: MapBounds): MapView {
  const zoom = clamp(
    Number.isFinite(view.zoom) ? view.zoom : MAP_ZOOM_MIN,
    MAP_ZOOM_MIN,
    zoomLimit(bounds),
  );
  const { frameWidth, frameHeight, contentWidth, contentHeight } = bounds;
  if (
    !(frameWidth > 0) ||
    !(frameHeight > 0) ||
    !(contentWidth > 0) ||
    !(contentHeight > 0)
  ) {
    return { zoom, x: 0, y: 0 };
  }
  const explicitArea = validArea(bounds);
  if (!explicitArea) {
    // Whole sheet: keep the original formula bit-for-bit (tests compare exact values).
    const maxX = Math.max(0, (contentWidth * zoom - frameWidth) / 2);
    const maxY = Math.max(0, (contentHeight * zoom - frameHeight) / 2);
    const clampOffset = (value: number, max: number) => {
      const clamped = Number.isFinite(value) ? clamp(value, -max, max) : 0;
      return clamped === 0 ? 0 : clamped;
    };
    return { zoom, x: clampOffset(view.x, maxX), y: clampOffset(view.y, maxY) };
  }
  const area = explicitArea;
  const clampAxis = (
    value: number,
    frameSize: number,
    contentSize: number,
    areaStart: number,
    areaSize: number,
  ): number => {
    const viewSize = frameSize / zoom;
    let centerMin: number;
    let centerMax: number;
    if (areaSize > viewSize) {
      centerMin = areaStart + viewSize / 2;
      centerMax = areaStart + areaSize - viewSize / 2;
    } else {
      centerMin = areaStart + areaSize / 2;
      centerMax = centerMin;
    }
    const minOffset = (contentSize / 2 - centerMax) * zoom;
    const maxOffset = (contentSize / 2 - centerMin) * zoom;
    const raw = Number.isFinite(value)
      ? value
      : (contentSize / 2 - (areaStart + areaSize / 2)) * zoom;
    const clamped = clamp(raw, minOffset, maxOffset);
    return clamped === 0 ? 0 : clamped;
  };
  return {
    zoom,
    x: clampAxis(view.x, frameWidth, contentWidth, area.x, area.width),
    y: clampAxis(view.y, frameHeight, contentHeight, area.y, area.height),
  };
}

/** True when a frame-local point lies on the visible sheet at the current view. */
export function framePointOnSheet(
  px: number,
  py: number,
  view: MapView,
  bounds: MapBounds,
): boolean {
  const { frameWidth, frameHeight, contentWidth, contentHeight } = bounds;
  if (
    !(frameWidth > 0) ||
    !(frameHeight > 0) ||
    !(contentWidth > 0) ||
    !(contentHeight > 0) ||
    !(view.zoom > 0)
  ) {
    return false;
  }
  const halfWidth = (contentWidth * view.zoom) / 2;
  const halfHeight = (contentHeight * view.zoom) / 2;
  const centerX = frameWidth / 2 + view.x;
  const centerY = frameHeight / 2 + view.y;
  return (
    px >= centerX - halfWidth &&
    px <= centerX + halfWidth &&
    py >= centerY - halfHeight &&
    py <= centerY + halfHeight
  );
}

/**
 * Zooms by `factor` around a frame-local anchor point (px, py), keeping the
 * sheet point under the anchor fixed on screen whenever clamping allows.
 */
export function zoomAt(
  view: MapView,
  factor: number,
  px: number,
  py: number,
  bounds: MapBounds,
): MapView {
  const base = clampView(view, bounds);
  const zoom = clamp(base.zoom * factor, MAP_ZOOM_MIN, zoomLimit(bounds));
  if (zoom === base.zoom) {
    return base;
  }
  const { frameWidth, frameHeight, contentWidth, contentHeight } = bounds;
  if (
    !(frameWidth > 0) ||
    !(frameHeight > 0) ||
    !(contentWidth > 0) ||
    !(contentHeight > 0)
  ) {
    return { zoom, x: 0, y: 0 };
  }
  const contentX = contentWidth / 2 + (px - frameWidth / 2 - base.x) / base.zoom;
  const contentY = contentHeight / 2 + (py - frameHeight / 2 - base.y) / base.zoom;
  return clampView(
    {
      zoom,
      x: px - frameWidth / 2 - (contentX - contentWidth / 2) * zoom,
      y: py - frameHeight / 2 - (contentY - contentHeight / 2) * zoom,
    },
    bounds,
  );
}

/** Pans the already-clamped view by a frame-local delta. */
export function panBy(view: MapView, dx: number, dy: number, bounds: MapBounds): MapView {
  const base = clampView(view, bounds);
  return clampView({ zoom: base.zoom, x: base.x + dx, y: base.y + dy }, bounds);
}

/** Converts a wheel delta into a multiplicative zoom factor (clamped for runaway events). */
export function wheelZoomFactor(deltaY: number): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) {
    return 1;
  }
  return clamp(Math.exp(-deltaY * MAP_WHEEL_SENSITIVITY), 0.5, 2);
}

/** CSS transform string for the map sheet layer; it scales around its centre. */
export function mapTransform(view: MapView): string {
  return `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.zoom})`;
}

/**
 * Caption for the zoom reset button: percent up to 999%, then a compact
 * multiplier (`×10` … `×2048`) so the label still fits the 40 px button.
 */
export function formatZoomLabel(zoom: number): string {
  const value = Number.isFinite(zoom) && zoom > 0 ? zoom : MAP_ZOOM_MIN;
  const percent = Math.round(value * 100);
  return percent < 1000 ? `${percent}%` : `×${Math.round(value)}`;
}

/**
 * Frame offset that brings a map sheet point (contentX, contentY in unscaled
 * CSS pixels) into the middle of the frame at the current zoom.
 */
export function centerOnContent(
  view: MapView,
  contentX: number,
  contentY: number,
  bounds: MapBounds,
): MapView {
  if (
    !(bounds.frameWidth > 0) ||
    !(bounds.frameHeight > 0) ||
    !(bounds.contentWidth > 0) ||
    !(bounds.contentHeight > 0)
  ) {
    return clampView(view, bounds);
  }
  return clampView(
    {
      zoom: view.zoom,
      x: -(contentX - bounds.contentWidth / 2) * view.zoom,
      y: -(contentY - bounds.contentHeight / 2) * view.zoom,
    },
    bounds,
  );
}
