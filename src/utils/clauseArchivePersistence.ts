import { shouldRemoteOverwriteLocalSetting } from './contractPrivacyPersistence';

export const LIMS_SETTINGS_DIRTY_KEYS_STORAGE = 'lims_settings_dirty_keys';
export const LIMS_SETTINGS_LOCAL_TS_STORAGE = 'lims_settings_local_ts';

export const CLAUSE_OPTION_DEFAULTS = {
  lab_opzioni_validita: ['30 Giorni', '60 Giorni', '90 Giorni', '120 Giorni'],
  lab_opzioni_oggetto: [
    'In risposta alla Vs. cortese richiesta',
    'Offerta per esecuzione di prove analitiche e microbiologiche',
    'Proposta commerciale per pacchetto analitico forfettario',
    'Controllo qualità periodico ed autocontrollo'
  ],
  lab_opzioni_premessa: [
    "Provvediamo a trasmettere la nostra migliore proposta commerciale relativa all'esecuzione delle prove analitiche, merceologiche o pacchetti forfettari qui specificati:",
    'Con la presente sottoponiamo alla Vs. cortese attenzione la nostra migliore offerta economica ed i termini di esecuzione per i servizi richiesti:',
    'Facendo seguito alle intese intercorse e ai programmi di monitoraggio concordati, inviamo di seguito la quotazione analitica:',
    'A seguito delle verifiche tecniche e del sopralluogo effettuato, indichiamo il preventivo dettagliato per le determinazioni da eseguire:'
  ],
  lab_opzioni_modalita: [
    'Pagamento: Rimessa diretta a 30 giorni data fattura fine mese.',
    'Pagamento: Bonifico bancario 30 gg. D.F.F.M.',
    "Pagamento: Bonifico bancario all'ordine (anticipato).",
    'Pagamento: Rimessa diretta a presentazione fattura.'
  ],
  lab_opzioni_campionamento: [
    'Campionamento a cura del Cliente.',
    'Campionamento a cura dei tecnici del Laboratorio secondo metodiche interne conformi a standard ISO.',
    'Campionamento programmato a cura del laboratorio su appuntamento.'
  ],
  lab_opzioni_quantita_campione: [
    'Quantità minima indicata per ciascuna determinazione analitica.',
    'Almeno 1 Litro in idoneo contenitore sterile monouso (plastica o vetro).',
    'Almeno 500g in busta ermetica pulita per campionamento solidi/alimenti.'
  ],
  lab_opzioni_tempo_consegna: [
    'Entro 7-10 giorni lavorativi a decorrere dalla data di ricevimento dei campioni.',
    'Entro 3-5 giorni lavorativi (servizio rapido urgente previa validazione tecnica).',
    'Entro 15 giorni lavorativi dalla data ufficiale di accettazione del campione.'
  ],
  lab_opzioni_invio_rapporto: [
    'Invio del Rapporto di Prova in formato PDF firmato digitalmente a mezzo e-mail ordinaria o PEC.',
    'Pubblicazione diretta sul Portale Web Clienti del Laboratorio.',
    'Ritiro della copia cartacea stampata del Rapporto di Prova presso la segreteria.'
  ],
  lab_opzioni_prova_subappaltata: [
    'Le prove analitiche verranno interamente eseguite presso la nostra sede autorizzata.',
    'Qualora necessario, alcune determinazioni speciali potranno essere subappaltate a laboratori esterni qualificati.',
    "Subappalto a laboratori esterni accreditati ACCREDIA secondo necessità analitica, chiaramente identificati all'interno del Rapporto di Prova."
  ],
  lab_opzioni_qualita_accredia: [
    'Le prove analitiche contrassegnate dal simbolo (*) non sono coperte da accreditamento ACCREDIA.',
    'Le analisi sono eseguite in conformità ai requisiti gestionali e tecnici della norma UNI EN ISO/IEC 17025.',
    "L'accreditamento ACCREDIA si riferisce unicamente alle prove indicate ed attesta la competenza tecnica del laboratorio."
  ],
  lab_opzioni_materiali_campionamento: [
    'Contenitori sterili monouso per campionamento microbiologico forniti gratuitamente dal laboratorio.',
    'Flaconi in vetro scuro con idoneo conservante chimico forniti dal laboratorio su richiesta del cliente.',
    'Nessun materiale fornito; campionamento eseguito autonomamente dal cliente con materiale idoneo proprio.'
  ],
  lab_opzioni_note_accettazione: [
    'I campioni vengono accettati dal lunedì al giovedì dalle ore 9:00 alle ore 16:00.',
    "All'atto della consegna, il campione deve essere accompagnato dalla Richiesta di Prova debitamente compilata.",
    'I campioni deperibili devono pervenire in regime di refrigerazione controllata (tra +2°C e +8°C).'
  ],
  lab_opzioni_altro_condizioni: [
    "Per qualsiasi contestazione in merito ai risultati, contattare la Direzione Tecnica entro 10 giorni dall'emissione del RdP.",
    'I Rapporti di Prova originali sono conservati in archivio digitale sicuro per un periodo minimo di 10 anni.',
    'Nessuna dicitura o condizione aggiuntiva concordata.'
  ]
} as const;

