/**
 * Utility sicure per l'accesso a localStorage.
 * Evita crash da QuotaExceededError (~5-10 MB nel browser) e permette di
 * non duplicare nel browser le tabelle storiche pesanti quando Supabase Cloud è attivo.
 */

export const HEAVY_LOCAL_STORAGE_KEYS = [
  'lab_accettazioni',
  'lab_preventivi',
  'lab_pratiche_fatturazione',
  'lab_audit_logs'
] as const;

export function safeSetLocalStorage(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    console.warn(`[safeStorage] Impossibile salvare "${key}" in localStorage (spazio esaurito o bloccato):`, err);
    return false;
  }
}

export function safeSetLocalStorageJson(key: string, value: unknown): boolean {
  try {
    return safeSetLocalStorage(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`[safeStorage] Errore serializzazione JSON per "${key}":`, err);
    return false;
  }
}

export function safeRemoveLocalStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch (err) {
    console.warn(`[safeStorage] Impossibile rimuovere "${key}" da localStorage:`, err);
  }
}

export function clearHeavyLocalStorageCache(): void {
  for (const key of HEAVY_LOCAL_STORAGE_KEYS) {
    safeRemoveLocalStorage(key);
  }
}
