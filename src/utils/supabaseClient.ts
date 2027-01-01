/// <reference types="vite/client" />
import { createClient } from '@supabase/supabase-js';
import { 
  Client, 
  Prova, 
  Pacchetto, 
  Preventivo, 
  Reagente, 
  ReagenteRitirato, 
  AccettazioneCampione, 
  Operator, 
  PraticaFatturazione, 
  AuditLog,
  Strumento
} from '../types';
import { sanitizeOperatorsList } from './operatorSanitizer';
import {
  LIMS_SETTINGS_SYNCED_EVENT,
  isBuiltinPlaceholderSetting
} from './contractPrivacyPersistence';
import {
  markLocalSettingModified,
  markLocalSettingSynced,
  isLocalSettingDirty,
  getLocalSettingTimestamp,
  shouldKeepLocalOverRemoteSetting
} from './clauseArchivePersistence';

// Retrieve Supabase config from environment variables (compatibile sia con Vite browser sia con Node/tsx per gli unit test)
const metaEnv = (import.meta as any)?.env || (typeof process !== 'undefined' ? process.env : {}) || {};
const rawUrl = (metaEnv.VITE_SUPABASE_URL || '').trim();
const rawKey = (metaEnv.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = !!(
  rawUrl &&
  rawKey &&
  rawUrl !== 'https://your-supabase-project.supabase.co' &&
  (rawUrl.startsWith('http://') || rawUrl.startsWith('https://'))
);

export const supabase = isSupabaseConfigured 
  ? createClient(rawUrl, rawKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }) 
  : null;

export function formatSupabaseError(error: any): string {
  if (!error) return 'Errore sconosciuto';
  if (typeof error === 'string') return error;
  
  const errStr = String(error?.message || error || '');
  if (errStr.includes('Failed to fetch') || errStr.includes('NetworkError')) {
    return "💡 CONNESSIONE IMPOSSIBILE (Failed to fetch):\nIl server Supabase non risponde o l'URL impostato nelle variabili d'ambiente non è raggiungibile. Verifica le impostazioni di rete o il pannello di hosting. L'applicazione continuerà a funzionare perfettamente in modalità locale con salvataggio automatico sul browser.";
  }

  const parts = [];
  if (error.message) parts.push(`Messaggio: ${error.message}`);
  if (error.details) parts.push(`Dettagli: ${error.details}`);
  if (error.hint) parts.push(`Suggerimento: ${error.hint}`);
  if (error.code) parts.push(`Codice errore: ${error.code}`);
  
  if (error.code === '42501') {
    parts.push('\n💡 NOTA RLS (Row Level Security): Operazione non consentita dai permessi di sicurezza del database. Assicurati di aver effettuato l\'accesso con un profilo attivo (attivo = true) e di disporre del ruolo autorizzato (es. ADMIN / RT / VRT / AM) per questa operazione.');
  } else if (error.code === '42703') {
    parts.push('\n💡 NOTA COLONNA MANCANTE: Alcune colonne inviate non esistono nella tabella. Incolla il codice SQL corretto ed esegui la ricreazione del DB nel SQL Editor di Supabase.');
  } else if (error.code === '42P01') {
    parts.push('\n💡 NOTA TABELLA MANCANTE: La tabella cercata non esiste nel tuo database Supabase. Vai su Supabase -> SQL Editor, copia il codice SQL completo dal pulsante nel dashboard, incollalo, premi "Run" per creare correttamente tutte le 10 tabelle del sistema.');
  } else if (error.code === '23502') {
    parts.push('\n💡 NOTA VINCOLO NOT-NULL: Una colonna nel database ha un vincolo NOT NULL ma ha ricevuto un valore vuoto/nullo. Per risolvere nel database, vai su Supabase -> SQL Editor ed esegui:\nALTER TABLE clienti ALTER COLUMN email DROP NOT NULL;');
  }

  if (parts.length === 0) {
    try {
      const keys = Object.keys(error);
      if (keys.length > 0) {
        return keys.map((k) => `${k}: ${typeof error[k] === 'object' ? JSON.stringify(error[k]) : error[k]}`).join(' | ');
      }
      return String(error);
    } catch (e) {
      return JSON.stringify(error);
    }
  }
  return parts.join('\n');
}

// ==========================================
// 1. CLIENTS MAPPING & ACTIONS (Tabella: 'clienti')
// ==========================================
export function mapClientToDb(client: Client) {
  return {
    id: client.id,
    denominazione: client.denominazione || '',
    nome: client.nome || '',
    cognome: client.cognome || '',
    partita_iva: client.partitaIva || '',
    codice_fiscale: client.codiceFiscale || '',
    email: client.email || '',
    pec: client.pec || '',
    codice_destinatario: client.codiceDestinatario || '',
    telefono: client.telefono || '',
    indirizzo: client.indirizzo || '',
    comune: client.comune || '',
    note: client.note || '',
    fatturato_annuo: client.fatturatoAnnuo || {},
    categorie_fatturato: client.categorieFatturato || {}
  };
}

export function mapDbToClient(db: any): Client {
  return {
    id: db.id,
    denominazione: db.denominazione || `${db.cognome || ''} ${db.nome || ''}`.trim() || 'Cliente Senza Nome',
    nome: db.nome || undefined,
    cognome: db.cognome || undefined,
    partitaIva: db.partita_iva !== undefined && db.partita_iva !== null ? db.partita_iva : (db.partitaIva || ''),
    codiceFiscale: db.codice_fiscale !== undefined && db.codice_fiscale !== null ? db.codice_fiscale : (db.codiceFiscale || undefined),
    email: db.email || '',
    pec: db.pec || undefined,
    codiceDestinatario: db.codice_destinatario !== undefined && db.codice_destinatario !== null ? db.codice_destinatario : (db.codiceDestinatario || undefined),
    telefono: db.telefono || '',
    indirizzo: db.indirizzo || '',
    comune: db.comune || undefined,
    note: db.note || undefined,
    fatturatoAnnuo: typeof db.fatturato_annuo === 'object' && db.fatturato_annuo !== null 
      ? db.fatturato_annuo 
      : (typeof db.fatturatoAnnuo === 'object' && db.fatturatoAnnuo !== null ? db.fatturatoAnnuo : {}),
    categorieFatturato: typeof db.categorie_fatturato === 'object' && db.categorie_fatturato !== null 
      ? db.categorie_fatturato 
      : (typeof db.categorieFatturato === 'object' && db.categorieFatturato !== null ? db.categorieFatturato : {})
  };
}

export async function fetchClientsFromSupabase(): Promise<Client[]> {
  if (!supabase) return [];
  const [{ data, error }, extMetaMap] = await Promise.all([
    supabase.from('clienti').select('*').order('denominazione', { ascending: true }),
    fetchJsonMetaFromImpostazioni<ClientExtMeta>(CLIENTI_EXT_META_KEY)
  ]);
  if (error) throw error;
  return (data || []).map(row => {
    const mapped = mapDbToClient(row);
    const meta = extMetaMap[mapped.id];
    if (meta?.tipologiaCliente) {
      mapped.tipologiaCliente = meta.tipologiaCliente;
    } else if (row.tipologia_cliente) {
      mapped.tipologiaCliente = row.tipologia_cliente;
    }
    if (meta?.studioIntermediarioId) {
      mapped.studioIntermediarioId = meta.studioIntermediarioId;
    } else if (row.studio_intermediario_id) {
      mapped.studioIntermediarioId = row.studio_intermediario_id;
    }
    return mapped;
  });
}

function extractClientExtMeta(client: Client): ClientExtMeta | null {
  const meta: ClientExtMeta = {};
  if (client.tipologiaCliente && client.tipologiaCliente !== 'Diretto') {
    meta.tipologiaCliente = client.tipologiaCliente;
  }
  if (client.studioIntermediarioId && client.studioIntermediarioId.trim()) {
    meta.studioIntermediarioId = client.studioIntermediarioId.trim();
  }
  return Object.keys(meta).length > 0 ? meta : null;
}

async function syncSingleClientExtMeta(client: Client): Promise<void> {
  if (!supabase) return;
  const metaMap = await fetchJsonMetaFromImpostazioni<ClientExtMeta>(CLIENTI_EXT_META_KEY);
  const extracted = extractClientExtMeta(client);
  if (extracted) {
    metaMap[client.id] = extracted;
  } else {
    delete metaMap[client.id];
  }
  await saveJsonMetaToImpostazioni(CLIENTI_EXT_META_KEY, metaMap);
}

async function syncAllClientiExtMeta(clientsList: Client[]): Promise<void> {
  if (!supabase) return;
  const metaMap = await fetchJsonMetaFromImpostazioni<ClientExtMeta>(CLIENTI_EXT_META_KEY);
  for (const c of clientsList) {
    const extracted = extractClientExtMeta(c);
    if (extracted) {
      metaMap[c.id] = extracted;
    } else {
      delete metaMap[c.id];
    }
  }
  await saveJsonMetaToImpostazioni(CLIENTI_EXT_META_KEY, metaMap);
}

export async function insertClientToSupabase(client: Client): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('clienti').insert([mapClientToDb(client)]);
  if (error) throw error;
  await syncSingleClientExtMeta(client);
}

export async function updateClientInSupabase(client: Client): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('clienti').upsert([mapClientToDb(client)]);
  if (error) throw error;
  await syncSingleClientExtMeta(client);
}

export async function deleteClientFromSupabase(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('clienti').delete().eq('id', id);
  if (error) throw error;
  const metaMap = await fetchJsonMetaFromImpostazioni<ClientExtMeta>(CLIENTI_EXT_META_KEY);
  if (id in metaMap) {
    delete metaMap[id];
    await saveJsonMetaToImpostazioni(CLIENTI_EXT_META_KEY, metaMap);
  }
}

// ==========================================
// 2. PROVE MAPPING & ACTIONS (Tabella: 'prove')
// ==========================================
const PROVE_EXT_META_KEY = 'lims_prove_ext_meta';
const ACCETTAZIONI_INVIO_META_KEY = 'lims_accettazioni_rdp_invio_meta';
const REAGENTI_EXT_META_KEY = 'lims_reagenti_ext_meta';
const PREVENTIVI_EXT_META_KEY = 'lims_preventivi_ext_meta';
const CLIENTI_EXT_META_KEY = 'lims_clienti_ext_meta';

interface ClientExtMeta {
  tipologiaCliente?: Client['tipologiaCliente'];
  studioIntermediarioId?: string;
}

interface PreventivoExtMeta {
  forfaitPerGruppo?: Record<string, number>;
  isPreventivoPerContoTerzi?: boolean;
  fatturazioneACaricoClienteFinale?: boolean;
}

interface ReagenteExtMeta {
  quantitaIniziale?: number;
  preparazioneDiluizione?: Reagente['preparazioneDiluizione'];
}

interface ProvaExtMeta {
  tipoMetodoCalcolo?: Prova['tipoMetodoCalcolo'];
  opzioniMicrobiologia?: Prova['opzioniMicrobiologia'];
  standardAcidiGrassi?: Prova['standardAcidiGrassi'];
  opzioniReportAcidiGrassi?: Prova['opzioniReportAcidiGrassi'];
  eseguitaAllEsterno?: boolean;
  laboratorioEsternoNome?: string;
  costoEsterno?: number;
}