export type ClauseOptionStorageKey = keyof typeof CLAUSE_OPTION_DEFAULTS;

export interface MinimalStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function readStoredStringArray(
  storage: Pick<MinimalStorageLike, 'getItem'> | null | undefined,
  key: string,
  fallback: readonly string[]
): string[] {
  if (!storage) return [...fallback];
  try {
    const saved = storage.getItem(key);
    if (!saved) return [...fallback];
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed)) {
      const cleaned = parsed
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean);
      if (cleaned.length > 0) return cleaned;
    }
  } catch {
    // ignore parse errors
  }
  return [...fallback];
}

function readDirtySet(storage: Pick<MinimalStorageLike, 'getItem'> | null | undefined): Set<string> {
  if (!storage) return new Set();
  try {
    const raw = storage.getItem(LIMS_SETTINGS_DIRTY_KEYS_STORAGE);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((k): k is string => typeof k === 'string'));
    }
  } catch {
    // ignore
  }
  return new Set();
}

function readTimestampMap(
  storage: Pick<MinimalStorageLike, 'getItem'> | null | undefined
): Record<string, string> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(LIMS_SETTINGS_LOCAL_TS_STORAGE);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ...parsed };
    }
  } catch {
    // ignore
  }
  return {};
}

export function markLocalSettingModified(
  storage: MinimalStorageLike | null | undefined,
  key: string,
  isoNow: string = new Date().toISOString()
): void {
  if (!storage || !key) return;
  if (key === LIMS_SETTINGS_DIRTY_KEYS_STORAGE || key === LIMS_SETTINGS_LOCAL_TS_STORAGE) return;
  try {
    const dirty = readDirtySet(storage);
    dirty.add(key);
    storage.setItem(LIMS_SETTINGS_DIRTY_KEYS_STORAGE, JSON.stringify(Array.from(dirty)));

    const tsMap = readTimestampMap(storage);
    tsMap[key] = isoNow;
    storage.setItem(LIMS_SETTINGS_LOCAL_TS_STORAGE, JSON.stringify(tsMap));
  } catch {
    // storage full
  }
}

export function markLocalSettingSynced(
  storage: MinimalStorageLike | null | undefined,
  key: string,
  syncedForRawValue?: string,
  remoteUpdatedAt?: string
): void {
  if (!storage || !key) return;
  try {
    if (syncedForRawValue !== undefined) {
      const currentRaw = storage.getItem(key);
      if (currentRaw !== syncedForRawValue) {
        // Nel frattempo l'utente ha fatto una modifica più recente: mantieni dirty!
        return;
      }
    }
    const dirty = readDirtySet(storage);
    if (dirty.has(key)) {
      dirty.delete(key);
      storage.setItem(LIMS_SETTINGS_DIRTY_KEYS_STORAGE, JSON.stringify(Array.from(dirty)));
    }
    if (remoteUpdatedAt) {
      const tsMap = readTimestampMap(storage);
      tsMap[key] = remoteUpdatedAt;
      storage.setItem(LIMS_SETTINGS_LOCAL_TS_STORAGE, JSON.stringify(tsMap));
    }
  } catch {
    // ignore
  }
}

export function isLocalSettingDirty(
  storage: Pick<MinimalStorageLike, 'getItem'> | null | undefined,
  key: string
): boolean {
  return readDirtySet(storage).has(key);
}

export function getLocalSettingTimestamp(
  storage: Pick<MinimalStorageLike, 'getItem'> | null | undefined,
  key: string
): string | null {
  const tsMap = readTimestampMap(storage);
  return tsMap[key] || null;
}

/**
 * Decide se mantenere il valore locale invece di sovrascriverlo con quello scaricato da Supabase.
 * Protegge:
 * 1) I testi personalizzati di Condizioni Contrattuali e Privacy dai segnaposto remoti (Request 29),
 * 2) Qualsiasi modifica locale marcata "dirty" (non ancora confermata sul cloud, es. fatta all'avvio o offline),
 * 3) Qualsiasi modifica locale con timestamp più recente del record su Supabase.
 */
export function shouldKeepLocalOverRemoteSetting(params: {
  key: string;
  localVal: string | null;
  remoteVal: string | null;
  isDirty: boolean;
  localUpdatedAt?: string | null;
  remoteUpdatedAt?: string | null;
}): boolean {
  const { key, localVal, remoteVal, isDirty, localUpdatedAt, remoteUpdatedAt } = params;

  if (!shouldRemoteOverwriteLocalSetting(key, localVal, remoteVal)) {
    return true;
  }

  if (localVal !== null && isDirty) {
    return true;
  }

  if (localVal !== null && localUpdatedAt && remoteUpdatedAt) {
    const localMs = Date.parse(localUpdatedAt);
    const remoteMs = Date.parse(remoteUpdatedAt);
    if (Number.isFinite(localMs) && Number.isFinite(remoteMs) && localMs > remoteMs) {
      return true;
    }
  }

  return false;
}
