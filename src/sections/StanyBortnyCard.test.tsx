import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { StanyBortny } from '../types';
import { StanyBortnyCard } from './StanyBortnyCard';

const RECORD: StanyBortny = {
  id: 'bort-160',
  revision: 'r1624',
  stan: 'nizsursky',
  group: 'syresi',
  color: '#8a5a2b',
  title: 'Вервангумской, Суханской и Бошатцкой ухожья (д. Тулуповы)',
  entries: ['№ 160'],
  pages: 'с. 317–318',
  villageNames: ['Сыресева, а Тулупова тож'],
  holders: ['Тимофей Коротаев', 'Мотяс Гришин', 'Ермоват Лиясев'],
  uhozhya: ['Вервангумской', 'Суханской', 'Бошатцкой'],
  quote: 'Деревни Тулуповы за Тимофеем Коротаевым…',
  hydronyms: [
    {
      old: 'Пичкерлей (Пичкирлей, Пинкирелей)',
      modern: 'Бездонка',
      status: 'предположительно',
      source: 'А. М. Пиняев, 2021, с. 10–11',
    },
    {
      old: 'Евлейские вершины',
      modern: 'не опознан',
      status: 'не опознан',
      source: 'издание 2017 г.; OSM — не опознан',
    },
  ],
  note: 'Контур и площадь не определяются: это словесное описание бортного ухожья.',
};

function render(record: StanyBortny): string {
  return renderToStaticMarkup(<StanyBortnyCard record={record} onClose={() => {}} />);
}

describe('StanyBortnyCard', () => {
  it('shows holders, uhozhya, quote, hydronyms and the no-contour disclaimer', () => {
    const html = render(RECORD);
    expect(html).toContain('stany-bortny-card');
    expect(html).toContain('data-group="syresi"');
    expect(html).toContain('Бортные ухожья Сыресей (№ 158–162, 181)');
    expect(html).toContain('Вервангумской, Суханской и Бошатцкой ухожья');
    expect(html).toContain('№ 160');
    expect(html).toContain('с. 317–318');
    expect(html).toContain('Сыресева, а Тулупова тож');
    expect(html).toContain('Держатели');
    expect(html).toContain('Тимофей Коротаев');
    expect(html).toContain('Мотяс Гришин');
    expect(html).toContain('Ермоват Лиясев');
    expect(html).toContain('Ухожья');
    expect(html).toContain('Вервангумской');
    expect(html).toContain('Суханской');
    expect(html).toContain('Бошатцкой');
    expect(html).toContain('Деревни Тулуповы за Тимофеем Коротаевым');
    expect(html).toContain('Пичкерлей (Пичкирлей, Пинкирелей)');
    expect(html).toContain('Бездонка');
    expect(html).toContain('предположительно');
    expect(html).toContain('data-status="предположительно"');
    expect(html).toContain('А. М. Пиняев, 2021, с. 10–11');
    expect(html).toContain('Евлейские вершины');
    expect(html).toContain('не опознан');
    expect(html).toContain('data-status="не опознан"');
    expect(html).toContain('Контур и площадь не определяются');
    expect(html).toContain('Схема по словесному описанию, не архивная межа; площади не определяются');
    expect(html).not.toContain('км²');
    expect(html).not.toContain('stany-boundary__anchors');
    expect(html).not.toContain('stany-boundary__geometry');
  });

  it('renders the quote as a blockquote and offers an accessible close button', () => {
    const html = render(RECORD);
    expect(html).toMatch(/<blockquote[^>]*stany-bortny__quote/);
    expect(html).toContain('«Деревни Тулуповы за Тимофеем Коротаевым…»');
    expect(html).toContain('aria-label="Закрыть карточку бортного ухожья"');
  });

  it('shows the Napolnoye group line, village and group color for a Napolnoye record', () => {
    const html = render({
      ...RECORD,
      id: 'bort-167',
      group: 'napolnoye',
      color: '#6b7a1f',
      title: 'Ухожей без названия (д. Нижняя)',
      entries: ['№ 167'],
      pages: 'с. 324',
      villageNames: ['Нижняя'],
      holders: ['Токтамыш Козанчеев', 'Седной Чювашов'],
      uhozhya: ['Без названия'],
      quote: 'Тое ж деревни Нижней за Токтамышем Козанчеевым вотчина бортной ухожей…',
    });
    expect(html).toContain('data-group="napolnoye"');
    expect(html).toContain('--stany-bortny-color:#6b7a1f');
    expect(html).toContain('Бортные ухожья Напольного (Нижней) (№ 166, 167, 168, 219)');
    expect(html).toContain('Ухожей без названия (д. Нижняя)');
    expect(html).toContain('Деревня: Нижняя');
    expect(html).toContain('Без названия');
    expect(html).toContain('Схема по словесному описанию, не архивная межа; площади не определяются');
    expect(html).not.toContain('stany-boundary__anchors');
    expect(html).not.toContain('stany-boundary__geometry');
  });

  it('shows the book-3 groups of the other stans with their group lines and colors', () => {
    const cases = [
      {
        group: 'verkhosursky',
        color: '#2a9d8f',
        title: 'Бортной ухожей без названия (д. Сары Бахтина)',
        entries: ['№ 1'],
        pages: 'с. 205',
        village: 'Сары Бахтина',
        groupLine: 'Бортные ухожья Верхосурского стана (№ 1–47)',
      },
      {
        group: 'verkhalatyrsky',
        color: '#d97706',
        title: 'Сурской, Ведялбулак Буланской, Верзебуланской и др. ухожья (д. Порадеева)',
        entries: ['№ 65'],
        pages: 'с. 245–246',
        village: 'Порадеева',
        groupLine: 'Бортные ухожья Верхолатырского стана (№ 48–65, 67–85)',
      },
      {
        group: 'nizsursky',
        color: '#c026d3',
        title: 'Чюкальской ухожей (д. Старая Чюкалы)',
        entries: ['№ 87'],
        pages: 'с. 264–265',
        village: 'Старая Чюкалы',
        groupLine: 'Бортные ухожья Низсурского стана (прочие, № 86–220)',
      },
    ];
    for (const item of cases) {
      const html = render({
        ...RECORD,
        id: `bort-${item.entries[0].replace('№ ', '')}`,
        group: item.group,
        color: item.color,
        title: item.title,
        entries: item.entries,
        pages: item.pages,
        villageNames: [item.village],
      });
      expect(html).toContain(`data-group="${item.group}"`);
      expect(html).toContain(`--stany-bortny-color:${item.color}`);
      expect(html).toContain(item.groupLine);
      expect(html).toContain(item.title);
      expect(html).toContain(`Деревня: ${item.village}`);
      expect(html).toContain('Схема по словесному описанию, не архивная межа; площади не определяются');
      expect(html).not.toContain('stany-boundary__anchors');
      expect(html).not.toContain('stany-boundary__geometry');
    }
  });
});
