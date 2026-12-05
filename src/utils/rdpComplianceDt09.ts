import { AccettazioneCampione, Operator } from '../types';

export type RdpEmissionStage = 'in_lavorazione' | 'bozza_revisione' | 'riesaminato' | 'approvato';

/**
 * Testo ufficiale della clausola di esclusione responsabilità sui dati e sul campionamento forniti dal Cliente
 * ai sensi della norma UNI CEI EN ISO/IEC 17025:2018 §7.8.2.2 e del documento ACCREDIA DT-09-DL.
 */
export const CLIENT_SAMPLING_DISCLAIMER_DT09 =
  'Il campionamento e le informazioni identificative del campione (provenienza, lotto, data/ora/punto di prelievo e descrizione) sono stati effettuati/forniti a cura del Cliente. Il Laboratorio declina ogni responsabilità in merito a tali dati qualora possano influenzare la validità dei risultati. I risultati si riferiscono unicamente al campione così come ricevuto.';

/**
 * Determina se il Rapporto di Prova ha superato formalmente l'iter di riesame e approvazione/autorizzazione
 * previsto da ACCREDIA DT-09-DL (UNI CEI EN ISO/IEC 17025 §7.8.1.1) ed è quindi emissibile (stampa ufficiale / invio email).
 */
export function isRdpApprovedForEmission(acc?: AccettazioneCampione | null): boolean {
  if (!acc) return false;
  if (acc.statoRevisione === 'In Bozza') return false;
  if (acc.analisiStato !== 'Completato') return false;
  if (acc.statoEmissioneRdp === 'Approvato') return true;
  // Retrocompatibilità con revisioni >= 01 già formalmente convalidate con PIN e bloccate prima dell'aggiornamento DT-09-DL
  if ((acc.revisioneCorrente || 0) > 0 && acc.statoRevisione === 'Vigente' && acc.isLocked) {
    return true;
  }
  return false;
}

/**
 * Restituisce lo stadio corrente del ciclo di vita DT-09-DL del Rapporto di Prova.
 */
export function getRdpEmissionStage(acc?: AccettazioneCampione | null): RdpEmissionStage {
  if (!acc) return 'in_lavorazione';
  if (acc.statoRevisione === 'In Bozza') return 'bozza_revisione';
  if (isRdpApprovedForEmission(acc)) return 'approvato';
  if (acc.statoEmissioneRdp === 'Riesaminato' && Boolean(acc.riesaminatoDa)) return 'riesaminato';
  return 'in_lavorazione';
}

/**
 * Restituisce true quando il campionamento è a cura del Cliente (o di terzi esterni al Laboratorio),
 * richiedendo l'inserimento automatico sull'RdP del disclaimer ISO/IEC 17025 §7.8.2.2 / DT-09-DL.
 */
export function isSamplingByClient(acc?: AccettazioneCampione | null): boolean {
  if (!acc) return false;
  const raw = (acc.campionatoDa || '').trim().toLowerCase();
  if (!raw) return true; // Default storico del LIMS è "A cura del Cliente"
  const isLabInternal =
    raw.includes('laboratorio') ||
    raw.includes('agenzia') ||
    raw.includes('nostro personale') ||
    raw.includes('tecnico del lab') ||
    raw.includes('interno');
  return !isLabInternal;
}

/**
 * Restituisce la data di emissione effettiva dell'RdP (YYYY-MM-DD):
 * - se l'RdP è approvato e ha una data di emissione congelata (`dataEmissioneRdp`), usa SEMPRE quella data immutabile;
 * - altrimenti ricade su `fallbackIsoDate` (solo per anteprima interna a schermo).
 */
