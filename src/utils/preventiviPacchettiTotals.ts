export const DEFAULT_IVA_RATE = 0.22;

export interface QuotePacchettoLineInput {
  pacchettoId: string;
  quantita: number;
  prezzoApplicato: number;
  opzionale?: boolean;
  gruppo?: string;
  uniqueId?: string;
  proveIdsOrdinati?: string[];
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

export interface QuotePriceableLine {
  quantita: number;
  prezzoApplicato: number;
  opzionale?: boolean;
  gruppo?: string;
}

export interface QuoteCategoryGroup<P extends QuotePriceableLine, K extends QuotePriceableLine> {
  key: string;
  prove: P[];
  pacchetti: K[];
}

export interface CategoryGroupFinancialSummary {
  key: string;
  calcolatoLordo: number;
  opzionaleLordo: number;
  hasForfait: boolean;
  forfaitImporto?: number;
  imponibileNetto: number;
  scontoImporto: number;
  iva: number;
  totaleConIva: number;
}

export interface QuoteCategoryTotalsSummary {
  groupsCount: number;
  hasMultipleCategories: boolean;
  hasAnyGroupForfait: boolean;
  activeForfaitGroupCount: number;
  allIncludedGroupsForfait: boolean;
  perGroup: Record<string, CategoryGroupFinancialSummary>;
  calcolatoLordoTotale: number;
  scontoTotaleApplicato: number;
  opzionaleTotale: number;
  totale: VatBreakdown;
}

/**
 * Determina la categoria merceologica / matrice effettiva di una riga preventivo:
 * usa il nome gruppo manuale se valorizzato, altrimenti la categoria merceologica della prova/pacchetto,
 * altrimenti 'Generale'.
 */
export function resolveQuoteItemCategory(gruppo?: string, categoriaMerceologica?: string): string {
  const custom = (gruppo || '').trim();
  if (custom) return custom;
  const cat = (categoriaMerceologica || '').trim();
  if (cat) return cat;
  return 'Generale';
}

/**
 * Raggruppa prove e pacchetti del preventivo per categoria merceologica / matrice,
 * mantenendo l'ordine di inserimento (con 'Generale' in coda se sono presenti altre categorie).
 */
export function groupQuoteItemsByCategory<
  P extends QuotePriceableLine,
  K extends QuotePriceableLine
>(
  prove: P[] | undefined | null,
  pacchetti: K[] | undefined | null,
  getProvaCategory: (item: P) => string | undefined,
  getPacchettoCategory: (item: K) => string | undefined
): Array<QuoteCategoryGroup<P, K>> {
  const map = new Map<string, QuoteCategoryGroup<P, K>>();
  const ensure = (key: string) => {
    let entry = map.get(key);
    if (!entry) {
      entry = { key, prove: [], pacchetti: [] };
      map.set(key, entry);
    }
    return entry;
  };

  (prove || []).forEach((item) => {
    const key = resolveQuoteItemCategory(item.gruppo, getProvaCategory(item));
    ensure(key).prove.push(item);
  });

  (pacchetti || []).forEach((item) => {
    const key = resolveQuoteItemCategory(item.gruppo, getPacchettoCategory(item));
    ensure(key).pacchetti.push(item);
  });

  const ordered = Array.from(map.values());
  if (ordered.length > 1) {
    const nonGenerale = ordered.filter((g) => g.key !== 'Generale');
    const generale = ordered.filter((g) => g.key === 'Generale');
    return [...nonGenerale, ...generale];
  }
  return ordered;
}

/**
 * Calcola i totali per singola categoria/matrice (supportando forfait manuale per categoria)
 * e il totale complessivo del preventivo (con supporto anche al forfait globale unico).
 */
export function computeQuoteCategoryTotals<
  P extends QuotePriceableLine,
  K extends QuotePriceableLine
>(params: {
  groups: Array<QuoteCategoryGroup<P, K>>;
  discountPercent?: number;
  isTotaleManualeForfait?: boolean;
  totaleManualeForfait?: number | string;
  forfaitPerGruppo?: Record<string, number>;
  ivaRate?: number;
}): QuoteCategoryTotalsSummary {
  const {
    groups,
    discountPercent = 0,
    isTotaleManualeForfait = false,
    totaleManualeForfait = 0,
    forfaitPerGruppo = {},
    ivaRate = DEFAULT_IVA_RATE,
  } = params;

  const clampedDiscount = clampDiscountPercent(discountPercent);
  const perGroup: Record<string, CategoryGroupFinancialSummary> = {};

  let calcolatoLordoTotale = 0;
  let scontoTotaleApplicato = 0;
  let opzionaleTotale = 0;
  let imponibileNettoSommaGruppi = 0;
  let activeForfaitGroupCount = 0;
  let includedGroupsCount = 0;

  for (const grp of groups) {
    const nonOptionalItems = [
      ...grp.prove.filter((p) => !p.opzionale),
      ...grp.pacchetti.filter((p) => !p.opzionale),
    ];
    const optionalItems = [
      ...grp.prove.filter((p) => Boolean(p.opzionale)),
      ...grp.pacchetti.filter((p) => Boolean(p.opzionale)),
    ];

    const calcolatoLordo = round2(
      nonOptionalItems.reduce((sum, item) => sum + Math.max(0, item.quantita || 0) * Math.max(0, item.prezzoApplicato || 0), 0)
    );
    const opzionaleLordo = round2(
      optionalItems.reduce((sum, item) => sum + Math.max(0, item.quantita || 0) * Math.max(0, item.prezzoApplicato || 0), 0)
    );

    const rawForfait = !isTotaleManualeForfait ? forfaitPerGruppo[grp.key] : undefined;
    const hasForfait = typeof rawForfait === 'number' && Number.isFinite(rawForfait) && rawForfait >= 0;

    if (nonOptionalItems.length > 0 || hasForfait) {
      includedGroupsCount += 1;
    }

    let imponibileNetto = 0;
    let scontoImporto = 0;
    if (hasForfait) {
      imponibileNetto = round2(rawForfait as number);
      activeForfaitGroupCount += 1;
    } else {
      imponibileNetto = round2(calcolatoLordo * (1 - clampedDiscount / 100));
      scontoImporto = round2(Math.max(0, calcolatoLordo - imponibileNetto));
    }

    const vat = computeVatBreakdownFromGross(imponibileNetto, 0, ivaRate);
    perGroup[grp.key] = {
      key: grp.key,
      calcolatoLordo,
      opzionaleLordo,
      hasForfait,
      forfaitImporto: hasForfait ? imponibileNetto : undefined,
      imponibileNetto: vat.imponibileNetto,
      scontoImporto,
      iva: vat.iva,
      totaleConIva: vat.totaleConIva,
    };

    calcolatoLordoTotale = round2(calcolatoLordoTotale + calcolatoLordo);
    scontoTotaleApplicato = round2(scontoTotaleApplicato + scontoImporto);
    opzionaleTotale = round2(opzionaleTotale + opzionaleLordo);
    imponibileNettoSommaGruppi = round2(imponibileNettoSommaGruppi + vat.imponibileNetto);
  }

  const finalNet = isTotaleManualeForfait
    ? round2(Math.max(0, Number(totaleManualeForfait) || 0))
    : imponibileNettoSommaGruppi;

  const totale = computeVatBreakdownFromGross(finalNet, 0, ivaRate);

  return {
    groupsCount: groups.length,
    hasMultipleCategories: groups.length >= 2,
    hasAnyGroupForfait: !isTotaleManualeForfait && activeForfaitGroupCount > 0,
    activeForfaitGroupCount,
    allIncludedGroupsForfait: !isTotaleManualeForfait && includedGroupsCount > 0 && activeForfaitGroupCount >= includedGroupsCount,
    perGroup,
    calcolatoLordoTotale,
    scontoTotaleApplicato: isTotaleManualeForfait ? 0 : scontoTotaleApplicato,
    opzionaleTotale,
    totale,
  };
}

export interface QuoteMatrixBucket {
  key: string;
  nonOptionalProvaIds: string[];
  allProvaIds: string[];
  proveCount: number;
  pacchettiCount: number;
  forfaitImporto?: number;
}

export interface QuoteMatrixExtraction {
  hasMultipleMatrices: boolean;
  buckets: QuoteMatrixBucket[];
  allNonOptionalProvaIds: string[];
  allProvaIds: string[];
}

export interface MinimalQuoteForMatrix {
  totale: number;
  scontoPercentuale?: number;
  isTotaleManualeForfait?: boolean;
  totaleManualeForfait?: number;
  forfaitPerGruppo?: Record<string, number>;
  proveSelezionate?: Array<{
    provaId: string;
    quantita: number;
    prezzoApplicato: number;
    opzionale?: boolean;
    gruppo?: string;
  }>;
  pacchettiSelezionati?: Array<{
    pacchettoId: string;
    quantita: number;
    prezzoApplicato: number;
    opzionale?: boolean;
    gruppo?: string;
    proveIdsOrdinati?: string[];
  }>;
}

/**
 * Estrae le categorie merceologiche / matrici presenti in un preventivo e gli ID delle prove collegate
 * a ciascuna matrice (sia da prove singole che da pacchetti).
 */
export function extractQuoteMatrixBuckets(
  prev: MinimalQuoteForMatrix | undefined | null,
  proveCatalog: Array<{ id: string; categoriaMerceologica?: string }>,
  pacchettiCatalog: Array<{ id: string; categoriaMerceologica?: string; proveIds: string[] }>
): QuoteMatrixExtraction {
  if (!prev) {
    return { hasMultipleMatrices: false, buckets: [], allNonOptionalProvaIds: [], allProvaIds: [] };
  }

  const provaCatById = new Map<string, string | undefined>();
  proveCatalog.forEach((p) => provaCatById.set(p.id, p.categoriaMerceologica));

  const packById = new Map<string, { categoriaMerceologica?: string; proveIds: string[] }>();
  pacchettiCatalog.forEach((pk) => packById.set(pk.id, pk));

  const groups = groupQuoteItemsByCategory(
    prev.proveSelezionate || [],
    prev.pacchettiSelezionati || [],
    (item) => provaCatById.get(item.provaId),
    (item) => packById.get(item.pacchettoId)?.categoriaMerceologica
  );

  const allNonOptSet = new Set<string>();
  const allIdsSet = new Set<string>();

  const buckets: QuoteMatrixBucket[] = groups.map((grp) => {
    const nonOptSet = new Set<string>();
    const allSet = new Set<string>();

    grp.prove.forEach((item) => {
      allSet.add(item.provaId);
      allIdsSet.add(item.provaId);
      if (!item.opzionale) {
        nonOptSet.add(item.provaId);
        allNonOptSet.add(item.provaId);
      }
    });

    grp.pacchetti.forEach((item) => {
      const pack = packById.get(item.pacchettoId);
      const orderedIds = resolveOrderedPackageProveIds(pack?.proveIds, item.proveIdsOrdinati);
      orderedIds.forEach((pid) => {
        allSet.add(pid);
        allIdsSet.add(pid);
        if (!item.opzionale) {
          nonOptSet.add(pid);
          allNonOptSet.add(pid);
        }
      });
    });

    const rawForfait = !prev.isTotaleManualeForfait ? prev.forfaitPerGruppo?.[grp.key] : undefined;
    const forfaitImporto =
      typeof rawForfait === 'number' && Number.isFinite(rawForfait) && rawForfait >= 0
        ? round2(rawForfait)
        : undefined;

    return {
      key: grp.key,
      nonOptionalProvaIds: Array.from(nonOptSet),
      allProvaIds: Array.from(allSet),
      proveCount: allSet.size,
      pacchettiCount: grp.pacchetti.length,
      forfaitImporto,
    };
  });

  return {
    hasMultipleMatrices: buckets.length >= 2,
    buckets,
    allNonOptionalProvaIds: Array.from(allNonOptSet),
    allProvaIds: Array.from(allIdsSet),
  };
}

const sameIdSet = (a: string[], b: string[]): boolean => {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size !== setB.size) return false;
  for (const id of setA) {
    if (!setB.has(id)) return false;
  }
  return true;
};

