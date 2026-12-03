import { Prova } from '../types';

export interface MicrobiologiaDiluizioneRow {
  /** Esponente della diluizione decimale: 0 (10^0 tal quale), -1 (10^-1), -2 (10^-2), ... */
  esponente: number;
  /** Conteggio colonie Piastra 1 (numero intero >= 0, oppure 'IN'/'TNTC' per incontabile, oppure '' se non seminata/letta) */
  piastra1: string;
  /** Conteggio colonie Piastra 2 opzionale (per semine in doppio) */
  piastra2?: string;
  /** Override manuale opzionale: 'auto' (selezione ISO 7218), 'include', 'exclude' */
  selezione?: 'auto' | 'include' | 'exclude';
}

export interface MicrobiologiaDiluizioniConfig {
  /** Volume di inoculo seminato per piastra (mL), es. 1 (inclusione) o 0.1 (spatolamento) */
  volumeInoculoMl: number;
  /** Limite inferiore di conteggio statistico affidabile per piastra (ISO 7218 default: 10) */
  limiteMinColonie: number;
  /** Limite superiore contabile per piastra (ISO 7218 default: 300; es. 150 per lieviti/muffe/Enterobacteriaceae) */
  limiteMaxColonie: number;
  /** Livello di confidenza del test di proporzionalità G² (95% -> χ²=3.841 per 1 g.l.; 99% -> χ²=6.635) */
  livelloConfidenzaG: '95%' | '99%';
  /** Formato del risultato finale arrotondato a 2 cifre significative */
  formatoNotazione: 'scientifica' | 'intero';
  /** Unità di misura (es. UFC/g, UFC/mL) */
  unitaMisura?: string;
}

export interface MicrobiologiaGTestResult {
  /** Applicabile solo quando vi sono almeno 2 gruppi / piastre con somma colonie > 0 */
  applicabile: boolean;
  /** Statistica G² = 2 * Σ O_i * ln(O_i / E_i) */
  g2: number;
  /** Gradi di libertà (k - 1) */
  gradiLiberta: number;
  /** Valore critico χ² tabulato per il livello di confidenza scelto */
  chiQuadroCritico: number;
  /** Livello di confidenza usato */
  livelloConfidenza: '95%' | '99%';
  /** p-value calcolato dalla distribuzione χ²(df) */
  pValue: number | null;
  /** True se G² <= χ² critico (diluizioni proporzionali / omogenee) */
  proporzionale: boolean;
  /** Rapporto medio osservato tra prima e seconda diluizione (atteso ≈ 10) */
  rapportoDiluizioni?: number | null;
  /** Dettaglio per ogni termine (Osservato vs Atteso) */
  dettaglio: Array<{
    etichetta: string;
    osservato: number;
    atteso: number;
    contributoG2: number;
  }>;
  /** Messaggio sintetico pronto per il Quaderno di Laboratorio */
  messaggio: string;
}

export interface MicrobiologiaCalculationResult {
  /** Stato dell'elaborazione secondo ISO 7218 */
  casoISO:
    | 'vuoto'
    | 'normale_media_ponderata'
    | 'normale_singola_diluizione'
    | 'stima_bassa_4_9'
    | 'presenza_minore_4'
    | 'zero_colonie'
    | 'incontabile_sopra_max';
  /** Risultato grezzo non arrotondato (UFC/g o UFC/mL), null se solo soglia (< o >) */
  valoreGrezzo: number | null;
  /** Risultato arrotondato a 2 cifre significative secondo ISO 7218 */
  valoreArrotondato: number | null;
  /** Stringa formattata pronta per il Rapporto di Prova (es. "1,9 × 10⁴", "19000", "< 10", "> 3,0 × 10⁵") */
  risultatoFormattato: string;
  /** Rappresentazione alternativa (scientifica o intera) per comodità di lettura */
  risultatoAlternativo: string;
  /** True se il risultato è una stima o sotto/sopra soglia (quindi incertezza RdP = N/A) */
  incertezzaNonApplicabile: boolean;
  /** Stima indicativa dell'incertezza Poisson (k=2) solo per riferimento interno nel Quaderno */
  incertezzaPoissonIndicativa: string | null;
  /** Somma totale delle colonie ΣC sulle piastre ritenute */
  sommaColonie: number;
  /** Somma pesata dei volumi-diluizioni Σ(V · d_i) */
  denominatorePesato: number;
  /** Esponenti delle diluizioni ritenute nel calcolo (es. [-2, -3]) */
  diluizioniRitenute: number[];
  /** Numero di piastre ritenute alla prima (n1) e seconda (n2) diluizione */
  n1: number;
  n2: number;
  /** Test di proporzionalità Funzione G² tra diluizioni consecutive */
  testGDiluizioni: MicrobiologiaGTestResult;
  /** Test di omogeneità Funzione G² globale su tutte le piastre ritenute (inclusi duplicati) */
  testGPiastre: MicrobiologiaGTestResult;
  /** Nota metodologica ISO 7218 spiegata in chiaro */
  notaISO: string;
  /** Formula esplicita sostituita con i valori del campione */
  formulaEsplicita: string;
}

