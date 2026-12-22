import { Prova, Pacchetto, Preventivo, AccettazioneCampione, LimiteRiferimento } from '../types';

export interface DuplicateProvaGroup {
  signature: string;
  winner: Prova;
  mergedWinner: Prova;
  duplicatesToRemove: Prova[];
}

export interface DuplicateProveAnalysis {
  duplicateGroups: DuplicateProvaGroup[];
  totalDuplicatesToRemove: number;
  idRemap: Record<string, string>;
}

export interface DeduplicateProveResult {
  removedCount: number;
  groupsCount: number;
  remappedPacchettiCount: number;
  remappedPreventiviCount: number;
  remappedAccettazioniCount: number;
}

export function normalizeProvaSignatureText(value?: string | null): string {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Firma univoca di una prova basata su Nome + Metodo Analitico + Categoria Merceologica/Matrice.
 * Due prove con lo stesso nome e metodo ma in categorie/matrici diverse hanno firme DIVERSE
 * e non vengono mai considerate duplicati.
 */
export function getProvaExactSignature(
  p: Pick<Prova, 'nome' | 'metodoAnalitico' | 'categoriaMerceologica'>
): string {
  return [
    normalizeProvaSignatureText(p.nome),
    normalizeProvaSignatureText(p.metodoAnalitico),
    normalizeProvaSignatureText(p.categoriaMerceologica)
  ].join('|||');
}

/**
 * Valuta la ricchezza tecnica/commerciale di una scheda prova per scegliere il record migliore
 * da mantenere in caso di veri duplicati nella stessa categoria.
 */
export function scoreProvaCompleteness(p: Prova): number {
  let score = 0;
  if (p.accreditataAccredia) score += 20;
  if ((Number(p.prezzoListino) || 0) > 0) score += 15;
  if (Array.isArray(p.limitiRiferimento) && p.limitiRiferimento.length > 0) score += 15;
  if (Array.isArray(p.puntiIncertezza) && p.puntiIncertezza.length > 0) score += 15;
  if (p.tipoMetodoCalcolo || (p.formulaCalcolo && p.formulaCalcolo.trim())) score += 15;
  if (p.unitaMisura && p.unitaMisura.trim()) score += 10;
  if (p.limiteQuantificazione && p.limiteQuantificazione.trim()) score += 10;
  if (p.descrizione && p.descrizione.trim()) score += 5;
  if (Array.isArray(p.puntiRipetibilita) && p.puntiRipetibilita.length > 0) score += 5;
  return score;
}

function mergeLimitiRiferimento(groups: readonly Prova[]): LimiteRiferimento[] {
  const seen = new Set<string>();
  const merged: LimiteRiferimento[] = [];
  for (const p of groups) {
    for (const lim of p.limitiRiferimento || []) {
      const key = [
        normalizeProvaSignatureText(lim.valore),
        normalizeProvaSignatureText(lim.unitaMisura),
        normalizeProvaSignatureText(lim.norma)
      ].join('|');
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(lim);
      }
    }
  }
  return merged;
}

