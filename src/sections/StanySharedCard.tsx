import type { CSSProperties } from 'react';
import type { StanyShared } from '../types';
import { STANY_SHARED_TERMS, sharedGroupTitle } from '../lib/stanyMap';

export interface StanySharedCardProps {
  record: StanyShared;
  onClose: () => void;
}

/** Card of a 1624-26 shared bortnye uhozhye: a verbal scheme, not an archival border. */
export function StanySharedCard({ record, onClose }: StanySharedCardProps) {
  const colorStyle = { '--stany-shared-color': record.color } as CSSProperties;
  return (
    <section
      className="stany-card stany-shared-card"
      style={colorStyle}
      data-group={record.group}
      aria-label="Общие бортные ухожья"
      aria-live="polite"
    >
      <div className="stany-card__top">
        <p className="stany-card__kicker">Общие ухожья · схема</p>
        <button
          type="button"
          className="stany-card__close"
          aria-label="Закрыть карточку общих ухожьев"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <h3 className="stany-card__name">{record.title}</h3>
      <p className="stany-shared__meta">
        {record.entries.join(' · ')} · {record.pages}
      </p>
      <p className="stany-shared__group">{sharedGroupTitle(record.group)}</p>
      <blockquote className="stany-shared__quote">«{record.quote}»</blockquote>
      <p className="stany-shared__terms">{STANY_SHARED_TERMS}</p>
      <h4 className="stany-boundary__subhead">Опора</h4>
      <dl className="stany-shared__anchors">
        {record.anchors.map((anchor, index) => (
          <div className="stany-card__fact" key={`${anchor.name}-${index}`}>
            <dt>{anchor.name}</dt>
            <dd>{anchor.modern}</dd>
          </div>
        ))}
      </dl>
      <h4 className="stany-boundary__subhead">Гидронимы</h4>
      <ul className="stany-shared__hydronyms">
        {record.hydronyms.map((hydronym, index) => (
          <li className="stany-shared__hydronym" key={`${hydronym.old}-${index}`}>
            <span className="stany-shared__hydronym-old">{hydronym.old}</span>
            <span className="stany-shared__hydronym-arrow" aria-hidden="true">
              {' → '}
            </span>
            <span className="stany-shared__hydronym-modern">{hydronym.modern}</span>
            <span className="stany-shared__hydronym-status" data-status={hydronym.status}>
              {hydronym.status}
            </span>
            <span className="stany-shared__hydronym-source">{hydronym.source}</span>
          </li>
        ))}
      </ul>
      <h4 className="stany-boundary__subhead">Не опознаны</h4>
      <ul className="stany-shared__unresolved">
        {record.unresolved.map((item, index) => (
          <li key={`${item.name}-${index}`}>
            <strong className="stany-shared__unresolved-name">{item.name}</strong>
            <span className="stany-shared__unresolved-note">{item.note}</span>
          </li>
        ))}
      </ul>
      <h4 className="stany-boundary__subhead">Без контура — только текстом</h4>
      <ul className="stany-shared__textonly">
        {record.textOnly.map((item) => (
          <li className="stany-shared__textonly-item" key={item.id}>
            <span className="stany-shared__textonly-title">{item.title}</span>
            <span className="stany-shared__textonly-meta">
              {item.entries.join(' · ')} · {item.pages}
            </span>
            <span className="stany-shared__textonly-quote">«{item.quote}»</span>
            <span className="stany-shared__textonly-note">{item.note}</span>
          </li>
        ))}
      </ul>
      <p className="stany-shared__note">{record.note}</p>
      <p className="stany-shared__disclaimer">{record.disclaimer}</p>
    </section>
  );
}

export default StanySharedCard;