export interface MicrobiologiaDiluizioniData {
  config: MicrobiologiaDiluizioniConfig;
  righe: MicrobiologiaDiluizioneRow[];
  risultatoCalcolato?: MicrobiologiaCalculationResult;
}

export const DEFAULT_MICROBIOLOGIA_CONFIG: MicrobiologiaDiluizioniConfig = {
  volumeInoculoMl: 1,
  limiteMinColonie: 10,
  limiteMaxColonie: 300,
  livelloConfidenzaG: '95%',
  formatoNotazione: 'scientifica',
  unitaMisura: 'UFC/g'
};

export const DEFAULT_MICROBIOLOGIA_ROWS: MicrobiologiaDiluizioneRow[] = [
  { esponente: 0, piastra1: '', piastra2: '', selezione: 'auto' },
  { esponente: -1, piastra1: '', piastra2: '', selezione: 'auto' },
  { esponente: -2, piastra1: '', piastra2: '', selezione: 'auto' },
  { esponente: -3, piastra1: '', piastra2: '', selezione: 'auto' },
  { esponente: -4, piastra1: '', piastra2: '', selezione: 'auto' },
  { esponente: -5, piastra1: '', piastra2: '', selezione: 'auto' }
];

// Valori critici esatti della distribuzione Chi-Quadro χ²(df) per p = 0.95 (α = 0.05) e p = 0.99 (α = 0.01)
const CHI2_CRITICAL_95: Record<number, number> = {
  1: 3.841,
  2: 5.991,
  3: 7.815,
  4: 9.488,
  5: 11.07,
  6: 12.592,
  7: 14.067,
  8: 15.507,
  9: 16.919,
  10: 18.307,
  11: 19.675,
  12: 21.026,
  13: 22.362,
  14: 23.685,
  15: 24.996
};

const CHI2_CRITICAL_99: Record<number, number> = {
  1: 6.635,
  2: 9.21,
  3: 11.345,
  4: 13.277,
  5: 15.086,
  6: 16.812,
  7: 18.475,
  8: 20.09,
  9: 21.666,
  10: 23.209,
  11: 24.725,
  12: 26.217,
  13: 27.688,
  14: 29.141,
  15: 30.578
};

export function getChiSquareCritical(df: number, level: '95%' | '99%'): number {
  const safeDf = Math.max(1, Math.round(df));
  const table = level === '99%' ? CHI2_CRITICAL_99 : CHI2_CRITICAL_95;
  if (table[safeDf]) return table[safeDf];
  // Approssimazione Wilson-Hilferty per df > 15
  const z = level === '99%' ? 2.326348 : 1.644854;
  const term = 1 - 2 / (9 * safeDf) + z * Math.sqrt(2 / (9 * safeDf));
  return Number((safeDf * Math.pow(term, 3)).toFixed(3));
}

// Funzione Gamma logaritmica (approssimazione Lanczos) per p-value χ²(df)
function logGamma(z: number): number {
  const coeffs = [
    76.18009172947146,
    -86.50532032941677,
    24.01409824083091,
    -1.231739572450155,
    0.001208650973866179,
    -0.000005395239384953
  ];
  let x = z;
  let y = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < coeffs.length; j++) {
    y += 1;
    ser += coeffs[j] / y;
  }
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