interface AccettazioneInvioMeta {
  rdpInviatoIl?: string;
  rdpInviatoCanale?: AccettazioneCampione['rdpInviatoCanale'];
  rdpInviatoDestinatario?: string;
  // Metadati ACCREDIA DT-09-DL (Riesame Tecnico, Approvazione, Data Congelata & Integrità)
  statoEmissioneRdp?: AccettazioneCampione['statoEmissioneRdp'];
  riesaminatoDa?: string;
  ruoloRiesaminatore?: string;
  dataOraRiesame?: string;
  noteRiesameTecnico?: string;
  approvatoDa?: string;
  ruoloApprovatore?: string;
  dataOraApprovazione?: string;
  dataEmissioneRdp?: string;
  hashIntegritaRdp?: string;
}

function extractAccettazioneExtMeta(a: AccettazioneCampione): AccettazioneInvioMeta | null {
  const meta: AccettazioneInvioMeta = {};
  if (a.rdpInviatoIl) meta.rdpInviatoIl = a.rdpInviatoIl;
  if (a.rdpInviatoCanale) meta.rdpInviatoCanale = a.rdpInviatoCanale;
  if (a.rdpInviatoDestinatario) meta.rdpInviatoDestinatario = a.rdpInviatoDestinatario;
  if (a.statoEmissioneRdp) meta.statoEmissioneRdp = a.statoEmissioneRdp;
  if (a.riesaminatoDa) meta.riesaminatoDa = a.riesaminatoDa;
  if (a.ruoloRiesaminatore) meta.ruoloRiesaminatore = a.ruoloRiesaminatore;
  if (a.dataOraRiesame) meta.dataOraRiesame = a.dataOraRiesame;
  if (a.noteRiesameTecnico) meta.noteRiesameTecnico = a.noteRiesameTecnico;
  if (a.approvatoDa) meta.approvatoDa = a.approvatoDa;
  if (a.ruoloApprovatore) meta.ruoloApprovatore = a.ruoloApprovatore;
  if (a.dataOraApprovazione) meta.dataOraApprovazione = a.dataOraApprovazione;
  if (a.dataEmissioneRdp) meta.dataEmissioneRdp = a.dataEmissioneRdp;
  if (a.hashIntegritaRdp) meta.hashIntegritaRdp = a.hashIntegritaRdp;
  return Object.keys(meta).length > 0 ? meta : null;
}

function extractProvaExtMeta(p: Prova): ProvaExtMeta | null {
  const meta: ProvaExtMeta = {};
  if (p.tipoMetodoCalcolo) meta.tipoMetodoCalcolo = p.tipoMetodoCalcolo;
  if (p.opzioniMicrobiologia) meta.opzioniMicrobiologia = p.opzioniMicrobiologia;
  if (p.standardAcidiGrassi && p.standardAcidiGrassi.length > 0) meta.standardAcidiGrassi = p.standardAcidiGrassi;
  if (p.opzioniReportAcidiGrassi) meta.opzioniReportAcidiGrassi = p.opzioniReportAcidiGrassi;
  if (p.eseguitaAllEsterno) meta.eseguitaAllEsterno = p.eseguitaAllEsterno;
  if (p.laboratorioEsternoNome) meta.laboratorioEsternoNome = p.laboratorioEsternoNome;
  if (p.costoEsterno !== undefined) meta.costoEsterno = p.costoEsterno;
  return Object.keys(meta).length > 0 ? meta : null;
}

async function fetchJsonMetaFromImpostazioni<T>(chiave: string): Promise<Record<string, T>> {
  if (!supabase) return {};
  try {
    const { data, error } = await supabase
      .from('impostazioni_lims')
      .select('valore')
      .eq('chiave', chiave)
      .maybeSingle();
    if (error || !data?.valore) return {};
    const v = data.valore;
    if (v && typeof v === 'object' && v.parsed && typeof v.parsed === 'object') {
      return v.parsed as Record<string, T>;
    }
    if (v && typeof v === 'object' && typeof v.raw === 'string') {
      return JSON.parse(v.raw) as Record<string, T>;
    }
    return (typeof v === 'object' ? v : {}) as Record<string, T>;
  } catch {
    return {};
  }
}

async function saveJsonMetaToImpostazioni<T>(chiave: string, mapObj: Record<string, T>): Promise<void> {
  if (!supabase) return;
  try {
    const raw = JSON.stringify(mapObj);
    await supabase.from('impostazioni_lims').upsert([
      {
        chiave,
        valore: { raw, parsed: mapObj },
        updated_at: new Date().toISOString()
      }
    ]);
  } catch {
    // Non bloccare il salvataggio principale se impostazioni_lims non è ancora disponibile
  }
}

async function syncSingleProvaExtMeta(p: Prova): Promise<void> {
  if (!supabase) return;
  const metaMap = await fetchJsonMetaFromImpostazioni<ProvaExtMeta>(PROVE_EXT_META_KEY);
  const extracted = extractProvaExtMeta(p);
  if (extracted) {
    metaMap[p.id] = extracted;
  } else {
    delete metaMap[p.id];
  }
  await saveJsonMetaToImpostazioni(PROVE_EXT_META_KEY, metaMap);
}

async function syncAllProveExtMeta(proveList: Prova[]): Promise<void> {
  if (!supabase) return;
  const metaMap = await fetchJsonMetaFromImpostazioni<ProvaExtMeta>(PROVE_EXT_META_KEY);
  for (const p of proveList) {
    const extracted = extractProvaExtMeta(p);
    if (extracted) {
      metaMap[p.id] = extracted;
    } else {
      delete metaMap[p.id];
    }
  }
  await saveJsonMetaToImpostazioni(PROVE_EXT_META_KEY, metaMap);
}

async function syncSingleAccettazioneInvioMeta(a: AccettazioneCampione): Promise<void> {
  if (!supabase) return;
  const metaMap = await fetchJsonMetaFromImpostazioni<AccettazioneInvioMeta>(ACCETTAZIONI_INVIO_META_KEY);
  const extracted = extractAccettazioneExtMeta(a);
  if (extracted) {
    metaMap[a.id] = extracted;
  } else {
    delete metaMap[a.id];
  }
  await saveJsonMetaToImpostazioni(ACCETTAZIONI_INVIO_META_KEY, metaMap);
}

async function syncAllAccettazioniInvioMeta(accList: AccettazioneCampione[]): Promise<void> {
  if (!supabase) return;
  const metaMap = await fetchJsonMetaFromImpostazioni<AccettazioneInvioMeta>(ACCETTAZIONI_INVIO_META_KEY);
  for (const a of accList) {
    const extracted = extractAccettazioneExtMeta(a);
    if (extracted) {
      metaMap[a.id] = extracted;
    } else {
      delete metaMap[a.id];
    }
  }
  await saveJsonMetaToImpostazioni(ACCETTAZIONI_INVIO_META_KEY, metaMap);
}

export function mapProvaToDb(prova: Prova) {
  return {
    id: prova.id,
    nome: prova.nome,
    categoria_merceologica: prova.categoriaMerceologica,
    metodo_analitico: prova.metodoAnalitico,
    prezzo_listino: prova.prezzoListino,
    tempo_esecuzione_giorni: prova.tempoEsecuzioneGiorni,
    descrizione: prova.descrizione || null,
    accreditata_accredia: prova.accreditataAccredia || false,
    punti_incertezza: prova.puntiIncertezza || [],
    punti_ripetibilita: prova.puntiRipetibilita || [],
    limite_quantificazione: prova.limiteQuantificazione || null,
    unita_misura: prova.unitaMisura || null,
    limiti_riferimento: prova.limitiRiferimento || [],
    formula_calcolo: prova.formulaCalcolo || null,
    variabili_calcolo: prova.variabiliCalcolo || [],
    tecnico_esecutore: prova.tecnicoEsecutore || null
  };
}

export function mapDbToProva(db: any, extMeta?: ProvaExtMeta): Prova {
  return {
    id: db.id,
    nome: db.nome || '',
    categoriaMerceologica: db.categoria_merceologica || '',
    metodoAnalitico: db.metodo_analitico || '',
    prezzoListino: Number(db.prezzo_listino) || 0,
    tempoEsecuzioneGiorni: Number(db.tempo_esecuzione_giorni) || 0,
    descrizione: db.descrizione || undefined,
    accreditataAccredia: !!db.accreditata_accredia,
    puntiIncertezza: Array.isArray(db.punti_incertezza) ? db.punti_incertezza : [],
    puntiRipetibilita: Array.isArray(db.punti_ripetibilita) ? db.punti_ripetibilita : [],
    limiteQuantificazione: db.limite_quantificazione || undefined,
    unitaMisura: db.unita_misura || undefined,
    limitiRiferimento: Array.isArray(db.limiti_riferimento) ? db.limiti_riferimento : [],
    formulaCalcolo: db.formula_calcolo || undefined,
    variabiliCalcolo: Array.isArray(db.variabili_calcolo) ? db.variabili_calcolo : undefined,
    tecnicoEsecutore: db.tecnico_esecutore || undefined,
    tipoMetodoCalcolo: db.tipo_metodo_calcolo || extMeta?.tipoMetodoCalcolo || undefined,
    opzioniMicrobiologia: db.opzioni_microbiologia || extMeta?.opzioniMicrobiologia || undefined,
    standardAcidiGrassi: Array.isArray(db.standard_acidi_grassi) ? db.standard_acidi_grassi : (extMeta?.standardAcidiGrassi || undefined),
    opzioniReportAcidiGrassi: db.opzioni_report_acidi_grassi || extMeta?.opzioniReportAcidiGrassi || undefined,
    eseguitaAllEsterno: db.eseguita_all_esterno !== undefined ? !!db.eseguita_all_esterno : (extMeta?.eseguitaAllEsterno || undefined),
    laboratorioEsternoNome: db.laboratorio_esterno_nome || extMeta?.laboratorioEsternoNome || undefined,
    costoEsterno: db.costo_esterno !== undefined && db.costo_esterno !== null ? Number(db.costo_esterno) : extMeta?.costoEsterno
  };
}

export async function fetchProveFromSupabase(): Promise<Prova[]> {
  if (!supabase) return [];
  const [{ data, error }, extMetaMap] = await Promise.all([
    supabase.from('prove').select('*').order('nome', { ascending: true }),
    fetchJsonMetaFromImpostazioni<ProvaExtMeta>(PROVE_EXT_META_KEY)
  ]);
  if (error) throw error;
  return (data || []).map(row => mapDbToProva(row, extMetaMap[row.id]));
}

export async function insertProvaToSupabase(p: Prova): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('prove').insert([mapProvaToDb(p)]);
  if (error) throw error;
  await syncSingleProvaExtMeta(p);
}

export async function updateProvaInSupabase(p: Prova): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('prove').upsert([mapProvaToDb(p)]);
  if (error) throw error;
  await syncSingleProvaExtMeta(p);
}

export async function deleteProvaFromSupabase(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('prove').delete().eq('id', id);
  if (error) throw error;
  const metaMap = await fetchJsonMetaFromImpostazioni<ProvaExtMeta>(PROVE_EXT_META_KEY);
  if (id in metaMap) {
    delete metaMap[id];
    await saveJsonMetaToImpostazioni(PROVE_EXT_META_KEY, metaMap);
  }
}

