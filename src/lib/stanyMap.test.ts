import { describe, expect, it } from 'vitest';
import type {
  Stan,
  StanyBackdrop,
  StanyBoundary,
  StanyBortny,
  StanyData,
  StanyMark,
  StanyRevision,
  StanySettlement,
  StanyShared,
  StanyUyezd,
  StanyVillage,
} from '../types';
import {
  STANY_BORTNYE_GROUP_TITLES,
  STANY_MEZHII_GROUP_TITLES,
  STANY_SHARED_GROUP_TITLES,
  STANY_SHARED_TERMS,
  STANY_STATUS_LABELS,
  boundariesForRevision,
  bortnyeForRevision,
  bortnyeGroupTitle,
  filterSettlementRecords,
  findStanAt,
  formatAreaKm2,
  groupBortnye,
  hasSharedGeometry,
  isPlaced,
  markerUnit,
  marksForRevision,
  mezhiiGroupTitle,
  normalizeZoom,
  pickDefaultRevision,
  pickDefaultStan,
  placeVillageLabels,
  placedVillages,
  pointInPolygon,
  polygonToPath,
  polylineToPath,
  projectToCanvas,
  settlementsById,
  settlementIndex,
  sharedForRevision,
  sharedGroupTitle,
  stanLabelPoint,
  uniqueVillageNames,
  uyezdsForRevision,
  villageAnnotation,
  villagePagesLabel,
} from './stanyMap';

const BACKDROP: StanyBackdrop = {
  image: '',
  zoom: 1,
  xTileMin: 0,
  xTileMax: 1,
  yTileMin: 0,
  yTileMax: 1,
  width: 512,
  height: 512,
  attribution: '',
};

function village(partial: Partial<StanyVillage>): StanyVillage {
  return {
    name: 'д. Тест',
    modern: null,
    settlement: null,
    part: null,
    lat: 55,
    lon: 46,
    status: 'exact',
    pages: '1',
    pagesKind: 'folio',
    files: null,
    delo: 'РГАДА, ф. 350, оп. 2, д. 1',
    afterCensus: false,
    ...partial,
  };
}

function stan(id: string, cells: [number, number][][], villages: StanyVillage[] = []): Stan {
  return { id, name: id, color: '#123456', cells, borders: [], villages };
}

function revision(year: number, stany: Stan[]): StanyRevision {
  return {
    id: `r${year}`,
    year,
    label: `${year}`,
    tabLabel: `${year}`,
    period: `${year} г.`,
    delo: 'д. 1',
    notice: null,
    note: null,
    stany,
  };
}

describe('projectToCanvas', () => {
  it('maps the world centre to the canvas centre', () => {
    const p = projectToCanvas(0, 0, BACKDROP);
    expect(p.x).toBeCloseTo(256, 6);
    expect(p.y).toBeCloseTo(256, 6);
  });

  it('moves east for larger longitude and north for larger latitude', () => {
    expect(projectToCanvas(10, 0, BACKDROP).x).toBeGreaterThan(256);
    expect(projectToCanvas(0, 10, BACKDROP).y).toBeLessThan(256);
  });
});

describe('polygonToPath / polylineToPath', () => {
  it('returns an empty string for degenerate input', () => {
    expect(polygonToPath([], BACKDROP)).toBe('');
    expect(polygonToPath([[0, 0], [1, 1]], BACKDROP)).toBe('');
    expect(polylineToPath([], BACKDROP)).toBe('');
    expect(polylineToPath([[0, 0]], BACKDROP)).toBe('');
  });

  it('builds closed polygon paths and open polyline paths', () => {
    const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const polygon = polygonToPath(square, BACKDROP);
    expect(polygon.startsWith('M ')).toBe(true);
    expect(polygon.endsWith(' Z')).toBe(true);
    expect(polygon.split(' L ')).toHaveLength(4);
    const line = polylineToPath(square, BACKDROP);
    expect(line.startsWith('M ')).toBe(true);
    expect(line.endsWith(' Z')).toBe(false);
    expect(line.split(' L ')).toHaveLength(4);
  });
});

describe('pointInPolygon', () => {
  const square: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];

  it('detects a point inside and outside', () => {
    expect(pointInPolygon(0.5, 0.5, square)).toBe(true);
    expect(pointInPolygon(1.5, 0.5, square)).toBe(false);
    expect(pointInPolygon(0.5, 0.5, [])).toBe(false);
  });
});

