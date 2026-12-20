import { Client, Preventivo } from '../types';

/**
 * Verifica se un'anagrafica cliente rappresenta un intermediario professionale
 * (Amministratore di Condominio, Commercialista, Libero Professionista o Studio Tecnico).
 */
export function isIntermediaryClientType(
  client?: Pick<Client, 'tipologiaCliente'> | null
): boolean {
  if (!client?.tipologiaCliente) return false;
  return (
    client.tipologiaCliente === 'Libero Professionista / Studio Tecnico' ||
    client.tipologiaCliente === 'Amministratore di Condominio / Commercialista'
  );
}

/**
 * Verifica se un preventivo è pertinente al contesto di Accettazione corrente
 * (supportando preventivi diretti, preventivi con Cliente Finale = Condominio,
 * preventivi quadro per conto terzi/condomini e collegamento Studio/Amministratore in Anagrafica).
 */
export function doesPreventivoMatchAcceptanceContext(params: {
  preventivo: Preventivo;
  destinatarioFatturaId?: string;
  intestatarioId?: string;
  clients: Client[];
  includeThirdPartyQuotes?: boolean;
}): boolean {
  const {
    preventivo: p,
    destinatarioFatturaId,
    intestatarioId,
    clients,
    includeThirdPartyQuotes = false,
  } = params;

  if (includeThirdPartyQuotes) return true;
  if (!destinatarioFatturaId && !intestatarioId) return true;

  // 1. Corrispondenza diretta sull'intestatario del preventivo
  if (p.clienteId === destinatarioFatturaId || p.clienteId === intestatarioId) {
    return true;
  }

  // 2. Il Condominio / Cliente è indicato come Cliente Finale o Professionista nel preventivo
  if (
    p.clienteFinaleId &&
    (p.clienteFinaleId === destinatarioFatturaId || p.clienteFinaleId === intestatarioId)
  ) {
    return true;
  }
  if (
    p.professionistaId &&
    (p.professionistaId === destinatarioFatturaId || p.professionistaId === intestatarioId)
  ) {
    return true;
  }

  // 3. Preventivo quadro / per conto terzi (es. Amministratore per più condomini da specificare all'accettazione)
  if (p.isPreventivoPerContoTerzi && !p.clienteFinaleId) {
    return true;
  }

  // 4. Il Condominio / Cliente selezionato ha in Anagrafica questo Amministratore / Commercialista come Studio di riferimento
  const billClient = destinatarioFatturaId ? clients.find((c) => c.id === destinatarioFatturaId) : undefined;
  const rdpClient = intestatarioId ? clients.find((c) => c.id === intestatarioId) : undefined;
  const linkedStudioIds = [billClient?.studioIntermediarioId, rdpClient?.studioIntermediarioId].filter(
    (id): id is string => Boolean(id)
  );
  if (linkedStudioIds.some((studioId) => p.clienteId === studioId || p.professionistaId === studioId)) {
    return true;
  }

  // 5. Qualsiasi preventivo intestato a un Amministratore di Condominio / Commercialista / Studio
  // che NON sia vincolato a un diverso clienteFinaleId specifico è sempre richiamabile direttamente
  // (senza dover spuntare filtri aggiuntivi) quando si accetta il campione di un Condominio/Cliente.
  if (p.fatturazioneACaricoClienteFinale && !p.clienteFinaleId) {
    return true;
  }
  const quoteOwner = clients.find((c) => c.id === p.clienteId);
  if (isIntermediaryClientType(quoteOwner) && !p.clienteFinaleId) {
    return true;
  }

  return false;
}

/**
 * Determina come impostare "Il Cliente (Colui che paga)" e "Destinatario finale RdP"
 * quando in Accettazione viene selezionato un preventivo.
 */
