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

  it('contains all 29 mezhii of the Verkhopyanskaya group in the 1624-26 layer', () => {
    expect(DATA.boundaries).toHaveLength(29);
    expect(new Set(DATA.boundaries.map((b) => b.id)).size).toBe(29);
    expect(new Set(DATA.boundaries.map((b) => b.group))).toEqual(new Set(['verkhopyanskaya']));
    expect(new Set(DATA.boundaries.map((b) => b.color))).toEqual(new Set(['#8a2f6b']));
    expect(DATA.boundaries.filter((b) => b.geometry === 'dashed')).toHaveLength(21);
    expect(DATA.boundaries.filter((b) => b.geometry === 'none')).toHaveLength(8);
    expect(DATA.boundaries.filter((b) => b.geometry === 'solid')).toHaveLength(0);

    const niz = rev(1624).stany.find((s) => s.id === 'nizsursky')!;
    const layerNames = new Set(niz.villages.map((v) => v.name));
    expect(layerNames.size).toBe(34);
    const statuses = new Set<string>();
    for (const b of DATA.boundaries) {
      expect(b.revision).toBe('r1624');
      expect(b.stan).toBe('nizsursky');
      expect(b.group).toBe('verkhopyanskaya');
      expect(b.color).toBe('#8a2f6b');
      expect(b.title.trim()).not.toBe('');
      expect(b.pages).toMatch(/^с\. \d+(–\d+)?$/);
      expect(b.quote.trim()).not.toBe('');
      expect(b.note.trim()).not.toBe('');
      expect(['средняя', 'низкая']).toContain(b.confidence);
      expect(b.entries.length).toBeGreaterThan(0);
      expect(b.villageNames.length).toBeGreaterThan(0);
      for (const name of b.villageNames) {
        expect(layerNames.has(name)).toBe(true);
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
    ].sort();
    expect(allEntries).toHaveLength(34);
    expect([...allEntries].sort()).toEqual(expectedEntries);
    const allVillageNames = DATA.boundaries.flatMap((b) => b.villageNames);
    expect(allVillageNames).toHaveLength(34);
    expect([...allVillageNames].sort()).toEqual([...layerNames].sort());

    const byId = new Map(DATA.boundaries.map((b) => [b.id, b]));
    for (const [id, entries] of [
      ['kechyusheva-urusova', ['№ 2', '№ 3']],
      ['chukaly-selishcha', ['№ 12', '№ 13']],
      ['orzhadeeva-polyana', ['№ 18', '№ 19']],
      ['zaozerskaya-novat', ['№ 28', '№ 29']],
      ['tarasova', ['№ 32*', '№ 32']],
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

    for (const revision of DATA.revisions) {
      expect(boundariesForRevision(DATA.boundaries, revision.id)).toHaveLength(
        revision.id === 'r1624' ? 29 : 0,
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

  it('contains the six bortnye uhozhya records of Syresi without invented geometry or areas', () => {
    expect(DATA.bortnye).toHaveLength(6);
    expect(DATA.bortnye.map((b) => b.id)).toEqual([
      'bort-158',
      'bort-159',
      'bort-160',
      'bort-161',
      'bort-162',
      'bort-181',
    ]);
    expect(DATA.bortnye.map((b) => b.entries)).toEqual([
      ['№ 158'],
      ['№ 159'],
      ['№ 160'],
      ['№ 161'],
      ['№ 162'],
      ['№ 181'],
    ]);
    expect(DATA.bortnye.map((b) => b.pages)).toEqual([
      'с. 316–317',
      'с. 317',
      'с. 317–318',
      'с. 318–319',
      'с. 319–320',
      'с. 333',
    ]);

    const niz = rev(1624).stany.find((s) => s.id === 'nizsursky')!;
    const layerNames = new Set(niz.villages.map((v) => v.name));
    const statuses = new Set<string>();
    for (const b of DATA.bortnye) {
      expect(b.revision).toBe('r1624');
      expect(b.stan).toBe('nizsursky');
      expect(b.group).toBe('syresi');
      expect(b.color).toBe('#8a5a2b');
      expect(b.title.trim()).not.toBe('');
      expect(b.quote.trim().length).toBeGreaterThan(100);
      expect(b.quote).not.toMatch(/Мордовский фронтир|Книги письма и меры/);
      expect(b.quote).not.toContain('\n');
      expect(b.note).toContain('Пиняев');
      expect(b.note).toContain('Сыресева');
      expect(b.note).toContain('Контур и площадь не определяются');
      expect(b.villageNames).toEqual(['Сыресева, а Тулупова тож']);
      for (const name of b.villageNames) {
        expect(layerNames.has(name)).toBe(true);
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

    for (const revision of DATA.revisions) {
      expect(bortnyeForRevision(DATA.bortnye, revision.id)).toHaveLength(
        revision.id === 'r1624' ? 6 : 0,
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
    expect(DATA.boundaries.filter((b) => b.common === undefined)).toHaveLength(27);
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