// Coda superiore della distribuzione χ² (regularized upper incomplete gamma Q(df/2, x/2))
export function chiSquarePValue(chi2: number, df: number): number {
  if (chi2 <= 0) return 1;
  if (df <= 0) return 1;
  const a = df / 2;
  const x = chi2 / 2;
  if (x < a + 1) {
    // Serie per P(a, x), quindi Q = 1 - P
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 1; n <= 120; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-9) break;
    }
    const p = sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
    return Math.max(0, Math.min(1, 1 - p));
  } else {
    // Frazione continua di Lentz per Q(a, x)
    let b = x + 1 - a;
    let c = 1 / 1e-30;
    let d = 1 / b;
    let h = d;
    for (let i = 1; i <= 120; i++) {
      const an = -i * (i - a);
      b += 2;
      d = an * d + b;
      if (Math.abs(d) < 1e-30) d = 1e-30;
      c = b + an / c;
      if (Math.abs(c) < 1e-30) c = 1e-30;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < 1e-9) break;
    }
    const q = Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
    return Math.max(0, Math.min(1, q));
  }
}

export function isMicrobiologiaDiluizioniProva(p?: Partial<Prova> | null): boolean {
  if (!p) return false;
  if (p.tipoMetodoCalcolo === 'microbiologia_diluizioni') return true;
  const f = (p.formulaCalcolo || '').toLowerCase();
  if (f.includes('n1 + 0.1') || f.includes('n1 + 0,1') || f.includes('iso 7218')) return true;
  return false;
}

/**
 * Converte in numero sia valori standard ("17000", "0,25") sia notazione scientifica
 * con apici Unicode ("1,7 × 10⁴", "> 3,0 × 10⁴") o ASCII ("1.7 x 10^4", "1.7e4").
 */
