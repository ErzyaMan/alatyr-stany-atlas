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

/** Frame and unscaled sheet sizes in CSS pixels. */
export interface MapBounds {
  frameWidth: number;
  frameHeight: number;
  contentWidth: number;
  contentHeight: number;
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
 * Clamps zoom and translation. A sheet that is smaller than the frame in a
 * dimension stays centred there; a larger sheet cannot be dragged past the
 * frame edge. At zoom 1 the only valid translation is (0, 0).
 */
export function clampView(view: MapView, bounds: MapBounds): MapView {
  const zoom = clamp(
    Number.isFinite(view.zoom) ? view.zoom : MAP_ZOOM_MIN,
    MAP_ZOOM_MIN,
    MAP_ZOOM_MAX,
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
  const maxX = Math.max(0, (contentWidth * zoom - frameWidth) / 2);
  const maxY = Math.max(0, (contentHeight * zoom - frameHeight) / 2);
  const clampOffset = (value: number, max: number) => {
    const clamped = Number.isFinite(value) ? clamp(value, -max, max) : 0;
    return clamped === 0 ? 0 : clamped;
  };
  return { zoom, x: clampOffset(view.x, maxX), y: clampOffset(view.y, maxY) };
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
  const zoom = clamp(base.zoom * factor, MAP_ZOOM_MIN, MAP_ZOOM_MAX);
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