export function mergeDuplicateProveGroup(
  group: readonly Prova[],
  preferredIds?: ReadonlySet<string>
): { winner: Prova; mergedWinner: Prova; duplicatesToRemove: Prova[] } {
  const ranked = [...group].sort((a, b) => {
    const scoreDiff = scoreProvaCompleteness(b) - scoreProvaCompleteness(a);
    if (scoreDiff !== 0) return scoreDiff;
    const prefA = preferredIds?.has(a.id) ? 1 : 0;
    const prefB = preferredIds?.has(b.id) ? 1 : 0;
    return prefB - prefA;
  });

  const winner = ranked[0];
  const others = ranked.slice(1);

  const merged: Prova = { ...winner };
  for (const dup of others) {
    if (!(Number(merged.prezzoListino) > 0) && (Number(dup.prezzoListino) || 0) > 0) {
      merged.prezzoListino = dup.prezzoListino;
    }
    if (!merged.accreditataAccredia && dup.accreditataAccredia) {
      merged.accreditataAccredia = true;
    }
    if (!merged.descrizione && dup.descrizione) {
      merged.descrizione = dup.descrizione;
    }
    if (!merged.unitaMisura && dup.unitaMisura) {
      merged.unitaMisura = dup.unitaMisura;
    }
    if (!merged.limiteQuantificazione && dup.limiteQuantificazione) {
      merged.limiteQuantificazione = dup.limiteQuantificazione;
    }
    if (!merged.tecnicoEsecutore && dup.tecnicoEsecutore) {
      merged.tecnicoEsecutore = dup.tecnicoEsecutore;
    }
    if ((!merged.puntiIncertezza || merged.puntiIncertezza.length === 0) && dup.puntiIncertezza?.length) {
      merged.puntiIncertezza = dup.puntiIncertezza;
    }
    if ((!merged.puntiRipetibilita || merged.puntiRipetibilita.length === 0) && dup.puntiRipetibilita?.length) {
      merged.puntiRipetibilita = dup.puntiRipetibilita;
    }
    if (!merged.tipoMetodoCalcolo && dup.tipoMetodoCalcolo) {
      merged.tipoMetodoCalcolo = dup.tipoMetodoCalcolo;
    }
    if (!merged.formulaCalcolo && dup.formulaCalcolo) {
      merged.formulaCalcolo = dup.formulaCalcolo;
    }
    if ((!merged.variabiliCalcolo || merged.variabiliCalcolo.length === 0) && dup.variabiliCalcolo?.length) {
      merged.variabiliCalcolo = dup.variabiliCalcolo;
    }
    if (!merged.opzioniMicrobiologia && dup.opzioniMicrobiologia) {
      merged.opzioniMicrobiologia = dup.opzioniMicrobiologia;
    }
    if ((!merged.standardAcidiGrassi || merged.standardAcidiGrassi.length === 0) && dup.standardAcidiGrassi?.length) {
      merged.standardAcidiGrassi = dup.standardAcidiGrassi;
    }
    if (!merged.opzioniReportAcidiGrassi && dup.opzioniReportAcidiGrassi) {
      merged.opzioniReportAcidiGrassi = dup.opzioniReportAcidiGrassi;
    }
    if (!merged.eseguitaAllEsterno && dup.eseguitaAllEsterno) {
      merged.eseguitaAllEsterno = dup.eseguitaAllEsterno;
      merged.laboratorioEsternoNome = merged.laboratorioEsternoNome || dup.laboratorioEsternoNome;
      merged.costoEsterno = merged.costoEsterno ?? dup.costoEsterno;
    }
  }

  const mergedLimiti = mergeLimitiRiferimento([winner, ...others]);
  if (mergedLimiti.length > 0) {
    merged.limitiRiferimento = mergedLimiti;
  }

  return {
    winner,
    mergedWinner: merged,
    duplicatesToRemove: others
  };
}

/**
 * Individua tutti i gruppi di prove realmente duplicate (stesso Nome + stesso Metodo + stessa Categoria).
 */
export function analyzeExactDuplicateProve(
  prove: readonly Prova[],
  referencedIds?: ReadonlySet<string>
): DuplicateProveAnalysis {
  const bySignature = new Map<string, Prova[]>();
  for (const p of prove) {
    const sig = getProvaExactSignature(p);
    const list = bySignature.get(sig) || [];
    list.push(p);
    bySignature.set(sig, list);
  }

  const duplicateGroups: DuplicateProvaGroup[] = [];
  const idRemap: Record<string, string> = {};
  let totalDuplicatesToRemove = 0;

  for (const [signature, group] of bySignature.entries()) {
    if (group.length > 1) {
      const { winner, mergedWinner, duplicatesToRemove } = mergeDuplicateProveGroup(group, referencedIds);
      duplicateGroups.push({
        signature,
        winner,
        mergedWinner,
        duplicatesToRemove
      });
      for (const dup of duplicatesToRemove) {
        idRemap[dup.id] = winner.id;
        totalDuplicatesToRemove += 1;
      }
    }
  }

  return {
    duplicateGroups,
    totalDuplicatesToRemove,
    idRemap
  };
}

function remapAndDedupeIds(ids: readonly string[], idRemap: Record<string, string>): { next: string[]; changed: boolean } {
  let changed = false;
  const seen = new Set<string>();
  const next: string[] = [];

  for (const rawId of ids) {
    const mapped = idRemap[rawId] || rawId;
    if (mapped !== rawId) changed = true;
    if (!seen.has(mapped)) {
      seen.add(mapped);
      next.push(mapped);
    } else {
      changed = true;
    }
  }

  return { next, changed };
}

/**
 * Aggiorna in sicurezza tutti i riferimenti alle prove duplicate rimosse in Pacchetti, Preventivi e Accettazioni.
 */
