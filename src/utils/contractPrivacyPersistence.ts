import { Preventivo } from '../types';

export const BUILTIN_PLACEHOLDER_CONTRACT_TEXT =
  '1. ACCETTAZIONE DEL MANDATO: L\'esecuzione delle prove richieste è subordinata all\'accettazione formale del presente preventivo da parte del Cliente tramite timbro, firma e restituzione dello stesso.\n' +
  '2. LIMITAZIONE DI RESPONSABILITÀ: La responsabilità civile del Laboratorio nei confronti del Cliente per risarcimento danni di qualunque genere derivanti da negligenza o inadempienza è espressamente limitata a una somma massima non superiore all\'importo fatturato per la specifica prova o determinazione analitica che ha generato il danno.\n' +
  '3. CONSERVAZIONE DEI CAMPIONI: I residui dei campioni analizzati saranno conservati presso i nostri laboratori per un periodo massimo di 30 giorni consecutivi a partire dalla data di emissione del relativo Rapporto di Prova, trascorsi i quali si procederà al loro smaltimento in conformità alle leggi vigenti.\n' +
  '4. RISERVATEZZA E SEGRETO PROFESSIONALE: Le parti si impegnano a mantenere la massima riservatezza sulle informazioni scambiate e sui risultati analitici, che non saranno rivelati a soggetti esterni senza preventivo consenso scritto, salvo obblighi di legge.\n' +
  '5. PAGAMENTI E FORO COMPETENTE: Il mancato pagamento nei termini concordati comporterà l\'addebito degli interessi di mora ex D.Lgs. 231/2002. Per ogni controversia è esclusivamente competente l\'Ufficio Giudiziario competente per il territorio della sede legale del Laboratorio.';

export const BUILTIN_LEGACY_BIOCHEM_PRIVACY_TEXT =
  'I dati personali forniti dal Cliente verranno trattati dal Laboratorio Biochem S.r.l. esclusivamente per l\'adempimento delle prestazioni contrattuali e degli obblighi di legge. Il trattamento avviene in modo lecito, secondo correttezza e con l\'adozione di idonee misure di sicurezza. I dati non saranno ceduti a terzi, se non per adempimenti di legge o per l\'esecuzione di servizi subappaltati espressamente autorizzati. In ogni momento il Cliente potrà esercitare i diritti previsti dal Regolamento UE scrivendo all\'indirizzo e-mail del Titolare.';

export const BUILTIN_PLACEHOLDER_PRIVACY_TEXT =
  'I dati personali forniti dal Cliente verranno trattati dall\'Agenzia per lo Sviluppo – Azienda Speciale della Camera di Commercio del Gran Sasso d\'Italia esclusivamente per l\'adempimento delle prestazioni contrattuali e degli obblighi di legge (Regolamento UE 2016/679 – GDPR). Il trattamento avviene in modo lecito, secondo correttezza e con l\'adozione di idonee misure di sicurezza. I dati non saranno ceduti a terzi, se non per adempimenti di legge o per l\'esecuzione di servizi subappaltati espressamente autorizzati. In ogni momento il Cliente potrà esercitare i diritti previsti dal Regolamento UE scrivendo all\'indirizzo e-mail del Titolare.';

export const PROTECTED_CONTRACT_PRIVACY_KEYS = [
  'lab_default_contract_text',
  'lab_default_privacy_text',
  'lab_default_contract_model_name',
  'lab_default_contract_model_code',
  'lab_default_include_contract',
  'lab_default_include_privacy',
] as const;

export const LIMS_SETTINGS_SYNCED_EVENT = 'lims-settings-synced';

/**
 * Riconosce se un valore di impostazione è vuoto oppure coincide con un testo segnaposto predefinito
 * del codice sorgente (inclusi i vecchi segnaposto "Laboratorio Biochem S.r.l.").
 */