export function parseScientificOrNumericValue(raw?: string): number | null {
  if (!raw) return null;
  const supToDigit: Record<string, string> = {
    '⁰': '0',
    '¹': '1',
    '²': '2',
    '³': '3',
    '⁴': '4',
    '⁵': '5',
    '⁶': '6',
    '⁷': '7',
    '⁸': '8',
    '⁹': '9',
    '⁻': '-',
    '⁺': '+'
  };

  let normalized = raw.trim().replace(/,/g, '.');
  // Rimuove prefissi relazionali (<, <=, ≤, >, >=, ≥, ~)
  normalized = normalized.replace(/^[<>≤≥=~]+\s*/, '');

  // Pattern notazione scientifica con "× 10⁴" / "x 10^4" / "* 10^4"
  const sciMatch = normalized.match(/([-+]?\d*\.?\d+)\s*[×xX*]\s*10(?:\^?\s*([-+]?\d+)|([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+))/);
  if (sciMatch) {
    const mantissa = parseFloat(sciMatch[1]);
    const rawExp = sciMatch[2] || (sciMatch[3] ? sciMatch[3].split('').map(c => supToDigit[c] || c).join('') : '');
    const exp = parseInt(rawExp, 10);
    if (!isNaN(mantissa) && !isNaN(exp)) {
      return mantissa * Math.pow(10, exp);
    }
  }

  // Pattern notazione scientifica standard (es. 1.7e4 o 1.7E+04)
  const eMatch = normalized.match(/[-+]?\d*\.?\d+[eE][-+]?\d+/);
  if (eMatch) {
    const val = parseFloat(eMatch[0]);
    if (!isNaN(val)) return val;
  }

  // Numero semplice (rimuove eventuali spazi migliaia es. "19 000")
  const simple = normalized.replace(/\s+/g, '').match(/[-+]?\d*\.?\d+/);
  if (simple) {
    const val = parseFloat(simple[0]);
    if (!isNaN(val)) return val;
  }
  return null;
}

/** Formatta l'esponente della diluizione in notazione leggibile con apice (es. 10⁻¹, 10⁻², 10⁰) */
export function formatDilutionLabel(exp: number): string {
  const supMap: Record<string, string> = {
    '-': '⁻',
    '0': '⁰',
    '1': '¹',
    '2': '²',
    '3': '³',
    '4': '⁴',
    '5': '⁵',
    '6': '⁶',
    '7': '⁷',
    '8': '⁸',
    '9': '⁹'
  };
  const expStr = String(exp)
    .split('')
    .map(ch => supMap[ch] || ch)
    .join('');
  return `10${expStr}`;
}

/** Arrotonda un numero positivo a 2 cifre significative secondo ISO 7218 §10.3.2 */
export function roundIso7218TwoSigFigs(value: number): number {
  if (!isFinite(value) || value <= 0) return 0;
  const magnitude = Math.floor(Math.log10(value));
  const scale = Math.pow(10, magnitude - 1);
  // Half-up rounding (se 3a cifra >= 5 incrementa la 2a)
  const scaled = Math.floor(value / scale + 0.5000000001);
  return Number((scaled * scale).toPrecision(12));
}

/** Formatta un numero arrotondato a 2 cifre significative in notazione scientifica ISO (es. "1,9 × 10⁴") */
export function formatIso7218Scientific(value: number): string {
  if (!isFinite(value) || value <= 0) return '0';
  const rounded = roundIso7218TwoSigFigs(value);
  const exp = Math.floor(Math.log10(rounded));
  if (exp === 0) {
    return rounded < 10 && !Number.isInteger(rounded)
      ? rounded.toFixed(1).replace('.', ',')
      : String(Math.round(rounded));
  }
  const mantissa = rounded / Math.pow(10, exp);
  const mantissaStr = mantissa.toFixed(1).replace('.', ',');
  return `${mantissaStr} × ${formatDilutionLabel(exp)}`;
}

/** Formatta un numero arrotondato a 2 cifre significative come numero intero/decimale pulito */
export function formatIso7218Integer(value: number): string {
  if (!isFinite(value) || value <= 0) return '0';
  const rounded = roundIso7218TwoSigFigs(value);
  if (rounded >= 10) {
    return String(Math.round(rounded));
  }
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(1).replace('.', ',');
}

interface ParsedPlate {
  esponente: number;
  fattoreDiluizione: number;
  etichetta: string;
  stato: 'vuota' | 'incontabile' | 'contata';
  valore: number | null;
}

function parsePlateValue(raw: string | undefined, esponente: number, piastraNum: 1 | 2, maxCol: number): ParsedPlate {
  const fattoreDiluizione = Math.pow(10, esponente);
  const etichetta = `${formatDilutionLabel(esponente)} P${piastraNum}`;
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { esponente, fattoreDiluizione, etichetta, stato: 'vuota', valore: null };
  }
  const upper = trimmed.toUpperCase();
  if (
    upper === 'IN' ||
    upper === 'TNTC' ||
    upper === 'INC' ||
    upper.includes('INCONT') ||
    upper.startsWith('>')
  ) {
    return { esponente, fattoreDiluizione, etichetta, stato: 'incontabile', valore: null };
  }
  const num = Number(trimmed.replace(',', '.'));
  if (isNaN(num) || num < 0) {
    return { esponente, fattoreDiluizione, etichetta, stato: 'vuota', valore: null };
  }
  const intVal = Math.round(num);
  if (intVal > maxCol) {
    return { esponente, fattoreDiluizione, etichetta, stato: 'incontabile', valore: intVal };
  }
  return { esponente, fattoreDiluizione, etichetta, stato: 'contata', valore: intVal };
}

/**
 * Calcola la funzione G² (likelihood-ratio chi-square test di proporzionalità / omogeneità)
 * su un insieme di conteggi osservati O_i con relativi volumi-diluizioni W_i.
 * Formula: G² = 2 * Σ O_i * ln(O_i / E_i), dove E_i = m̂ * W_i e m̂ = (Σ O_i) / (Σ W_i).
 */
