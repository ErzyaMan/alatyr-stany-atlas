import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type {
  StanyBoundary,
  StanyBortny,
  StanyData,
  StanyMark,
  StanyRegion,
  StanySettlement,
  StanyShared,
  StanyUyezd,
  StanyVillage,
} from '../types';
import { loadStanyData, loadStanyRegion } from '../lib/data';
import {
  TILE_SETTLE_MS,
  availableMapLayers,
  maxViewZoom,
  nextTileAttempt,
  regionToCanvas,
  tileAttemptUrl,
  visibleTiles,
  yandexMapsLink,
  type MapLayerId,
  type VisibleTile,
} from '../lib/mapLayers';
import {
  MAP_VIEW_IDENTITY,
  MAP_ZOOM_MAX,
  MAP_ZOOM_MIN,
  MAP_ZOOM_STEP,
  centerOnContent,
  clampView,
  fitAreaView,
  fitMap,
  formatZoomLabel,
  framePointOnSheet,
  mapTransform,
  panBy,
  wheelZoomFactor,
  zoomAt,
  type MapBounds,
  type MapView,
} from '../lib/mapView';
import {
  STANY_STATUS_LABELS,
  boundariesForRevision,
  bortnyeForRevision,
  groupBortnye,
  groupBoundaries,
  hasBoundaryGeometry,
  hasSharedGeometry,
  isPlaced,
  markerUnit,
  marksForRevision,
  mezhiiGeometryLabel,
  normalizeZoom,
  pickDefaultRevision,
  pickDefaultStan,
  placeVillageLabels,
  placedVillages,
  polygonToPath,
  polylineToPath,
  projectToCanvas,
  settlementIndex,
  settlementsById,
  sharedForRevision,
  sharedGroupTitle,
  stanLabelPoint,
  uyezdsForRevision,
  villageAnnotation,
  villagePagesLabel,
  type SettlementRecord,
} from '../lib/stanyMap';
import { StanyBoundaryCard } from './StanyBoundaryCard';
import { StanyBortnyCard } from './StanyBortnyCard';
import { StanyMarkCard } from './StanyMarkCard';
import { StanySettlementCard } from './StanySettlementCard';
import { StanySharedCard } from './StanySharedCard';
import { StanyUyezdCard } from './StanyUyezdCard';

interface MapPointer {
  x: number;
  y: number;
}

interface MapGesture {
  startView: MapView;
  startX: number;
  startY: number;
  startDistance: number | null;
  startMidX: number;
  startMidY: number;
  moved: boolean;
}

/** Selection shared by the map/list: settlement card, active part and highlighted record. */
interface StanySelection {
  /** null — a lone lost record (legacy card). */
  settlementId: string | null;
  /** Part id; null — «Всё село» or a plain settlement. */
  part: string | null;
  /** Key of the highlighted record in the current revision (`stan:index`). */
  villageKey: string | null;
}

/** Village label size and dot geometry in CSS pixels at any map scale. */
const LABEL_FONT_PX = 11.5;
const DOT_RADIUS_PX = 3.8;
const DOT_RADIUS_SELECTED_PX = 5.2;
/** Invisible click target around a map dot, in CSS pixels. */
const DOT_HIT_RADIUS_PX = 11;
/** Diamond half-diagonal of a village mark, in CSS pixels. */
const MARK_RADIUS_PX = 6.2;
/** Gap between a mark diamond and its label, in CSS pixels. */
const MARK_LABEL_OFFSET_PX = 10;
const HALO_RADIUS_PX = 11.5;
/** The saved OSM backdrop and live tiles are faded a little so the stan fills stay readable. */
const BACKDROP_OPACITY = 0.72;
/** OSM copyright page, required in the attribution of the fallback snapshot. */
const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';
/** Yandex Maps home page, the required target of the Yandex logo link. */
const YANDEX_MAPS_HOME_URL = 'https://yandex.ru/maps/';

interface StanLabel {
  id: string;
  name: string;
  color: string;
  left: number;
  top: number;
}

function SectionHead() {
  return (
    <header className="stany-head">
      <p className="stany-kicker">Атлас</p>
      <h1 className="stany-title">Станы Алатырского уезда</h1>
      <p className="stany-subtitle">По писцовым и переписным книгам 1624–1762 гг.</p>
    </header>
  );
}

/**
 * «Станы»: full-screen interactive map of the Alatyr uyezd stans for the XVII c.
 * books and the 1st–3rd revisions, styled after Yandex Maps. The map fills the
 * screen; the 9:11 sheet is contain-fitted so every stan is visible at once and
 * is zoomed/panned under floating panels. The base layer is picked in the
 * «Слои» popover: live OSM, topo, satellite and (with an API key) Yandex tiles;
 * the saved OSM snapshot stays underneath as the offline fallback.
 */
