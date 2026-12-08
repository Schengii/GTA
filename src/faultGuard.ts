/**
 * Absicherung gegen Abstürze, Verlust des Grafikkontexts und gescheitertes Nachladen.
 * Rein (ohne DOM): `main.ts` verdrahtet Fenster-Ereignisse, Spielschleife und Anzeige über `FaultEnv`.
 */

export type FaultKind = 'crash' | 'gpu-lost' | 'gpu-stuck';

export interface FaultView {
  kind: FaultKind;
  /** Kurzer Fehlertext für die Anzeige (bei `crash`). */
  detail: string;
  /** „Weiterspielen versuchen“ anbieten (nicht nach wiederholten Abstürzen). */
  canContinue: boolean;
}

export interface FaultEnv {
  /** Spielstand sichern; darf selbst werfen. */
  save(): void;
  /** Spielschleife anhalten bzw. wieder starten. */
  stop(): void;
  start(): void;
  /** Spiel pausieren (Grafikverlust), ohne die Schleife anzuhalten. */
  pause(): void;
  /** Anzeige setzen, `null` blendet sie aus. */
  show(v: FaultView | null): void;
  now(): number;
  later(ms: number, fn: () => void): void;
  log(e: unknown): void;
}

/** Abstürze innerhalb dieses Zeitfensters zählen als Wiederholung. */
export const CRASH_WINDOW = 30_000;
/** Ab so vielen Abstürzen im Fenster gibt es nur noch „Neu laden“. */
export const CRASH_MAX = 3;
/** So lange wartet das Spiel auf die Rückkehr des Grafikkontexts. */
export const GPU_WAIT = 6_000;

export function errorText(e: unknown): string {
  const s = e instanceof Error ? `${e.name}: ${e.message}` : typeof e === 'string' ? e : (() => { try { return JSON.stringify(e); } catch { return String(e); } })();
  return (s || 'Unbekannter Fehler').slice(0, 160);
}

/** Fehler aus eigenem Code (gleiche Herkunft oder ohne Datei), nicht aus Browser-Erweiterungen. */
export function isOwnError(filename: string | undefined, origin: string): boolean {
  return !filename || filename.startsWith(origin);
}

export function createFaultGuard(env: FaultEnv) {
  let crashes: number[] = [];
  let showing: FaultKind | null = null;
  let gpuLost = false;

  const trySave = () => { try { env.save(); } catch (e) { env.log(e); } };

  return {
    get showing() { return showing; },
    /** Unerwarteter Fehler in der Spielschleife oder im eigenen Code. */
    crash(e: unknown) {
      env.log(e);
      if (showing === 'crash') return; // Folgefehler nicht stapeln
      env.stop();
      const t = env.now();
      crashes = crashes.filter((c) => t - c < CRASH_WINDOW);
      crashes.push(t);
      trySave();
      showing = 'crash';
      env.show({ kind: 'crash', detail: errorText(e), canContinue: crashes.length < CRASH_MAX });
    },
    /** Nutzer will nach einem Absturz weiterspielen. */
    resume() {
      if (showing !== 'crash') return;
      showing = null;
      env.show(null);
      env.start();
    },
    contextLost() {
      if (gpuLost) return;
      gpuLost = true;
      env.pause();
      trySave();
      if (showing !== 'crash') { showing = 'gpu-lost'; env.show({ kind: 'gpu-lost', detail: '', canContinue: false }); }
      env.later(GPU_WAIT, () => {
        if (gpuLost && showing === 'gpu-lost') { showing = 'gpu-stuck'; env.show({ kind: 'gpu-stuck', detail: '', canContinue: false }); }
      });
    },
    contextRestored() {
      gpuLost = false;
      if (showing === 'gpu-lost' || showing === 'gpu-stuck') { showing = null; env.show(null); }
    },
  };
}

export type FaultGuard = ReturnType<typeof createFaultGuard>;

/** Dynamischen Import bei Fehlschlag (z. B. Netz weg) mit wachsender Pause wiederholen. */
export async function retryLoad<T>(load: () => Promise<T>, tries = 4, delayMs = 1500, wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await load(); } catch (e) {
      if (i >= tries) throw e;
      await wait(delayMs * i);
    }
  }
}
