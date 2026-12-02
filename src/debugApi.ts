/**
 * Test- und Debug-Schnittstelle `window.__game` (nur im Dev-Modus; im Produktions-Build wird der Aufruf samt Inhalt entfernt).
 * Die Browsertests in `e2e/` und die Hinweise in CLAUDE.md hängen an diesen Namen, sie nicht umbenennen.
 */
export function installDebugApi(api: Record<string, unknown>) {
  if (!import.meta.env.DEV) return;
  (window as unknown as Record<string, unknown>).__game = api;
}
