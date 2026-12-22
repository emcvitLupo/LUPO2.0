export interface Client {
  id: string;
  denominazione: string;
  nome?: string;
  cognome?: string;
  partitaIva?: string;
  codiceFiscale?: string;
  email?: string;
  pec?: string;
  codiceDestinatario?: string;
  telefono?: string;
  indirizzo?: string;
  comune?: string;
  note?: string;
  tipologiaCliente?:
    | 'Diretto'
    | 'Libero Professionista / Studio Tecnico'
    | 'Amministratore di Condominio / Commercialista'
    | 'Ente Pubblico'
    | 'Altro';
  // ID opzionale dell'Amministratore di Condominio / Commercialista / Studio Tecnico di riferimento
  studioIntermediarioId?: string;
  // Fatturato annuo complessivo (es. { "2024": 15200, "2025": 18400 })
  fatturatoAnnuo: Record<string, number>;
  // Fatturato suddiviso per categoria merceologica e anno (es. { "Oli": { "2024": 5000, "2025": 6000 } })
  categorieFatturato: Record<string, Record<string, number>>;
}

export interface PuntoIncertezza {
  concentrazione: number;
  incertezza: number;
}

export interface PuntoRipetibilita {
  concentrazione: number;
  ripetibilita: number;
}

export interface LimiteRiferimento {
  id: string;
  valore: string;
  unitaMisura: string;
  norma: string;
  note?: string;
}

export type TipoMetodoCalcolo = 'standard' | 'kjeldahl' | 'idrocarburi_totali' | 'acidi_grassi' | 'microbiologia_diluizioni' | 'personalizzato' | 'nessuno';

export interface Prova {
  id: string;
  nome: string;
  categoriaMerceologica: string;
  metodoAnalitico: string;
  prezzoListino: number;
  tempoEsecuzioneGiorni: number;
  descrizione?: string;
  accreditataAccredia?: boolean;
  puntiIncertezza?: PuntoIncertezza[];
  puntiRipetibilita?: PuntoRipetibilita[];
  limite_quantificazione?: string; // mapping compat
  limiteQuantificazione?: string;
  limitiRiferimento?: LimiteRiferimento[];
  unitaMisura?: string;
  tipoMetodoCalcolo?: TipoMetodoCalcolo;
  formulaCalcolo?: string;
  tecnicoEsecutore?: string;
  variabiliCalcolo?: Array<{ simbolo: string; descrizione: string }>;
  standardAcidiGrassi?: Array<{ numero: number; mi: number; areaStd: number; fPrime?: number }>;
  opzioniReportAcidiGrassi?: {
    reportSaturi?: boolean;
    reportMonoinsaturi?: boolean;
    reportPolinsaturi?: boolean;
  };
  opzioniMicrobiologia?: {
    volumeInoculoMl?: number;              // es. 1 mL (inclusione) o 0.1 mL (spatolamento)
    limiteMinColonie?: number;             // es. 10 (ISO 7218) o 15
    limiteMaxColonie?: number;             // es. 300 (CBT) o 150 (Enterobatteri/Lieviti)
    livelloConfidenzaG?: '95%' | '99%';    // Soglia chi-quadro funzione G² (95% = 3.841, 99% = 6.635 per 1 g.l.)
    formatoNotazione?: 'scientifica' | 'intero'; // es. "1,9 × 10⁴" oppure "19000"
  };
  // ── Subappalto / Laboratorio Esterno ──
  eseguitaAllEsterno?: boolean;
  laboratorioEsternoNome?: string; // es. "Eurofins", "AgroLab", "SGS"
  costoEsterno?: number;           // Costo d'acquisto / spesa sostenuta dal lab (€)
}

export interface Pacchetto {
  id: string;
  nome: string;
  descrizione: string;
  categoriaMerceologica: string;
  proveIds: string[];
  prezzoScontato: number;
}