export function applyProveIdRemapToRelations(params: {
  idRemap: Record<string, string>;
  pacchetti: readonly Pacchetto[];
  preventivi: readonly Preventivo[];
  accettazioni: readonly AccettazioneCampione[];
}): {
  updatedPacchetti: Pacchetto[];
  changedPacchetti: Pacchetto[];
  updatedPreventivi: Preventivo[];
  changedPreventivi: Preventivo[];
  updatedAccettazioni: AccettazioneCampione[];
  changedAccettazioni: AccettazioneCampione[];
} {
  const { idRemap, pacchetti, preventivi, accettazioni } = params;
  const hasRemaps = Object.keys(idRemap).length > 0;
  if (!hasRemaps) {
    return {
      updatedPacchetti: [...pacchetti],
      changedPacchetti: [],
      updatedPreventivi: [...preventivi],
      changedPreventivi: [],
      updatedAccettazioni: [...accettazioni],
      changedAccettazioni: []
    };
  }

  // 1. Pacchetti
  const changedPacchetti: Pacchetto[] = [];
  const updatedPacchetti = pacchetti.map((pack) => {
    const { next, changed } = remapAndDedupeIds(pack.proveIds || [], idRemap);
    if (!changed) return pack;
    const updated: Pacchetto = { ...pack, proveIds: next };
    changedPacchetti.push(updated);
    return updated;
  });

  // 2. Preventivi
  const changedPreventivi: Preventivo[] = [];
  const updatedPreventivi = preventivi.map((prev) => {
    let changed = false;

    const mergedProveMap = new Map<string, Preventivo['proveSelezionate'][number]>();
    const nextProve: Preventivo['proveSelezionate'] = [];
    for (const item of prev.proveSelezionate || []) {
      const mappedId = idRemap[item.provaId] || item.provaId;
      if (mappedId !== item.provaId) changed = true;
      const dedupeKey = `${mappedId}|||${normalizeProvaSignatureText(item.gruppo)}|||${Boolean(item.opzionale)}`;
      const existing = mergedProveMap.get(dedupeKey);
      if (existing) {
        existing.quantita = (existing.quantita || 0) + (item.quantita || 0);
        changed = true;
      } else {
        const clone = mappedId !== item.provaId ? { ...item, provaId: mappedId } : { ...item };
        mergedProveMap.set(dedupeKey, clone);
        nextProve.push(clone);
      }
    }

    const nextPacks = (prev.pacchettiSelezionati || []).map((pk) => {
      if (!pk.proveIdsOrdinati || pk.proveIdsOrdinati.length === 0) return pk;
      const res = remapAndDedupeIds(pk.proveIdsOrdinati, idRemap);
      if (!res.changed) return pk;
      changed = true;
      return { ...pk, proveIdsOrdinati: res.next };
    });

    if (!changed) return prev;
    const updated: Preventivo = {
      ...prev,
      proveSelezionate: nextProve,
      pacchettiSelezionati: nextPacks
    };
    changedPreventivi.push(updated);
    return updated;
  });

  // 3. Accettazioni
  const changedAccettazioni: AccettazioneCampione[] = [];
  const updatedAccettazioni = accettazioni.map((acc) => {
    let changed = false;

    let nextSelectedFromQuote = acc.proveSelezionateDaPreventivo;
    if (Array.isArray(acc.proveSelezionateDaPreventivo) && acc.proveSelezionateDaPreventivo.length > 0) {
      const res = remapAndDedupeIds(acc.proveSelezionateDaPreventivo, idRemap);
      if (res.changed) {
        changed = true;
        nextSelectedFromQuote = res.next;
      }
    }

    let nextRisultati = acc.risultatiAnalisi;
    if (Array.isArray(acc.risultatiAnalisi) && acc.risultatiAnalisi.length > 0) {
      let resChanged = false;
      const mappedRes = acc.risultatiAnalisi.map((r) => {
        const mappedId = idRemap[r.provaId] || r.provaId;
        if (mappedId !== r.provaId) {
          resChanged = true;
          return { ...r, provaId: mappedId };
        }
        return r;
      });
      if (resChanged) {
        changed = true;
        nextRisultati = mappedRes;
      }
    }

    if (!changed) return acc;
    const updated: AccettazioneCampione = {
      ...acc,
      proveSelezionateDaPreventivo: nextSelectedFromQuote,
      risultatiAnalisi: nextRisultati
    };
    changedAccettazioni.push(updated);
    return updated;
  });

  return {
    updatedPacchetti,
    changedPacchetti,
    updatedPreventivi,
    changedPreventivi,
    updatedAccettazioni,
    changedAccettazioni
  };
}

/**
 * Nasconde eventuali duplicati identici (stesso Nome + Metodo + stessa Categoria) nei selettori UI
 * di Pacchetti e Preventivi, mantenendo sempre le prove appartenenti a categorie/matrici diverse
 * e dando priorità agli ID eventualmente già selezionati.
 */
export function deduplicateProveForSelection(
  prove: readonly Prova[],
  selectedIds?: readonly string[]
): Prova[] {
  const selectedSet = new Set(selectedIds || []);
  const bySignature = new Map<string, Prova[]>();
  const signatureOrder: string[] = [];

  for (const p of prove) {
    const sig = getProvaExactSignature(p);
    if (!bySignature.has(sig)) {
      bySignature.set(sig, []);
      signatureOrder.push(sig);
    }
    bySignature.get(sig)!.push(p);
  }

  const result: Prova[] = [];
  for (const sig of signatureOrder) {
    const group = bySignature.get(sig)!;
    if (group.length === 1) {
      result.push(group[0]);
      continue;
    }
    const selectedInGroup = group.filter((p) => selectedSet.has(p.id));
    if (selectedInGroup.length > 0) {
      // Mantiene gli ID già selezionati (di norma 1) per non far sparire spunte esistenti
      result.push(...selectedInGroup);
    } else {
      const { winner } = mergeDuplicateProveGroup(group);
      result.push(winner);
    }
  }

  return result;
}
