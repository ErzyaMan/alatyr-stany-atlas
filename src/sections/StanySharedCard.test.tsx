import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { StanyShared } from '../types';
import { StanySharedCard } from './StanySharedCard';

const RECORD: StanyShared = {
  id: 'shared-karavodner-1624',
  revision: 'r1624',
  stan: 'nizsursky',
  group: 'syresi-napolnoye',
  color: '#6a4fc8',
  title: 'Общие бортные ухожья Сыресей и Напольного (Нижней)',
  entries: ['№ 159', '№ 168'],
  pages: 'с. 317, 324–325',
  quote: 'Другая Тепаевская ж вотчина Караводнер с нижневскою мордвою…',
  anchors: [
    { name: 'Каля (устье у Суры)', modern: 'Каля', lat: 55.09171, lon: 46.43706 },
    { name: 'Напольное', modern: 'Напольное (Старое Нижнее, Никольское)', lat: 55.1289, lon: 46.3509 },
  ],
  hydronyms: [
    { old: 'Каля (Кали)', modern: 'Каля', status: 'опознан', source: 'OSM — река Каля' },
    { old: 'Потшана (усть Потшаны)', modern: 'не опознан', status: 'не опознан', source: 'издание 2017 г.' },
  ],
  unresolved: [
    { name: 'устье Потшаны', note: 'В OSM и на ПГМ не опознано.' },
    { name: 'Нижневская дорога', note: 'Трасса не прослежена.' },
  ],
  ring: [
    [46.4077, 55.0731],
    [46.43706, 55.09171],
    [46.3105, 55.0798],
  ],
  textOnly: [
    {
      id: 'shared-ransrynskaya-1624',
      title: 'Рансрынская ухожей',
      entries: ['№ 159'],
      pages: 'с. 317',
      quote: 'А судеревщики в том ухожью арзамаская мордва Ермензейки…',
      note: 'Контур не строится: опоры не опознаны.',
    },
    {
      id: 'shared-korshanskaya-1624',
      title: 'Коршанская ухожей',
      entries: ['№ 168'],
      pages: 'с. 324–325',
      quote: 'За ними ж вотчина Коршанской ухожей…',
      note: 'Контур не строится: опоры не опознаны.',
    },
  ],
  note: 'Общие ухожья — совместное владение долями, оброком и знамёнами; площадь не определяется.',
  disclaimer: 'Схема по словесному описанию, не архивная межа; площади не определяются.',
};

function render(record: StanyShared): string {
  return renderToStaticMarkup(<StanySharedCard record={record} onClose={() => {}} />);
}

describe('StanySharedCard', () => {
  it('shows the shared uhozhya scheme, anchors, hydronyms, unresolved parts and the disclaimer', () => {
    const html = render(RECORD);
    expect(html).toContain('stany-card stany-shared-card');
    expect(html).toContain('data-group="syresi-napolnoye"');
    expect(html).toContain('--stany-shared-color:#6a4fc8');
    expect(html).toContain('Общие ухожья · схема');
    expect(html).toContain('Общие бортные ухожья Сыресей и Напольного (Нижней)');
    expect(html).toContain('№ 159 · № 168 · с. 317, 324–325');
    expect(html).toContain('Общие ухожья Сыресей и Напольного (Нижней)');
    expect(html).toContain('«Другая Тепаевская ж вотчина Караводнер с нижневскою мордвою…»');
    expect(html).toContain(
      'Судеревщики — совладельцы одного бортного ухожья: доли, оброк, знамёна. ' +
        'Сумещики — соседи по меже.',
    );
    expect(html).toContain('Опора');
    expect(html).toContain('Каля (устье у Суры)');
    expect(html).toContain('Напольное (Старое Нижнее, Никольское)');
    expect(html).toContain('Гидронимы');
    expect(html).toContain('Каля (Кали)');
    expect(html).toContain('опознан');
    expect(html).toContain('data-status="опознан"');
    expect(html).toContain('не опознан');
    expect(html).toContain('data-status="не опознан"');
    expect(html).toContain('Не опознаны');
    expect(html).toContain('устье Потшаны');
    expect(html).toContain('В OSM и на ПГМ не опознано.');
    expect(html).toContain('Нижневская дорога');
    expect(html).toContain('Без контура — только текстом');
    expect(html).toContain('Рансрынская ухожей');
    expect(html).toContain('«А судеревщики в том ухожью арзамаская мордва Ермензейки…»');
    expect(html).toContain('Коршанская ухожей');
    expect(html).toContain('№ 168 · с. 324–325');
    expect(html).toContain('«За ними ж вотчина Коршанской ухожей…»');
    expect(html).toContain('Контур не строится: опоры не опознаны.');
    expect(html).toContain('площадь не определяется');
    expect(html).toContain(
      'Схема по словесному описанию, не архивная межа; площади не определяются.',
    );
    expect(html).not.toContain('км²');
    expect(html).not.toContain('stany-boundary__geometry');
    expect(html).toContain('aria-label="Общие бортные ухожья"');
    expect(html).toContain('aria-label="Закрыть карточку общих ухожьев"');
    expect(html).toMatch(/<blockquote[^>]*stany-shared__quote/);
  });
});