// ==========================================
// 3. PACCHETTI MAPPING & ACTIONS (Tabella: 'pacchetti')
// ==========================================
export function mapPacchettoToDb(p: Pacchetto) {
  return {
    id: p.id,
    nome: p.nome,
    descrizione: p.descrizione,
    categoria_merceologica: p.categoriaMerceologica,
    prove_ids: p.proveIds || [],
    prezzo_scontato: p.prezzoScontato
  };
}

export function mapDbToPacchetto(db: any): Pacchetto {
  return {
    id: db.id,
    nome: db.nome || '',
    descrizione: db.descrizione || '',
    categoriaMerceologica: db.categoria_merceologica || '',
    proveIds: Array.isArray(db.prove_ids) ? db.prove_ids : [],
    prezzoScontato: Number(db.prezzo_scontato) || 0
  };
}

export async function fetchPacchettiFromSupabase(): Promise<Pacchetto[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('pacchetti').select('*').order('nome', { ascending: true });
  if (error) throw error;
  return (data || []).map(mapDbToPacchetto);
}

export async function insertPacchettoToSupabase(p: Pacchetto): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('pacchetti').insert([mapPacchettoToDb(p)]);
  if (error) throw error;
}

export async function updatePacchettoInSupabase(p: Pacchetto): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('pacchetti').upsert([mapPacchettoToDb(p)]);
  if (error) throw error;
}

export async function deletePacchettoFromSupabase(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('pacchetti').delete().eq('id', id);
  if (error) throw error;
}

// ==========================================
// 4. PREVENTIVI MAPPING & ACTIONS (Tabella: 'preventivi')
// ==========================================
export function mapPreventivoToDb(p: Preventivo) {
  return {
    id: p.id,
    codice: p.codice,
    cliente_id: p.clienteId,
    data_creazione: p.dataCreazione,
    stato: p.stato,
    prove_selezionate: p.proveSelezionate || [],
    pacchetti_selezionati: p.pacchettiSelezionati || [],
    totale: p.totale,
    sconto_percentuale: p.scontoPercentuale || null,
    nascondi_prezzi_singoli: p.nascondiPrezziSingoli || false,
    is_totale_manuale_forfait: p.isTotaleManualeForfait || false,
    totale_manuale_forfait: p.totaleManualeForfait !== undefined ? p.totaleManualeForfait : null,
    note: p.note || null,
    nota_qualita_personalizzata: p.notaQualitaPersonalizzata || null,
    stato_history: p.statoHistory || [],
    validita_offerta: p.validitaOfferta || null,
    oggetto_offerta: p.oggettoOfferta || null,
    premessa_offerta: p.premessaOfferta || null,
    modalita_condizioni: p.modalitaCondizioni || null,
    metodo_campionamento: p.metodoCampionamento || null,
    quantita_campione: p.quantitaCampione || null,
    tempo_consegna: p.tempoConsegna || null,
    modalita_invio_rapporto: p.modalitaInvioRapporto || null,
    prova_subappaltata: p.provaSubappaltata || null,
    titolo_modulo: p.titoloModulo || null,
    include_privacy: p.includePrivacy !== undefined ? p.includePrivacy : true,
    privacy_text: p.privacyText || null,
    professionista_id: p.professionistaId || null,
    nome_professionista: p.nomeProfessionista || null,
    cliente_finale_id: p.clienteFinaleId || null,
    nome_cliente_finale: p.nomeClienteFinale || null,
    include_contract: p.includeContract !== undefined ? p.includeContract : true,
    contract_text: p.contractText || null,
    contract_model_name: p.contractModelName || null,
    contract_model_code: p.contractModelCode || null,
    nome_modulo: p.nomeModulo || null,
    note_qualita_accredia: p.noteQualitaAccredia || null,
    materiali_campionamento: p.materialiCampionamento || null,
    note_accettazione: p.noteAccettazione || null,
    altro_condizioni: p.altroCondizioni || null,
    destinatario_finale: p.destinatarioFinale || null,
    numero_protocollo: p.numeroProtocollo || null,
    data_protocollo: p.dataProtocollo || null,
    revisione: p.revisione || 0,
    is_revisione: p.isRevisione || false,
    codice_origine: p.codiceOrigine || null,
    preventivo_origine_id: p.preventivoOrigineId || null
  };
}

const cleanDbDateOnly = (val: any): string => {
  if (!val || typeof val !== 'string') return '';
  return val.split('T')[0].trim();
};

export function mapDbToPreventivo(db: any): Preventivo {
  return {
    id: db.id,
    codice: db.codice || '',
    clienteId: db.cliente_id || '',
    dataCreazione: cleanDbDateOnly(db.data_creazione),
    stato: db.stato || 'In Approvazione',
    proveSelezionate: Array.isArray(db.prove_selezionate) ? db.prove_selezionate : [],
    pacchettiSelezionati: Array.isArray(db.pacchetti_selezionati) ? db.pacchetti_selezionati : [],
    totale: Number(db.totale) || 0,
    scontoPercentuale: db.sconto_percentuale !== null ? Number(db.sconto_percentuale) : undefined,
    nascondiPrezziSingoli: !!db.nascondi_prezzi_singoli,
    isTotaleManualeForfait: !!db.is_totale_manuale_forfait,
    totaleManualeForfait: db.totale_manuale_forfait !== null && db.totale_manuale_forfait !== undefined ? Number(db.totale_manuale_forfait) : undefined,
    note: db.note || undefined,
    notaQualitaPersonalizzata: db.nota_qualita_personalizzata || undefined,
    statoHistory: Array.isArray(db.stato_history) ? db.stato_history : [],
    validitaOfferta: db.validita_offerta || undefined,
    oggettoOfferta: db.oggetto_offerta || undefined,
    premessaOfferta: db.premessa_offerta || undefined,
    modalitaCondizioni: db.modalita_condizioni || undefined,
    metodoCampionamento: db.metodo_campionamento || undefined,
    quantitaCampione: db.quantita_campione || undefined,
    tempoConsegna: db.tempo_consegna || undefined,
    modalitaInvioRapporto: db.modalita_invio_rapporto || undefined,
    provaSubappaltata: db.prova_subappaltata || undefined,
    titoloModulo: db.titolo_modulo || undefined,
    includePrivacy: db.include_privacy !== null ? !!db.include_privacy : true,
    privacyText: db.privacy_text || undefined,
    professionistaId: db.professionista_id || undefined,
    nomeProfessionista: db.nome_professionista || undefined,
    clienteFinaleId: db.cliente_finale_id || undefined,
    nomeClienteFinale: db.nome_cliente_finale || undefined,
    includeContract: db.include_contract !== null ? !!db.include_contract : true,
    contractText: db.contract_text || undefined,
    contractModelName: db.contract_model_name || undefined,
    contractModelCode: db.contract_model_code || undefined,
    nomeModulo: db.nome_modulo || undefined,
    noteQualitaAccredia: db.note_qualita_accredia || undefined,
    materialiCampionamento: db.materiali_campionamento || undefined,
    noteAccettazione: db.note_accettazione || undefined,
    altroCondizioni: db.altro_condizioni || undefined,
    destinatarioFinale: db.destinatario_finale || undefined,
    numeroProtocollo: db.numero_protocollo || undefined,
    dataProtocollo: cleanDbDateOnly(db.data_protocollo) || undefined,
    revisione: db.revisione !== undefined && db.revisione !== null ? Number(db.revisione) : (() => {
      const match = (db.codice || '').match(/Rev\.\s*(\d+)/i);
      return match ? parseInt(match[1], 10) : undefined;
    })(),
    isRevisione: db.is_revisione !== undefined && db.is_revisione !== null ? !!db.is_revisione : /Rev\.\s*\d+/i.test(db.codice || ''),
    codiceOrigine: db.codice_origine || (() => {
      if (/Rev\.\s*\d+/i.test(db.codice || '')) {
        return (db.codice || '').replace(/\s+Rev\.\s*\d+/i, '').trim();
      }
      return undefined;
    })(),
    preventivoOrigineId: db.preventivo_origine_id || undefined
  };
}

function extractPreventivoExtMeta(p: Preventivo): PreventivoExtMeta | null {
  const meta: PreventivoExtMeta = {};
  if (p.forfaitPerGruppo && typeof p.forfaitPerGruppo === 'object') {
    const cleaned: Record<string, number> = {};
    for (const [k, v] of Object.entries(p.forfaitPerGruppo)) {
      const key = k.trim();
      const num = Number(v);
      if (key && Number.isFinite(num) && num >= 0) {
        cleaned[key] = num;
      }
    }
    if (Object.keys(cleaned).length > 0) {
      meta.forfaitPerGruppo = cleaned;
    }
  }
  if (p.isPreventivoPerContoTerzi) {
    meta.isPreventivoPerContoTerzi = true;
  }
  if (p.fatturazioneACaricoClienteFinale) {
    meta.fatturazioneACaricoClienteFinale = true;
  }
  return Object.keys(meta).length > 0 ? meta : null;
}

async function syncSinglePreventivoExtMeta(p: Preventivo): Promise<void> {
  if (!supabase) return;
  const metaMap = await fetchJsonMetaFromImpostazioni<PreventivoExtMeta>(PREVENTIVI_EXT_META_KEY);
  const extracted = extractPreventivoExtMeta(p);
  if (extracted) {
    metaMap[p.id] = extracted;
  } else {
    delete metaMap[p.id];
  }
  await saveJsonMetaToImpostazioni(PREVENTIVI_EXT_META_KEY, metaMap);
}

async function syncAllPreventiviExtMeta(preventiviList: Preventivo[]): Promise<void> {
  if (!supabase) return;
  const metaMap = await fetchJsonMetaFromImpostazioni<PreventivoExtMeta>(PREVENTIVI_EXT_META_KEY);
  for (const p of preventiviList) {
    const extracted = extractPreventivoExtMeta(p);
    if (extracted) {
      metaMap[p.id] = extracted;
    } else {
      delete metaMap[p.id];
    }
  }
  await saveJsonMetaToImpostazioni(PREVENTIVI_EXT_META_KEY, metaMap);
}

export async function fetchPreventiviFromSupabase(options?: { fromDate?: string }): Promise<Preventivo[]> {
  if (!supabase) return [];
  let query = supabase.from('preventivi').select('*').order('data_creazione', { ascending: false });
  if (options?.fromDate) {
    query = query.gte('data_creazione', options.fromDate);
  }
  const [{ data, error }, extMetaMap] = await Promise.all([
    query,
    fetchJsonMetaFromImpostazioni<PreventivoExtMeta>(PREVENTIVI_EXT_META_KEY)
  ]);
  if (error) throw error;
  return (data || []).map(row => {
    const mapped = mapDbToPreventivo(row);
    const meta = extMetaMap[mapped.id];
    if (meta?.forfaitPerGruppo && Object.keys(meta.forfaitPerGruppo).length > 0) {
      mapped.forfaitPerGruppo = meta.forfaitPerGruppo;
    } else if (row.forfait_per_gruppo && typeof row.forfait_per_gruppo === 'object') {
      mapped.forfaitPerGruppo = row.forfait_per_gruppo;
    }
    if (meta?.isPreventivoPerContoTerzi !== undefined) {
      mapped.isPreventivoPerContoTerzi = Boolean(meta.isPreventivoPerContoTerzi);
    }
    if (meta?.fatturazioneACaricoClienteFinale !== undefined) {
      mapped.fatturazioneACaricoClienteFinale = Boolean(meta.fatturazioneACaricoClienteFinale);
    }
    return mapped;
  });
}

