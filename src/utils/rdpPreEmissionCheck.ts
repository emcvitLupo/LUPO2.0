import { AccettazioneCampione, Prova, Strumento } from '../types';
import { getTaraturaStatus } from '../components/StrumentazioneSection';
import { isRdpApprovedForEmission } from './rdpComplianceDt09';

export interface RdpPreEmissionCheckItem {
  id: string;
  label: string;
  severity: 'ok' | 'warning' | 'error';
  detail: string;
  isoRef: string;
}

export interface RdpPreEmissionReport {
  items: RdpPreEmissionCheckItem[];
  errorCount: number;
  warningCount: number;
  okCount: number;
  isReadyForEmission: boolean;
}

const cleanDateOnly = (d?: string): string => {
  if (!d) return '';
  return d.trim().split('T')[0];
};

/**
 * Valuta la conformità pre-emissione di un Rapporto di Prova (ISO/IEC 17025 §7.8, §6.4.4, §7.6).
 */
export function evaluateRdpPreEmissionChecklist(
  acc: AccettazioneCampione,
  allProve: Prova[],
  strumentiCatalogo: Strumento[] = []
): RdpPreEmissionReport {
  const items: RdpPreEmissionCheckItem[] = [];
  const risultati = acc.risultatiAnalisi || [];
  const proveMap = new Map(allProve.map(p => [p.id, p]));
  const strumentiMap = new Map(strumentiCatalogo.map(s => [s.id, s]));

  // 1. Completezza risultati analitici
  if (risultati.length === 0) {
    items.push({
      id: 'risultati',
      label: 'Risultati Analitici',
      severity: 'error',
      detail: 'Nessuna prova analitica associata al campione.',
      isoRef: 'ISO 17025 §7.8.2'
    });
  } else {
    const missingResults = risultati.filter(r => !r.valoreRilevato || !String(r.valoreRilevato).trim());
    if (missingResults.length > 0) {
      const names = missingResults
        .slice(0, 3)
        .map(r => proveMap.get(r.provaId)?.nome || r.provaId)
        .join(', ');
      items.push({
        id: 'risultati',
        label: 'Completezza Risultati',
        severity: 'error',
        detail: `${missingResults.length} ${missingResults.length === 1 ? 'prova senza risultato' : 'prove senza risultato'}: ${names}${missingResults.length > 3 ? '…' : ''}`,
        isoRef: 'ISO 17025 §7.8.2'
      });
    } else {
      items.push({
        id: 'risultati',
        label: 'Completezza Risultati',
        severity: 'ok',
        detail: `Tutte le ${risultati.length} prove hanno un risultato compilato.`,
        isoRef: 'ISO 17025 §7.8.2'
      });
    }
  }

  // 2. Coerenza cronologica delle date (Accettazione <= Inizio Prova <= Termine Prova)
  const dAcc = cleanDateOnly(acc.dataAccettazione);
  const dInizio = cleanDateOnly(acc.dataInizioProva);
  const dTermine = cleanDateOnly(acc.dataTermineProva);
  const dateIssues: string[] = [];

  if (!dInizio || !dTermine) {
    dateIssues.push(
      !dInizio && !dTermine
        ? 'Data inizio e data termine prova non impostate'
        : !dInizio
          ? 'Data inizio prova mancante'
          : 'Data termine prova mancante'
    );
  }
  if (dAcc && dInizio && dInizio < dAcc) {
    dateIssues.push(`Data inizio prova (${dInizio}) precedente all'accettazione (${dAcc})`);
  }
  if (dInizio && dTermine && dTermine < dInizio) {
    dateIssues.push(`Data termine prova (${dTermine}) precedente alla data inizio (${dInizio})`);
  }
  if (dAcc && dTermine && dTermine < dAcc) {
    dateIssues.push(`Data termine prova (${dTermine}) precedente all'accettazione (${dAcc})`);
  }

  if (dateIssues.length > 0) {
    const isChronologicalInversion =
      (dAcc && dInizio && dInizio < dAcc) ||
      (dInizio && dTermine && dTermine < dInizio) ||
      (dAcc && dTermine && dTermine < dAcc);
    items.push({
      id: 'date',
      label: 'Coerenza Cronologica Date',
      severity: isChronologicalInversion ? 'error' : 'warning',
      detail: dateIssues.join(' · '),
      isoRef: 'ISO 17025 §7.8.2.1'
    });
  } else {
    items.push({
      id: 'date',
      label: 'Coerenza Cronologica Date',
      severity: 'ok',
      detail: `Accettazione ${dAcc} → Inizio ${dInizio} → Termine ${dTermine}.`,
      isoRef: 'ISO 17025 §7.8.2.1'
    });
  }

  // 3. Firmatari ufficiali (Responsabile di Reparto + Responsabile Tecnico — obbligatorio per DT-09-DL §7.8.1)
  const hasReparto = Boolean((acc.firmatarioReparto1 || '').trim() || (acc.firmatarioReparto2 || '').trim());
  const hasTecnico = Boolean((acc.firmatarioTecnico || '').trim());
  if (!hasTecnico) {
    items.push({
      id: 'firme',
      label: 'Firmatari Autorizzati RdP',
      severity: 'error',
      detail: `Responsabile Tecnico autorizzato mancante${!hasReparto ? ' (manca anche il Responsabile di Reparto)' : ''}. Obbligatorio per ACCREDIA DT-09-DL.`,
      isoRef: 'ISO 17025 §7.8.2.1(o) / DT-09-DL'
    });
  } else if (!hasReparto) {
    items.push({
      id: 'firme',
      label: 'Firmatari Autorizzati RdP',
      severity: 'warning',
      detail: `Firmatario di Reparto non indicato (Tecnico: ${acc.firmatarioTecnico}).`,
      isoRef: 'ISO 17025 §7.8.2.1(o)'
    });
  } else {
    items.push({
      id: 'firme',
      label: 'Firmatari Autorizzati RdP',
      severity: 'ok',
      detail: `Reparto: ${acc.firmatarioReparto1 || acc.firmatarioReparto2} · Tecnico: ${acc.firmatarioTecnico}.`,
      isoRef: 'ISO 17025 §7.8.2.1(o)'
    });
  }

  // 4. Tracciabilità Strumentazione & Reagenti / CRM nel Quaderno di Laboratorio + Controllo Incrociato Taratura alla Data Prova
  const expiredInstruments: string[] = [];
  const expiredMaterials: string[] = [];
  const registryExpiredInstruments: string[] = [];
  let totalInstrumentsLinked = 0;

  const formatItDate = (iso?: string) => {
    const c = cleanDateOnly(iso);
    if (/^\d{4}-\d{2}-\d{2}$/.test(c)) {
      const [y, m, d] = c.split('-');
      return `${d}/${m}/${y}`;
    }
    return c;
  };

  const sampleTestRefDate = cleanDateOnly(acc.dataTermineProva) || cleanDateOnly(acc.dataInizioProva);

  risultati.forEach(r => {
    const q = r.quadernoCalcolo;
    if (!q) return;
    const rowTestDate = cleanDateOnly(r.dataAnalisi) || sampleTestRefDate;
    (q.strumentazioneUsata || []).forEach(su => {
      totalInstrumentsLinked++;
      const liveStr = su.strumentoId ? strumentiMap.get(su.strumentoId) : undefined;
      const effScad = cleanDateOnly(liveStr?.prossimaTaratura || su.prossimaTaratura);
      const status = getTaraturaStatus(effScad);
      const expiredAtTestDate = Boolean(effScad && rowTestDate && effScad < rowTestDate);
      if (status.stato === 'scaduta' || expiredAtTestDate || liveStr?.attivo === false) {
        const reason =
          liveStr?.attivo === false
            ? 'Fuori servizio'
            : expiredAtTestDate
              ? `Scaduto alla data prova ${formatItDate(rowTestDate)} (Scad: ${formatItDate(effScad)})`
              : `Scad: ${formatItDate(effScad)}`;
        expiredInstruments.push(
          `${su.strumentoCodice ? su.strumentoCodice + ' ' : ''}${su.strumentoNome} (${reason})`
        );
      }
    });

    // Cross-check su eventuale strumento citato testualmente in noteStrumento (es. codice o nome)
    if (q.noteStrumento && strumentiCatalogo.length > 0) {
      const noteLower = q.noteStrumento.toLowerCase();
      strumentiCatalogo.forEach(str => {
        const matchCode = str.codice && noteLower.includes(str.codice.toLowerCase());
        const matchName = str.nome && str.nome.length >= 4 && noteLower.includes(str.nome.toLowerCase());
        if (!matchCode && !matchName) return;
        totalInstrumentsLinked++;
        const effScad = cleanDateOnly(str.prossimaTaratura);
        const status = getTaraturaStatus(effScad);
        const expiredAtTestDate = Boolean(effScad && rowTestDate && effScad < rowTestDate);
        if (status.stato === 'scaduta' || expiredAtTestDate || str.attivo === false) {
          expiredInstruments.push(
            `${str.codice ? str.codice + ' ' : ''}${str.nome} (${str.attivo === false ? 'Fuori servizio' : `Scad: ${formatItDate(effScad)}`})`
          );
        }
      });
    }

    (q.materialiRiferimento || []).forEach(m => {
      if (m.scadenza && getTaraturaStatus(m.scadenza).stato === 'scaduta') {
        expiredMaterials.push(`${m.nome || 'Reagente'} (Scad: ${formatItDate(m.scadenza)})`);
      }
    });
    (q.materialiCertificati || []).forEach(c => {
      if (c.scadenza && getTaraturaStatus(c.scadenza).stato === 'scaduta') {
        expiredMaterials.push(`${c.nome || 'CRM'} (Scad: ${formatItDate(c.scadenza)})`);
      }
    });
  });

  // Controllo trasversale sul registro Strumentazione attivo (se presenti strumenti con taratura scaduta)
  if (strumentiCatalogo.length > 0) {
    strumentiCatalogo
      .filter(s => s.attivo !== false && s.prossimaTaratura)
      .forEach(s => {
        const effScad = cleanDateOnly(s.prossimaTaratura);
        const status = getTaraturaStatus(effScad);
        const expiredAtTestDate = Boolean(effScad && sampleTestRefDate && effScad < sampleTestRefDate);
        if (status.stato === 'scaduta' || expiredAtTestDate) {
          registryExpiredInstruments.push(`${s.codice ? s.codice + ' ' : ''}${s.nome} (Scad: ${formatItDate(effScad)})`);
        }
      });
  }

  if (expiredInstruments.length > 0 || expiredMaterials.length > 0) {
    const uniqueErrs = Array.from(new Set([...expiredInstruments, ...expiredMaterials]));
    items.push({
      id: 'strumenti_reagenti',
      label: 'Taratura Strumenti & Scadenze QC',
      severity: 'error',
      detail: `Rilevati elementi scaduti/fuori servizio collegati alle prove: ${uniqueErrs.slice(0, 3).join(', ')}${uniqueErrs.length > 3 ? '…' : ''}`,
      isoRef: 'ISO 17025 §6.4.4 / §6.6'
    });
  } else if (registryExpiredInstruments.length > 0) {
    const uniqueWarn = Array.from(new Set(registryExpiredInstruments));
    items.push({
      id: 'strumenti_reagenti',
      label: 'Taratura Strumenti & Scadenze QC',
      severity: 'warning',
      detail: `Attenzione: ${uniqueWarn.length} ${uniqueWarn.length === 1 ? 'strumento attivo ha taratura scaduta' : 'strumenti attivi hanno taratura scaduta'} in Strumentazione (${uniqueWarn.slice(0, 3).join(', ')}${uniqueWarn.length > 3 ? '…' : ''}). Verificare che non sia stato usato per questo campione.`,
      isoRef: 'ISO 17025 §6.4.4'
    });
  } else {
    items.push({
      id: 'strumenti_reagenti',
      label: 'Taratura Strumenti & Scadenze QC',
      severity: 'ok',
      detail:
        totalInstrumentsLinked > 0
          ? `Tutti i ${totalInstrumentsLinked} strumenti collegati risultano in corso di validità di taratura.`
          : 'Nessuno strumento o materiale con taratura/scadenza superata rilevato.',
      isoRef: 'ISO 17025 §6.4.4 / §6.6'
    });
  }

  // 5. Incertezza di Misura sulle Prove Accreditate ACCREDIA (quantificate > LOQ)
  const accreditedMissingUnc: string[] = [];
  let accreditedCount = 0;

  risultati.forEach(r => {
    const prova = proveMap.get(r.provaId);
    if (!prova?.accreditataAccredia) return;
    accreditedCount++;
    const valStr = String(r.valoreRilevato || '').trim();
    if (!valStr) return;
    const isBelowLoq =
      valStr.startsWith('<') ||
      valStr.startsWith('≤') ||
      valStr.startsWith('>') ||
      valStr.toLowerCase().includes('n.r') ||
      valStr.toLowerCase().includes('assent');
    const numericVal = parseFloat(valStr.replace(',', '.'));
    const incTrim = (r.incertezza || '').trim().toUpperCase();
    const hasUnc = Boolean(incTrim && incTrim !== 'N/D' && incTrim !== '-');
    if (!isBelowLoq && !isNaN(numericVal) && !hasUnc && (prova.puntiIncertezza?.length || 0) >= 2) {
      accreditedMissingUnc.push(prova.nome);
    }
  });

  if (accreditedCount > 0) {
    if (accreditedMissingUnc.length > 0) {
      items.push({
        id: 'incertezza',
        label: 'Incertezza Prove Accreditate ACCREDIA',
        severity: 'warning',
        detail: `Incertezza non indicata per ${accreditedMissingUnc.length} ${accreditedMissingUnc.length === 1 ? 'prova quantificata' : 'prove quantificate'}: ${accreditedMissingUnc.slice(0, 3).join(', ')}`,
        isoRef: 'ISO 17025 §7.6 / §7.8.3'
      });
    } else {
      items.push({
        id: 'incertezza',
        label: 'Incertezza Prove Accreditate ACCREDIA',
        severity: 'ok',
        detail: `Tutte le ${accreditedCount} prove accreditate quantificate riportano l'incertezza.`,
        isoRef: 'ISO 17025 §7.6 / §7.8.3'
      });
    }
  }

  // 6. Controllo Proporzionalità Diluizioni Microbiologiche (Funzione G² ISO 7218)
  const microNonProportional: string[] = [];
  let microCheckedCount = 0;

  risultati.forEach(r => {
    const mCalc = r.quadernoCalcolo?.microbiologiaData?.risultatoCalcolato;
    if (!mCalc?.testGDiluizioni?.applicabile) return;
    microCheckedCount++;
    if (!mCalc.testGDiluizioni.proporzionale) {
      const pName = proveMap.get(r.provaId)?.nome || r.provaId;
      microNonProportional.push(
        `${pName} (G² = ${Number(mCalc.testGDiluizioni.g2).toFixed(2)} > χ² = ${Number(mCalc.testGDiluizioni.chiQuadroCritico).toFixed(2)})`
      );
    }
  });

  if (microCheckedCount > 0) {
    if (microNonProportional.length > 0) {
      items.push({
        id: 'microbiologia_g2',
        label: 'Proporzionalità Diluizioni Microbiologiche (Funzione G²)',
        severity: 'warning',
        detail: `Diluizioni NON proporzionali rilevate per: ${microNonProportional.join('; ')}. Verificare i conteggi prima dell'emissione.`,
        isoRef: 'ISO 7218 / ISO 14461-2'
      });
    } else {
      items.push({
        id: 'microbiologia_g2',
        label: 'Proporzionalità Diluizioni Microbiologiche (Funzione G²)',
        severity: 'ok',
        detail: `Test di proporzionalità G² superato per tutte le ${microCheckedCount} ${microCheckedCount === 1 ? 'prova microbiologica' : 'prove microbiologiche'}.`,
        isoRef: 'ISO 7218 / ISO 14461-2'
      });
    }
  }

  // 7. Riesame Tecnico & Approvazione Formale all'Emissione (ACCREDIA DT-09-DL / ISO 17025 §7.8.1.1)
  if (acc.statoRevisione === 'In Bozza') {
    items.push({
      id: 'dt09_approvazione',
      label: 'Riesame & Approvazione (DT-09-DL)',
      severity: 'error',
      detail: `Revisione ${String(acc.revisioneCorrente || 1).padStart(2, '0')} in BOZZA: vietato emettere o inviare al cliente prima della verifica Diff e approvazione con PIN.`,
      isoRef: 'DT-09-DL §7.8.1.1'
    });
  } else if (isRdpApprovedForEmission(acc)) {
    const approver = acc.approvatoDa || acc.firmatarioTecnico || 'Responsabile Tecnico';
    const frozenDateIt = acc.dataEmissioneRdp ? formatItDate(acc.dataEmissioneRdp) : (acc.dataOraApprovazione || acc.dataRevisione || 'congelata');
    items.push({
      id: 'dt09_approvazione',
      label: 'Riesame & Approvazione (DT-09-DL)',
      severity: 'ok',
      detail: `Approvato da ${approver} (Emissione: ${frozenDateIt}${acc.hashIntegritaRdp ? ` · ${acc.hashIntegritaRdp}` : ''}).`,
      isoRef: 'DT-09-DL §7.8.1.1'
    });
  } else if (acc.statoEmissioneRdp === 'Riesaminato' && acc.riesaminatoDa) {
    items.push({
      id: 'dt09_approvazione',
      label: 'Riesame & Approvazione (DT-09-DL)',
      severity: 'error',
      detail: `Riesame tecnico completato da ${acc.riesaminatoDa}${acc.dataOraRiesame ? ` il ${acc.dataOraRiesame}` : ''}. In attesa di Approvazione con PIN del Responsabile Tecnico prima dell'emissione.`,
      isoRef: 'DT-09-DL §7.8.1.1'
    });
  } else {
    items.push({
      id: 'dt09_approvazione',
      label: 'Riesame & Approvazione (DT-09-DL)',
      severity: 'error',
      detail: 'Riesame tecnico e Approvazione formale con PIN non ancora eseguiti. Emissione e invio al cliente bloccati fino al completamento.',
      isoRef: 'DT-09-DL §7.8.1.1'
    });
  }

  const errorCount = items.filter(i => i.severity === 'error').length;
  const warningCount = items.filter(i => i.severity === 'warning').length;
  const okCount = items.filter(i => i.severity === 'ok').length;

  return {
    items,
    errorCount,
    warningCount,
    okCount,
    isReadyForEmission: errorCount === 0
  };
}