export interface Preventivo {
  id: string;
  codice: string;
  clienteId: string;
  dataCreazione: string;
  stato: 'In Approvazione' | 'Approvato' | 'Rifiutato' | 'Scaduto';
  proveSelezionate: Array<{
    provaId: string;
    quantita: number;
    prezzoApplicato: number;
    opzionale?: boolean;
    limitiSelezionati?: LimiteRiferimento[];
    gruppo?: string;
    // Overrides o snapshot subappalto
    eseguitaAllEsterno?: boolean;
    laboratorioEsternoNome?: string;
    costoEsterno?: number;
  }>;
  pacchettiSelezionati: Array<{
    pacchettoId: string;
    quantita: number;
    prezzoApplicato: number;
    opzionale?: boolean;
    gruppo?: string;
    proveIdsOrdinati?: string[]; // Eventuale ordine personalizzato delle prove del pacchetto per questo preventivo
  }>;
  totale: number;
  scontoPercentuale?: number;
  nascondiPrezziSingoli?: boolean;
  isTotaleManualeForfait?: boolean;
  totaleManualeForfait?: number;
  forfaitPerGruppo?: Record<string, number>; // Forfait manuale (€ imponibile netto) per singola categoria merceologica / matrice
  note?: string;
  notaQualitaPersonalizzata?: string;
  statoHistory?: Array<{
    statoPrecedente?: string;
    statoNuovo: string;
    dataOra: string;
    operatore: string;
  }>;
  validitaOfferta?: string;
  oggettoOfferta?: string;
  premessaOfferta?: string;
  modalitaCondizioni?: string | string[];
  metodoCampionamento?: string;
  quantitaCampione?: string;
  tempoConsegna?: string;
  modalitaInvioRapporto?: string;
  provaSubappaltata?: string;
  titoloModulo?: string;
  includePrivacy?: boolean;
  privacyText?: string;
  // ── Libero Professionista / Amministratore di Condominio & Cliente Finale Collegato ──
  professionistaId?: string;      // ID del Libero Professionista / Studio Tecnico intermediario
  nomeProfessionista?: string;    // Snapshot Nome Professionista / Studio
  clienteFinaleId?: string;       // ID del Cliente Finale / Condominio per conto del quale si fa l'analisi
  nomeClienteFinale?: string;     // Snapshot Nome Cliente Finale (se diverso da clienteId)
  isPreventivoPerContoTerzi?: boolean;          // Preventivo richiesto da Amministratore/Commercialista per conto di condomini/clienti gestiti
  fatturazioneACaricoClienteFinale?: boolean;   // Se true, fattura (chi paga) e RdP sono intestati al Condominio/Cliente Finale anziché all'intestatario del preventivo
  includeContract?: boolean;
  contractText?: string;
  contractModelName?: string;
  contractModelCode?: string;
  nomeModulo?: string;
  noteQualitaAccredia?: string;
  materialiCampionamento?: string;
  noteAccettazione?: string;
  altroCondizioni?: string;
  destinatarioFinale?: string;
  numeroProtocollo?: string;
  dataProtocollo?: string;
  // ── Revisione & Integrazione ──
  revisione?: number;
  codiceOrigine?: string;
  isRevisione?: boolean;
  preventivoOrigineId?: string;
}

export interface PraticaFatturazione {
  id: string;
  numeroCampione: string;
  clienteId: string;
  nomeCliente: string;
  partitaIva: string;
  codiceFiscale?: string;
  numeroPreventivo: string;
  dataAccettazione: string;
  importo: number;
  statoFatturazione: 'Da fatturare' | 'Fatturato' | 'Annullato';
  numeroFattura: string;
  dataFattura: string;
  note: string;
  pagato?: boolean;
  dataPagamento?: string;
  // Tracciabilità annullamento / storno (ISO/IEC 17025 §7.5.2, §8.4)
  motivoAnnullamento?: string;
  operatoreAnnullamento?: string;
  dataAnnullamento?: string;
  fatturaPrecedenteAnnullata?: string;
  // Tracciabilità RdP inviato al cliente
  numeroProtocolloRdP?: string;  // es. "RdP-2025/001"
  dataInvioRdP?: string;         // data invio ISO: "2025-09-10"
}