export async function insertPreventivoToSupabase(p: Preventivo): Promise<void> {
  if (!supabase) return;
  const payload = mapPreventivoToDb(p);
  const { error } = await supabase.from('preventivi').insert([payload]);
  if (error) {
    if (error.message?.includes('protocollo') || error.details?.includes('protocollo') || String(error).includes('protocollo')) {
      const { numero_protocollo, data_protocollo, ...payloadWithoutProtocollo } = payload as any;
      const { error: retryError } = await supabase.from('preventivi').insert([payloadWithoutProtocollo]);
      if (retryError) throw retryError;
      await syncSinglePreventivoExtMeta(p);
      return;
    }
    throw error;
  }
  await syncSinglePreventivoExtMeta(p);
}

export async function updatePreventivoInSupabase(p: Preventivo): Promise<void> {
  if (!supabase) return;
  const payload = mapPreventivoToDb(p);
  const { error } = await supabase.from('preventivi').upsert([payload]);
  if (error) {
    if (error.message?.includes('protocollo') || error.details?.includes('protocollo') || String(error).includes('protocollo')) {
      const { numero_protocollo, data_protocollo, ...payloadWithoutProtocollo } = payload as any;
      const { error: retryError } = await supabase.from('preventivi').upsert([payloadWithoutProtocollo]);
      if (retryError) throw retryError;
      await syncSinglePreventivoExtMeta(p);
      return;
    }
    throw error;
  }
  await syncSinglePreventivoExtMeta(p);
}

export async function deletePreventivoFromSupabase(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('preventivi').delete().eq('id', id);
  if (error) throw error;
  const metaMap = await fetchJsonMetaFromImpostazioni<PreventivoExtMeta>(PREVENTIVI_EXT_META_KEY);
  if (id in metaMap) {
    delete metaMap[id];
    await saveJsonMetaToImpostazioni(PREVENTIVI_EXT_META_KEY, metaMap);
  }
}

// ==========================================
// 5. REAGENTANO MAPPING & ACTIONS (Tabella: 'reagenti')
// ==========================================
export function mapReagenteToDb(r: Reagente) {
  return {
    id: r.id,
    numero_progressivo: r.numeroProgressivo || null,
    nome: r.nome,
    formula_chimica: r.formulaChimica || '',
    marca_produttore: r.marcaProduttore,
    fornitore: r.fornitore || null,
    codice_prodotto: r.codiceProdotto || r.codiceMR || '',
    tipologia: r.tipologia || null,
    lotto: r.lotto,
    data_scadenza: r.dataScadenzaChiusa || r.dataNuovaScadenza || r.dataScadenza,
    data_scadenza_chiusa: r.dataScadenzaChiusa || null,
    data_scadenza_aperta: r.dataScadenzaAperta || null,
    data_apertura: r.dataApertura || null,
    data_ultima_rivalidazione: r.dataUltimaRivalidazione || null,
    data_nuova_scadenza: r.dataNuovaScadenza || null,
    condizioni_conservazione: r.condizioniConservazione || null,
    applicazione: r.applicazione || null,
    certificato: r.certificato || null,
    codice_mr: r.codiceMR || null,
    quantita_disponibile: r.quantitaDisponibile,
    unita_misura: r.unitaMisura,
    collocazione: r.collocazione,
    livello_sotto_scorta: r.livelloSottoScorta,
    costo: r.costo || null,
    anno_acquisto: r.dataAcquisto ? (parseInt(r.dataAcquisto.substring(0, 4)) || null) : (r.annoAcquisto || null),
    data_acquisto: r.dataAcquisto || null
  };
}

export function mapDbToReagente(db: any): Reagente {
  const anno = db.anno_acquisto !== null ? Number(db.anno_acquisto) : undefined;
  return {
    id: db.id,
    numeroProgressivo: db.numero_progressivo ? Number(db.numero_progressivo) : undefined,
    nome: db.nome || '',
    formulaChimica: db.formula_chimica || '',
    marcaProduttore: db.marca_produttore || '',
    fornitore: db.fornitore || undefined,
    codiceProdotto: db.codice_prodotto || '',
    tipologia: db.tipologia || undefined,
    lotto: db.lotto || '',
    dataScadenza: db.data_scadenza || '',
    dataScadenzaChiusa: db.data_scadenza_chiusa || db.data_scadenza || '',
    dataScadenzaAperta: db.data_scadenza_aperta || undefined,
    dataApertura: db.data_apertura || undefined,
    dataUltimaRivalidazione: db.data_ultima_rivalidazione || undefined,
    dataNuovaScadenza: db.data_nuova_scadenza || undefined,
    condizioniConservazione: db.condizioni_conservazione || undefined,
    applicazione: db.applicazione || undefined,
    certificato: db.certificato || undefined,
    codiceMR: db.codice_mr || undefined,
    quantitaDisponibile: Number(db.quantita_disponibile) || 0,
    unitaMisura: db.unita_misura || '',
    collocazione: db.collocazione || '',
    livelloSottoScorta: Number(db.livello_sotto_scorta) || 0,
    costo: db.costo !== null ? Number(db.costo) : undefined,
    annoAcquisto: anno,
    dataAcquisto: db.data_acquisto || (anno ? `${anno}-01-01` : undefined)
  };
}

function extractReagenteExtMeta(r: Reagente): ReagenteExtMeta | null {
  const meta: ReagenteExtMeta = {};
  if (typeof r.quantitaIniziale === 'number' && isFinite(r.quantitaIniziale) && r.quantitaIniziale > 0) {
    meta.quantitaIniziale = r.quantitaIniziale;
  }
  if (r.preparazioneDiluizione && r.preparazioneDiluizione.attiva) {
    meta.preparazioneDiluizione = r.preparazioneDiluizione;
  }
  return Object.keys(meta).length > 0 ? meta : null;
}

async function syncSingleReagenteExtMeta(r: Reagente): Promise<void> {
  if (!supabase) return;
  const metaMap = await fetchJsonMetaFromImpostazioni<ReagenteExtMeta>(REAGENTI_EXT_META_KEY);
  const extracted = extractReagenteExtMeta(r);
  if (extracted) {
    metaMap[r.id] = extracted;
  } else {
    delete metaMap[r.id];
  }
  await saveJsonMetaToImpostazioni(REAGENTI_EXT_META_KEY, metaMap);
}

async function syncAllReagentiExtMeta(reagentiList: Reagente[]): Promise<void> {
  if (!supabase) return;
  const metaMap = await fetchJsonMetaFromImpostazioni<ReagenteExtMeta>(REAGENTI_EXT_META_KEY);
  for (const r of reagentiList) {
    const extracted = extractReagenteExtMeta(r);
    if (extracted) {
      metaMap[r.id] = extracted;
    } else {
      delete metaMap[r.id];
    }
  }
  await saveJsonMetaToImpostazioni(REAGENTI_EXT_META_KEY, metaMap);
}

export async function fetchReagentiFromSupabase(): Promise<Reagente[]> {
  if (!supabase) return [];
  const [{ data, error }, extMetaMap] = await Promise.all([
    supabase.from('reagenti').select('*').order('nome', { ascending: true }),
    fetchJsonMetaFromImpostazioni<ReagenteExtMeta>(REAGENTI_EXT_META_KEY)
  ]);
  if (error) throw error;
  return (data || []).map(row => {
    const mapped = mapDbToReagente(row);
    const meta = extMetaMap[mapped.id];
    if (meta && typeof meta.quantitaIniziale === 'number' && meta.quantitaIniziale > 0) {
      mapped.quantitaIniziale = meta.quantitaIniziale;
    } else if (row.quantita_iniziale !== undefined && row.quantita_iniziale !== null && Number(row.quantita_iniziale) > 0) {
      mapped.quantitaIniziale = Number(row.quantita_iniziale);
    }
    if (meta?.preparazioneDiluizione) {
      mapped.preparazioneDiluizione = meta.preparazioneDiluizione;
    }
    return mapped;
  });
}

export async function insertReagenteToSupabase(r: Reagente): Promise<void> {
  if (!supabase) return;
  const payload = mapReagenteToDb(r);
  const { error } = await supabase.from('reagenti').insert([payload]);
  if (error) {
    if (error.message?.includes('tipologia') || error.details?.includes('tipologia') || String(error).includes('tipologia')) {
      const { tipologia, ...payloadWithoutTipologia } = payload;
      const { error: retryError } = await supabase.from('reagenti').insert([payloadWithoutTipologia]);
      if (retryError) throw retryError;
      await syncSingleReagenteExtMeta(r);
      return;
    }
    throw error;
  }
  await syncSingleReagenteExtMeta(r);
}

export async function updateReagenteInSupabase(r: Reagente): Promise<void> {
  if (!supabase) return;
  const payload = mapReagenteToDb(r);
  const { error } = await supabase.from('reagenti').upsert([payload]);
  if (error) {
    if (error.message?.includes('tipologia') || error.details?.includes('tipologia') || String(error).includes('tipologia')) {
      const { tipologia, ...payloadWithoutTipologia } = payload;
      const { error: retryError } = await supabase.from('reagenti').upsert([payloadWithoutTipologia]);
      if (retryError) throw retryError;
      await syncSingleReagenteExtMeta(r);
      return;
    }
    throw error;
  }
  await syncSingleReagenteExtMeta(r);
}

export async function deleteReagenteFromSupabase(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('reagenti').delete().eq('id', id);
  if (error) throw error;
  const metaMap = await fetchJsonMetaFromImpostazioni<ReagenteExtMeta>(REAGENTI_EXT_META_KEY);
  if (id in metaMap) {
    delete metaMap[id];
    await saveJsonMetaToImpostazioni(REAGENTI_EXT_META_KEY, metaMap);
  }
}

// ==========================================
// 6. REAGENTI RITIRATI MAPPING & ACTIONS (Tabella: 'reagenti_ritirati')
// ==========================================
export function mapReagenteRitiratoToDb(r: ReagenteRitirato) {
  return {
    id: r.id,
    reagente_id: r.reagenteId,
    nome: r.nome,
    formula_chimica: r.formulaChimica || null,
    marca_produttore: r.marcaProduttore || null,
    fornitore: r.fornitore || null,
    lotto: r.lotto || null,
    tipologia: r.tipologia || null,
    quantita_ritirata: r.quantitaRitirata,
    unita_misura: r.unitaMisura,
    costo_ritirato: r.costoRitirato,
    anno_ritiro: r.annoRitiro,
    data_ritiro: r.dataRitiro,
    motivo: r.motivo
  };
}