export function StanySection() {
  const [data, setData] = useState<StanyData | null>(null);
  const [region, setRegion] = useState<StanyRegion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [stanId, setStanId] = useState<string | null>(null);
  const [selection, setSelection] = useState<StanySelection | null>(null);
  const [showBoundaries, setShowBoundaries] = useState(true);
  const [selectedBoundaryId, setSelectedBoundaryId] = useState<string | null>(null);
  const [showUyezd, setShowUyezd] = useState(true);
  const [selectedUyezdId, setSelectedUyezdId] = useState<string | null>(null);
  const [showBortnye, setShowBortnye] = useState(true);
  const [selectedBortnyId, setSelectedBortnyId] = useState<string | null>(null);
  const [showShared, setShowShared] = useState(true);
  const [selectedSharedId, setSelectedSharedId] = useState<string | null>(null);
  const [showMarks, setShowMarks] = useState(true);
  const [selectedMarkId, setSelectedMarkId] = useState<string | null>(null);
  const [mapNode, setMapNode] = useState<HTMLDivElement | null>(null);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [pageZoom, setPageZoom] = useState(1);
  const [pixelRatio, setPixelRatio] = useState(1);
  const [view, setView] = useState<MapView>(MAP_VIEW_IDENTITY);
  const [panning, setPanning] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const layers = useMemo(
    () => availableMapLayers(import.meta.env.VITE_YANDEX_MAPS_API_KEY, import.meta.env.BASE_URL),
    [],
  );
  const [layerId, setLayerId] = useState<MapLayerId>('osm');
  const activeLayer = layers.find((layer) => layer.id === layerId) ?? layers[0];
  const ownTilesActive = activeLayer.id === 'mende' || activeLayer.id === 'pgm';
  const [failedTiles, setFailedTiles] = useState<ReadonlySet<string>>(() => new Set());
  const [tileAttempts, setTileAttempts] = useState<Readonly<Record<string, number>>>({});
  const [tiles, setTiles] = useState<VisibleTile[]>([]);
  const retryTimersRef = useRef<Map<string, number>>(new Map());
  const tilesLayerRef = useRef<MapLayerId | null>(null);
  const fittedRef = useRef(false);
  const viewRef = useRef<MapView>(MAP_VIEW_IDENTITY);
  const pointersRef = useRef<Map<number, MapPointer>>(new Map());
  const gestureRef = useRef<MapGesture | null>(null);
  const suppressClickRef = useRef(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const panelRef = useRef<HTMLElement | null>(null);
  const layersRef = useRef<HTMLDivElement | null>(null);
  viewRef.current = view;

  useEffect(() => {
    const timers = retryTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadStanyData(), loadStanyRegion()])
      .then(([loaded, loadedRegion]) => {
        if (!cancelled) {
          setData(loaded);
          setRegion(loadedRegion);
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : String(reason));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (mapNode === null) {
      return undefined;
    }
    const update = () => {
      const width = mapNode.clientWidth;
      const height = mapNode.clientHeight;
      setFrame((previous) =>
        previous.width === width && previous.height === height ? previous : { width, height },
      );
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(mapNode);
    return () => observer.disconnect();
  }, [mapNode]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) {
      return undefined;
    }
    const update = () => setPageZoom(normalizeZoom(vv.scale));
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);

  // Recalibrate tile sharpness when the window moves to a screen with another DPR
  // or the browser zoom changes (both resize and resolution media queries can fire).
  useEffect(() => {
    let cancelled = false;
    let media: MediaQueryList | null = null;
    const onChange = () => update();
    const update = () => {
      if (cancelled) {
        return;
      }
      const ratio = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
      setPixelRatio((previous) => (previous === ratio ? previous : ratio));
      if (media !== null) {
        media.removeEventListener('change', onChange);
      }
      media = window.matchMedia(`(resolution: ${ratio}dppx)`);
      media.addEventListener('change', onChange);
    };
    update();
    window.addEventListener('resize', update);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', update);
      if (media !== null) {
        media.removeEventListener('change', onChange);
      }
    };
  }, []);

  // Close the «Слои» popover on an outside press or Escape.
  useEffect(() => {
    if (!layersOpen) {
      return undefined;
    }
    const onPointerDown = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && layersRef.current?.contains(target)) {
        return;
      }
      setLayersOpen(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLayersOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [layersOpen]);

  // The expanded list of mezhii sits above the panel, so a freshly opened
  // boundary card would otherwise be pushed below the visible scroll area.
  useEffect(() => {
    if (selectedBoundaryId === null) {
      return;
    }
    const card = document.querySelector('.stany-boundary-card');
    if (card instanceof HTMLElement) {
      card.scrollIntoView({ block: 'start' });
    }
  }, [selectedBoundaryId]);

  // The expanded bortnye list sits above the panel, so scroll the freshly
  // opened bortnye card into view the same way as a boundary card.
  useEffect(() => {
    if (selectedBortnyId === null) {
      return;
    }
    const card = document.querySelector('.stany-bortny-card');
    if (card instanceof HTMLElement) {
      card.scrollIntoView({ block: 'start' });
    }
  }, [selectedBortnyId]);

  // The shared uhozhya list sits above the panel as well, so scroll its card
  // into view the same way as a boundary, bortnye or mark card.
  useEffect(() => {
    if (selectedSharedId === null) {
      return;
    }
    const card = document.querySelector('.stany-shared-card');
    if (card instanceof HTMLElement) {
      card.scrollIntoView({ block: 'start' });
    }
  }, [selectedSharedId]);

  // The marks list also sits above the panel, so scroll the freshly opened mark
  // card into view the same way as a boundary or bortnye card.
  useEffect(() => {
    if (selectedMarkId === null) {
      return;
    }
    const card = document.querySelector('.stany-mark-card');
    if (card instanceof HTMLElement) {
      card.scrollIntoView({ block: 'start' });
    }
  }, [selectedMarkId]);

  const revision = useMemo(
    () => (data ? data.revisions.find((r) => r.year === year) ?? pickDefaultRevision(data) : null),
    [data, year],
  );
  const stan = useMemo(
    () => (revision ? revision.stany.find((s) => s.id === stanId) ?? pickDefaultStan(revision) : null),
    [revision, stanId],
  );
  const settlementById = useMemo(
    () => (data === null ? new Map<string, StanySettlement>() : settlementsById(data)),
    [data],
  );
  const recordsBySettlement = useMemo(
    () => (data === null ? new Map<string, SettlementRecord[]>() : settlementIndex(data)),
    [data],
  );
  const backdrop = data?.backdrop ?? null;
  const fit = useMemo(
    () =>
      backdrop === null
        ? { width: 0, height: 0, scale: 0 }
        : fitMap(backdrop.width, backdrop.height, frame.width, frame.height),
    [backdrop, frame],
  );
  const regionCanvas = useMemo(
    () => (region === null || backdrop === null ? null : regionToCanvas(region, backdrop)),
    [region, backdrop],
  );
  const bounds = useMemo<MapBounds>(() => {
    const next: MapBounds = {
      frameWidth: frame.width,
      frameHeight: frame.height,
      contentWidth: fit.width,
      contentHeight: fit.height,
      maxZoom:
        backdrop === null
          ? MAP_ZOOM_MAX
          : maxViewZoom(backdrop, activeLayer, fit.width, pageZoom, pixelRatio),
    };
    if (backdrop !== null && regionCanvas !== null && fit.width > 0) {
      next.area = {
        x: (regionCanvas.xMin / backdrop.width) * fit.width,
        y: (regionCanvas.yMin / backdrop.height) * fit.height,
        width: ((regionCanvas.xMax - regionCanvas.xMin) / backdrop.width) * fit.width,
        height: ((regionCanvas.yMax - regionCanvas.yMin) / backdrop.height) * fit.height,
      };
    }
    return next;
  }, [frame, fit, backdrop, activeLayer, pageZoom, pixelRatio, regionCanvas]);
  const basemapClip = useMemo(
    () =>
      regionCanvas === null || backdrop === null
        ? undefined
        : `polygon(${regionCanvas.ring
            .map(
              ([x, y]) =>
                `${((x / backdrop.width) * 100).toFixed(3)}% ${((y / backdrop.height) * 100).toFixed(3)}%`,
            )
            .join(', ')})`,
    [regionCanvas, backdrop],
  );
  // Canvas units per CSS pixel: keeps SVG markers, labels and hit targets at a
  // constant on-screen size while the sheet zooms (and counter-scales the
  // browser pinch-zoom as well).
  const mapZoom = pageZoom * view.zoom;
  const unit = backdrop !== null && fit.width > 0 ? markerUnit(backdrop.width, fit.width, mapZoom) : 1.5;

  useEffect(() => {
    if (!(bounds.contentWidth > 0) || !(bounds.contentHeight > 0)) {
      return;
    }
    // The first valid view fits the atlas region; later bound changes (layer,
    // DPR, page zoom, frame size) re-clamp the current view.
    // The first valid view fits the atlas region; later bound changes (layer,
    // DPR, page zoom, frame size) re-clamp the current view. Capture the flag
    // before scheduling: React may invoke the functional updater later, when
    // fittedRef has already been set.
    const firstFit = !fittedRef.current;
    fittedRef.current = true;
    setView((previous) => (firstFit ? fitAreaView(bounds) : clampView(previous, bounds)));
  }, [bounds]);

  useEffect(() => {
    if (mapNode === null) {
      return undefined;
    }
    const onWheel = (event: WheelEvent) => {
      const rect = mapNode.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      // The map owns the wheel gesture, so the page does not scroll underneath
      // while the visitor is zooming the atlas.
      event.preventDefault();
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      const factor = wheelZoomFactor(delta);
      if (factor === 1) {
        return;
      }
      const localX = event.clientX - rect.left;
      const localY = event.clientY - rect.top;
      const onSheet = framePointOnSheet(localX, localY, viewRef.current, bounds);
      const px = onSheet ? localX : rect.width / 2;
      const py = onSheet ? localY : rect.height / 2;
      setView((previous) => zoomAt(previous, factor, px, py, bounds));
    };
    mapNode.addEventListener('wheel', onWheel, { passive: false });
    return () => mapNode.removeEventListener('wheel', onWheel);
  }, [mapNode, bounds]);

  const selectRevision = (nextYear: number) => {
    setYear(nextYear);
    setStanId(null);
    setSelection(null);
    setSelectedBoundaryId(null);
    setSelectedUyezdId(null);
    setSelectedBortnyId(null);
    setSelectedSharedId(null);
    setSelectedMarkId(null);
    if (panelRef.current !== null) {
      panelRef.current.scrollTop = 0;
    }
  };

  const selectStan = (nextStanId: string) => {
    setStanId(nextStanId);
    setSelection(null);
    setSelectedBoundaryId(null);
    setSelectedUyezdId(null);
    setSelectedBortnyId(null);
    setSelectedSharedId(null);
    setSelectedMarkId(null);
    setSheetOpen(true);
    if (panelRef.current !== null) {
      panelRef.current.scrollTop = 0;
    }
  };

  const selectVillage = (nextStanId: string, key: string) => {
    setSelectedBoundaryId(null);
    setSelectedUyezdId(null);
    setSelectedBortnyId(null);
    setSelectedSharedId(null);
    setSelectedMarkId(null);
    setSheetOpen(true);
    if (revision === null) {
      return;
    }
    const nextStan = revision.stany.find((s) => s.id === nextStanId) ?? null;
    const prefix = `${nextStanId}:`;
    const index = key.startsWith(prefix) ? Number(key.slice(prefix.length)) : Number.NaN;
    const village =
      nextStan !== null && Number.isInteger(index) ? nextStan.villages[index] ?? null : null;
    if (nextStanId !== stan?.id) {
      setStanId(nextStanId);
      if (panelRef.current !== null) {
        panelRef.current.scrollTop = 0;
      }
    }
    setSelection(
      village === null
        ? null
        : { settlementId: village.settlement, part: village.part, villageKey: key },
    );
  };

  const selectPart = (settlement: StanySettlement, partId: string | null) => {
    setSelectedBoundaryId(null);
    setSelectedUyezdId(null);
    setSelectedBortnyId(null);
    setSelectedSharedId(null);
    setSelectedMarkId(null);
    setSheetOpen(true);
    if (partId === null) {
      setSelection({ settlementId: settlement.id, part: null, villageKey: null });
      return;
    }
    const targetStan = revision?.stany.find((s) => s.id === settlement.stan) ?? null;
    const index =
      targetStan === null
        ? -1
        : targetStan.villages.findIndex(
            (village) => village.settlement === settlement.id && village.part === partId,
          );
    const villageKey = index >= 0 ? `${settlement.stan}:${index}` : null;
    setSelection({ settlementId: settlement.id, part: partId, villageKey });
  };

  const openRecord = (record: SettlementRecord) => {
    setSelectedBoundaryId(null);
    setSelectedUyezdId(null);
    setSelectedBortnyId(null);
    setSelectedSharedId(null);
    setSelectedMarkId(null);
    setSheetOpen(true);
    setYear(record.year);
    setStanId(record.stanId);
    setSelection({
      settlementId: record.village.settlement,
      part: record.village.part,
      villageKey: record.key,
    });
  };

  const selectBoundary = (boundary: StanyBoundary) => {
    setSelection(null);
    setSelectedBoundaryId(boundary.id);
    setSelectedUyezdId(null);
    setSelectedBortnyId(null);
    setSelectedSharedId(null);
    setSelectedMarkId(null);
    setSheetOpen(true);
    if (panelRef.current !== null) {
      panelRef.current.scrollTop = 0;
    }
  };

  const toggleBoundaries = () => {
    setSelectedSharedId(null);
    if (showBoundaries) {
      setSelectedBoundaryId(null);
    }
    setShowBoundaries((visible) => !visible);
  };

  const selectUyezd = (uyezd: StanyUyezd) => {
    setSelection(null);
    setSelectedBoundaryId(null);
    setSelectedBortnyId(null);
    setSelectedSharedId(null);
    setSelectedMarkId(null);
    setSelectedUyezdId(uyezd.id);
    setSheetOpen(true);
    if (panelRef.current !== null) {
      panelRef.current.scrollTop = 0;
    }
  };

  const toggleUyezd = () => {
    setSelectedSharedId(null);
    if (showUyezd) {
      setSelectedUyezdId(null);
    }
    setShowUyezd((visible) => !visible);
  };

  const selectBortny = (record: StanyBortny) => {
    setSelection(null);
    setSelectedBoundaryId(null);
    setSelectedUyezdId(null);
    setSelectedSharedId(null);
    setSelectedMarkId(null);
    setSelectedBortnyId(record.id);
    setSheetOpen(true);
    if (panelRef.current !== null) {
      panelRef.current.scrollTop = 0;
    }
  };

  const toggleBortnye = () => {
    setSelectedSharedId(null);
    if (showBortnye) {
      setSelectedBortnyId(null);
    }
    setShowBortnye((visible) => !visible);
  };

  const selectShared = (record: StanyShared) => {
    setSelection(null);
    setSelectedBoundaryId(null);
    setSelectedUyezdId(null);
    setSelectedBortnyId(null);
    setSelectedMarkId(null);
    setSelectedSharedId(record.id);
    setSheetOpen(true);
    if (panelRef.current !== null) {
      panelRef.current.scrollTop = 0;
    }
  };

  const toggleShared = () => {
    if (showShared) {
      setSelectedSharedId(null);
    }
    setShowShared((visible) => !visible);
  };

  const selectMark = (mark: StanyMark) => {
    setSelection(null);
    setSelectedBoundaryId(null);
    setSelectedUyezdId(null);
    setSelectedBortnyId(null);
    setSelectedSharedId(null);
    setSelectedMarkId(mark.id);
    setSheetOpen(true);
    if (panelRef.current !== null) {
      panelRef.current.scrollTop = 0;
    }
  };

  const toggleMarks = () => {
    setSelectedSharedId(null);
    if (showMarks) {
      setSelectedMarkId(null);
    }
    setShowMarks((visible) => !visible);
  };

  const mapFrame = () => (mapNode === null ? null : mapNode.getBoundingClientRect());

  const zoomMapBy = (factor: number) => {
    if (!(bounds.frameWidth > 0) || !(bounds.frameHeight > 0)) {
      return;
    }
    setView((previous) =>
      zoomAt(previous, factor, bounds.frameWidth / 2, bounds.frameHeight / 2, bounds),
    );
  };

  const resetMapView = () => setView(fitAreaView(bounds));

  const clearTileRetries = () => {
    for (const timer of retryTimersRef.current.values()) {
      window.clearTimeout(timer);
    }
    retryTimersRef.current.clear();
  };

  const chooseLayer = (nextId: MapLayerId) => {
    setLayersOpen(false);
    if (nextId === layerId) {
      return;
    }
    clearTileRetries();
    setLayerId(nextId);
    setFailedTiles(new Set());
    setTileAttempts({});
  };

  // A failed tile gets a few delayed retries (a burst can hit the provider's
  // rate limit, e.g. HTTP 429 from the free Yandex Tiles API) before the key
  // is marked failed and the saved OSM snapshot is declared the fallback.
  // A layer with a fallback format (Mende, PGM: AVIF → WebP) switches to it
  // immediately and only then backs off.
  const onTileError = (key: string, attempt: number, hasFallback: boolean) => {
    if (retryTimersRef.current.has(key)) {
      return;
    }
    const next = nextTileAttempt(attempt, hasFallback);
    if (next !== null) {
      const advance = () => {
        retryTimersRef.current.delete(key);
        setTileAttempts((previous) => ({
          ...previous,
          [key]: Math.max(previous[key] ?? 0, next.attempt),
        }));
      };
      if (next.delay <= 0) {
        advance();
      } else {
        retryTimersRef.current.set(key, window.setTimeout(advance, next.delay));
      }
      return;
    }
    setFailedTiles((previous) => {
      if (previous.has(key)) {
        return previous;
      }
      const next = new Set(previous);
      next.add(key);
      return next;
    });
  };

  const revealVillageOnMap = (village: StanyVillage) => {
    if (backdrop === null || !isPlaced(village)) {
      return;
    }
    const rect = mapFrame();
    const current = viewRef.current;
    if (
      rect === null ||
      rect.width <= 0 ||
      rect.height <= 0 ||
      current.zoom <= 1 ||
      !(bounds.contentWidth > 0) ||
      !(bounds.contentHeight > 0)
    ) {
      return;
    }
    const point = projectToCanvas(village.lon as number, village.lat as number, backdrop);
    const sheetX = (point.x / backdrop.width) * bounds.contentWidth;
    const sheetY = (point.y / backdrop.height) * bounds.contentHeight;
    const screenX =
      rect.width / 2 + current.x + (sheetX - bounds.contentWidth / 2) * current.zoom;
    const screenY =
      rect.height / 2 + current.y + (sheetY - bounds.contentHeight / 2) * current.zoom;
    const margin = 32;
    if (
      screenX < margin ||
      screenX > rect.width - margin ||
      screenY < margin ||
      screenY > rect.height - margin
    ) {
      setView(centerOnContent(current, sheetX, sheetY, bounds));
    }
  };

  const onMapPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    // A fresh gesture clears any drag/pinch click suppression left by the previous gesture.
    suppressClickRef.current = false;
    const rect = mapFrame();
    if (rect === null || rect.width <= 0 || rect.height <= 0) {
      return;
    }
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = Array.from(pointersRef.current.values());
    if (points.length === 1) {
      gestureRef.current = {
        startView: viewRef.current,
        startX: points[0].x,
        startY: points[0].y,
        startDistance: null,
        startMidX: points[0].x,
        startMidY: points[0].y,
        moved: false,
      };
    } else if (points.length === 2) {
      const [a, b] = points;
      gestureRef.current = {
        startView: viewRef.current,
        startX: a.x,
        startY: a.y,
        startDistance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        startMidX: (a.x + b.x) / 2,
        startMidY: (a.y + b.y) / 2,
        moved: false,
      };
    }
    setPanning(true);
  };

  const onMapPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) {
      return;
    }
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const gesture = gestureRef.current;
    const rect = mapFrame();
    if (gesture === null || rect === null) {
      return;
    }
    // Capture only once the gesture is clearly a drag/pinch. Capturing on
    // pointerdown would retarget plain clicks away from dots and contours.
    const capturePointers = () => {
      const node = event.currentTarget;
      for (const id of pointersRef.current.keys()) {
        if (node.hasPointerCapture(id)) {
          continue;
        }
        try {
          node.setPointerCapture(id);
        } catch {
          // Synthetic pointers may not support capture; dragging still works inside the map.
        }
      }
    };
    const points = Array.from(pointersRef.current.values());
    if (points.length >= 2 && gesture.startDistance !== null) {
      const [a, b] = points;
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      if (
        Math.abs(midX - gesture.startMidX) > 2 ||
        Math.abs(midY - gesture.startMidY) > 2 ||
        Math.abs(distance - gesture.startDistance) > 2
      ) {
        gesture.moved = true;
      }
      if (gesture.moved) {
        capturePointers();
      }
      const zoom = Math.min(
        bounds.maxZoom ?? MAP_ZOOM_MAX,
        Math.max(MAP_ZOOM_MIN, gesture.startView.zoom * (distance / gesture.startDistance)),
      );
      const halfW = bounds.contentWidth / 2;
      const halfH = bounds.contentHeight / 2;
      const startLocalX = gesture.startMidX - rect.left;
      const startLocalY = gesture.startMidY - rect.top;
      const contentX =
        halfW + (startLocalX - bounds.frameWidth / 2 - gesture.startView.x) / gesture.startView.zoom;
      const contentY =
        halfH + (startLocalY - bounds.frameHeight / 2 - gesture.startView.y) / gesture.startView.zoom;
      setView(
        clampView(
          {
            zoom,
            x: midX - rect.left - bounds.frameWidth / 2 - (contentX - halfW) * zoom,
            y: midY - rect.top - bounds.frameHeight / 2 - (contentY - halfH) * zoom,
          },
          bounds,
        ),
      );
      return;
    }
    if (points.length === 1) {
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      if (Math.hypot(dx, dy) > 4) {
        gesture.moved = true;
      }
      if (gesture.moved) {
        capturePointers();
        setView(panBy(gesture.startView, dx, dy, bounds));
      }
    }
  };

  const onMapPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) {
      return;
    }
    pointersRef.current.delete(event.pointerId);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Already released by the browser.
    }
    const gesture = gestureRef.current;
    if (gesture !== null && gesture.moved) {
      suppressClickRef.current = true;
    }
    const points = Array.from(pointersRef.current.values());
    if (points.length === 0) {
      gestureRef.current = null;
      setPanning(false);
    } else if (points.length === 1) {
      gestureRef.current = {
        startView: viewRef.current,
        startX: points[0].x,
        startY: points[0].y,
        startDistance: null,
        startMidX: points[0].x,
        startMidY: points[0].y,
        moved: false,
      };
    }
  };

  const onMapClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const onMapDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest(
        '.stany-dot-group, .stany-boundary-group, .stany-uyezd-group, .stany-shared-group, .stany-mark-group',
      ) !== null
    ) {
      return;
    }
    const rect = mapFrame();
    if (rect === null || rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const localX = event.clientX - rect.left;
    const localY = event.clientY - rect.top;
    const onSheet = framePointOnSheet(localX, localY, viewRef.current, bounds);
    const px = onSheet ? localX : rect.width / 2;
    const py = onSheet ? localY : rect.height / 2;
    setView((previous) => zoomAt(previous, MAP_ZOOM_STEP, px, py, bounds));
  };

  const onMapKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) {
      return;
    }
    if (!(bounds.frameWidth > 0) || !(bounds.frameHeight > 0)) {
      return;
    }
    const step = 48;
    const centerX = bounds.frameWidth / 2;
    const centerY = bounds.frameHeight / 2;
    let handled = true;
    if (event.key === '+' || event.key === '=') {
      setView((previous) => zoomAt(previous, MAP_ZOOM_STEP, centerX, centerY, bounds));
    } else if (event.key === '-' || event.key === '_') {
      setView((previous) => zoomAt(previous, 1 / MAP_ZOOM_STEP, centerX, centerY, bounds));
    } else if (event.key === '0') {
      resetMapView();
    } else if (event.key === 'ArrowLeft') {
      setView((previous) => panBy(previous, step, 0, bounds));
    } else if (event.key === 'ArrowRight') {
      setView((previous) => panBy(previous, -step, 0, bounds));
    } else if (event.key === 'ArrowUp') {
      setView((previous) => panBy(previous, 0, step, bounds));
    } else if (event.key === 'ArrowDown') {
      setView((previous) => panBy(previous, 0, -step, bounds));
    } else {
      handled = false;
    }
    if (handled) {
      event.preventDefault();
    }
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!data) {
      return;
    }
    const count = data.revisions.length;
    let nextIndex = index;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % count;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + count) % count;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = count - 1;
    } else {
      return;
    }
    event.preventDefault();
    const next = data.revisions[nextIndex];
    selectRevision(next.year);
    tabRefs.current[nextIndex]?.focus();
  };

  // Only tiles that intersect the visible part of the sheet are requested. The
  // tile zoom follows the on-screen sheet width, view zoom, browser pinch zoom
  // and DPR, so labels stay crisp instead of being upscaled from z11. View
  // changes settle for TILE_SETTLE_MS first, so rapid clicks, wheel steps and
  // drags skip intermediate tile zooms instead of requesting every level; the
  // first view and a layer switch load tiles right away.
  useEffect(() => {
    if (
      backdrop === null ||
      !(bounds.frameWidth > 0) ||
      !(bounds.frameHeight > 0) ||
      !(bounds.contentWidth > 0) ||
      !(bounds.contentHeight > 0)
    ) {
      setTiles([]);
      return undefined;
    }
    const compute = () => {
      setTiles(
        visibleTiles({
          backdrop,
          layer: activeLayer,
          frameWidth: bounds.frameWidth,
          frameHeight: bounds.frameHeight,
          sheetWidth: bounds.contentWidth,
          sheetHeight: bounds.contentHeight,
          zoom: view.zoom,
          offsetX: view.x,
          offsetY: view.y,
          pageZoom,
          pixelRatio,
          ...(regionCanvas ? { region: regionCanvas } : {}),
        }),
      );
    };
    if (tilesLayerRef.current !== activeLayer.id) {
      tilesLayerRef.current = activeLayer.id;
      compute();
      return undefined;
    }
    const timer = window.setTimeout(compute, TILE_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [backdrop, activeLayer, bounds, regionCanvas, view.zoom, view.x, view.y, pageZoom, pixelRatio]);

  const placed = useMemo(() => {
    if (!stan || !backdrop) {
      return [];
    }
    return stan.villages
      .map((village, index) => ({ village, index }))
      .filter(({ village }) => isPlaced(village))
      .map(({ village, index }) => {
        const point = projectToCanvas(village.lon as number, village.lat as number, backdrop);
        return { village, index, key: `${stan.id}:${index}`, x: point.x, y: point.y };
      });
  }, [stan, backdrop]);

  const labels = useMemo(() => {
    if (!backdrop) {
      return {};
    }
    return placeVillageLabels(
      placed.map(({ key, x, y, village }) => ({ key, x, y, text: village.name })),
      backdrop.width,
      backdrop.height,
      unit,
      LABEL_FONT_PX,
    );
  }, [placed, backdrop, unit]);

  const stanLabels = useMemo<StanLabel[]>(() => {
    if (!backdrop || !revision) {
      return [];
    }
    const result: StanLabel[] = [];
    for (const item of revision.stany) {
      const point = stanLabelPoint(item, backdrop);
      if (point === null) {
        continue;
      }
      result.push({
        id: item.id,
        name: item.name.replace(/ стан$/u, ''),
        color: item.color,
        left: (point.x / backdrop.width) * 100,
        top: (point.y / backdrop.height) * 100,
      });
    }
    return result;
  }, [revision, backdrop]);

  const activeKey = selection?.villageKey ?? null;
  const activeItem = activeKey === null ? null : placed.find((item) => item.key === activeKey) ?? null;
  const activeEntry = useMemo<StanyVillage | null>(() => {
    if (stan === null || activeKey === null) {
      return null;
    }
    const prefix = `${stan.id}:`;
    if (!activeKey.startsWith(prefix)) {
      return null;
    }
    const index = Number(activeKey.slice(prefix.length));
    return Number.isInteger(index) ? stan.villages[index] ?? null : null;
  }, [stan, activeKey]);
  const activeSettlement: StanySettlement | null = selection?.settlementId
    ? settlementById.get(selection.settlementId) ?? null
    : null;

  if (error !== null) {
    return (
      <section className="app-section stany-section" aria-label="Станы">
        <div className="stany-inner stany-inner--state">
          <SectionHead />
          <p role="alert" className="stany-message stany-message--error">
            Не удалось загрузить карту станов: {error}
          </p>
        </div>
      </section>
    );
  }

  if (data === null || revision === null || stan === null || backdrop === null) {
    return (
      <section className="app-section stany-section" aria-label="Станы">
        <div className="stany-inner stany-inner--state">
          <SectionHead />
          <p role="status" className="stany-message">
            Загрузка карты…
          </p>
        </div>
      </section>
    );
  }

  const w = backdrop.width;
  const h = backdrop.height;
  const placedTotal = placedVillages(stan).length;
  const total = stan.villages.length;
  const baseUrl = import.meta.env.BASE_URL;
  const boundaries = boundariesForRevision(data.boundaries, revision.id);
  const boundaryGroups = groupBoundaries(boundaries);
  const visibleBoundaries = revision.id === 'r1624' && showBoundaries ? boundaries : [];
  const drawnBoundaries = visibleBoundaries.filter(hasBoundaryGeometry);
  const selectedBoundary =
    visibleBoundaries.find((boundary) => boundary.id === selectedBoundaryId) ?? null;
  const uyezds = uyezdsForRevision(data.uyezds, revision.id);
  const visibleUyezds = revision.id === 'r1624' && showUyezd ? uyezds : [];
  const selectedUyezd = visibleUyezds.find((uyezd) => uyezd.id === selectedUyezdId) ?? null;
  const bortnye = bortnyeForRevision(data.bortnye, revision.id);
  const bortnyeGroups = groupBortnye(bortnye);
  const visibleBortnye = revision.id === 'r1624' && showBortnye ? bortnye : [];
  const selectedBortny =
    visibleBortnye.find((record) => record.id === selectedBortnyId) ?? null;
  const shared = sharedForRevision(data.shared, revision.id);
  const visibleShared = revision.id === 'r1624' && showShared ? shared : [];
  const drawnShared = visibleShared.filter(hasSharedGeometry);
  const selectedShared =
    visibleShared.find((record) => record.id === selectedSharedId) ?? null;
  const marks = marksForRevision(data.marks, revision.id);
  const visibleMarks = revision.id === 'r1624' && showMarks ? marks : [];
  const selectedMark = visibleMarks.find((mark) => mark.id === selectedMarkId) ?? null;
  const zoomLabel = formatZoomLabel(view.zoom);
  const failedVisible = tiles.reduce(
    (count, tile) => count + (failedTiles.has(tile.key) ? 1 : 0),
    0,
  );
  const allTilesFailed = tiles.length > 0 && failedVisible === tiles.length;
  // Before measurement or when the tile server is unreachable, the saved OSM
  // snapshot is what the visitor actually sees.
  const fallbackVisible = tiles.length === 0 || allTilesFailed;
  const yandexHref =
    activeLayer.yandex === true && !fallbackVisible
      ? yandexMapsLink(
          backdrop,
          activeLayer,
          fit.width,
          fit.height,
          view,
          pageZoom,
          pixelRatio,
        )
      : null;
  const attributionHref = fallbackVisible ? OSM_COPYRIGHT_URL : activeLayer.attributionUrl;
  // Basemap layers with own tiles (Mende, PGM) already credit OpenStreetMap
  // (OSM stays visible under the transparent parts), so a partial tile failure
  // must not repeat the credit.
  const attributionText = fallbackVisible
    ? backdrop.attribution
    : ownTilesActive || failedVisible === 0
      ? activeLayer.attribution
      : `${activeLayer.attribution} · ${backdrop.attribution}`;

  // In dense clusters the invisible hit circles overlap, so the topmost SVG
  // element is not always the dot the visitor aimed at. Pick the nearest dot.
  const villageAt = (clientX: number, clientY: number, svg: SVGSVGElement | null) => {
    if (svg === null) {
      return null;
    }
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }
    const x = ((clientX - rect.left) / rect.width) * backdrop.width;
    const y = ((clientY - rect.top) / rect.height) * backdrop.height;
    const limitSq = DOT_HIT_RADIUS_PX * unit * (DOT_HIT_RADIUS_PX * unit);
    let bestDist = limitSq;
    let best: { stanId: string; key: string } | null = null;
    for (const item of revision.stany) {
      for (let index = 0; index < item.villages.length; index += 1) {
        const village = item.villages[index];
        if (!isPlaced(village)) {
          continue;
        }
        const point = projectToCanvas(village.lon as number, village.lat as number, backdrop);
        const dx = point.x - x;
        const dy = point.y - y;
        const dist = dx * dx + dy * dy;
        // `<=` lets the later DOM element (the visually topmost dot) win exact
        // coordinate ties, e.g. when two villages share one point.
        if (dist <= bestDist) {
          bestDist = dist;
          best = { stanId: item.id, key: `${item.id}:${index}` };
        }
      }
    }
    return best;
  };

  return (
    <section className="app-section stany-section" aria-label="Станы">
      <div className="stany-inner">
        <div className={`stany-layout${yandexHref !== null ? ' has-yandex' : ''}`}>
          <div className="stany-map-card">
            <div className={`stany-map-wrap${yandexHref !== null ? ' has-yandex' : ''}`}>
              <div
                className={`stany-map${view.zoom > 1 ? ' is-zoomed' : ''}${panning ? ' is-panning' : ''}`}
                ref={setMapNode}
                style={{ '--stany-inv-zoom': 1 / mapZoom } as CSSProperties}
                tabIndex={0}
                role="application"
                aria-label={`Интерактивная карта станов: ${revision.label}. Стрелки — сдвиг, плюс и минус — масштаб, 0 — сброс.`}
                onPointerDown={onMapPointerDown}
                onPointerMove={onMapPointerMove}
                onPointerUp={onMapPointerEnd}
                onPointerCancel={onMapPointerEnd}
                onClickCapture={onMapClickCapture}
                onDoubleClick={onMapDoubleClick}
                onKeyDown={onMapKeyDown}
              >
                <div
                  className="stany-map__viewport"
                  style={{
                    width: fit.width,
                    height: fit.height,
                    marginLeft: -fit.width / 2,
                    marginTop: -fit.height / 2,
                    transform: mapTransform(view),
                  }}
                >
                  <div
                    className="stany-map__basemap"
                    data-layer={activeLayer.id}
                    aria-hidden="true"
                    style={{
                      opacity: ownTilesActive ? 1 : BACKDROP_OPACITY,
                      clipPath: basemapClip,
                    }}
                  >
                    <img
                      className="stany-map__fallback"
                      src={`${baseUrl}${backdrop.image}`}
                      alt=""
                      draggable={false}
                    />
                    {tiles.length > 0 && (
                      <div className="stany-map__tiles">
                        {tiles.map((tile) => {
                          if (failedTiles.has(tile.key)) {
                            return null;
                          }
                          const attempt = tileAttempts[tile.key] ?? 0;
                          return (
                            <img
                              key={`${tile.key}#${attempt}`}
                              className="stany-map__tile"
                              src={tileAttemptUrl(tile, attempt)}
                              alt=""
                              draggable={false}
                              decoding="async"
                              style={{
                                left: `${tile.left}%`,
                                top: `${tile.top}%`,
                                width: `${tile.width}%`,
                                height: `${tile.height}%`,
                              }}
                              onLoad={(event) => event.currentTarget.classList.add('is-loaded')}
                              onError={() =>
                                onTileError(tile.key, attempt, tile.fallbackUrl !== undefined)
                              }
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <svg
                    viewBox={`0 0 ${w} ${h}`}
                    preserveAspectRatio="none"
                    className="stany-map__svg"
                    role="group"
                    aria-label={`Карта станов: ${revision.label}`}
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    {revision.stany.map((item) => {
                      const selected = item.id === stan.id;
                      return (
                        <g key={`cells-${item.id}`}>
                          {item.cells.map((cell, index) => {
                            const d = polygonToPath(cell, backdrop);
                            return d === '' ? null : (
                              <path
                                key={`cell-${index}`}
                                d={d}
                                fill={item.color}
                                className={`stany-cell${selected ? ' is-selected' : ''}`}
                                onClick={() => selectStan(item.id)}
                              />
                            );
                          })}
                        </g>
                      );
                    })}

                    {revision.stany.map((item) => {
                      const selected = item.id === stan.id;
                      return (
                        <g key={`borders-${item.id}`}>
                          {item.borders.map((line, index) => {
                            const d = polylineToPath(line, backdrop);
                            return d === '' ? null : (
                              <path
                                key={`border-${index}`}
                                d={d}
                                className={`stany-border${selected ? ' is-selected' : ''}`}
                                stroke={item.color}
                              />
                            );
                          })}
                        </g>
                      );
                    })}

                    {visibleUyezds.map((uyezd) => {
                      const d = polygonToPath(uyezd.ring, backdrop);
                      if (d === '') {
                        return null;
                      }
                      const selected = selectedUyezdId === uyezd.id;
                      return (
                        <g
                          key={uyezd.id}
                          className={`stany-uyezd-group${selected ? ' is-selected' : ''}`}
                          role="button"
                          tabIndex={0}
                          aria-label="Граница Алатырского уезда 1624 г. (реконструкция)"
                          aria-pressed={selected}
                          onClick={() => selectUyezd(uyezd)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              selectUyezd(uyezd);
                            }
                          }}
                        >
                          <path className="stany-uyezd__fill" d={d} />
                          <path className="stany-uyezd__line" d={d} />
                          <path className="stany-uyezd__hit" d={d} />
                        </g>
                      );
                    })}

                    {drawnBoundaries.map((boundary) => (
                      <g
                        key={boundary.id}
                        className={`stany-boundary-group is-${boundary.geometry}${selectedBoundaryId === boundary.id ? ' is-selected' : ''}`}
                        style={{ '--stany-mezh-color': boundary.color } as CSSProperties}
                        role="button"
                        tabIndex={0}
                        aria-label={`Межа: ${boundary.title} (реконструкция)`}
                        aria-pressed={selectedBoundaryId === boundary.id}
                        onClick={() => selectBoundary(boundary)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            selectBoundary(boundary);
                          }
                        }}
                      >
                        {boundary.polygons.map((polygon, index) => {
                          const d = polygonToPath(polygon, backdrop);
                          if (d === '') {
                            return null;
                          }
                          return (
                            <g key={`boundary-${boundary.id}-${index}`}>
                              <path
                                className="stany-boundary__fill"
                                d={d}
                              />
                              <path
                                className="stany-boundary__line"
                                d={d}
                              />
                              <path
                                className="stany-boundary__hit"
                                d={d}
                              />
                            </g>
                          );
                        })}
                      </g>
                    ))}

                    {drawnShared.length > 0 && (
                      <defs>
                        <pattern
                          id="stany-shared-hatch"
                          width="7"
                          height="7"
                          patternUnits="userSpaceOnUse"
                          patternTransform="rotate(45)"
                        >
                          <line
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="7"
                            stroke={drawnShared[0].color}
                            strokeWidth="1.4"
                            strokeOpacity="0.34"
                          />
                        </pattern>
                      </defs>
                    )}

                    {drawnShared.map((record) => {
                      const d = polygonToPath(record.ring, backdrop);
                      if (d === '') {
                        return null;
                      }
                      const selected = selectedSharedId === record.id;
                      return (
                        <g
                          key={record.id}
                          className={`stany-shared-group${selected ? ' is-selected' : ''}`}
                          style={{ '--stany-shared-color': record.color } as CSSProperties}
                          role="button"
                          tabIndex={0}
                          aria-label={`Общие ухожья: ${record.title} (схема)`}
                          aria-pressed={selected}
                          onClick={() => selectShared(record)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              selectShared(record);
                            }
                          }}
                        >
                          <title>
                            {`${record.title}: схема по словесному описанию, не архивная межа; ` +
                              `не опознаны: ${record.unresolved.map((u) => u.name).join(', ')}`}
                          </title>
                          <path className="stany-shared__fill" d={d} />
                          <path className="stany-shared__line" d={d} />
                          <path className="stany-shared__hit" d={d} />
                        </g>
                      );
                    })}

                    {revision.stany.map((item) => {
                      const selected = item.id === stan.id;
                      return (
                        <g key={`dots-${item.id}`}>
                          {item.villages.map((village, index) => {
                            if (!isPlaced(village)) {
                              return null;
                            }
                            const point = projectToCanvas(village.lon as number, village.lat as number, backdrop);
                            const key = `${item.id}:${index}`;
                            return (
                              <g
                                key={key}
                                className="stany-dot-group"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  const synthetic =
                                    event.clientX === 0 && event.clientY === 0;
                                  const hit = synthetic
                                    ? null
                                    : villageAt(
                                        event.clientX,
                                        event.clientY,
                                        event.currentTarget.ownerSVGElement,
                                      );
                                  selectVillage(hit?.stanId ?? item.id, hit?.key ?? key);
                                }}
                              >
                                <title>{village.name}</title>
                                <circle
                                  className="stany-dot-hit"
                                  cx={point.x}
                                  cy={point.y}
                                  r={DOT_HIT_RADIUS_PX * unit}
                                />
                                <circle
                                  className={`stany-dot${activeKey === key ? ' is-active' : ''}`}
                                  cx={point.x}
                                  cy={point.y}
                                  r={(selected ? DOT_RADIUS_SELECTED_PX : DOT_RADIUS_PX) * unit}
                                  fill={item.color}
                                />
                              </g>
                            );
                          })}
                        </g>
                      );
                    })}

                    {visibleMarks.map((mark) => {
                      const point = projectToCanvas(mark.lon, mark.lat, backdrop);
                      const selected = selectedMarkId === mark.id;
                      const r = MARK_RADIUS_PX * unit;
                      const d =
                        `M ${point.x} ${point.y - r} ` +
                        `L ${point.x + r} ${point.y} ` +
                        `L ${point.x} ${point.y + r} ` +
                        `L ${point.x - r} ${point.y} Z`;
                      return (
                        <g
                          key={mark.id}
                          className={`stany-mark-group${selected ? ' is-selected' : ''}`}
                          style={{ '--stany-mark-color': mark.color } as CSSProperties}
                          role="button"
                          tabIndex={0}
                          aria-label={`Метка: ${mark.title} — ${mark.modern}`}
                          aria-pressed={selected}
                          onClick={(event) => {
                            event.stopPropagation();
                            selectMark(mark);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              selectMark(mark);
                            }
                          }}
                        >
                          <title>{mark.title}</title>
                          <circle
                            className="stany-mark__hit"
                            cx={point.x}
                            cy={point.y}
                            r={DOT_HIT_RADIUS_PX * unit}
                          />
                          <path className="stany-mark__shape" d={d} />
                          <text
                            className="stany-mark__label"
                            x={point.x - MARK_LABEL_OFFSET_PX * unit}
                            y={point.y}
                            textAnchor="end"
                            dominantBaseline="middle"
                            fontSize={LABEL_FONT_PX * unit}
                            strokeWidth={3 * unit}
                          >
                            {mark.title}
                          </text>
                        </g>
                      );
                    })}

                    {placed.map(({ key, village }) => {
                      const label = labels[key];
                      if (!label) {
                        return null;
                      }
                      return (
                        <text
                          key={`label-${key}`}
                          className="stany-label"
                          x={label.x}
                          y={label.y}
                          textAnchor={label.anchor}
                          dominantBaseline="middle"
                          fontSize={LABEL_FONT_PX * unit}
                          strokeWidth={3 * unit}
                        >
                          {village.name}
                        </text>
                      );
                    })}

                    {activeItem && (
                      <g className="stany-halo-group">
                        <circle
                          className="stany-halo-ring"
                          cx={activeItem.x}
                          cy={activeItem.y}
                          r={HALO_RADIUS_PX * unit}
                        />
                        <circle
                          className="stany-halo"
                          cx={activeItem.x}
                          cy={activeItem.y}
                          r={HALO_RADIUS_PX * unit}
                        />
                      </g>
                    )}
                  </svg>

                  <div className="stany-regions" aria-hidden="true">
                    {stanLabels.map((label) => (
                      <span
                        key={label.id}
                        className="stany-region"
                        style={{
                          left: `clamp(58px, ${label.left}%, calc(100% - 58px))`,
                          top: `clamp(16px, ${label.top}%, calc(100% - var(--stany-region-bottom, 40px)))`,
                          borderColor: label.color,
                        }}
                      >
                        {label.name}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="stany-map-rail">
                <div className="stany-map-layers-anchor" ref={layersRef}>
                  <button
                    type="button"
                    className="stany-map-layers-toggle"
                    aria-haspopup="true"
                    aria-expanded={layersOpen}
                    aria-controls="stany-map-layers"
                    onClick={() => setLayersOpen((open) => !open)}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                      <path
                        d="M12 3 2.8 7.8 12 12.6l9.2-4.8L12 3Z"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                      <path
                        d="m2.8 12.2 9.2 4.8 9.2-4.8"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="m2.8 16.4 9.2 4.8 9.2-4.8"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    Слои
                  </button>
                  {layersOpen && (
                    <div
                      className="stany-map-layers"
                      id="stany-map-layers"
                      role="group"
                      aria-label="Подложка карты"
                    >
                      <span className="stany-map-layers__label" aria-hidden="true">
                        Подложка
                      </span>
                      <div className="stany-map-layers__options">
                        {layers.map((layer) => {
                          const selected = layer.id === activeLayer.id;
                          return (
                            <button
                              key={layer.id}
                              type="button"
                              className={`stany-map-layers__btn${selected ? ' is-selected' : ''}`}
                              aria-pressed={selected}
                              title={layer.title}
                              onClick={() => chooseLayer(layer.id)}
                            >
                              {layer.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="stany-map-controls" role="group" aria-label="Масштаб карты">
                  <button
                    type="button"
                    className="stany-map-controls__btn"
                    onClick={() => zoomMapBy(MAP_ZOOM_STEP)}
                    disabled={view.zoom >= (bounds.maxZoom ?? MAP_ZOOM_MAX) - 1e-6}
                    aria-label="Увеличить карту"
                    title="Увеличить"
                  >
                    <span aria-hidden="true">+</span>
                  </button>
                  <button
                    type="button"
                    className="stany-map-controls__btn stany-map-controls__reset"
                    onClick={resetMapView}
                    aria-label={`Сбросить масштаб, ${zoomLabel}`}
                    title="Сбросить масштаб"
                  >
                    <span aria-hidden="true">{zoomLabel}</span>
                  </button>
                  <button
                    type="button"
                    className="stany-map-controls__btn"
                    onClick={() => zoomMapBy(1 / MAP_ZOOM_STEP)}
                    disabled={view.zoom <= MAP_ZOOM_MIN + 1e-6}
                    aria-label="Уменьшить карту"
                    title="Уменьшить"
                  >
                    <span aria-hidden="true">−</span>
                  </button>
                </div>
              </div>

              {allTilesFailed && (
                <p className="stany-map-layers__status" role="status">
                  Сервер подложки недоступен — показан сохранённый снимок OSM.
                </p>
              )}

              {yandexHref !== null && (
                <a
                  className="stany-yandex-logo"
                  href={YANDEX_MAPS_HOME_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <img
                    src={`${baseUrl}yandex/yandex-logo.svg`}
                    alt="Яндекс"
                    width={88}
                    height={48}
                    draggable={false}
                  />
                </a>
              )}

              <div className="stany-attribution">
                <a
                  className="stany-attribution__text"
                  href={attributionHref}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {attributionText}
                </a>
                {yandexHref !== null && (
                  <a
                    className="stany-attribution__open"
                    href={yandexHref}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Открыть в Картах
                  </a>
                )}
              </div>

              <span className="stany-map-hint" aria-hidden="true">
                Колесо или щипок — масштаб · перетаскивание — сдвиг
              </span>
            </div>
          </div>

          <aside className={`stany-side${sheetOpen ? ' is-open' : ''}`} aria-label="Станы и деревни">
            <div className="stany-top">
              <SectionHead />

              <button
                type="button"
                className="stany-sheet-toggle"
                aria-expanded={sheetOpen}
                aria-controls="stany-side-scroll"
                onClick={() => setSheetOpen((open) => !open)}
              >
                {sheetOpen ? 'Свернуть' : 'Подробнее'}
              </button>

              <div className="stany-tabs" role="tablist" aria-label="Годы">
                {data.revisions.map((rev, index) => {
                  const selected = rev.id === revision.id;
                  return (
                    <button
                      key={rev.id}
                      ref={(node) => {
                        tabRefs.current[index] = node;
                      }}
                      type="button"
                      role="tab"
                      id={`stany-tab-${rev.id}`}
                      aria-selected={selected}
                      aria-controls="stany-tabpanel"
                      tabIndex={selected ? 0 : -1}
                      className={`stany-tab${selected ? ' is-selected' : ''}`}
                      title={rev.label}
                      onClick={() => selectRevision(rev.year)}
                      onKeyDown={(event) => onTabKeyDown(event, index)}
                    >
                      {rev.tabLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="stany-side__scroll" id="stany-side-scroll">
              <div className="stany-legend" role="group" aria-label="Станы">
                {revision.stany.map((item) => {
                  const selected = item.id === stan.id;
                  const itemPlaced = placedVillages(item).length;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`stany-legend__btn${selected ? ' is-selected' : ''}`}
                      aria-pressed={selected}
                      style={
                        selected
                          ? { borderColor: item.color, boxShadow: `inset 0 0 0 1px ${item.color}` }
                          : undefined
                      }
                      onClick={() => selectStan(item.id)}
                    >
                      <span
                        className="stany-legend__swatch"
                        style={{ background: item.color }}
                        aria-hidden="true"
                      />
                      <span className="stany-legend__name">{item.name}</span>
                      <span className="stany-legend__count">
                        {itemPlaced}/{item.villages.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              {revision.id === 'r1624' && (
                <button
                  type="button"
                  className={`stany-mezhii-toggle${showBoundaries ? ' is-on' : ''}`}
                  aria-pressed={showBoundaries}
                  onClick={toggleBoundaries}
                >
                  <span className="stany-mezhii-toggle__swatch" aria-hidden="true" />
                  Межи 1624–26: схема ({boundaries.length})
                </button>
              )}

              {revision.id === 'r1624' && (
                <button
                  type="button"
                  className={`stany-uyezd-toggle${showUyezd ? ' is-on' : ''}`}
                  aria-pressed={showUyezd}
                  onClick={toggleUyezd}
                >
                  <span className="stany-uyezd-toggle__swatch" aria-hidden="true" />
                  Граница уезда, 1624: реконструкция
                </button>
              )}

              {revision.id === 'r1624' && (
                <button
                  type="button"
                  className={`stany-bortnye-toggle${showBortnye ? ' is-on' : ''}`}
                  aria-pressed={showBortnye}
                  onClick={toggleBortnye}
                >
                  <span className="stany-bortnye-toggle__swatch" aria-hidden="true" />
                  Бортные ухожья, 1624–26 ({bortnye.length})
                </button>
              )}

              {revision.id === 'r1624' && (
                <button
                  type="button"
                  className={`stany-shared-toggle${showShared ? ' is-on' : ''}`}
                  aria-pressed={showShared}
                  onClick={toggleShared}
                >
                  <span className="stany-shared-toggle__swatch" aria-hidden="true" />
                  Общие ухожья Сыресей и Напольного, 1624–26 ({shared.length})
                </button>
              )}

              {revision.id === 'r1624' && (
                <button
                  type="button"
                  className={`stany-marks-toggle${showMarks ? ' is-on' : ''}`}
                  aria-pressed={showMarks}
                  onClick={toggleMarks}
                >
                  <span className="stany-marks-toggle__swatch" aria-hidden="true" />
                  {marks.length === 1 ? 'Метка' : 'Метки'} 1624–26:{' '}
                  {marks.map((mark) => mark.title).join(', ')}
                </button>
              )}

              {revision.id === 'r1624' && showBoundaries && boundaries.length > 0 && (
                <details className="stany-mezhii-list">
                  <summary className="stany-mezhii-list__summary">
                    Список меж 1624–26 ({boundaries.length})
                  </summary>
                  <div className="stany-mezhii-list__body">
                    {boundaryGroups.map((group) => (
                      <section
                        key={group.id}
                        className="stany-mezhii-list__group"
                        aria-label={group.title}
                      >
                        <h4 className="stany-mezhii-list__group-title">
                          <span
                            className="stany-mezhii-list__group-swatch"
                            style={{ background: group.color }}
                            aria-hidden="true"
                          />
                          {group.title}
                          <span className="stany-mezhii-list__group-count">
                            {group.boundaries.length}
                          </span>
                        </h4>
                        <div className="stany-mezhii-list__chips">
                          {group.boundaries.map((boundary) => {
                            const active = selectedBoundaryId === boundary.id;
                            return (
                              <button
                                key={boundary.id}
                                type="button"
                                className={`stany-mezhii-chip${active ? ' is-selected' : ''}`}
                                style={{ '--stany-mezh-color': boundary.color } as CSSProperties}
                                aria-pressed={active}
                                title={mezhiiGeometryLabel(boundary.geometry)}
                                onClick={() => selectBoundary(boundary)}
                              >
                                <span
                                  className={`stany-mezhii-chip__line is-${boundary.geometry}`}
                                  aria-hidden="true"
                                />
                                <span className="stany-mezhii-chip__text">
                                  <span className="stany-mezhii-chip__name">{boundary.title}</span>
                                  <span className="stany-mezhii-chip__meta">
                                    {boundary.entries.join(' · ')} · {boundary.pages}
                                    {boundary.geometry === 'none' ? ' · без контура' : ''}
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                  </div>
                </details>
              )}

              {revision.id === 'r1624' && showBortnye && bortnye.length > 0 && (
                <details className="stany-bortnye-list">
                  <summary className="stany-bortnye-list__summary">
                    Список бортных ухожьев ({bortnye.length})
                  </summary>
                  <div className="stany-bortnye-list__body">
                    {bortnyeGroups.map((group) => (
                      <section
                        key={group.id}
                        className="stany-bortnye-list__group"
                        aria-label={group.title}
                      >
                        <h4 className="stany-bortnye-list__group-title">
                          <span
                            className="stany-bortnye-list__group-swatch"
                            style={{ background: group.color }}
                            aria-hidden="true"
                          />
                          {group.title}
                          <span className="stany-bortnye-list__group-count">
                            {group.records.length}
                          </span>
                        </h4>
                        <div className="stany-bortnye-list__chips">
                          {group.records.map((record) => {
                            const active = selectedBortnyId === record.id;
                            return (
                              <button
                                key={record.id}
                                type="button"
                                className={`stany-bortnye-chip${active ? ' is-selected' : ''}`}
                                style={
                                  { '--stany-bortny-color': record.color } as CSSProperties
                                }
                                aria-pressed={active}
                                title={record.uhozhya.join(' · ')}
                                onClick={() => selectBortny(record)}
                              >
                                <span className="stany-bortnye-chip__mark" aria-hidden="true" />
                                <span className="stany-bortnye-chip__text">
                                  <span className="stany-bortnye-chip__name">{record.title}</span>
                                  <span className="stany-bortnye-chip__meta">
                                    {record.entries.join(' · ')} · {record.pages}
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                  </div>
                </details>
              )}

              {revision.id === 'r1624' && showShared && shared.length > 0 && (
                <details className="stany-shared-list">
                  <summary className="stany-shared-list__summary">
                    Общие ухожья 1624–26 ({shared.length})
                  </summary>
                  <div className="stany-shared-list__body">
                    {shared.map((record) => {
                      const active = selectedSharedId === record.id;
                      return (
                        <button
                          key={record.id}
                          type="button"
                          className={`stany-shared-chip${active ? ' is-selected' : ''}`}
                          style={{ '--stany-shared-color': record.color } as CSSProperties}
                          aria-pressed={active}
                          title={sharedGroupTitle(record.group)}
                          onClick={() => selectShared(record)}
                        >
                          <span className="stany-shared-chip__line" aria-hidden="true" />
                          <span className="stany-shared-chip__text">
                            <span className="stany-shared-chip__name">{record.title}</span>
                            <span className="stany-shared-chip__meta">
                              {record.entries.join(' · ')} · {record.pages}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                    {shared.some((record) => record.textOnly.length > 0) && (
                      <p className="stany-shared-list__textonly">
                        Без контура — только текстом:{' '}
                        {shared
                          .flatMap((record) => record.textOnly.map((item) => item.title))
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                </details>
              )}

              {revision.id === 'r1624' && showMarks && marks.length > 0 && (
                <details className="stany-marks-list">
                  <summary className="stany-marks-list__summary">
                    Список меток 1624–26 ({marks.length})
                  </summary>
                  <div className="stany-marks-list__body">
                    {marks.map((mark) => {
                      const active = selectedMarkId === mark.id;
                      return (
                        <button
                          key={mark.id}
                          type="button"
                          className={`stany-mark-chip${active ? ' is-selected' : ''}`}
                          style={{ '--stany-mark-color': mark.color } as CSSProperties}
                          aria-pressed={active}
                          title={mark.modern}
                          onClick={() => selectMark(mark)}
                        >
                          <span className="stany-mark-chip__shape" aria-hidden="true" />
                          <span className="stany-mark-chip__text">
                            <span className="stany-mark-chip__name">{mark.title}</span>
                            <span className="stany-mark-chip__meta">
                              {mark.entries.join(' · ')} · {mark.pages}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </details>
              )}

              <aside
                className="stany-panel"
                role="tabpanel"
                id="stany-tabpanel"
                aria-labelledby={`stany-tab-${revision.id}`}
                ref={panelRef}
              >
                {revision.notice !== null && (
                  <p className="stany-layer-notice">{revision.notice}</p>
                )}
                <header className="stany-panel__head">
                  <h2 className="stany-panel__title">{stan.name}</h2>
                  <p className="stany-panel__stats">
                    На карте {placedTotal} из {total}
                  </p>
                </header>

                {selectedShared !== null ? (
                  <StanySharedCard
                    record={selectedShared}
                    onClose={() => setSelectedSharedId(null)}
                  />
                ) : selectedMark !== null ? (
                  <StanyMarkCard
                    mark={selectedMark}
                    onClose={() => setSelectedMarkId(null)}
                  />
                ) : selectedUyezd !== null ? (
                  <StanyUyezdCard
                    uyezd={selectedUyezd}
                    onClose={() => setSelectedUyezdId(null)}
                  />
                ) : selectedBoundary !== null ? (
                  <StanyBoundaryCard
                    boundary={selectedBoundary}
                    onClose={() => setSelectedBoundaryId(null)}
                  />
                ) : selectedBortny !== null ? (
                  <StanyBortnyCard
                    record={selectedBortny}
                    onClose={() => setSelectedBortnyId(null)}
                  />
                ) : (
                  <>
                    {selection !== null && activeSettlement !== null && (
                      <StanySettlementCard
                        mode="settlement"
                        settlement={activeSettlement}
                        records={recordsBySettlement.get(activeSettlement.id) ?? []}
                        activePart={selection.part}
                        activeYear={revision.year}
                        activeKey={selection.villageKey}
                        onClose={() => setSelection(null)}
                        onSelectPart={(partId) => selectPart(activeSettlement, partId)}
                        onOpenRecord={openRecord}
                      />
                    )}
                    {selection !== null && activeSettlement === null && activeEntry !== null && (
                      <StanySettlementCard
                        mode="lost"
                        entry={activeEntry}
                        period={revision.period}
                        onClose={() => setSelection(null)}
                      />
                    )}
                  </>
                )}

                <ol className="stany-villages">
                  {stan.villages.map((village, index) => {
                    const key = `${stan.id}:${index}`;
                    const active = activeKey === key;
                    const statusLabel = STANY_STATUS_LABELS[village.status];
                    const pagesLabel = villagePagesLabel(village);
                    const settlement =
                      village.settlement !== null ? settlementById.get(village.settlement) ?? null : null;
                    const modern = villageAnnotation(village, settlement);
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          className={`stany-village${active ? ' is-active' : ''}${village.status === 'lost' ? ' is-lost' : ''}`}
                          aria-pressed={active}
                          onClick={() => {
                            revealVillageOnMap(village);
                            selectVillage(stan.id, key);
                          }}
                        >
                          <span className="stany-village__row">
                            <span className="stany-village__name">{village.name}</span>
                            {modern !== null && <span className="stany-village__modern">({modern})</span>}
                            {statusLabel && <span className={`stany-village__badge stany-village__badge--${village.status}`}>{statusLabel}</span>}
                            {village.afterCensus && (
                              <span className="stany-village__badge stany-village__badge--after">
                                после переписи
                              </span>
                            )}
                          </span>
                          <span className="stany-village__meta">
                            {pagesLabel !== null && <span>{pagesLabel}</span>}
                            {village.files !== null && <span>файлы {village.files}</span>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </aside>

              <footer className="stany-notes">
                <p>{revision.label}</p>
                <p>{revision.delo}</p>
                {revision.note !== null && <p>{revision.note}</p>}
                {revision.id === 'r1624' && (
                  <p>
                    Межи деревень — схема по словесному описанию межевых книг 1624–26 гг., а не архивная
                    межа.
                  </p>
                )}
                {revision.id === 'r1624' && (
                  <p>
                    Граница уезда — реконструкция по словесному описанию издания 2017 г. (с. 10–11, со
                    ссылкой на Гераклитова, 1938, с. 13), не архивная межа и не современная
                    административная граница.
                  </p>
                )}
                {revision.id === 'r1624' && (
                  <p>
                    Бортные ухожья Сыресей — схема по словесному описанию писцовой книги 1624–26 гг.,
                    не архивная межа; площади не определяются.
                  </p>
                )}
                {revision.id === 'r1624' && (
                  <p>
                    Бортные ухожья Напольного (Нижней) — схема по словесному описанию писцовой книги
                    1624–26 гг., не архивная межа; площади не определяются.
                  </p>
                )}
                {revision.id === 'r1624' && (
                  <p>
                    Бортные ухожья Верхосурского стана — схема по словесному описанию писцовой книги
                    1624–26 гг., не архивная межа; площади не определяются.
                  </p>
                )}
                {revision.id === 'r1624' && (
                  <p>
                    Бортные ухожья Верхолатырского стана — схема по словесному описанию писцовой книги
                    1624–26 гг., не архивная межа; площади не определяются.
                  </p>
                )}
                {revision.id === 'r1624' && (
                  <p>
                    Бортные ухожья Низсурского стана — схема по словесному описанию писцовой книги
                    1624–26 гг., не архивная межа; площади не определяются.
                  </p>
                )}
                {revision.id === 'r1624' && (
                  <p>
                    Общие ухожья Сыресей и Напольного — схема по словесному описанию писцовой книги
                    1624–26 гг., не архивная межа; площади не определяются.
                  </p>
                )}
                {revision.id === 'r1624' && (
                  <p>
                    Метка Рындина — привязка к современному селу по OSM, предположительная; не
                    архивная межа, контур и площадь не определяются.
                  </p>
                )}
                {revision.id === 'r1624' && (
                  <p>
                    Метка Порецкого — привязка к современному селу по OSM, предположительная; не
                    архивная межа, контур и площадь не определяются.
                  </p>
                )}
                <p>Границы станов — реконструкция по спискам деревень, а не архивная межа.</p>
                <p>{backdrop.attribution}</p>
                <p>
                  Подложка переключается кнопкой «Слои» в правом верхнем углу карты. Тайлы загружаются
                  по сети; без сети показывается сохранённый снимок OSM.
                </p>
              </footer>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

export default StanySection;
