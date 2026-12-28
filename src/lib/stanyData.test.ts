import { describe, expect, it } from 'vitest';
import stanyJson from '../../public/data/stany.json';
import type { StanyData, StanyVillage } from '../types';
import {
  boundariesForRevision,
  bortnyeForRevision,
  findStanAt,
  isPlaced,
  marksForRevision,
  pickDefaultRevision,
  pickDefaultStan,
  projectToCanvas,
  settlementIndex,
  uyezdsForRevision,
  villagePagesLabel,
} from './stanyMap';

const DATA = stanyJson as unknown as StanyData;

const YEARS = [1624, 1671, 1688, 1696, 1719, 1745, 1762];
const XVII = new Set([1624, 1671, 1688, 1696]);

function rev(year: number) {
  return DATA.revisions.find((r) => r.year === year)!;
}

interface YearVillage {
  year: number;
  stanId: string;
  village: StanyVillage;
}

function allVillages(): YearVillage[] {
  return DATA.revisions.flatMap((rev) =>
    rev.stany.flatMap((stan) =>
      stan.villages.map((village) => ({ year: rev.year, stanId: stan.id, village })),
    ),
  );
}

describe('stany.json contract', () => {
  it('contains the seven revisions in chronological order', () => {
    expect(DATA.version).toBe(9);
    expect(DATA.revisions.map((r) => r.year)).toEqual(YEARS);
    expect(DATA.revisions.map((r) => r.id)).toEqual([
      'r1624',
      'r1671',
      'r1688',
      'r1696',
      'r1719',
      'r1745',
      'r1762',
    ]);
    expect(DATA.revisions.map((r) => r.tabLabel)).toEqual([
      '1624–26',
      '1671',
      '1688',
      '1696',
      '1719',
      '1745',
      '1762',
    ]);
    expect(DATA.revisions.map((r) => r.period)).toEqual([
      '1624–1626 гг.',
      '1671 г.',
      '1688 г.',
      '1696 г.',
      '1719 г.',
      '1745–1748 гг.',
      '1762 г.',
    ]);
    expect(DATA.revisions.map((r) => r.label)).toEqual([
      'Писцовая книга 1624–1626 гг.',
      'Переписная книга 1671 г.',
      'Переписная книга 1688 г.',
      'Переписная книга 1696 г.',
      '1-я ревизия (1719)',
      '2-я ревизия (1745)',
      '3-я ревизия (1762)',
    ]);
    for (const revision of DATA.revisions) {
      expect(revision.stany.map((s) => s.id)).toEqual([
        'verkhosursky',
        'verkhalatyrsky',
        'nizsursky',
      ]);
    }
  });

  it('shows layer notices only for 1624 and 1696', () => {
    for (const year of YEARS) {
      const { notice } = rev(year);
      if (year === 1624 || year === 1696) {
        expect(notice).toBeTruthy();
      } else {
        expect(notice).toBeNull();
      }
    }
    expect(rev(1624).notice).toContain('103');
    expect(rev(1624).notice).toContain('Верхомян');
    expect(rev(1696).notice).toContain('91');
    expect(rev(1696).notice).toContain('13');
    expect(rev(1696).notice).toContain('после переписи');
  });

  it('counts villages per stan for all seven layers', () => {
    expect(rev(1624).stany.map((s) => s.villages.length)).toEqual([52, 17, 34]);
    expect(rev(1671).stany.map((s) => s.villages.length)).toEqual([38, 44, 21]);
    expect(rev(1688).stany.map((s) => s.villages.length)).toEqual([41, 40, 22]);
    expect(rev(1696).stany.map((s) => s.villages.length)).toEqual([40, 42, 22]);
    expect(rev(1719).stany.reduce((sum, s) => sum + s.villages.length, 0)).toBe(82);
    expect(rev(1745).stany.map((s) => s.villages.length)).toEqual([92, 77, 69]);
    expect(rev(1762).stany.map((s) => s.villages.length)).toEqual([43, 38, 28]);
    expect(allVillages()).toHaveLength(842);
  });

  it('marks afterCensus only in 1696 with the 10/3/0 split', () => {
    const afterByYear = Object.fromEntries(
      YEARS.map((year) => [
        year,
        rev(year).stany.map((s) => s.villages.filter((v) => v.afterCensus).length),
      ]),
    );
    expect(afterByYear[1696]).toEqual([10, 3, 0]);
    expect(afterByYear[1696].reduce((a, b) => a + b, 0)).toBe(13);
    for (const year of YEARS) {
      if (year !== 1696) {
        expect(afterByYear[year]).toEqual([0, 0, 0]);
      }
    }
    const afterNames = rev(1696).stany.flatMap((s) =>
      s.villages.filter((v) => v.afterCensus).map((v) => v.name),
    );
    expect(afterNames).toContain('Араповка');
    expect(afterNames).toContain('Тарханова');
    expect(new Set(afterNames).size).toBe(13);
  });

  it('uses pages for XVII layers and folios for the revisions', () => {
    for (const { year, village } of allVillages()) {
      if (XVII.has(year)) {
        expect(village.pagesKind).toBe('page');
        expect(village.files).toBeNull();
        expect(village.pages).toMatch(/^\d+$/);
        expect(villagePagesLabel(village)).toBe(`с. ${village.pages}`);
      } else {
        expect(village.pagesKind).toBe('folio');
        expect(village.afterCensus).toBe(false);
        expect(typeof village.pages).toBe('string');
      }
    }
    expect('scanPage' in rev(1671).stany[0].villages[0]).toBe(false);
    expect('num' in rev(1624).stany[0].villages[0]).toBe(false);
  });

  it('keeps the exact document ciphers and edition notes', () => {
    const cipher = (year: number, stanId: string) =>
      rev(year).stany.find((s) => s.id === stanId)!.villages[0].delo;
    expect(cipher(1719, 'verkhosursky')).toBe('РГАДА, ф. 350, оп. 2, д. 30');
    expect(cipher(1745, 'verkhosursky')).toBe('РГАДА, ф. 350, оп. 2, д. 35');
    expect(cipher(1745, 'verkhalatyrsky')).toBe('РГАДА, ф. 350, оп. 2, д. 36');
    expect(cipher(1745, 'nizsursky')).toBe('РГАДА, ф. 350, оп. 2, д. 36');
    expect(cipher(1762, 'nizsursky')).toBe('РГАДА, ф. 350, оп. 2, д. 55');
    for (const year of XVII) {
      expect(rev(year).delo).toBeTruthy();
      for (const stan of rev(year).stany) {
        for (const v of stan.villages) {
          expect(v.delo).toBe(rev(year).delo);
        }
      }
    }
    expect(rev(1624).delo).toContain('2017');
    expect(rev(1624).delo).toContain('3535');
    expect(rev(1624).delo).toContain('396');
    expect(rev(1671).delo).toContain('1979');
    expect(rev(1671).delo).toContain('3552');
    expect(rev(1671).delo).toContain('80');
    expect(rev(1688).delo).toContain('2024');
    expect(rev(1688).delo).toContain('732');
    expect(rev(1688).delo).toContain('291–372');
    expect(rev(1696).delo).toContain('2024');
    expect(rev(1696).delo).toContain('И-878');
    expect(rev(1696).delo).toContain('274');
    expect(rev(1624).note).toContain('103');
    expect(rev(1624).note).toContain('108');
    expect(rev(1624).note).toContain('Верхомян');
    expect(rev(1671).note).toContain('103');
    expect(rev(1671).note).toContain('vostlit');
    expect(rev(1671).note).toContain('Кулясова');
    expect(rev(1688).note).toContain('103');
    expect(rev(1688).note).toContain('104');
    expect(rev(1696).note).toContain('91');
    expect(rev(1696).note).toContain('13');
    expect(rev(1719).note).toBe(
      'Разобраны только мордовские деревни (разделы 9–11); ' +
        'разделы 2–8 и 12 (дворцовые, церковные, помещичьи, беглые; ' +
        'посадские и служилые г. Алатыря) не разбирались',
    );
    expect(rev(1745).note).toBeNull();
    expect(rev(1762).note).toBeNull();
  });

  it('picks 1762 and nizsursky by default', () => {
    const revision = pickDefaultRevision(DATA);
    expect(revision?.year).toBe(1762);
    expect(pickDefaultStan(revision!)?.id).toBe('nizsursky');
  });

  it('finds Syresi in nizsursky and places it', () => {
    const revision = rev(1762);
    const niz = revision.stany.find((s) => s.id === 'nizsursky')!;
    const syresi = niz.villages.find((v) => v.name === 'Сыреси');
    expect(syresi).toBeDefined();
    expect(isPlaced(syresi!)).toBe(true);
  });

  it('locates the control point in the nizsursky cell', () => {
    const revision = rev(1762);
    expect(findStanAt(revision, 46.4077, 55.0731)?.id).toBe('nizsursky');
    expect(findStanAt(revision, 46.4077, 55.0731)?.name).toBe('Низсурский стан');
  });

  it('keeps all cell and border points within the backdrop with 2px tolerance', () => {
    const b = DATA.backdrop;
    expect(b.width).toBeGreaterThan(0);
    expect(b.height).toBeGreaterThan(0);
    let checked = 0;
    for (const revision of DATA.revisions) {
      for (const stan of revision.stany) {
        for (const poly of [...stan.cells, ...stan.borders]) {
          for (const [lon, lat] of poly) {
            const p = projectToCanvas(lon, lat, b);
            expect(p.x).toBeGreaterThanOrEqual(-2);
            expect(p.x).toBeLessThanOrEqual(b.width + 2);
            expect(p.y).toBeGreaterThanOrEqual(-2);
            expect(p.y).toBeLessThanOrEqual(b.height + 2);
            checked += 1;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('links every placed village to a settlement, merge groups have parts', () => {
    expect(DATA.settlements).toHaveLength(170);
    const ids = DATA.settlements.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const byId = new Map(DATA.settlements.map((s) => [s.id, s]));
    let placed = 0;
    const statuses: Record<string, number> = {};
    for (const rev of DATA.revisions) {
      for (const stan of rev.stany) {
        for (const v of stan.villages) {
          statuses[v.status] = (statuses[v.status] ?? 0) + 1;
          if (v.status === 'lost') {
            expect(v.settlement).toBeNull();
            expect(v.part).toBeNull();
            expect(v.lat).toBeNull();
            expect(v.lon).toBeNull();
            continue;
          }
          placed += 1;
          expect(v.settlement).not.toBeNull();
          const settlement = byId.get(v.settlement!);
          expect(settlement).toBeDefined();
          expect(settlement!.stan).toBe(stan.id);
          if (settlement!.merge === null) {
            expect(v.part).toBeNull();
            expect(settlement!.parts).toEqual([]);
          } else {
            expect(settlement!.parts.map((p) => p.id)).toContain(v.part);
          }
        }
      }
    }
    expect(placed).toBe(634);
    expect(statuses).toEqual({ exact: 331, probable: 303, lost: 208 });

    expect(DATA.settlements.filter((s) => s.merge !== null)).toHaveLength(1);
    const nap = byId.get('nizsursky:napolnoye')!;
    expect(nap).toBeDefined();
    expect(nap.merge?.date).toBe('28 апреля 1978 г.');
    expect(nap.parts.map((p) => p.name)).toEqual(['Напольное', 'Студенец', 'Низовка']);
    expect(nap.parts[2].note).toBe('Отдельной записи в разобранных источниках нет.');
    const napRecords = DATA.revisions.flatMap((revision) =>
      revision.stany.flatMap((stan) =>
        stan.villages
          .filter((v) => v.settlement === 'nizsursky:napolnoye')
          .map((village) => ({ year: revision.year, village })),
      ),
    );
    expect(napRecords).toHaveLength(13);
    expect(napRecords.every((r) => r.village.part === 'napolnoye' || r.village.part === 'studenets')).toBe(
      true,
    );
    expect(napRecords.filter((r) => r.village.part === 'napolnoye')).toHaveLength(7);
    expect(napRecords.filter((r) => r.village.part === 'studenets')).toHaveLength(6);
    expect(
      napRecords
        .filter((r) => r.village.part === 'napolnoye')
        .map((r) => r.year)
        .sort((a, b) => a - b),
    ).toEqual([1624, 1671, 1688, 1696, 1719, 1745, 1762]);
    expect(
      napRecords
        .filter((r) => r.village.part === 'studenets')
        .map((r) => r.year)
        .sort((a, b) => a - b),
    ).toEqual([1688, 1696, 1719, 1745, 1762, 1762]);
    expect(napRecords.filter((r) => r.year < 1719)).toHaveLength(6);
    const nap1624 = napRecords.find((r) => r.year === 1624)!;
    expect(nap1624.village.name).toBe('Нижняя');
    expect(nap1624.village.part).toBe('napolnoye');
    const nap1688Stud = napRecords.filter((r) => r.year === 1688 && r.village.part === 'studenets');
    expect(nap1688Stud.map((r) => r.village.name)).toEqual(['Нижнея на Студенце']);

    const kirRecords = DATA.revisions.flatMap((revision) =>
      revision.stany.flatMap((stan) =>
        stan.villages
          .filter((v) => v.settlement === 'verkhosursky:Кирзять')
          .map((village) => ({ year: revision.year, village })),
      ),
    );
    expect(kirRecords.map((r) => r.year).sort((a, b) => a - b)).toEqual([
      1624, 1671, 1688, 1696, 1719, 1745, 1762, 1762,
    ]);
    expect(
      kirRecords
        .filter((r) => r.year >= 1719)
        .map((r) => r.year)
        .sort((a, b) => a - b),
    ).toEqual([1719, 1745, 1762, 1762]);
    expect(kirRecords.every((r) => r.village.part === null)).toBe(true);

    const syresiRecords = DATA.revisions.flatMap((revision) =>
      revision.stany.flatMap((stan) =>
        stan.villages
          .filter((v) => v.settlement === 'nizsursky:Сыреси (на Кале)')
          .map((village) => ({ year: revision.year, village })),
      ),
    );
    expect(syresiRecords.map((r) => r.year).sort((a, b) => a - b)).toEqual([
      1624, 1671, 1719, 1745, 1762,
    ]);
    const syresi1624 = syresiRecords.find((r) => r.year === 1624)!;
    expect(syresi1624.village).toMatchObject({
      name: 'Сыресева, а Тулупова тож',
      status: 'probable',
      modern: 'Сыреси (на Кале)',
      lat: 55.0731,
      lon: 46.4077,
      part: null,
    });
    expect(
      syresiRecords
        .filter((r) => r.year >= 1719)
        .map((r) => r.year)
        .sort((a, b) => a - b),
    ).toEqual([1719, 1745, 1762]);
    expect(syresiRecords.every((r) => r.village.part === null)).toBe(true);
  });

  it('orders settlement records chronologically, including the XVII layers', () => {
    const index = settlementIndex(DATA);
    const nap = index.get('nizsursky:napolnoye')!;
    expect(nap).toHaveLength(13);
    expect(nap.map((r) => r.year)).toEqual([
      1624, 1671, 1688, 1688, 1696, 1696, 1719, 1745, 1762, 1719, 1745, 1762, 1762,
    ].sort((a, b) => a - b));
    expect(new Set(nap.map((r) => r.year))).toEqual(new Set(YEARS));
    expect(nap[0].year).toBe(1624);
    expect(nap[nap.length - 1].year).toBe(1762);
    for (let i = 1; i < nap.length; i += 1) {
      expect(nap[i].year).toBeGreaterThanOrEqual(nap[i - 1].year);
    }
    const kir = index.get('verkhosursky:Кирзять')!;
    expect(kir.map((r) => r.year)).toEqual([1624, 1671, 1688, 1696, 1719, 1745, 1762, 1762]);
    const syr = index.get('nizsursky:Сыреси (на Кале)')!;
    expect(syr.map((r) => r.year)).toEqual([1624, 1671, 1719, 1745, 1762]);
  });

  it('contains all 82 mezhii of the Verkhopyanskaya, Verkholatyrskaya and Verkhosurskaya groups in the 1624-26 layer', () => {
    expect(DATA.boundaries).toHaveLength(82);
    expect(new Set(DATA.boundaries.map((b) => b.id)).size).toBe(82);
    expect(new Set(DATA.boundaries.map((b) => b.group))).toEqual(
      new Set(['verkhopyanskaya', 'verkhoolatyrskaya', 'verkhosurskaya']),
    );
    expect(new Set(DATA.boundaries.map((b) => b.color))).toEqual(
      new Set(['#8a2f6b', '#1f7a8a', '#b23a48']),
    );
    expect(DATA.boundaries.filter((b) => b.geometry === 'dashed')).toHaveLength(46);
    expect(DATA.boundaries.filter((b) => b.geometry === 'none')).toHaveLength(36);
    expect(DATA.boundaries.filter((b) => b.geometry === 'solid')).toHaveLength(0);

    const niz = rev(1624).stany.find((s) => s.id === 'nizsursky')!;
    const layerNames = new Set(niz.villages.map((v) => v.name));
    expect(layerNames.size).toBe(34);
    const verkh = rev(1624).stany.find((s) => s.id === 'verkhalatyrsky')!;
    const verkhLayerNames = new Set(verkh.villages.map((v) => v.name));
    expect(verkhLayerNames.size).toBe(17);
    const verkhNames = new Set([...verkhLayerNames, 'Починок Порамзин', 'Кендя']);
    const sur = rev(1624).stany.find((s) => s.id === 'verkhosursky')!;
    const surLayerNames = new Set(sur.villages.map((v) => v.name));
    expect(surLayerNames.size).toBe(52);
    const statuses = new Set<string>();
    for (const b of DATA.boundaries) {
      const group1 = b.group === 'verkhopyanskaya';
      const group2 = b.group === 'verkhoolatyrskaya';
      expect(b.revision).toBe('r1624');
      expect(b.stan).toBe(group1 ? 'nizsursky' : group2 ? 'verkhalatyrsky' : 'verkhosursky');
      expect(b.color).toBe(group1 ? '#8a2f6b' : group2 ? '#1f7a8a' : '#b23a48');
      expect(b.title.trim()).not.toBe('');
      expect(b.pages === 'перечень, с. 116' || /^с\. \d+(–\d+)?$/.test(b.pages)).toBe(true);
      expect(b.quote.trim()).not.toBe('');
      expect(b.note.trim()).not.toBe('');
      expect(['средняя', 'низкая']).toContain(b.confidence);
      expect(b.entries.length).toBeGreaterThan(0);
      expect(b.villageNames.length).toBeGreaterThan(0);
      const names = group1 ? layerNames : group2 ? verkhNames : surLayerNames;
      for (const name of b.villageNames) {
        expect(names.has(name)).toBe(true);
      }
      expect(['solid', 'dashed', 'none']).toContain(b.geometry);
      expect(b.hydronyms.length).toBeGreaterThan(0);
      for (const h of b.hydronyms) {
        expect(h.old.trim()).not.toBe('');
        expect(h.modern.trim()).not.toBe('');
        expect(h.source.trim()).not.toBe('');
        expect(h.old).not.toContain('заголовок');
        expect(['опознан', 'предположительно', 'не опознан']).toContain(h.status);
        statuses.add(h.status);
        if (h.status === 'не опознан') {
          expect(h.modern).toBe('не опознан');
        } else {
          expect(h.modern).not.toBe('не опознан');
        }
      }
      if (b.geometry === 'none') {
        expect(b.anchors).toEqual([]);
        expect(b.polygons).toEqual([]);
        continue;
      }
      expect(b.anchors.length).toBeGreaterThan(0);
      for (const anchor of b.anchors) {
        const p = projectToCanvas(anchor.lon, anchor.lat, DATA.backdrop);
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(DATA.backdrop.width);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(DATA.backdrop.height);
      }
      expect(b.polygons.length).toBeGreaterThan(0);
      for (const polygon of b.polygons) {
        expect(polygon.length).toBeGreaterThanOrEqual(3);
        for (const [lon, lat] of polygon) {
          const p = projectToCanvas(lon, lat, DATA.backdrop);
          expect(p.x).toBeGreaterThanOrEqual(-2);
          expect(p.x).toBeLessThanOrEqual(DATA.backdrop.width + 2);
          expect(p.y).toBeGreaterThanOrEqual(-2);
          expect(p.y).toBeLessThanOrEqual(DATA.backdrop.height + 2);
        }
      }
    }
    expect(statuses).toEqual(new Set(['опознан', 'предположительно', 'не опознан']));

    const allEntries = DATA.boundaries.flatMap((b) => b.entries);
    const expectedEntries = [
      ...Array.from({ length: 33 }, (_, i) => `№ ${i + 1}`),
      '№ 32*',
      ...Array.from({ length: 16 }, (_, i) => `№ ${i + 34}`),
      '№ 33*',
      '№ 49а',
      '№ 49а*',
      ...Array.from({ length: 41 }, (_, i) => `№ ${i + 50}`),
      '№ 100*',
      '№ 101',
      '№ 102',
      '№ 110*',
      ...Array.from({ length: 7 }, (_, i) => `№ ${i + 103}`),
    ].sort();
    expect(allEntries).toHaveLength(105);
    expect([...allEntries].sort()).toEqual(expectedEntries);
    const allVillageNames = DATA.boundaries.flatMap((b) => b.villageNames);
    expect(allVillageNames).toHaveLength(105);
    expect([...allVillageNames].sort()).toEqual(
      [...layerNames, ...verkhNames, ...surLayerNames].sort(),
    );

    const byId = new Map(DATA.boundaries.map((b) => [b.id, b]));
    for (const [id, entries] of [
      ['kechyusheva-urusova', ['№ 2', '№ 3']],
      ['chukaly-selishcha', ['№ 12', '№ 13']],
      ['orzhadeeva-polyana', ['№ 18', '№ 19']],
      ['zaozerskaya-novat', ['№ 28', '№ 29']],
      ['tarasova', ['№ 32*', '№ 32']],
      ['poradeeva-dubenka', ['№ 38', '№ 39']],
      ['lobaski-ineleya-boltaeva', ['№ 40', '№ 41', '№ 42']],
      ['poldaseva-papuleva', ['№ 44', '№ 45']],
      ['poramzin', ['№ 49а']],
      ['kendya', ['№ 49а*']],
    ] as const) {
      expect(byId.get(id)?.entries).toEqual([...entries]);
    }
    const tarasova = byId.get('tarasova')!;
    expect(tarasova.pages).toBe('с. 146–148');
    expect(tarasova.villageNames).toEqual(['Тарасова', 'Пиченея, Пахмусова тож']);
    const maresevo = byId.get('maresevo-card')!;
    expect(maresevo.geometry).toBe('none');
    expect(maresevo.anchors).toEqual([]);
    expect(maresevo.polygons).toEqual([]);
    expect(maresevo.note).toContain('межи');

    function hydronym(id: string, oldName: string) {
      const found = byId.get(id)?.hydronyms.find((h) => h.old === oldName);
      expect(found, `${id}: ${oldName}`).toBeDefined();
      return found!;
    }
    expect(hydronym('staraya-baeva', 'Алатырь')).toMatchObject({
      modern: 'Алатырь',
      status: 'опознан',
    });
    expect(hydronym('permeyeva', 'Азанка (Заня, Азаня)')).toMatchObject({
      modern: 'Азанка',
      status: 'опознан',
    });
    expect(hydronym('bakshandino', 'Малая Медяна')).toMatchObject({
      modern: 'Малая Медяна',
      status: 'опознан',
    });
    expect(hydronym('ordatovo', 'Уноровлея')).toMatchObject({
      modern: 'Норелей',
      status: 'опознан',
    });
    expect(hydronym('pozharka', 'Пьяна')).toMatchObject({
      modern: 'Пьяна',
      status: 'опознан',
    });

    // Верхолатырская мордва (№ 33*–49, 49а, 49а*): 15 записей, 11 dashed / 4 none.
    const g2 = DATA.boundaries.slice(29, 44);
    expect(g2.map((b) => b.id)).toEqual([
      'pichevel', 'lunga', 'novaya-baeva', 'tarkhanova', 'elaeva', 'poradeeva-dubenka',
      'lobaski-ineleya-boltaeva', 'tazhneya', 'poldaseva-papuleva', 'kochkurova',
      'baeva', 'ichaly', 'kolaseva', 'poramzin', 'kendya',
    ]);
    expect(g2.filter((b) => b.geometry === 'dashed')).toHaveLength(11);
    expect(g2.filter((b) => b.geometry === 'none')).toHaveLength(4);
    const allowedSources = new Set([
      'OSM (современная карта)',
      'OSM, сопоставление предварительное',
      'издание 2017 г.; в OSM не найдено',
    ]);
    const g2Statuses = new Set<string>();
    for (const b of g2) {
      for (const h of b.hydronyms) {
        expect(h.source).not.toContain('ПГМ');
        expect(allowedSources.has(h.source)).toBe(true);
        g2Statuses.add(h.status);
      }
    }
    expect(g2Statuses).toEqual(new Set(['опознан', 'предположительно', 'не опознан']));

    // № 33* Пичевель — собственной межи нет, контур не строится.
    const pic = byId.get('pichevel')!;
    expect(pic.pages).toBe('с. 149');
    expect(pic.title).toBe('Пичевель');
    expect(pic.villageNames).toEqual(['Пичевель']);
    expect(pic.geometry).toBe('none');
    expect(pic.confidence).toBe('низкая');
    expect(pic.quote).toBe('Деревня Пичевель, на реке на Пичевеле, Лунгинсково беляка, а в ней мордва');
    expect(hydronym('pichevel', 'Пичевель').status).toBe('не опознан');
    expect(pic.note).toContain('Собственной «А межи» в статье № 33* нет');
    expect(pic.note).toContain('Гераклитов (№ 116) не приурочивает');
    expect(pic.note.endsWith('Контур не строится.')).toBe(true);

    // № 34 Лунга — Алатырь опознан, остальные гидронимы нет.
    const lun = byId.get('lunga')!;
    expect(lun.pages).toBe('с. 149–150');
    expect(lun.geometry).toBe('dashed');
    expect(lun.confidence).toBe('средняя');
    expect(lun.anchors.map((a) => a.name).sort()).toEqual(['Алатырь', 'Лунга']);
    expect(hydronym('lunga', 'Алатырь (Алаторь)')).toMatchObject({
      modern: 'Алатырь',
      status: 'опознан',
      source: 'OSM (современная карта)',
    });
    for (const name of ['Лунга', 'Невлея', 'Пузам (Пумзав)', 'Пой помра']) {
      expect(hydronym('lunga', name).status).toBe('не опознан');
    }

    // № 35 Новая Баева — привязка к Старой Баевой предположительная, Вяжня → Вежня.
    const nb = byId.get('novaya-baeva')!;
    expect(nb.pages).toBe('с. 150–151');
    expect(nb.title).toBe('Новая Баева');
    expect(nb.geometry).toBe('dashed');
    expect(nb.confidence).toBe('низкая');
    expect(nb.anchors.find((a) => a.name === 'Новая Баева')?.modern).toBe(
      'Старое Баево (предположительно)',
    );
    expect(hydronym('novaya-baeva', 'Вяжня')).toMatchObject({
      modern: 'Вежня',
      status: 'предположительно',
      source: 'OSM, сопоставление предварительное',
    });
    for (const name of ['Скалона', 'Куря Кергка', 'Скало Отменская вершина']) {
      expect(hydronym('novaya-baeva', name).status).toBe('не опознан');
    }

    // № 36 Тарханова — Вежня (Вежнуя) опознана, точной привязки деревни нет.
    const tar = byId.get('tarkhanova')!;
    expect(tar.pages).toBe('с. 151–152');
    expect(tar.geometry).toBe('dashed');
    expect(tar.confidence).toBe('низкая');
    expect(tar.anchors.map((a) => a.name).sort()).toEqual(['Вежня (Вежнуя)', 'Нуя', 'Тарханова']);
    expect(hydronym('tarkhanova', 'Вежня (Вежнуя)')).toMatchObject({
      modern: 'Вежня',
      status: 'опознан',
    });
    for (const name of ['Устьня', 'Розгомолатка', 'Инелея']) {
      expect(hydronym('tarkhanova', name).status).toBe('не опознан');
    }
    expect(tar.note).toContain('Гераклитов № 144–146');

    // № 37 Елаева — ошибочные вставки из сносок; Вежня опознана.
    const ela = byId.get('elaeva')!;
    expect(ela.pages).toBe('с. 152–153');
    expect(ela.geometry).toBe('dashed');
    expect(ela.confidence).toBe('низкая');
    expect(ela.anchors.map((a) => a.name).sort()).toEqual(['Вежня', 'Елаева']);
    expect(hydronym('elaeva', 'Вежня').status).toBe('опознан');
    for (const name of ['Ломзелея', 'Розголомалатка']) {
      expect(hydronym('elaeva', name).status).toBe('не опознан');
    }
    expect(ela.note).toContain('ошибочные вставки из сносок');
    expect(ela.note).toContain('А межа деревни Елаевой');
    expect(ela.note.endsWith('Контур условный (пунктир), не архивная межа.')).toBe(true);

    // № 38+39 Порадеева и Дубенка — общая межа под № 39.
    const pd = byId.get('poradeeva-dubenka')!;
    expect(pd.pages).toBe('с. 153–154');
    expect(pd.title).toBe('Порадеева и Дубенка');
    expect(pd.villageNames).toEqual(['Порадеева', 'Дубенка']);
    expect(pd.quote).toContain('А межа деревни Порадеевой мордве земле');
    expect(pd.note).toContain('напечатана под № 39');
    expect(hydronym('poradeeva-dubenka', 'Нуя').status).toBe('опознан');
    for (const name of ['Корнаслея', 'Томаева (Тумаевка)']) {
      expect(hydronym('poradeeva-dubenka', name).status).toBe('не опознан');
    }

    // № 40+41+42 Лобаски, Инелея и Болтаева — общая межа из блока № 43.
    const lib = byId.get('lobaski-ineleya-boltaeva')!;
    expect(lib.pages).toBe('с. 154–155');
    expect(lib.title).toBe('Лобаски, Инелея и Болтаева');
    expect(lib.villageNames).toEqual(['Лобаски', 'Инелея', 'Болтаева, Куря тож']);
    expect(lib.quote).toContain('А межа лобаскинской и инелеевской мордвы земля');
    expect(lib.note).toContain('в блоке № 43');
    expect(lib.note).toContain('относится к № 40–42');
    expect(hydronym('lobaski-ineleya-boltaeva', 'Нуя').status).toBe('опознан');
    expect(hydronym('lobaski-ineleya-boltaeva', 'Куря').status).toBe('опознан');
    for (const name of ['Уртолея', 'Корнослея (Корнослея крутая)']) {
      expect(hydronym('lobaski-ineleya-boltaeva', name).status).toBe('не опознан');
    }

    // № 43 Тажнея — без собственной межи (текст в блоке относится к № 40–42).
    const taz = byId.get('tazhneya')!;
    expect(taz.pages).toBe('с. 155–156');
    expect(taz.title).toBe('Тажнея');
    expect(taz.villageNames).toEqual(['Тажнея']);
    expect(taz.geometry).toBe('none');
    expect(taz.confidence).toBe('низкая');
    expect(taz.quote).toBe('Деревня Тажнея на речке на Малом Мушталее, а в ней мордва');
    expect(hydronym('tazhneya', 'Малый Мушталей').status).toBe('не опознан');
    expect(taz.note).toContain('относится к № 40–42');
    expect(taz.note.endsWith('Контур не строится.')).toBe(true);

    // № 44+45 Полдасева и Папулева — общая межа под № 45, Алатырь опознан.
    const pp = byId.get('poldaseva-papuleva')!;
    expect(pp.pages).toBe('с. 156–157');
    expect(pp.title).toBe('Полдасева и Папулева');
    expect(pp.villageNames).toEqual(['Полдасева', 'Папулева']);
    expect(pp.quote).toContain('А межа деревни Полдасевы да деревни Папулевой мордвы');
    expect(pp.note).toContain('напечатана под № 45');
    expect(pp.anchors.map((a) => a.name).sort()).toEqual(['Алатырь', 'Папулева', 'Полдасева']);
    expect(hydronym('poldaseva-papuleva', 'Алатырь (Олаторь)')).toMatchObject({
      modern: 'Алатырь',
      status: 'опознан',
    });
    for (const name of ['Печенедизя', 'Свечаевская']) {
      expect(hydronym('poldaseva-papuleva', name).status).toBe('не опознан');
    }

    // № 46 Кочкурова — межа есть, но все урочища не опознаны, контур не строится.
    const koch = byId.get('kochkurova')!;
    expect(koch.pages).toBe('с. 157–158');
    expect(koch.title).toBe('Кочкурова');
    expect(koch.villageNames).toEqual(['Кочкурова']);
    expect(koch.geometry).toBe('none');
    expect(koch.confidence).toBe('низкая');
    expect(koch.quote).toContain('А межа деревни Кочкуровой мордвы земля');
    expect(hydronym('kochkurova', 'Алатырь (Алаторь)').status).toBe('опознан');
    for (const name of ['Келдя', 'Охтар Потьма']) {
      expect(hydronym('kochkurova', name).status).toBe('не опознан');
    }
    expect(koch.note).toContain('все названные в ней урочища не опознаны');
    expect(koch.note).toContain('Гераклитов (№ 77) не приурочивает');
    expect(koch.note.endsWith('Контур не строится.')).toBe(true);

    // № 47 Баева — Инзора предположительно Инсар, контур условный.
    const bae = byId.get('baeva')!;
    expect(bae.pages).toBe('с. 158–159');
    expect(bae.title).toBe('Баева');
    expect(bae.villageNames).toEqual(['Баева']);
    expect(bae.geometry).toBe('dashed');
    expect(bae.confidence).toBe('средняя');
    expect(bae.anchors.map((a) => a.name).sort()).toEqual(['Баева', 'Инзора']);
    expect(hydronym('baeva', 'Инзора (Инзера)')).toMatchObject({
      modern: 'Инсар',
      status: 'предположительно',
    });
    expect(hydronym('baeva', 'Мертенгалевский ржавец').status).toBe('не опознан');

    // № 48 Ичалы — Мокрая Кемня предположительно Кемлятка, Алатырь опознан.
    const ich = byId.get('ichaly')!;
    expect(ich.pages).toBe('с. 159');
    expect(ich.title).toBe('Ичалы');
    expect(ich.villageNames).toEqual(['Ичалы']);
    expect(ich.geometry).toBe('dashed');
    expect(ich.confidence).toBe('средняя');
    expect(ich.anchors.map((a) => a.name).sort()).toEqual(['Алатырь', 'Ичалы', 'Кемня']);
    expect(hydronym('ichaly', 'Мокрая Кемня')).toMatchObject({
      modern: 'Кемлятка',
      status: 'предположительно',
    });
    expect(hydronym('ichaly', 'Алатырь (Алаторь)').status).toBe('опознан');
    for (const name of ['Кислое озеро', 'Кемня Сухая']) {
      expect(hydronym('ichaly', name).status).toBe('не опознан');
    }

    // № 49 Коласева — собственной межи нет, контур не строится.
    const kol = byId.get('kolaseva')!;
    expect(kol.pages).toBe('с. 159');
    expect(kol.title).toBe('Коласева');
    expect(kol.villageNames).toEqual(['Коласева, Тетингеева тож']);
    expect(kol.geometry).toBe('none');
    expect(kol.confidence).toBe('низкая');
    expect(kol.quote).toBe('Деревня Коласева, Тетингеева тож, на реке на Алаторе, а в ней мордва');
    expect(hydronym('kolaseva', 'Алатырь (Олаторь)').status).toBe('опознан');
    expect(kol.note).toContain('Собственной «А межи» в статье № 49 нет');
    expect(kol.note).toContain('Починок Порамзин на Стумлее');
    expect(kol.note.endsWith('Контур не строится.')).toBe(true);

    // № 49а Починок Порамзин — отдельная запись; цитата по меже починка.
    const por = byId.get('poramzin')!;
    expect(por.pages).toBe('с. 159–161');
    expect(por.title).toBe('Починок Порамзин');
    expect(por.villageNames).toEqual(['Починок Порамзин']);
    expect(por.geometry).toBe('dashed');
    expect(por.confidence).toBe('средняя');
    expect(por.quote).toContain('А межа Порамзина починка с порадеевскою да з дубенскою мордвою');
    expect(por.quote).toContain('Нико нова грань');
    expect(por.quote).toContain('[…]');
    expect(por.quote).toContain('(Л. 74 об.)');
    expect(por.anchors.map((a) => a.name).sort()).toEqual(['Дубенка', 'Нуя', 'Порадеева', 'Починок Порамзин']);
    expect(hydronym('poramzin', 'Нуя').status).toBe('опознан');
    for (const name of ['Стумлея', 'Тумаевка (Тумоевка)']) {
      expect(hydronym('poramzin', name).status).toBe('не опознан');
    }
    expect(por.note).toContain('два разных блока «А межа»');
    expect(por.note).toContain('посопному полю');
    expect(por.note).toContain('PDFPAGE 162');

    // № 49а* Кендя — отдельная запись; Алатырь опознан, Пеля и Глухое озеро нет.
    const ken = byId.get('kendya')!;
    expect(ken.pages).toBe('с. 161');
    expect(ken.title).toBe('Кендя');
    expect(ken.villageNames).toEqual(['Кендя']);
    expect(ken.geometry).toBe('dashed');
    expect(ken.confidence).toBe('средняя');
    expect(ken.quote).toContain('А межа той пустоши от Богдана да от Силы Степановых');
    expect(ken.anchors.map((a) => a.name).sort()).toEqual(['Алатырь', 'Кендя']);
    expect(hydronym('kendya', 'Алатырь (Олаторь)').status).toBe('опознан');
    for (const name of ['Пеля', 'Глухое озеро']) {
      expect(hydronym('kendya', name).status).toBe('не опознан');
    }
    expect(ken.note).toContain('запустела');
    expect(ken.note).toContain('121 г.');
    expect(ken.note).toContain('Гераклитов (№ 57)');

    for (const revision of DATA.revisions) {
      expect(boundariesForRevision(DATA.boundaries, revision.id)).toHaveLength(
        revision.id === 'r1624' ? 82 : 0,
      );
    }
  });

  it('contains the 38 mezhii of the Verkhosurskaya group in the 1624-26 layer', () => {
    const g3 = DATA.boundaries.slice(44);
    expect(g3).toHaveLength(38);
    expect(g3.map((b) => b.id)).toEqual([
      'staraya-kirzyat', 'naletevo', 'saynina', 'turgakova', 'kobaeva', 'sabancheeva',
      'olovovy', 'povodimovo', 'ardatovo', 'nogaeva-beremkshino', 'staraya-morga',
      'chindyanova', 'novoe-syreseva', 'alemesheva', 'mokshazrova', 'momadyshova',
      'chornovo-poramzy', 'shugurova', 'poyberdina', 'neymany', 'chemakina',
      'novoe-ardatovo', 'kotyakova', 'staraya-totarova', 'novaya-tatarova',
      'kobaeva-suchaleeva', 'bosela', 'syreseva-pichevura', 'kergudy', 'mokshazrovskaya',
      'kulyasov', 'novaya-povodimova', 'pechyuara', 'shichevatova', 'bazhenkova',
      'yakovlevskaya', 'mamurova', 'ormaneeva',
    ]);
    expect(g3.filter((b) => b.geometry === 'dashed')).toHaveLength(14);
    expect(g3.filter((b) => b.geometry === 'none')).toHaveLength(24);
    expect(
      g3.every(
        (b) => b.group === 'verkhosurskaya' && b.stan === 'verkhosursky' && b.color === '#b23a48',
      ),
    ).toBe(true);
    const allowedSources = new Set([
      'OSM (современная карта)',
      'OSM, сопоставление предварительное',
      'издание 2017 г.; в OSM не найдено',
    ]);
    const g3Statuses = new Set<string>();
    for (const b of g3) {
      expect(b.quote.trim()).not.toBe('');
      expect(b.villageNames.length).toBeGreaterThan(0);
      for (const h of b.hydronyms) {
        expect(h.source).not.toContain('ПГМ');
        expect(allowedSources.has(h.source)).toBe(true);
        g3Statuses.add(h.status);
      }
    }
    expect(g3Statuses).toEqual(new Set(['опознан', 'предположительно', 'не опознан']));

    const byId = new Map(g3.map((b) => [b.id, b]));
    function hydronym(id: string, oldName: string) {
      const found = byId.get(id)?.hydronyms.find((h) => h.old === oldName);
      expect(found, `${id}: ${oldName}`).toBeDefined();
      return found!;
    }

    // № 50 Старая Кирзять — без собственной межи, Ошня предположительно Ашня.
    const sk = byId.get('staraya-kirzyat')!;
    expect(sk.pages).toBe('с. 161–162');
    expect(sk.title).toBe('Старая Кирзять');
    expect(sk.geometry).toBe('none');
    expect(sk.anchors).toEqual([]);
    expect(sk.polygons).toEqual([]);
    expect(sk.quote).toBe(
      'Деревня Старая Кирзять, на речке на Ошне, Кельдюшевсково беляка, а в ней мордва',
    );
    expect(hydronym('staraya-kirzyat', 'Ошня')).toMatchObject({
      modern: 'Ашня',
      status: 'предположительно',
      source: 'OSM, сопоставление предварительное',
    });
    expect(sk.note.endsWith('Контур не строится.')).toBe(true);

    // № 51 Налетево — межа есть, но надёжных опор для контура нет.
    const nal = byId.get('naletevo')!;
    expect(nal.geometry).toBe('none');
    expect(nal.quote.startsWith('А межа налетевской мордвы земле от речки от Ашны')).toBe(true);
    expect(nal.note).toContain('Налитово');
    expect(nal.note.endsWith('Контур не строится.')).toBe(true);
    expect(hydronym('naletevo', 'Ашня (Ошня)')).toMatchObject({
      modern: 'Ашня',
      status: 'опознан',
    });

    // № 52 Сайнина — Сайнино exact, Большая Порамза предположительно Промза.
    const say = byId.get('saynina')!;
    expect(say.entries).toEqual(['№ 52']);
    expect(say.title).toBe('Сайнина, Кирдяпина тож');
    expect(say.geometry).toBe('dashed');
    expect(say.confidence).toBe('средняя');
    expect(say.polygons[0]).toHaveLength(8);
    expect(say.anchors.map((a) => a.name).sort()).toEqual(['Порамза', 'Сайнина']);
    expect(hydronym('saynina', 'Большая Порамза')).toMatchObject({
      modern: 'Промза',
      status: 'предположительно',
    });
    expect(say.note.endsWith('Контур условный (пунктир), не архивная межа.')).toBe(true);

    // № 59+60 Ногаева и Беремкшино — общая межа под № 60, контур не строится.
    const nb = byId.get('nogaeva-beremkshino')!;
    expect(nb.entries).toEqual(['№ 59', '№ 60']);
    expect(nb.title).toBe('Ногаева, Чюлпаново тож, и Беремкшино');
    expect(nb.villageNames).toEqual(['Ногаева, Чюлпаново тож', 'Беремкшино']);
    expect(nb.geometry).toBe('none');
    expect(nb.quote.startsWith('А межа деревни Ногаевы и выставкам')).toBe(true);
    expect(nb.note).toContain('напечатана под № 60');
    expect(nb.note.endsWith('Контур не строится.')).toBe(true);

    // № 76–82 Чемакина и выставки — общая межа под № 81; 7 деревень, 13 гидронимов.
    const che = byId.get('chemakina')!;
    expect(che.entries).toEqual(['№ 76', '№ 77', '№ 78', '№ 79', '№ 80', '№ 81', '№ 82']);
    expect(che.title).toBe(
      'Чемакина, Комарко, Чендаева, Полатово, Арыково, Велмисев и Новое Комарки',
    );
    expect(che.geometry).toBe('dashed');
    expect(che.confidence).toBe('низкая');
    expect(che.polygons[0]).toHaveLength(21);
    expect(che.hydronyms).toHaveLength(13);
    expect(hydronym('chemakina', 'Сура')).toMatchObject({ modern: 'Сура', status: 'опознан' });
    expect(hydronym('chemakina', 'Малая Сура')).toMatchObject({
      modern: 'Сура',
      status: 'предположительно',
    });
    expect(hydronym('chemakina', 'Крондошаша').status).toBe('не опознан');
    expect(che.note.endsWith('Контур условный (пунктир), не архивная межа.')).toBe(true);

    // № 100*+101 Кергуды и Новые Кергуды — общая межа под № 101, контур расширен на ЮВ.
    const ker = byId.get('kergudy')!;
    expect(ker.entries).toEqual(['№ 100*', '№ 101']);
    expect(ker.title).toBe('Кергуды и Новые Кергуды');
    expect(ker.geometry).toBe('dashed');
    expect(ker.polygons[0]).toEqual([
      [45.748, 54.211], [45.754, 54.223], [45.772, 54.230], [45.792, 54.228],
      [45.810, 54.206], [45.803, 54.195], [45.790, 54.193], [45.778, 54.195],
      [45.764, 54.198], [45.750, 54.203],
    ]);
    expect(ker.anchors.map((a) => a.name).sort()).toEqual([
      'Кергуды (Новые Кергуды)',
      'Кша',
      'Семилейка',
    ]);
    expect(hydronym('kergudy', 'Семилейка')).toMatchObject({
      modern: 'Семилейка',
      status: 'опознан',
    });
    expect(ker.note.endsWith('Контур условный (пунктир), не архивная межа.')).toBe(true);

    // № 103–109 — только перечень отсутствующих деревень (с. 116), без статей и меж.
    const perechen = [
      'novaya-povodimova', 'pechyuara', 'shichevatova', 'bazhenkova',
      'yakovlevskaya', 'mamurova', 'ormaneeva',
    ];
    expect(perechen.map((id) => byId.get(id)!.pages)).toEqual(
      Array(7).fill('перечень, с. 116'),
    );
    expect(byId.get('novaya-povodimova')!.quote).toBe('103. Новая Поводимова');
    expect(byId.get('ormaneeva')!.entries).toEqual(['№ 109']);
    for (const id of perechen) {
      const rec = byId.get(id)!;
      expect(rec.geometry).toBe('none');
      expect(rec.anchors).toEqual([]);
      expect(rec.polygons).toEqual([]);
      expect(rec.quote.trim()).not.toBe('');
      expect(rec.note).toBe(
        'В перечне отсутствующих деревень (с. 116) без статьи и межи; у Гераклитова статьи нет, '
        + 'в позднейших списках 1671–1762 гг. не значится. Контур не строится.',
      );
    }
  });

  it('contains the reconstructed 1624 uyezd border', () => {
    expect(DATA.uyezds).toHaveLength(1);
    const uyezd = DATA.uyezds[0];
    expect(uyezd.id).toBe('alatyr-uezd');
    expect(uyezd.revision).toBe('r1624');
    expect(uyezd.title.trim()).not.toBe('');
    expect(uyezd.source).toContain('Гераклитова');
    expect(uyezd.source).toContain('2017');
    expect(uyezd.disclaimer).toContain('не архивная межа');
    expect(uyezd.disclaimer).toContain('не современная административная граница');
    expect(uyezd.note).toContain('Райка');
    expect(uyezd.note).toContain('Панша');
    expect(uyezd.note).toContain('Озерки');
    expect(uyezd.areaKm2).toBe(15100.3);
    expect(uyezd.ring).toHaveLength(1894);
    expect(uyezd.ring[0]).not.toEqual(uyezd.ring[uyezd.ring.length - 1]);
    expect(uyezd.anchors).toHaveLength(12);
    for (const anchor of uyezd.anchors) {
      expect(anchor.name.trim()).not.toBe('');
      expect(anchor.modern.trim()).not.toBe('');
      const p = projectToCanvas(anchor.lon, anchor.lat, DATA.backdrop);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(DATA.backdrop.width);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(DATA.backdrop.height);
    }
    for (const [lon, lat] of uyezd.ring) {
      const p = projectToCanvas(lon, lat, DATA.backdrop);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(DATA.backdrop.width);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(DATA.backdrop.height);
    }
    for (const revision of DATA.revisions) {
      expect(uyezdsForRevision(DATA.uyezds, revision.id)).toHaveLength(
        revision.id === 'r1624' ? 1 : 0,
      );
    }
  });

  it('contains the 218 bortnye uhozhya records of the 1624-26 book without invented geometry or areas', () => {
    expect(DATA.bortnye).toHaveLength(218);
    const OLD_BORT_IDS = [
      'bort-158',
      'bort-159',
      'bort-160',
      'bort-161',
      'bort-162',
      'bort-181',
      'bort-166',
      'bort-167',
      'bort-168',
      'bort-219',
    ];
    const OLD_BORT_NUMS = new Set([158, 159, 160, 161, 162, 181, 166, 167, 168, 219]);
    expect(DATA.bortnye.map((b) => b.id)).toEqual([
      ...OLD_BORT_IDS,
      ...Array.from({ length: 220 }, (_, i) => i + 1)
        .filter((n) => n !== 66 && n !== 92 && !OLD_BORT_NUMS.has(n))
        .map((n) => `bort-${n}`),
    ]);
    expect(DATA.bortnye.slice(0, 10).map((b) => b.entries)).toEqual([
      ['№ 158'],
      ['№ 159'],
      ['№ 160'],
      ['№ 161'],
      ['№ 162'],
      ['№ 181'],
      ['№ 166'],
      ['№ 167'],
      ['№ 168'],
      ['№ 219'],
    ]);
    expect(DATA.bortnye.slice(0, 10).map((b) => b.pages)).toEqual([
      'с. 316–317',
      'с. 317',
      'с. 317–318',
      'с. 318–319',
      'с. 319–320',
      'с. 333',
      'с. 323–324',
      'с. 324',
      'с. 324–325',
      'с. 349–350',
    ]);
    expect(DATA.bortnye.slice(0, 10).map((b) => b.group)).toEqual([
      'syresi',
      'syresi',
      'syresi',
      'syresi',
      'syresi',
      'syresi',
      'napolnoye',
      'napolnoye',
      'napolnoye',
      'napolnoye',
    ]);
    expect(DATA.bortnye.slice(0, 10).map((b) => b.color)).toEqual([
      '#8a5a2b',
      '#8a5a2b',
      '#8a5a2b',
      '#8a5a2b',
      '#8a5a2b',
      '#8a5a2b',
      '#6b7a1f',
      '#6b7a1f',
      '#6b7a1f',
      '#6b7a1f',
    ]);
    for (const b of DATA.bortnye.slice(10)) {
      const num = Number(b.id.slice(5));
      expect(b.id).toMatch(/^bort-\d+$/);
      expect(b.entries).toEqual([`№ ${num}`]);
      expect(b.pages).toMatch(/^с\. \d+(–\d+)?$/);
    }
    const groupOf = (group: string) => DATA.bortnye.filter((b) => b.group === group);
    const syresi = groupOf('syresi');
    const napolnoye = groupOf('napolnoye');
    const verkhosursky = groupOf('verkhosursky');
    const verkhalatyrsky = groupOf('verkhalatyrsky');
    const nizsurskyOther = groupOf('nizsursky');
    expect(syresi).toHaveLength(6);
    expect(napolnoye).toHaveLength(4);
    expect(verkhosursky.map((b) => b.id)).toEqual(
      Array.from({ length: 47 }, (_, i) => `bort-${i + 1}`),
    );
    expect(
      verkhosursky.every((b) => b.color === '#2a9d8f' && b.stan === 'verkhosursky'),
    ).toBe(true);
    expect(verkhosursky.every((b) => b.revision === 'r1624')).toBe(true);
    expect(verkhalatyrsky.map((b) => b.id)).toEqual([
      ...Array.from({ length: 18 }, (_, i) => `bort-${48 + i}`),
      ...Array.from({ length: 19 }, (_, i) => `bort-${67 + i}`),
    ]);
    expect(
      verkhalatyrsky.every((b) => b.color === '#d97706' && b.stan === 'verkhalatyrsky'),
    ).toBe(true);
    expect(verkhalatyrsky.every((b) => b.revision === 'r1624')).toBe(true);
    expect(nizsurskyOther).toHaveLength(124);
    expect(
      nizsurskyOther.every((b) => b.color === '#c026d3' && b.stan === 'nizsursky'),
    ).toBe(true);
    expect(
      nizsurskyOther.every((b) => {
        const num = Number(b.id.slice(5));
        return num >= 86 && num <= 220 && num !== 92 && !OLD_BORT_NUMS.has(num);
      }),
    ).toBe(true);
    expect([
      syresi.length,
      napolnoye.length,
      verkhosursky.length,
      verkhalatyrsky.length,
      nizsurskyOther.length,
    ].reduce((a, b) => a + b, 0)).toBe(DATA.bortnye.length);
    expect([...new Set(DATA.bortnye.map((b) => b.group))].sort()).toEqual([
      'napolnoye',
      'nizsursky',
      'syresi',
      'verkhalatyrsky',
      'verkhosursky',
    ]);

    const stanLayer = new Map<string, Set<string>>();
    for (const stan of rev(1624).stany) {
      stanLayer.set(stan.id, new Set(stan.villages.map((v) => v.name)));
    }
    const extraVillages: Record<string, string[]> = {
      verkhosursky: [
        'Кирдяево',
        'Кожарок',
        'Коржерок',
        'Кши',
        'Не указана',
        'Нейманы',
        'Новые Нейманы',
        'Пермис',
        'Порамзино Городище',
        'Сайнины выставки',
        'Сары Бахтина',
        'Сары Бахтина Лашинскова беляка',
        'Торханова',
      ],
      verkhalatyrsky: [
        'Болдина выставка',
        'Кендя',
        'Кергуды',
        'Кергуцкая выставка',
        'Малая Кергуда',
        'Новые Кергуды',
        'Поводимово',
        'Резоватова',
        'Собанчеева',
        'Старые Кергуды',
        'Тургакова',
      ],
      nizsursky: [
        'Альмешева',
        'Атрачю',
        'Ахтышева',
        'Баевская выставка',
        'Баинзерская выставка',
        'Елаева',
        'Игнатова',
        'Кергуды',
        'Кирдяева',
        'Кобаева',
        'Коласева, Тетингеева тож',
        'Коржерок',
        'Кормаки',
        'Кутасова',
        'Кучюмова',
        'Лобаски',
        'Мокшазарова',
        'Мокшазоровская',
        'Не указана',
        'Новая Баева',
        'Новые Нейманы',
        'Ногаева',
        'Пичевель',
        'Поводимово',
        'Подгородная',
        'Поева',
        'Пойбердина',
        'Полатово',
        'Польская',
        'Старая Кирзять',
        'Старая Морга',
        'Старые Нейманы',
        'Стемас',
        'Татарова',
        'Челдяева',
        'Чемакина',
        'Чеманина',
        'Чорново Порамзы',
        'Чёрная Парамза',
        'Шигай',
        'Шичеватова',
        'Шугурова',
        'Щуватова Полянка',
      ],
    };
    const statuses = new Set<string>();
    for (const b of DATA.bortnye) {
      expect(b.revision).toBe('r1624');
      expect(b.title.trim()).not.toBe('');
      expect(b.quote.trim().length).toBeGreaterThan(100);
      expect(b.quote).not.toMatch(/Мордовский фронтир|Книги письма и меры|PDFPAGE/);
      expect(b.quote).not.toContain('\n');
      expect(b.note).toContain('Контур и площадь не определяются');
      expect(b.villageNames.length).toBeGreaterThan(0);
      expect(new Set(b.villageNames).size).toBe(b.villageNames.length);
      const own = stanLayer.get(b.stan) ?? new Set<string>();
      const extra = new Set(extraVillages[b.stan] ?? []);
      for (const name of b.villageNames) {
        expect(own.has(name) || extra.has(name), `${b.id}: ${b.stan}/${name}`).toBe(true);
      }
      expect(b.holders.length).toBeGreaterThan(0);
      expect(b.uhozhya.length).toBeGreaterThan(0);
      expect(b.holders.every((value) => value.trim() !== '')).toBe(true);
      expect(b.uhozhya.every((value) => value.trim() !== '')).toBe(true);
      expect('geometry' in b).toBe(false);
      expect('anchors' in b).toBe(false);
      expect('polygons' in b).toBe(false);
      expect('areaKm2' in b).toBe(false);
      expect(b.hydronyms.length).toBeGreaterThan(0);
      for (const h of b.hydronyms) {
        expect(h.old.trim()).not.toBe('');
        expect(h.modern.trim()).not.toBe('');
        expect(h.source.trim()).not.toBe('');
        expect(['опознан', 'предположительно', 'не опознан']).toContain(h.status);
        statuses.add(h.status);
        if (h.status === 'не опознан') {
          expect(h.modern).toBe('не опознан');
        } else {
          expect(h.modern).not.toBe('не опознан');
        }
      }
    }
    expect(statuses).toEqual(new Set(['опознан', 'предположительно', 'не опознан']));
    expect(
      new Set(DATA.bortnye.slice(10).flatMap((b) => b.hydronyms.map((h) => h.status))),
    ).toEqual(new Set(['опознан', 'предположительно', 'не опознан']));
    for (const b of syresi) {
      expect(b.stan).toBe('nizsursky');
      expect(b.note).toContain('Пиняев');
      expect(b.note).toContain('Сыресева');
      expect(b.villageNames).toEqual(['Сыресева, а Тулупова тож']);
    }
    for (const b of napolnoye) {
      expect(b.stan).toBe('nizsursky');
      expect(b.villageNames).toEqual(['Нижняя']);
      expect(b.note).not.toContain('Пиняев');
      expect(b.note).not.toContain('ПГМ');
      for (const h of b.hydronyms) {
        expect(h.source).not.toContain('ПГМ');
      }
    }
    for (const b of [...verkhosursky, ...verkhalatyrsky, ...nizsurskyOther]) {
      expect(b.stan).toBe(b.group);
      expect(b.quote).not.toContain('[№ 66]');
      expect(b.quote).not.toContain('[№ 92]');
      expect(b.quote).not.toContain(' Стан Верхалатарской');
      expect(b.quote).not.toContain(' Стан Низсурскои');
      expect(b.quote.startsWith('(Л. 216)')).toBe(false);
      expect(b.note).not.toContain('ПГМ');
      for (const h of b.hydronyms) {
        expect(h.source).not.toContain('ПГМ');
      }
    }

    const byId = new Map(DATA.bortnye.map((b) => [b.id, b]));
    function hydronym(id: string, oldName: string) {
      const found = byId.get(id)?.hydronyms.find((h) => h.old === oldName);
      expect(found, `${id}: ${oldName}`).toBeDefined();
      return found!;
    }
    expect(hydronym('bort-158', 'Сура')).toMatchObject({ modern: 'Сура', status: 'опознан' });
    expect(hydronym('bort-158', 'Ичикса (Ичиксы)')).toMatchObject({
      modern: 'Ичиксы',
      status: 'опознан',
    });
    expect(hydronym('bort-160', 'Варижка (Варяжка, Варяжск)')).toMatchObject({
      modern: 'Варгалейка (Веряшка)',
      status: 'опознан',
    });
    const pichkerley = hydronym('bort-160', 'Пичкерлей (Пичкирлей, Пинкирелей)');
    expect(pichkerley).toMatchObject({ modern: 'Бездонка', status: 'предположительно' });
    expect(pichkerley.source).toContain('Пиняев');
    expect(hydronym('bort-161', 'Нуя')).toMatchObject({ modern: 'Нуя', status: 'опознан' });
    expect(hydronym('bort-162', 'Кили (Каля)')).toMatchObject({
      modern: 'Каля',
      status: 'опознан',
    });
    expect(hydronym('bort-181', 'Чеберчинская вершина')).toMatchObject({
      modern: 'Чеберчинка',
      status: 'предположительно',
    });
    expect(hydronym('bort-181', 'Кштырма')).toMatchObject({
      modern: 'Штырма',
      status: 'предположительно',
    });
    expect(hydronym('bort-181', 'Мудаев')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });

    expect(byId.get('bort-166')?.title).toBe('Тешнярской ухожей вверх Суры (д. Нижняя)');
    expect(byId.get('bort-166')?.uhozhya).toEqual(['Тешнярской']);
    expect(byId.get('bort-166')?.holders).toEqual([
      'Пахмус',
      'Чамзя',
      'Поведей Мелзин с детьми',
      'Тинкай Аленин',
    ]);
    expect(hydronym('bort-166', 'Сура')).toMatchObject({ modern: 'Сура', status: 'опознан' });
    expect(hydronym('bort-166', 'Ольховка (Елховка, Олховка)')).toMatchObject({
      modern: 'Елховка',
      status: 'предположительно',
    });
    expect(hydronym('bort-166', 'Тешняря (Тешнеря, Тешнерей)')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });
    expect(hydronym('bort-166', 'Кубатебя')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });
    expect(byId.get('bort-167')?.title).toBe('Ухожей без названия (д. Нижняя)');
    expect(byId.get('bort-167')?.uhozhya).toEqual(['Без названия']);
    expect(byId.get('bort-167')?.holders).toEqual([
      'Токтамыш Козанчеев',
      'Седной Чювашов',
      'Пуресь Тонгаев',
      'Худяк Сюктасев',
    ]);
    expect(byId.get('bort-167')?.note).toContain('название ухожья в источнике не указано');
    expect(hydronym('bort-167', 'Киша (устье Киши)')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });
    expect(hydronym('bort-167', 'Ракстрежня (Ракстрень, Ракстрезни)')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });
    expect(byId.get('bort-168')?.title).toBe(
      'Пиядемской, Вяжинской, Нусинской, Сатмабаламской и Коршанской ухожья (д. Нижняя)',
    );
    expect(byId.get('bort-168')?.uhozhya).toEqual([
      'Пиядемской',
      'Вяжинской',
      'Нусинской',
      'Сатмабаламской',
      'Коршанской',
    ]);
    expect(byId.get('bort-168')?.holders).toHaveLength(10);
    expect(byId.get('bort-168')?.holders).toContain('Орнай Учесев');
    expect(byId.get('bort-168')?.holders).toContain('Пиняш Волгушев');
    expect(hydronym('bort-168', 'Качерма')).toMatchObject({
      modern: 'Качерма',
      status: 'опознан',
    });
    expect(hydronym('bort-168', 'Нуя')).toMatchObject({ modern: 'Нуя', status: 'опознан' });
    expect(hydronym('bort-168', 'Саля (Сали)')).toMatchObject({
      modern: 'Саля',
      status: 'опознан',
    });
    expect(hydronym('bort-168', 'Кали (Каля)')).toMatchObject({
      modern: 'Каля',
      status: 'опознан',
    });
    expect(hydronym('bort-168', 'Ольховка (Елховка, Олховка)')).toMatchObject({
      modern: 'Елховка',
      status: 'предположительно',
    });
    expect(hydronym('bort-168', 'Вяжня')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });
    expect(hydronym('bort-168', 'Белая речка')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });
    expect(hydronym('bort-168', 'Киша (Киши, Кша)')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });
    expect(hydronym('bort-168', 'Свиная гора')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });
    expect(byId.get('bort-168')?.hydronyms.some((h) => h.old === 'Белое озеро')).toBe(false);
    expect(byId.get('bort-219')?.title).toBe(
      'Пораспичельской ухожей (д. Нижняя и д. Кирдяева)',
    );
    expect(byId.get('bort-219')?.uhozhya).toEqual(['Пораспичельской']);
    expect(byId.get('bort-219')?.holders).toEqual([
      'Тумак Келцатов — д. Нижняя',
      'Тиняйко Тогаев — д. Нижняя',
      'Бошай Кирдяев — д. Кирдяева',
    ]);
    expect(byId.get('bort-219')?.note).toContain('Кирдяев');
    expect(hydronym('bort-219', 'Темрезян (Темрезань)')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });
    expect(hydronym('bort-219', 'Белая Бордова')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });

    expect(byId.get('bort-1')).toMatchObject({
      group: 'verkhosursky',
      color: '#2a9d8f',
      stan: 'verkhosursky',
      title: 'Бортной ухожей без названия (д. Сары Бахтина)',
      entries: ['№ 1'],
      pages: 'с. 205',
      holders: ['Китай — сын Еналея Шугорова'],
      uhozhya: ['Без названия'],
      villageNames: ['Сары Бахтина'],
    });
    expect(byId.get('bort-1')?.quote.startsWith(
      'Деревни Сары Бахты со князь Еналея Шугорова',
    )).toBe(true);
    expect(byId.get('bort-1')?.quote.endsWith(
      'И оброк с тое вотчины платит тот же.',
    )).toBe(true);
    expect(byId.get('bort-1')?.note).not.toContain('Деревня в статье не названа');
    expect(hydronym('bort-1', 'не указан')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });

    expect(byId.get('bort-47')).toMatchObject({
      group: 'verkhosursky',
      color: '#2a9d8f',
      stan: 'verkhosursky',
      title: 'Мочаколской ухожей (деревня не указана)',
      entries: ['№ 47'],
      pages: 'с. 233',
      holders: [
        'Собайко Кумоняев',
        'Досай Вирясев',
        'Пахмус Вирясев',
        'Чиндяс Нороватов',
        'Отюш Вирясев',
        'Уракчей Видяев',
      ],
      uhozhya: ['Мочаколской'],
      villageNames: ['Не указана'],
    });
    expect(byId.get('bort-47')?.quote.endsWith('в ободу, написаны.')).toBe(true);
    expect(byId.get('bort-47')?.note).toContain('деревня в статье не названа');
    expect(hydronym('bort-47', 'Кудее')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });

    expect(byId.get('bort-65')).toMatchObject({
      group: 'verkhalatyrsky',
      color: '#d97706',
      stan: 'verkhalatyrsky',
      title: 'Сурской, Ведялбулак Буланской, Верзебуланской и др. ухожья (д. Порадеева)',
      entries: ['№ 65'],
      pages: 'с. 245–246',
      holders: [
        'Мурзай Волдосев',
        'Толгуш Отюшев',
        'Тарпай Мортасов',
        'Мучкомас Кельдюшев',
        'Миня Полатов с братьею и товарищами',
      ],
      uhozhya: ['Сурской', 'Ведялбулак Буланской', 'Верзебуланской', 'Опранерской'],
      villageNames: ['Порадеева'],
    });
    expect(byId.get('bort-65')?.quote.endsWith('в ободу, написаны.')).toBe(true);
    expect(hydronym('bort-65', 'Нуя')).toMatchObject({ modern: 'Нуя', status: 'опознан' });
    expect(hydronym('bort-65', 'Алатырь')).toMatchObject({
      modern: 'Алатырь',
      status: 'опознан',
    });

    expect(byId.get('bort-87')).toMatchObject({
      group: 'nizsursky',
      color: '#c026d3',
      stan: 'nizsursky',
      title: 'Чюкальской ухожей (д. Старая Чюкалы)',
      entries: ['№ 87'],
      pages: 'с. 264–265',
      holders: ['Укуч Козяшев', 'Сед Тюгаев', 'Сайгуш Текаев'],
      uhozhya: ['Чюкальской'],
      villageNames: ['Старая Чюкалы'],
    });
    expect(byId.get('bort-87')?.quote.startsWith('Тое ж деревни Старых Чюкал')).toBe(true);
    for (const [oldName, modern] of [
      ['Меня', 'Меня'],
      ['Алатырь', 'Алатырь'],
      ['Пьяна', 'Пьяна'],
      ['Сарга', 'Сарга'],
    ] as const) {
      expect(hydronym('bort-87', oldName)).toMatchObject({ modern, status: 'опознан' });
    }
    expect(hydronym('bort-87', 'Евлея')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });

    expect(byId.get('bort-91')).toMatchObject({
      title: 'Мокшавидкой ухожей (д. Малая Чюкалы, Андреевка тож)',
      entries: ['№ 91'],
      holders: [
        'Вочман Судосев',
        'Старко Отяшев',
        'Собай Романов',
        'Сарай Сюфтясев',
        'Козанчей Онасев',
      ],
      uhozhya: ['Мокшавидкой'],
      villageNames: ['Малая Чюкалы, Андреевка тож'],
    });
    expect(byId.get('bort-91')?.quote.endsWith('в их ободех.')).toBe(true);

    expect(byId.get('bort-186')).toMatchObject({
      title: 'Бортной ухожей без названия (деревня не указана)',
      entries: ['№ 186'],
      holders: ['Ялклыч Тоушев'],
      uhozhya: ['Без названия'],
      villageNames: ['Не указана'],
    });
    expect(byId.get('bort-186')?.quote.startsWith(
      'За князь Ялклычом Тоушевым вотчина бортной ухожей.',
    )).toBe(true);
    expect(byId.get('bort-186')?.note).toContain('деревня в статье не названа');

    expect(byId.get('bort-199')).toMatchObject({
      title: 'Рыбные ловли и бобровые гоны (д. Чемакина)',
      entries: ['№ 199'],
      holders: ['Суродей Мирясев'],
      uhozhya: ['Рыбные ловли и бобровые гоны'],
      villageNames: ['Чемакина'],
    });
    expect(byId.get('bort-199')?.quote.startsWith(
      'Деревня Чемакиной за мордвином за Суродеем Мирясевым',
    )).toBe(true);

    expect(byId.get('bort-202')).toMatchObject({
      title: 'Кирменской ухожей (д. Стемас)',
      entries: ['№ 202'],
      pages: 'с. 340–341',
      holders: ['Калинка Оносов', 'Тренька Оносов', 'Якунька Еустратьев'],
      uhozhya: ['Кирменской'],
      villageNames: ['Стемас'],
    });
    for (const fragment of [
      'Прокофья Федорова',
      'Нила Онтипьева',
      'Пимина Васильева',
      'крестьянами',
    ]) {
      expect(byId.get('bort-202')?.note).toContain(fragment);
    }
    expect(hydronym('bort-202', 'Сура')).toMatchObject({ modern: 'Сура', status: 'опознан' });
    for (const oldName of ['Сосновка', 'Глухое', 'Кривое']) {
      expect(hydronym('bort-202', oldName)).toMatchObject({
        modern: 'не опознан',
        status: 'не опознан',
      });
    }

    expect(byId.get('bort-204')).toMatchObject({
      title: 'Арзяболонской ухожей (деревня не указана)',
      entries: ['№ 204'],
      holders: ['Мурзай Волдосеев'],
      uhozhya: ['Арзяболонской'],
      villageNames: ['Не указана'],
    });
    expect(byId.get('bort-204')?.quote.startsWith(
      'За Мурзаем за Волдосеевым вотчина (Л. 452 об.) бортной',
    )).toBe(true);
    expect(hydronym('bort-204', 'Нуя')).toMatchObject({ modern: 'Нуя', status: 'опознан' });

    expect(byId.get('bort-207')).toMatchObject({
      title: 'Крумалкальской ухожей (д. Щуватова Полянка)',
      entries: ['№ 207'],
      holders: ['Чермоня Тенаев'],
      uhozhya: ['Крумалкальской'],
      villageNames: ['Щуватова Полянка'],
    });
    expect(hydronym('bort-207', 'не указан')).toMatchObject({
      modern: 'не опознан',
      status: 'не опознан',
    });

    expect(byId.get('bort-220')).toMatchObject({
      title: 'Чермонской ухожей (д. Чемакина)',
      entries: ['№ 220'],
      pages: 'с. 349–350',
      holders: ['Еманя Тотаров'],
      uhozhya: ['Чермонской'],
      villageNames: ['Чемакина'],
    });
    expect(byId.get('bort-220')?.quote.endsWith('написаны.')).toBe(true);
    expect(byId.get('bort-220')?.quote).not.toContain('И всего');
    expect(hydronym('bort-220', 'Сура')).toMatchObject({ modern: 'Сура', status: 'опознан' });

    for (const revision of DATA.revisions) {
      expect(bortnyeForRevision(DATA.bortnye, revision.id)).toHaveLength(
        revision.id === 'r1624' ? 218 : 0,
      );
    }
  });

  it('contains the 1624-26 marks without invented geometry or area', () => {
    expect(DATA.marks).toHaveLength(2);
    expect(DATA.marks.map((m) => m.id)).toEqual(['mark-ryndino-1624', 'mark-poretskoye-1624']);
    const mark = DATA.marks[0];
    expect(mark).toMatchObject({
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
    });
    expect(mark.quote).toContain(
      'Деревня Рындино, что было в поместье за Григорьем да за Федором Рындиными',
    );
    expect(mark.quote).toContain(
      'Лес сечь в мордовских в бортных ухожьях в чорном лесу, опричь бортново деревья',
    );
    expect(mark.bortnye).toContain('судеревщики');
    expect(mark.bortnye).toContain('№ 160–162');
    expect(mark.bortnye).toContain('№ 159, 167, 168');
    expect(mark.bortnye).toContain('№ 166, 167, 168, 219');
    expect(mark.bortnye).toContain('№ 158–162, 181');
    expect(mark.note).toContain('Книга 3');
    expect(mark.note).toContain('№ 43');
    expect(mark.note).toContain('предположительная');
    expect(mark.source).toContain('2017');
    expect(mark.disclaimer).toBe(
      'Привязка к современному селу по OSM — предположительная; ' +
        'не архивная межа, контур и площадь не определяются.',
    );
    for (const m of DATA.marks) {
      expect('stan' in m).toBe(false);
      expect('geometry' in m).toBe(false);
      expect('anchors' in m).toBe(false);
      expect('polygons' in m).toBe(false);
      expect('areaKm2' in m).toBe(false);
      expect(m.disclaimer).toBe(
        'Привязка к современному селу по OSM — предположительная; ' +
          'не архивная межа, контур и площадь не определяются.',
      );
      const pt = projectToCanvas(m.lon, m.lat, DATA.backdrop);
      expect(pt.x).toBeGreaterThanOrEqual(0);
      expect(pt.x).toBeLessThanOrEqual(DATA.backdrop.width);
      expect(pt.y).toBeGreaterThanOrEqual(0);
      expect(pt.y).toBeLessThanOrEqual(DATA.backdrop.height);
    }
    expect(allVillages().some(({ village }) => village.name.includes('Рындин'))).toBe(false);
    const p = projectToCanvas(mark.lon, mark.lat, DATA.backdrop);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.x).toBeLessThanOrEqual(DATA.backdrop.width);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeLessThanOrEqual(DATA.backdrop.height);
    const poretskoye = DATA.marks[1];
    expect(poretskoye).toMatchObject({
      id: 'mark-poretskoye-1624',
      revision: 'r1624',
      kind: 'village',
      color: '#1f7a5a',
      title: 'Порецкое',
      modern: 'Порецкое (Порецкий район)',
      status: 'probable',
      lat: 55.1989,
      lon: 46.3262,
      book: 'Книга 3. Вотчины бортным ухожьем',
      bookStan: 'Низсурский стан',
      entries: ['№ 168'],
      pages: 'с. 324–325',
    });
    expect(poretskoye.quote).toContain(
      'От Рындины по Ольховке до села Порецкова по правой стороне',
    );
    expect(poretskoye.quote).toContain('от Порецкова до Кши реки правая ж сторона до устья');
    expect(poretskoye.bortnye).toContain('Своих бортных ухожьев у Порецкого в книге 3 нет');
    expect(poretskoye.bortnye).toContain('№ 168');
    expect(poretskoye.note).toContain('заглавной статьи');
    expect(poretskoye.note).toContain('Книга 3');
    expect(poretskoye.note).toContain('Книга 1');
    expect(poretskoye.note).toContain('д. Порецкой');
    expect(poretskoye.note).toContain('предположительная');
    expect(poretskoye.source).toContain('2017');
    expect(poretskoye.source).toContain('147579551');
    expect(
      allVillages().some(({ year, village }) => year === 1624 && village.name.includes('Порецк')),
    ).toBe(false);
    for (const revision of DATA.revisions) {
      expect(marksForRevision(DATA.marks, revision.id)).toHaveLength(
        revision.id === 'r1624' ? 2 : 0,
      );
    }
  });

  it('quotes the Ryndino mark as sudelevshchiki and a border landmark', () => {
    const mark = DATA.marks[0];
    expect(mark.quotes.map((q) => q.entry)).toEqual([
      '№ 160',
      '№ 161',
      '№ 162',
      '№ 167',
      '№ 168',
    ]);
    expect(mark.quotes.map((q) => q.pages)).toEqual([
      'с. 317–318',
      'с. 318–319',
      'с. 319–320',
      'с. 324',
      'с. 324–325',
    ]);
    for (const q of mark.quotes) {
      expect(q.label.trim()).not.toBe('');
      expect(q.quote.trim()).not.toBe('');
      expect(q.note.trim()).not.toBe('');
    }
    expect(mark.quotes[0].quote).toContain('рындинские Енай мурза Тарханов');
    expect(mark.quotes[1].quote).toContain('рындинская мордва Енай Тарханов');
    expect(mark.quotes[2].quote).toContain('рындинские мурзы Енай Торханов');
    expect(mark.quotes[3].quote).toContain('до деревни Рындины');
    expect(mark.quotes[4].quote).toContain('до Рындины деревни');
  });

  it('quotes the Poretskoye mark as a border landmark and neighbours in book 1', () => {
    const mark = DATA.marks[1];
    expect(mark.quotes.map((q) => q.entry)).toEqual(['№ 168', '№ 2']);
    expect(mark.quotes.map((q) => q.pages)).toEqual(['с. 324–325', 'с. 21–22']);
    for (const q of mark.quotes) {
      expect(q.label.trim()).not.toBe('');
      expect(q.quote.trim()).not.toBe('');
      expect(q.note.trim()).not.toBe('');
    }
    expect(mark.quotes[0].quote).toContain('до села Порецкова');
    expect(mark.quotes[0].quote).toContain('от Порецкова до Кши реки');
    expect(mark.quotes[0].note).toContain('заглавной статьи');
    expect(mark.quotes[1].quote).toContain('от Тихона Порецкого');
    expect(mark.quotes[1].quote).toContain('на меже с Федором Порецким');
    expect(mark.quotes[1].quote).toContain('Федора Порецкова земля');
    expect(mark.quotes[1].note).toContain('Тихон и Фёдор Порецкие');
  });

  it('attaches common bortnye uhozhya quotes only to the two borders', () => {
    const withCommon = DATA.boundaries.filter((b) => b.common !== undefined);
    expect(withCommon.map((b) => b.id)).toEqual(['nizhnyaya', 'syreseva-tulupova']);
    expect(DATA.boundaries.filter((b) => b.common === undefined)).toHaveLength(80);
    for (const boundary of withCommon) {
      const quotes = boundary.common!.quotes;
      expect(quotes.map((q) => q.entry)).toEqual(['№ 159', '№ 167', '№ 168']);
      for (const q of quotes) {
        expect(q.pages.trim()).not.toBe('');
        expect(q.label.trim()).not.toBe('');
        expect(q.quote.trim()).not.toBe('');
        expect(q.note.trim()).not.toBe('');
      }
      expect(quotes[0].quote).toContain('Караводнер');
      expect(quotes[0].quote).toContain('нижневскою мордвою');
      expect(quotes[1].quote).toContain('сыресевского поля');
      expect(quotes[2].quote).toContain('Кечата Булатов');
    }
  });

  it('contains the shared bortnye uhozhya scheme of Syresi and Napolnoye', () => {
    expect(DATA.shared).toHaveLength(1);
    const shared = DATA.shared[0];
    expect(shared).toMatchObject({
      id: 'shared-karavodner-1624',
      revision: 'r1624',
      stan: 'nizsursky',
      group: 'syresi-napolnoye',
      color: '#6a4fc8',
      title: 'Общие бортные ухожья Сыресей и Напольного (Нижней)',
      entries: ['№ 159', '№ 168'],
      pages: 'с. 317, 324–325',
    });
    expect(shared.quote).toContain('Караводнер с нижневскою мордвою от речки Кали до Суры');
    expect(shared.disclaimer).toBe(
      'Схема по словесному описанию, не архивная межа; площади не определяются.',
    );
    expect(shared.anchors.map((a) => a.name)).toEqual([
      'Каля (устье у Суры)',
      'Сура',
      'Напольное',
      'Рындино',
      'Сыреси',
    ]);
    expect(shared.anchors.map((a) => [a.lat, a.lon])).toEqual([
      [55.09171, 46.43706],
      [55.12594, 46.43945],
      [55.1289, 46.3509],
      [55.0798, 46.3105],
      [55.0731, 46.4077],
    ]);
    expect(shared.hydronyms.map((h) => [h.old, h.modern, h.status])).toEqual([
      ['Каля (Кали)', 'Каля', 'опознан'],
      ['Сура', 'Сура', 'опознан'],
      ['Потшана (усть Потшаны)', 'не опознан', 'не опознан'],
    ]);
    expect(shared.unresolved.map((u) => u.name)).toEqual([
      'устье Потшаны',
      'Нижневская дорога',
    ]);
    expect(shared.ring).toHaveLength(43);
    expect(shared.ring[0]).toEqual([46.4077, 55.0731]);
    expect(shared.ring[24]).toEqual([46.43706, 55.09171]);
    expect(shared.ring[25]).toEqual([46.45002, 55.09274]);
    expect(shared.ring[35]).toEqual([46.41594, 55.16098]);
    expect(shared.ring[36]).toEqual([46.405, 55.16]);
    expect(shared.ring[41]).toEqual([46.31, 55.12]);
    expect(shared.ring[shared.ring.length - 1]).toEqual([46.3105, 55.0798]);
    for (const [lon, lat] of shared.ring) {
      const p = projectToCanvas(lon, lat, DATA.backdrop);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(DATA.backdrop.width);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(DATA.backdrop.height);
    }
    expect(shared.ring[0]).not.toEqual(shared.ring[shared.ring.length - 1]);
    expect(shared.textOnly.map((t) => t.id)).toEqual([
      'shared-ransrynskaya-1624',
      'shared-korshanskaya-1624',
    ]);
    expect(shared.textOnly.map((t) => t.title)).toEqual([
      'Рансрынская ухожей',
      'Коршанская ухожей',
    ]);
    expect(shared.textOnly[0].quote).toContain('Кевмерские');
    expect(shared.textOnly[1].quote).toContain('Кечата Булатов');
    expect(shared.note).toContain('судеревщики');
    expect('areaKm2' in shared).toBe(false);
    expect('polygons' in shared).toBe(false);
    expect('geometry' in shared).toBe(false);
    for (const t of shared.textOnly) {
      expect('ring' in t).toBe(false);
      expect('areaKm2' in t).toBe(false);
    }
  });
});
