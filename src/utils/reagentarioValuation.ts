import { Reagente, ReagenteRitirato } from '../types';

export interface ReagenteResidualValuation {
  costoAcquisto: number;
  qtyInizialeEffettiva: number;
  qtyAttuale: number;
  qtyConsumata: number;
  percentualeResidua: number; // 0..100+
  costoUnitario: number;
  valoreResiduo: number;
  valoreConsumato: number;
}

export interface MagazzinoValuationSummary {
  totalEstimatedValue: number; // Valore Magazzino Stimato (somma costi d'acquisto confezioni presenti)
  totalEffectiveValue: number; // Valore Effettivo Residuo (proporzionale alle quantità effettivamente presenti)
  totalConsumedValue: number;  // Valore consumato sulle confezioni ancora presenti in inventario
  residualPercentage: number;  // % media residua ponderata sul valore
}

/**
 * Calcola il valore residuo effettivo di un singolo reagente in base al quantitativo realmente presente
 * rispetto al quantitativo iniziale caricato (o ricostruito sommando i ritiri parziali collegati).
 */
export function computeReagenteResidualValuation(
  reag: Reagente,
  reagentiRitirati: ReagenteRitirato[] = []
): ReagenteResidualValuation {
  const costoAcquisto = Math.max(0, Number(reag.costo) || 0);
  const qtyAttuale = Math.max(0, Number(reag.quantitaDisponibile) || 0);
  const qtyRitirata = (reagentiRitirati || [])
    .filter(rr => rr.reagenteId === reag.id)
    .reduce((acc, rr) => acc + Math.max(0, Number(rr.quantitaRitirata) || 0), 0);

  const hasExplicitInitial =
    typeof reag.quantitaIniziale === 'number' &&
    isFinite(reag.quantitaIniziale) &&
    reag.quantitaIniziale > 0;

  const qtyInizialeEffettiva = hasExplicitInitial
    ? reag.quantitaIniziale!
    : qtyAttuale + qtyRitirata;

  if (qtyAttuale <= 0) {
    return {
      costoAcquisto,
      qtyInizialeEffettiva,
      qtyAttuale: 0,
      qtyConsumata: qtyInizialeEffettiva,
      percentualeResidua: 0,
      costoUnitario: qtyInizialeEffettiva > 0 ? costoAcquisto / qtyInizialeEffettiva : 0,
      valoreResiduo: 0,
      valoreConsumato: costoAcquisto
    };
  }

  if (qtyInizialeEffettiva <= 0) {
    return {
      costoAcquisto,
      qtyInizialeEffettiva: qtyAttuale,
      qtyAttuale,
      qtyConsumata: 0,
      percentualeResidua: 100,
      costoUnitario: 0,
      valoreResiduo: costoAcquisto,
      valoreConsumato: 0
    };
  }

  const ratio = qtyAttuale / qtyInizialeEffettiva;
  const valoreResiduo = Number((costoAcquisto * ratio).toFixed(2));
  const valoreConsumato = Math.max(0, Number((costoAcquisto - valoreResiduo).toFixed(2)));
  const percentualeResidua = Number((ratio * 100).toFixed(1));
  const qtyConsumata = Math.max(0, Number((qtyInizialeEffettiva - qtyAttuale).toFixed(4)));
  const costoUnitario = costoAcquisto / qtyInizialeEffettiva;

  return {
    costoAcquisto,
    qtyInizialeEffettiva,
    qtyAttuale,
    qtyConsumata,
    percentualeResidua,
    costoUnitario,
    valoreResiduo,
    valoreConsumato
  };
}

/**
 * Calcola il riepilogo economico del magazzino (Stimato d'acquisto vs Effettivo Residuo al netto dei consumi).
 */
export function computeMagazzinoValuationSummary(
  reagentiList: Reagente[],
  reagentiRitirati: ReagenteRitirato[] = []
): MagazzinoValuationSummary {
  let totalEstimatedValue = 0;
  let totalEffectiveValue = 0;

  for (const r of reagentiList || []) {
    const v = computeReagenteResidualValuation(r, reagentiRitirati);
    totalEstimatedValue += v.costoAcquisto;
    totalEffectiveValue += v.valoreResiduo;
  }

  totalEstimatedValue = Number(totalEstimatedValue.toFixed(2));
  totalEffectiveValue = Number(totalEffectiveValue.toFixed(2));
  const totalConsumedValue = Math.max(
    0,
    Number((totalEstimatedValue - totalEffectiveValue).toFixed(2))
  );
  const residualPercentage =
    totalEstimatedValue > 0
      ? Number(((totalEffectiveValue / totalEstimatedValue) * 100).toFixed(1))
      : 100;

  return {
    totalEstimatedValue,
    totalEffectiveValue,
    totalConsumedValue,
    residualPercentage
  };
}