export function computeG2ProportionalityTest(
  groups: Array<{ etichetta: string; osservato: number; pesoW: number }>,
  livelloConfidenza: '95%' | '99%' = '95%',
  rapportoDiluizioni: number | null = null
): MicrobiologiaGTestResult {
  const validGroups = groups.filter(g => g.pesoW > 0);
  const k = validGroups.length;
  const totalO = validGroups.reduce((s, g) => s + g.osservato, 0);
  const totalW = validGroups.reduce((s, g) => s + g.pesoW, 0);

  if (k < 2 || totalO <= 0 || totalW <= 0) {
    return {
      applicabile: false,
      g2: 0,
      gradiLiberta: Math.max(0, k - 1),
      chiQuadroCritico: getChiSquareCritical(1, livelloConfidenza),
      livelloConfidenza,
      pValue: null,
      proporzionale: true,
      rapportoDiluizioni,
      dettaglio: [],
      messaggio:
        k < 2
          ? 'Test G² non applicabile: servono almeno 2 diluizioni (o 2 piastre) contabili per verificare la proporzionalità.'
          : 'Test G² non applicabile con somma colonie nulla (ΣC = 0).'
    };
  }

  const mHat = totalO / totalW;
  let g2Sum = 0;
  const dettaglio = validGroups.map(g => {
    const atteso = mHat * g.pesoW;
    // Convenzione statistica: 0 * ln(0 / E) = 0
    const contrib = g.osservato > 0 && atteso > 0 ? 2 * g.osservato * Math.log(g.osservato / atteso) : 0;
    g2Sum += contrib;
    return {
      etichetta: g.etichetta,
      osservato: g.osservato,
      atteso: Number(atteso.toFixed(2)),
      contributoG2: Number(contrib.toFixed(4))
    };
  });

  const g2 = Math.max(0, Number(g2Sum.toFixed(4)));
  const df = k - 1;
  const crit = getChiSquareCritical(df, livelloConfidenza);
  const pVal = Number(chiSquarePValue(g2, df).toFixed(4));
  const proporzionale = g2 <= crit;

  return {
    applicabile: true,
    g2,
    gradiLiberta: df,
    chiQuadroCritico: crit,
    livelloConfidenza,
    pValue: pVal,
    proporzionale,
    rapportoDiluizioni: rapportoDiluizioni !== null ? Number(rapportoDiluizioni.toFixed(2)) : null,
    dettaglio,
    messaggio: proporzionale
      ? `PROPORZIONALI (G² = ${g2.toFixed(3)} ≤ χ² = ${crit.toFixed(3)}, g.l. = ${df}, p = ${pVal.toFixed(3)}): conteggi coerenti con la distribuzione di Poisson.`
      : `NON PROPORZIONALI (G² = ${g2.toFixed(3)} > χ² = ${crit.toFixed(3)}, g.l. = ${df}, p = ${pVal.toFixed(3)}): scostamento significativo; verificare diluizioni, pipettaggio o inibizione.`
  };
}

/**
 * Motore completo di calcolo microbiologico per diluizioni decimali seriali (UNI EN ISO 7218)
 * integrato con la Funzione G² di verifica proporzionalità tra diluizioni e ripetibilità piastre.
 */