export function mapDbToReagenteRitirato(db: any): ReagenteRitirato {
  return {
    id: db.id,
    reagenteId: db.reagente_id || '',
    nome: db.nome || '',
    formulaChimica: db.formula_chimica || undefined,
    marcaProduttore: db.marca_produttore || undefined,
    fornitore: db.fornitore || undefined,
    lotto: db.lotto || undefined,
    tipologia: db.tipologia || undefined,
    quantitaRitirata: Number(db.quantita_ritirata) || 0,
    unitaMisura: db.unita_misura || '',
    costoRitirato: Number(db.costo_ritirato) || 0,
    annoRitiro: Number(db.anno_ritiro) || 2026,
    dataRitiro: db.data_ritiro || '',
    motivo: db.motivo || ''
  };
}

export async function fetchReagentiRitiratiFromSupabase(): Promise<ReagenteRitirato[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('reagenti_ritirati').select('*').order('data_ritiro', { ascending: false });
  if (error) throw error;
  return (data || []).map(mapDbToReagenteRitirato);
}

export async function insertReagenteRitiratoToSupabase(r: ReagenteRitirato): Promise<void> {
  if (!supabase) return;
  const payload = mapReagenteRitiratoToDb(r);
  const { error } = await supabase.from('reagenti_ritirati').insert([payload]);
  if (error) {
    if (error.message?.includes('tipologia') || error.details?.includes('tipologia') || String(error).includes('tipologia')) {
      const { tipologia, ...payloadWithoutTipologia } = payload;
      const { error: retryError } = await supabase.from('reagenti_ritirati').insert([payloadWithoutTipologia]);
      if (retryError) throw retryError;
      return;
    }
    throw error;
  }
}

export async function deleteReagenteRitiratoFromSupabase(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('reagenti_ritirati').delete().eq('id', id);
  if (error) throw error;
}

export async function updateReagenteRitiratoInSupabase(r: ReagenteRitirato): Promise<void> {
  if (!supabase) return;
  const payload = mapReagenteRitiratoToDb(r);
  const { error } = await supabase.from('reagenti_ritirati').upsert([payload]);
  if (error) {
    if (error.message?.includes('tipologia') || error.details?.includes('tipologia') || String(error).includes('tipologia')) {
      const { tipologia, ...payloadWithoutTipologia } = payload;
      const { error: retryError } = await supabase.from('reagenti_ritirati').upsert([payloadWithoutTipologia]);
      if (retryError) throw retryError;
      return;
    }
    throw error;
  }
}

// ==========================================
// 7. ACCETTAZIONI MAPPING & ACTIONS (Tabella: 'accettazioni')
// ==========================================
export function mapAccettazioneToDb(a: AccettazioneCampione) {
  let dbPreventivoId: string | null = a.preventivoAssociatoId || null;
  if (a.modalitaAccettazione === 'uso_interno') {
    dbPreventivoId = '__USO_INTERNO__';
  } else if (a.modalitaAccettazione === 'listino_diretto' && !a.preventivoAssociatoId) {
    dbPreventivoId = '__LISTINO_DIRETTO__';
  }

  const serializedProve = [
    ...(a.proveSelezionateDaPreventivo || []),
    ...(a.pacchettiDirettiSelezionati || []).map(pid => `__PACK__:${pid}`)
  ];

  return {
    id: a.id,
    codice_accettazione: a.codiceAccettazione,
    data_accettazione: a.dataAccettazione,
    descrizione_campione: a.descrizioneCampione,
    matrice: a.matrice,
    quantita_campione: a.quantitaCampione,
    temperatura_arrivo: a.temperaturaArrivo || null,
    stato_in_arrivo: a.statoInArrivo,
    intestatario_rapporto_cliente_id: a.intestatarioRapportoClienteId,
    destinatario_fattura_cliente_id: a.destinatarioFatturaClienteId,
    preventivo_associato_id: dbPreventivoId,
    prove_selezionate_da_preventivo: serializedProve,
    consegna_prevista: a.consegnaPrevista || null,
    note_lab: a.noteLab || null,
    analisi_stato: a.analisiStato,
    operator_registrazione: a.operatorRegistrazione || null,
    operator_registrazione_ruolo: a.operatorRegistrazioneRuolo || null,
    risultati_analisi: a.risultatiAnalisi || [],
    categoria_merceologica: a.categoriaMerceologica || null,
    informazioni_cliente: a.informazioniCliente || null,
    destinatario_finale: a.destinatarioFinale || null,
    etichetta_campione: a.etichettaCampione || null,
    imballaggio: a.imballaggio || null,
    campionato_da: a.campionatoDa || null,
    procedura_campionamento: a.proceduraCampionamento || null,
    ora_ricevimento: a.oraRicevimento || null,
    data_inizio_prova: a.dataInizioProva || null,
    data_termine_prova: a.dataTermineProva || null,
    nota1: a.nota1 || null,
    nota2: a.nota2 || null,
    dichiarazione_conformita: a.dichiarazioneConformita || null,
    opinioni_interpretazioni: a.opinioniInterpretazioni || null,
    stato_history: a.statoHistory || [],
    firmatario_reparto1: a.firmatarioReparto1 || null,
    firmatario_reparto2: a.firmatarioReparto2 || null,
    firmatario_tecnico: a.firmatarioTecnico || null,
    ruolo_firmatario_tecnico: a.ruoloFirmatarioTecnico || null,
    giustificazione_non_idoneita: a.giustificazioneNonIdoneita || null,
    data_prelievo: a.dataPrelievo || null,
    ora_prelievo: a.oraPrelievo || null,
    consegnante_relazione: a.consegnanteRelazione || null,
    punto_prelievo: a.puntoPrelievo || null,
    temperatura_trasporto: a.temperaturaTrasporto || null,
    temperatura_conservazione_lab: a.temperaturaConservazioneLab || null,
    comune_prelievo: a.comunePrelievo || null,
    qualita_consegnante: a.qualitaConsegnante || null,
    autorizzazione_cliente: a.autorizzazioneCliente || null,
    riferimento_autorizzazione_email: a.riferimentoAutorizzazioneEmail || null,
    temp_accettazione_conforme: a.tempAccettazioneConforme || null,
    temp_trasporto_conforme: a.tempTrasportoConforme || null,
    temp_conservazione_conforme: a.tempConservazioneConforme || null,
    ricezione_condizioni_mpg069: a.ricezioneCondizioniMPG069 || null,
    revisione_corrente: a.revisioneCorrente || 0,
    revisione_motivo: a.revisioneMotivo || null,
    tipologia_revisione: a.tipologiaRevisione || null,
    stato_revisione: a.statoRevisione || 'Vigente',
    is_locked: a.isLocked || false,
    data_revisione: a.dataRevisione || null,
    storico_revisioni: a.storicoRevisioni || [],
    dati_etichetta_nutrizionale: a.datiEtichettaNutrizionale || null,
    dati_classificazione_rifiuto: a.datiClassificazioneRifiuto || null
  };
}

function mapAccettazioneNativeMetaColumns(a: AccettazioneCampione) {
  return {
    rdp_inviato_il: a.rdpInviatoIl || null,
    rdp_inviato_canale: a.rdpInviatoCanale || null,
    rdp_inviato_destinatario: a.rdpInviatoDestinatario || null,
    stato_emissione_rdp: a.statoEmissioneRdp || null,
    riesaminato_da: a.riesaminatoDa || null,
    ruolo_riesaminatore: a.ruoloRiesaminatore || null,
    data_ora_riesame: a.dataOraRiesame || null,
    note_riesame_tecnico: a.noteRiesameTecnico || null,
    approvato_da: a.approvatoDa || null,
    ruolo_approvatore: a.ruoloApprovatore || null,
    data_ora_approvazione: a.dataOraApprovazione || null,
    data_emissione_rdp: a.dataEmissioneRdp || null,
    hash_integrita_rdp: a.hashIntegritaRdp || null
  };
}

// Cache runtime: true se le colonne DT-09/invio RdP esistono nativamente sulla tabella accettazioni
let accettazioniSupportsNativeMetaColumns: boolean | null = null;

function isMissingColumnError(error: any): boolean {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return code === '42703' || code === 'PGRST204' || msg.includes('schema cache') || (msg.includes('column') && msg.includes('does not exist'));
}

