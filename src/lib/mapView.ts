/** Pan/zoom state of the atlas map, in CSS pixels relative to the unscaled map frame. */
export interface MapView {
  zoom: number;
  x: number;
  y: number;
}

export const MAP_ZOOM_MIN = 1;
export const MAP_ZOOM_MAX = 5;
export const MAP_ZOOM_STEP = 1.5;
export const MAP_WHEEL_SENSITIVITY = 0.0015;

export const MAP_VIEW_IDENTITY: MapView = { zoom: 1, x: 0, y: 0 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Clamps zoom and translation so the scaled map always covers the whole frame.
 * At zoom 1 the only valid translation is (0, 0).
 */
export function clampView(view: MapView, width: number, height: number): MapView {
  const zoom = clamp(view.zoom, MAP_ZOOM_MIN, MAP_ZOOM_MAX);
  if (!(width > 0) || !(height > 0)) {
    return { zoom, x: 0, y: 0 };
  }
  const minX = width - width * zoom;
  const minY = height - height * zoom;
  const x = Number.isFinite(view.x) ? clamp(view.x, minX, 0) : 0;
  const y = Number.isFinite(view.y) ? clamp(view.y, minY, 0) : 0;
  return { zoom, x, y };
}

/**
 * Zooms by `factor` around a frame-local anchor point (px, py), keeping the
 * map point under the anchor fixed on screen whenever clamping allows.
 */
export function zoomAt(
  view: MapView,
  factor: number,
  px: number,
  py: number,
  width: number,
  height: number,
): MapView {
  const base = clampView(view, width, height);
  const zoom = clamp(base.zoom * factor, MAP_ZOOM_MIN, MAP_ZOOM_MAX);
  if (zoom === base.zoom) {
    return base;
  }
  const contentX = (px - base.x) / base.zoom;
  const contentY = (py - base.y) / base.zoom;
  return clampView(
    { zoom, x: px - contentX * zoom, y: py - contentY * zoom },
    width,
    height,
  );
}

/** Pans the already-clamped view by a frame-local delta. */
export function panBy(
  view: MapView,
  dx: number,
  dy: number,
  width: number,
  height: number,
): MapView {
  const base = clampView(view, width, height);
  return clampView({ zoom: base.zoom, x: base.x + dx, y: base.y + dy }, width, height);
}

/** Converts a wheel delta into a multiplicative zoom factor (clamped for runaway events). */
export function wheelZoomFactor(deltaY: number): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) {
    return 1;
  }
  return clamp(Math.exp(-deltaY * MAP_WHEEL_SENSITIVITY), 0.5, 2);
}

/** CSS transform string for the map viewport layer. */
export function mapTransform(view: MapView): string {
  return `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.zoom})`;
}

/**
 * Frame-local center point that would bring a content point into the middle
 * of the frame at the current zoom (clamped so no blank margins appear).
 */
export function centerOnContent(
  view: MapView,
  contentX: number,
  contentY: number,
  width: number,
  height: number,
): MapView {
  if (width <= 0 || height <= 0) {
    return clampView(view, width, height);
  }
  return clampView(
    {
      zoom: view.zoom,
      x: width / 2 - contentX * view.zoom,
      y: height / 2 - contentY * view.zoom,
    },
    width,
    height,
  );
}