/**
 * Rileva quale matrice del preventivo corrisponde alle prove attualmente selezionate in Accettazione:
 * 'ALL' (tutte le matrici), '<nome matrice>' (una specifica matrice) oppure 'CUSTOM' (selezione manuale).
 */
export function detectSelectedQuoteMatrix(
  selectedProvaIds: string[] | null | undefined,
  extraction: QuoteMatrixExtraction,
  preferredMatrix?: string
): string {
  const current = selectedProvaIds || [];
  const defaultAll = extraction.allNonOptionalProvaIds.length > 0
    ? extraction.allNonOptionalProvaIds
    : extraction.allProvaIds;

  if (current.length > 0 && sameIdSet(current, defaultAll)) {
    return 'ALL';
  }

  const matchingBuckets = extraction.buckets.filter((bucket) => {
    const defaultIds = bucket.nonOptionalProvaIds.length > 0
      ? bucket.nonOptionalProvaIds
      : bucket.allProvaIds;
    return current.length > 0 && (sameIdSet(current, defaultIds) || sameIdSet(current, bucket.allProvaIds));
  });

  if (matchingBuckets.length === 1) {
    return matchingBuckets[0].key;
  }
  if (matchingBuckets.length > 1 && preferredMatrix) {
    const pref = matchingBuckets.find((b) => b.key.toLowerCase() === preferredMatrix.trim().toLowerCase());
    if (pref) return pref.key;
  }
  if (matchingBuckets.length > 1) {
    return matchingBuckets[0].key;
  }

  return 'CUSTOM';
}