describe('findStanAt', () => {
  const west: [number, number][][] = [[[0, 0], [1, 0], [1, 1], [0, 1]]];
  const east: [number, number][][] = [[[1, 0], [2, 0], [2, 1], [1, 1]]];
  const rev = revision(1762, [
    stan('west', west),
    stan('empty', []),
    stan('east', east),
  ]);

  it('finds the stan containing a point', () => {
    expect(findStanAt(rev, 0.5, 0.5)?.id).toBe('west');
    expect(findStanAt(rev, 1.5, 0.5)?.id).toBe('east');
  });

  it('returns null outside all cells', () => {
    expect(findStanAt(rev, 5, 5)).toBeNull();
    expect(findStanAt(revision(1700, []), 0.5, 0.5)).toBeNull();
  });
});

describe('pickDefaultRevision / pickDefaultStan', () => {
  it('prefers 1762 and nizsursky', () => {
    const r1745 = revision(1745, [stan('a', [])]);
    const r1762 = revision(1762, [stan('a', []), stan('nizsursky', [])]);
    const r1719 = revision(1719, [stan('a', [])]);
    const data = {
      version: 1, backdrop: BACKDROP, settlements: [], boundaries: [], uyezds: [], bortnye: [], shared: [], marks: [], revisions: [r1719, r1745, r1762],
    };
    const rev = pickDefaultRevision(data);
    expect(rev?.year).toBe(1762);
    expect(rev ? pickDefaultStan(rev)?.id : null).toBe('nizsursky');
  });

  it('falls back to the last revision and first stan', () => {
    const r1 = revision(1745, [stan('a', []), stan('b', [])]);
    const data = { version: 1, backdrop: BACKDROP, settlements: [], boundaries: [], uyezds: [], bortnye: [], shared: [], marks: [], revisions: [r1] };
    const rev = pickDefaultRevision(data);
    expect(rev?.year).toBe(1745);
    expect(rev ? pickDefaultStan(rev)?.id : null).toBe('a');
  });

  it('returns null on empty data', () => {
    const data = { version: 1, backdrop: BACKDROP, settlements: [], boundaries: [], uyezds: [], bortnye: [], shared: [], marks: [], revisions: [] };
    expect(pickDefaultRevision(data)).toBeNull();
    expect(pickDefaultStan(revision(1762, []))).toBeNull();
  });
});

describe('isPlaced / placedVillages', () => {
  it('filters lost and coordinate-less villages', () => {
    expect(isPlaced(village({ status: 'lost', lat: null, lon: null }))).toBe(false);
    expect(isPlaced(village({ status: 'exact', lat: null, lon: 46 }))).toBe(false);
    expect(isPlaced(village({ status: 'exact', lat: 55, lon: null }))).toBe(false);
    expect(isPlaced(village({ status: 'probable', lat: 55, lon: 46 }))).toBe(true);
  });

  it('returns only placed villages of a stan', () => {
    const s = stan('a', [], [
      village({ name: 'Раз', status: 'exact' }),
      village({ name: 'Два', status: 'lost', lat: null, lon: null }),
      village({ name: 'Три', status: 'probable' }),
    ]);
    expect(placedVillages(s).map((v) => v.name)).toEqual(['Раз', 'Три']);
  });
});

