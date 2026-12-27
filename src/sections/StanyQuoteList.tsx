import type { StanyQuote } from '../types';

export interface StanyQuoteListProps {
  quotes: StanyQuote[];
}

/** Source quotes with entry reference, short label and commentary. */
export function StanyQuoteList({ quotes }: StanyQuoteListProps) {
  return (
    <ul className="stany-shared-quotes">
      {quotes.map((quote, index) => (
        <li className="stany-shared-quote" key={`${quote.entry}-${index}`}>
          <span className="stany-shared-quote__meta">
            {quote.entry} · {quote.pages}
          </span>
          <span className="stany-shared-quote__label">{quote.label}</span>
          <span className="stany-shared-quote__text">«{quote.quote}»</span>
          <span className="stany-shared-quote__note">{quote.note}</span>
        </li>
      ))}
    </ul>
  );
}

export default StanyQuoteList;