/**
 * Calcola l'importo del campione in Accettazione/Fatturazione a partire dal preventivo associato,
 * rispettando sia il forfait globale sia eventuali forfait per categoria/matrice (es. Tamponi vs Acqua di Rete).
 */
export function computeSelectedSampleTotalFromQuote(
  prev: MinimalQuoteForMatrix | undefined | null,
  selectedProvaIds: string[] | null | undefined,
  proveCatalog: Array<{ id: string; categoriaMerceologica?: string }>,
  pacchettiCatalog: Array<{ id: string; categoriaMerceologica?: string; proveIds: string[] }>,
  preferredMatrix?: string
): number {
  if (!prev) return 0;

  if (prev.isTotaleManualeForfait) {
    return round2(Number((prev.totaleManualeForfait !== undefined ? prev.totaleManualeForfait : prev.totale) || 0));
  }

  if (!selectedProvaIds || selectedProvaIds.length === 0) {
    return round2(Number(prev.totale || 0));
  }

  const extraction = extractQuoteMatrixBuckets(prev, proveCatalog, pacchettiCatalog);
  const selectedSet = new Set(selectedProvaIds);

  const nonOptSet = new Set(extraction.allNonOptionalProvaIds);
  const allNonOptSelected = nonOptSet.size > 0 && Array.from(nonOptSet).every((id) => selectedSet.has(id));
  const anyExtraOptSelected = extraction.allProvaIds.some((id) => !nonOptSet.has(id) && selectedSet.has(id));
  if (allNonOptSelected && !anyExtraOptSelected) {
    return round2(Number(prev.totale || 0));
  }

  // Se la selezione corrisponde esattamente a una matrice che ha un forfait dedicato, usa quel forfait
  const detectedMatrix = detectSelectedQuoteMatrix(selectedProvaIds, extraction, preferredMatrix);
  if (detectedMatrix !== 'ALL' && detectedMatrix !== 'CUSTOM') {
    const matchedBucket = extraction.buckets.find((b) => b.key === detectedMatrix);
    if (matchedBucket && matchedBucket.forfaitImporto !== undefined) {
      return matchedBucket.forfaitImporto;
    }
  }

  const provaCatById = new Map<string, string | undefined>();
  proveCatalog.forEach((p) => provaCatById.set(p.id, p.categoriaMerceologica));
  const packById = new Map<string, { categoriaMerceologica?: string; proveIds: string[] }>();
  pacchettiCatalog.forEach((pk) => packById.set(pk.id, pk));

  const groups = groupQuoteItemsByCategory(
    prev.proveSelezionate || [],
    prev.pacchettiSelezionati || [],
    (item) => provaCatById.get(item.provaId),
    (item) => packById.get(item.pacchettoId)?.categoriaMerceologica
  );

  const discount = clampDiscountPercent(prev.scontoPercentuale);
  let total = 0;

  for (const grp of groups) {
    const bucket = extraction.buckets.find((b) => b.key === grp.key);
    const grpHasForfait = bucket?.forfaitImporto !== undefined;
    const grpAllNonOptSelected =
      Boolean(bucket) &&
      (bucket!.nonOptionalProvaIds.length > 0
        ? bucket!.nonOptionalProvaIds.every((id) => selectedSet.has(id))
        : false);

    if (grpHasForfait && grpAllNonOptSelected) {
      total += bucket!.forfaitImporto!;
      // Aggiungi eventuali prove opzionali selezionate nella stessa categoria
      grp.prove.forEach((item) => {
        if (item.opzionale && selectedSet.has(item.provaId)) {
          total += item.prezzoApplicato * item.quantita;
        }
      });
      grp.pacchetti.forEach((item) => {
        if (!item.opzionale) return;
        const pack = packById.get(item.pacchettoId);
        if (pack && pack.proveIds.some((pid) => selectedSet.has(pid))) {
          total += item.prezzoApplicato * item.quantita;
        }
      });
    } else {
      let grpSum = 0;
      grp.prove.forEach((item) => {
        if (selectedSet.has(item.provaId)) {
          grpSum += item.prezzoApplicato * item.quantita;
        }
      });
      grp.pacchetti.forEach((item) => {
        const pack = packById.get(item.pacchettoId);
        if (pack && pack.proveIds.some((pid) => selectedSet.has(pid))) {
          grpSum += item.prezzoApplicato * item.quantita;
        }
      });
      if (discount > 0) {
        grpSum = grpSum * (1 - discount / 100);
      }
      total += grpSum;
    }
  }

  return round2(total);
}

