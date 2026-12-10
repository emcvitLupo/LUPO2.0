import React, { useState, useMemo } from 'react';
import { Reagente, ReagenteRitirato, PreparazioneDiluizioneReagente } from '../types';
import {
  computeReagenteResidualValuation,
  computeMagazzinoValuationSummary,
  findDuplicateReagenteProgressivo,
  getNextUniqueReagenteProgressivo
} from '../utils/reagentarioValuation';
import { ReagenteDiluizionePanel, createEmptyDiluizione } from './ReagenteDiluizionePanel';
import { 
  Plus, Search, AlertTriangle, CheckCircle, Flame, ShieldAlert, Archive, 
  Trash2, Edit, Calendar, Info, RefreshCw, Layers, Check, X,
  Hash, Clock, Thermometer, Briefcase, FileCheck, Tag, Sparkles, Settings, Truck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ReagentarioSectionProps {
  reagenti: Reagente[];
  onAddReagente: (newReagente: Reagente) => void;
  onDeleteReagente: (id: string) => void;
  onUpdateReagente: (updatedReagente: Reagente) => void;
  reagentiRitirati: ReagenteRitirato[];
  setReagentiRitirati: React.Dispatch<React.SetStateAction<ReagenteRitirato[]>>;
}

export function ReagentarioSection({
  reagenti,
  onAddReagente,
  onDeleteReagente,
  onUpdateReagente,
  reagentiRitirati,
  setReagentiRitirati
}: ReagentarioSectionProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'sottoScorta' | 'scaduti' | 'crm'>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [reagDeletingId, setReagDeletingId] = useState<string | null>(null);

  // States per NUOVO / MODIFICA REAGENTE
  const [numeroProgressivo, setNumeroProgressivo] = useState<string>('');
  const [nome, setNome] = useState('');
  const [marca, setMarca] = useState('');
  const [fornitore, setFornitore] = useState('');
  const [lotto, setLotto] = useState('');
  const [dataAcquisto, setDataAcquisto] = useState('');
  const [dataApertura, setDataApertura] = useState('');
  const [dataScadenzaChiusa, setDataScadenzaChiusa] = useState('');
  const [dataScadenzaAperta, setDataScadenzaAperta] = useState('');
  const [dataUltimaRivalidazione, setDataUltimaRivalidazione] = useState('');
  const [dataNuovaScadenza, setDataNuovaScadenza] = useState('');
  const [condizioniConservazione, setCondizioniConservazione] = useState('');
  const [applicazione, setApplicazione] = useState('');
  const [certificato, setCertificato] = useState('');
  const [codiceMR, setCodiceMR] = useState('');
  const [isCRM, setIsCRM] = useState(false);
  const [quantita, setQuantita] = useState('');
  const [quantitaInizialeInput, setQuantitaInizialeInput] = useState('');
  const [unita, setUnita] = useState('ml');
  const [collocazione, setCollocazione] = useState('');
  const [soglia, setSoglia] = useState('');
  const [costo, setCosto] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [tipologia, setTipologia] = useState('Materiale di Consumo');
  const [customTipologia, setCustomTipologia] = useState('');
  const [filterTipologia, setFilterTipologia] = useState('Tutte');
  const [diluizione, setDiluizione] = useState<PreparazioneDiluizioneReagente>(() => createEmptyDiluizione());

  // LISTE CONFIGURABILI (con persistenza localStorage)
  // 1. Tipologie Reagenti
  const [tipologieList, setTipologieList] = useState<string[]>(() => {
    const saved = localStorage.getItem('tipologie_reagenti');
    if (saved) return JSON.parse(saved);
    return ['Materiale di Consumo', 'Materiale di Riferimento Certificato (CRM)', 'Reagente Chimico', 'Standard di Taratura', 'Soluzione Tampone', 'Vetreria'];
  });
  React.useEffect(() => {
    localStorage.setItem('tipologie_reagenti', JSON.stringify(tipologieList));
  }, [tipologieList]);

  // 2. Condizioni di Conservazione
  const [condizioniList, setCondizioniList] = useState<string[]>(() => {
    const saved = localStorage.getItem('condizioni_conservazione_reagenti');
    if (saved) return JSON.parse(saved);
    return [
      'Ambiente (15-25°C)',
      'Refrigerato (+2°C / +8°C)',
      'Congelatore (-20°C)',
      'Ultra-congelatore (-80°C)',
      'Al riparo dalla luce / Flacone ambrato',
      'In essiccatore / Atmosfera anidra',
      'Sotto cappa aspirante',
      'Armadio infiammabili / solventi',
      'Armadio acidi e basi'
    ];
  });
  React.useEffect(() => {
    localStorage.setItem('condizioni_conservazione_reagenti', JSON.stringify(condizioniList));
  }, [condizioniList]);

  // 3. Applicazione (Ambito di Utilizzo)
  const [applicazioniList, setApplicazioniList] = useState<string[]>(() => {
    const saved = localStorage.getItem('applicazioni_reagenti');
    if (saved) return JSON.parse(saved);
    return [
      'Analisi Acque Potabili e Minerali',
      'Analisi Acque Reflue e Fognarie',
      'Analisi Alimenti e Nutrizionale',
      'Analisi Rifiuti, Terre ed Emissioni',
      'Analisi Oli Vegetali e Grassi',
      'Cromatografia (HPLC / UPLC)',
      'Gascromatografia (GC / GC-MS)',
      'Spettrometria UV-Vis / ICP-OES',
      'Microbiologia e Colture',
      'Taratura e Controllo Qualità (QC)',
      'Uso Generale Chimico'
    ];
  });
  React.useEffect(() => {
    localStorage.setItem('applicazioni_reagenti', JSON.stringify(applicazioniList));
  }, [applicazioniList]);

  // 4. Certificato
  const [certificatiList, setCertificatiList] = useState<string[]>(() => {
    const saved = localStorage.getItem('certificati_reagenti');
    if (saved) return JSON.parse(saved);
    return [
      'Certificato di Analisi (CoA)',
      'Certificato di Taratura ISO 17025 / Accredia',
      'Certificato Materiale di Riferimento (ISO 17034)',
      'Scheda Dati di Sicurezza (SDS / Reach)',
      'Dichiarazione di Purezza del Produttore',
      'Non Previsto / Non Disponibile'
    ];
  });
  React.useEffect(() => {
    localStorage.setItem('certificati_reagenti', JSON.stringify(certificatiList));
  }, [certificatiList]);

  // 5. Fornitori Reagenti
  const [fornitoriList, setFornitoriList] = useState<string[]>(() => {
    const saved = localStorage.getItem('fornitori_reagenti');
    if (saved) return JSON.parse(saved);
    return [
      'Sigma-Aldrich / Merck',
      'Carlo Erba Reagents',
      'VWR / Avantor',
      'Thermo Fisher Scientific',
      'Biosolve Chimie',
      'CPAchem',
      'Panreac AppliChem',
      'LGC Standards',
      'Generico / Altro'
    ];
  });
  React.useEffect(() => {
    localStorage.setItem('fornitori_reagenti', JSON.stringify(fornitoriList));
  }, [fornitoriList]);

  // 6. Marche Produttori Reagenti
  const [marcheList, setMarcheList] = useState<string[]>(() => {
    const saved = localStorage.getItem('marche_reagenti');
    if (saved) return JSON.parse(saved);
    return [
      'Sigma-Aldrich',
      'Merck / Supelco',
      'Carlo Erba Reagents',
      'VWR / Avantor',
      'Thermo Fisher Scientific',
      'Honeywell / Fluka',
      'Biosolve',
      'CPAchem',
      'Panreac AppliChem',
      'LGC Standards',
      'Bio-Rad',
      'Oxoid',
      'Generico'
    ];
  });
  React.useEffect(() => {
    localStorage.setItem('marche_reagenti', JSON.stringify(marcheList));
  }, [marcheList]);

  // 7. Alloggiamenti / Scaffali Laboratorio
  const [collocazioniList, setCollocazioniList] = useState<string[]>(() => {
    const saved = localStorage.getItem('collocazioni_reagenti');
    if (saved) return JSON.parse(saved);
    return [
      'Armadio Acidi',
      'Armadio Basi',
      'Armadio Infiammabili / Solventi',
      'Armadio Reagenti Generali',
      'Frigorifero (+2°C / +8°C)',
      'Frigorifero Microbiologia',
      'Congelatore (-20°C)',
      'Scaffale Chimica',
      'Scaffale Microbiologia',
      'Scaffale Standard / CRM',
      'Essiccatore',
      'Sotto Cappa Aspirante'
    ];
  });
  React.useEffect(() => {
    localStorage.setItem('collocazioni_reagenti', JSON.stringify(collocazioniList));
  }, [collocazioniList]);

  // MODALE GESTIONE MENU A DISCESA
  const [activeDropdownManager, setActiveDropdownManager] = useState<'tipologia' | 'condizioni' | 'applicazione' | 'certificato' | 'fornitore' | 'marca' | 'collocazione' | null>(null);
  const [newDropdownItemName, setNewDropdownItemName] = useState('');
  const [editingDropdownIndex, setEditingDropdownIndex] = useState<number | null>(null);
  const [editingDropdownValue, setEditingDropdownValue] = useState('');

  // Editing state
  const [editingReagente, setEditingReagente] = useState<Reagente | null>(null);

  // Per il rabbocco o consumo rapido di un reagente esistente
  const [adjustQtyId, setAdjustQtyId] = useState<string | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('');

  // Selettore della vista: 'attivo' = Inventario Attivo, 'storico' = Storico Reagenti Ritirati
  const [currentView, setCurrentView] = useState<'attivo' | 'storico'>('attivo');

  // States per RITIRO REAGENTE
  const [retiringReagente, setRetiringReagente] = useState<Reagente | null>(null);
  const [retireQty, setRetireQty] = useState('');
  const [retireYear, setRetireYear] = useState(new Date().getFullYear().toString());
  const [retireMotivo, setRetireMotivo] = useState('Consumato');
  const [retireCosto, setRetireCosto] = useState('');

  // States per MODIFICA RECORD RITIRATO
  const [editingRetirato, setEditingRetirato] = useState<ReagenteRitirato | null>(null);
  const [editRetireQty, setEditRetireQty] = useState('');
  const [editRetireYear, setEditRetireYear] = useState('');
  const [editRetireMotivo, setEditRetireMotivo] = useState('Consumato');
  const [editRetireCosto, setEditRetireCosto] = useState('');

  const today = new Date();

  // Calcolo Numero Progressivo successivo univoco per il prossimo reagente
  const nextProgressivo = useMemo(() => getNextUniqueReagenteProgressivo(reagenti), [reagenti]);

  // Controllo live univocità numero progressivo #nnn (valido sia in Check-in sia in Modifica)
  const duplicateProgressivoReagente = useMemo(
    () => findDuplicateReagenteProgressivo(reagenti, numeroProgressivo, editingReagente?.id || null),
    [reagenti, numeroProgressivo, editingReagente?.id]
  );

  const formatProgCode = (n: number) => `#${String(n).padStart(3, '0')}`;

  // Calcolo degli ultimi 5 codici MR caricati per i CRM
  const crmRecentCodes = useMemo(() => {
    const codes: string[] = [];
    const sorted = [...reagenti].sort((a, b) => {
      const progA = a.numeroProgressivo || 0;
      const progB = b.numeroProgressivo || 0;
      if (progB !== progA) return progB - progA;
      return (b.id || '').localeCompare(a.id || '');
    });
    for (const r of sorted) {
      if (r.codiceMR && r.codiceMR.trim()) {
        const code = r.codiceMR.trim();
        if (!codes.includes(code)) {
          codes.push(code);
        }
      }
      if (codes.length >= 5) break;
    }
    return codes;
  }, [reagenti]);

  // Suggerimento automatico del prossimo codice MR (es. se l'ultimo era MR 005 -> MR 006)
  const suggestedNextMR = useMemo(() => {
    let maxNum = 0;
    for (const r of reagenti) {
      if (r.codiceMR) {
        const match = r.codiceMR.match(/MR\s*[-_]?\s*(\d+)/i);
        if (match) {
          const n = parseInt(match[1], 10);
          if (!isNaN(n) && n > maxNum) {
            maxNum = n;
          }
        }
      }
    }
    const nextNum = maxNum > 0 ? maxNum + 1 : (crmRecentCodes.length + 1);
    const padded = nextNum < 100 ? String(nextNum).padStart(3, '0') : String(nextNum);
    return `MR ${padded}`;
  }, [reagenti, crmRecentCodes]);

  // Helper per controllare lo stato di allerta (scadenza confezione chiusa, aperta e sotto scorta)
  const getReagenteStatus = (r: Reagente) => {
    const sottoScorta = r.quantitaDisponibile <= r.livelloSottoScorta;
    
    // Scadenza Confezione Chiusa (con eventuale proroga dataNuovaScadenza post-rivalidazione)
    const dataChiusa = r.dataNuovaScadenza || r.dataScadenzaChiusa || r.dataScadenza;
    let scadutoChiusa = false;
    let inScadenzaChiusa = false;
    let daysToExpiryChiusa = 9999;
    if (dataChiusa) {
      const expDate = new Date(dataChiusa);
      const timeDiff = expDate.getTime() - today.getTime();
      daysToExpiryChiusa = Math.ceil(timeDiff / (1000 * 3600 * 24));
      scadutoChiusa = daysToExpiryChiusa <= 0;
      inScadenzaChiusa = daysToExpiryChiusa > 0 && daysToExpiryChiusa <= 30;
    }

    // Scadenza Confezione Aperta (se inserita)
    let scadutoAperta = false;
    let inScadenzaAperta = false;
    let daysToExpiryAperta = 9999;
    if (r.dataScadenzaAperta) {
      const expDateAperta = new Date(r.dataScadenzaAperta);
      const timeDiffAperta = expDateAperta.getTime() - today.getTime();
      daysToExpiryAperta = Math.ceil(timeDiffAperta / (1000 * 3600 * 24));
      scadutoAperta = daysToExpiryAperta <= 0;
      inScadenzaAperta = daysToExpiryAperta > 0 && daysToExpiryAperta <= 30;
    }

    const scaduto = scadutoChiusa || scadutoAperta;
    const inScadenza = inScadenzaChiusa || inScadenzaAperta;

    return {
      sottoScorta,
      scaduto,
      inScadenza,
      scadutoChiusa,
      inScadenzaChiusa,
      daysToExpiryChiusa,
      scadutoAperta,
      inScadenzaAperta,
      daysToExpiryAperta,
      isRivalidato: !!r.dataNuovaScadenza
    };
  };

  // Start Editing Flow
  const handleStartEdit = (reag: Reagente) => {
    setEditingReagente(reag);
    setShowAddForm(false);
    setNumeroProgressivo(reag.numeroProgressivo ? reag.numeroProgressivo.toString() : '');
    setNome(reag.nome);
    setMarca(reag.marcaProduttore || '');
    setFornitore(reag.fornitore || '');
    setLotto(reag.lotto || '');
    setDataAcquisto(reag.dataAcquisto || (reag.annoAcquisto ? `${reag.annoAcquisto}-01-01` : ''));
    setDataApertura(reag.dataApertura || '');
    setDataScadenzaChiusa(reag.dataScadenzaChiusa || reag.dataScadenza || '');
    setDataScadenzaAperta(reag.dataScadenzaAperta || '');
    setDataUltimaRivalidazione(reag.dataUltimaRivalidazione || '');
    setDataNuovaScadenza(reag.dataNuovaScadenza || '');
    setCondizioniConservazione(reag.condizioniConservazione || '');
    setApplicazione(reag.applicazione || '');
    setCertificato(reag.certificato || '');
    setCodiceMR(reag.codiceMR || '');
    setIsCRM(!!(reag.codiceMR || (reag.tipologia && reag.tipologia.includes('CRM'))));
    setQuantita(reag.quantitaDisponibile.toString());
    const valInit = computeReagenteResidualValuation(reag, reagentiRitirati);
    setQuantitaInizialeInput(
      (reag.quantitaIniziale !== undefined && reag.quantitaIniziale > 0
        ? reag.quantitaIniziale
        : valInit.qtyInizialeEffettiva
      ).toString()
    );
    setUnita(reag.unitaMisura || 'ml');
    setCollocazione(reag.collocazione || '');
    setSoglia(reag.livelloSottoScorta.toString());
    setCosto(reag.costo !== undefined ? reag.costo.toString() : '');
    if (reag.tipologia && !tipologieList.includes(reag.tipologia)) {
      setTipologia('Altro');
      setCustomTipologia(reag.tipologia);
    } else {
      setTipologia(reag.tipologia || 'Materiale di Consumo');
      setCustomTipologia('');
    }
    setDiluizione(
      reag.preparazioneDiluizione?.attiva
        ? { ...createEmptyDiluizione(), ...reag.preparazioneDiluizione, attiva: true }
        : createEmptyDiluizione()
    );
    setFormError(null);
  };

  const addMonthsToDate = (baseIso: string, months: number) => {
    const base = baseIso ? new Date(baseIso) : new Date();
    if (isNaN(base.getTime())) return '';
    const d = new Date(base);
    d.setMonth(d.getMonth() + months);
    return d.toISOString().split('T')[0];
  };

  const isReagenteCRM = (r: Reagente) => !!(r.codiceMR || (r.tipologia && (r.tipologia.includes('CRM') || r.tipologia.includes('Materiale di Riferimento'))));

  const filterCounts = useMemo(() => {
    let sottoScorta = 0;
    let scaduti = 0;
    let crm = 0;
    reagenti.forEach(r => {
      const st = getReagenteStatus(r);
      if (st.sottoScorta) sottoScorta++;
      if (st.scaduto || st.inScadenza) scaduti++;
      if (isReagenteCRM(r)) crm++;
    });
    return { all: reagenti.length, sottoScorta, scaduti, crm };
  }, [reagenti]);

  const handleExportReagentiCSV = () => {
    const sep = ';';
    if (currentView === 'attivo') {
      const headers = ['N.Prog', 'Nome Reagente', 'Tipologia', 'Codice CRM/MR', 'Produttore', 'Fornitore', 'Lotto', 'Data Acquisto', 'Data Apertura', 'Scadenza Chiusa', 'Scadenza Aperta', 'Nuova Scadenza (Rivalid.)', 'Quantita Iniziale', 'Quantita Disponibile', 'Unita', 'Soglia Minima', 'Collocazione', 'Conservazione', 'Costo Acquisto (EUR)', 'Valore Residuo Effettivo (EUR)', 'Preparazione Diluizione'];
      const rows = filteredReagenti.map(r => {
        const val = computeReagenteResidualValuation(r, reagentiRitirati);
        const dil = r.preparazioneDiluizione;
        const dilSummary = dil?.attiva
          ? [
              dil.reagenteMadreNome ? `Madre: ${dil.reagenteMadreNome}${dil.reagenteMadreLotto ? ` [${dil.reagenteMadreLotto}]` : ''}` : null,
              dil.volumePrelevato && dil.volumeFinale
                ? `${dil.volumePrelevato} ${dil.unitaVolumePrelevato || 'mL'} -> ${dil.volumeFinale} ${dil.unitaVolumeFinale || 'mL'}`
                : null,
              dil.solventeNome ? `Solvente: ${dil.solventeNome}${dil.solventeLotto ? ` [${dil.solventeLotto}]` : ''}` : null,
              dil.concentrazioneFinale ? `C2: ${dil.concentrazioneFinale} ${dil.unitaConcentrazioneFinale || dil.unitaConcentrazione || ''}`.trim() : null,
              dil.fattoreDiluizione ? `Fattore: ${dil.fattoreDiluizione}` : null
            ].filter(Boolean).join(' | ')
          : '';
        return [
          r.numeroProgressivo || '',
          `"${(r.nome || '').replace(/"/g, '""')}"`,
          `"${(r.tipologia || '').replace(/"/g, '""')}"`,
          r.codiceMR || '',
          `"${(r.marcaProduttore || '').replace(/"/g, '""')}"`,
          `"${(r.fornitore || '').replace(/"/g, '""')}"`,
          r.lotto || '',
          r.dataAcquisto || '',
          r.dataApertura || '',
          r.dataScadenzaChiusa || r.dataScadenza || '',
          r.dataScadenzaAperta || '',
          r.dataNuovaScadenza || '',
          val.qtyInizialeEffettiva,
          r.quantitaDisponibile,
          r.unitaMisura || '',
          r.livelloSottoScorta,
          `"${(r.collocazione || '').replace(/"/g, '""')}"`,
          `"${(r.condizioniConservazione || '').replace(/"/g, '""')}"`,
          (r.costo || 0).toFixed(2),
          val.valoreResiduo.toFixed(2),
          `"${dilSummary.replace(/"/g, '""')}"`
        ].join(sep);
      });
      const csv = '\uFEFF' + [headers.join(sep), ...rows].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Reagentario_Attivo_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      const headers = ['Data Ritiro', 'Anno', 'Nome Reagente', 'Tipologia', 'Produttore', 'Fornitore', 'Lotto', 'Quantita Ritirata', 'Unita', 'Costo Relativo (EUR)', 'Motivo'];
      const rows = filteredRitirati.map(rr => [
        rr.dataRitiro || '',
        rr.annoRitiro,
        `"${(rr.nome || '').replace(/"/g, '""')}"`,
        `"${(rr.tipologia || '').replace(/"/g, '""')}"`,
        `"${(rr.marcaProduttore || '').replace(/"/g, '""')}"`,
        `"${(rr.fornitore || '').replace(/"/g, '""')}"`,
        rr.lotto || '',
        rr.quantitaRitirata,
        rr.unitaMisura || '',
        (rr.costoRitirato || 0).toFixed(2),
        rr.motivo || ''
      ].join(sep));
      const csv = '\uFEFF' + [headers.join(sep), ...rows].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Storico_Reagenti_Ritirati_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  // Filtraggio dei reagenti
  const filteredReagenti = reagenti.filter(r => {
    const term = searchTerm.toLowerCase();
    const matchesSearch = !searchTerm ||
      r.nome.toLowerCase().includes(term) ||
      (r.marcaProduttore && r.marcaProduttore.toLowerCase().includes(term)) ||
      (r.fornitore && r.fornitore.toLowerCase().includes(term)) ||
      (r.lotto && r.lotto.toLowerCase().includes(term)) ||
      (r.collocazione && r.collocazione.toLowerCase().includes(term)) ||
      (r.codiceMR && r.codiceMR.toLowerCase().includes(term)) ||
      (r.applicazione && r.applicazione.toLowerCase().includes(term)) ||
      (r.certificato && r.certificato.toLowerCase().includes(term)) ||
      (r.condizioniConservazione && r.condizioniConservazione.toLowerCase().includes(term)) ||
      (r.numeroProgressivo && r.numeroProgressivo.toString().includes(term));
    
    const status = getReagenteStatus(r);
    const matchTipologia =
      filterTipologia === 'Tutte' ||
      (r.tipologia || '').trim().toLowerCase() === filterTipologia.trim().toLowerCase();

    if (filterType === 'sottoScorta') {
      return matchesSearch && matchTipologia && status.sottoScorta;
    }
    if (filterType === 'scaduti') {
      return matchesSearch && matchTipologia && (status.scaduto || status.inScadenza);
    }
    if (filterType === 'crm') {
      return matchesSearch && matchTipologia && isReagenteCRM(r);
    }
    return matchesSearch && matchTipologia;
  });

  // Elenco tipologie sincronizzato esattamente con "Tipologia Reagente" del Caricamento / Check-in (tipologieList) + eventuali voci storiche sui reagenti
  const tipologieDisponibili = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();
    const addUnique = (val?: string) => {
      const clean = (val || '').trim();
      if (!clean || clean === 'Altro') return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        ordered.push(clean);
      }
    };
    tipologieList.forEach(addUnique);
    reagenti.forEach(r => addUnique(r.tipologia));
    return ordered;
  }, [tipologieList, reagenti]);

  React.useEffect(() => {
    if (
      filterTipologia !== 'Tutte' &&
      !tipologieDisponibili.some(t => t.toLowerCase() === filterTipologia.toLowerCase())
    ) {
      setFilterTipologia('Tutte');
    }
  }, [tipologieDisponibili, filterTipologia]);

  const magazzinoStats = useMemo(() => {
    const summary = computeMagazzinoValuationSummary(filteredReagenti, reagentiRitirati);
    return {
      totalValue: summary.totalEstimatedValue,
      effectiveValue: summary.totalEffectiveValue,
      consumedValue: summary.totalConsumedValue,
      residualPercentage: summary.residualPercentage
    };
  }, [filteredReagenti, reagentiRitirati]);

  const retiredStats = useMemo(() => {
    const stats: {
      totalCost: number;
      byYear: Record<number, number>;
      byMotivo: Record<string, number>;
      totalCount: number;
    } = {
      totalCost: 0,
      byYear: {},
      byMotivo: {},
      totalCount: reagentiRitirati.length
    };

    reagentiRitirati.forEach(rr => {
      const cost = rr.costoRitirato || 0;
      stats.totalCost += cost;
      
      const yr = rr.annoRitiro;
      stats.byYear[yr] = (stats.byYear[yr] || 0) + cost;

      const m = rr.motivo || 'Consumato';
      stats.byMotivo[m] = (stats.byMotivo[m] || 0) + 1;
    });

    return stats;
  }, [reagentiRitirati]);

  // Filtraggio dello storico dei ritirati per termine di ricerca
  const filteredRitirati = useMemo(() => {
    return reagentiRitirati.filter(rr => {
      if (!searchTerm) return true;
      const term = searchTerm.toLowerCase();
      return (
        rr.nome.toLowerCase().includes(term) ||
        (rr.formulaChimica && rr.formulaChimica.toLowerCase().includes(term)) ||
        (rr.marcaProduttore && rr.marcaProduttore.toLowerCase().includes(term)) ||
        (rr.fornitore && rr.fornitore.toLowerCase().includes(term)) ||
        (rr.lotto && rr.lotto.toLowerCase().includes(term)) ||
        (rr.motivo && rr.motivo.toLowerCase().includes(term)) ||
        rr.annoRitiro.toString().includes(term)
      );
    });
  }, [reagentiRitirati, searchTerm]);

  // Funzione Reset Form
  const resetFormState = () => {
    setNumeroProgressivo('');
    setNome('');
    setMarca('');
    setFornitore('');
    setLotto('');
    setDataAcquisto(new Date().toISOString().split('T')[0]);
    setDataApertura('');
    setDataScadenzaChiusa(new Date(today.getFullYear() + 2, today.getMonth(), today.getDate()).toISOString().split('T')[0]);
    setDataScadenzaAperta('');
    setDataUltimaRivalidazione('');
    setDataNuovaScadenza('');
    setCondizioniConservazione(condizioniList[0] || 'Ambiente (15-25°C)');
    setApplicazione(applicazioniList[0] || 'Uso Generale Chimico');
    setCertificato(certificatiList[0] || 'Certificato di Analisi (CoA)');
    setCodiceMR('');
    setIsCRM(false);
    setQuantita('');
    setQuantitaInizialeInput('');
    setUnita('ml');
    setCollocazione('');
    setSoglia('');
    setCosto('');
    setDiluizione(createEmptyDiluizione());
    setFormError(null);
  };

  const buildSanitizedDiluizione = (): PreparazioneDiluizioneReagente | undefined => {
    if (!diluizione.attiva) return undefined;
    const hasData = Boolean(
      (diluizione.reagenteMadreNome || '').trim() ||
      (diluizione.solventeNome || '').trim() ||
      (diluizione.concentrazioneIniziale || '').trim() ||
      (diluizione.volumePrelevato || '').trim() ||
      (diluizione.volumeFinale || '').trim() ||
      (diluizione.concentrazioneFinale || '').trim() ||
      (diluizione.notePreparazione || '').trim()
    );
    return hasData ? { ...diluizione, attiva: true } : undefined;
  };

  const handleApplyDilutionVolumeToBottle = (volStr: string, unitStr: string) => {
    const cleanVol = volStr.trim().replace(',', '.');
    if (cleanVol) {
      setQuantita(cleanVol);
      setQuantitaInizialeInput(cleanVol);
    }
    const lowerU = unitStr.trim().toLowerCase();
    if (['ml', 'l', 'g', 'mg', 'kg'].includes(lowerU)) {
      setUnita(lowerU);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const nomeClean = nome.trim();
    if (!nomeClean) {
      setFormError("Il Nome Commerciale Reagente è obbligatorio.");
      return;
    }

    const qVal = parseFloat(quantita);
    if (isNaN(qVal) || qVal < 0) {
      setFormError("La quantità disponibile deve essere un valore numerico positivo o uguale a zero.");
      return;
    }

    const sVal = soglia ? parseFloat(soglia) : 100;
    if (soglia && (isNaN(sVal) || sVal < 0)) {
      setFormError("Il livello di sotto scorta deve essere un valore numerico positivo o uguale a zero.");
      return;
    }

    const finalTipologia = tipologia === 'Altro' ? customTipologia.trim() : tipologia;
    if (finalTipologia && !tipologieList.some(t => t.trim().toLowerCase() === finalTipologia.toLowerCase())) {
      setTipologieList(prev => [...prev, finalTipologia]);
    }
    const cVal = costo ? parseFloat(costo) : 0;
    if (costo && (isNaN(cVal) || cVal < 0)) {
      setFormError("Il costo di acquisto deve essere un valore numerico di Euro positivo.");
      return;
    }

    const progNumber = numeroProgressivo ? parseInt(numeroProgressivo, 10) : nextProgressivo;
    if (!Number.isInteger(progNumber) || progNumber <= 0) {
      setFormError("Il Numero Progressivo deve essere un numero intero positivo (es. 1, 2, 3...).");
      return;
    }
    const dupReag = findDuplicateReagenteProgressivo(reagenti, progNumber);
    if (dupReag) {
      setFormError(
        `Il numero progressivo ${formatProgCode(progNumber)} è già assegnato a "${dupReag.nome}"${dupReag.lotto ? ` (Lotto ${dupReag.lotto})` : ''}. Il progressivo deve essere univoco: usa ${formatProgCode(nextProgressivo)} o un altro numero libero.`
      );
      return;
    }
    const expChiusa = dataScadenzaChiusa || new Date(today.getFullYear() + 2, today.getMonth(), today.getDate()).toISOString().split('T')[0];
    const acqDate = dataAcquisto || new Date().toISOString().split('T')[0];
    const annoAcq = parseInt(acqDate.substring(0, 4)) || new Date().getFullYear();

    const newReag: Reagente = {
      id: 'r_' + Date.now(),
      numeroProgressivo: progNumber,
      nome: nomeClean,
      marcaProduttore: marca.trim() || 'Generico',
      fornitore: fornitore.trim() || undefined,
      lotto: lotto.trim() || 'N/A',
      dataAcquisto: acqDate,
      annoAcquisto: annoAcq,
      dataApertura: dataApertura || undefined,
      dataScadenza: dataNuovaScadenza || expChiusa,
      dataScadenzaChiusa: expChiusa,
      dataScadenzaAperta: dataScadenzaAperta || undefined,
      dataUltimaRivalidazione: dataUltimaRivalidazione || undefined,
      dataNuovaScadenza: dataNuovaScadenza || undefined,
      condizioniConservazione: condizioniConservazione || undefined,
      applicazione: applicazione || undefined,
      certificato: certificato || undefined,
      codiceMR: (isCRM || finalTipologia.includes('CRM') || finalTipologia.includes('Materiale di Riferimento')) ? (codiceMR.trim() || undefined) : undefined,
      quantitaIniziale: (() => {
        const parsedInit = parseFloat(quantitaInizialeInput);
        return !isNaN(parsedInit) && parsedInit > 0 ? parsedInit : qVal;
      })(),
      quantitaDisponibile: qVal,
      unitaMisura: unita,
      collocazione: collocazione.trim() || 'Scaffale Standard',
      livelloSottoScorta: sVal,
      costo: cVal,
      tipologia: finalTipologia,
      preparazioneDiluizione: buildSanitizedDiluizione()
    };

    onAddReagente(newReag);
    resetFormState();
    setShowAddForm(false);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReagente) return;
    setFormError(null);

    const nomeClean = nome.trim();
    if (!nomeClean) {
      setFormError("Il Nome Commerciale Reagente è obbligatorio.");
      return;
    }

    const qVal = parseFloat(quantita);
    if (isNaN(qVal) || qVal < 0) {
      setFormError("La quantità disponibile deve essere un valore numerico positivo o uguale a zero.");
      return;
    }

    const sVal = soglia ? parseFloat(soglia) : 100;
    if (soglia && (isNaN(sVal) || sVal < 0)) {
      setFormError("Il livello di sotto scorta deve essere un valore numerico positivo o uguale a zero.");
      return;
    }

    const finalTipologia = tipologia === 'Altro' ? customTipologia.trim() : tipologia;
    if (finalTipologia && !tipologieList.some(t => t.trim().toLowerCase() === finalTipologia.toLowerCase())) {
      setTipologieList(prev => [...prev, finalTipologia]);
    }
    const cVal = costo ? parseFloat(costo) : 0;
    if (costo && (isNaN(cVal) || cVal < 0)) {
      setFormError("Il costo di acquisto deve essere un valore numerico di Euro positivo o uguale a zero.");
      return;
    }

    const progNumber = numeroProgressivo ? parseInt(numeroProgressivo, 10) : (editingReagente.numeroProgressivo || nextProgressivo);
    if (!Number.isInteger(progNumber) || progNumber <= 0) {
      setFormError("Il Numero Progressivo deve essere un numero intero positivo (es. 1, 2, 3...).");
      return;
    }
    const dupReagEdit = findDuplicateReagenteProgressivo(reagenti, progNumber, editingReagente.id);
    if (dupReagEdit) {
      setFormError(
        `Il numero progressivo ${formatProgCode(progNumber)} è già assegnato a "${dupReagEdit.nome}"${dupReagEdit.lotto ? ` (Lotto ${dupReagEdit.lotto})` : ''}. Scegli un progressivo univoco (es. ${formatProgCode(nextProgressivo)}).`
      );
      return;
    }
    const expChiusa = dataScadenzaChiusa || editingReagente.dataScadenzaChiusa || editingReagente.dataScadenza;
    const acqDate = dataAcquisto || editingReagente.dataAcquisto || (editingReagente.annoAcquisto ? `${editingReagente.annoAcquisto}-01-01` : new Date().toISOString().split('T')[0]);
    const annoAcq = parseInt(acqDate.substring(0, 4)) || editingReagente.annoAcquisto || new Date().getFullYear();

    const updatedReag: Reagente = {
      ...editingReagente,
      numeroProgressivo: progNumber,
      nome: nomeClean,
      marcaProduttore: marca.trim() || 'Generico',
      fornitore: fornitore.trim() || undefined,
      lotto: lotto.trim() || 'N/A',
      dataAcquisto: acqDate,
      annoAcquisto: annoAcq,
      dataApertura: dataApertura || undefined,
      dataScadenza: dataNuovaScadenza || expChiusa,
      dataScadenzaChiusa: expChiusa,
      dataScadenzaAperta: dataScadenzaAperta || undefined,
      dataUltimaRivalidazione: dataUltimaRivalidazione || undefined,
      dataNuovaScadenza: dataNuovaScadenza || undefined,
      condizioniConservazione: condizioniConservazione || undefined,
      applicazione: applicazione || undefined,
      certificato: certificato || undefined,
      codiceMR: (isCRM || finalTipologia.includes('CRM') || finalTipologia.includes('Materiale di Riferimento')) ? (codiceMR.trim() || undefined) : undefined,
      quantitaIniziale: (() => {
        const parsedInit = parseFloat(quantitaInizialeInput);
        if (!isNaN(parsedInit) && parsedInit > 0) return parsedInit;
        if (editingReagente.quantitaIniziale && editingReagente.quantitaIniziale > 0) {
          return editingReagente.quantitaIniziale;
        }
        return qVal;
      })(),
      quantitaDisponibile: qVal,
      unitaMisura: unita,
      collocazione: collocazione.trim() || 'Scaffale Standard',
      livelloSottoScorta: sVal,
      costo: cVal,
      tipologia: finalTipologia,
      preparazioneDiluizione: buildSanitizedDiluizione()
    };

    onUpdateReagente(updatedReag);
    setEditingReagente(null);
    resetFormState();
  };

  // Funzione per aggiornare la quantità disponibile (rabbocco/consumo) preservando la quantità iniziale per il valore residuo
  const handleAdjustQuantity = (id: string, isRefill: boolean) => {
    const current = reagenti.find(r => r.id === id);
    if (!current || !adjustAmount) return;

    const amount = parseFloat(adjustAmount);
    if (isNaN(amount) || amount <= 0) return;

    const currentVal = computeReagenteResidualValuation(current, reagentiRitirati);
    const preservedInitialQty =
      current.quantitaIniziale && current.quantitaIniziale > 0
        ? current.quantitaIniziale
        : currentVal.qtyInizialeEffettiva > 0
          ? currentVal.qtyInizialeEffettiva
          : current.quantitaDisponibile;

    const newQty = isRefill 
      ? parseFloat((current.quantitaDisponibile + amount).toFixed(4))
      : Math.max(0, parseFloat((current.quantitaDisponibile - amount).toFixed(4)));

    onUpdateReagente({
      ...current,
      quantitaIniziale: preservedInitialQty,
      quantitaDisponibile: newQty
    });

    setAdjustQtyId(null);
    setAdjustAmount('');
  };

  const handleStartRetire = (r: Reagente) => {
    setRetiringReagente(r);
    // Suggest retiring entire remaining active quantity and its residual effective value
    const val = computeReagenteResidualValuation(r, reagentiRitirati);
    setRetireQty(r.quantitaDisponibile.toString());
    setRetireYear(new Date().getFullYear().toString());
    setRetireMotivo('Consumato');
    setRetireCosto(val.valoreResiduo.toFixed(2));
    setFormError(null);
    
    // Reset other sub-forms
    setEditingReagente(null);
    setShowAddForm(false);
  };

  const handleRetireSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!retiringReagente) return;

    const qtyToRetire = parseFloat(retireQty);
    if (isNaN(qtyToRetire) || qtyToRetire <= 0 || qtyToRetire > retiringReagente.quantitaDisponibile) {
      setFormError(`La quantità da ritirare deve essere superiore a 0 e non superiore alla giacenza attuale (${retiringReagente.quantitaDisponibile} ${retiringReagente.unitaMisura})`);
      return;
    }

    const yr = parseInt(retireYear);
    if (isNaN(yr) || yr < 1900 || yr > 2100) {
      setFormError('Inserire un anno di ritiro valido (es. 2026).');
      return;
    }

    const costRelative = parseFloat(retireCosto);
    if (isNaN(costRelative) || costRelative < 0) {
      setFormError('Inserire un costo del ritiro valido (espresso in €, es. 15.50).');
      return;
    }

    // 1. Create retired record
    const retiredRecord: ReagenteRitirato = {
      id: 'rr_' + Date.now(),
      reagenteId: retiringReagente.id,
      nome: retiringReagente.nome,
      formulaChimica: retiringReagente.formulaChimica,
      marcaProduttore: retiringReagente.marcaProduttore,
      fornitore: retiringReagente.fornitore,
      lotto: retiringReagente.lotto,
      tipologia: retiringReagente.tipologia,
      quantitaRitirata: qtyToRetire,
      unitaMisura: retiringReagente.unitaMisura,
      costoRitirato: costRelative,
      annoRitiro: yr,
      dataRitiro: new Date().toISOString().substring(0, 10),
      motivo: retireMotivo
    };

    // 2. Subtract from active stock or delete if depleted (preserving quantitaIniziale for residual valuation)
    const currentVal = computeReagenteResidualValuation(retiringReagente, reagentiRitirati);
    const preservedInitialQty =
      retiringReagente.quantitaIniziale && retiringReagente.quantitaIniziale > 0
        ? retiringReagente.quantitaIniziale
        : currentVal.qtyInizialeEffettiva > 0
          ? currentVal.qtyInizialeEffettiva
          : retiringReagente.quantitaDisponibile;
    const remainingQty = parseFloat((retiringReagente.quantitaDisponibile - qtyToRetire).toFixed(4));
    if (remainingQty <= 0) {
      onDeleteReagente(retiringReagente.id);
    } else {
      onUpdateReagente({
        ...retiringReagente,
        quantitaIniziale: preservedInitialQty,
        quantitaDisponibile: remainingQty
      });
    }

    // 3. Save to retired list
    setReagentiRitirati(prev => [retiredRecord, ...prev]);

    // 4. Reset
    setRetiringReagente(null);
    setFormError(null);
  };

  const handleStartEditRetirato = (rr: ReagenteRitirato) => {
    setEditingRetirato(rr);
    setEditRetireQty(rr.quantitaRitirata.toString());
    setEditRetireYear(rr.annoRitiro.toString());
    setEditRetireMotivo(rr.motivo);
    setEditRetireCosto(rr.costoRitirato.toString());
    setFormError(null);
  };

  const handleEditRetiratoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRetirato) return;

    const qty = parseFloat(editRetireQty);
    if (isNaN(qty) || qty <= 0) {
      setFormError('La quantità ritirata deve essere superiore a 0.');
      return;
    }

    const yr = parseInt(editRetireYear);
    if (isNaN(yr) || yr < 1900 || yr > 2100) {
      setFormError('Inserire un anno di ritiro valido (es. 2026).');
      return;
    }

    const cost = parseFloat(editRetireCosto);
    if (isNaN(cost) || cost < 0) {
      setFormError('Inserire un costo valido.');
      return;
    }

    // Update retired array state
    setReagentiRitirati(prev => prev.map(rr => 
      rr.id === editingRetirato.id ? {
        ...rr,
        quantitaRitirata: qty,
        annoRitiro: yr,
        motivo: editRetireMotivo,
        costoRitirato: cost
      } : rr
    ));

    setEditingRetirato(null);
    setFormError(null);
  };

  const handleDeleteRetirato = (id: string) => {
    setReagentiRitirati(prev => prev.filter(rr => rr.id !== id));
  };

  return (
    <div className="space-y-6">

      {/* Modal Unificato Gestione Menu a Discesa (Tipologie, Condizioni Conservazione, Applicazioni, Certificati) */}
      <AnimatePresence>
        {activeDropdownManager && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]"
            >
              {(() => {
                let title = 'Gestisci Voci';
                let currentItems: string[] = [];
                let onSave: (items: string[]) => void = () => {};
                let icon = <Settings className="h-4 w-4 text-indigo-600" />;
                let placeholder = 'Nuova voce...';

                if (activeDropdownManager === 'tipologia') {
                  title = 'Gestisci Tipologie Reagenti';
                  currentItems = tipologieList;
                  onSave = setTipologieList;
                  icon = <Layers className="h-4 w-4 text-indigo-600" />;
                  placeholder = 'Nuova tipologia (es. Materiale di Consumo)...';
                } else if (activeDropdownManager === 'condizioni') {
                  title = 'Gestisci Condizioni di Conservazione';
                  currentItems = condizioniList;
                  onSave = setCondizioniList;
                  icon = <Thermometer className="h-4 w-4 text-emerald-600" />;
                  placeholder = 'Nuova condizione (es. Refrigerato +2°C / +8°C)...';
                } else if (activeDropdownManager === 'applicazione') {
                  title = 'Gestisci Ambiti / Applicazioni';
                  currentItems = applicazioniList;
                  onSave = setApplicazioniList;
                  icon = <Briefcase className="h-4 w-4 text-purple-600" />;
                  placeholder = 'Nuova applicazione (es. Analisi Acque Potabili)...';
                } else if (activeDropdownManager === 'certificato') {
                  title = 'Gestisci Voci Certificati';
                  currentItems = certificatiList;
                  onSave = setCertificatiList;
                  icon = <FileCheck className="h-4 w-4 text-amber-600" />;
                  placeholder = 'Nuovo certificato (es. Certificato di Analisi CoA)...';
                } else if (activeDropdownManager === 'fornitore') {
                  title = 'Gestisci Elenco Fornitori';
                  currentItems = fornitoriList;
                  onSave = setFornitoriList;
                  icon = <Truck className="h-4 w-4 text-blue-600" />;
                  placeholder = 'Nuovo fornitore (es. Sigma-Aldrich, Carlo Erba)...';
                } else if (activeDropdownManager === 'marca') {
                  title = 'Gestisci Marche Produttori';
                  currentItems = marcheList;
                  onSave = setMarcheList;
                  icon = <Tag className="h-4 w-4 text-indigo-600" />;
                  placeholder = 'Nuova marca produttore (es. Merck, Carlo Erba)...';
                } else if (activeDropdownManager === 'collocazione') {
                  title = 'Gestisci Alloggiamenti / Scaffali';
                  currentItems = collocazioniList;
                  onSave = setCollocazioniList;
                  icon = <Archive className="h-4 w-4 text-emerald-600" />;
                  placeholder = 'Nuovo alloggiamento (es. Frigo A2, Armadio Acidi)...';
                }

                return (
                  <>
                    <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                      <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        {icon}
                        {title}
                      </h3>
                      <button
                        onClick={() => {
                          setActiveDropdownManager(null);
                          setEditingDropdownIndex(null);
                          setNewDropdownItemName('');
                        }}
                        className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-200 transition-colors"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    <div className="p-4 overflow-y-auto flex-1">
                      <div className="flex gap-2 mb-4">
                        <input
                          type="text"
                          placeholder={placeholder}
                          value={newDropdownItemName}
                          onChange={(e) => setNewDropdownItemName(e.target.value)}
                          className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && newDropdownItemName.trim()) {
                              e.preventDefault();
                              const trimmed = newDropdownItemName.trim();
                              if (!currentItems.includes(trimmed)) {
                                onSave([...currentItems, trimmed].sort());
                              }
                              setNewDropdownItemName('');
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const trimmed = newDropdownItemName.trim();
                            if (trimmed && !currentItems.includes(trimmed)) {
                              onSave([...currentItems, trimmed].sort());
                              setNewDropdownItemName('');
                            }
                          }}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 rounded-lg text-sm font-bold flex items-center gap-1 transition-colors"
                        >
                          <Plus className="h-4 w-4" /> Aggiungi
                        </button>
                      </div>

                      <div className="space-y-2">
                        {currentItems.map((item, idx) => (
                          <div key={idx} className="flex items-center justify-between p-2 bg-slate-50 border border-slate-100 rounded-lg group">
                            {editingDropdownIndex === idx ? (
                              <div className="flex items-center gap-2 flex-1 mr-2">
                                <input
                                  type="text"
                                  value={editingDropdownValue}
                                  onChange={(e) => setEditingDropdownValue(e.target.value)}
                                  className="flex-1 px-2 py-1 text-sm border border-indigo-300 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      const trimmed = editingDropdownValue.trim();
                                      if (trimmed) {
                                        const updated = [...currentItems];
                                        updated[idx] = trimmed;
                                        onSave(updated.sort());
                                      }
                                      setEditingDropdownIndex(null);
                                    } else if (e.key === 'Escape') {
                                      setEditingDropdownIndex(null);
                                    }
                                  }}
                                />
                                <button
                                  onClick={() => {
                                    const trimmed = editingDropdownValue.trim();
                                    if (trimmed) {
                                      const updated = [...currentItems];
                                      updated[idx] = trimmed;
                                      onSave(updated.sort());
                                    }
                                    setEditingDropdownIndex(null);
                                  }}
                                  className="text-emerald-600 hover:text-emerald-700 p-1"
                                >
                                  <Check className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => setEditingDropdownIndex(null)}
                                  className="text-slate-400 hover:text-slate-600 p-1"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <span className="text-sm font-semibold text-slate-700">{item}</span>
                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button
                                    onClick={() => {
                                      setEditingDropdownIndex(idx);
                                      setEditingDropdownValue(item);
                                    }}
                                    className="text-slate-400 hover:text-indigo-600 p-1.5 rounded hover:bg-indigo-50 transition-colors"
                                    title="Modifica Voce"
                                  >
                                    <Edit className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    onClick={() => {
                                      onSave(currentItems.filter((_, i) => i !== idx));
                                    }}
                                    className="text-slate-400 hover:text-rose-600 p-1.5 rounded hover:bg-rose-50 transition-colors"
                                    title="Elimina Voce"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        ))}
                        {currentItems.length === 0 && (
                          <p className="text-center text-sm text-slate-500 py-4">Nessuna voce definita.</p>
                        )}
                      </div>
                    </div>
                  </>
                );
              })()}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      
      {/* Testata di Controllo & Allarmi */}
      <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-3 bg-rose-50 text-rose-600 rounded-lg">
            <Archive className="h-5.5 w-5.5" />
          </div>
          <div>
            <h3 className="font-bold text-lg text-slate-800">
              Controllo Reagentario Chimico
            </h3>
            <p className="text-xs text-slate-400">Tracciamento della disponibilità, lotti, scadenze a confezione chiusa/aperta, CRM e conservazione</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-1.5 rounded-lg flex flex-col items-end shadow-sm"
            title="Somma dei costi di acquisto iniziali dei reagenti attualmente presenti in elenco"
          >
            <span className="text-[9px] font-bold uppercase tracking-wider opacity-80">Valore Magazzino (Stimato)</span>
            <span className="text-sm font-black">€ {magazzinoStats.totalValue.toFixed(2)}</span>
          </div>
          <div
            className="bg-indigo-50 border border-indigo-200 text-indigo-900 px-3 py-1.5 rounded-lg flex flex-col items-end shadow-sm"
            title="Valore effettivo calcolato proporzionalmente ai quantitativi realmente presenti in magazzino al netto dei consumi effettuati"
          >
            <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-700">
              Valore Effettivo (Residuo)
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm font-black text-indigo-950">€ {magazzinoStats.effectiveValue.toFixed(2)}</span>
              {magazzinoStats.totalValue > 0 && (
                <span className="text-[10px] font-bold text-indigo-700 font-mono">
                  ({magazzinoStats.residualPercentage.toFixed(0)}%)
                </span>
              )}
            </div>
            {magazzinoStats.consumedValue > 0 && (
              <span className="text-[9px] font-semibold text-indigo-600 font-mono">
                Consumati: -€ {magazzinoStats.consumedValue.toFixed(2)}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleExportReagentiCSV}
            className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
            title="Esporta l'elenco corrente in formato CSV compatibile con Excel"
          >
            <FileCheck className="h-4 w-4 text-emerald-600" /> Esporta CSV / Excel
          </button>
          <button
            onClick={() => {
              resetFormState();
              setNumeroProgressivo(nextProgressivo.toString());
              setShowAddForm(true);
              setEditingReagente(null);
            }}
            className="w-full md:w-auto bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-sm"
            id="btn-show-add-reagente"
          >
            <Plus className="h-4 w-4" /> Registra / Carica Nuovo Reagente
          </button>
        </div>
      </div>
      {/* Selettore Vista Principale: Inventario Attivo vs Storico Ritirati */}
      <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-300 self-start gap-1 max-w-md">
        <button
          onClick={() => {
            setCurrentView('attivo');
            setFormError(null);
          }}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
            currentView === 'attivo'
              ? 'bg-indigo-400 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-200/50 hover:text-slate-900'
          }`}
        >
          <Layers className="h-3.5 w-3.5 text-sky-500" />
          Inventario Attivo ({reagenti.length})
        </button>
        <button
          onClick={() => {
            setCurrentView('storico');
            setFormError(null);
          }}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
            currentView === 'storico'
              ? 'bg-indigo-400 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-200/50 hover:text-slate-900'
          }`}
          id="btn-view-storico-ritirati"
        >
          <Archive className="h-3.5 w-3.5 text-emerald-500" />
          Storico Reagenti Ritirati ({reagentiRitirati.length})
        </button>
      </div>

      {currentView === 'attivo' ? (
        <>
          {/* Riquadro Filtri Orizzontali */}
      <div className="flex flex-col md:flex-row gap-3">
        {/* Ricerca testuale */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" />
          <input
            type="text"
            placeholder="Cerca reagente per nome chimico, formula (es. H2SO4), marca o collocazione..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            id="input-search-reagents"
          />
        </div>
        
        {/* Filtro Tipologia (sincronizzato con Tipologia Reagente del Check-in) */}
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-bold text-slate-400 tracking-wider uppercase shrink-0">Tipologia:</span>
          <select
            value={filterTipologia}
            onChange={(e) => setFilterTipologia(e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm"
          >
            <option value="Tutte">Tutte le Tipologie</option>
            {tipologieDisponibili.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setActiveDropdownManager('tipologia')}
            className="p-2 bg-white hover:bg-indigo-50 text-slate-500 hover:text-indigo-700 border border-slate-200 rounded-xl transition cursor-pointer shadow-2xs"
            title="Gestisci le voci del menu Tipologia (condivise con Caricamento / Check-in Flacone Reagente)"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Tasti Filtro Stato */}
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setFilterType('all')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              filterType === 'all'
                ? 'bg-indigo-500 text-white'
                : 'bg-white hover:bg-slate-50 border border-slate-200 text-slate-600'
            }`}
          >
            Tutti ({filterCounts.all})
          </button>
          <button
            onClick={() => setFilterType('crm')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              filterType === 'crm'
                ? 'bg-purple-600 text-white'
                : 'bg-white hover:bg-purple-50 border border-purple-200 text-purple-800'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> Solo CRM ({filterCounts.crm})
          </button>
          <button
            onClick={() => setFilterType('sottoScorta')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              filterType === 'sottoScorta'
                ? 'bg-amber-600 text-white'
                : 'bg-white hover:bg-slate-50 border border-slate-200 text-slate-600'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" /> Sotto Scorta ({filterCounts.sottoScorta})
          </button>
          <button
            onClick={() => setFilterType('scaduti')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              filterType === 'scaduti'
                ? 'bg-rose-600 text-white'
                : 'bg-white hover:bg-slate-50 border border-slate-200 text-slate-600'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" /> Scaduti / In Scadenza ({filterCounts.scaduti})
          </button>
        </div>
      </div>

      {/* Sezione Contenuto */}
      <AnimatePresence mode="wait">
        
        {/* FORM MODIFICA REAGENTE */}
        {editingReagente ? (
          <motion.div
            key="edit-reagent"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="bg-white p-6 rounded-xl border border-blue-200 bg-blue-50/5 shadow-md max-w-4xl mx-auto text-xs"
          >
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-blue-100">
              <h4 className="font-extrabold text-sm text-blue-800 flex items-center gap-1.5 font-sans uppercase tracking-wider">
                <Edit className="h-4 w-4" /> Modifica / Correggi Dati Reagente
              </h4>
              <button
                type="button"
                onClick={() => {
                  setEditingReagente(null);
                  resetFormState();
                }}
                className="text-slate-400 hover:text-slate-600 font-bold cursor-pointer"
              >
                Annulla
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              {formError && (
                <div className="p-3.5 bg-rose-50 border border-rose-150 rounded-xl text-xs font-semibold text-rose-700 animate-fadeIn flex items-center gap-2">
                  <span className="font-extrabold text-sm">&bull;</span>
                  <span>{formError}</span>
                </div>
              )}

              {/* RIGA 1: Numero Progressivo & Tipologia */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1 flex items-center gap-1">
                    <Hash className="h-3.5 w-3.5 text-indigo-500" /> N. Progressivo *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    placeholder="es. 1"
                    value={numeroProgressivo}
                    onChange={(e) => {
                      setNumeroProgressivo(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    className={`w-full px-3 py-1.5 border rounded-lg text-xs font-mono font-bold focus:outline-none focus:ring-2 ${
                      duplicateProgressivoReagente
                        ? 'border-rose-400 bg-rose-50 text-rose-900 focus:ring-rose-500'
                        : 'border-slate-200 focus:ring-indigo-500'
                    }`}
                  />
                  {duplicateProgressivoReagente && (
                    <div className="mt-1 p-1.5 bg-rose-50 border border-rose-200 rounded-lg text-[10px] text-rose-800 leading-snug space-y-1">
                      <div className="font-bold">
                        ⚠️ {formatProgCode(parseInt(numeroProgressivo, 10))} già usato da &ldquo;{duplicateProgressivoReagente.nome}&rdquo;
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setNumeroProgressivo(nextProgressivo.toString());
                          setFormError(null);
                        }}
                        className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded text-[9.5px] font-bold cursor-pointer transition"
                      >
                        Usa libero {formatProgCode(nextProgressivo)}
                      </button>
                    </div>
                  )}
                </div>
                <div className="md:col-span-3">
                  <label className="block text-slate-600 font-bold uppercase mb-1 flex items-center justify-between">
                    <span>Tipologia Reagente</span>
                    <button
                      type="button"
                      onClick={() => setActiveDropdownManager('tipologia')}
                      className="text-[10px] text-indigo-600 hover:underline flex items-center gap-0.5 cursor-pointer font-bold"
                    >
                      <Settings className="h-3 w-3" /> Gestisci Voci
                    </button>
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={tipologia}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTipologia(val);
                        if (val.includes('CRM') || val.includes('Materiale di Riferimento')) {
                          setIsCRM(true);
                        }
                      }}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold bg-slate-50 focus:ring-2 focus:ring-indigo-500"
                    >
                      {Array.from(new Set([...tipologieList, tipologia])).filter(t => t && t !== 'Altro').map(t => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                      <option value="Altro">Altro (Specifica)</option>
                    </select>
                    {tipologia === 'Altro' && (
                      <input
                        type="text"
                        placeholder="Specifica tipologia..."
                        value={customTipologia}
                        onChange={(e) => setCustomTipologia(e.target.value)}
                        className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
                        required
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* BOX SPECIALE PER CRM (MATERIALE DI RIFERIMENTO) */}
              {(isCRM || tipologia.includes('CRM') || tipologia.includes('Materiale di Riferimento')) && (
                <div className="p-3.5 bg-purple-50/80 border border-purple-200 rounded-xl space-y-2 animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-purple-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-purple-600" />
                      Codice Identificativo Materiale di Riferimento (CRM)
                    </span>
                    <label className="text-[11px] font-semibold text-purple-700 flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isCRM}
                        onChange={(e) => setIsCRM(e.target.checked)}
                        className="rounded text-purple-600"
                      />
                      Attivo come CRM
                    </label>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
                    <div>
                      <input
                        type="text"
                        placeholder="es. MR 001, MR 015, MR-24/01"
                        value={codiceMR}
                        onChange={(e) => setCodiceMR(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-purple-300 rounded-lg text-xs font-mono font-bold text-purple-950 focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div className="text-[10px] text-purple-800 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold">Ultimi 5 MR caricati:</span>
                        {crmRecentCodes.length === 0 ? (
                          <span className="text-purple-400 italic">Nessun MR registrato</span>
                        ) : (
                          crmRecentCodes.map(code => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => setCodiceMR(code)}
                              className="px-2 py-0.5 bg-white border border-purple-200 text-purple-800 hover:bg-purple-100 rounded font-mono font-bold cursor-pointer transition shadow-2xs"
                              title="Clicca per selezionare questo codice"
                            >
                              {code}
                            </button>
                          ))
                        )}
                      </div>
                      {suggestedNextMR && (
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <span className="font-bold text-emerald-800">Prossimo suggerito:</span>
                          <button
                            type="button"
                            onClick={() => setCodiceMR(suggestedNextMR)}
                            className="px-2 py-0.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 rounded font-mono font-black cursor-pointer transition"
                            title="Clicca per inserire il prossimo progressivo MR automatico"
                          >
                            {suggestedNextMR} (Applica)
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* RIGA 2: Nome Commerciale, Marca, Fornitore, Lotto */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1">Nome Commerciale Reagente *</label>
                  <input
                    type="text"
                    required
                    placeholder="es. Acido Cloridrico 37% / Soluzione Standard"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-slate-600 font-bold uppercase">Marca Produttore</label>
                    <button
                      type="button"
                      onClick={() => setActiveDropdownManager('marca')}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-0.5 cursor-pointer"
                      title="Gestisci elenco marche produttori (aggiungi, modifica, elimina)"
                    >
                      <Settings className="h-2.5 w-2.5" /> Gestisci
                    </button>
                  </div>
                  <select
                    value={marca}
                    onChange={(e) => setMarca(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="">-- Seleziona Marca --</option>
                    {Array.from(new Set([...marcheList, ...(marca ? [marca] : [])])).map((m, i) => (
                      <option key={i} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-slate-600 font-bold uppercase">Fornitore</label>
                    <button
                      type="button"
                      onClick={() => setActiveDropdownManager('fornitore')}
                      className="text-[10px] text-blue-600 hover:text-blue-800 font-bold flex items-center gap-0.5"
                      title="Gestisci elenco fornitori (aggiungi, modifica, elimina)"
                    >
                      <Settings className="h-2.5 w-2.5" /> Gestisci
                    </button>
                  </div>
                  <select
                    value={fornitore}
                    onChange={(e) => setFornitore(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="">-- Seleziona Fornitore --</option>
                    {fornitoriList.map((f, i) => (
                      <option key={i} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1">Lotto di Produzione *</label>
                  <input
                    type="text"
                    placeholder="es. L24115A"
                    value={lotto}
                    onChange={(e) => setLotto(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-mono font-semibold"
                  />
                </div>
              </div>

              {/* RIGA 3: Date Acquisto, Apertura e Scadenze Chiusa & Aperta */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider block">
                  Tracciamento Date & Scadenze con Allerte Automatiche
                </span>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-slate-700 font-bold uppercase mb-1 flex items-center gap-1 text-[10px]">
                      <Calendar className="h-3 w-3 text-slate-500" /> Data di Acquisto *
                    </label>
                    <input
                      type="date"
                      required
                      value={dataAcquisto}
                      onChange={(e) => setDataAcquisto(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-bold uppercase mb-1 flex items-center gap-1 text-[10px]">
                      <Clock className="h-3 w-3 text-slate-500" /> Data di Apertura
                    </label>
                    <input
                      type="date"
                      value={dataApertura}
                      onChange={(e) => setDataApertura(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-amber-900 font-black uppercase mb-1 flex items-center gap-1 text-[10px]" title="Allerta automatica se in scadenza entro 30 giorni o scaduta">
                      <ShieldAlert className="h-3 w-3 text-amber-600" /> Scadenza Conf. Chiusa *
                    </label>
                    <input
                      type="date"
                      required
                      value={dataScadenzaChiusa}
                      onChange={(e) => setDataScadenzaChiusa(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg text-xs bg-amber-50/30 font-semibold"
                    />
                    <span className="text-[9px] text-amber-700 block mt-0.5">Allerta automatica (≤ 30 gg)</span>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-rose-900 font-black uppercase flex items-center gap-1 text-[10px]" title="Allerta automatica a flacone aperto">
                        <Flame className="h-3 w-3 text-rose-600" /> Scadenza Conf. Aperta
                      </label>
                      <div className="flex items-center gap-1">
                        {[3, 6, 12].map(m => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setDataScadenzaAperta(addMonthsToDate(dataApertura, m))}
                            className="px-1.5 py-0.2 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded text-[8.5px] font-black transition cursor-pointer"
                            title={`Imposta a +${m} mesi dalla data di apertura (o da oggi)`}
                          >
                            +{m}m
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="date"
                      value={dataScadenzaAperta}
                      onChange={(e) => setDataScadenzaAperta(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-rose-300 rounded-lg text-xs bg-rose-50/30 font-semibold"
                    />
                    <span className="text-[9px] text-rose-700 block mt-0.5">Allerta automatica a conf. aperta</span>
                  </div>
                </div>

                {/* Rivalidazione */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                  <div>
                    <label className="block text-slate-700 font-bold uppercase mb-1 text-[10px] flex items-center gap-1">
                      <RefreshCw className="h-3 w-3 text-indigo-500" /> Data Ultima Rivalidazione
                    </label>
                    <input
                      type="date"
                      value={dataUltimaRivalidazione}
                      onChange={(e) => setDataUltimaRivalidazione(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-indigo-900 font-black uppercase mb-1 text-[10px] flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-indigo-600" /> Data Nuova Scadenza (Post-Rivalidazione)
                    </label>
                    <input
                      type="date"
                      value={dataNuovaScadenza}
                      onChange={(e) => setDataNuovaScadenza(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-indigo-300 rounded-lg text-xs bg-indigo-50/40 font-bold text-indigo-950"
                    />
                  </div>
                </div>
              </div>

              {/* RIGA 4: Menu a discesa configurabili (Conservazione, Applicazione, Certificato) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Thermometer className="h-3 w-3 text-emerald-600" /> Conservazione
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveDropdownManager('condizioni')}
                      className="text-[10px] text-indigo-600 hover:underline flex items-center gap-0.5 cursor-pointer font-bold"
                    >
                      <Settings className="h-3 w-3" /> Gestisci
                    </button>
                  </label>
                  <select
                    value={condizioniConservazione}
                    onChange={(e) => setCondizioniConservazione(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="">-- Seleziona Condizioni --</option>
                    {condizioniList.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Briefcase className="h-3 w-3 text-purple-600" /> Applicazione (Ambito)
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveDropdownManager('applicazione')}
                      className="text-[10px] text-indigo-600 hover:underline flex items-center gap-0.5 cursor-pointer font-bold"
                    >
                      <Settings className="h-3 w-3" /> Gestisci
                    </button>
                  </label>
                  <select
                    value={applicazione}
                    onChange={(e) => setApplicazione(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="">-- Seleziona Ambito --</option>
                    {applicazioniList.map(a => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <FileCheck className="h-3 w-3 text-amber-600" /> Certificato
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveDropdownManager('certificato')}
                      className="text-[10px] text-indigo-600 hover:underline flex items-center gap-0.5 cursor-pointer font-bold"
                    >
                      <Settings className="h-3 w-3" /> Gestisci
                    </button>
                  </label>
                  <select
                    value={certificato}
                    onChange={(e) => setCertificato(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="">-- Seleziona Certificato --</option>
                    {certificatiList.map(cert => (
                      <option key={cert} value={cert}>{cert}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* RIGA 5: Quantità Iniziale, Quantità Disponibile, Unità, Soglia, Collocazione, Costo */}
              <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
                <div>
                  <label
                    className="block text-slate-600 font-bold uppercase mb-1"
                    title="Quantità originaria della confezione all'acquisto, usata per calcolare il valore residuo effettivo dopo i consumi"
                  >
                    Qty Iniziale Conf.
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="es. 1000"
                    value={quantitaInizialeInput}
                    onChange={(e) => setQuantitaInizialeInput(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1">Quantità Disponibile *</label>
                  <input
                    type="number"
                    required
                    step="any"
                    placeholder="es. 1000"
                    value={quantita}
                    onChange={(e) => setQuantita(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1">Unità di Misura *</label>
                  <select
                    value={unita}
                    onChange={(e) => setUnita(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white text-xs"
                  >
                    <option value="ml">ml (Millilitri)</option>
                    <option value="l">l (Litri)</option>
                    <option value="g">g (Grammi)</option>
                    <option value="mg">mg (Milligrammi)</option>
                    <option value="kg">kg (Chilogrammi)</option>
                    <option value="confezioni">Confezioni / Flaconi</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1">Livello Sotto Scorta *</label>
                  <input
                    type="number"
                    required
                    step="any"
                    placeholder="es. 250"
                    value={soglia}
                    onChange={(e) => setSoglia(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold"
                  />
                </div>
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-slate-600 font-bold uppercase">Alloggiamento / Scaffale</label>
                    <button
                      type="button"
                      onClick={() => setActiveDropdownManager('collocazione')}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-0.5 cursor-pointer"
                      title="Gestisci elenco alloggiamenti / scaffali (aggiungi, modifica, elimina)"
                    >
                      <Settings className="h-2.5 w-2.5" /> Gestisci
                    </button>
                  </div>
                  <select
                    value={collocazione}
                    onChange={(e) => setCollocazione(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="">-- Seleziona Alloggiamento --</option>
                    {Array.from(new Set([...collocazioniList, ...(collocazione ? [collocazione] : [])])).map((c, i) => (
                      <option key={i} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1">Costo Acquisto (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="es. 45.50"
                    value={costo}
                    onChange={(e) => setCosto(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-bold"
                  />
                </div>
              </div>

              {/* SCHEDA A SCOMPARSA: PREPARAZIONE DILUIZIONE / SOLUZIONE DI LAVORO (OPZIONALE) */}
              <ReagenteDiluizionePanel
                value={diluizione}
                onChange={setDiluizione}
                reagentiDisponibili={reagenti.filter(r => !editingReagente || r.id !== editingReagente.id)}
                onApplyFinalVolumeToBottle={handleApplyDilutionVolumeToBottle}
                onApplyExpiryToBottle={(iso) => {
                  if (iso) setDataScadenzaChiusa(iso);
                }}
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingReagente(null);
                    resetFormState();
                  }}
                  className="px-4 py-1.5 border border-slate-200 text-slate-600 rounded-lg text-xs cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition cursor-pointer shadow-sm"
                >
                  Salva Modifiche Reagente
                </button>
              </div>
            </form>
          </motion.div>
        ) : showAddForm ? (
          /* FORM REGISTRAZIONE NUOVO REAGENTE */
          <motion.div
            key="add-reagent"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="bg-white p-6 rounded-xl border border-slate-200 shadow-md max-w-4xl mx-auto text-xs"
          >
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-100">
              <h4 className="font-extrabold text-sm text-slate-800 font-sans uppercase tracking-wider flex items-center gap-1.5">
                <Plus className="h-4 w-4 text-indigo-600" />
                Caricamento / Check-in Flacone Reagente
              </h4>
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  resetFormState();
                }}
                className="text-slate-400 hover:text-slate-600 font-bold cursor-pointer"
              >
                Annulla
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div className="p-3.5 bg-rose-50 border border-rose-150 rounded-xl text-xs font-semibold text-rose-700 animate-fadeIn flex items-center gap-2">
                  <span className="font-extrabold text-sm">&bull;</span>
                  <span>{formError}</span>
                </div>
              )}

              {/* RIGA 1: Numero Progressivo & Tipologia */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1 flex items-center gap-1">
                    <Hash className="h-3.5 w-3.5 text-indigo-500" /> N. Progressivo *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    placeholder="es. 1"
                    value={numeroProgressivo}
                    onChange={(e) => {
                      setNumeroProgressivo(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    className={`w-full px-3 py-1.5 border rounded-lg text-xs font-mono font-bold focus:outline-none focus:ring-2 ${
                      duplicateProgressivoReagente
                        ? 'border-rose-400 bg-rose-50 text-rose-900 focus:ring-rose-500'
                        : 'border-slate-200 focus:ring-indigo-500'
                    }`}
                  />
                  {duplicateProgressivoReagente && (
                    <div className="mt-1 p-1.5 bg-rose-50 border border-rose-200 rounded-lg text-[10px] text-rose-800 leading-snug space-y-1">
                      <div className="font-bold">
                        ⚠️ {formatProgCode(parseInt(numeroProgressivo, 10))} già usato da &ldquo;{duplicateProgressivoReagente.nome}&rdquo;
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setNumeroProgressivo(nextProgressivo.toString());
                          setFormError(null);
                        }}
                        className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded text-[9.5px] font-bold cursor-pointer transition"
                      >
                        Usa libero {formatProgCode(nextProgressivo)}
                      </button>
                    </div>
                  )}
                </div>
                <div className="md:col-span-3">
                  <label className="block text-slate-600 font-bold uppercase mb-1 flex items-center justify-between">
                    <span>Tipologia Reagente</span>
                    <button
                      type="button"
                      onClick={() => setActiveDropdownManager('tipologia')}
                      className="text-[10px] text-indigo-600 hover:underline flex items-center gap-0.5 cursor-pointer font-bold"
                    >
                      <Settings className="h-3 w-3" /> Gestisci Voci
                    </button>
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={tipologia}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTipologia(val);
                        if (val.includes('CRM') || val.includes('Materiale di Riferimento')) {
                          setIsCRM(true);
                          if (!codiceMR && suggestedNextMR) {
                            setCodiceMR(suggestedNextMR);
                          }
                        }
                      }}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold bg-slate-50 focus:ring-2 focus:ring-indigo-500"
                    >
                      {Array.from(new Set([...tipologieList, tipologia])).filter(t => t && t !== 'Altro').map(t => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                      <option value="Altro">Altro (Specifica)</option>
                    </select>
                    {tipologia === 'Altro' && (
                      <input
                        type="text"
                        placeholder="Specifica tipologia..."
                        value={customTipologia}
                        onChange={(e) => setCustomTipologia(e.target.value)}
                        className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500"
                        required
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* BOX SPECIALE PER CRM (MATERIALE DI RIFERIMENTO) */}
              {(isCRM || tipologia.includes('CRM') || tipologia.includes('Materiale di Riferimento')) && (
                <div className="p-3.5 bg-purple-50/80 border border-purple-200 rounded-xl space-y-2 animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-purple-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-purple-600" />
                      Codice Identificativo Materiale di Riferimento (CRM)
                    </span>
                    <label className="text-[11px] font-semibold text-purple-700 flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isCRM}
                        onChange={(e) => setIsCRM(e.target.checked)}
                        className="rounded text-purple-600"
                      />
                      Attivo come CRM
                    </label>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
                    <div>
                      <input
                        type="text"
                        placeholder="es. MR 001, MR 015, MR-24/01"
                        value={codiceMR}
                        onChange={(e) => setCodiceMR(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-purple-300 rounded-lg text-xs font-mono font-bold text-purple-950 focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div className="text-[10px] text-purple-800 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold">Ultimi 5 MR caricati:</span>
                        {crmRecentCodes.length === 0 ? (
                          <span className="text-purple-400 italic">Nessun MR registrato</span>
                        ) : (
                          crmRecentCodes.map(code => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => setCodiceMR(code)}
                              className="px-2 py-0.5 bg-white border border-purple-200 text-purple-800 hover:bg-purple-100 rounded font-mono font-bold cursor-pointer transition shadow-2xs"
                              title="Clicca per inserire questo codice"
                            >
                              {code}
                            </button>
                          ))
                        )}
                      </div>
                      {suggestedNextMR && (
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <span className="font-bold text-emerald-800">Prossimo suggerito:</span>
                          <button
                            type="button"
                            onClick={() => setCodiceMR(suggestedNextMR)}
                            className="px-2 py-0.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 rounded font-mono font-black cursor-pointer transition"
                            title="Clicca per inserire il prossimo progressivo MR automatico"
                          >
                            {suggestedNextMR} (Applica)
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* RIGA 2: Nome Commerciale, Marca, Fornitore, Lotto */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1">Nome Commerciale Reagente *</label>
                  <input
                    type="text"
                    required
                    placeholder="es. Acido Cloridrico 37% / Soluzione Standard"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-slate-600 font-bold uppercase">Marca Produttore</label>
                    <button
                      type="button"
                      onClick={() => setActiveDropdownManager('marca')}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-0.5 cursor-pointer"
                      title="Gestisci elenco marche produttori (aggiungi, modifica, elimina)"
                    >
                      <Settings className="h-2.5 w-2.5" /> Gestisci
                    </button>
                  </div>
                  <select
                    value={marca}
                    onChange={(e) => setMarca(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="">-- Seleziona Marca --</option>
                    {Array.from(new Set([...marcheList, ...(marca ? [marca] : [])])).map((m, i) => (
                      <option key={i} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-slate-600 font-bold uppercase">Fornitore</label>
                    <button
                      type="button"
                      onClick={() => setActiveDropdownManager('fornitore')}
                      className="text-[10px] text-blue-600 hover:text-blue-800 font-bold flex items-center gap-0.5"
                      title="Gestisci elenco fornitori (aggiungi, modifica, elimina)"
                    >
                      <Settings className="h-2.5 w-2.5" /> Gestisci
                    </button>
                  </div>
                  <select
                    value={fornitore}
                    onChange={(e) => setFornitore(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="">-- Seleziona Fornitore --</option>
                    {fornitoriList.map((f, i) => (
                      <option key={i} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1">Lotto di Produzione *</label>
                  <input
                    type="text"
                    placeholder="es. L24115A"
                    value={lotto}
                    onChange={(e) => setLotto(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-mono font-semibold"
                  />
                </div>
              </div>

              {/* RIGA 3: Date Acquisto, Apertura e Scadenze Chiusa & Aperta */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider block">
                  Tracciamento Date & Scadenze con Allerte Automatiche
                </span>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-slate-700 font-bold uppercase mb-1 flex items-center gap-1 text-[10px]">
                      <Calendar className="h-3 w-3 text-slate-500" /> Data di Acquisto *
                    </label>
                    <input
                      type="date"
                      required
                      value={dataAcquisto}
                      onChange={(e) => setDataAcquisto(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-bold uppercase mb-1 flex items-center gap-1 text-[10px]">
                      <Clock className="h-3 w-3 text-slate-500" /> Data di Apertura
                    </label>
                    <input
                      type="date"
                      value={dataApertura}
                      onChange={(e) => setDataApertura(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-amber-900 font-black uppercase mb-1 flex items-center gap-1 text-[10px]" title="Allerta automatica se in scadenza entro 30 giorni o scaduta">
                      <ShieldAlert className="h-3 w-3 text-amber-600" /> Scadenza Conf. Chiusa *
                    </label>
                    <input
                      type="date"
                      required
                      value={dataScadenzaChiusa}
                      onChange={(e) => setDataScadenzaChiusa(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg text-xs bg-amber-50/30 font-semibold"
                    />
                    <span className="text-[9px] text-amber-700 block mt-0.5">Allerta automatica (≤ 30 gg)</span>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-rose-900 font-black uppercase flex items-center gap-1 text-[10px]" title="Allerta automatica a confezione aperta">
                        <Flame className="h-3 w-3 text-rose-600" /> Scadenza Conf. Aperta
                      </label>
                      <div className="flex items-center gap-1">
                        {[3, 6, 12].map(m => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setDataScadenzaAperta(addMonthsToDate(dataApertura, m))}
                            className="px-1.5 py-0.2 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded text-[8.5px] font-black transition cursor-pointer"
                            title={`Imposta a +${m} mesi dalla data di apertura (o da oggi)`}
                          >
                            +{m}m
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="date"
                      value={dataScadenzaAperta}
                      onChange={(e) => setDataScadenzaAperta(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-rose-300 rounded-lg text-xs bg-rose-50/30 font-semibold"
                    />
                    <span className="text-[9px] text-rose-700 block mt-0.5">Allerta automatica a conf. aperta</span>
                  </div>
                </div>

                {/* Rivalidazione */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                  <div>
                    <label className="block text-slate-700 font-bold uppercase mb-1 text-[10px] flex items-center gap-1">
                      <RefreshCw className="h-3 w-3 text-indigo-500" /> Data Ultima Rivalidazione
                    </label>
                    <input
                      type="date"
                      value={dataUltimaRivalidazione}
                      onChange={(e) => setDataUltimaRivalidazione(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-indigo-900 font-black uppercase mb-1 text-[10px] flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-indigo-600" /> Data Nuova Scadenza (Post-Rivalidazione)
                    </label>
                    <input
                      type="date"
                      value={dataNuovaScadenza}
                      onChange={(e) => setDataNuovaScadenza(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-indigo-300 rounded-lg text-xs bg-indigo-50/40 font-bold text-indigo-950"
                    />
                  </div>
                </div>
              </div>

              {/* RIGA 4: Menu a discesa configurabili (Conservazione, Applicazione, Certificato) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Thermometer className="h-3 w-3 text-emerald-600" /> Conservazione
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveDropdownManager('condizioni')}
                      className="text-[10px] text-indigo-600 hover:underline flex items-center gap-0.5 cursor-pointer font-bold"
                    >
                      <Settings className="h-3 w-3" /> Gestisci
                    </button>
                  </label>
                  <select
                    value={condizioniConservazione}
                    onChange={(e) => setCondizioniConservazione(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="">-- Seleziona Condizioni --</option>
                    {condizioniList.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Briefcase className="h-3 w-3 text-purple-600" /> Applicazione (Ambito)
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveDropdownManager('applicazione')}
                      className="text-[10px] text-indigo-600 hover:underline flex items-center gap-0.5 cursor-pointer font-bold"
                    >
                      <Settings className="h-3 w-3" /> Gestisci
                    </button>
                  </label>
                  <select
                    value={applicazione}
                    onChange={(e) => setApplicazione(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="">-- Seleziona Ambito --</option>
                    {applicazioniList.map(a => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <FileCheck className="h-3 w-3 text-amber-600" /> Certificato
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveDropdownManager('certificato')}
                      className="text-[10px] text-indigo-600 hover:underline flex items-center gap-0.5 cursor-pointer font-bold"
                    >
                      <Settings className="h-3 w-3" /> Gestisci
                    </button>
                  </label>
                  <select
                    value={certificato}
                    onChange={(e) => setCertificato(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="">-- Seleziona Certificato --</option>
                    {certificatiList.map(cert => (
                      <option key={cert} value={cert}>{cert}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* RIGA 5: Quantità Iniziale, Quantità Disponibile, Unità, Soglia, Collocazione, Costo */}
              <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
                <div>
                  <label
                    className="block text-slate-600 font-bold uppercase mb-1"
                    title="Quantità originaria della confezione all'acquisto, usata per calcolare il valore residuo effettivo dopo i consumi"
                  >
                    Qty Iniziale Conf.
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="es. 1000"
                    value={quantitaInizialeInput}
                    onChange={(e) => setQuantitaInizialeInput(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1">Quantità Disponibile *</label>
                  <input
                    type="number"
                    required
                    step="any"
                    placeholder="es. 1000"
                    value={quantita}
                    onChange={(e) => setQuantita(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1">Unità di Misura *</label>
                  <select
                    value={unita}
                    onChange={(e) => setUnita(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white text-xs"
                  >
                    <option value="ml">ml (Millilitri)</option>
                    <option value="l">l (Litri)</option>
                    <option value="g">g (Grammi)</option>
                    <option value="mg">mg (Milligrammi)</option>
                    <option value="kg">kg (Chilogrammi)</option>
                    <option value="confezioni">Confezioni / Flaconi</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1">Livello Sotto Scorta *</label>
                  <input
                    type="number"
                    required
                    step="any"
                    placeholder="es. 250"
                    value={soglia}
                    onChange={(e) => setSoglia(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold"
                  />
                </div>
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-slate-600 font-bold uppercase">Alloggiamento / Scaffale</label>
                    <button
                      type="button"
                      onClick={() => setActiveDropdownManager('collocazione')}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-0.5 cursor-pointer"
                      title="Gestisci elenco alloggiamenti / scaffali (aggiungi, modifica, elimina)"
                    >
                      <Settings className="h-2.5 w-2.5" /> Gestisci
                    </button>
                  </div>
                  <select
                    value={collocazione}
                    onChange={(e) => setCollocazione(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="">-- Seleziona Alloggiamento --</option>
                    {Array.from(new Set([...collocazioniList, ...(collocazione ? [collocazione] : [])])).map((c, i) => (
                      <option key={i} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1">Costo Acquisto (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="es. 45.50"
                    value={costo}
                    onChange={(e) => setCosto(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-bold"
                  />
                </div>
              </div>

              {/* SCHEDA A SCOMPARSA: PREPARAZIONE DILUIZIONE / SOLUZIONE DI LAVORO (OPZIONALE) */}
              <ReagenteDiluizionePanel
                value={diluizione}
                onChange={setDiluizione}
                reagentiDisponibili={reagenti.filter(r => !editingReagente || r.id !== editingReagente.id)}
                onApplyFinalVolumeToBottle={handleApplyDilutionVolumeToBottle}
                onApplyExpiryToBottle={(iso) => {
                  if (iso) setDataScadenzaChiusa(iso);
                }}
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddForm(false);
                    resetFormState();
                  }}
                  className="px-4 py-1.5 border border-slate-200 text-slate-600 rounded-lg text-xs cursor-pointer"
                >
                  Indietro
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg text-xs font-bold transition cursor-pointer shadow-sm"
                  id="submit-new-reagente"
                >
                  Registra Reagente in Inventario
                </button>
              </div>
            </form>
          </motion.div>
        ) : (
          /* LISTA REAGENTI */
          <motion.div
            key="list"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            {filteredReagenti.length === 0 ? (
              <div className="col-span-3 text-center py-20 bg-white border border-slate-200 rounded-xl text-slate-400">
                Nessun reagente soddisfa i criteri di ricerca corrente.
              </div>
            ) : (
              filteredReagenti.map(reag => {
                const status = getReagenteStatus(reag);
                const isAdjusting = adjustQtyId === reag.id;
                const progDisplay = reag.numeroProgressivo || (reagenti.indexOf(reag) + 1);

                return (
                  <div
                    key={reag.id}
                    className={`bg-white border rounded-xl p-5 shadow-sm hover:shadow transition flex flex-col justify-between ${
                      status.scaduto || status.inScadenza
                        ? 'border-red-200 bg-red-50/15 shadow-red-50/20'
                        : status.sottoScorta
                        ? 'border-amber-200 bg-amber-50/10'
                        : 'border-slate-200'
                    }`}
                  >
                    <div>
                      {/* Badge di Stato & Progressivo in alto */}
                      <div className="flex justify-between items-start gap-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {/* Badge Numero Progressivo */}
                          <span className="text-[10px] font-black text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md font-mono flex items-center gap-0.5 shadow-2xs">
                            <Hash className="h-3 w-3" />
                            {progDisplay.toString().padStart(3, '0')}
                          </span>

                          {/* Badge CRM se presente */}
                          {reag.codiceMR && (
                            <span className="text-[10px] font-black text-purple-800 bg-purple-100 border border-purple-300 px-2 py-0.5 rounded-md font-mono flex items-center gap-1 shadow-2xs" title="Materiale di Riferimento Certificato">
                              <Sparkles className="h-3 w-3 text-purple-600" />
                              {reag.codiceMR}
                            </span>
                          )}

                          {/* Allerte di Scadenza Distinte Chiusa / Aperta */}
                          {status.scadutoChiusa && (
                            <span className="text-[9px] font-extrabold text-red-700 bg-red-100 border border-red-200 px-2 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1">
                              <ShieldAlert className="h-3 w-3" /> SCADUTO (Conf. Chiusa)
                            </span>
                          )}
                          {!status.scadutoChiusa && status.inScadenzaChiusa && (
                            <span className="text-[9px] font-extrabold text-amber-800 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1">
                              <Clock className="h-3 w-3" /> Scade Chiusa ({status.daysToExpiryChiusa} gg)
                            </span>
                          )}
                          {status.scadutoAperta && (
                            <span className="text-[9px] font-extrabold text-red-800 bg-red-100 border border-red-300 px-2 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1">
                              <Flame className="h-3 w-3" /> SCADUTO (Conf. Aperta)
                            </span>
                          )}
                          {!status.scadutoAperta && status.inScadenzaAperta && (
                            <span className="text-[9px] font-extrabold text-rose-800 bg-rose-100 border border-rose-200 px-2 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1">
                              <Flame className="h-3 w-3" /> Scade Aperta ({status.daysToExpiryAperta} gg)
                            </span>
                          )}
                          {status.sottoScorta && (
                            <span className="text-[9px] font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1">
                              <AlertTriangle className="h-3 w-3" /> SOTTO SCORTA
                            </span>
                          )}
                          {!status.scaduto && !status.inScadenza && !status.sottoScorta && (
                            <span className="text-[9px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1">
                              <CheckCircle className="h-3 w-3" /> CONFORME
                            </span>
                          )}
                        </div>

                        {/* Azioni Elimina / Modifica / Ritiro */}
                        {reagDeletingId === reag.id ? (
                          <div className="flex items-center gap-1 bg-rose-50 p-1 rounded-lg border border-rose-150 animate-fadeIn shrink-0">
                            <span className="text-[9px] font-bold text-rose-700 px-1">Eliminare?</span>
                            <button
                              onClick={() => {
                                onDeleteReagente(reag.id);
                                setReagDeletingId(null);
                              }}
                              className="bg-rose-600 text-white rounded px-1.5 py-0.5 text-[9px] font-bold cursor-pointer hover:bg-rose-700"
                            >
                              Sì
                            </button>
                            <button
                              onClick={() => setReagDeletingId(null)}
                              className="bg-white border border-slate-200 text-slate-500 rounded px-1.5 py-0.5 text-[9px] font-bold cursor-pointer hover:bg-slate-50"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => handleStartRetire(reag)}
                              className="text-slate-300 hover:text-emerald-600 transition p-1 cursor-pointer"
                              title="Ritira / Dismetti reagente negli anni"
                              id={`btn-retire-reag-${reag.id}`}
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleStartEdit(reag)}
                              className="text-slate-300 hover:text-blue-600 transition p-1 cursor-pointer"
                              title="Modifica Reagente"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setReagDeletingId(reag.id)}
                              className="text-slate-300 hover:text-red-600 transition p-1 cursor-pointer"
                              title="Elimina Reagente"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Nome e Tipologia Reagente */}
                      <div className="mt-2.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                            {reag.tipologia || 'Materiale di Consumo'}
                          </span>
                        </div>
                        <h4 className="font-extrabold text-slate-900 text-sm leading-snug mt-0.5">
                          {reag.nome}
                        </h4>
                      </div>

                      {/* Griglia Dettaglio Parametri Chimici e Operativi */}
                      <div className="mt-3 grid grid-cols-2 gap-y-2 gap-x-3 text-[11px] text-slate-600 border-t border-slate-100 pt-2.5">
                        <div>
                          <strong className="text-slate-400 block tracking-wide uppercase text-[8.5px]">Produttore & Lotto</strong>
                          <span className="font-medium">{reag.marcaProduttore || 'Generico'}</span>
                          {reag.fornitore && (
                            <span className="block text-[10px] text-blue-700 font-semibold truncate" title={`Fornitore: ${reag.fornitore}`}>
                              Forn: {reag.fornitore}
                            </span>
                          )}
                          <span className="block font-mono text-[10px] text-slate-500">Lotto: {reag.lotto}</span>
                        </div>

                        <div>
                          <strong className="text-slate-400 block tracking-wide uppercase text-[8.5px]">Date Acquisto & Apertura</strong>
                          <span className="block font-medium">Acquisto: {reag.dataAcquisto || (reag.annoAcquisto ? `Anno ${reag.annoAcquisto}` : 'N/D')}</span>
                          <span className="block text-[10px] text-slate-500">
                            Apertura: {reag.dataApertura ? reag.dataApertura : 'Non aperto'}
                          </span>
                        </div>

                        <div>
                          <strong className="text-slate-400 block tracking-wide uppercase text-[8.5px]">Scadenza Conf. Chiusa</strong>
                          <span className={`font-mono font-bold ${status.scadutoChiusa || status.inScadenzaChiusa ? 'text-amber-700' : 'text-slate-700'}`}>
                            {reag.dataScadenzaChiusa || reag.dataScadenza || 'N/D'}
                          </span>
                        </div>

                        <div>
                          <strong className="text-slate-400 block tracking-wide uppercase text-[8.5px]">Scadenza Conf. Aperta</strong>
                          <span className={`font-mono font-bold ${status.scadutoAperta || status.inScadenzaAperta ? 'text-rose-700' : 'text-slate-700'}`}>
                            {reag.dataScadenzaAperta || 'Non impostata'}
                          </span>
                        </div>

                        {/* Scheda Preparazione Diluizione / Soluzione di Lavoro (se presente) */}
                        {reag.preparazioneDiluizione?.attiva && (() => {
                          const dil = reag.preparazioneDiluizione;
                          return (
                            <div className="col-span-2 bg-cyan-50/75 p-2.5 rounded-lg border border-cyan-200 space-y-1">
                              <div className="flex items-center justify-between gap-1 flex-wrap">
                                <strong className="text-cyan-950 tracking-wide uppercase text-[8.5px] font-black flex items-center gap-1">
                                  🧪 Soluzione Diluita / Preparata
                                </strong>
                                {(dil.concentrazioneFinale || dil.fattoreDiluizione) && (
                                  <span className="px-1.5 py-0.5 bg-cyan-600 text-white rounded text-[9px] font-mono font-bold">
                                    {dil.concentrazioneFinale
                                      ? `C₂: ${dil.concentrazioneFinale} ${dil.unitaConcentrazioneFinale || dil.unitaConcentrazione || ''}`.trim()
                                      : ''}
                                    {dil.concentrazioneFinale && dil.fattoreDiluizione ? ' · ' : ''}
                                    {dil.fattoreDiluizione || ''}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-cyan-950 space-y-0.5 leading-snug">
                                {(dil.reagenteMadreNome || dil.volumePrelevato) && (
                                  <div>
                                    <span className="font-bold text-cyan-900">Madre:</span>{' '}
                                    {dil.reagenteMadreNome || 'Standard'}
                                    {dil.reagenteMadreLotto ? ` (Lotto ${dil.reagenteMadreLotto})` : ''}
                                    {dil.concentrazioneIniziale ? ` · C₁ ${dil.concentrazioneIniziale} ${dil.unitaConcentrazione || ''}` : ''}
                                  </div>
                                )}
                                {(dil.volumePrelevato || dil.volumeFinale || dil.solventeNome) && (
                                  <div>
                                    <span className="font-bold text-cyan-900">Diluizione:</span>{' '}
                                    {dil.volumePrelevato ? `${dil.volumePrelevato} ${dil.unitaVolumePrelevato || 'mL'}` : ''}
                                    {dil.volumePrelevato && dil.volumeFinale ? ' → ' : ''}
                                    {dil.volumeFinale ? `${dil.volumeFinale} ${dil.unitaVolumeFinale || 'mL'}` : ''}
                                    {dil.solventeNome ? ` in ${dil.solventeNome}` : ''}
                                    {dil.solventeLotto ? ` (Lotto ${dil.solventeLotto})` : ''}
                                  </div>
                                )}
                                {(dil.dataPreparazione || dil.operatorePreparazione || dil.vetreriaStrumenti) && (
                                  <div className="text-[9.5px] text-cyan-900/80">
                                    {dil.dataPreparazione ? `Prep. ${dil.dataPreparazione}` : ''}
                                    {dil.operatorePreparazione ? ` · Op. ${dil.operatorePreparazione}` : ''}
                                    {dil.vetreriaStrumenti ? ` · ${dil.vetreriaStrumenti}` : ''}
                                  </div>
                                )}
                                {dil.notePreparazione && (
                                  <div className="text-[9.5px] italic text-cyan-900/80">
                                    {dil.notePreparazione}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Rivalidazione (se presente) */}
                        {(reag.dataUltimaRivalidazione || reag.dataNuovaScadenza) && (
                          <div className="col-span-2 bg-indigo-50/70 p-2 rounded-lg border border-indigo-200">
                            <strong className="text-indigo-900 block tracking-wide uppercase text-[8.5px] font-black flex items-center gap-1">
                              <RefreshCw className="h-3 w-3 text-indigo-600" /> Dati Rivalidazione
                            </strong>
                            <div className="flex justify-between items-center text-[10.5px] text-indigo-950 font-medium mt-0.5">
                              <span>Ultima: <strong>{reag.dataUltimaRivalidazione || 'N/D'}</strong></span>
                              <span>Nuova Scadenza: <strong className="font-bold text-indigo-700">{reag.dataNuovaScadenza || 'N/D'}</strong></span>
                            </div>
                          </div>
                        )}

                        <div>
                          <strong className="text-slate-400 block tracking-wide uppercase text-[8.5px] flex items-center gap-1">
                            <Thermometer className="h-2.5 w-2.5 text-emerald-600" /> Conservazione
                          </strong>
                          <span className="text-[10px] text-slate-700 font-medium truncate block" title={reag.condizioniConservazione}>
                            {reag.condizioniConservazione || 'Ambiente Standard'}
                          </span>
                        </div>

                        <div>
                          <strong className="text-slate-400 block tracking-wide uppercase text-[8.5px] flex items-center gap-1">
                            <Briefcase className="h-2.5 w-2.5 text-purple-600" /> Applicazione
                          </strong>
                          <span className="text-[10px] text-slate-700 font-medium truncate block" title={reag.applicazione}>
                            {reag.applicazione || 'Uso Generale'}
                          </span>
                        </div>

                        <div>
                          <strong className="text-slate-400 block tracking-wide uppercase text-[8.5px] flex items-center gap-1">
                            <FileCheck className="h-2.5 w-2.5 text-amber-600" /> Certificato
                          </strong>
                          <span className="text-[10px] text-slate-700 font-medium truncate block" title={reag.certificato}>
                            {reag.certificato || 'N/D'}
                          </span>
                        </div>

                        {(() => {
                          const valRes = computeReagenteResidualValuation(reag, reagentiRitirati);
                          const hasConsumo = valRes.qtyInizialeEffettiva > 0 && valRes.qtyAttuale !== valRes.qtyInizialeEffettiva;
                          return (
                            <div>
                              <strong className="text-slate-400 block tracking-wide uppercase text-[8.5px]">Alloggiamento &amp; Costo</strong>
                              <span className="text-[10.5px] text-slate-700 font-medium block truncate" title={reag.collocazione}>
                                {reag.collocazione || 'Laboratorio'}
                              </span>
                              <span className="text-[10px] font-bold text-emerald-800 font-mono block">
                                Acq. € {valRes.costoAcquisto.toFixed(2)}
                              </span>
                              {hasConsumo && valRes.costoAcquisto > 0 && (
                                <span
                                  className="text-[10px] font-extrabold text-indigo-700 font-mono block"
                                  title={`Valore effettivo residuo basato su ${valRes.qtyAttuale} / ${valRes.qtyInizialeEffettiva} ${reag.unitaMisura}`}
                                >
                                  Residuo € {valRes.valoreResiduo.toFixed(2)} ({valRes.percentualeResidua.toFixed(0)}%)
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Stato Quantita Quantometrico e Tasti di adeguamento veloce */}
                    <div className="mt-5 border-t border-slate-100 pt-3 flex flex-col gap-2 bg-slate-50/80 p-3 rounded-lg -mx-5 -mb-5 mt-4">
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-slate-500 font-bold">Giacenza Disponibile:</span>
                        <span className={`text-sm font-extrabold ${status.sottoScorta ? 'text-amber-600' : 'text-slate-800'}`}>
                          {reag.quantitaDisponibile}
                          {reag.quantitaIniziale && reag.quantitaIniziale > 0 && reag.quantitaIniziale !== reag.quantitaDisponibile && (
                            <span className="text-[11px] font-semibold text-slate-400"> / {reag.quantitaIniziale}</span>
                          )}{' '}
                          {reag.unitaMisura}
                        </span>
                      </div>

                      <div className="text-[10px] text-slate-400 font-medium">
                        Soglia minima di attenzione: {reag.livelloSottoScorta} {reag.unitaMisura}
                      </div>

                      {/* Pulsanti consumo / rabbocco rapido */}
                      <div className="mt-1">
                        {isAdjusting ? (
                          <div className="flex gap-1">
                            <input
                              type="number"
                              required
                              placeholder="Qty"
                              value={adjustAmount}
                              onChange={(e) => setAdjustAmount(e.target.value)}
                              className="w-16 px-1.5 py-0.5 text-xs bg-white border border-slate-200 rounded text-center outline-none"
                            />
                            <button
                              onClick={() => handleAdjustQuantity(reag.id, true)}
                              className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold"
                            >
                              Carica
                            </button>
                            <button
                              onClick={() => handleAdjustQuantity(reag.id, false)}
                              className="px-2 py-0.5 bg-indigo-400 hover:bg-indigo-500 text-white rounded text-[10px] font-bold"
                            >
                              Consuma
                            </button>
                            <button
                              onClick={() => setAdjustQtyId(null)}
                              className="px-1.5 py-0.5 bg-slate-200 text-slate-600 rounded text-[10px]"
                            >
                              Annulla
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => { setAdjustQtyId(reag.id); setAdjustAmount(''); }}
                            className="w-full text-center py-1 bg-white border border-slate-300 hover:bg-slate-100 text-[10px] font-bold text-slate-700 rounded transition"
                          >
                            Aggiorna Stock / Rabbocca o Consuma
                          </button>
                        )}
                      </div>
                    </div>

                  </div>
                );
              })
            )}
          </motion.div>
        )}

      </AnimatePresence>
        </>
      ) : (
        <div className="space-y-6">
          {/* 1. SEZIONE MODIFICA RECORD RITIRATO (se attivo) */}
          {editingRetirato && (
            <motion.div
              key="edit-retired-form"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="bg-white p-6 rounded-xl border border-blue-200 bg-blue-50/5 shadow-md max-w-3xl mx-auto text-xs space-y-4"
            >
              <div className="flex justify-between items-center pb-2 border-b border-blue-150">
                <h4 className="font-extrabold text-sm text-blue-800 flex items-center gap-1.5 font-sans uppercase tracking-wider">
                  <Edit className="h-4 w-4" /> Correggi Dati Record Ritirato / Storico
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setEditingRetirato(null);
                    setFormError(null);
                  }}
                  className="text-slate-400 hover:text-slate-600 font-bold cursor-pointer font-sans"
                >
                  Annulla
                </button>
              </div>

              <form onSubmit={handleEditRetiratoSubmit} className="space-y-4">
                {formError && (
                  <div className="p-3 bg-rose-50 border border-rose-150 rounded-xl text-xs font-semibold text-rose-700 animate-fadeIn flex items-center gap-2">
                    <span className="font-extrabold text-sm">&bull;</span>
                    <span>{formError}</span>
                  </div>
                )}

                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-slate-700 font-semibold text-xs leading-none">
                  Modifica inserimento retroattivo per: <strong>{editingRetirato.nome}</strong> [Lotto: {editingRetirato.lotto || 'N/D'}]
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-slate-600 font-bold uppercase mb-1">
                      Quantità Ritirata ({editingRetirato.unitaMisura}) *
                    </label>
                    <input
                      type="number"
                      required
                      step="any"
                      value={editRetireQty}
                      onChange={(e) => setEditRetireQty(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 font-bold uppercase mb-1">
                      Anno di Ritiro *
                    </label>
                    <input
                      type="number"
                      required
                      min="1900"
                      max="2100"
                      value={editRetireYear}
                      onChange={(e) => setEditRetireYear(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-sans"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 font-bold uppercase mb-1">
                      Valore Economico Ritiro (€) *
                    </label>
                    <input
                      type="number"
                      required
                      step="0.01"
                      value={editRetireCosto}
                      onChange={(e) => setEditRetireCosto(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-sans font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 font-bold uppercase mb-1">
                      Motivo del Ritiro *
                    </label>
                    <select
                      value={editRetireMotivo}
                      onChange={(e) => setEditRetireMotivo(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white text-xs text-slate-800"
                    >
                      <option value="Consumato">Consumato per Analisi</option>
                      <option value="Scaduto">Scaduto / Smaltito</option>
                      <option value="Danneggiato">Danneggiato / Contaminato</option>
                      <option value="Ritirato">Ritirato dal Commercio</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRetirato(null);
                      setFormError(null);
                    }}
                    className="px-4 py-1.5 border border-slate-200 text-slate-600 rounded-lg text-xs cursor-pointer font-semibold"
                  >
                    Annulla
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition cursor-pointer"
                  >
                    Salva Correzione Storico
                  </button>
                </div>
              </form>
            </motion.div>
          )}

          {/* 2. RIEPILOGO COSTI RITIRATI PER ANNO */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Card Costo Totale Storico */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
              <div>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-slate-400 block mb-1">
                  Valore Totale Reagenti Dismessi
                </span>
                <h4 className="text-2xl font-extrabold text-slate-800 font-sans">
                  € {retiredStats.totalCost.toFixed(2)}
                </h4>
              </div>
              <div className="mt-4 text-xs text-slate-500 bg-slate-50 p-2.5 border border-slate-100 rounded-lg flex items-center gap-1.5">
                <Info className="h-4 w-4 text-sky-500 shrink-0" />
                <span>
                  Valore complessivo calcolato su <strong>{retiredStats.totalCount}</strong> lotti / prelievi d'inventario archiviati negli anni.
                </span>
              </div>
            </div>

            {/* Card Ripartizione Costo per Anno */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs md:col-span-2">
              <span className="text-[10px] uppercase font-semibold tracking-wider text-slate-400 block mb-2.5">
                Valore Economico Dismesso o Consumato per Anno di Esercizio
              </span>
              
              {Object.keys(retiredStats.byYear).length === 0 ? (
                <div className="text-center py-6 text-slate-400 text-xs font-medium">
                  Nessun prelievo o dismissione stoccata storicamente.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                  {Object.entries(retiredStats.byYear)
                    .sort((a, b) => Number(b[0]) - Number(a[0]))
                    .map(([year, cost]) => (
                      <div key={year} className="bg-slate-50 border border-slate-100 p-3 rounded-lg flex flex-col justify-between">
                        <div className="flex items-center gap-1 text-slate-500 font-bold text-xs">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          <span>Anno {year}</span>
                        </div>
                        <span className="text-md font-extrabold text-slate-800 block mt-2 text-indigo-600">
                          € {(cost as number).toFixed(2)}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* 3. FILTRO & LISTA COMPLETA RIGHE RITIRATE */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h4 className="font-extrabold text-xs text-slate-800 uppercase tracking-wide">
                  Registro Storico dei Reagenti Ritiranti negli Anni
                </h4>
                <p className="text-[10px] text-slate-400">Inserimenti storici retrospettivi dei reagenti scaricati dal magazzino negli anni passati</p>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cerca per nome, lotto, formula o motivo..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-3 py-1 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            {filteredRitirati.length === 0 ? (
              <div className="text-center py-16 text-slate-400 text-xs">
                Nessun record di dismissione corrisponde ai parametri cercati.
              </div>
            ) : (
              <div className="overflow-x-auto text-[11px]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100/60 text-[9px] uppercase font-bold text-slate-500 border-b border-slate-200">
                      <th className="p-3">Data & Anno</th>
                      <th className="p-3">Nome Commerciale</th>
                      <th className="p-3">Dettagli Chimici</th>
                      <th className="p-3">Quantità Dismessa</th>
                      <th className="p-3 text-right">Costo Relativo</th>
                      <th className="p-3">Motivazione</th>
                      <th className="p-3 text-center">Azioni Correzione</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-700">
                    {filteredRitirati.map(rr => (
                      <tr key={rr.id} className="hover:bg-slate-50/50 transition">
                        <td className="p-3 whitespace-nowrap">
                          <span className="font-mono text-[10px] text-slate-550 block">{rr.dataRitiro}</span>
                          <span className="inline-block bg-slate-200 text-slate-800 rounded px-1.5 py-0.5 text-[9px] font-bold mt-0.5">
                            Anno {rr.annoRitiro}
                          </span>
                        </td>
                        <td className="p-3 font-bold text-slate-900">
                          {rr.nome}
                          {rr.lotto && (
                            <span className="block font-mono text-[9px] text-slate-400 font-normal">Lotto: {rr.lotto}</span>
                          )}
                        </td>
                        <td className="p-3">
                          {rr.formulaChimica && (
                            <span className="font-mono text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1 py-0.5 rounded leading-none">
                              {rr.formulaChimica}
                            </span>
                          )}
                          {rr.marcaProduttore && (
                            <span className="block text-[9px] text-slate-400 mt-1">{rr.marcaProduttore}</span>
                          )}
                          {rr.fornitore && (
                            <span className="block text-[9px] text-blue-600 font-medium">Forn: {rr.fornitore}</span>
                          )}
                        </td>
                        <td className="p-3 font-semibold text-slate-800">
                          {rr.quantitaRitirata} {rr.unitaMisura}
                        </td>
                        <td className="p-3 font-extrabold text-slate-800 text-right whitespace-nowrap">
                          € {(rr.costoRitirato || 0).toFixed(2)}
                        </td>
                        <td className="p-3">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-bold ${
                            rr.motivo === 'Consumato'
                              ? 'bg-emerald-200 text-emerald-800'
                              : rr.motivo === 'Scaduto'
                              ? 'bg-amber-150 text-amber-800'
                              : rr.motivo === 'Danneggiato'
                              ? 'bg-rose-150 text-rose-800'
                              : 'bg-slate-200 text-slate-800'
                          }`}>
                            {rr.motivo}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => handleStartEditRetirato(rr)}
                              className="text-blue-600 hover:text-blue-800 transition p-1 hover:bg-blue-50 rounded"
                              title="Modifica / Correggi Record"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                if (confirm(`Rimuovere questo record di ritiro dallo storico? (Attenzione: questa azione correggerà solo il registro e non ripristinerà la quantità in inventario)`)) {
                                  handleDeleteRetirato(rr.id);
                                }
                              }}
                              className="text-rose-600 hover:text-rose-800 transition p-1 hover:bg-rose-50 rounded"
                              title="Elimina Record dallo Storico"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODALE CONFERMA RITIRO / DISMISSIONE REAGENTE NEGLI ANNI */}
      {retiringReagente && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fadeIn">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden text-xs"
          >
            {/* Header Modale */}
            <div className="bg-slate-900 text-white px-5 py-3.5 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Archive className="h-4 w-4 text-emerald-400" />
                <h4 className="font-extrabold text-sm uppercase tracking-wider font-sans">
                  Ritira / Dismetti Reagente
                </h4>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRetiringReagente(null);
                  setFormError(null);
                }}
                className="text-slate-400 hover:text-white transition cursor-pointer p-1"
                title="Chiudi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Riepilogo Reagente Selezionato */}
            <div className="px-5 pt-4 pb-2 bg-emerald-50/50 border-b border-emerald-100 flex flex-col gap-1 text-slate-700">
              <div className="flex items-center justify-between">
                <span className="font-black text-sm text-slate-900">{retiringReagente.nome}</span>
                {retiringReagente.formulaChimica && (
                  <span className="font-mono text-[11px] text-slate-500 font-bold bg-white px-2 py-0.5 rounded border border-slate-200">
                    {retiringReagente.formulaChimica}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
                <span>Marca: <strong>{retiringReagente.marcaProduttore || 'N/D'}</strong></span>
                {retiringReagente.fornitore && (
                  <span>Fornitore: <strong>{retiringReagente.fornitore}</strong></span>
                )}
                <span>Lotto: <strong className="font-mono">{retiringReagente.lotto || 'N/D'}</strong></span>
                <span>Giacenza attuale: <strong className="text-emerald-700">{retiringReagente.quantitaDisponibile} {retiringReagente.unitaMisura}</strong></span>
              </div>
            </div>

            {/* Form Operazione */}
            <form onSubmit={handleRetireSubmit} className="p-5 space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-center gap-2 animate-fadeIn">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                {/* Quantità da Ritirare */}
                <div>
                  <label className="block text-slate-700 font-bold uppercase mb-1">
                    Quantità da Ritirare ({retiringReagente.unitaMisura}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    max={retiringReagente.quantitaDisponibile}
                    min="0.0001"
                    value={retireQty}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRetireQty(val);
                      const numQty = parseFloat(val);
                      const valRes = computeReagenteResidualValuation(retiringReagente, reagentiRitirati);
                      const denom = valRes.qtyInizialeEffettiva > 0 ? valRes.qtyInizialeEffettiva : retiringReagente.quantitaDisponibile;
                      const baseCost = retiringReagente.costo || 0;
                      if (!isNaN(numQty) && numQty > 0 && denom > 0 && baseCost > 0) {
                        const propCost = (numQty / denom) * baseCost;
                        setRetireCosto(propCost.toFixed(2));
                      }
                    }}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    placeholder={`Max ${retiringReagente.quantitaDisponibile}`}
                  />
                  <span className="text-[10px] text-slate-500 block mt-0.5">
                    {parseFloat(retireQty) >= retiringReagente.quantitaDisponibile ? (
                      <span className="text-amber-700 font-bold">Dismissione totale del flacone</span>
                    ) : (
                      'Ritiro parziale (aggiorna la rimanenza)'
                    )}
                  </span>
                </div>

                {/* Anno di Ritiro */}
                <div>
                  <label className="block text-slate-700 font-bold uppercase mb-1">
                    Anno di Ritiro *
                  </label>
                  <input
                    type="number"
                    required
                    min="1990"
                    max="2100"
                    value={retireYear}
                    onChange={(e) => setRetireYear(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-sans font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    placeholder="es. 2026"
                  />
                  <span className="text-[10px] text-slate-500 block mt-0.5">Anno per bilancio e statistiche</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Valore / Quota Economica */}
                <div>
                  <label className="block text-slate-700 font-bold uppercase mb-1">
                    Valore Economico (€) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={retireCosto}
                    onChange={(e) => setRetireCosto(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-bold font-sans text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    placeholder="0.00"
                  />
                  <span className="text-[10px] text-slate-500 block mt-0.5">Costo sostenuto / ammortizzato</span>
                </div>

                {/* Motivo Ritiro */}
                <div>
                  <label className="block text-slate-700 font-bold uppercase mb-1">
                    Causale Ritiro *
                  </label>
                  <select
                    value={retireMotivo}
                    onChange={(e) => setRetireMotivo(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  >
                    <option value="Consumato">Consumato per Analisi</option>
                    <option value="Scaduto">Scaduto / Smaltito</option>
                    <option value="Danneggiato">Danneggiato / Contaminato</option>
                    <option value="Ritirato">Ritirato dal Commercio</option>
                  </select>
                </div>
              </div>

              {/* Azioni */}
              <div className="flex justify-end items-center gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setRetiringReagente(null);
                    setFormError(null);
                  }}
                  className="px-4 py-1.5 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-bold cursor-pointer transition"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Conferma Ritiro e Archivia
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