export interface AuditLog {
  id: string;
  dataOra: string;
  utente: string;
  sezione: string;
  campo: string;
  valorePrecedente: string;
  valoreNuovo: string;
}

export interface PreparazioneDiluizioneReagente {
  attiva: boolean;
  reagenteMadreId?: string;
  reagenteMadreNome?: string;
  reagenteMadreLotto?: string;
  reagenteMadreScadenza?: string;
  concentrazioneIniziale?: string;
  unitaConcentrazione?: string;
  volumePrelevato?: string;
  unitaVolumePrelevato?: string;
  solventeId?: string;
  solventeNome?: string;
  solventeLotto?: string;
  solventeScadenza?: string;
  volumeFinale?: string;
  unitaVolumeFinale?: string;
  fattoreDiluizione?: string;
  concentrazioneFinale?: string;
  unitaConcentrazioneFinale?: string;
  dataPreparazione?: string;
  scadenzaSoluzione?: string;
  operatorePreparazione?: string;
  vetreriaStrumenti?: string;
  notePreparazione?: string;
}

export interface Reagente {
  id: string;
  numeroProgressivo?: number;
  tipologia?: string;
  nome: string;
  formulaChimica?: string;
  marcaProduttore: string;
  fornitore?: string;
  codiceProdotto?: string;
  lotto: string;
  dataScadenza: string; // Scadenza generale / chiusa
  dataScadenzaChiusa?: string;
  dataScadenzaAperta?: string;
  dataApertura?: string;
  dataUltimaRivalidazione?: string;
  dataNuovaScadenza?: string;
  condizioniConservazione?: string;
  applicazione?: string;
  certificato?: string;
  codiceMR?: string; // Codice alfa-numerico tipo "MR 001" per CRM
  quantitaIniziale?: number; // Quantità iniziale al carico confezione (per calcolo valore residuo effettivo)
  quantitaDisponibile: number;
  unitaMisura: string; // ml, g, mg, flacone, etc.
  collocazione: string; // es. Armadio Acidi, Frigorifero Batteriologico
  livelloSottoScorta: number; // soglia per allerta quantita
  costo?: number;
  annoAcquisto?: number; // legacy retrocompatibilità
  dataAcquisto?: string; // Nuova Data di Acquisto (YYYY-MM-DD)
  preparazioneDiluizione?: PreparazioneDiluizioneReagente; // Scheda opzionale preparazione diluizione / soluzione di lavoro
}

export interface ReagenteRitirato {
  id: string;
  tipologia?: string;
  reagenteId: string;
  nome: string;
  formulaChimica?: string;
  marcaProduttore?: string;
  fornitore?: string;
  lotto?: string;
  quantitaRitirata: number;
  unitaMisura: string;
  costoRitirato: number;
  annoRitiro: number;
  dataRitiro: string;
  motivo: string; // "Consumato", "Scaduto", "Dismesso", ecc.
}

export interface VariableCalcolo {
  id: string;
  simbolo: string; // es: "A", "B", "C"
  descrizione: string; // es: "Peso Capsula Vuota", "Peso Capsula + Residuo", "Peso Campione in grammi"
  valore: number | string; // es: 12.3456
}

export interface KjeldahlWizardData {
  massaKHP?: number | string;
  volNaOH_KHP?: number | string;
  titoloNaOH?: number | string;
  volHCl?: number | string;
  volNaOH_HCl?: number | string;
  titoloHCl?: number | string;
  volBianco?: number | string;
  volCampione?: number | string;
  pesoCampione?: number | string;
  fattoreF?: number;
}

// ─── ANAGRAFE STRUMENTAZIONE ───────────────────────────────────────────────
// Conforme ISO/IEC 17025 §6.4 Apparecchiature

export interface StoricaTaratura {
  data: string;               // ISO date
  certificato?: string;       // Numero certificato di taratura
  ente?: string;              // Ente taratore (es. SIT, ACCREDIA, interno)
  esito?: 'Conforme' | 'Non Conforme';
  note?: string;
}

