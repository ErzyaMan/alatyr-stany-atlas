import { StanySection } from './sections/StanySection';

/** Standalone atlas: a single interactive map of the Alatyr uyezd stans. */
export default function App() {
  return (
    <div className="atlas">
      <main className="atlas-main">
        <StanySection />
      </main>
    </div>
  );
}