describe('placeVillageLabels', () => {
  interface Rect {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }

  function rectFor(
    label: { x: number; y: number; anchor: 'start' | 'end' | 'middle' },
    text: string,
  ): Rect {
    const width = text.length * 12 * 0.56;
    const x1 =
      label.anchor === 'start'
        ? label.x
        : label.anchor === 'end'
          ? label.x - width
          : label.x - width / 2;
    return { x1, y1: label.y - 7, x2: x1 + width, y2: label.y + 7 };
  }

  function overlaps(a: Rect, b: Rect): boolean {
    return a.x1 < b.x2 + 2 && a.x2 > b.x1 - 2 && a.y1 < b.y2 + 2 && a.y2 > b.y1 - 2;
  }

  it('places two distant labels inside the field', () => {
    const labels = placeVillageLabels(
      [
        { key: 'a', x: 100, y: 100, text: 'Сыреси' },
        { key: 'b', x: 400, y: 300, text: 'Алатырь' },
      ],
      512,
      512,
    );
    expect(Object.keys(labels)).toHaveLength(2);
    for (const [key, label] of Object.entries(labels)) {
      const item = key === 'a' ? { x: 100, y: 100 } : { x: 400, y: 300 };
      expect(Math.hypot(label.x - item.x, label.y - item.y)).toBeLessThanOrEqual(25);
      const r = rectFor(label, key === 'a' ? 'Сыреси' : 'Алатырь');
      expect(r.x1).toBeGreaterThanOrEqual(4);
      expect(r.y1).toBeGreaterThanOrEqual(4);
      expect(r.x2).toBeLessThanOrEqual(508);
      expect(r.y2).toBeLessThanOrEqual(508);
    }
  });

  it('keeps labels non-overlapping for ten coincident points', () => {
    const items = Array.from({ length: 10 }, (_, i) => ({
      key: `p${i}`,
      x: 250,
      y: 250,
      text: 'Сыреси',
    }));
    const labels = placeVillageLabels(items, 512, 512);
    const entries = Object.entries(labels);
    expect(entries.length).toBeGreaterThanOrEqual(1);
    const rects = entries.map(([key, label]) => {
      const item = items.find((it) => it.key === key)!;
      expect(label.x).toBeGreaterThanOrEqual(4);
      expect(label.x).toBeLessThanOrEqual(508);
      const r = rectFor(label, item.text);
      expect(r.x1).toBeGreaterThanOrEqual(4);
      expect(r.y1).toBeGreaterThanOrEqual(4);
      expect(r.x2).toBeLessThanOrEqual(508);
      expect(r.y2).toBeLessThanOrEqual(508);
      return r;
    });
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        expect(overlaps(rects[i], rects[j])).toBe(false);
      }
    }
  });

  it('drops labels that do not fit', () => {
    const labels = placeVillageLabels(
      [{ key: 'edge', x: 1, y: 1, text: 'Очень длинное название деревни' }],
      40,
      40,
    );
    expect(Object.keys(labels)).toHaveLength(0);
  });

  it('accounts for the viewBox-to-CSS scale when placing labels', () => {
    const items = [
      { key: 'a', x: 100, y: 100, text: 'Сыреси' },
      { key: 'b', x: 250, y: 100, text: 'Сыреси' },
    ];
    expect(Object.keys(placeVillageLabels(items, 512, 512))).toHaveLength(2);
    // On a 4x zoomed-out canvas the same labels are four times wider in canvas
    // units, so the second one no longer fits next to the first.
    const scaled = placeVillageLabels(items, 512, 512, 4, 11.5);
    expect(Object.keys(scaled)).toEqual(['a']);
  });
});

describe('stanLabelPoint', () => {
  it('returns null for a stan without cells', () => {
    expect(stanLabelPoint(stan('empty', []), BACKDROP)).toBeNull();
  });

  it('places the label inside the cell territory', () => {
    const point = stanLabelPoint(stan('a', [[[-10, -10], [10, -10], [10, 10], [-10, 10]]]), BACKDROP);
    expect(point).not.toBeNull();
    expect(point!.x).toBeGreaterThan(200);
    expect(point!.x).toBeLessThan(312);
    expect(point!.y).toBeGreaterThan(200);
    expect(point!.y).toBeLessThan(312);
  });

  it('prefers the largest cell so the label stays out of the dense cluster', () => {
    const small: [number, number][] = [[-8, -8], [8, -8], [8, 8], [-8, 8]];
    const large: [number, number][] = [[20, 40], [60, 40], [60, 70], [20, 70]];
    const point = stanLabelPoint(stan('a', [small, large]), BACKDROP);
    expect(point).not.toBeNull();
    expect(point!.x).toBeGreaterThan(300);
    expect(point!.y).toBeLessThan(235);
  });
});

describe('markerUnit / normalizeZoom', () => {
  it('keeps CSS-pixel markers at zoom 1 and shrinks them relative to the map when zoomed', () => {
    expect(markerUnit(1600, 640, 1)).toBeCloseTo(2.5);
    expect(markerUnit(1600, 640, 2)).toBeCloseTo(1.25);
    expect(markerUnit(1600, 640, 2) < markerUnit(1600, 640, 1)).toBe(true);
  });
  it('normalizes visualViewport scale values', () => {
    expect(normalizeZoom(1)).toBe(1);
    expect(normalizeZoom(1.234)).toBe(1.23);
    expect(normalizeZoom(0.5)).toBe(1);
    expect(normalizeZoom(0)).toBe(1);
    expect(normalizeZoom(-2)).toBe(1);
    expect(normalizeZoom(Number.NaN)).toBe(1);
    expect(normalizeZoom(Number.POSITIVE_INFINITY)).toBe(1);
    expect(normalizeZoom(1e307)).toBe(1);
    expect(normalizeZoom(undefined)).toBe(1);
    expect(normalizeZoom(null)).toBe(1);
  });
});

