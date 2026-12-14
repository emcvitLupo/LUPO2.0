import { PraticaFatturazione } from '../types';

/**
 * Data di decorrenza regolare della Fatturazione: 1° gennaio 2027.
 */
export const FATTURAZIONE_START_DATE = '2027-01-01';

/**
 * Normalizza una data (YYYY-MM-DD, YYYY-MM-DDTHH:mm..., o DD/MM/YYYY) in formato ISO YYYY-MM-DD.
 * Restituisce '' se non interpretabile.
 */
export function normalizeDateToIso(dateStr?: string | null): string {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const clean = dateStr.trim().split('T')[0].split(' ')[0].trim();
  if (!clean) return '';

  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return clean;
  }

  const slashMatch = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const dd = slashMatch[1].padStart(2, '0');
    const mm = slashMatch[2].padStart(2, '0');
    const yyyy = slashMatch[3];
    return `${yyyy}-${mm}-${dd}`;
  }

  return '';
}

/**
 * Verifica se una data (es. dataAccettazione) ricade dalla decorrenza regolare di fatturazione (>= 2027-01-01).
 */
export function isDateFromBillingStart(
  dateStr?: string | null,
  startDate = FATTURAZIONE_START_DATE
): boolean {
  const iso = normalizeDateToIso(dateStr);
  if (!iso) return false;
  return iso >= startDate;
}

/**
 * Verifica se una pratica di fatturazione appartiene al periodo attivo (>= 2027-01-01),
 * considerando sia la data di accettazione sia l'eventuale data fattura.
 */
export function isPraticaFromBillingStart(
  pratica: Pick<PraticaFatturazione, 'dataAccettazione' | 'dataFattura'>,
  startDate = FATTURAZIONE_START_DATE
): boolean {
  const accIso = normalizeDateToIso(pratica.dataAccettazione);
  const fattIso = normalizeDateToIso(pratica.dataFattura);
  if (accIso && accIso >= startDate) return true;
  if (fattIso && fattIso >= startDate) return true;
  return false;
}

/**
 * Data predefinita per nuove fatture: se la data odierna è anteriore al 01/01/2027 propone 2027-01-01,
 * altrimenti la data odierna (YYYY-MM-DD).
 */
export function getDefaultBillingInvoiceDate(referenceDate?: Date): string {
  const now = referenceDate || new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const todayIso = `${yyyy}-${mm}-${dd}`;
  return todayIso >= FATTURAZIONE_START_DATE ? todayIso : FATTURAZIONE_START_DATE;
}

/**
 * Determina se il profilo corrente ha privilegi di Amministratore per operazioni distruttive
 * in Fatturazione (es. eliminazione definitiva con password).
 * Blocca i profili 'AM' (Amministrativo) e 'utente'.
 */
export function isFatturazioneAdmin(
  userRole?: 'admin' | 'utente' | null,
  actualRole?: string | null
): boolean {
  const normActual = (actualRole || '').trim().toUpperCase();
  if (normActual === 'AM') return false;
  if (userRole === 'utente') return false;
  if (normActual === 'ADMIN' || userRole === 'admin') return true;
  // Modalità locale senza sessione Supabase attiva: consente l'accesso al flusso protetto da password operatore
  if (!userRole && !actualRole) return true;
  return false;
}
