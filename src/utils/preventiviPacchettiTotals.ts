export const DEFAULT_IVA_RATE = 0.22;

export interface QuotePacchettoLineInput {
  pacchettoId: string;
  quantita: number;
  prezzoApplicato: number;
  opzionale?: boolean;
  gruppo?: string;
  uniqueId?: string;
}

export interface VatBreakdown {
  imponibileLordo: number;
  scontoImporto: number;
  imponibileNetto: number;
  iva: number;
  totaleConIva: number;
}

export interface MultiPackageTotalsSummary {
  hasMultiplePackages: boolean;
  packageCount: number;
  includedPackageCount: number;
  optionalPackageCount: number;
  discountPercent: number;
  ivaRate: number;
  perPackage: Array<{
    key: string;
    pacchettoId: string;
    opzionale: boolean;
    breakdown: VatBreakdown;
  }>;
  /** Totale di tutti i pacchetti inclusi (non opzionali) presenti nel preventivo */
  totalIncluded: VatBreakdown;
  /** Totale degli eventuali pacchetti opzionali */
  totalOptional: VatBreakdown;
}

const round2 = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
};

const clampDiscountPercent = (discountPercent?: number): number => {
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent)) return 0;
  return Math.max(0, Math.min(100, discountPercent));
};

/**
 * Calcola Imponibile Netto, IVA (22%) e TOTALE CON IVA per un singolo pacchetto
 * o per un importo aggregato, tenendo conto di eventuale sconto percentuale.
 */
export function computeVatBreakdownFromGross(
  grossAmount: number,
  discountPercent = 0,
  ivaRate = DEFAULT_IVA_RATE
): VatBreakdown {
  const safeGross = Number.isFinite(grossAmount) ? Math.max(0, grossAmount) : 0;
  const clampedDiscount = clampDiscountPercent(discountPercent);
  const safeIvaRate = Number.isFinite(ivaRate) && ivaRate >= 0 ? ivaRate : DEFAULT_IVA_RATE;

  const imponibileLordo = round2(safeGross);
  const imponibileNetto = round2(safeGross * (1 - clampedDiscount / 100));
  const scontoImporto = round2(Math.max(0, imponibileLordo - imponibileNetto));
  const iva = round2(imponibileNetto * safeIvaRate);
  const totaleConIva = round2(imponibileNetto + iva);

  return {
    imponibileLordo,
    scontoImporto,
    imponibileNetto,
    iva,
    totaleConIva,
  };
}

export function computePackageVatBreakdown(
  item: Pick<QuotePacchettoLineInput, 'quantita' | 'prezzoApplicato'>,
  discountPercent = 0,
  ivaRate = DEFAULT_IVA_RATE
): VatBreakdown {
  const qty = Number.isFinite(item.quantita) ? Math.max(0, item.quantita) : 0;
  const price = Number.isFinite(item.prezzoApplicato) ? Math.max(0, item.prezzoApplicato) : 0;
  return computeVatBreakdownFromGross(qty * price, discountPercent, ivaRate);
}

/**
 * Calcola il dettaglio IVA (Imponibile Netto, IVA 22%, TOTALE CON IVA) per ciascun pacchetto
 * e il totale aggregato di tutti i pacchetti presenti nel preventivo.
 * Attiva `hasMultiplePackages` quando sono presenti 2 o più pacchetti nel preventivo.
 */
export function computeMultiPackageTotals(
  pacchetti: QuotePacchettoLineInput[] | undefined | null,
  discountPercent = 0,
  ivaRate = DEFAULT_IVA_RATE
): MultiPackageTotalsSummary {
  const list = Array.isArray(pacchetti) ? pacchetti : [];
  const clampedDiscount = clampDiscountPercent(discountPercent);
  const safeIvaRate = Number.isFinite(ivaRate) && ivaRate >= 0 ? ivaRate : DEFAULT_IVA_RATE;

  const perPackage = list.map((item, idx) => {
    const key = item.uniqueId || `${item.pacchettoId}-${item.gruppo || 'Generale'}-${idx}`;
    const isOptional = Boolean(item.opzionale);
    // Gli articoli opzionali non subiscono lo sconto globale sul totale fisso, ma mostriamo il loro netto/IVA
    const effectiveDiscount = isOptional ? 0 : clampedDiscount;
    return {
      key,
      pacchettoId: item.pacchettoId,
      opzionale: isOptional,
      breakdown: computePackageVatBreakdown(item, effectiveDiscount, safeIvaRate),
    };
  });

  const includedGross = list
    .filter((item) => !item.opzionale)
    .reduce((sum, item) => sum + Math.max(0, item.quantita || 0) * Math.max(0, item.prezzoApplicato || 0), 0);

  const optionalGross = list
    .filter((item) => Boolean(item.opzionale))
    .reduce((sum, item) => sum + Math.max(0, item.quantita || 0) * Math.max(0, item.prezzoApplicato || 0), 0);

  const includedPackageCount = list.filter((item) => !item.opzionale).length;
  const optionalPackageCount = list.length - includedPackageCount;

  return {
    hasMultiplePackages: list.length >= 2,
    packageCount: list.length,
    includedPackageCount,
    optionalPackageCount,
    discountPercent: clampedDiscount,
    ivaRate: safeIvaRate,
    perPackage,
    totalIncluded: computeVatBreakdownFromGross(includedGross, clampedDiscount, safeIvaRate),
    totalOptional: computeVatBreakdownFromGross(optionalGross, 0, safeIvaRate),
  };
}

export const formatEuroIt = (amount: number): string => {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `€${safe.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