export interface DilutionCalculationResult {
  valid: boolean;
  fattoreNumerico?: number;         // es. 10 (per 1 mL -> 10 mL)
  fattoreFormattato?: string;       // es. "1:10 (10×)"
  concentrazioneFinale?: string;    // es. "200"
  incompatibileUnita?: boolean;
}

const VOLUME_TO_ML: Record<string, number> = {
  'µl': 0.001,
  'ul': 0.001,
  'ml': 1,
  'l': 1000
};

const MASS_TO_G: Record<string, number> = {
  'µg': 0.000001,
  'ug': 0.000001,
  'mg': 0.001,
  'g': 1,
  'kg': 1000
};

function parsePositiveFloat(raw?: string | number): number | null {
  if (raw === undefined || raw === null) return null;
  const n = parseFloat(String(raw).trim().replace(',', '.'));
  if (!isFinite(n) || n <= 0) return null;
  return n;
}

function formatCleanNumber(val: number): string {
  if (!isFinite(val)) return '';
  if (Math.abs(val) >= 1000) return Number(val.toFixed(2)).toString();
  if (Math.abs(val) >= 1) return Number(val.toPrecision(5)).toString();
  return Number(val.toPrecision(4)).toString();
}

/**
 * Calcola automaticamente il fattore di diluizione (V2 / V1) e la nuova concentrazione finale (C2 = C1 * V1 / V2)
 * convertendo le unità di volume (µL, mL, L) o massa (µg, mg, g, kg) tra loro.
 */
export function calculateDilutionC2(input: {
  concentrazioneIniziale?: string;
  volumePrelevato?: string;
  unitaVolumePrelevato?: string;
  volumeFinale?: string;
  unitaVolumeFinale?: string;
}): DilutionCalculationResult {
  const v1 = parsePositiveFloat(input.volumePrelevato);
  const v2 = parsePositiveFloat(input.volumeFinale);
  if (v1 === null || v2 === null) {
    return { valid: false };
  }

  const u1 = (input.unitaVolumePrelevato || 'mL').trim().toLowerCase();
  const u2 = (input.unitaVolumeFinale || 'mL').trim().toLowerCase();

  let ratioV2OverV1: number | null = null;
  if (u1 in VOLUME_TO_ML && u2 in VOLUME_TO_ML) {
    const v1Ml = v1 * VOLUME_TO_ML[u1];
    const v2Ml = v2 * VOLUME_TO_ML[u2];
    ratioV2OverV1 = v2Ml / v1Ml;
  } else if (u1 in MASS_TO_G && u2 in MASS_TO_G) {
    const m1G = v1 * MASS_TO_G[u1];
    const m2G = v2 * MASS_TO_G[u2];
    ratioV2OverV1 = m2G / m1G;
  } else if (u1 === u2) {
    ratioV2OverV1 = v2 / v1;
  } else {
    return { valid: false, incompatibileUnita: true };
  }

  if (!ratioV2OverV1 || !isFinite(ratioV2OverV1) || ratioV2OverV1 <= 0) {
    return { valid: false };
  }

  const factorLabelNum = formatCleanNumber(ratioV2OverV1);
  const fattoreFormattato = `1:${factorLabelNum} (${factorLabelNum}×)`;

  const c1 = parsePositiveFloat(input.concentrazioneIniziale);
  const concentrazioneFinale = c1 !== null ? formatCleanNumber(c1 / ratioV2OverV1) : undefined;

  return {
    valid: true,
    fattoreNumerico: ratioV2OverV1,
    fattoreFormattato,
    concentrazioneFinale
  };
}

/**
 * Verifica l'univocità del numero progressivo (#nnn) nel Reagentario.
 * Restituisce il reagente già associato allo stesso progressivo (escludendo `excludeId` in modifica) oppure `null`.
 */
export function findDuplicateReagenteProgressivo(
  reagentiList: Reagente[],
  candidateProgressivo: number | string | undefined,
  excludeId?: string | null
): Reagente | null {
  if (candidateProgressivo === undefined || candidateProgressivo === null || candidateProgressivo === '') {
    return null;
  }
  const num = typeof candidateProgressivo === 'number'
    ? candidateProgressivo
    : parseInt(String(candidateProgressivo).trim(), 10);
  if (!Number.isInteger(num) || num <= 0) return null;

  return (
    (reagentiList || []).find(
      r => r.id !== excludeId && typeof r.numeroProgressivo === 'number' && r.numeroProgressivo === num
    ) || null
  );
}

/**
 * Restituisce il prossimo numero progressivo libero (univoco) nel Reagentario.
 */
export function getNextUniqueReagenteProgressivo(reagentiList: Reagente[]): number {
  const maxProg = (reagentiList || []).reduce((max, r) => Math.max(max, r.numeroProgressivo || 0), 0);
  return maxProg > 0 ? maxProg + 1 : (reagentiList?.length || 0) + 1;
}
