import type { CSSProperties } from 'react';
import type { StanyBoundary } from '../types';
import { STANY_SHARED_TERMS, mezhiiGeometryLabel, mezhiiGroupTitle } from '../lib/stanyMap';
import { StanyQuoteList } from './StanyQuoteList';

export interface StanyBoundaryCardProps {
  boundary: StanyBoundary;
  onClose: () => void;
}

/** Sticky card of a reconstructed 1624-26 land-survey boundary (межа). */
export function StanyBoundaryCard({ boundary, onClose }: StanyBoundaryCardProps) {
  const colorStyle = { '--stany-mezh-color': boundary.color } as CSSProperties;
  return (
    <section
      className="stany-card stany-boundary-card"
      style={colorStyle}
      data-group={boundary.group}
      data-geometry={boundary.geometry}
      aria-label="Межа деревни"
      aria-live="polite"
    >
      <div className="stany-card__top">
        <p className="stany-card__kicker">Межа · реконструкция</p>
        <button
          type="button"
          className="stany-card__close"
          aria-label="Закрыть карточку межи"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <h3 className="stany-card__name">{boundary.title}</h3>
      <p className="stany-boundary__meta">
        {boundary.entries.join(' · ')} · {boundary.pages}
      </p>
      <p className="stany-boundary__group">{mezhiiGroupTitle(boundary.group)}</p>
      <p className="stany-boundary__geometry">{mezhiiGeometryLabel(boundary.geometry)}</p>
      <blockquote className="stany-boundary__quote">«{boundary.quote}»</blockquote>
      <p className="stany-boundary__confidence">Уверенность: {boundary.confidence}</p>
      <h4 className="stany-boundary__subhead">Гидронимы</h4>
      <ul className="stany-boundary__hydronyms">
        {boundary.hydronyms.map((hydronym, index) => (
          <li className="stany-boundary__hydronym" key={`${hydronym.old}-${index}`}>
            <span className="stany-boundary__hydronym-old">{hydronym.old}</span>
            <span className="stany-boundary__hydronym-arrow" aria-hidden="true">
              {' → '}
            </span>
            <span className="stany-boundary__hydronym-modern">{hydronym.modern}</span>
            <span
              className="stany-boundary__hydronym-status"
              data-status={hydronym.status}
            >
              {hydronym.status}
            </span>
            <span className="stany-boundary__hydronym-source">{hydronym.source}</span>
          </li>
        ))}
      </ul>
      <h4 className="stany-boundary__subhead">Опора</h4>
      {boundary.anchors.length > 0 ? (
        <dl className="stany-boundary__anchors">
          {boundary.anchors.map((anchor, index) => (
            <div className="stany-card__fact" key={`${anchor.name}-${index}`}>
              <dt>{anchor.name}</dt>
              <dd>{anchor.modern}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="stany-boundary__no-anchors">
          Опорных пунктов нет — контур на карте не строится.
        </p>
      )}
      {boundary.common !== undefined && boundary.common.quotes.length > 0 && (
        <>
          <h4 className="stany-boundary__subhead">Общие бортные ухожья</h4>
          <p className="stany-shared__terms">{STANY_SHARED_TERMS}</p>
          <StanyQuoteList quotes={boundary.common.quotes} />
        </>
      )}
      <p className="stany-boundary__note">{boundary.note}</p>
      <p className="stany-boundary__disclaimer">
        Реконструкция по словесному описанию, не архивная межа
      </p>
    </section>
  );
}

export default StanyBoundaryCard;
