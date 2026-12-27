import type { CSSProperties } from 'react';
import type { StanyBortny } from '../types';
import { bortnyeGroupTitle } from '../lib/stanyMap';

export interface StanyBortnyCardProps {
  record: StanyBortny;
  onClose: () => void;
}

/** Card of a 1624-26 bortnye uhozhye record: a verbal description without a contour on the map. */
export function StanyBortnyCard({ record, onClose }: StanyBortnyCardProps) {
  const colorStyle = { '--stany-bortny-color': record.color } as CSSProperties;
  return (
    <section
      className="stany-card stany-bortny-card"
      style={colorStyle}
      data-group={record.group}
      aria-label="Бортное ухожье"
      aria-live="polite"
    >
      <div className="stany-card__top">
        <p className="stany-card__kicker">Бортное ухожье · описание</p>
        <button
          type="button"
          className="stany-card__close"
          aria-label="Закрыть карточку бортного ухожья"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <h3 className="stany-card__name">{record.title}</h3>
      <p className="stany-bortny__meta">
        {record.entries.join(' · ')} · {record.pages}
      </p>
      <p className="stany-bortny__group">{bortnyeGroupTitle(record.group)}</p>
      <p className="stany-bortny__village">Деревня: {record.villageNames.join(', ')}</p>
      <h4 className="stany-boundary__subhead">Держатели</h4>
      <ul className="stany-bortny__holders">
        {record.holders.map((holder, index) => (
          <li key={`${holder}-${index}`}>{holder}</li>
        ))}
      </ul>
      <h4 className="stany-boundary__subhead">Ухожья</h4>
      <ul className="stany-bortny__uhozhya">
        {record.uhozhya.map((uhozhye, index) => (
          <li key={`${uhozhye}-${index}`}>{uhozhye}</li>
        ))}
      </ul>
      <blockquote className="stany-bortny__quote">«{record.quote}»</blockquote>
      <h4 className="stany-boundary__subhead">Гидронимы</h4>
      <ul className="stany-bortny__hydronyms">
        {record.hydronyms.map((hydronym, index) => (
          <li className="stany-bortny__hydronym" key={`${hydronym.old}-${index}`}>
            <span className="stany-bortny__hydronym-old">{hydronym.old}</span>
            <span className="stany-bortny__hydronym-arrow" aria-hidden="true">
              {' → '}
            </span>
            <span className="stany-bortny__hydronym-modern">{hydronym.modern}</span>
            <span className="stany-bortny__hydronym-status" data-status={hydronym.status}>
              {hydronym.status}
            </span>
            <span className="stany-bortny__hydronym-source">{hydronym.source}</span>
          </li>
        ))}
      </ul>
      <p className="stany-bortny__note">{record.note}</p>
      <p className="stany-bortny__disclaimer">
        Схема по словесному описанию, не архивная межа; площади не определяются
      </p>
    </section>
  );
}

export default StanyBortnyCard;