export function resolveClientsWhenSelectingPreventivo(params: {
  preventivo: Preventivo;
  currentDestinatarioFatturaId?: string;
  currentIntestatarioId?: string;
  currentCopiaFattura?: boolean;
  preserveCurrentPayerIfThirdParty?: boolean;
  clients: Client[];
}): {
  billClientId: string;
  rdpClientId: string;
  copiaFattura: boolean;
  needsFinalClientSelection: boolean;
} {
  const {
    preventivo,
    currentDestinatarioFatturaId = '',
    currentIntestatarioId = '',
    currentCopiaFattura = true,
    preserveCurrentPayerIfThirdParty = false,
    clients,
  } = params;

  const quoteOwner = clients.find((c) => c.id === preventivo.clienteId);
  const isThirdPartyQuote =
    Boolean(preventivo.isPreventivoPerContoTerzi) ||
    Boolean(preventivo.fatturazioneACaricoClienteFinale) ||
    isIntermediaryClientType(quoteOwner);

  // Caso 1: Preventivo per conto terzi con Condominio / Cliente Finale già specificato e fatturazione a suo carico
  if (preventivo.clienteFinaleId && preventivo.fatturazioneACaricoClienteFinale) {
    return {
      billClientId: preventivo.clienteFinaleId,
      rdpClientId: preventivo.clienteFinaleId,
      copiaFattura: true,
      needsFinalClientSelection: false,
    };
  }

  // Caso 2: Preventivo quadro / per conto terzi (o intestato a Studio/Amministratore) senza Condominio fisso nel preventivo
  const hasDistinctCurrentPayer =
    Boolean(currentDestinatarioFatturaId) &&
    currentDestinatarioFatturaId !== '__LAB_INTERNO__' &&
    currentDestinatarioFatturaId !== preventivo.clienteId;

  if (
    (preventivo.isPreventivoPerContoTerzi ||
      preventivo.fatturazioneACaricoClienteFinale ||
      isIntermediaryClientType(quoteOwner) ||
      preserveCurrentPayerIfThirdParty) &&
    !preventivo.clienteFinaleId
  ) {
    if (hasDistinctCurrentPayer) {
      const nextRdp = currentCopiaFattura
        ? currentDestinatarioFatturaId
        : currentIntestatarioId || currentDestinatarioFatturaId;
      return {
        billClientId: currentDestinatarioFatturaId,
        rdpClientId: nextRdp,
        copiaFattura: currentDestinatarioFatturaId === nextRdp,
        needsFinalClientSelection: false,
      };
    }
    // Nessun condominio diverso ancora selezionato: mantiene temporaneamente ma segnala di scegliere il Condominio/Cliente pagatore
    return {
      billClientId: preventivo.clienteId,
      rdpClientId: preventivo.clienteId,
      copiaFattura: true,
      needsFinalClientSelection: Boolean(
        preventivo.isPreventivoPerContoTerzi ||
          preventivo.fatturazioneACaricoClienteFinale ||
          isIntermediaryClientType(quoteOwner)
      ),
    };
  }

  // Caso 3: L'operatore ha spuntato "Richiama anche preventivi di Amministratori/Studi" avendo già scelto il Condominio
  if (preserveCurrentPayerIfThirdParty && isThirdPartyQuote && hasDistinctCurrentPayer) {
    const nextRdp = currentCopiaFattura
      ? currentDestinatarioFatturaId
      : currentIntestatarioId || currentDestinatarioFatturaId;
    return {
      billClientId: currentDestinatarioFatturaId,
      rdpClientId: nextRdp,
      copiaFattura: currentDestinatarioFatturaId === nextRdp,
      needsFinalClientSelection: false,
    };
  }

  // Caso 4 (Standard retrocompatibile): paga l'intestatario del preventivo; RdP al clienteFinaleId se presente
  const billClientId = preventivo.clienteId;
  const rdpClientId = preventivo.clienteFinaleId || preventivo.clienteId;
  return {
    billClientId,
    rdpClientId,
    copiaFattura: billClientId === rdpClientId,
    needsFinalClientSelection: false,
  };
}

/**
 * Stabilisce se, cambiando "Il Cliente (Colui che paga)" in Accettazione,
 * il preventivo attualmente selezionato deve essere MANTENUTO (anziché azzerato),
 * ad esempio perché è un preventivo emesso all'Amministratore di Condominio / Commercialista.
 */
export function shouldKeepSelectedPreventivoOnPayerChange(params: {
  currentPreventivo?: Preventivo | null;
  newPayerId: string;
  clients: Client[];
  includeThirdPartyQuotes?: boolean;
}): boolean {
  const { currentPreventivo, newPayerId, clients, includeThirdPartyQuotes = false } = params;
  if (!currentPreventivo || !newPayerId) return false;

  if (includeThirdPartyQuotes) return true;
  if (currentPreventivo.clienteId === newPayerId) return true;
  if (currentPreventivo.clienteFinaleId === newPayerId) return true;
  if (currentPreventivo.isPreventivoPerContoTerzi) return true;
  if (currentPreventivo.fatturazioneACaricoClienteFinale) return true;

  const newPayer = clients.find((c) => c.id === newPayerId);
  if (
    newPayer?.studioIntermediarioId &&
    (newPayer.studioIntermediarioId === currentPreventivo.clienteId ||
      newPayer.studioIntermediarioId === currentPreventivo.professionistaId)
  ) {
    return true;
  }

  const quoteOwner = clients.find((c) => c.id === currentPreventivo.clienteId);
  if (isIntermediaryClientType(quoteOwner)) {
    return true;
  }

  return false;
}

/**
 * Compone la nota contabile per la Pratica di Fatturazione: se la fattura è intestata
 * al Condominio / Cliente finale ma il preventivo era intestato all'Amministratore / Commercialista,
 * aggiunge un riferimento chiaro all'offerta e allo studio richiedente.
 */
export function buildBillingPracticeReferenceNote(params: {
  baseNote?: string;
  preventivo?: Preventivo | null;
  billClientId: string;
  clients: Client[];
}): string {
  const { baseNote = '', preventivo, billClientId, clients } = params;
  const cleanBase = baseNote.trim();
  if (!preventivo || !preventivo.clienteId || preventivo.clienteId === billClientId) {
    return cleanBase;
  }

  const quoteHolder = clients.find((c) => c.id === preventivo.clienteId);
  const holderName = quoteHolder?.denominazione || preventivo.nomeProfessionista || '';
  if (!holderName) return cleanBase;

  const tag = `[Rif. Offerta ${preventivo.codice} intestata a: ${holderName}]`;
  if (cleanBase.includes(preventivo.codice) && cleanBase.includes(holderName)) {
    return cleanBase;
  }
  return [cleanBase, tag].filter(Boolean).join(' — ');
}