/**
 * Sposta un elemento in un array dalla posizione `fromIndex` a `toIndex` in modo immutabile.
 * Restituisce una copia invariata se gli indici sono uguali o fuori dai limiti.
 */
export function moveArrayItem<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  const copy = [...items];
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= copy.length ||
    toIndex >= copy.length
  ) {
    return copy;
  }
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

/**
 * Riordina un sottoinsieme di elementi (es. le prove appartenenti a una specifica categoria/matrice)
 * all'interno dell'array completo, mantenendo invariate le posizioni degli elementi delle altre categorie.
 */
export function reorderSubsetInArray<T>(
  allItems: readonly T[],
  subsetPredicate: (item: T) => boolean,
  fromSubsetIndex: number,
  toSubsetIndex: number
): T[] {
  const matchingSlots: number[] = [];
  const subset: T[] = [];

  allItems.forEach((item, index) => {
    if (subsetPredicate(item)) {
      matchingSlots.push(index);
      subset.push(item);
    }
  });

  if (
    fromSubsetIndex === toSubsetIndex ||
    fromSubsetIndex < 0 ||
    toSubsetIndex < 0 ||
    fromSubsetIndex >= subset.length ||
    toSubsetIndex >= subset.length
  ) {
    return [...allItems];
  }

  const reorderedSubset = moveArrayItem(subset, fromSubsetIndex, toSubsetIndex);
  const result = [...allItems];
  matchingSlots.forEach((slotIdx, i) => {
    result[slotIdx] = reorderedSubset[i];
  });
  return result;
}