export function mapDbToAccettazione(db: any): AccettazioneCampione {
  const rawPrevId = db.preventivo_associato_id;
  let modalitaAccettazione: 'preventivo' | 'listino_diretto' | 'uso_interno' = 'preventivo';
  let cleanPrevId: string | undefined = rawPrevId || undefined;

  if (rawPrevId === '__USO_INTERNO__') {
    modalitaAccettazione = 'uso_interno';
    cleanPrevId = undefined;
  } else if (rawPrevId === '__LISTINO_DIRETTO__' || !rawPrevId) {
    modalitaAccettazione = 'listino_diretto';
    cleanPrevId = undefined;
  }

  const rawProveArr: string[] = Array.isArray(db.prove_selezionate_da_preventivo) ? db.prove_selezionate_da_preventivo : [];
  const proveClean = rawProveArr.filter(x => typeof x === 'string' && !x.startsWith('__PACK__:'));
  const pacchettiClean = rawProveArr
    .filter(x => typeof x === 'string' && x.startsWith('__PACK__:'))
    .map(x => x.replace('__PACK__:', ''));

  return {
    id: db.id,
    codiceAccettazione: db.codice_accettazione || '',
    dataAccettazione: cleanDbDateOnly(db.data_accettazione),
    descrizioneCampione: db.descrizione_campione || '',
    matrice: db.matrice || '',
    quantitaCampione: db.quantita_campione || '',
    temperaturaArrivo: db.temperatura_arrivo || undefined,
    statoInArrivo: db.stato_in_arrivo || 'Idoneo',
    intestatarioRapportoClienteId: db.intestatario_rapporto_cliente_id || '',
    destinatarioFatturaClienteId: db.destinatario_fattura_cliente_id || '',
    modalitaAccettazione,
    preventivoAssociatoId: cleanPrevId,
    proveSelezionateDaPreventivo: proveClean.length > 0 ? proveClean : undefined,
    pacchettiDirettiSelezionati: pacchettiClean.length > 0 ? pacchettiClean : undefined,
    consegnaPrevista: cleanDbDateOnly(db.consegna_prevista) || undefined,
    noteLab: db.note_lab || undefined,
    analisiStato: db.analisi_stato || 'In Attesa',
    operatorRegistrazione: db.operator_registrazione || undefined,
    operatorRegistrazioneRuolo: db.operator_registrazione_ruolo || undefined,
    risultatiAnalisi: Array.isArray(db.risultati_analisi) ? db.risultati_analisi : [],
    categoriaMerceologica: db.categoria_merceologica || undefined,
    informazioniCliente: db.informazioni_cliente || undefined,
    destinatarioFinale: db.destinatario_finale || undefined,
    etichettaCampione: db.etichetta_campione || undefined,
    imballaggio: db.imballaggio || undefined,
    campionatoDa: db.campionato_da || undefined,
    proceduraCampionamento: db.procedura_campionamento || undefined,
    oraRicevimento: db.ora_ricevimento || undefined,
    dataInizioProva: cleanDbDateOnly(db.data_inizio_prova) || undefined,
    dataTermineProva: cleanDbDateOnly(db.data_termine_prova) || undefined,
    nota1: db.nota1 || undefined,
    nota2: db.nota2 || undefined,
    dichiarazioneConformita: db.dichiarazione_conformita || undefined,
    opinioniInterpretazioni: db.opinioni_interpretazioni || undefined,
    statoHistory: Array.isArray(db.stato_history) ? db.stato_history : [],
    firmatarioReparto1: db.firmatario_reparto1 || undefined,
    firmatarioReparto2: db.firmatario_reparto2 || undefined,
    firmatarioTecnico: db.firmatario_tecnico || undefined,
    ruoloFirmatarioTecnico: db.ruolo_firmatario_tecnico || undefined,
    giustificazioneNonIdoneita: db.giustificazione_non_idoneita || undefined,
    dataPrelievo: cleanDbDateOnly(db.data_prelievo) || undefined,
    oraPrelievo: db.ora_prelievo || undefined,
    consegnanteRelazione: db.consegnante_relazione || undefined,
    puntoPrelievo: db.punto_prelievo || undefined,
    temperaturaTrasporto: db.temperatura_trasporto || undefined,
    temperaturaConservazioneLab: db.temperatura_conservazione_lab || undefined,
    comunePrelievo: db.comune_prelievo || undefined,
    qualitaConsegnante: db.qualita_consegnante || undefined,
    autorizzazioneCliente: db.autorizzazione_cliente || undefined,
    riferimentoAutorizzazioneEmail: db.riferimento_autorizzazione_email || undefined,
    tempAccettazioneConforme: db.temp_accettazione_conforme || undefined,
    tempTrasportoConforme: db.temp_trasporto_conforme || undefined,
    tempConservazioneConforme: db.temp_conservazione_conforme || undefined,
    ricezioneCondizioniMPG069: db.ricezione_condizioni_mpg069 || undefined,
    revisioneCorrente: db.revisione_corrente !== null ? Number(db.revisione_corrente) : undefined,
    revisioneMotivo: db.revisione_motivo || undefined,
    tipologiaRevisione: db.tipologia_revisione || undefined,
    statoRevisione: db.stato_revisione || undefined,
    isLocked: db.is_locked !== null && db.is_locked !== undefined ? !!db.is_locked : undefined,
    dataRevisione: db.data_revisione || undefined,
    storicoRevisioni: Array.isArray(db.storico_revisioni) ? db.storico_revisioni : [],
    datiEtichettaNutrizionale: db.dati_etichetta_nutrizionale && typeof db.dati_etichetta_nutrizionale === 'object'
      ? db.dati_etichetta_nutrizionale
      : undefined,
    datiClassificazioneRifiuto: db.dati_classificazione_rifiuto && typeof db.dati_classificazione_rifiuto === 'object'
      ? db.dati_classificazione_rifiuto
      : undefined,
    rdpInviatoIl: db.rdp_inviato_il || undefined,
    rdpInviatoCanale: db.rdp_inviato_canale || undefined,
    rdpInviatoDestinatario: db.rdp_inviato_destinatario || undefined,
    statoEmissioneRdp: db.stato_emissione_rdp || undefined,
    riesaminatoDa: db.riesaminato_da || undefined,
    ruoloRiesaminatore: db.ruolo_riesaminatore || undefined,
    dataOraRiesame: db.data_ora_riesame || undefined,
    noteRiesameTecnico: db.note_riesame_tecnico || undefined,
    approvatoDa: db.approvato_da || undefined,
    ruoloApprovatore: db.ruolo_approvatore || undefined,
    dataOraApprovazione: db.data_ora_approvazione || undefined,
    dataEmissioneRdp: db.data_emissione_rdp || undefined,
    hashIntegritaRdp: db.hash_integrita_rdp || undefined
  };
}

export async function fetchAccettazioniFromSupabase(options?: { fromDate?: string }): Promise<AccettazioneCampione[]> {
  if (!supabase) return [];
  let query = supabase.from('accettazioni').select('*').order('data_accettazione', { ascending: false });
  if (options?.fromDate) {
    query = query.gte('data_accettazione', options.fromDate);
  }
  const [{ data, error }, invioMetaMap] = await Promise.all([
    query,
    fetchJsonMetaFromImpostazioni<AccettazioneInvioMeta>(ACCETTAZIONI_INVIO_META_KEY)
  ]);
  if (error) throw error;
  return (data || []).map(row => {
    const mapped = mapDbToAccettazione(row);
    const meta = invioMetaMap[mapped.id];
    if (meta) {
      mapped.rdpInviatoIl = row.rdp_inviato_il || meta.rdpInviatoIl || mapped.rdpInviatoIl;
      mapped.rdpInviatoCanale = row.rdp_inviato_canale || meta.rdpInviatoCanale || mapped.rdpInviatoCanale;
      mapped.rdpInviatoDestinatario = row.rdp_inviato_destinatario || meta.rdpInviatoDestinatario || mapped.rdpInviatoDestinatario;
      mapped.statoEmissioneRdp = row.stato_emissione_rdp || meta.statoEmissioneRdp || mapped.statoEmissioneRdp;
      mapped.riesaminatoDa = row.riesaminato_da || meta.riesaminatoDa || mapped.riesaminatoDa;
      mapped.ruoloRiesaminatore = row.ruolo_riesaminatore || meta.ruoloRiesaminatore || mapped.ruoloRiesaminatore;
      mapped.dataOraRiesame = row.data_ora_riesame || meta.dataOraRiesame || mapped.dataOraRiesame;
      mapped.noteRiesameTecnico = row.note_riesame_tecnico || meta.noteRiesameTecnico || mapped.noteRiesameTecnico;
      mapped.approvatoDa = row.approvato_da || meta.approvatoDa || mapped.approvatoDa;
      mapped.ruoloApprovatore = row.ruolo_approvatore || meta.ruoloApprovatore || mapped.ruoloApprovatore;
      mapped.dataOraApprovazione = row.data_ora_approvazione || meta.dataOraApprovazione || mapped.dataOraApprovazione;
      mapped.dataEmissioneRdp = row.data_emissione_rdp || meta.dataEmissioneRdp || mapped.dataEmissioneRdp;
      mapped.hashIntegritaRdp = row.hash_integrita_rdp || meta.hashIntegritaRdp || mapped.hashIntegritaRdp;
    }
    return mapped;
  });
}

export async function insertAccettazioneToSupabase(a: AccettazioneCampione): Promise<void> {
  if (!supabase) return;
  const baseRow = mapAccettazioneToDb(a);
  if (accettazioniSupportsNativeMetaColumns !== false) {
    const { error } = await supabase.from('accettazioni').insert([{ ...baseRow, ...mapAccettazioneNativeMetaColumns(a) }]);
    if (!error) {
      accettazioniSupportsNativeMetaColumns = true;
      return;
    }
    if (!isMissingColumnError(error)) throw error;
    accettazioniSupportsNativeMetaColumns = false;
  }
  const { error } = await supabase.from('accettazioni').insert([baseRow]);
  if (error) throw error;
  await syncSingleAccettazioneInvioMeta(a);
}

export async function updateAccettazioneInSupabase(a: AccettazioneCampione): Promise<void> {
  if (!supabase) return;
  const baseRow = mapAccettazioneToDb(a);
  if (accettazioniSupportsNativeMetaColumns !== false) {
    const { error } = await supabase.from('accettazioni').upsert([{ ...baseRow, ...mapAccettazioneNativeMetaColumns(a) }]);
    if (!error) {
      accettazioniSupportsNativeMetaColumns = true;
      return;
    }
    if (!isMissingColumnError(error)) throw error;
    accettazioniSupportsNativeMetaColumns = false;
  }
  const { error } = await supabase.from('accettazioni').upsert([baseRow]);
  if (error) throw error;
  await syncSingleAccettazioneInvioMeta(a);
}

export async function deleteAccettazioneFromSupabase(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('accettazioni').delete().eq('id', id);
  if (error) throw error;
  const metaMap = await fetchJsonMetaFromImpostazioni<AccettazioneInvioMeta>(ACCETTAZIONI_INVIO_META_KEY);
  if (id in metaMap) {
    delete metaMap[id];
    await saveJsonMetaToImpostazioni(ACCETTAZIONI_INVIO_META_KEY, metaMap);
  }
}

// ==========================================
// 8. OPERATORS MAPPING & ACTIONS (Tabella: 'operatori')
// ==========================================
export function mapOperatorToDb(o: Operator) {
  const payload: any = {
    nome: o.nome,
    ruolo: o.ruolo,
    password: o.password,
    email: o.email ? o.email.trim() : null,
    attivo: o.attivo !== false,
    autorizzato_firma: o.autorizzatoFirma !== false,
    ruolo_firma: o.ruoloFirma || null,
    is_responsabile_reparto: o.isResponsabileReparto || false,
    is_responsabile_tecnico: o.isResponsabileTecnico || false,
    aree_competenza: Array.isArray(o.areeCompetenza) ? o.areeCompetenza : []
  };
  return payload;
}

export function mapDbToOperator(db: any): Operator {
  return {
    nome: db.nome || '',
    ruolo: db.ruolo || '',
    password: db.password || '',
    email: db.email || undefined,
    attivo: db.attivo !== false,
    autorizzatoFirma: db.autorizzato_firma !== false,
    ruoloFirma: db.ruolo_firma || undefined,
    isResponsabileReparto: !!db.is_responsabile_reparto,
    isResponsabileTecnico: !!db.is_responsabile_tecnico,
    areeCompetenza: Array.isArray(db.aree_competenza) ? db.aree_competenza : (db.areeCompetenza || [])
  };
}

export async function fetchOperatorsFromSupabase(): Promise<Operator[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('operatori').select('*').order('nome', { ascending: true });
  if (error) throw error;
  const rawRows = data || [];
  const mapped = rawRows.map(mapDbToOperator);
  const sanitized = sanitizeOperatorsList(mapped);

  // Se nel DB erano presenti righe duplicate o con spaziature anomale (es. "Mario Rossi " vs "Mario Rossi"),
  // rimuove automaticamente le chiavi ridondanti su Supabase e aggiorna i record bonificati.
  const validExactNames = new Set(sanitized.map(op => op.nome));
  for (const row of rawRows) {
    const rawName = row?.nome;
    if (typeof rawName === 'string' && !validExactNames.has(rawName)) {
      supabase.from('operatori').delete().eq('nome', rawName).then(() => {});
    }
  }

  return sanitized;
}

export async function insertOperatorToSupabase(o: Operator): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('operatori').insert([mapOperatorToDb(o)]);
  if (error) throw error;
}

export async function updateOperatorInSupabase(o: Operator): Promise<void> {
  if (!supabase) return;
  const payload = mapOperatorToDb(o);
  const { data, error } = await supabase.from('operatori').update(payload).eq('nome', o.nome).select('nome');
  if (error) throw error;
  if (!data || data.length === 0) {
    const { error: insErr } = await supabase.from('operatori').insert([payload]);
    if (insErr) throw insErr;
  }
}

export async function deleteOperatorFromSupabase(nome: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('operatori').delete().eq('nome', nome);
  if (error) throw error;
}