export interface Strumento {
  id: string;
  codice: string;             // es. "BAL-001" — codice univoco laboratorio
  nome: string;               // es. "Bilancia Analitica"
  marca: string;              // es. "Mettler Toledo"
  modello: string;            // es. "XPR204"
  matricola?: string;         // Numero di serie
  collocazione?: string;      // es. "Sala Bilance", "Laboratorio Chimica"
  ultimaTaratura?: string;    // ISO date: ultima taratura effettuata
  prossimaTaratura?: string;  // ISO date: prossima taratura prevista
  periodicitaTaraturaMesi?: number; // es. 12 mesi
  certificatoTaratura?: string; // Numero certificato di taratura corrente
  enteTaratore?: string;      // es. "SIT", "Laboratorio Accreditato", "Interno"
  storicoTarature?: StoricaTaratura[];
  note?: string;
  attivo: boolean;
}

// ─── QUADERNO DI LABORATORIO ────────────────────────────────────────────────

export interface QuadernoStrumentoUsato {
  strumentoId: string;
  strumentoNome: string;       // snapshot nome per tracciabilità
  strumentoCodice?: string;    // snapshot codice
  ultimaTaratura?: string;     // snapshot data ultima taratura
  prossimaTaratura?: string;   // snapshot prossima taratura
}

export interface QuadernoMaterialeRiferimento {
  id: string;
  nome: string;                // es. "Acido Solforico 1N"
  lotto?: string;
  scadenza?: string;           // ISO date
  produttore?: string;
  note?: string;
}

export interface QuadernoCRM {
  id: string;
  nome: string;                // es. "ERM-BC210 (Mussel tissue)"
  codice?: string;             // es. "IRMM-801", "BCR-715"
  lotto?: string;
  scadenza?: string;           // ISO date
  valoreCertificato?: string;  // es. "102.3 ± 1.2 mg/kg"
  note?: string;
}

export interface QuadernoControlloQC {
  id: string;
  tipo: 'Bianco analitico' | 'Campione di controllo interno' | 'Spike / Recupero' | 'Campione duplicato' | 'Altro';
  descrizione?: string;        // es. "Bianco reagente"
  valore?: string;             // valore ottenuto
  valoreAtteso?: string;       // valore di riferimento (es. da SOP)
  accettabile: boolean;        // esito OK / KO
  note?: string;
}

export interface QuadernoCalcolo {
  variabili: VariableCalcolo[];
  formula: string; // es: "((B - A) / C) * 100" o "A * B * C"
  risultatoCalcolato?: number;
  noteStrumento?: string; // Strumento o taratura ISO 17025 (es. ID bilancia/buretta)
  tipoCalcolo?: 'generico' | 'kjeldahl' | 'idrocarburi_somma' | 'idrocarburi_totali' | 'acidi_grassi' | 'microbiologia_diluizioni';
  kjeldahlData?: KjeldahlWizardData;
  acidiGrassiDettaglio?: any;
  microbiologiaData?: any;
  // ── Nuovi campi tracciabilità avanzata (ISO/IEC 17025 §6.4, §6.6) ──
  strumentazioneUsata?: QuadernoStrumentoUsato[];      // Strumenti utilizzati nell'analisi
  materialiRiferimento?: QuadernoMaterialeRiferimento[]; // Materiali di riferimento
  materialiCertificati?: QuadernoCRM[];                // CRM utilizzati
  controlliQC?: QuadernoControlloQC[];                 // Controlli di qualità analitici
  noteGenerali?: string;                               // Note libere del tecnico
}


export interface DeterminaRipetibilita {
  id: string;
  tecnico: string;
  valore: string;
  dataAnalisi?: string;
  note?: string;
}

