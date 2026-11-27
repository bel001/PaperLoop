// Placeholder page. It verifies the React + Vite + @paperloop/brand pipeline.
// The inventory workspace and the translation layer are built in Phase 03.
import { PRODUCT_NAME, TAGLINES } from '@paperloop/brand/identity';
import logoUrl from '@paperloop/brand/logo/paperloop-logo.svg?url';

export function App() {
  return (
    <main className="placeholder">
      <p className="placeholder__phase">Placeholder</p>
      <h1>
        <img className="placeholder__logo" src={logoUrl} alt={PRODUCT_NAME} />
      </h1>
      <p>{TAGLINES.en.brand}</p>
    </main>
  );
}