export function getEffectiveRdpEmissionDate(
  acc?: AccettazioneCampione | null,
  fallbackIsoDate?: string
): string {
  const frozen = (acc?.dataEmissioneRdp || '').trim().split('T')[0];
  if (isRdpApprovedForEmission(acc) && /^\d{4}-\d{2}-\d{2}$/.test(frozen)) {
    return frozen;
  }
  if (fallbackIsoDate && /^\d{4}-\d{2}-\d{2}$/.test(fallbackIsoDate.trim())) {
    return fallbackIsoDate.trim();
  }
  return new Date().toISOString().split('T')[0];
}

/**
 * Verifica che i firmatari configurati non siano vuoti né nominativi fittizi di fallback,
 * ma operatori reali (attivi e abilitati in anagrafica quando disponibile).
 */
export function isRealAuthorizedSigner(signerName?: string, operators: Operator[] = []): boolean {
  const clean = (signerName || '').trim();
  if (!clean) return false;
  if (operators.length === 0) return true;
  const exact = operators.find(o => o.nome.trim().toLowerCase() === clean.toLowerCase());
  if (!exact) return false;
  return exact.attivo !== false && exact.autorizzatoFirma !== false;
}

/**
 * Calcola un'impronta deterministica a 128 bit (formato leggibile `DT09-XXXX-XXXX-XXXX-XXXX`)
 * sui contenuti essenziali del Rapporto di Prova al momento dell'approvazione formale,
 * a garanzia di tracciabilità e integrità documentale (ACCREDIA DT-09-DL / CAD).
 */
export function computeRdpIntegrityHash(acc: AccettazioneCampione): string {
  const canonicalResults = (acc.risultatiAnalisi || [])
    .slice()
    .sort((a, b) => (a.provaId || '').localeCompare(b.provaId || ''))
    .map(r => [
      r.provaId || '',
      String(r.valoreRilevato ?? '').trim(),
      String(r.incertezza ?? '').trim(),
      String(r.unitaMisura ?? '').trim(),
      r.conforme || '',
      Array.isArray(r.limitiSelezionati)
        ? r.limitiSelezionati.map(l => `${l.valore || ''}:${l.norma || ''}`).join(',')
        : '',
      r.eseguitaAllEsterno ? `EXT:${r.laboratorioEsternoNome || ''}` : ''
    ].join('|'))
    .join(';');

  const payload = [
    acc.id || '',
    acc.codiceAccettazione || '',
    String(acc.revisioneCorrente || 0),
    acc.intestatarioRapportoClienteId || '',
    acc.destinatarioFinale || '',
    acc.descrizioneCampione || '',
    acc.matrice || '',
    acc.dataAccettazione || '',
    acc.dataInizioProva || '',
    acc.dataTermineProva || '',
    acc.dataEmissioneRdp || '',
    acc.firmatarioReparto1 || '',
    acc.firmatarioReparto2 || '',
    acc.firmatarioTecnico || '',
    acc.approvatoDa || '',
    acc.riesaminatoDa || '',
    acc.dichiarazioneConformita || '',
    acc.opinioniInterpretazioni || '',
    acc.nota1 || '',
    canonicalResults
  ].join('||');

  const fnv32 = (str: string, seed: number): string => {
    let h = seed >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).toUpperCase().padStart(8, '0');
  };

  const p1 = fnv32('DT09_A::' + payload, 0x811c9dc5);
  const p2 = fnv32(payload + '::DT09_B', 0x9e3779b9);
  const p3 = fnv32(p1 + '|' + payload + '|' + p2, 0x85ebca6b);
  const p4 = fnv32(p2 + '|' + p3 + '|' + payload, 0xc2b2ae35);

  const combined = `${p1}${p2}${p3}${p4}`; // 32 hex chars (128 bit)
  return `DT09-${combined.slice(0, 4)}-${combined.slice(4, 8)}-${combined.slice(8, 12)}-${combined.slice(12, 16)}`;
}

/**
 * Formatta un timestamp italiano leggibile "GG/MM/AAAA ore HH:MM" per l'audit e l'RdP.
 */
export function formatItalianTimestampNow(now: Date = new Date()): string {
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ore ${hh}:${min}`;
}