export interface RisultatoProva {
  provaId: string;
  valoreRilevato?: string; // es: "0.03", "Assente", "125"
  incertezza?: string; // es: "± 0.01", "N/D" (Richiesta Utente)
  ripetibilita?: string; // es: "± 0.005", "N/D"
  incertezzaPercentuale?: string; // es: "5%" o "10%" (percentuale dell'incertezza rispetto al risultato)
  escludiIncertezza?: boolean; // Opzione per non dichiarare l'incertezza (disattivata)
  unitaMisura?: string; // es: "g/100g", "mg/L", "UFC/g"
  conforme?: 'Conforme' | 'Non Conforme' | 'Senza Limiti';
  operatore?: string;
  dataAnalisi?: string;
  limitiSelezionati?: LimiteRiferimento[];
    gruppo?: string;
  quadernoCalcolo?: QuadernoCalcolo;
  determinazioniRipetibilita?: DeterminaRipetibilita[];
  // ── Subappalto / Laboratorio Esterno su singolo campione (ISO/IEC 17025 §7.1.1c & §7.8.2.1p) ──
  eseguitaAllEsterno?: boolean;
  laboratorioEsternoNome?: string;
  notaLaboratorioEsterno?: string;
}

export type TipologiaRevisione = 
  | 'Errore materiale / battitura'
  | 'Rettifica valore analitico / ricalcolo'
  | 'Aggiunta / integrazione prove analitiche'
  | 'Modifica conformità / pareri e interpretazioni'
  | 'Richiesta formale del committente'
  | 'Altro';

export interface RevisioneRDP {
  id: string; // id univoco della revisione
  numeroRevisione: number; // es: 0 per Rev. 00, 1 per Rev. 01
  dataOraEmissione: string; // Data e ora di emissione della revisione
  operatoreEmissione: string; // Operatore che ha autorizzato/firmato la revisione
  motivoRevisione: string; // Motivo della revisione (es. "Correzione errore di battitura risultato")
  tipologiaRevisione?: TipologiaRevisione | string; // Tipologia formale ISO 17025
  stato?: 'Vigente' | 'In Bozza' | 'Annullata e Sostituita'; // Stato di validità
  dataApprovazione?: string;
  approvatore?: string;
  
  // Istantanea (snapshot) dei dati nel rapporto al momento della revisione precedente
  intestatarioRapportoClienteId?: string;
  destinatarioFatturaClienteId?: string;
  destinatarioFinale?: string;
  dataAccettazione?: string;
  oraRicevimento?: string;
  consegnaPrevista?: string;
  categoriaMerceologica?: string;
  descrizioneCampione: string;
  etichettaCampione?: string;
  matrice: string;
  quantitaCampione: string;
  imballaggio?: string;
  informazioniCliente?: string;
  temperaturaArrivo?: string;
  statoInArrivo: 'Idoneo' | 'Non Idoneo' | 'Accettato con Riserva';
  dataPrelievo?: string;
  oraPrelievo?: string;
  puntoPrelievo?: string;
  comunePrelievo?: string;
  campionatoDa?: string;
  proceduraCampionamento?: string;
  dataInizioProva?: string;
  dataTermineProva?: string;
  risultatiAnalisi: RisultatoProva[];
  dichiarazioneConformita?: string;
  opinioniInterpretazioni?: string;
  nota1?: string;
  nota2?: string;
  firmatarioReparto1?: string;
  firmatarioReparto2?: string;
  firmatarioTecnico?: string;
  ruoloFirmatarioTecnico?: string;
  // Tracciabilità ACCREDIA DT-09-DL nello snapshot immutabile
  riesaminatoDa?: string;
  ruoloRiesaminatore?: string;
  dataOraRiesame?: string;
  approvatoDa?: string;
  ruoloApprovatore?: string;
  dataOraApprovazione?: string;
  dataEmissioneRdp?: string;
  hashIntegritaRdp?: string;
}

export interface DatiEtichettaNutrizionaleSalvati {
  porzioneGrezza: number;
  valori: {
    energiaKj: number;
    energiaKcal: number;
    grassi: number;
    grassiSaturi: number;
    carboidrati: number;
    zuccheri: number;
    glucosio: number;
    fruttosio: number;
    saccarosio: number;
    lattosio: number;
    fibre: number;
    proteine: number;
    sodio: number;
    sale: number;
    umidita?: number;
    ceneri?: number;
  };
  vociAbilitate: {
    energia: boolean;
    grassi: boolean;
    grassiSaturi: boolean;
    carboidrati: boolean;
    zuccheri: boolean;
    glucosio: boolean;
    fruttosio: boolean;
    saccarosio: boolean;
    lattosio: boolean;
    fibre: boolean;
    proteine: boolean;
    sale: boolean;
  };
  firmatario?: string;
  dataSalvataggio?: string;
}