export function isBuiltinPlaceholderSetting(key: string, value?: string | null): boolean {
  if (value === null || value === undefined) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;

  if (key === 'lab_default_contract_text') {
    return trimmed === BUILTIN_PLACEHOLDER_CONTRACT_TEXT.trim();
  }
  if (key === 'lab_default_privacy_text') {
    return (
      trimmed === BUILTIN_LEGACY_BIOCHEM_PRIVACY_TEXT.trim() ||
      trimmed === BUILTIN_PLACEHOLDER_PRIVACY_TEXT.trim() ||
      trimmed.includes('Laboratorio Biochem S.r.l.')
    );
  }
  if (key === 'lab_default_contract_model_name') {
    return trimmed === 'CONDIZIONI GENERALE DI CONTRATTO - MOD. BIO-04 REV. 02';
  }
  if (key === 'lab_default_contract_model_code') {
    return trimmed === 'MOD. CONTR-01 REV. 01';
  }
  return false;
}

/**
 * Stabilisce se un valore scaricato da Supabase (`impostazioni_lims`) può sovrascrivere
 * il valore locale in `localStorage`.
 * Protegge i testi personalizzati di Condizioni Contrattuali e Privacy dall'essere sovrascritti
 * da eventuali vecchi segnaposto presenti sul cloud.
 */
export function shouldRemoteOverwriteLocalSetting(
  key: string,
  localVal: string | null,
  remoteVal: string | null
): boolean {
  if (remoteVal === null || remoteVal === undefined) return false;

  if (
    key === 'lab_default_contract_text' ||
    key === 'lab_default_privacy_text' ||
    key === 'lab_default_contract_model_name' ||
    key === 'lab_default_contract_model_code'
  ) {
    const localIsCustom = Boolean(localVal && localVal.trim()) && !isBuiltinPlaceholderSetting(key, localVal);
    const remoteIsPlaceholder = isBuiltinPlaceholderSetting(key, remoteVal);
    if (localIsCustom && remoteIsPlaceholder) {
      return false;
    }
  }

  return true;
}

export interface RecoveredContractPrivacyModels {
  contractText?: string;
  privacyText?: string;
  contractModelName?: string;
  contractModelCode?: string;
  includeContract?: boolean;
  includePrivacy?: boolean;
}

/**
 * Recupera automaticamente gli ultimi testi personalizzati (non segnaposto) di Condizioni Contrattuali
 * e Informativa Privacy dai preventivi già salvati in archivio, ordinati dal più recente.
 */
export function recoverContractPrivacyFromPreventivi(
  preventivi: Array<
    Pick<
      Preventivo,
      | 'id'
      | 'dataCreazione'
      | 'contractText'
      | 'privacyText'
      | 'contractModelName'
      | 'contractModelCode'
      | 'includeContract'
      | 'includePrivacy'
    >
  >
): RecoveredContractPrivacyModels {
  if (!Array.isArray(preventivi) || preventivi.length === 0) return {};

  const sorted = [...preventivi].sort((a, b) => {
    const da = (a.dataCreazione || '').trim();
    const db = (b.dataCreazione || '').trim();
    if (da !== db) return db.localeCompare(da);
    return (b.id || '').localeCompare(a.id || '');
  });

  const recovered: RecoveredContractPrivacyModels = {};

  for (const prev of sorted) {
    if (
      !recovered.contractText &&
      prev.contractText &&
      !isBuiltinPlaceholderSetting('lab_default_contract_text', prev.contractText)
    ) {
      recovered.contractText = prev.contractText;
      if (typeof prev.includeContract === 'boolean') {
        recovered.includeContract = prev.includeContract;
      }
    }

    if (
      !recovered.privacyText &&
      prev.privacyText &&
      !isBuiltinPlaceholderSetting('lab_default_privacy_text', prev.privacyText)
    ) {
      recovered.privacyText = prev.privacyText;
      if (typeof prev.includePrivacy === 'boolean') {
        recovered.includePrivacy = prev.includePrivacy;
      }
    }

    if (
      !recovered.contractModelName &&
      prev.contractModelName &&
      !isBuiltinPlaceholderSetting('lab_default_contract_model_name', prev.contractModelName)
    ) {
      recovered.contractModelName = prev.contractModelName;
    }

    if (
      !recovered.contractModelCode &&
      prev.contractModelCode &&
      !isBuiltinPlaceholderSetting('lab_default_contract_model_code', prev.contractModelCode)
    ) {
      recovered.contractModelCode = prev.contractModelCode;
    }

    if (
      recovered.contractText &&
      recovered.privacyText &&
      recovered.contractModelName &&
      recovered.contractModelCode
    ) {
      break;
    }
  }

  return recovered;
}