describe('villagePagesLabel', () => {
  it('prefixes printed pages and folios', () => {
    expect(villagePagesLabel(village({ pagesKind: 'page', pages: '19' }))).toBe('с. 19');
    expect(villagePagesLabel(village({ pagesKind: 'folio', pages: '19' }))).toBe('л. 19');
  });

  it('keeps page ranges intact', () => {
    expect(villagePagesLabel(village({ pagesKind: 'page', pages: '19–20' }))).toBe('с. 19–20');
    expect(villagePagesLabel(village({ pagesKind: 'folio', pages: '1393–1398' }))).toBe(
      'л. 1393–1398',
    );
  });

  it('returns null for empty or blank pages', () => {
    expect(villagePagesLabel(village({ pages: '' }))).toBeNull();
    expect(villagePagesLabel(village({ pages: '   ' }))).toBeNull();
  });
});

describe('settlement helpers', () => {
  const P1: StanySettlement = {
    id: 'p1',
    stan: 's1',
    name: 'Напольное',
    merge: {
      date: '28 апреля 1978 г.',
      text: 'Напольное, Студенец и Низовка вновь объединены в одно село Напольное.',
      source: 'Чувашская энциклопедия, ст. «Напольное»',
    },
    parts: [
      { id: 'napolnoye', name: 'Напольное', note: null },
      { id: 'studenets', name: 'Студенец', note: null },
      { id: 'nizovka', name: 'Низовка', note: 'Отдельной записи нет.' },
    ],
  };

  const P2: StanySettlement = {
    id: 'p2',
    stan: 's1',
    name: 'Кирзять',
    merge: null,
    parts: [],
  };

  const data: StanyData = {
    version: 2,
    backdrop: BACKDROP,
    settlements: [P1, P2],
    boundaries: [],
    uyezds: [],
    bortnye: [],
    shared: [],
    marks: [],
    revisions: [
      revision(1719, [
        {
          ...stan('s1', [], [
            village({
              name: 'Старая Напольная',
              modern: 'Напольное',
              settlement: 'p1',
              part: 'napolnoye',
            }),
            village({
              name: 'Нижняя на Студенце',
              modern: 'Напольное (Студенец)',
              settlement: 'p1',
              part: 'studenets',
            }),
            village({
              name: 'Пропажа',
              modern: null,
              settlement: null,
              part: null,
              status: 'lost',
              lat: null,
              lon: null,
            }),
            village({
              name: 'Кирзяти',
              modern: 'Кирзять',
              settlement: 'p2',
              part: null,
            }),
          ]),
          name: 'Низсурский стан',
        },
      ]),
      revision(1762, [
        {
          ...stan('s1', [], [
            village({
              name: 'Напольное',
              modern: 'Напольное',
              settlement: 'p1',
              part: 'napolnoye',
            }),
            village({
              name: 'Студенец',
              modern: 'Напольное (Студенец)',
              settlement: 'p1',
              part: 'studenets',
            }),
            village({
              name: 'Напольное без части',
              modern: 'Напольное',
              settlement: 'p1',
              part: null,
            }),
            village({
              name: 'Кирзять',
              modern: 'Кирзять',
              settlement: 'p2',
              part: null,
            }),
          ]),
          name: 'Низсурский стан',
        },
      ]),
    ],
  };

  it('exposes status labels', () => {
    expect(STANY_STATUS_LABELS.probable).toBe('предположительно');
    expect(STANY_STATUS_LABELS.lost).toBe('не найдена на карте');
  });

  it('indexes settlements by id', () => {
    const byId = settlementsById(data);
    expect(byId.get('p1')?.name).toBe('Напольное');
    expect(byId.get('p2')?.name).toBe('Кирзять');
    expect(byId.size).toBe(2);
    expect(byId.get('missing')).toBeUndefined();
  });

  it('builds a chronological record index per settlement', () => {
    const index = settlementIndex(data);
    const records = index.get('p1');
    expect(records).toBeDefined();
    expect(records).toHaveLength(5);
    expect(records![0]).toMatchObject({
      year: 1719,
      key: 's1:0',
      revisionId: 'r1719',
      period: '1719 г.',
      stanId: 's1',
      stanName: 'Низсурский стан',
    });
    expect(records![0].village.name).toBe('Старая Напольная');
    expect(records!.map((r) => r.year)).toEqual([1719, 1719, 1762, 1762, 1762]);
    expect(records!.map((r) => r.key)).toEqual([
      's1:0',
      's1:1',
      's1:0',
      's1:1',
      's1:2',
    ]);
    expect(records!.some((r) => r.village.name === 'Пропажа')).toBe(false);
    expect(index.get('p2')).toHaveLength(2);
    expect(index.get('p2')!.map((r) => r.year)).toEqual([1719, 1762]);
  });

  it('filters records by part', () => {
    const records = settlementIndex(data).get('p1')!;
    const studenets = filterSettlementRecords(records, 'studenets');
    expect(studenets).toHaveLength(2);
    expect(studenets.every((r) => r.village.part === 'studenets')).toBe(true);

    const all = filterSettlementRecords(records, null);
    expect(all).toHaveLength(5);
    expect(all).toEqual(records);
    expect(all).not.toBe(records);

    expect(filterSettlementRecords(records, 'nizovka')).toEqual([]);
  });

  it('lists unique village names in order of appearance', () => {
    const records = settlementIndex(data).get('p1')!;
    const picked = [records[0], records[2], records[0], records[3]];
    expect(uniqueVillageNames(picked)).toEqual([
      'Старая Напольная',
      'Напольное',
      'Студенец',
    ]);
    expect(uniqueVillageNames(records)).toEqual([
      'Старая Напольная',
      'Нижняя на Студенце',
      'Напольное',
      'Студенец',
      'Напольное без части',
    ]);
    expect(uniqueVillageNames([])).toEqual([]);
  });

  it('annotates list entries from the settlement or lost modern name', () => {
    expect(villageAnnotation(village({ name: 'Кирзяти', modern: 'Кирзять' }), P2)).toBe('Кирзять');

    const kale: StanySettlement = {
      id: 'p3',
      stan: 's1',
      name: 'Сыреси (на Кале)',
      merge: null,
      parts: [],
    };
    expect(
      villageAnnotation(village({ name: 'Сыреси', modern: 'Сыреси (на Кале)' }), kale),
    ).toBe('на Кале');

    expect(
      villageAnnotation(
        village({
          name: 'Нижняя на Студенце',
          modern: 'Напольное (Студенец)',
          settlement: 'p1',
          part: 'studenets',
        }),
        P1,
      ),
    ).toBe('Напольное · Студенец');

    expect(
      villageAnnotation(
        village({
          name: 'Старая Напольная',
          modern: 'Напольное',
          settlement: 'p1',
          part: 'napolnoye',
        }),
        P1,
      ),
    ).toBe('Напольное');

    expect(
      villageAnnotation(
        village({
          name: 'Напольное',
          modern: 'Напольное',
          settlement: 'p1',
          part: 'napolnoye',
        }),
        P1,
      ),
    ).toBeNull();
  });

  it('keeps the lost-entry annotation behaviour', () => {
    expect(
      villageAnnotation(
        village({ name: 'Пропажа', modern: null, status: 'lost', lat: null, lon: null }),
        null,
      ),
    ).toBeNull();
    expect(
      villageAnnotation(
        village({ name: 'Пропажа', modern: '', status: 'lost', lat: null, lon: null }),
        null,
      ),
    ).toBeNull();
    expect(
      villageAnnotation(
        village({ name: 'Пропажа', modern: 'Пропажа', status: 'lost', lat: null, lon: null }),
        null,
      ),
    ).toBeNull();
    expect(
      villageAnnotation(
        village({
          name: 'Пропажа',
          modern: 'Пропажа (Пропавшая)',
          status: 'lost',
          lat: null,
          lon: null,
        }),
        null,
      ),
    ).toBe('Пропавшая');
    expect(
      villageAnnotation(
        village({ name: 'Пропажа', modern: 'Пропавшая', status: 'lost', lat: null, lon: null }),
        null,
      ),
    ).toBe('Пропавшая');
  });

  it('filters boundaries by revision', () => {
    const boundary: StanyBoundary = {
      id: 'b1',
      revision: 'r1624',
      stan: 'nizsursky',
      group: 'verkhopyanskaya',
      color: '#8a2f6b',
      title: 'Тест',
      entries: ['№ 1'],
      pages: 'с. 1',
      villageNames: ['д. Тест'],
      quote: 'цитата',
      confidence: 'средняя',
      geometry: 'dashed',
      anchors: [],
      hydronyms: [
        { old: 'Меня', modern: 'Меня', status: 'опознан', source: 'OSM' },
      ],
      polygons: [[[0, 0], [1, 0], [1, 1]]],
      note: 'примечание',
    };

    expect(boundariesForRevision([boundary], 'r1624')).toEqual([boundary]);
    expect(boundariesForRevision([boundary], 'r1671')).toEqual([]);
    expect(boundariesForRevision(undefined, 'r1624')).toEqual([]);
    expect(boundariesForRevision(null, 'r1624')).toEqual([]);
  });

  it('groups mezhii by division and checks mapped geometry', async () => {
    const helperModule = (await import('./stanyMap')) as unknown as {
      groupBoundaries?: (items: StanyBoundary[]) => Array<{
        id: string;
        title: string;
        color: string;
        boundaries: StanyBoundary[];
      }>;
      hasBoundaryGeometry?: (item: StanyBoundary) => boolean;
      mezhiiGeometryLabel?: (geometry: string) => string;
    };
    expect(typeof helperModule.groupBoundaries).toBe('function');
    expect(typeof helperModule.hasBoundaryGeometry).toBe('function');
    expect(typeof helperModule.mezhiiGeometryLabel).toBe('function');
    if (
      helperModule.groupBoundaries === undefined ||
      helperModule.hasBoundaryGeometry === undefined ||
      helperModule.mezhiiGeometryLabel === undefined
    ) {
      return;
    }
    const base: StanyBoundary = {
      id: 'a',
      revision: 'r1624',
      stan: 'nizsursky',
      group: 'verkhopyanskaya',
      color: '#8a2f6b',
      title: 'А',
      entries: ['№ 1'],
      pages: 'с. 1',
      villageNames: ['А'],
      quote: 'цитата',
      confidence: 'низкая',
      geometry: 'dashed',
      anchors: [],
      hydronyms: [
        { old: 'Дерлея', modern: 'не опознан', status: 'не опознан', source: 'издание' },
      ],
      polygons: [[[0, 0], [1, 0], [1, 1]]],
      note: 'примечание',
    };
    const second: StanyBoundary = { ...base, id: 'b', title: 'Б' };
    const none: StanyBoundary = { ...base, id: 'c', title: 'В', geometry: 'none', polygons: [] };
    const other: StanyBoundary = {
      ...base,
      id: 'd',
      title: 'Г',
      group: 'test-other',
      color: '#123456',
      geometry: 'solid',
    };

    const groups = helperModule.groupBoundaries([base, none, second, other]);
    expect(groups.map((g) => g.id)).toEqual(['verkhopyanskaya', 'test-other']);
    expect(groups[0].title).toBe('Верхопьянская мордва (№ 1–33, 32*)');
    expect(groups[0].color).toBe('#8a2f6b');
    expect(groups[0].boundaries.map((b) => b.id)).toEqual(['a', 'c', 'b']);
    expect(groups[1].title).toBe('test-other');
    expect(groups[1].color).toBe('#123456');

    expect(STANY_MEZHII_GROUP_TITLES.verkhopyanskaya).toBe('Верхопьянская мордва (№ 1–33, 32*)');
    expect(STANY_MEZHII_GROUP_TITLES.verkhoolatyrskaya).toBe(
      'Верхолатырская мордва (№ 33*–49, 49а, 49а*)',
    );
    expect(STANY_MEZHII_GROUP_TITLES.verkhosurskaya).toBe('Верхосурская мордва (№ 50–110)');
    expect(mezhiiGroupTitle('verkhopyanskaya')).toBe('Верхопьянская мордва (№ 1–33, 32*)');
    expect(mezhiiGroupTitle('verkhoolatyrskaya')).toBe(
      'Верхолатырская мордва (№ 33*–49, 49а, 49а*)',
    );
    expect(mezhiiGroupTitle('verkhosurskaya')).toBe('Верхосурская мордва (№ 50–110)');
    expect(mezhiiGroupTitle('unknown')).toBe('unknown');

    expect(helperModule.hasBoundaryGeometry(base)).toBe(true);
    expect(helperModule.hasBoundaryGeometry(other)).toBe(true);
    expect(helperModule.hasBoundaryGeometry(none)).toBe(false);
    expect(helperModule.hasBoundaryGeometry({ ...base, polygons: [] })).toBe(false);

    expect(helperModule.mezhiiGeometryLabel('dashed').toLowerCase()).toContain('условный');
    expect(helperModule.mezhiiGeometryLabel('dashed').toLowerCase()).toContain('пунктир');
    expect(helperModule.mezhiiGeometryLabel('solid').toLowerCase()).toContain('сплошной');
    expect(helperModule.mezhiiGeometryLabel('none').toLowerCase()).toContain('не строится');
  });

  it('filters uyezds by revision and formats the area', () => {
    const uyezd: StanyUyezd = {
      id: 'alatyr-uezd',
      revision: 'r1624',
      title: 'Алатырский уезд, 1624 г.',
      source: 'источник',
      disclaimer: 'дисклеймер',
      note: 'примечание',
      areaKm2: 15100.3,
      anchors: [],
      ring: [[45.3, 55.4], [46.7, 54.5], [46.8, 53.4]],
    };

    expect(uyezdsForRevision([uyezd], 'r1624')).toEqual([uyezd]);
    expect(uyezdsForRevision([uyezd], 'r1762')).toEqual([]);
    expect(uyezdsForRevision(undefined, 'r1624')).toEqual([]);
    expect(uyezdsForRevision(null, 'r1624')).toEqual([]);
    expect(formatAreaKm2(15100.3)).toBe('15\u00a0100');
    expect(formatAreaKm2(999)).toBe('999');
  });

  it('filters bortnye by revision and resolves the group title', () => {
    const bortny: StanyBortny = {
      id: 'bort-158',
      revision: 'r1624',
      stan: 'nizsursky',
      group: 'syresi',
      color: '#8a5a2b',
      title: 'Тестовое ухожье',
      entries: ['№ 158'],
      pages: 'с. 316–317',
      villageNames: ['Сыресева, а Тулупова тож'],
      holders: ['Тестовый держатель'],
      uhozhya: ['Тестовое'],
      quote: 'цитата',
      hydronyms: [
        { old: 'Сура', modern: 'Сура', status: 'опознан', source: 'ПГМ 1805/1809' },
      ],
      note: 'примечание',
    };
    const other: StanyBortny = { ...bortny, id: 'bort-159', revision: 'r1624' };
    expect(bortnyeForRevision([bortny, other], 'r1624')).toEqual([bortny, other]);
    expect(bortnyeForRevision([bortny], 'r1762')).toEqual([]);
    expect(bortnyeForRevision(undefined, 'r1624')).toEqual([]);
    expect(bortnyeForRevision(null, 'r1624')).toEqual([]);
    expect(STANY_BORTNYE_GROUP_TITLES.syresi).toBe('Бортные ухожья Сыресей (№ 158–162, 181)');
    expect(bortnyeGroupTitle('syresi')).toBe('Бортные ухожья Сыресей (№ 158–162, 181)');
    expect(STANY_BORTNYE_GROUP_TITLES.napolnoye).toBe(
      'Бортные ухожья Напольного (Нижней) (№ 166, 167, 168, 219)',
    );
    expect(bortnyeGroupTitle('napolnoye')).toBe(
      'Бортные ухожья Напольного (Нижней) (№ 166, 167, 168, 219)',
    );
    expect(STANY_BORTNYE_GROUP_TITLES.verkhosursky).toBe(
      'Бортные ухожья Верхосурского стана (№ 1–47)',
    );
    expect(bortnyeGroupTitle('verkhosursky')).toBe(
      'Бортные ухожья Верхосурского стана (№ 1–47)',
    );
    expect(STANY_BORTNYE_GROUP_TITLES.verkhalatyrsky).toBe(
      'Бортные ухожья Верхолатырского стана (№ 48–65, 67–85)',
    );
    expect(bortnyeGroupTitle('verkhalatyrsky')).toBe(
      'Бортные ухожья Верхолатырского стана (№ 48–65, 67–85)',
    );
    expect(STANY_BORTNYE_GROUP_TITLES.nizsursky).toBe(
      'Бортные ухожья Низсурского стана (прочие, № 86–220)',
    );
    expect(bortnyeGroupTitle('nizsursky')).toBe(
      'Бортные ухожья Низсурского стана (прочие, № 86–220)',
    );
    expect(bortnyeGroupTitle('unknown')).toBe('unknown');
    const nap: StanyBortny = {
      ...bortny,
      id: 'bort-166',
      group: 'napolnoye',
      color: '#6b7a1f',
      villageNames: ['Нижняя'],
    };
    const nap2: StanyBortny = { ...nap, id: 'bort-167' };
    const verkh: StanyBortny = {
      ...bortny,
      id: 'bort-1',
      stan: 'verkhosursky',
      group: 'verkhosursky',
      color: '#2a9d8f',
      villageNames: ['Сары Бахтина'],
    };
    const verkh2: StanyBortny = { ...verkh, id: 'bort-2' };
    const latyr: StanyBortny = {
      ...bortny,
      id: 'bort-48',
      stan: 'verkhalatyrsky',
      group: 'verkhalatyrsky',
      color: '#d97706',
      villageNames: ['Лунга'],
    };
    const nizOther: StanyBortny = {
      ...bortny,
      id: 'bort-87',
      group: 'nizsursky',
      color: '#c026d3',
      villageNames: ['Старая Чюкалы'],
    };
    expect(groupBortnye([bortny, verkh, nap, other, latyr, nap2, verkh2, nizOther])).toEqual([
      {
        id: 'syresi',
        title: 'Бортные ухожья Сыресей (№ 158–162, 181)',
        color: '#8a5a2b',
        records: [bortny, other],
      },
      {
        id: 'verkhosursky',
        title: 'Бортные ухожья Верхосурского стана (№ 1–47)',
        color: '#2a9d8f',
        records: [verkh, verkh2],
      },
      {
        id: 'napolnoye',
        title: 'Бортные ухожья Напольного (Нижней) (№ 166, 167, 168, 219)',
        color: '#6b7a1f',
        records: [nap, nap2],
      },
      {
        id: 'verkhalatyrsky',
        title: 'Бортные ухожья Верхолатырского стана (№ 48–65, 67–85)',
        color: '#d97706',
        records: [latyr],
      },
      {
        id: 'nizsursky',
        title: 'Бортные ухожья Низсурского стана (прочие, № 86–220)',
        color: '#c026d3',
        records: [nizOther],
      },
    ]);
    expect(groupBortnye([])).toEqual([]);
  });

  it('filters marks by revision', () => {
    const mark: StanyMark = {
      id: 'mark-ryndino-1624',
      revision: 'r1624',
      kind: 'village',
      color: '#34508a',
      title: 'Рындино',
      modern: 'Рындино (Порецкий район)',
      status: 'probable',
      lat: 55.0798,
      lon: 46.3105,
      book: 'Книга 1. Татарские поместные земли',
      bookStan: 'Стан Пьянской',
      entries: ['№ 42'],
      pages: 'с. 62–65',
      quote: 'цитата',
      bortnye: 'своих бортных ухожьев нет',
      note: 'примечание',
      source: 'издание 2017 г.; OSM',
      disclaimer: 'дисклеймер',
      quotes: [],
    };
    const other: StanyMark = { ...mark, id: 'mark-test' };
    expect(marksForRevision([mark, other], 'r1624')).toEqual([mark, other]);
    expect(marksForRevision([mark], 'r1762')).toEqual([]);
    expect(marksForRevision(undefined, 'r1624')).toEqual([]);
    expect(marksForRevision(null, 'r1624')).toEqual([]);
  });

  it('filters shared uhozhya by revision and resolves the group title and terms', () => {
    const shared: StanyShared = {
      id: 'shared-karavodner-1624',
      revision: 'r1624',
      stan: 'nizsursky',
      group: 'syresi-napolnoye',
      color: '#6a4fc8',
      title: 'Общие бортные ухожья Сыресей и Напольного (Нижней)',
      entries: ['№ 159', '№ 168'],
      pages: 'с. 317, 324–325',
      quote: 'цитата',
      anchors: [
        { name: 'Каля (устье у Суры)', modern: 'Каля', lat: 55.09171, lon: 46.43706 },
      ],
      hydronyms: [
        { old: 'Каля (Кали)', modern: 'Каля', status: 'опознан', source: 'OSM' },
      ],
      unresolved: [{ name: 'устье Потшаны', note: 'не опознано' }],
      ring: [[46.4077, 55.0731], [46.43706, 55.09171], [46.3105, 55.0798]],
      textOnly: [
        {
          id: 'shared-ransrynskaya-1624',
          title: 'Рансрынская ухожей',
          entries: ['№ 159'],
          pages: 'с. 317',
          quote: 'цитата',
          note: 'примечание',
        },
      ],
      note: 'примечание',
      disclaimer: 'Схема по словесному описанию, не архивная межа; площади не определяются.',
    };
    const other: StanyShared = { ...shared, id: 'shared-test' };
    const empty: StanyShared = { ...shared, id: 'shared-empty', ring: [] };
    expect(sharedForRevision([shared, other], 'r1624')).toEqual([shared, other]);
    expect(sharedForRevision([shared], 'r1762')).toEqual([]);
    expect(sharedForRevision(undefined, 'r1624')).toEqual([]);
    expect(sharedForRevision(null, 'r1624')).toEqual([]);
    expect(STANY_SHARED_GROUP_TITLES['syresi-napolnoye']).toBe(
      'Общие ухожья Сыресей и Напольного (Нижней)',
    );
    expect(sharedGroupTitle('syresi-napolnoye')).toBe(
      'Общие ухожья Сыресей и Напольного (Нижней)',
    );
    expect(sharedGroupTitle('unknown')).toBe('unknown');
    expect(STANY_SHARED_TERMS).toBe(
      'Судеревщики — совладельцы одного бортного ухожья: доли, оброк, знамёна. ' +
        'Сумещики — соседи по меже.',
    );
    expect(hasSharedGeometry(shared)).toBe(true);
    expect(hasSharedGeometry(empty)).toBe(false);
  });
});