// ==========================================
// 9. PRATICHE FATTURAZIONE MAPPING & ACTIONS (Tabella: 'pratiche_fatturazione')
// ==========================================
export function mapPraticaToDb(p: PraticaFatturazione) {
  return {
    id: p.id,
    numero_campione: p.numeroCampione,
    cliente_id: p.clienteId,
    nome_cliente: p.nomeCliente,
    partita_iva: p.partitaIva,
    codice_fiscale: p.codiceFiscale || null,
    numero_preventivo: p.numeroPreventivo,
    data_accettazione: p.dataAccettazione,
    importo: p.importo,
    stato_fatturazione: p.statoFatturazione,
    numero_fattura: p.numeroFattura || null,
    data_fattura: p.dataFattura || null,
    note: p.note || null,
    pagato: p.pagato || false,
    data_pagamento: p.dataPagamento || null,
    numero_protocollo_rdp: p.numeroProtocolloRdP || null,
    data_invio_rdp: p.dataInvioRdP || null
  };
}

export function mapDbToPratica(db: any): PraticaFatturazione {
  return {
    id: db.id,
    numeroCampione: db.numero_campione || '',
    clienteId: db.cliente_id || '',
    nomeCliente: db.nome_cliente || '',
    partitaIva: db.partita_iva || '',
    codiceFiscale: db.codice_fiscale || undefined,
    numeroPreventivo: db.numero_preventivo || '',
    dataAccettazione: cleanDbDateOnly(db.data_accettazione),
    importo: Number(db.importo) || 0,
    statoFatturazione: db.stato_fatturazione || 'Da fatturare',
    numeroFattura: db.numero_fattura || '',
    dataFattura: cleanDbDateOnly(db.data_fattura),
    note: db.note || '',
    pagato: !!db.pagato,
    dataPagamento: cleanDbDateOnly(db.data_pagamento) || undefined,
    numeroProtocolloRdP: db.numero_protocollo_rdp || undefined,
    dataInvioRdP: cleanDbDateOnly(db.data_invio_rdp) || undefined
  };
}

export async function fetchPraticheFromSupabase(options?: { fromDate?: string }): Promise<PraticaFatturazione[]> {
  if (!supabase) return [];
  let query = supabase.from('pratiche_fatturazione').select('*').order('data_accettazione', { ascending: false });
  if (options?.fromDate) {
    query = query.gte('data_accettazione', options.fromDate);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map(mapDbToPratica);
}

export async function insertPraticaToSupabase(p: PraticaFatturazione): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('pratiche_fatturazione').insert([mapPraticaToDb(p)]);
  if (error) throw error;
}

export async function updatePraticaInSupabase(p: PraticaFatturazione): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('pratiche_fatturazione').upsert([mapPraticaToDb(p)]);
  if (error) throw error;
}

export async function deletePraticaFromSupabase(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('pratiche_fatturazione').delete().eq('id', id);
  if (error) throw error;
}

// ==========================================
// 10. AUDIT LOGS MAPPING & ACTIONS (Tabella: 'audit_logs')
// ==========================================
export function mapAuditLogToDb(a: AuditLog) {
  return {
    id: a.id,
    data_ora: a.dataOra,
    utente: a.utente,
    sezione: a.sezione,
    campo: a.campo,
    valore_precedente: a.valorePrecedente,
    valore_nuovo: a.valoreNuovo
  };
}

export function mapDbToAuditLog(db: any): AuditLog {
  return {
    id: db.id,
    dataOra: db.data_ora || '',
    utente: db.utente || '',
    sezione: db.sezione || '',
    campo: db.campo || '',
    valorePrecedente: db.valore_precedente || '',
    valoreNuovo: db.valore_nuovo || ''
  };
}

export async function fetchAuditLogsFromSupabase(options?: { limit?: number }): Promise<AuditLog[]> {
  if (!supabase) return [];
  let query = supabase.from('audit_logs').select('*').order('id', { ascending: false });
  const effectiveLimit = options?.limit !== undefined ? options.limit : 500;
  if (effectiveLimit > 0 && Number.isFinite(effectiveLimit)) {
    query = query.limit(effectiveLimit);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map(mapDbToAuditLog);
}

export async function insertAuditLogToSupabase(a: AuditLog): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('audit_logs').insert([mapAuditLogToDb(a)]);
  if (error) throw error;
}

export async function deleteOldAuditLogsFromSupabase(cutoffIso: string): Promise<number> {
  if (!supabase) return 0;
  const { data, error } = await supabase
    .from('audit_logs')
    .delete()
    .lt('created_at', cutoffIso)
    .select('id');
  if (error) throw error;
  return Array.isArray(data) ? data.length : 0;
}

// ==========================================
// 11. STRUMENTI MAPPING & ACTIONS (Tabella: 'strumenti')
// ==========================================
export function mapStrumentoToDb(s: Strumento) {
  return {
    id: s.id,
    codice: s.codice,
    nome: s.nome,
    marca: s.marca || '',
    modello: s.modello || '',
    matricola: s.matricola || null,
    collocazione: s.collocazione || null,
    ultima_taratura: s.ultimaTaratura || null,
    prossima_taratura: s.prossimaTaratura || null,
    periodicita_taratura_mesi: s.periodicitaTaraturaMesi || 12,
    certificato_taratura: s.certificatoTaratura || null,
    ente_taratore: s.enteTaratore || null,
    storico_tarature: s.storicoTarature || [],
    note: s.note || null,
    attivo: s.attivo !== undefined ? s.attivo : true
  };
}

export function mapDbToStrumento(db: any): Strumento {
  return {
    id: db.id,
    codice: db.codice || '',
    nome: db.nome || '',
    marca: db.marca || '',
    modello: db.modello || '',
    matricola: db.matricola || undefined,
    collocazione: db.collocazione || undefined,
    ultimaTaratura: db.ultima_taratura || undefined,
    prossimaTaratura: db.prossima_taratura || undefined,
    periodicitaTaraturaMesi: db.periodicita_taratura_mesi !== null && db.periodicita_taratura_mesi !== undefined ? Number(db.periodicita_taratura_mesi) : 12,
    certificatoTaratura: db.certificato_taratura || undefined,
    enteTaratore: db.ente_taratore || undefined,
    storicoTarature: Array.isArray(db.storico_tarature) ? db.storico_tarature : [],
    note: db.note || undefined,
    attivo: db.attivo !== null && db.attivo !== undefined ? !!db.attivo : true
  };
}

export async function fetchStrumentiFromSupabase(): Promise<Strumento[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('strumenti').select('*').order('codice', { ascending: true });
  if (error) throw error;
  return (data || []).map(mapDbToStrumento);
}

export async function insertStrumentoToSupabase(s: Strumento): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('strumenti').insert([mapStrumentoToDb(s)]);
  if (error) throw error;
}

export async function updateStrumentoInSupabase(s: Strumento): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('strumenti').upsert([mapStrumentoToDb(s)]);
  if (error) throw error;
}

export async function deleteStrumentoFromSupabase(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('strumenti').delete().eq('id', id);
  if (error) throw error;
}

// ==========================================
// 12. IMPOSTAZIONI & DIZIONARI LIMS (Tabella: 'impostazioni_lims')
// ==========================================
export const SYNCED_LIMS_SETTINGS_KEYS: string[] = [
  'applicazioni_reagenti',
  'archivio_campionato_da',
  'archivio_comuni_prelievo',
  'archivio_consegnanti_campione',
  'archivio_etichette_campione',
  'archivio_imballaggi',
  'archivio_informazioni_cliente',
  'archivio_procedure_campionamento',
  'archivio_punti_prelievo',
  'archivio_qualita_consegnante',
  'archivio_quantita_campione',
  'certificati_reagenti',
  'collocazioni_reagenti',
  'condizioni_conservazione_reagenti',
  'fornitori_reagenti',
  'marche_reagenti',
  'lab_categorie_prove',
  'lab_default_contract_model_code',
  'lab_default_contract_model_name',
  'lab_default_contract_text',
  'lab_default_include_contract',
  'lab_default_include_privacy',
  'lab_default_nome_modulo',
  'lab_default_privacy_text',
  'lab_contract_privacy_locked_at',
  'lab_default_quote_altro',
  'lab_default_quote_campionamento',
  'lab_default_quote_invio_rapporto',
  'lab_default_quote_materiali_campionamento',
  'lab_default_quote_modalita',
  'lab_default_quote_modalita_arr',
  'lab_default_quote_note_accettazione',
  'lab_default_quote_note_qualita_accredia',
  'lab_default_quote_oggetto',
  'lab_default_quote_premessa',
  'lab_default_quote_prova_subappaltata',
  'lab_default_quote_quantita_campione',
  'lab_default_quote_tempo_consegna',
  'lab_default_quote_validita',
  'lab_default_titolo_modulo',
  'lab_normative_riferimento_prove',
  'lab_opzioni_altro_condizioni',
  'lab_opzioni_campionamento',
  'lab_opzioni_invio_rapporto',
  'lab_opzioni_materiali_campionamento',
  'lab_opzioni_modalita',
  'lab_opzioni_note_accettazione',
  'lab_opzioni_oggetto',
  'lab_opzioni_premessa',
  'lab_opzioni_prova_subappaltata',
  'lab_opzioni_qualita_accredia',
  'lab_opzioni_quantita_campione',
  'lab_opzioni_tempo_consegna',
  'lab_opzioni_validita',
  'lab_preset_nome_modulo_templates',
  'lab_preset_notes_templates',
  'lab_preset_titolo_templates',
  'lab_unita_misura_prove',
  'lims_custom_formula_presets',
  'lims_custom_nota_1',
  'lims_google_api_key',
  'lims_google_client_id',
  'lims_google_default_folder',
  'lims_backup_registry',
  'lims_last_backup_info',
  'lims_modello_rdp',
  'lims_modello_verbale',
  'lims_nota1_presets',
  'lims_nota1_presets_v3',
  'lims_operator_roles',
  'lims_opinioni_dizionario',
  'lims_signature_quals',
  'tipologie_reagenti'
];

export const SYNCED_LIMS_SETTINGS_SET = new Set(SYNCED_LIMS_SETTINGS_KEYS);

export async function upsertLimsSettingToSupabase(chiave: string, rawValue: string): Promise<boolean> {
  if (!supabase || !SYNCED_LIMS_SETTINGS_SET.has(chiave)) return false;
  let parsed: any = rawValue;
  try {
    parsed = JSON.parse(rawValue);
  } catch {
    parsed = rawValue;
  }
  const nowIso = new Date().toISOString();
  const { error } = await supabase.from('impostazioni_lims').upsert([
    {
      chiave,
      valore: { raw: rawValue, parsed, clientUpdatedAt: nowIso },
      updated_at: nowIso
    }
  ]);
  if (error) {
    // Non bloccare il client se la tabella non è ancora stata creata su Supabase o se la sessione non è pronta
    console.warn(`Avviso sync impostazione LIMS (${chiave}):`, error.message);
    return false;
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    const rawStorage = {
      getItem: (k: string) => Storage.prototype.getItem.call(window.localStorage, k),
      setItem: (k: string, v: string) => Storage.prototype.setItem.call(window.localStorage, k, v)
    };
    markLocalSettingSynced(rawStorage, chiave, rawValue, nowIso);
  }
  return true;
}