export function calculateMicrobiologiaDiluizioni(
  rows: MicrobiologiaDiluizioneRow[],
  rawConfig?: Partial<MicrobiologiaDiluizioniConfig>
): MicrobiologiaCalculationResult {
  const cfg: MicrobiologiaDiluizioniConfig = {
    ...DEFAULT_MICROBIOLOGIA_CONFIG,
    ...rawConfig
  };
  const V = cfg.volumeInoculoMl > 0 ? cfg.volumeInoculoMl : 1;
  const cMin = cfg.limiteMinColonie >= 1 ? cfg.limiteMinColonie : 10;
  const cMax = cfg.limiteMaxColonie >= cMin ? cfg.limiteMaxColonie : 300;

  // Ordina le righe dalla diluizione più concentrata (esponente maggiore, es. 0 -> -1 -> -2 -> -3) alla più diluita
  const sortedRows = [...rows].sort((a, b) => b.esponente - a.esponente);

  interface DilAnalysis {
    esponente: number;
    d: number;
    selezione: 'auto' | 'include' | 'exclude';
    piastre: ParsedPlate[];
    contate: ParsedPlate[];
    incontabili: ParsedPlate[];
    hasAnyData: boolean;
    mediaContate: number | null;
    sommaContate: number;
  }

  const analyzed: DilAnalysis[] = sortedRows.map(row => {
    const p1 = parsePlateValue(row.piastra1, row.esponente, 1, cMax);
    const p2 = parsePlateValue(row.piastra2, row.esponente, 2, cMax);
    const piastre = [p1, p2].filter(p => p.stato !== 'vuota');
    const contate = piastre.filter(p => p.stato === 'contata' && p.valore !== null);
    const incontabili = piastre.filter(p => p.stato === 'incontabile');
    const sommaContate = contate.reduce((s, p) => s + (p.valore || 0), 0);
    const mediaContate = contate.length > 0 ? sommaContate / contate.length : null;
    return {
      esponente: row.esponente,
      d: Math.pow(10, row.esponente),
      selezione: row.selezione || 'auto',
      piastre,
      contate,
      incontabili,
      hasAnyData: piastre.length > 0,
      mediaContate,
      sommaContate
    };
  });

  const nonEmpty = analyzed.filter(a => a.hasAnyData && a.selezione !== 'exclude');

  const emptyG = computeG2ProportionalityTest([], cfg.livelloConfidenzaG);

  if (nonEmpty.length === 0) {
    return {
      casoISO: 'vuoto',
      valoreGrezzo: null,
      valoreArrotondato: null,
      risultatoFormattato: '',
      risultatoAlternativo: '',
      incertezzaNonApplicabile: true,
      incertezzaPoissonIndicativa: null,
      sommaColonie: 0,
      denominatorePesato: 0,
      diluizioniRitenute: [],
      n1: 0,
      n2: 0,
      testGDiluizioni: emptyG,
      testGPiastre: emptyG,
      notaISO: 'Inserire i conteggi delle colonie per almeno una diluizione decimale.',
      formulaEsplicita: ''
    };
  }

  const formatVal = (n: number) =>
    cfg.formatoNotazione === 'intero' ? formatIso7218Integer(n) : formatIso7218Scientific(n);
  const formatAlt = (n: number) =>
    cfg.formatoNotazione === 'intero' ? formatIso7218Scientific(n) : formatIso7218Integer(n);

  // Controlla se l'utente ha selezionato manualmente specifiche diluizioni ('include')
  const forcedRows = nonEmpty.filter(a => a.selezione === 'include' && a.contate.length > 0);

  let retained: DilAnalysis[] = [];

  if (forcedRows.length > 0) {
    retained = forcedRows;
  } else {
    // 1. Caso tutte incontabili (> cMax o IN)
    const anyCountable = nonEmpty.some(a => a.contate.length > 0);
    if (!anyCountable) {
      const mostDiluted = nonEmpty[nonEmpty.length - 1];
      const threshold = cMax / (V * mostDiluted.d);
      const formatted = `> ${formatVal(threshold)}`;
      const alt = `> ${formatAlt(threshold)}`;
      return {
        casoISO: 'incontabile_sopra_max',
        valoreGrezzo: threshold,
        valoreArrotondato: roundIso7218TwoSigFigs(threshold),
        risultatoFormattato: formatted,
        risultatoAlternativo: alt,
        incertezzaNonApplicabile: true,
        incertezzaPoissonIndicativa: null,
        sommaColonie: 0,
        denominatorePesato: V * mostDiluted.d,
        diluizioniRitenute: [mostDiluted.esponente],
        n1: mostDiluted.incontabili.length,
        n2: 0,
        testGDiluizioni: emptyG,
        testGPiastre: emptyG,
        notaISO: `Tutte le piastre superano il limite contabile (${cMax} colonie). Risultato espresso come > ${cMax} / (V · d_max) secondo ISO 7218.`,
        formulaEsplicita: `N > ${cMax} / (${V} × ${formatDilutionLabel(mostDiluted.esponente)})`
      };
    }

    // 2. Caso tutte 0 colonie
    const allZero = nonEmpty.every(a => a.incontabili.length === 0 && a.sommaContate === 0);
    if (allZero) {
      const mostConcentrated = nonEmpty[0];
      const limitVal = 1 / (V * mostConcentrated.d);
      const formatted = `< ${formatVal(limitVal)}`;
      const alt = `< ${formatAlt(limitVal)}`;
      return {
        casoISO: 'zero_colonie',
        valoreGrezzo: limitVal,
        valoreArrotondato: roundIso7218TwoSigFigs(limitVal),
        risultatoFormattato: formatted,
        risultatoAlternativo: alt,
        incertezzaNonApplicabile: true,
        incertezzaPoissonIndicativa: null,
        sommaColonie: 0,
        denominatorePesato: V * mostConcentrated.d,
        diluizioniRitenute: [mostConcentrated.esponente],
        n1: mostConcentrated.contate.length,
        n2: 0,
        testGDiluizioni: emptyG,
        testGPiastre: emptyG,
        notaISO: `Nessuna colonia rilevata alla diluizione più concentrata (${formatDilutionLabel(mostConcentrated.esponente)}). Risultato espresso come < 1 / (V · d₁) secondo ISO 7218.`,
        formulaEsplicita: `N < 1 / (${V} × ${formatDilutionLabel(mostConcentrated.esponente)})`
      };
    }

    // 3. Selezione automatica ISO 7218: prima diluizione con tutte piastre contabili (e almeno una >= cMin se possibile)
    const cleanCountable = nonEmpty.filter(a => a.contate.length > 0 && a.incontabili.length === 0);
    const pool = cleanCountable.length > 0 ? cleanCountable : nonEmpty.filter(a => a.contate.length > 0);

    // Trova la prima (più concentrata) diluizione con almeno una piastra nel range [cMin, cMax]
    const firstInRangeIdx = pool.findIndex(a => a.contate.some(p => (p.valore || 0) >= cMin && (p.valore || 0) <= cMax));

    if (firstInRangeIdx !== -1) {
      const firstDil = pool[firstInRangeIdx];
      retained = [firstDil];
      // Verifica se la diluizione immediatamente successiva (esponente - 1) è presente e contabile (anche con < cMin se > 0 oppure secondo ISO 7218:2007/Amd.1:2013)
      const secondDil = pool.find(a => a.esponente === firstDil.esponente - 1);
      if (secondDil && secondDil.contate.length > 0 && secondDil.incontabili.length === 0) {
        // Includiamo la seconda diluizione consecutiva se ha almeno 1 colonia o rientra nella serie contabile (ISO 7218 §10.3.2)
        if (secondDil.sommaContate > 0 || firstDil.sommaContate >= cMin) {
          retained.push(secondDil);
        }
      }
    } else {
      // Tutte le diluizioni contabili hanno < cMin colonie -> si prende la più concentrata tra quelle contabili
      retained = [pool[0]];
    }
  }

  // Calcolo somme e media ponderata ISO 7218: N = ΣC / Σ(V · d_i)
  const firstDil = retained[0];
  const secondDil = retained.length >= 2 ? retained[1] : null;
  const n1 = firstDil.contate.length;
  const n2 = secondDil ? secondDil.contate.length : 0;

  let sommaColonie = 0;
  let denominatorePesato = 0;
  const plateGroups: Array<{ etichetta: string; osservato: number; pesoW: number }> = [];
  const dilGroups: Array<{ etichetta: string; osservato: number; pesoW: number }> = [];

  retained.forEach(dil => {
    let dilSum = 0;
    let dilW = 0;
    dil.contate.forEach(plate => {
      const vCount = plate.valore || 0;
      const wPlate = V * dil.d;
      sommaColonie += vCount;
      denominatorePesato += wPlate;
      dilSum += vCount;
      dilW += wPlate;
      plateGroups.push({
        etichetta: plate.etichetta,
        osservato: vCount,
        pesoW: wPlate
      });
    });
    dilGroups.push({
      etichetta: formatDilutionLabel(dil.esponente),
      osservato: dilSum,
      pesoW: dilW
    });
  });

  // Rapporto medio tra prima e seconda diluizione (atteso ≈ 10 se consecutive 10^-k e 10^-(k+1))
  let rapportoDiluizioni: number | null = null;
  if (firstDil && secondDil && firstDil.mediaContate !== null && secondDil.mediaContate !== null && secondDil.mediaContate > 0) {
    rapportoDiluizioni = firstDil.mediaContate / secondDil.mediaContate;
  }

  // Funzione G² di proporzionalità tra diluizioni e su tutte le piastre
  const testGDiluizioni = computeG2ProportionalityTest(dilGroups, cfg.livelloConfidenzaG, rapportoDiluizioni);
  const testGPiastre = computeG2ProportionalityTest(plateGroups, cfg.livelloConfidenzaG, rapportoDiluizioni);

  // Valutazione casi bassi ISO 7218 sulla diluizione più concentrata se nessuna piastra >= cMin
  const maxSinglePlateCount = Math.max(
    0,
    ...retained.flatMap(d => d.contate.map(p => p.valore || 0))
  );

  if (forcedRows.length === 0 && retained.length === 1 && maxSinglePlateCount < cMin) {
    const meanFirst = firstDil.mediaContate || 0;
    if (meanFirst > 0 && meanFirst < 4) {
      // ISO 7218: 1..3 colonie alla diluizione più concentrata -> presente ma < 4 / (V * d1)
      const val4 = 4 / (V * firstDil.d);
      const formatted = `< ${formatVal(val4)}`;
      const alt = `< ${formatAlt(val4)}`;
      return {
        casoISO: 'presenza_minore_4',
        valoreGrezzo: sommaColonie / denominatorePesato,
        valoreArrotondato: roundIso7218TwoSigFigs(val4),
        risultatoFormattato: formatted,
        risultatoAlternativo: alt,
        incertezzaNonApplicabile: true,
        incertezzaPoissonIndicativa: null,
        sommaColonie,
        denominatorePesato,
        diluizioniRitenute: retained.map(r => r.esponente),
        n1,
        n2,
        testGDiluizioni,
        testGPiastre,
        notaISO: `Conteggio medio inferiore a 4 colonie (${meanFirst.toFixed(1)}) alla diluizione ${formatDilutionLabel(firstDil.esponente)}: microrganismo presente, ma risultato espresso come < 4 / (V · d₁) secondo ISO 7218.`,
        formulaEsplicita: `Presente, < 4 / (${V} × ${formatDilutionLabel(firstDil.esponente)})`
      };
    }

    // 4 <= mean < cMin -> Numero stimato ISO 7218
    const nEst = sommaColonie / denominatorePesato;
    const roundedEst = roundIso7218TwoSigFigs(nEst);
    return {
      casoISO: 'stima_bassa_4_9',
      valoreGrezzo: nEst,
      valoreArrotondato: roundedEst,
      risultatoFormattato: formatVal(nEst),
      risultatoAlternativo: formatAlt(nEst),
      incertezzaNonApplicabile: true,
      incertezzaPoissonIndicativa: null,
      sommaColonie,
      denominatorePesato,
      diluizioniRitenute: retained.map(r => r.esponente),
      n1,
      n2,
      testGDiluizioni,
      testGPiastre,
      notaISO: `Conteggio compreso tra 4 e ${cMin - 1} colonie alla diluizione ${formatDilutionLabel(firstDil.esponente)}: numero stimato secondo ISO 7218 (arrotondato a 2 cifre significative).`,
      formulaEsplicita: `N_stimato = ${sommaColonie} / (${V} × ${n1} × ${formatDilutionLabel(firstDil.esponente)}) = ${Math.round(nEst)}`
    };
  }

  // Caso standard (1 o 2+ diluizioni ritenute)
  const rawN = sommaColonie / denominatorePesato;
  const roundedN = roundIso7218TwoSigFigs(rawN);
  const formatted = formatVal(rawN);
  const alt = formatAlt(rawN);

  // Stima indicativa incertezza Poisson (solo informativa nel Quaderno)
  let incertezzaPoissonIndicativa: string | null = null;
  if (sommaColonie >= 4) {
    const uPoisson = Math.sqrt(sommaColonie) / denominatorePesato;
    const U2 = 2 * uPoisson;
    incertezzaPoissonIndicativa = `± ${formatVal(U2)} (Poisson k=2, ±${((U2 / rawN) * 100).toFixed(1)}%)`;
  }

  const isTwoConsecutive = retained.length === 2 && secondDil && secondDil.esponente === firstDil.esponente - 1;
  const formulaEsplicita = isTwoConsecutive
    ? `N = ${sommaColonie} / [${V} × (${n1} + 0,1 × ${n2}) × ${formatDilutionLabel(firstDil.esponente)}] = ${rawN.toFixed(1)}`
    : `N = ${sommaColonie} / Σ(V · dᵢ) = ${sommaColonie} / ${denominatorePesato.toExponential(2)} = ${rawN.toFixed(1)}`;

  const notaISO =
    retained.length >= 2
      ? `Media ponderata ISO 7218 su ${retained.length} diluizioni (${retained.map(r => formatDilutionLabel(r.esponente)).join(' e ')}), arrotondata a 2 cifre significative.`
      : `Calcolo su singola diluizione contabile (${formatDilutionLabel(firstDil.esponente)}), arrotondato a 2 cifre significative secondo ISO 7218.`;

  return {
    casoISO: retained.length >= 2 ? 'normale_media_ponderata' : 'normale_singola_diluizione',
    valoreGrezzo: rawN,
    valoreArrotondato: roundedN,
    risultatoFormattato: formatted,
    risultatoAlternativo: alt,
    incertezzaNonApplicabile: false,
    incertezzaPoissonIndicativa,
    sommaColonie,
    denominatorePesato,
    diluizioniRitenute: retained.map(r => r.esponente),
    n1,
    n2,
    testGDiluizioni,
    testGPiastre,
    notaISO,
    formulaEsplicita
  };
}