export interface DatiClassificazioneRifiutoSalvati {
  codiceClassificazione: string;
  dataClassificazione: string;
  codiceCer: string;
  descrizioneCer: string;
  isPericoloso: boolean;
  selectedHp: string[];
  operazioneDestinazione: string;
  parereTecnicoTesto: string;
  firmatario?: string;
  dataSalvataggio?: string;
}

export interface AccettazioneCampione {
  id: string;
  codiceAccettazione: string; // es: ACC-2026-0001
  dataAccettazione: string;
  descrizioneCampione: string;
  matrice: string; // es: "Acqua potabile", "Olio EVO", "Sfarinato", "Vino Rosso"
  quantitaCampione: string; // es: "2x 500ml", "1 boccetta da 100g"
  temperaturaArrivo?: string; // es: "+4°C", "Temp. Ambiente"
  statoInArrivo: 'Idoneo' | 'Non Idoneo' | 'Accettato con Riserva';
  intestatarioRapportoClienteId: string; // ID del cliente intestatario del rapporto di prova
  destinatarioFatturaClienteId: string; // ID del cliente a cui fatturare
  modalitaAccettazione?: 'preventivo' | 'listino_diretto' | 'uso_interno';
  preventivoAssociatoId?: string;
  proveSelezionateDaPreventivo?: string[]; // IDs of specific tests selected from the quote or direct catalog
  pacchettiDirettiSelezionati?: string[]; // IDs of packages selected in direct listino / uso interno mode
  consegnaPrevista?: string; // Data di consegna prevista dei risultati
  noteLab?: string; // Note tecniche o commerciali
  analisiStato: 'In Attesa' | 'In Corso' | 'Completato' | 'Annullato';
  operatorRegistrazione?: string; // Persona o ruolo che ha fatto l'accettazione
  operatorRegistrazioneRuolo?: string; // Ruolo o qualifica di chi ha fatto l'accettazione
  risultatiAnalisi?: RisultatoProva[]; // Risultati analitici associati alle prove effettuate
  
  // Campi aggiuntivi per il Rapporto di Prova (Richiesta Utente)
  categoriaMerceologica?: string;
  informazioniCliente?: string;
  destinatarioFinale?: string;
  etichettaCampione?: string;
  imballaggio?: string;
  campionatoDa?: string;
  proceduraCampionamento?: string;
  oraRicevimento?: string;
  dataInizioProva?: string;
  dataTermineProva?: string;
  nota1?: string;
  nota2?: string;
  dichiarazioneConformita?: string;
  opinioniInterpretazioni?: string;
  statoHistory?: Array<{
    campoModificato: 'analisiStato' | 'statoInArrivo';
    statoPrecedente?: string;
    statoNuovo: string;
    dataOra: string;
    operatore: string;
  }>;
  // Firmatari selezionati per questo specifico Rapporto di Prova
  firmatarioReparto1?: string;
  firmatarioReparto2?: string;
  firmatarioTecnico?: string;
  ruoloFirmatarioTecnico?: 'Responsabile Tecnico' | 'Vice Responsabile Tecnico' | 'V.ce Responsabile Tecnico' | 'Responsabile di Reparto';
  giustificazioneNonIdoneita?: string; // Giustificazione in caso di Non Idoneo o Sospeso (Richiesta Utente)
  