/**
 * Riordina i blocchi di categoria/matrice all'interno di un array di righe preventivo
 * secondo `orderedCategoryKeys`, preservando l'ordine interno delle righe in ciascuna categoria.
 */
export function reorderCategoryGroupsInArray<T extends QuotePriceableLine>(
  allItems: readonly T[],
  getCategory: (item: T) => string | undefined,
  orderedCategoryKeys: readonly string[]
): T[] {
  const buckets = new Map<string, T[]>();
  allItems.forEach((item) => {
    const key = resolveQuoteItemCategory(item.gruppo, getCategory(item));
    const list = buckets.get(key) || [];
    list.push(item);
    buckets.set(key, list);
  });

  const result: T[] = [];
  const usedKeys = new Set<string>();

  orderedCategoryKeys.forEach((key) => {
    const list = buckets.get(key);
    if (list && list.length > 0) {
      result.push(...list);
      usedKeys.add(key);
    }
  });

  buckets.forEach((list, key) => {
    if (!usedKeys.has(key)) {
      result.push(...list);
    }
  });

  return result;
}

/**
 * Risolve l'ordine effettivo degli ID delle prove di un pacchetto:
 * se è presente un ordine personalizzato (`customOrder`), mantiene solo gli ID ancora validi nel pacchetto
 * nell'ordine scelto e accoda eventuali nuove prove aggiunte successivamente al pacchetto master.
 */
export function resolveOrderedPackageProveIds(
  baseProveIds: readonly string[] | undefined | null,
  customOrder?: readonly string[] | null
): string[] {
  const base = Array.isArray(baseProveIds) ? baseProveIds : [];
  if (!Array.isArray(customOrder) || customOrder.length === 0) {
    return [...base];
  }

  const baseSet = new Set(base);
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const pid of customOrder) {
    if (baseSet.has(pid) && !seen.has(pid)) {
      ordered.push(pid);
      seen.add(pid);
    }
  }

  for (const pid of base) {
    if (!seen.has(pid)) {
      ordered.push(pid);
      seen.add(pid);
    }
  }

  return ordered;
}