let isCloudBridgePushEnabled = false;
export function setCloudBridgePushEnabled(enabled: boolean): void {
  isCloudBridgePushEnabled = enabled;
}

export async function fetchAndMergeLimsSettingsFromSupabase(): Promise<void> {
  if (!supabase || typeof window === 'undefined') {
    setCloudBridgePushEnabled(true);
    return;
  }
  const updatedKeys: string[] = [];
  try {
    const { data, error } = await supabase.from('impostazioni_lims').select('chiave, valore, updated_at');
    if (error) return;

    const remoteKeys = new Set<string>();
    const rawSetItem = Storage.prototype.setItem;
    const rawGetItem = Storage.prototype.getItem;
    const rawStorage = {
      getItem: (k: string) => rawGetItem.call(window.localStorage, k),
      setItem: (k: string, v: string) => rawSetItem.call(window.localStorage, k, v)
    };
    const repairUpserts: Array<{ chiave: string; rawStr: string; valore: any; updated_at: string }> = [];
    const nowIso = new Date().toISOString();

    for (const row of data || []) {
      const k = row.chiave;
      if (!k || !SYNCED_LIMS_SETTINGS_SET.has(k)) continue;
      remoteKeys.add(k);
      const valObj = row.valore;
      const rawStr = (valObj && typeof valObj === 'object' && typeof valObj.raw === 'string')
        ? valObj.raw
        : (typeof valObj === 'string' ? valObj : JSON.stringify(valObj));
      const remoteUpdatedAt: string | null =
        (valObj && typeof valObj === 'object' && typeof valObj.clientUpdatedAt === 'string' && valObj.clientUpdatedAt) ||
        (typeof (row as any).updated_at === 'string' ? (row as any).updated_at : null);

      if (rawStr !== undefined && rawStr !== null) {
        const localCurrent = rawGetItem.call(window.localStorage, k);
        const keepLocal = shouldKeepLocalOverRemoteSetting({
          key: k,
          localVal: localCurrent,
          remoteVal: rawStr,
          isDirty: isLocalSettingDirty(rawStorage, k),
          localUpdatedAt: getLocalSettingTimestamp(rawStorage, k),
          remoteUpdatedAt
        });

        if (!keepLocal) {
          rawSetItem.call(window.localStorage, k, rawStr);
          markLocalSettingSynced(rawStorage, k, rawStr, remoteUpdatedAt || nowIso);
          updatedKeys.push(k);
        } else if (localCurrent !== null) {
          // Il valore locale è più recente o contiene modifiche non ancora confermate su Supabase: ripara il cloud
          let parsedLocal: any = localCurrent;
          try { parsedLocal = JSON.parse(localCurrent); } catch {}
          const localTs = getLocalSettingTimestamp(rawStorage, k) || nowIso;
          repairUpserts.push({
            chiave: k,
            rawStr: localCurrent,
            valore: { raw: localCurrent, parsed: parsedLocal, clientUpdatedAt: localTs },
            updated_at: nowIso
          });
        }
      }
    }

    // Carica su Supabase eventuali impostazioni presenti in locale ma non ancora nel cloud
    const missingUpserts: Array<{ chiave: string; rawStr: string; valore: any; updated_at: string }> = [...repairUpserts];
    for (const key of SYNCED_LIMS_SETTINGS_KEYS) {
      if (!remoteKeys.has(key)) {
        const localRaw = rawGetItem.call(window.localStorage, key);
        if (localRaw !== null) {
          if (
            (key === 'lab_default_contract_text' || key === 'lab_default_privacy_text') &&
            isBuiltinPlaceholderSetting(key, localRaw)
          ) {
            continue;
          }
          let parsed: any = localRaw;
          try { parsed = JSON.parse(localRaw); } catch {}
          const localTs = getLocalSettingTimestamp(rawStorage, key) || nowIso;
          missingUpserts.push({
            chiave: key,
            rawStr: localRaw,
            valore: { raw: localRaw, parsed, clientUpdatedAt: localTs },
            updated_at: nowIso
          });
        }
      }
    }

    if (missingUpserts.length > 0) {
      const payload = missingUpserts.map(({ chiave, valore, updated_at }) => ({ chiave, valore, updated_at }));
      const { error: upsertErr } = await supabase.from('impostazioni_lims').upsert(payload);
      if (!upsertErr) {
        for (const item of missingUpserts) {
          markLocalSettingSynced(rawStorage, item.chiave, item.rawStr, item.updated_at);
        }
      }
    }
  } catch (e) {
    // Ignora errori silenziosamente se la tabella impostazioni_lims non è ancora presente
  } finally {
    setCloudBridgePushEnabled(true);
    try {
      window.dispatchEvent(new CustomEvent(LIMS_SETTINGS_SYNCED_EVENT, { detail: { updatedKeys } }));
    } catch {
      // ignore in non-DOM environments
    }
  }
}

export async function pushAllLocalLimsSettingsToSupabase(): Promise<void> {
  if (!supabase || typeof window === 'undefined') return;
  try {
    const upserts: Array<{ chiave: string; valore: any; updated_at: string }> = [];
    const nowIso = new Date().toISOString();
    for (const key of SYNCED_LIMS_SETTINGS_KEYS) {
      const localRaw = window.localStorage.getItem(key);
      if (localRaw === null) continue;
      if (
        (key === 'lab_default_contract_text' || key === 'lab_default_privacy_text') &&
        isBuiltinPlaceholderSetting(key, localRaw)
      ) {
        continue;
      }
      let parsed: any = localRaw;
      try { parsed = JSON.parse(localRaw); } catch {}
      upserts.push({
        chiave: key,
        valore: { raw: localRaw, parsed },
        updated_at: nowIso
      });
    }
    if (upserts.length > 0) {
      await supabase.from('impostazioni_lims').upsert(upserts);
    }
  } catch {
    // Non bloccare la sincronizzazione se impostazioni_lims non è ancora presente
  }
}

let isLocalStorageCloudBridgeInstalled = false;
export function installLocalStorageCloudBridge(): void {
  if (isLocalStorageCloudBridgeInstalled || typeof window === 'undefined') return;
  isLocalStorageCloudBridgeInstalled = true;

  const originalSetItem = window.localStorage.setItem.bind(window.localStorage);
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const rawStorageAdapter = {
    getItem: (k: string) => Storage.prototype.getItem.call(window.localStorage, k),
    setItem: (k: string, v: string) => originalSetItem(k, v)
  };

  window.localStorage.setItem = (key: string, value: string) => {
    const prevValue = rawStorageAdapter.getItem(key);
    originalSetItem(key, value);
    if (SYNCED_LIMS_SETTINGS_SET.has(key)) {
      if (prevValue !== value) {
        markLocalSettingModified(rawStorageAdapter, key);
      }
      if (isSupabaseConfigured && isCloudBridgePushEnabled) {
        const existing = timers.get(key);
        if (existing) clearTimeout(existing);
        timers.set(
          key,
          setTimeout(() => {
            timers.delete(key);
            upsertLimsSettingToSupabase(key, value).catch(() => {});
          }, 600)
        );
      }
    }
  };
}

export async function syncAllLocalDataToSupabase(
  clients: Client[],
  prove: Prova[],
  pacchetti: Pacchetto[],
  preventivi: Preventivo[],
  reagenti: Reagente[],
  reagentiRitirati: ReagenteRitirato[],
  accettazioni: AccettazioneCampione[],
  operators: Operator[],
  pratiche: PraticaFatturazione[],
  auditLogs: AuditLog[],
  strumenti: Strumento[] = []
): Promise<void> {
  if (!supabase) return;

  // Sync clients
  if (clients.length > 0) {
    const { error } = await supabase.from('clienti').upsert(clients.map(mapClientToDb));
    if (error) throw new Error("Errore durante il caricamento dei Clienti: " + error.message);
    await syncAllClientiExtMeta(clients);
  }

  // Sync prove
  if (prove.length > 0) {
    const { error } = await supabase.from('prove').upsert(prove.map(mapProvaToDb));
    if (error) throw new Error("Errore durante il caricamento delle Prove: " + error.message);
    await syncAllProveExtMeta(prove);
  }

  // Sync pacchetti
  if (pacchetti.length > 0) {
    const { error } = await supabase.from('pacchetti').upsert(pacchetti.map(mapPacchettoToDb));
    if (error) throw new Error("Errore durante il caricamento dei Pacchetti ANALISI: " + error.message);
  }

  // Sync preventivi
  if (preventivi.length > 0) {
    const { error } = await supabase.from('preventivi').upsert(preventivi.map(mapPreventivoToDb));
    if (error) throw new Error("Errore durante il caricamento dei Preventivi: " + error.message);
    await syncAllPreventiviExtMeta(preventivi);
  }

  // Sync reagenti
  if (reagenti.length > 0) {
    const { error } = await supabase.from('reagenti').upsert(reagenti.map(mapReagenteToDb));
    if (error) throw new Error("Errore durante il caricamento dei Reagenti: " + error.message);
    await syncAllReagentiExtMeta(reagenti);
  }

  // Sync reagenti ritirati
  if (reagentiRitirati.length > 0) {
    const { error } = await supabase.from('reagenti_ritirati').upsert(reagentiRitirati.map(mapReagenteRitiratoToDb));
    if (error) throw new Error("Errore durante il caricamento dello Storico dei Reagenti Ritirati: " + error.message);
  }

  // Sync accettazioni
  if (accettazioni.length > 0) {
    const { error } = await supabase.from('accettazioni').upsert(accettazioni.map(mapAccettazioneToDb));
    if (error) throw new Error("Errore durante il caricamento delle Accettazioni: " + error.message);
    await syncAllAccettazioniInvioMeta(accettazioni);
  }

  // Sync operatori
  if (operators.length > 0) {
    const { error } = await supabase.from('operatori').upsert(operators.map(mapOperatorToDb));
    if (error) throw new Error("Errore durante il caricamento degli Operatori: " + error.message);
  }

  // Sync pratiche
  if (pratiche.length > 0) {
    const { error } = await supabase.from('pratiche_fatturazione').upsert(pratiche.map(mapPraticaToDb));
    if (error) throw new Error("Errore durante il caricamento delle Pratiche di Fatturazione: " + error.message);
  }

  // Sync strumenti
  if (strumenti.length > 0) {
    const { error } = await supabase.from('strumenti').upsert(strumenti.map(mapStrumentoToDb));
    if (error) console.warn("Avviso durante il caricamento degli Strumenti: " + error.message);
  }

  // Sync audit (in blocchi da 100 fino a 500 record per preservare lo storico ISO 17025 senza superare i limiti di payload)
  if (auditLogs.length > 0) {
    const logsToSync = auditLogs.slice(0, 500);
    const chunkSize = 100;
    for (let i = 0; i < logsToSync.length; i += chunkSize) {
      const chunk = logsToSync.slice(i, i + chunkSize).map(mapAuditLogToDb);
      const { error } = await supabase.from('audit_logs').upsert(chunk);
      if (error) throw new Error("Errore durante il caricamento degli Audit Logs: " + error.message);
    }
  }

  // Sync impostazioni & dizionari LIMS locali verso Supabase (senza sovrascrivere i modelli locali con vecchi default)
  await pushAllLocalLimsSettingsToSupabase();
}