  // Campi integrati per completa tracciabilità LIMS richiesti
  dataPrelievo?: string;                  // Data del prelievo
  oraPrelievo?: string;                   // Ora del prelievo
  consegnanteRelazione?: string;          // Nome di chi ha assistito al prelievo e/o di chi consegna il campione in qualità di
  puntoPrelievo?: string;                 // Punto di prelievo
  temperaturaTrasporto?: string;          // Temperatura durante il trasporto
  temperaturaConservazioneLab?: string;   // Temperatura di conservazione in laboratorio
  comunePrelievo?: string;                // Comune di prelievo del campione
  // ── Tracciamento Trasmissione RdP al Cliente ──
  rdpInviatoIl?: string;
  rdpInviatoCanale?: 'Email' | 'PEC' | 'Portale' | 'Cartaceo';
  rdpInviatoDestinatario?: string;
  qualitaConsegnante?: string;            // Qualità del consegnante (Titolare / Delegato, Corriere, Personalizzata, ecc.)
  autorizzazioneCliente?: 'si' | 'no';    // Autorizzazione esecuzione prova
  riferimentoAutorizzazioneEmail?: string;// Riferimento email autorizzazione
  tempAccettazioneConforme?: 'si' | 'no' | 'N/A'; // Verifica temperatura accettazione conforme (se deperibile 2-8, ecc)
  tempTrasportoConforme?: 'si' | 'no' | 'N/A';    // Verifica temperatura trasporto conforme
  tempConservazioneConforme?: 'si' | 'no' | 'N/A';// Verifica temperatura conservazione conforme
  ricezioneCondizioniMPG069?: 'A mano' | 'Via Email' | 'Nessuno'; // Ricezione condizioni MPG069
  
  // Campi tracciabilità della revisione corrente e dello storico della revisioni del Rapporto di Prova
  revisioneCorrente?: number;                     // es: 0 o non definito = Rev. 00, 1 = Rev. 01, ecc.
  revisioneMotivo?: string;                       // Spiegazione della revisione corrente
  tipologiaRevisione?: TipologiaRevisione | string; // Tipologia standard
  statoRevisione?: 'Vigente' | 'In Bozza' | 'Annullato e Sostituito'; // Stato del rapporto attuale
  isLocked?: boolean;                             // Se bloccato dopo emissione (richiede apertura revisione per modifiche)
  dataRevisione?: string;                         // Data e ora dell'ultima revisione
  storicoRevisioni?: RevisioneRDP[];              // Storico delle revisioni passate archiviate

  // ── Flusso ACCREDIA DT-09-DL (UNI CEI EN ISO/IEC 17025 §7.8.1 — Riesame, Approvazione, Data Congelata & Integrità) ──
  statoEmissioneRdp?: 'In Lavorazione' | 'Riesaminato' | 'Approvato';
  riesaminatoDa?: string;
  ruoloRiesaminatore?: string;
  dataOraRiesame?: string;
  noteRiesameTecnico?: string;
  approvatoDa?: string;
  ruoloApprovatore?: string;
  dataOraApprovazione?: string;
  dataEmissioneRdp?: string;                      // Data di emissione ufficiale congelata all'approvazione (YYYY-MM-DD)
  hashIntegritaRdp?: string;                      // Impronta deterministica integrità documento (es. DT09-XXXX-XXXX-XXXX)

  // Dati salvati per Aree Specialistiche
  datiEtichettaNutrizionale?: DatiEtichettaNutrizionaleSalvati;
  datiClassificazioneRifiuto?: DatiClassificazioneRifiutoSalvati;
}

export interface Operator {
  nome: string;
  ruolo: string;
  password: string;
  email?: string; // Email di autenticazione account (es: amministrazione@agenziagransasso.camcom.it)
  attivo?: boolean; // Se attivo o disattivato
  autorizzatoFirma?: boolean; // Se abilitato alle firme ufficiali dei rapporti
  ruoloFirma?: string; // Ruolo firma (es. Responsabile di Reparto, Responsabile Tecnico, Vice Responsabile Tecnico)
  isResponsabileReparto?: boolean; // Se abilitato come Responsabile di Reparto
  isResponsabileTecnico?: boolean; // Se abilitato come Responsabile Tecnico
  areeCompetenza?: string[]; // Aree a cui l'operatore può accedere
}

