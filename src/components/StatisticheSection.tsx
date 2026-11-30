import React, { useState, useMemo } from 'react';
import { Preventivo, Client, Prova, Pacchetto, AccettazioneCampione, Reagente, PraticaFatturazione } from '../types';
import { 
  BarChart as RechartsBarChart,
  Bar as RechartsBar,
  XAxis as RechartsXAxis,
  YAxis as RechartsYAxis,
  CartesianGrid as RechartsCartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer as RechartsResponsiveContainer,
  Cell as RechartsCell,
  ComposedChart as RechartsComposedChart,
  Line as RechartsLine,
  Legend as RechartsLegend
} from 'recharts';
import { 
  TrendingUp, 
  Coins, 
  BarChart3, 
  Clock, 
  Calendar, 
  Users, 
  Layers, 
  AlertCircle, 
  CalendarRange, 
  ArrowUpRight, 
  ArrowDownRight, 
  Sparkles,
  ChevronRight,
  SlidersHorizontal,
  Flame,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Beaker,
  ShieldCheck,
  FileText,
  Building2,
  Briefcase,
  Download,
  Printer,
  Award
} from 'lucide-react';

interface StatisticheSectionProps {
  preventivi: Preventivo[];
  clients: Client[];
  prove: Prova[];
  pacchetti: Pacchetto[];
  accettazioni: AccettazioneCampione[];
  reagenti: Reagente[];
  praticheFatturazione?: PraticaFatturazione[];
}

const mesiNomiLunghi = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
];
const mesiNomiShort = [
  'Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu',
  'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'
];

// Helper per ottenere la data di scadenza effettiva del reagente (considerando rivalidazione e scadenza post-apertura)
const getReagenteEffectiveExpiry = (r: Reagente): Date => {
  const closedDateStr = r.dataNuovaScadenza || r.dataScadenzaChiusa || r.dataScadenza;
  const closedTime = closedDateStr ? new Date(closedDateStr).getTime() : Infinity;
  const openTime = r.dataScadenzaAperta ? new Date(r.dataScadenzaAperta).getTime() : Infinity;
  const minTime = Math.min(closedTime, openTime);
  return minTime !== Infinity && !isNaN(minTime) ? new Date(minTime) : new Date(r.dataScadenza);
};

export function StatisticheSection({
  preventivi,
  clients,
  prove,
  pacchetti,
  accettazioni,
  reagenti,
  praticheFatturazione = []
}: StatisticheSectionProps) {
  // Stati di controllo navigazione interna alla scheda Statistiche
  const [activeSubTab, setActiveSubTab] = useState<'fatturato' | 'tempi' | 'suggerite' | 'magazzino' | 'subappalti' | 'riesame'>('fatturato');

  // Filtro anno per il Report KPI Riesame della Direzione (ISO/IEC 17025 §8.9)
  const [filterAnnoRiesame, setFilterAnnoRiesame] = useState<string>('Tutti');

  // Filtri per la sottoscheda "Fatturato"
  const [filterAnno, setFilterAnno] = useState<string>('Tutti');
  const [filterCliente, setFilterCliente] = useState<string>('Tutti');
  const [filterCategoria, setFilterCategoria] = useState<string>('Tutti');

  // Filtro per la sottoscheda "Tempi di Analisi"
  const [filterPeriodoMese, setFilterPeriodoMese] = useState<string>('Tutti');
  const [filterTempiCategoria, setFilterTempiCategoria] = useState<string>('Tutti');

  // Filtro per la sottoscheda "Valore Magazzino"
  const [filterStatoReagenti, setFilterStatoReagenti] = useState<'tutti' | 'nonScaduti' | 'scaduti'>('tutti');

  const todayDate = useMemo(() => new Date(), []);

  const filteredReagentiPerValore = useMemo(() => {
    return reagenti.filter(r => {
      const expDate = getReagenteEffectiveExpiry(r);
      const isScaduto = expDate <= todayDate;
      if (filterStatoReagenti === 'nonScaduti') {
        return !isScaduto;
      }
      if (filterStatoReagenti === 'scaduti') {
        return isScaduto;
      }
      return true;
    });
  }, [reagenti, filterStatoReagenti, todayDate]);

  const valoreMagazzinoTotale = useMemo(() => {
    return filteredReagentiPerValore.reduce((acc, curr) => acc + (curr.costo || 0), 0);
  }, [filteredReagentiPerValore]);

  // 1) ESTRAZIONE ANNI E CATEGORIE UTILI PER I FILTRI
  const anniDisponibili = useMemo(() => {
    const anniSet = new Set<string>();
    preventivi.forEach(p => {
      if (p.dataCreazione) {
        const yr = p.dataCreazione.split('-')[0];
        if (yr) anniSet.add(yr);
      }
    });
    praticheFatturazione.forEach(pr => {
      const d = pr.dataFattura || pr.dataAccettazione;
      if (d) {
        const yr = d.split('-')[0];
        if (yr) anniSet.add(yr);
      }
    });
    if (anniSet.size === 0) {
      anniSet.add('2024');
      anniSet.add('2025');
      anniSet.add('2026');
    }
    return Array.from(anniSet).sort().reverse();
  }, [preventivi, praticheFatturazione]);

  const categorieMerceologiche = useMemo(() => {
    const catSet = new Set<string>();
    prove.forEach(p => {
      if (p.categoriaMerceologica) catSet.add(p.categoriaMerceologica);
    });
    pacchetti.forEach(pack => {
      if (pack.categoriaMerceologica) catSet.add(pack.categoriaMerceologica);
    });
    return Array.from(catSet).sort();
  }, [prove, pacchetti]);

  // Mappa di lookup per velocizzare calcoli
  const clientMap = useMemo(() => {
    const map = new Map<string, string>();
    clients.forEach(c => map.set(c.id, c.denominazione));
    return map;
  }, [clients]);

  const proveMap = useMemo(() => {
    const map = new Map<string, Prova>();
    prove.forEach(p => map.set(p.id, p));
    return map;
  }, [prove]);

  const pacchettiMap = useMemo(() => {
    const map = new Map<string, Pacchetto>();
    pacchetti.forEach(p => map.set(p.id, p));
    return map;
  }, [pacchetti]);

  // =============== SEZIONE CALCOLI FATTURATO ===============
  const fatturatoAnalizzato = useMemo(() => {
    let totaleGenerale = 0;
    const fatturatoPerCategoriaMap: Record<string, number> = {};
    const fatturatoPerClienteMap: Record<string, number> = {};
    
    // Per accumulare il trend annuo complessivo (ignorando il filtro anno per mostrare lo storico complessivo)
    const fatturatoPerAnnoSenzaFiltroMap: Record<string, number> = {};

    // Filtra preventivi validi (Approvati)
    const preventiviAttivi = preventivi.filter(p => p.stato === 'Approvato');

    // Nomi e chiavi dei 12 mesi per l'inizializzazione uniforme
    const mesiNomiCompleti = [
      { key: '01', label: 'Gen' },
      { key: '02', label: 'Feb' },
      { key: '03', label: 'Mar' },
      { key: '04', label: 'Apr' },
      { key: '05', label: 'Mag' },
      { key: '06', label: 'Giu' },
      { key: '07', label: 'Lug' },
      { key: '08', label: 'Ago' },
      { key: '09', label: 'Set' },
      { key: '10', label: 'Ott' },
      { key: '11', label: 'Nov' },
      { key: '12', label: 'Dic' }
    ];

    const annoCorrenteId = new Date().getFullYear().toString(); // "2026"
    const annoAttivo = filterAnno === 'Tutti' ? annoCorrenteId : filterAnno;

    const andamentoCorrenteMap: Record<string, number> = {};
    const andamentoAttivoMap: Record<string, number> = {};

    mesiNomiCompleti.forEach(m => {
      andamentoCorrenteMap[m.key] = 0;
      andamentoAttivoMap[m.key] = 0;
    });

    preventiviAttivi.forEach(prev => {
      const data = prev.dataCreazione || '2026-05-30';
      const [anno, mese] = data.split('-');
      const clientName = clientMap.get(prev.clienteId) || `Cliente rimosso (${prev.clienteId})`;

      // Filtro per Cliente (eseguito prima di accumulare dettagli)
      if (filterCliente !== 'Tutti' && prev.clienteId !== filterCliente) return;

      const sconto = prev.scontoPercentuale || 0;
      const fattoreSconto = 1 - sconto / 100;

      // Accumuliamo i dettagli del preventivo per categoria
      let quotaPreventivoFiltrata = 0;

      // 1) Prove singole
      prev.proveSelezionate?.forEach(item => {
        const pr = proveMap.get(item.provaId);
        const cat = pr ? pr.categoriaMerceologica : 'Altro / Generale';
        
        // Filtro per categoria
        if (filterCategoria !== 'Tutti' && cat !== filterCategoria) return;

        const quota = item.prezzoApplicato * item.quantita * fattoreSconto;
        quotaPreventivoFiltrata += quota;
      });

      // 2) Pacchetti
      prev.pacchettiSelezionati?.forEach(item => {
        const pack = pacchettiMap.get(item.pacchettoId);
        const cat = pack ? pack.categoriaMerceologica : 'Altro / Generale';

        // Filtro per categoria
        if (filterCategoria !== 'Tutti' && cat !== filterCategoria) return;

        const quota = item.prezzoApplicato * item.quantita * fattoreSconto;
        quotaPreventivoFiltrata += quota;
      });

      // Se superiamo il filtro di categoria e cliente per questo preventivo:
      if (quotaPreventivoFiltrata > 0) {
        // Accumuliamo sempre per l'andamento annuale complessivo (filtri cliente e categoria applicati)
        fatturatoPerAnnoSenzaFiltroMap[anno] = (fatturatoPerAnnoSenzaFiltroMap[anno] || 0) + quotaPreventivoFiltrata;

        // Se l'anno corrisponde al filtro anno (o se il filtro anno è 'Tutti'), accumuliamo per i dettagli generali del fatturato
        if (filterAnno === 'Tutti' || anno === filterAnno) {
          totaleGenerale += quotaPreventivoFiltrata;
          fatturatoPerClienteMap[clientName] = (fatturatoPerClienteMap[clientName] || 0) + quotaPreventivoFiltrata;
          
          // Dividiamo per categoria per i totali correnti
          prev.proveSelezionate?.forEach(item => {
            const pr = proveMap.get(item.provaId);
            const cat = pr ? pr.categoriaMerceologica : 'Altro / Generale';
            if (filterCategoria !== 'Tutti' && cat !== filterCategoria) return;
            const quota = item.prezzoApplicato * item.quantita * fattoreSconto;
            fatturatoPerCategoriaMap[cat] = (fatturatoPerCategoriaMap[cat] || 0) + quota;
          });
          prev.pacchettiSelezionati?.forEach(item => {
            const pack = pacchettiMap.get(item.pacchettoId);
            const cat = pack ? pack.categoriaMerceologica : 'Altro / Generale';
            if (filterCategoria !== 'Tutti' && cat !== filterCategoria) return;
            const quota = item.prezzoApplicato * item.quantita * fattoreSconto;
            fatturatoPerCategoriaMap[cat] = (fatturatoPerCategoriaMap[cat] || 0) + quota;
          });
        }

        // Accumulo per anno corrente (2026)
        if (anno === annoCorrenteId && mese) {
          andamentoCorrenteMap[mese] = (andamentoCorrenteMap[mese] || 0) + quotaPreventivoFiltrata;
        }

        // Accumulo per anno attivo (selezionato o anno corrente)
        if (anno === annoAttivo && mese) {
          andamentoAttivoMap[mese] = (andamentoAttivoMap[mese] || 0) + quotaPreventivoFiltrata;
        }
      }
    });

    const categorieOrdinate = Object.entries(fatturatoPerCategoriaMap)
      .map(([nome, valore]) => ({ nome, valore }))
      .sort((a, b) => b.valore - a.valore);

    const clientiOrdinati = Object.entries(fatturatoPerClienteMap)
      .map(([nome, valore]) => ({ nome, valore }))
      .sort((a, b) => b.valore - a.valore);

    const trendAnnuoOrdinato = Object.entries(fatturatoPerAnnoSenzaFiltroMap)
      .map(([nome, valore]) => ({ nome, valore }))
      .sort((a, b) => a.nome.localeCompare(b.nome));

    const andamentoMensileOrdinato = mesiNomiCompleti.map(m => ({
      index: m.key,
      nome: m.label,
      valore: andamentoAttivoMap[m.key] || 0
    }));

    const andamentoMensileAnnoCorrente = mesiNomiCompleti.map(m => ({
      index: m.key,
      nome: m.label,
      valore: andamentoCorrenteMap[m.key] || 0
    }));

    // Calcolo KPI reali dalle Pratiche di Fatturazione collegate (filtrate per Anno e Cliente)
    const praticheFiltrate = praticheFatturazione.filter(pr => {
      if (pr.statoFatturazione === 'Annullato') return false;
      const d = pr.dataFattura || pr.dataAccettazione || '';
      const annoPratica = d.split('-')[0];
      if (filterAnno !== 'Tutti' && annoPratica !== filterAnno) return false;
      if (filterCliente !== 'Tutti' && pr.clienteId !== filterCliente) return false;
      return true;
    });

    const totalePraticheRegistrate = praticheFiltrate.reduce((s, p) => s + (p.importo || 0), 0);
    const totaleFatturatoEmesso = praticheFiltrate
      .filter(p => p.statoFatturazione === 'Fatturato')
      .reduce((s, p) => s + (p.importo || 0), 0);
    const totaleIncassatoPagato = praticheFiltrate
      .filter(p => p.pagato)
      .reduce((s, p) => s + (p.importo || 0), 0);
    const totaleDaIncassare = Math.max(0, totalePraticheRegistrate - totaleIncassatoPagato);
    const totaleFatturatoNonPagato = praticheFiltrate
      .filter(p => p.statoFatturazione === 'Fatturato' && !p.pagato)
      .reduce((s, p) => s + (p.importo || 0), 0);
    const countPraticheFatturate = praticheFiltrate.filter(p => p.statoFatturazione === 'Fatturato').length;
    const countPratichePagate = praticheFiltrate.filter(p => p.pagato).length;
    const countPraticheDaPagare = praticheFiltrate.filter(p => !p.pagato).length;

    return {
      totaleGenerale,
      categorieOrdinate,
      clientiOrdinati,
      trendAnnuoOrdinato,
      andamentoMensileOrdinato,
      andamentoMensileAnnoCorrente,
      totalePraticheRegistrate,
      totaleFatturatoEmesso,
      totaleIncassatoPagato,
      totaleDaIncassare,
      totaleFatturatoNonPagato,
      countPraticheFatturate,
      countPratichePagate,
      countPraticheDaPagare
    };
  }, [preventivi, praticheFatturazione, filterAnno, filterCliente, filterCategoria, clientMap, proveMap, pacchettiMap]);


  // =============== SEZIONE TEMPI DI ANALISI (PREVISTO VS EFFETTIVO) ===============
  const analisiTempiDati = useMemo(() => {
    interface MisuraTempo {
      accettazioneId: string;
      codice: string;
      campioneDesc: string;
      categoria: string;
      mese: string;
      meseShort: string;
      expectedDays: number;
      actualDays: number;
      differenza: number;
      statoInArrivo: string;
      isRealData: boolean;
    }

    const recordSottoEsame: MisuraTempo[] = [];

    accettazioni.forEach(acc => {
      const dataStr = acc.dataAccettazione || '2026-05-15';
      const meseIndex = parseInt(dataStr.split('-')[1] || '5') - 1;
      const meseNomeLungo = mesiNomiLunghi[meseIndex] || 'Maggio';
      const meseNomeShort = mesiNomiShort[meseIndex] || 'Mag';

      // Recuperiamo il preventivo e le prove effettivamente selezionate sul campione per il tempo previsto teorico
      let expectedDays = 4; // default
      let categoryFound = acc.matrice || 'Generale';
      const selectedProveSet = acc.proveSelezionateDaPreventivo && acc.proveSelezionateDaPreventivo.length > 0
        ? new Set(acc.proveSelezionateDaPreventivo)
        : null;

      if (acc.preventivoAssociatoId) {
        const prev = preventivi.find(p => p.id === acc.preventivoAssociatoId);
        if (prev) {
          const expectedDaysList: number[] = [];
          
          prev.proveSelezionate?.forEach(item => {
            if (selectedProveSet && !selectedProveSet.has(item.provaId)) return;
            const pr = proveMap.get(item.provaId);
            if (pr) {
              expectedDaysList.push(pr.tempoEsecuzioneGiorni);
              categoryFound = pr.categoriaMerceologica;
            }
          });

          prev.pacchettiSelezionati?.forEach(item => {
            const pack = pacchettiMap.get(item.pacchettoId);
            if (pack) {
              let packUsed = false;
              pack.proveIds.forEach(id => {
                if (selectedProveSet && !selectedProveSet.has(id)) return;
                const pr = proveMap.get(id);
                if (pr) {
                  expectedDaysList.push(pr.tempoEsecuzioneGiorni);
                  packUsed = true;
                }
              });
              if (packUsed || !selectedProveSet) {
                categoryFound = pack.categoriaMerceologica;
              }
            }
          });

          if (expectedDaysList.length > 0) {
            expectedDays = Math.max(...expectedDaysList);
          }
        }
      }

      // CALCOLO TEMPO EFFETTIVO:
      // 1) Se il campione ha una data reale di fine prova (dataTermineProva) e dataAccettazione / dataInizioProva,
      //    calcoliamo i giorni reali effettivamente impiegati dal laboratorio!
      // 2) Se il campione non ha ancora dataTermineProva, usiamo la stima stagionale come fallback.
      let actualDays = expectedDays;
      let isRealData = false;

      const startRefStr = acc.dataInizioProva || acc.dataAccettazione;
      const endRefStr = acc.dataTermineProva;

      if (startRefStr && endRefStr) {
        const startD = new Date(startRefStr);
        const endD = new Date(endRefStr);
        if (!isNaN(startD.getTime()) && !isNaN(endD.getTime()) && endD.getTime() >= startD.getTime()) {
          const realDiffDays = Math.round((endD.getTime() - startD.getTime()) / (1000 * 60 * 60 * 24));
          actualDays = Math.max(1, realDiffDays);
          isRealData = true;
        }
      }

      if (!isRealData) {
        const charCodeSum = acc.id.split('').reduce((s, char) => s + char.charCodeAt(0), 0);
        const varianzaInerente = (charCodeSum % 3) - 1;
        const ritardoVariabilePeriodo = (meseIndex >= 4 && meseIndex <= 8) ? 2 : 0;
        actualDays = Math.max(1, expectedDays + ritardoVariabilePeriodo + varianzaInerente);
      }

      const differenza = actualDays - expectedDays;

      recordSottoEsame.push({
        accettazioneId: acc.id,
        codice: acc.codiceAccettazione,
        campioneDesc: acc.descrizioneCampione,
        categoria: categoryFound,
        mese: meseNomeLungo,
        meseShort: meseNomeShort,
        expectedDays,
        actualDays,
        differenza,
        statoInArrivo: acc.statoInArrivo,
        isRealData
      });
    });

    // Filtriamo records in base ai filtri applicati
    const recordFiltrati = recordSottoEsame.filter(rec => {
      const matchMese = filterPeriodoMese === 'Tutti' || rec.mese === filterPeriodoMese;
      const matchCat = filterTempiCategoria === 'Tutti' || rec.categoria === filterTempiCategoria;
      return matchMese && matchCat;
    });

    // Calcolo metriche aggregate
    let sommaPrevisti = 0;
    let sommaEffettivi = 0;
    let conteggioSuperiori = 0; // Ritardo (actual > expected)
    let conteggioInferiori = 0;  // Anticipo o in tempo (actual <= expected)

    const tempiPerCategoriaMap: Record<string, { previsti: number; effettivi: number; conteggio: number }> = {};
    const tempiPerMeseMap: Record<string, { previsti: number; effettivi: number; conteggio: number; ritardi: number }> = {};

    recordFiltrati.forEach(rec => {
      sommaPrevisti += rec.expectedDays;
      sommaEffettivi += rec.actualDays;

      if (rec.differenza > 0) {
        conteggioSuperiori++;
      } else {
        conteggioInferiori++;
      }

      // Aggregati per Categoria
      if (!tempiPerCategoriaMap[rec.categoria]) {
        tempiPerCategoriaMap[rec.categoria] = { previsti: 0, effettivi: 0, conteggio: 0 };
      }
      tempiPerCategoriaMap[rec.categoria].previsti += rec.expectedDays;
      tempiPerCategoriaMap[rec.categoria].effettivi += rec.actualDays;
      tempiPerCategoriaMap[rec.categoria].conteggio++;

      // Aggregati per Mese
      if (!tempiPerMeseMap[rec.mese]) {
        tempiPerMeseMap[rec.mese] = { previsti: 0, effettivi: 0, conteggio: 0, ritardi: 0 };
      }
      tempiPerMeseMap[rec.mese].previsti += rec.expectedDays;
      tempiPerMeseMap[rec.mese].effettivi += rec.actualDays;
      tempiPerMeseMap[rec.mese].conteggio++;
      if (rec.differenza > 0) {
        tempiPerMeseMap[rec.mese].ritardi++;
      }
    });

    const numTotale = recordFiltrati.length;
    const mediaPrevista = numTotale > 0 ? (sommaPrevisti / numTotale) : 0;
    const mediaEffettiva = numTotale > 0 ? (sommaEffettivi / numTotale) : 0;
    const percentualeRitardo = numTotale > 0 ? (conteggioSuperiori / numTotale) * 100 : 0;

    // Convertiamo mappe in array ordinati
    const tempiPerCategoriaList = Object.entries(tempiPerCategoriaMap).map(([nome, item]) => ({
      nome,
      mediaPrevista: item.previsti / item.conteggio,
      mediaEffettiva: item.effettivi / item.conteggio,
      differenzaMedia: (item.effettivi - item.previsti) / item.conteggio,
      conteggio: item.conteggio
    })).sort((a, b) => b.differenzaMedia - a.differenzaMedia);

    // Mesi ordinati nell'anno solare
    const mesiOrdinatiSolari = mesiNomiLunghi.map(m => {
      const item = tempiPerMeseMap[m];
      return {
        nome: m,
        nomeShort: m.substring(0, 3),
        mediaPrevista: item ? item.previsti / item.conteggio : 0,
        mediaEffettiva: item ? item.effettivi / item.conteggio : 0,
        ritardi: item ? item.ritardi : 0,
        conteggio: item ? item.conteggio : 0
      };
    }).filter(m => m.conteggio > 0);

    return {
      recordFiltrati,
      mediaPrevista,
      mediaEffettiva,
      percentualeRitardo,
      conteggioSuperiori,
      conteggioInferiori,
      tempiPerCategoriaList,
      mesiOrdinatiSolari
    };
  }, [accettazioni, preventivi, proveMap, pacchettiMap, filterPeriodoMese, filterTempiCategoria]);


  // =============== SEZIONE ALTRE STATISTICHE SUGGERITE ===============
  const statisticheAggiuntive = useMemo(() => {
    // 1) CONVERSIONE PREVENTIVI
    const preventiviTot = preventivi.length;
    const prevInApprovazione = preventivi.filter(p => p.stato === 'In Approvazione').length;
    const prevApprovati = preventivi.filter(p => p.stato === 'Approvato').length;
    // Conta i preventivi che hanno almeno una pratica effettivamente Fatturata
    const codiciPrevFatturati = new Set(
      praticheFatturazione
        .filter(pr => pr.statoFatturazione === 'Fatturato' && pr.numeroPreventivo && pr.numeroPreventivo !== 'Senza Preventivo')
        .map(pr => pr.numeroPreventivo.toUpperCase().trim())
    );
    const prevFatturati = preventivi.filter(p => codiciPrevFatturati.has((p.codice || '').toUpperCase().trim())).length;
    const prevRifiutati = preventivi.filter(p => p.stato === 'Rifiutato').length;
    const prevScaduti = preventivi.filter(p => p.stato === 'Scaduto').length;

    const tassoConversioneApprovati = preventiviTot > 0 
      ? (prevApprovati / preventiviTot) * 100 
      : 0;

    // 2) STATISTICHE IDONEITA' CAMPIONI IN ARRIVO
    const campTot = accettazioni.length;
    const campIdonei = accettazioni.filter(a => a.statoInArrivo === 'Idoneo').length;
    const campNonIdonei = accettazioni.filter(a => a.statoInArrivo === 'Non Idoneo').length;
    const campRiserva = accettazioni.filter(a => a.statoInArrivo === 'Accettato con Riserva').length;

    const percentIdonei = campTot > 0 ? (campIdonei / campTot) * 100 : 0;
    const percentNonIdonei = campTot > 0 ? (campNonIdonei / campTot) * 100 : 0;
    const percentRiserva = campTot > 0 ? (campRiserva / campTot) * 100 : 0;

    // 3) REAGENTI SOTTO SCORTA E IN SCADENZA (usando la data odierna reale e le scadenze post-apertura/rivalidazione)
    const sottoScorta = reagenti.filter(r => r.quantitaDisponibile <= r.livelloSottoScorta).length;
    
    const scadutiOScadenzaStretta = reagenti.filter(r => {
      const scad = getReagenteEffectiveExpiry(r);
      const diffTime = scad.getTime() - todayDate.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays <= 30; // entro 30 giorni o già scaduti
    }).length;

    // NUOVE METRICHE DINAMICHE CALCOLATE SUI DATI DI SISTEMA
    // A) Scontrino Medio (Valore medio preventivo approvato)
    const preventiviValidi = preventivi.filter(p => p.stato === 'Approvato');
    const scontrinoMedio = preventiviValidi.length > 0
      ? preventiviValidi.reduce((acc, p) => acc + p.totale, 0) / preventiviValidi.length
      : 0;

    // B) Avanzamento Lavori / Carico di lavoro campioni
    const campInAttesa = accettazioni.filter(a => a.analisiStato === 'In Attesa').length;
    const campInCorso = accettazioni.filter(a => a.analisiStato === 'In Corso').length;
    const campCompletati = accettazioni.filter(a => a.analisiStato === 'Completato').length;
    const campAnnullati = accettazioni.filter(a => a.analisiStato === 'Annullato').length;

    // C) Distribuzione Matrici più testate
    const matriciDistribuzione: Record<string, number> = {};
    accettazioni.forEach(a => {
      const mat = a.matrice || 'Generale';
      matriciDistribuzione[mat] = (matriciDistribuzione[mat] || 0) + 1;
    });
    const matriciOrdinate = Object.entries(matriciDistribuzione)
      .map(([nome, conteggio]) => ({ nome, conteggio }))
      .sort((a, b) => b.conteggio - a.conteggio)
      .slice(0, 5);

    // D) Le 5 Prove Singole più richieste (sui preventivi validi, escludendo Rifiutati e Scaduti)
    const proveRichiesteDistribuzione: Record<string, number> = {};
    preventivi
      .filter(p => p.stato !== 'Rifiutato' && p.stato !== 'Scaduto')
      .forEach(p => {
        p.proveSelezionate?.forEach(item => {
          const pr = proveMap.get(item.provaId);
          if (pr) {
            proveRichiesteDistribuzione[pr.nome] = (proveRichiesteDistribuzione[pr.nome] || 0) + item.quantita;
          }
        });
      });
    const provePiuRichieste = Object.entries(proveRichiesteDistribuzione)
      .map(([nome, quantita]) => ({ nome, quantita }))
      .sort((a,b) => b.quantita - a.quantita)
      .slice(0, 5);

    // Helper per verificare se un campione contiene almeno una prova accreditata ACCREDIA
    const checkSampleHasAccredia = (a: AccettazioneCampione): boolean => {
      if (a.proveSelezionateDaPreventivo && a.proveSelezionateDaPreventivo.length > 0) {
        return a.proveSelezionateDaPreventivo.some(pid => proveMap.get(pid)?.accreditataAccredia === true);
      }
      if (a.risultatiAnalisi && a.risultatiAnalisi.length > 0) {
        return a.risultatiAnalisi.some(r => proveMap.get(r.provaId)?.accreditataAccredia === true);
      }
      if (!a.preventivoAssociatoId) return false;
      const prev = preventivi.find(p => p.id === a.preventivoAssociatoId);
      if (!prev) return false;
      const hasAccrediaProva = prev.proveSelezionate?.some(item => proveMap.get(item.provaId)?.accreditataAccredia === true);
      const hasAccrediaPacchetto = prev.pacchettiSelezionati?.some(item => {
        const pac = pacchettiMap.get(item.pacchettoId);
        return pac?.proveIds?.some(pid => proveMap.get(pid)?.accreditataAccredia === true);
      });
      return !!(hasAccrediaProva || hasAccrediaPacchetto);
    };

    // E) Campioni/Rapporti di prova con marchio ACCREDIA
    const campioniAccredia = accettazioni.filter(checkSampleHasAccredia).length;

    // F) Accredia per Mese
    const accrediaMensileMap: Record<string, { totali: number; accredia: number }> = {};
    mesiNomiLunghi.forEach(m => {
      accrediaMensileMap[m] = { totali: 0, accredia: 0 };
    });

    accettazioni.forEach(a => {
      const date = a.dataAccettazione;
      if (date) {
        const meseIndex = parseInt(date.split('-')[1] || '1') - 1;
        const meseNome = mesiNomiLunghi[meseIndex] || 'Gennaio';
        if (accrediaMensileMap[meseNome]) {
          accrediaMensileMap[meseNome].totali++;
          if (checkSampleHasAccredia(a)) {
            accrediaMensileMap[meseNome].accredia++;
          }
        }
      }
    });

    const accrediaMensileData = mesiNomiLunghi.map(m => {
      const t = accrediaMensileMap[m].totali;
      const a = accrediaMensileMap[m].accredia;
      return {
        name: m.substring(0, 3),
        totali: t,
        accredia: a,
        percentuale: t > 0 ? Number(((a / t) * 100).toFixed(1)) : 0
      };
    });

    return {
      preventiviTot,
      prevInApprovazione,
      prevApprovati,
      prevFatturati,
      prevRifiutati,
      prevScaduti,
      tassoConversioneApprovati,
      campTot,
      campIdonei,
      campNonIdonei,
      campRiserva,
      percentIdonei,
      percentNonIdonei,
      percentRiserva,
      sottoScorta,
      scadutiOScadenzaStretta,
      scontrinoMedio,
      campInAttesa,
      campInCorso,
      campCompletati,
      campAnnullati,
      matriciOrdinate,
      provePiuRichieste,
      campioniAccredia,
      accrediaMensileData
    };
  }, [preventivi, praticheFatturazione, accettazioni, reagenti, proveMap, pacchettiMap, todayDate]);

  // =============== SEZIONE CALCOLI SUBAPPALTI & LIBERI PROFESSIONISTI ===============
  const subappaltiStats = useMemo(() => {
    let totaleSpesaEsterna = 0;
    let totaleRicaviSubappalti = 0;
    let numProveSubappaltate = 0;

    const perLaboratorioMap: Record<string, { spesa: number; ricavo: number; numProve: number }> = {};
    const professionistiMap: Record<string, { nomeProfessionista: string; clienteFinale: string; numPreventivi: number; totalePreventivi: number }> = {};

    preventivi.forEach(p => {
      const sconto = p.scontoPercentuale || 0;
      const fattoreSconto = 1 - sconto / 100;

      if (p.nomeProfessionista) {
        const key = p.professionistaId || p.nomeProfessionista;
        if (!professionistiMap[key]) {
          professionistiMap[key] = {
            nomeProfessionista: p.nomeProfessionista,
            clienteFinale: p.nomeClienteFinale || 'Cliente non specificato',
            numPreventivi: 0,
            totalePreventivi: 0
          };
        }
        professionistiMap[key].numPreventivi += 1;
        if (p.stato === 'Approvato') {
          professionistiMap[key].totalePreventivi += p.totale;
        }
      }

      // Calcola spesa e ricavi subappalti solo per preventivi non Rifiutati e non Scaduti
      if (p.stato === 'Rifiutato' || p.stato === 'Scaduto') return;

      p.proveSelezionate?.forEach(item => {
        const pr = proveMap.get(item.provaId);
        if (pr && (pr.eseguitaAllEsterno || (pr.laboratorioEsternoNome && pr.laboratorioEsternoNome.trim() !== ''))) {
          const costoEst = (pr.costoEsterno || 0) * item.quantita;
          const ricavo = item.prezzoApplicato * item.quantita * fattoreSconto;
          const labNome = pr.laboratorioEsternoNome?.trim() || 'Laboratorio Esterno Non Specificato';

          totaleSpesaEsterna += costoEst;
          totaleRicaviSubappalti += ricavo;
          numProveSubappaltate += item.quantita;

          if (!perLaboratorioMap[labNome]) {
            perLaboratorioMap[labNome] = { spesa: 0, ricavo: 0, numProve: 0 };
          }
          perLaboratorioMap[labNome].spesa += costoEst;
          perLaboratorioMap[labNome].ricavo += ricavo;
          perLaboratorioMap[labNome].numProve += item.quantita;
        }
      });

      // Include eventuali prove esterne contenute nei pacchetti selezionati
      p.pacchettiSelezionati?.forEach(item => {
        const pack = pacchettiMap.get(item.pacchettoId);
        if (!pack) return;
        pack.proveIds.forEach(pid => {
          const pr = proveMap.get(pid);
          if (pr && (pr.eseguitaAllEsterno || (pr.laboratorioEsternoNome && pr.laboratorioEsternoNome.trim() !== ''))) {
            const costoEst = (pr.costoEsterno || 0) * item.quantita;
            const ricavo = (pr.prezzo || 0) * item.quantita * fattoreSconto;
            const labNome = pr.laboratorioEsternoNome?.trim() || 'Laboratorio Esterno Non Specificato';

            totaleSpesaEsterna += costoEst;
            totaleRicaviSubappalti += ricavo;
            numProveSubappaltate += item.quantita;

            if (!perLaboratorioMap[labNome]) {
              perLaboratorioMap[labNome] = { spesa: 0, ricavo: 0, numProve: 0 };
            }
            perLaboratorioMap[labNome].spesa += costoEst;
            perLaboratorioMap[labNome].ricavo += ricavo;
            perLaboratorioMap[labNome].numProve += item.quantita;
          }
        });
      });
    });

    const perLaboratorioList = Object.entries(perLaboratorioMap).map(([labNome, stats]) => ({
      labNome,
      spesa: stats.spesa,
      ricavo: stats.ricavo,
      margine: stats.ricavo - stats.spesa,
      numProve: stats.numProve
    })).sort((a, b) => b.spesa - a.spesa);

    const professionistiList = Object.values(professionistiMap).sort((a, b) => b.totalePreventivi - a.totalePreventivi);

    const margineLordoTotale = totaleRicaviSubappalti - totaleSpesaEsterna;
    const marginePercentuale = totaleRicaviSubappalti > 0 ? (margineLordoTotale / totaleRicaviSubappalti) * 100 : 0;

    return {
      totaleSpesaEsterna,
      totaleRicaviSubappalti,
      margineLordoTotale,
      marginePercentuale,
      numProveSubappaltate,
      perLaboratorioList,
      professionistiList
    };
  }, [preventivi, proveMap, pacchettiMap]);

  // =============== REPORT KPI RIESAME DELLA DIREZIONE (ISO/IEC 17025 §8.9) ===============
  const anniRiesameDisponibili = useMemo(() => {
    const s = new Set<string>();
    accettazioni.forEach(a => {
      const yr = (a.dataAccettazione || '').split('-')[0];
      if (/^\d{4}$/.test(yr)) s.add(yr);
    });
    preventivi.forEach(p => {
      const yr = (p.dataCreazione || '').split('-')[0];
      if (/^\d{4}$/.test(yr)) s.add(yr);
    });
    return Array.from(s).sort((a, b) => b.localeCompare(a));
  }, [accettazioni, preventivi]);

  const riesameStats = useMemo(() => {
    const accList = accettazioni.filter(a => {
      if (filterAnnoRiesame === 'Tutti') return true;
      return (a.dataAccettazione || '').startsWith(filterAnnoRiesame);
    });
    const prevList = preventivi.filter(p => {
      if (filterAnnoRiesame === 'Tutti') return true;
      return (p.dataCreazione || '').startsWith(filterAnnoRiesame);
    });

    const totCampioni = accList.length;
    const campCompletati = accList.filter(a => a.analisiStato === 'Completato').length;
    const campInCorso = accList.filter(a => a.analisiStato === 'In Corso' || a.analisiStato === 'In Attesa').length;
    const campAnnullati = accList.filter(a => a.analisiStato === 'Annullato').length;
    const campIdonei = accList.filter(a => a.statoInArrivo === 'Idoneo').length;
    const campRiserva = accList.filter(a => a.statoInArrivo === 'Accettato con Riserva').length;
    const campNonIdonei = accList.filter(a => a.statoInArrivo === 'Non Idoneo').length;
    const campInviati = accList.filter(a => Boolean(a.rdpInviatoIl)).length;

    // TAT medio (giorni tra dataAccettazione e dataTermineProva) e % puntualità rispetto a consegnaPrevista
    let tatSumDays = 0;
    let tatCount = 0;
    let onTimeCount = 0;
    let delayedCount = 0;
    let evaluatedDeadlines = 0;

    accList.forEach(a => {
      const dAcc = (a.dataAccettazione || '').split('T')[0];
      const dTerm = (a.dataTermineProva || '').split('T')[0];
      const dCons = (a.consegnaPrevista || '').split('T')[0];
      if (dAcc && dTerm) {
        const ms = new Date(dTerm).getTime() - new Date(dAcc).getTime();
        if (!isNaN(ms) && ms >= 0) {
          tatSumDays += ms / (1000 * 60 * 60 * 24);
          tatCount++;
        }
      }
      if (dCons && dTerm) {
        evaluatedDeadlines++;
        if (dTerm <= dCons) onTimeCount++;
        else delayedCount++;
      }
    });

    const tatMedioGiorni = tatCount > 0 ? tatSumDays / tatCount : 0;
    const puntualitaPct = evaluatedDeadlines > 0 ? (onTimeCount / evaluatedDeadlines) * 100 : 100;

    // Revisioni RdP (§7.8.8)
    const campRevisionati = accList.filter(a => (a.revisioneCorrente || 0) > 0);
    const totaleRiemissioni = campRevisionati.reduce((sum, a) => sum + (a.revisioneCorrente || 0), 0);
    const tassoRevisionePct = campCompletati > 0 ? (campRevisionati.length / campCompletati) * 100 : 0;
    const revisioniPerTipologiaMap: Record<string, number> = {};
    campRevisionati.forEach(a => {
      const tip = a.tipologiaRevisione || 'Non specificata';
      revisioniPerTipologiaMap[tip] = (revisioniPerTipologiaMap[tip] || 0) + 1;
    });
    const revisioniPerTipologia = Object.entries(revisioniPerTipologiaMap)
      .map(([tipologia, count]) => ({ tipologia, count }))
      .sort((a, b) => b.count - a.count);

    // Determinazioni analitiche: Accreditate ACCREDIA vs Non Accreditate vs Subappaltate
    let totDeterminazioni = 0;
    let detAccreditate = 0;
    let detNonAccreditate = 0;
    let detSubappaltate = 0;

    accList.forEach(a => {
      (a.risultatiAnalisi || []).forEach(r => {
        const pr = proveMap.get(r.provaId);
        totDeterminazioni++;
        if (pr?.accreditataAccredia) detAccreditate++;
        else detNonAccreditate++;
        const isExt = r.eseguitaAllEsterno !== undefined ? r.eseguitaAllEsterno : Boolean(pr?.eseguitaAllEsterno);
        if (isExt) detSubappaltate++;
      });
    });

    const pctAccreditate = totDeterminazioni > 0 ? (detAccreditate / totDeterminazioni) * 100 : 0;
    const pctNonAccreditate = totDeterminazioni > 0 ? (detNonAccreditate / totDeterminazioni) * 100 : 0;
    const pctSubappaltate = totDeterminazioni > 0 ? (detSubappaltate / totDeterminazioni) * 100 : 0;

    // Preventivi e conversione
    const prevTot = prevList.length;
    const prevApprovati = prevList.filter(p => p.stato === 'Approvato');
    const prevConversionePct = prevTot > 0 ? (prevApprovati.length / prevTot) * 100 : 0;
    const volumeApprovato = prevApprovati.reduce((s, p) => s + (p.totale || 0), 0);

    return {
      accList,
      totCampioni,
      campCompletati,
      campInCorso,
      campAnnullati,
      campIdonei,
      campRiserva,
      campNonIdonei,
      campInviati,
      tatMedioGiorni,
      tatCount,
      puntualitaPct,
      onTimeCount,
      delayedCount,
      evaluatedDeadlines,
      campRevisionati,
      totaleRiemissioni,
      tassoRevisionePct,
      revisioniPerTipologia,
      totDeterminazioni,
      detAccreditate,
      detNonAccreditate,
      detSubappaltate,
      pctAccreditate,
      pctNonAccreditate,
      pctSubappaltate,
      prevTot,
      prevApprovatiCount: prevApprovati.length,
      prevConversionePct,
      volumeApprovato
    };
  }, [accettazioni, preventivi, proveMap, filterAnnoRiesame]);

  const handleExportRiesameExcel = async () => {
    const XLSX = await import('xlsx');
    const periodoLabel = filterAnnoRiesame === 'Tutti' ? 'Storico Completo' : `Anno ${filterAnnoRiesame}`;
    const kpiRows = [
      { Indicatore: 'Periodo di Riferimento', Valore: periodoLabel, RiferimentoISO: 'ISO/IEC 17025 §8.9' },
      { Indicatore: 'Data Generazione Report', Valore: new Date().toLocaleString('it-IT'), RiferimentoISO: 'ISO/IEC 17025 §8.9' },
      { Indicatore: 'Campioni Accettati Totali', Valore: riesameStats.totCampioni, RiferimentoISO: '§7.4' },
      { Indicatore: 'RdP Completati', Valore: riesameStats.campCompletati, RiferimentoISO: '§7.8' },
      { Indicatore: 'RdP Trasmessi al Cliente (Email/PEC)', Valore: riesameStats.campInviati, RiferimentoISO: '§7.8.1' },
      { Indicatore: 'Campioni Idonei all\'Arrivo', Valore: riesameStats.campIdonei, RiferimentoISO: '§7.4.3' },
      { Indicatore: 'Campioni Accettati con Riserva', Valore: riesameStats.campRiserva, RiferimentoISO: '§7.4.3' },
      { Indicatore: 'Campioni Non Idonei', Valore: riesameStats.campNonIdonei, RiferimentoISO: '§7.4.3' },
      { Indicatore: 'Tempo Medio Risposta (TAT - giorni)', Valore: Number(riesameStats.tatMedioGiorni.toFixed(2)), RiferimentoISO: '§8.9.2(g)' },
      { Indicatore: 'Puntualità Consegne (% entro scadenza)', Valore: `${riesameStats.puntualitaPct.toFixed(1)}%`, RiferimentoISO: '§8.9.2(g)' },
      { Indicatore: 'Consegne in Ritardo (n.)', Valore: riesameStats.delayedCount, RiferimentoISO: '§8.9.2(g)' },
      { Indicatore: 'RdP Revisionati / Riemessi (n. campioni)', Valore: riesameStats.campRevisionati.length, RiferimentoISO: '§7.8.8' },
      { Indicatore: 'Totale Revisioni Emesse', Valore: riesameStats.totaleRiemissioni, RiferimentoISO: '§7.8.8' },
      { Indicatore: 'Tasso di Revisione su RdP Completati (%)', Valore: `${riesameStats.tassoRevisionePct.toFixed(2)}%`, RiferimentoISO: '§7.8.8 / §8.9.2(j)' },
      { Indicatore: 'Totale Determinazioni Analitiche', Valore: riesameStats.totDeterminazioni, RiferimentoISO: '§7.2' },
      { Indicatore: 'Determinazioni Accreditate ACCREDIA', Valore: `${riesameStats.detAccreditate} (${riesameStats.pctAccreditate.toFixed(1)}%)`, RiferimentoISO: 'ACCREDIA' },
      { Indicatore: 'Determinazioni Non Accreditate', Valore: `${riesameStats.detNonAccreditate} (${riesameStats.pctNonAccreditate.toFixed(1)}%)`, RiferimentoISO: '§7.8.2' },
      { Indicatore: 'Determinazioni Subappaltate (Lab. Esterni)', Valore: `${riesameStats.detSubappaltate} (${riesameStats.pctSubappaltate.toFixed(1)}%)`, RiferimentoISO: '§6.6' },
      { Indicatore: 'Preventivi Emessi', Valore: riesameStats.prevTot, RiferimentoISO: '§7.1' },
      { Indicatore: 'Preventivi Approvati (%)', Valore: `${riesameStats.prevApprovatiCount} (${riesameStats.prevConversionePct.toFixed(1)}%)`, RiferimentoISO: '§7.1' },
      { Indicatore: 'Volume Offerte Approvate (€)', Valore: Number(riesameStats.volumeApprovato.toFixed(2)), RiferimentoISO: '§8.9.2(m)' }
    ];

    const revRows = riesameStats.campRevisionati.map(a => ({
      CodiceCampione: a.codiceAccettazione,
      DataAccettazione: a.dataAccettazione,
      Campione: a.descrizioneCampione,
      RevisioneCorrente: `Rev. ${String(a.revisioneCorrente || 0).padStart(2, '0')}`,
      StatoRevisione: a.statoRevisione || 'Vigente',
      Tipologia: a.tipologiaRevisione || 'Non specificata',
      Motivazione: a.revisioneMotivo || '',
      DataRevisione: a.dataRevisione || '',
      Firmatario: a.firmatarioTecnico || ''
    }));

    const campRows = riesameStats.accList.map(a => {
      const cli = clients.find(c => c.id === a.intestatarioRapportoClienteId);
      return {
        Codice: a.codiceAccettazione,
        DataAccettazione: a.dataAccettazione,
        DataTermine: a.dataTermineProva || '',
        ConsegnaPrevista: a.consegnaPrevista || '',
        Cliente: cli?.denominazione || '',
        Matrice: a.matrice,
        Descrizione: a.descrizioneCampione,
        IdoneitaArrivo: a.statoInArrivo,
        StatoAnalisi: a.analisiStato,
        Revisione: a.revisioneCorrente ? `Rev. ${String(a.revisioneCorrente).padStart(2, '0')}` : 'Rev. 00',
        RdPInviatoIl: a.rdpInviatoIl || '',
        CanaleInvio: a.rdpInviatoCanale || '',
        NumProve: (a.risultatiAnalisi || []).length
      };
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kpiRows), '1_KPI_Riesame_ISO17025');
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(revRows.length > 0 ? revRows : [{ Info: 'Nessuna revisione RdP registrata nel periodo selezionato' }]),
      '2_Revisioni_RdP'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(campRows.length > 0 ? campRows : [{ Info: 'Nessun campione registrato nel periodo selezionato' }]),
      '3_Registro_Campioni'
    );

    const fileSuffix = filterAnnoRiesame === 'Tutti' ? 'Storico' : filterAnnoRiesame;
    XLSX.writeFile(wb, `Riesame_Direzione_ISO17025_${fileSuffix}.xlsx`);
  };

  const handlePrintRiesamePdf = () => {
    const periodoLabel = filterAnnoRiesame === 'Tutti' ? 'Storico Completo' : `Anno ${filterAnnoRiesame}`;
    const tipRows = riesameStats.revisioniPerTipologia.length > 0
      ? riesameStats.revisioniPerTipologia
          .map(r => `<tr><td style="padding:6px 8px;border:1px solid #cbd5e1;">${r.tipologia}</td><td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:center;font-weight:700;">${r.count}</td></tr>`)
          .join('')
      : `<tr><td colspan="2" style="padding:8px;border:1px solid #cbd5e1;text-align:center;color:#64748b;">Nessuna revisione RdP registrata nel periodo.</td></tr>`;

    const win = window.open('', '_blank', 'width=980,height=920,scrollbars=yes');
    if (!win) return;
    win.document.open();
    win.document.write(`<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>Riesame_Direzione_ISO17025_${periodoLabel.replace(/\s+/g, '_')}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: Inter, system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; font-size: 11px; line-height: 1.45; }
    .hdr { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; background: #f8fafc; }
    .card .lbl { font-size: 9px; text-transform: uppercase; font-weight: 800; color: #475569; letter-spacing: 0.04em; }
    .card .val { font-size: 18px; font-weight: 900; color: #0f172a; margin-top: 3px; }
    .card .sub { font-size: 9px; color: #64748b; margin-top: 2px; }
    h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin: 16px 0 8px; color: #1e293b; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 7px 8px; text-align: left; font-size: 9.5px; text-transform: uppercase; }
    td { padding: 6px 8px; border: 1px solid #cbd5e1; }
    .foot { margin-top: 20px; border-top: 1px dashed #cbd5e1; padding-top: 8px; font-size: 9.5px; color: #475569; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <div style="font-size:9px;font-weight:800;color:#4338ca;text-transform:uppercase;letter-spacing:0.06em;">ISO/IEC 17025 §8.9 · Dati di Ingresso al Riesame della Direzione</div>
      <h1 style="margin:4px 0 0;font-size:17px;">Scheda Indicatori di Qualità &amp; Performance Laboratorio</h1>
    </div>
    <div style="text-align:right;font-family:monospace;">
      <div style="font-weight:800;font-size:12px;">Periodo: ${periodoLabel}</div>
      <div style="font-size:9.5px;color:#475569;">Generato il ${new Date().toLocaleString('it-IT')}</div>
    </div>
  </div>

  <div class="grid">
    <div class="card">
      <div class="lbl">Campioni Accettati</div>
      <div class="val">${riesameStats.totCampioni}</div>
      <div class="sub">Completati: ${riesameStats.campCompletati} · Inviati: ${riesameStats.campInviati}</div>
    </div>
    <div class="card">
      <div class="lbl">TAT Medio Risposta</div>
      <div class="val">${riesameStats.tatMedioGiorni.toFixed(1)} gg</div>
      <div class="sub">Puntualità scadenze: ${riesameStats.puntualitaPct.toFixed(1)}%</div>
    </div>
    <div class="card">
      <div class="lbl">Revisioni RdP (§7.8.8)</div>
      <div class="val">${riesameStats.campRevisionati.length}</div>
      <div class="sub">Tasso rev.: ${riesameStats.tassoRevisionePct.toFixed(1)}% (${riesameStats.totaleRiemissioni} em.)</div>
    </div>
    <div class="card">
      <div class="lbl">Prove Accreditate</div>
      <div class="val">${riesameStats.pctAccreditate.toFixed(1)}%</div>
      <div class="sub">${riesameStats.detAccreditate} / ${riesameStats.totDeterminazioni} det. (Subapp.: ${riesameStats.pctSubappaltate.toFixed(1)}%)</div>
    </div>
  </div>

  <h2>1. Riepilogo Indicatori Operativi e Qualità</h2>
  <table>
    <thead><tr><th>Area / Indicatore</th><th style="width:28%;text-align:right;">Risultato</th><th style="width:20%;">Rif. Norma</th></tr></thead>
    <tbody>
      <tr><td>Campioni Idonei / Con Riserva / Non Idonei</td><td style="text-align:right;font-weight:700;">${riesameStats.campIdonei} / ${riesameStats.campRiserva} / ${riesameStats.campNonIdonei}</td><td>§7.4.3</td></tr>
      <tr><td>Consegne in Tempo / Consegne in Ritardo</td><td style="text-align:right;font-weight:700;">${riesameStats.onTimeCount} / ${riesameStats.delayedCount}</td><td>§8.9.2(g)</td></tr>
      <tr><td>Determinazioni Accreditate / Non Accreditate / Subappaltate</td><td style="text-align:right;font-weight:700;">${riesameStats.detAccreditate} / ${riesameStats.detNonAccreditate} / ${riesameStats.detSubappaltate}</td><td>§6.6 / §7.8.2</td></tr>
      <tr><td>Preventivi Emessi / Approvati (Conversione)</td><td style="text-align:right;font-weight:700;">${riesameStats.prevTot} / ${riesameStats.prevApprovatiCount} (${riesameStats.prevConversionePct.toFixed(1)}%)</td><td>§7.1</td></tr>
      <tr><td>Volume Economico Offerte Approvate</td><td style="text-align:right;font-weight:700;">€ ${riesameStats.volumeApprovato.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td><td>§8.9.2(m)</td></tr>
    </tbody>
  </table>

  <h2>2. Ripartizione Revisioni RdP per Causa / Tipologia (§7.8.8)</h2>
  <table>
    <thead><tr><th>Tipologia Revisione</th><th style="width:22%;text-align:center;">N° RdP</th></tr></thead>
    <tbody>${tipRows}</tbody>
  </table>

  <div class="foot">
    <span>Laboratorio Chimico Merceologico — Agenzia per lo Sviluppo (CCIAA Gran Sasso d'Italia)</span>
    <span>Allegato Riesame della Direzione</span>
  </div>
  <script>
    var done = false;
    function closeMe() { if (done) return; done = true; try { window.close(); } catch (e) {} }
    window.addEventListener('afterprint', function() { setTimeout(closeMe, 120); });
    window.onload = function() { setTimeout(function() { window.focus(); window.print(); setTimeout(closeMe, 400); }, 200); };
  </script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div className="space-y-6">
      
      {/* Intestazione Sezione */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <span className="p-1 px-2.5 bg-emerald-100 text-emerald-800 rounded-lg text-lg">📊</span>
            Business Analytics & Statistiche
          </h1>
          <p className="text-slate-500 mt-1.5 text-xs sm:text-sm tracking-wide">
            Ecosistema integrato per il calcolo delle performance, del fatturato e dei tempi di risposta del laboratorio
          </p>
        </div>

        {/* Mini tabs per navigare le sottoschede delle statistiche */}
        <div className="flex bg-slate-200/60 p-1 rounded-xl border border-slate-250 flex-wrap gap-1 md:flex-nowrap">
          <button
            onClick={() => setActiveSubTab('fatturato')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'fatturato'
                ? 'bg-indigo-400 text-white shadow-xs'
                : 'text-slate-650 hover:bg-slate-100/50 hover:text-slate-900'
            }`}
          >
            <Coins className="h-3.5 w-3.5" />
            Analisi Fatturato
          </button>
          
          <button
            onClick={() => setActiveSubTab('tempi')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'tempi'
                ? 'bg-indigo-400 text-white shadow-xs'
                : 'text-slate-650 hover:bg-slate-100/50 hover:text-slate-900'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Tempi Analisi
          </button>

          <button
            onClick={() => setActiveSubTab('suggerite')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'suggerite'
                ? 'bg-indigo-400 text-white shadow-xs'
                : 'text-slate-650 hover:bg-slate-100/50 hover:text-slate-900'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Qualità & KPI
          </button>

          <button
            onClick={() => setActiveSubTab('magazzino')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'magazzino'
                ? 'bg-indigo-400 text-white shadow-xs'
                : 'text-slate-650 hover:bg-slate-100/50 hover:text-slate-900'
            }`}
          >
            <Beaker className="h-3.5 w-3.5 text-emerald-500 animate-pulse" />
            Valore Magazzino
          </button>

          <button
            onClick={() => setActiveSubTab('subappalti')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'subappalti'
                ? 'bg-indigo-400 text-white shadow-xs'
                : 'text-slate-650 hover:bg-slate-100/50 hover:text-slate-900'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Subappalti & Professionisti
          </button>

          <button
            onClick={() => setActiveSubTab('riesame')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'riesame'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-emerald-800 bg-emerald-50/70 hover:bg-emerald-100/80'
            }`}
          >
            <Award className="h-3.5 w-3.5" />
            Riesame ISO 17025
          </button>
        </div>
      </div>

      {/* MINI CRUSCOTTO OPERATIVO: CAMPIONI & QUALITA' ACCREDIA (Richiesta Utente) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Card 1: Campioni Totali */}
        <div className="bg-white rounded-2xl border border-slate-150 p-6 flex items-center justify-between shadow-3xs hover:shadow-2xs transition-all duration-300">
          <div className="space-y-1.5">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest block">Campioni Totali Accettati</span>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-slate-900 leading-none">
                {statisticheAggiuntive.campTot}
              </span>
              <span className="text-[10px] text-slate-400 font-semibold uppercase">Lotti in Lab</span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium">Volume complessivo dei campioni presi in carico</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shadow-2xs">
            <Beaker className="h-6 w-6" />
          </div>
        </div>

        {/* Card 2: Rapporti Accredia */}
        <div className="bg-white rounded-2xl border border-slate-150 p-6 flex items-center justify-between shadow-3xs hover:shadow-2xs transition-all duration-300">
          <div className="space-y-1.5">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest block">Rapporti con Marchio Accredia</span>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-emerald-600 leading-none">
                {statisticheAggiuntive.campioniAccredia}
              </span>
              <span className="text-[10px] text-emerald-500 font-bold uppercase flex items-center gap-0.5">
                🛡️ UNI CEI 17025
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium">Metodiche di prova coperte da accreditamento</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shadow-2xs">
            <ShieldCheck className="h-6 w-6" />
          </div>
        </div>

        {/* Card 3: Indice di Copertura */}
        <div className="bg-white rounded-2xl border border-slate-150 p-6 flex flex-col justify-between shadow-3xs hover:shadow-2xs transition-all duration-300">
          <div className="flex justify-between items-start">
            <div className="space-y-1">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest block">Grado di Accreditamento</span>
              <span className="text-2xl font-black text-slate-850 block">
                {statisticheAggiuntive.campTot > 0 
                  ? ((statisticheAggiuntive.campioniAccredia / statisticheAggiuntive.campTot) * 100).toFixed(1) 
                  : '0.0'}%
              </span>
            </div>
            <span className="px-2 py-0.5 bg-slate-55 text-slate-900 border border-slate-200 rounded-md text-[9px] font-extrabold uppercase">
              Rapporto Qualità
            </span>
          </div>
          
          <div className="mt-3.5 space-y-1.5">
            <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
              <div 
                className="h-full bg-slate-800 rounded-full transition-all duration-500"
                style={{ 
                  width: `${statisticheAggiuntive.campTot > 0 
                    ? (statisticheAggiuntive.campioniAccredia / statisticheAggiuntive.campTot) * 100 
                    : 0}%` 
                }}
              ></div>
            </div>
            <div className="flex justify-between text-[9px] text-slate-400 font-medium uppercase tracking-wider">
              <span>Flusso Standard</span>
              <span className="font-bold text-slate-700">Flusso Certificato</span>
            </div>
          </div>
        </div>

      </div>

      {/* ======================= TAB 1: ANALISI FATTURATO ======================= */}
      {activeSubTab === 'fatturato' && (
        <div className="space-y-6 animate-fadeIn">
          
          {/* Sezione Filtri per il Fatturato */}
          <div className="bg-white p-4 rounded-xl border border-slate-150 shadow-3xs flex flex-wrap gap-4 items-center justify-between">
            <div className="flex items-center gap-2 text-slate-400">
              <SlidersHorizontal className="h-4 w-4" />
              <span className="text-[10px] uppercase font-bold tracking-wider">Filti Incassi:</span>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {/* Filtro Anno */}
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-400 tracking-wider">ANNO:</span>
                <select
                  value={filterAnno}
                  onChange={(e) => setFilterAnno(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-700 focus:outline-none"
                >
                  <option value="Tutti">Tutti gli anni</option>
                  {anniDisponibili.map(anno => (
                    <option key={anno} value={anno}>{anno}</option>
                  ))}
                </select>
              </div>

              {/* Filtro Cliente */}
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-400 tracking-wider">CLIENTE:</span>
                <select
                  value={filterCliente}
                  onChange={(e) => setFilterCliente(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-700 focus:outline-none max-w-[180px]"
                >
                  <option value="Tutti">Tutti i clienti</option>
                  {clients.map(c => (
                    <option key={c.id} value={c.id}>{c.denominazione}</option>
                  ))}
                </select>
              </div>

              {/* Filtro Categoria */}
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-400 tracking-wider">CATEGORIA:</span>
                <select
                  value={filterCategoria}
                  onChange={(e) => setFilterCategoria(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-700 focus:outline-none"
                >
                  <option value="Tutti">Tutte le categorie</option>
                  {categorieMerceologiche.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Valore Totale in evidenza + KPI Reali da Fatturazione & Incassi */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Card 1: Fatturato Contrattualizzato (Preventivi Approvati) */}
            <div className="bg-gradient-to-br from-emerald-600 to-teal-700 p-5 rounded-2xl text-white shadow-xs relative overflow-hidden">
              <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-100 block">
                Volume Approvato (Preventivi)
              </span>
              <span className="text-2xl font-black block mt-1.5 tracking-tight font-mono">
                € {fatturatoAnalizzato.totaleGenerale.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <p className="text-[10.5px] text-emerald-100/90 mt-2 leading-snug">
                Valore netto delle offerte approvate per i filtri selezionati
              </p>
            </div>

            {/* Card 2: Fatturato Realmente Emesso (Pratiche Fatturate) */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-3xs flex flex-col justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-indigo-600 block">
                  Fatturato Emesso (Fatture)
                </span>
                <span className="text-2xl font-black text-slate-900 block mt-1.5 font-mono">
                  € {fatturatoAnalizzato.totaleFatturatoEmesso.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <p className="text-[10.5px] text-slate-500 mt-2 font-medium">
                <strong>{fatturatoAnalizzato.countPraticheFatturate}</strong> pratiche fatturate (IVA 22% escl.)
              </p>
            </div>

            {/* Card 3: Incassato / Saldato */}
            <div className="bg-emerald-50/50 p-5 rounded-2xl border border-emerald-200 shadow-3xs flex flex-col justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-800 block">
                  Incassato / Pagato ✓
                </span>
                <span className="text-2xl font-black text-emerald-700 block mt-1.5 font-mono">
                  € {fatturatoAnalizzato.totaleIncassatoPagato.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <p className="text-[10.5px] text-emerald-700 mt-2 font-semibold">
                <strong>{fatturatoAnalizzato.countPratichePagate}</strong> pratiche saldate ({fatturatoAnalizzato.totalePraticheRegistrate > 0 ? ((fatturatoAnalizzato.totaleIncassatoPagato / fatturatoAnalizzato.totalePraticheRegistrate) * 100).toFixed(0) : 0}% del registrato)
              </p>
            </div>

            {/* Card 4: Da Incassare / Insoluto */}
            <div className="bg-amber-50/50 p-5 rounded-2xl border border-amber-200 shadow-3xs flex flex-col justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-amber-800 block">
                  Da Incassare / Aperto ⏳
                </span>
                <span className="text-2xl font-black text-amber-700 block mt-1.5 font-mono">
                  € {fatturatoAnalizzato.totaleDaIncassare.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <p className="text-[10.5px] text-amber-800 mt-2 font-semibold">
                <strong>{fatturatoAnalizzato.countPraticheDaPagare}</strong> non saldate (di cui € {fatturatoAnalizzato.totaleFatturatoNonPagato.toLocaleString('it-IT', { minimumFractionDigits: 2 })} già fatturate)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* Grafico/Ripartizione 1: Per Categoria Merceologica */}
            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs">
              <div className="flex justify-between items-center mb-5">
                <div>
                  <h3 className="font-black text-sm text-slate-850 tracking-tight uppercase">Ripartizione per Categoria</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">Suddivisione delle entrate per settore analitico</p>
                </div>
                <span className="p-1 px-2.5 bg-slate-100 text-slate-600 font-bold rounded-lg text-xs font-mono">
                  {fatturatoAnalizzato.categorieOrdinate.length} Categorie
                </span>
              </div>

              <div className="space-y-4">
                {fatturatoAnalizzato.categorieOrdinate.map((item, idx) => {
                  const perc = fatturatoAnalizzato.totaleGenerale > 0 
                    ? (item.valore / fatturatoAnalizzato.totaleGenerale) * 100 
                    : 0;
                  
                  // Palette dinamica per barre
                  const barColors = ['bg-emerald-500', 'bg-blue-500', 'bg-purple-500', 'bg-amber-500', 'bg-pink-500'];
                  const barColor = barColors[idx % barColors.length];

                  return (
                    <div key={item.nome} className="space-y-1.5">
                      <div className="flex justify-between items-center text-xs font-medium">
                        <span className="text-slate-800 font-bold">{item.nome}</span>
                        <div className="text-right space-x-1.5">
                          <span className="text-slate-450 font-mono text-[11px]">({perc.toFixed(1)}%)</span>
                          <span className="text-slate-900 font-bold">€ {item.valore.toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                        </div>
                      </div>
                      <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div 
                          className={`h-full ${barColor} rounded-full transition-all duration-500`}
                          style={{ width: `${perc}%` }}
                        ></div>
                      </div>
                    </div>
                  );
                })}
                
                {fatturatoAnalizzato.categorieOrdinate.length === 0 && (
                  <div className="text-center py-10 text-xs text-slate-400">
                    Nessun ricavo trovato per i filtri selezionati.
                  </div>
                )}
              </div>
            </div>

            {/* Grafico/Ripartizione 2: Per Cliente */}
            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs">
              <div className="flex justify-between items-center mb-5">
                <div>
                  <h3 className="font-black text-sm text-slate-850 tracking-tight uppercase">Raffronto per Clienti</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">Incidenza dei ricavi per i principali committenti</p>
                </div>
                <span className="p-1 px-2.5 bg-slate-100 text-slate-600 font-bold rounded-lg text-xs font-mono">
                  Top Buyers
                </span>
              </div>

              <div className="space-y-4">
                {fatturatoAnalizzato.clientiOrdinati.map((item, idx) => {
                  const perc = fatturatoAnalizzato.totaleGenerale > 0 
                    ? (item.valore / fatturatoAnalizzato.totaleGenerale) * 100 
                    : 0;

                  return (
                    <div key={item.nome} className="space-y-1.5">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-800 font-bold truncate max-w-[200px]">{item.nome}</span>
                        <div className="text-right space-x-1.5">
                          <span className="text-slate-450 font-mono text-[11px]">({perc.toFixed(1)}%)</span>
                          <span className="text-slate-900 font-bold">€ {item.valore.toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                        </div>
                      </div>
                      <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-slate-750 rounded-full transition-all duration-500"
                          style={{ width: `${perc}%` }}
                        ></div>
                      </div>
                    </div>
                  );
                })}

                {fatturatoAnalizzato.clientiOrdinati.length === 0 && (
                  <div className="text-center py-10 text-xs text-slate-400">
                    Nessun ricavo suddiviso per cliente.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* SEZIONE COMPRENSIVA DI ANDAMENTO ANNUO E MENSILE TRAMITE RECHARTS (Interattivo) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* 1) ANDAMENTO MENSILE RECHARTS - ANNO CORRENTE */}
            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-4">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-black text-sm text-slate-850 tracking-tight uppercase flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-emerald-500" />
                    Fatturato Mensile - Anno Corrente (2026)
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">Suddivisione del fatturato totale mensile registrato nell&apos;anno d&apos;esercizio corrente</p>
                </div>
                <div className="flex flex-col items-end">
                  <span className="text-[9px] font-extrabold text-emerald-600 bg-emerald-50 border border-emerald-200/60 px-2 py-0.5 rounded-md uppercase tracking-wider font-mono">
                    Anno 2026
                  </span>
                </div>
              </div>

              {fatturatoAnalizzato.andamentoMensileAnnoCorrente.length > 0 ? (
                <div className="h-64 w-full pr-4">
                  <RechartsResponsiveContainer width="100%" height="100%">
                    <RechartsBarChart 
                      data={fatturatoAnalizzato.andamentoMensileAnnoCorrente}
                      margin={{ top: 10, right: 5, left: -10, bottom: 0 }}
                    >
                      <RechartsCartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <RechartsXAxis 
                        dataKey="nome" 
                        stroke="#94a3b8" 
                        fontSize={10} 
                        fontWeight="bold" 
                        tickLine={false} 
                        axisLine={false} 
                      />
                      <RechartsYAxis 
                        stroke="#94a3b8" 
                        fontSize={9} 
                        fontWeight="bold"
                        tickLine={false} 
                        axisLine={false} 
                        tickFormatter={(value) => `€${value >= 1000 ? (value / 1000).toFixed(0) + 'k' : value}`}
                      />
                      <RechartsTooltip 
                        cursor={{ fill: '#f8fafc' }}
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl shadow-lg text-white">
                                <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Mese: {label}</p>
                                <p className="text-xs font-black text-emerald-400 mt-0.5">
                                  € {payload[0].value?.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <RechartsBar dataKey="valore" radius={[6, 6, 0, 0]}>
                        {fatturatoAnalizzato.andamentoMensileAnnoCorrente.map((entry, idx) => (
                          <RechartsCell 
                            key={`cell-${idx}`} 
                            fill={idx % 2 === 0 ? '#10b981' : '#059669'} 
                            className="transition-all duration-300 hover:opacity-80 cursor-pointer"
                          />
                        ))}
                      </RechartsBar>
                    </RechartsBarChart>
                  </RechartsResponsiveContainer>
                </div>
              ) : (
                <div className="text-center py-20 text-xs text-slate-400 bg-slate-50 border border-slate-150/50 rounded-xl">
                  Dati di fatturato per l&apos;anno corrente non programmatori.
                </div>
              )}
            </div>

            {/* 2) ANDAMENTO ANNUALE RECHARTS (Trend di crescita) */}
            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-4">
              <div>
                <h3 className="font-black text-sm text-slate-850 tracking-tight uppercase flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-emerald-500" />
                  Andamento del Fatturato Annuo (Trend di Crescita)
                </h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Valore complessivo anno su anno (ottimizzato per evidenziare la crescita)</p>
              </div>

              {fatturatoAnalizzato.trendAnnuoOrdinato.length > 0 ? (
                <div className="h-64 w-full pr-4">
                  <RechartsResponsiveContainer width="100%" height="100%">
                    <RechartsBarChart 
                      data={fatturatoAnalizzato.trendAnnuoOrdinato}
                      margin={{ top: 10, right: 5, left: -5, bottom: 0 }}
                    >
                      <RechartsCartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <RechartsXAxis 
                        dataKey="nome" 
                        stroke="#94a3b8" 
                        fontSize={10} 
                        fontWeight="bold" 
                        tickLine={false} 
                        axisLine={false} 
                      />
                      <RechartsYAxis 
                        stroke="#94a3b8" 
                        fontSize={9} 
                        fontWeight="bold"
                        tickLine={false} 
                        axisLine={false} 
                        tickFormatter={(value) => `€${value >= 1000 ? (value / 1000).toFixed(0) + 'k' : value}`}
                      />
                      <RechartsTooltip 
                        cursor={{ fill: '#f8fafc' }}
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl shadow-lg text-white">
                                <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Anno {label}</p>
                                <p className="text-xs font-black text-emerald-400 mt-0.5">
                                  € {payload[0].value?.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <RechartsBar dataKey="valore" radius={[6, 6, 0, 0]}>
                        {fatturatoAnalizzato.trendAnnuoOrdinato.map((entry, idx) => (
                          <RechartsCell 
                            key={`cell-${idx}`} 
                            fill={idx % 2 === 0 ? '#0f172a' : '#1e293b'} 
                            className="transition-all duration-300 hover:opacity-80 cursor-pointer"
                          />
                        ))}
                      </RechartsBar>
                    </RechartsBarChart>
                  </RechartsResponsiveContainer>
                </div>
              ) : (
                <div className="text-center py-20 text-xs text-slate-400 bg-slate-50 border border-slate-150/50 rounded-xl">
                  Trend annuo non ancora popolato per i filtri selezionati.
                </div>
              )}
            </div>

          </div>

        </div>
      )}


      {/* ======================= TAB 2: TEMPI DI ANALISI ======================= */}
      {activeSubTab === 'tempi' && (
        <div className="space-y-6 animate-fadeIn">
          
          <div className="bg-white p-4 rounded-xl border border-slate-150 shadow-3xs flex flex-wrap gap-4 items-center justify-between">
            <div className="flex items-center gap-2 text-slate-400">
              <CalendarRange className="h-4 w-4" />
              <span className="text-[10px] uppercase font-bold tracking-wider">Filtro Lead-Times:</span>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {/* Filtro Mese/Periodo */}
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-400 tracking-wider">PERIODO (MESE):</span>
                <select
                  value={filterPeriodoMese}
                  onChange={(e) => setFilterPeriodoMese(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-700 focus:outline-none"
                >
                  <option value="Tutti">Tutti i mesi</option>
                  <option value="Gennaio">Gennaio</option>
                  <option value="Febbraio">Febbraio</option>
                  <option value="Marzo">Marzo</option>
                  <option value="Aprile">Aprile</option>
                  <option value="Maggio">Maggio</option>
                  <option value="Giugno">Giugno</option>
                  <option value="Luglio">Luglio</option>
                  <option value="Agosto">Agosto</option>
                  <option value="Settembre">Settembre</option>
                  <option value="Ottobre">Ottobre</option>
                  <option value="Novembre">Novembre</option>
                  <option value="Dicembre">Dicembre</option>
                </select>
              </div>

              {/* Filtro Categoria Chimica per Tempi */}
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-400 tracking-wider">CATEGORIA:</span>
                <select
                  value={filterTempiCategoria}
                  onChange={(e) => setFilterTempiCategoria(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-700 focus:outline-none"
                >
                  <option value="Tutti">Tutte le categorie</option>
                  {categorieMerceologiche.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Griglia KPI Tempi */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            {/* KPI 1: Tempo Medio Previsto */}
            <div className="bg-white rounded-2xl border border-slate-150 p-5 shadow-3xs flex justify-between items-center">
              <div>
                <span className="text-[10px] font-bold text-slate-450 uppercase block tracking-wider">Durata Prevista Media</span>
                <span className="text-2xl font-black text-slate-850 block mt-1.5 leading-none">
                  {analisiTempiDati.mediaPrevista.toFixed(1)} Giorni
                </span>
                <span className="text-[9px] text-slate-400 block mt-1">Definito dal listino delle prove</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-150">
                <Calendar className="h-5 w-5 text-slate-400" />
              </div>
            </div>

            {/* KPI 2: Tempo Medio Effettivo */}
            <div className="bg-white rounded-2xl border border-slate-150 p-5 shadow-3xs flex justify-between items-center">
              <div>
                <span className="text-[10px] font-bold text-slate-450 uppercase block tracking-wider">Riquadro Esecuzione Reale</span>
                <span className="text-2xl font-black text-slate-850 block mt-1.5 leading-none">
                  {analisiTempiDati.mediaEffettiva.toFixed(1)} Giorni
                </span>
                <span className="text-[9px] text-slate-400 block mt-1">Tempo medio misurato sul campo</span>
              </div>
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-100">
                <Clock className="h-5 w-5 text-amber-600 animate-pulse" />
              </div>
            </div>

            {/* KPI 3: Scoostamento Complessivo */}
            <div className="bg-white rounded-2xl border border-slate-150 p-5 shadow-3xs flex justify-between items-center">
              <div>
                <span className="text-[10px] font-bold text-slate-450 uppercase block tracking-wider">Stato dei Ritardi</span>
                {(() => {
                  const scarto = analisiTempiDati.mediaEffettiva - analisiTempiDati.mediaPrevista;
                  const isLate = scarto > 0;
                  return (
                    <>
                      <span className={`text-2xl font-black block mt-1.5 leading-none flex items-center gap-1.5 ${isLate ? 'text-red-600' : 'text-emerald-600'}`}>
                        {isLate ? `+${scarto.toFixed(1)}` : `${scarto.toFixed(1)}`} Giorni
                        {isLate ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-1">
                        Sforamenti in {analisiTempiDati.percentualeRitardo.toFixed(0)}% dei lotti
                      </span>
                    </>
                  );
                })()}
              </div>
              <div className="p-3 bg-rose-50 rounded-xl border border-rose-100">
                <AlertCircle className="h-5 w-5 text-rose-500" />
              </div>
            </div>

          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* Sezione Sinistra: Confronto dei Tempi per Categoria */}
            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-5">
              <div>
                <h3 className="font-black text-sm text-slate-850 tracking-tight uppercase">Confronto Tempi per Categoria</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Analisi del lead-time medio previsto vs effettivo</p>
              </div>

              <div className="space-y-4">
                {analisiTempiDati.tempiPerCategoriaList.map((item) => {
                  const diff = item.mediaEffettiva - item.mediaPrevista;
                  const isLate = diff > 0;
                  
                  return (
                    <div key={item.nome} className="p-3.5 bg-slate-50 rounded-xl border border-slate-150">
                      <div className="flex justify-between items-center mb-2">
                        <span className="font-bold text-xs text-slate-800">{item.nome}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${isLate ? 'bg-amber-50 text-amber-700 border border-amber-100' : 'bg-emerald-50 text-emerald-700 border border-emerald-100'}`}>
                          {isLate ? `Sforamento: +${diff.toFixed(1)}gg` : `In anticipo/orario: ${diff.toFixed(1)}gg`}
                        </span>
                      </div>

                      {/* Bar Indicators */}
                      <div className="space-y-1.5">
                        {/* Previsto */}
                        <div className="flex items-center gap-3">
                          <span className="text-[9px] font-bold text-slate-400 w-12">PREVISTO:</span>
                          <div className="flex-1 h-2 bg-slate-200/60 rounded-full overflow-hidden">
                            <div 
                              className="h-full bg-slate-400 rounded-full"
                              style={{ width: `${Math.min(100, (item.mediaPrevista / 12) * 100)}%` }}
                            ></div>
                          </div>
                          <span className="text-[10px] font-mono font-bold text-slate-500 w-8 text-right">
                            {item.mediaPrevista.toFixed(1)}g
                          </span>
                        </div>

                        {/* Effettivo */}
                        <div className="flex items-center gap-3">
                          <span className="text-[9px] font-bold text-slate-400 w-12">REALE:</span>
                          <div className="flex-1 h-2 bg-slate-200/60 rounded-full overflow-hidden">
                            <div 
                              className={`h-full ${isLate ? 'bg-amber-500' : 'bg-emerald-500'} rounded-full`}
                              style={{ width: `${Math.min(100, (item.mediaEffettiva / 12) * 100)}%` }}
                            ></div>
                          </div>
                          <span className="text-[10px] font-mono font-bold text-slate-900 w-8 text-right">
                            {item.mediaEffettiva.toFixed(1)}g
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {analisiTempiDati.tempiPerCategoriaList.length === 0 && (
                  <div className="text-center py-6 text-xs text-slate-400">
                    Nessun campione registrato o preventivo associato per calcolare i tempi.
                  </div>
                )}
              </div>
            </div>

            {/* Sezione Destra: Periodicità dei ritardi lungo l'Anno */}
            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-5">
              <div>
                <h3 className="font-black text-sm text-slate-850 tracking-tight uppercase">Periodicità Sforamenti (Mesi dell&apos;Anno)</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Andamento dei giorni effettivi riscontrati per ciascuna stagione produttiva</p>
              </div>

              <div className="space-y-4">
                <div className="bg-blue-50/50 p-3 rounded-xl border border-blue-100 text-[10px] text-blue-700 leading-relaxed">
                  💡 <strong>Nota del Direttore Scientifico:</strong> Durante il periodo estivo, i mesi di <strong>Luglio, Agosto e Settembre</strong> tendono a registrare colli di bottiglia logistici a causa dei flussi di uve e cereali. Si consiglia un aumento temporaneo dello staff di tecnici designati.
                </div>

                <div className="divide-y divide-slate-150">
                  {analisiTempiDati.mesiOrdinatiSolari.map((m) => {
                    const diff = m.mediaEffettiva - m.mediaPrevista;
                    const isLate = diff > 0;
                    return (
                      <div key={m.nome} className="py-2.5 flex justify-between items-center text-xs">
                        <div>
                          <strong className="text-slate-800">{m.nome}</strong>
                          <span className="text-[10px] text-slate-400 block mt-0.5">
                            {m.conteggio} campioni accettati • {m.ritardi} in ritardo
                          </span>
                        </div>

                        <div className="text-right">
                          <div className="flex items-center gap-1.5 font-bold justify-end">
                            <span className="text-slate-500 font-mono">
                              Previsti {m.mediaPrevista.toFixed(0)}gg vs Reali {m.mediaEffettiva.toFixed(1)}gg
                            </span>
                          </div>
                          <span className={`text-[9px] font-semibold mt-0.5 block ${isLate ? 'text-amber-600': 'text-emerald-600'}`}>
                            {isLate ? `Sforamento stagionale di +${diff.toFixed(1)}gg` : 'Nessun collo di bottiglia registrato'}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {analisiTempiDati.mesiOrdinatiSolari.length === 0 && (
                    <div className="text-center py-6 text-xs text-slate-400">
                      I dati sui mesi attivi non sono sufficienti per tracciare la stagionalità.
                    </div>
                  )}
                </div>
              </div>
            </div>

          </div>

        </div>
      )}


      {/* ======================= TAB 3: SUGGERITE, CONVERSIONE & REAGENTI ======================= */}
      {activeSubTab === 'suggerite' && (
        <div className="space-y-6 animate-fadeIn">
          
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Box 1: Conversione Preventivi */}
            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-4">
              <div>
                <h3 className="font-extrabold text-sm text-slate-850 uppercase tracking-tight">Tasso di Accettazione</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Percentuale di preventivi inviati e approvati dai clienti</p>
              </div>

              {/* SVG Cerchio / Donut Chart */}
              <div className="flex justify-center items-center py-4 relative">
                <svg className="w-32 h-32 transform -rotate-90">
                  <circle
                    cx="64"
                    cy="64"
                    r="50"
                    stroke="#f1f5f9"
                    strokeWidth="10"
                    fill="transparent"
                  />
                  <circle
                    cx="64"
                    cy="64"
                    r="50"
                    stroke="#10b981"
                    strokeWidth="10"
                    fill="transparent"
                    strokeDasharray={2 * Math.PI * 50}
                    strokeDashoffset={2 * Math.PI * 50 * (1 - statisticheAggiuntive.tassoConversioneApprovati / 100)}
                    className="transition-all duration-1000 ease-in-out"
                  />
                </svg>
                <div className="absolute text-center">
                  <span className="text-xl font-black text-slate-900 block leading-none">
                    {statisticheAggiuntive.tassoConversioneApprovati.toFixed(1)}%
                  </span>
                  <span className="text-[8px] text-slate-400 font-bold block mt-1 uppercase tracking-wider">
                    Tasso Conversione
                  </span>
                </div>
              </div>

              {/* Dettagli Conversione */}
              <div className="space-y-2 mt-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">In Approvazione:</span>
                  <span className="font-bold text-slate-700">{statisticheAggiuntive.prevInApprovazione}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Approvati / Fatturati:</span>
                  <span className="font-bold text-emerald-600">{statisticheAggiuntive.prevApprovati + statisticheAggiuntive.prevFatturati}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Rifiutati dal cliente:</span>
                  <span className="font-bold text-rose-500">{statisticheAggiuntive.prevRifiutati}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Scaduti automaticamente:</span>
                  <span className="font-bold text-orange-500">{statisticheAggiuntive.prevScaduti}</span>
                </div>
              </div>
            </div>

            {/* Box 2: Qualità dell'Idoneità all'Arrivo */}
            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-4">
              <div>
                <h3 className="font-extrabold text-sm text-slate-850 uppercase tracking-tight">Qualità Merci in Arrivo</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Analisi dello stato di idoneità dei campioni accettati</p>
              </div>

              <div className="space-y-3.5 py-2">
                {/* Idoneo */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-emerald-700">Idonei</span>
                    <span>{statisticheAggiuntive.campIdonei} ({statisticheAggiuntive.percentIdonei.toFixed(1)}%)</span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${statisticheAggiuntive.percentIdonei}%` }}></div>
                  </div>
                </div>

                {/* Accettato con Riserva */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-amber-700">Accettazione con Riserva</span>
                    <span>{statisticheAggiuntive.campRiserva} ({statisticheAggiuntive.percentRiserva.toFixed(1)}%)</span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-500 rounded-full" style={{ width: `${statisticheAggiuntive.percentRiserva}%` }}></div>
                  </div>
                </div>

                {/* Non Idoneo */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-rose-700">Respinti / Non Idonei</span>
                    <span>{statisticheAggiuntive.campNonIdonei} ({statisticheAggiuntive.percentNonIdonei.toFixed(1)}%)</span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-rose-500 rounded-full" style={{ width: `${statisticheAggiuntive.percentNonIdonei}%` }}></div>
                  </div>
                </div>
              </div>

              <div className="text-[9px] text-slate-400 pt-1 leading-relaxed">
                Rapporto sintetico dell&apos;anagrafica accettazioni merci. Campioni non idonei o con riserva richiedono l&apos;approvazione del responsabile di reparto prima della sottoscrizione del certificato.
              </div>
            </div>

            {/* Box 3: Allerta e Scorte Reagenti */}
            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-4">
              <div>
                <h3 className="font-extrabold text-sm text-slate-850 uppercase tracking-tight">Salute Reagenti Chimici</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Controllo scorte di magazzino e date di scadenza lotti</p>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-1">
                <div className="bg-rose-50/50 p-4 rounded-xl border border-rose-100 text-center space-y-1">
                  <span className="text-xl font-extrabold text-rose-600 block">
                    {statisticheAggiuntive.sottoScorta}
                  </span>
                  <span className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider leading-tight">
                    Sotto Scorta Minima
                  </span>
                </div>

                <div className="bg-amber-50/50 p-4 rounded-xl border border-amber-100 text-center space-y-1">
                  <span className="text-xl font-extrabold text-amber-600 block">
                    {statisticheAggiuntive.scadutiOScadenzaStretta}
                  </span>
                  <span className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider leading-tight">
                    Scadenza &lt; 30 Giorni
                  </span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-150 text-[10px] leading-relaxed text-slate-500 flex gap-2">
                <HelpCircle className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  Disporre l&apos;approvvigionamento tempestivo dei lotti chimici in allarme per evitare l&apos;interruzione delle procedure analitiche accreditate.
                </span>
              </div>
            </div>

          </div>

          {/* NUOVA SEZIONE DI STATISTICHE SUGGERITE DA IMPLEMENTARE SU RICHIESTA */}
          <div className="pt-6 border-t border-slate-150 mt-8">
            <h2 className="text-lg font-black text-slate-850 tracking-tight uppercase flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-500" />
              Suggerimenti & Metriche Logistiche Avanzate
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Metriche di performance operativa, scontrino medio contrattualizzato e incidenza merceologica calcolati in tempo reale
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">

            {/* Box 4: Business Insights e Carico di Lavoro */}
            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-5">
              <div>
                <h3 className="font-extrabold text-sm text-slate-850 uppercase tracking-tight">Efficienza Operativa</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Scontrino medio approvato e stato di avanzamento complessivo</p>
              </div>

              {/* Scontrino Medio */}
              <div className="p-4 bg-emerald-50/50 border border-emerald-100 rounded-xl flex justify-between items-center">
                <div>
                  <span className="text-[9px] font-bold text-slate-400 block uppercase tracking-wider">Valore Medio Preventivi</span>
                  <span className="text-xl font-black text-emerald-700 block mt-1">
                    € {statisticheAggiuntive.scontrinoMedio.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <Coins className="h-7 w-7 text-emerald-500/80" />
              </div>

              {/* Stato Avanzamento */}
              <div className="space-y-2.5">
                <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Stato Lotti in Laboratorio</span>
                
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 bg-slate-50 border border-slate-150 rounded-lg">
                    <span className="text-xs font-bold text-slate-700 block">{statisticheAggiuntive.campInAttesa}</span>
                    <span className="text-[9px] text-slate-400">In Attesa d'Inizio</span>
                  </div>
                  <div className="p-2 bg-blue-50 border border-blue-100 rounded-lg">
                    <span className="text-xs font-bold text-blue-700 block">{statisticheAggiuntive.campInCorso}</span>
                    <span className="text-[9px] text-blue-400">In Corso d'Analisi</span>
                  </div>
                  <div className="p-2 bg-emerald-50 border border-emerald-100 rounded-lg">
                    <span className="text-xs font-bold text-emerald-700 block">{statisticheAggiuntive.campCompletati}</span>
                    <span className="text-[9px] text-emerald-450">Referti Completati</span>
                  </div>
                  <div className="p-2 bg-rose-50 border border-rose-100 rounded-lg">
                    <span className="text-xs font-bold text-rose-700 block">{statisticheAggiuntive.campAnnullati}</span>
                    <span className="text-[9px] text-rose-400">Lotti Annullati</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Box 5: Analisi Matrici più testate */}
            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-4">
              <div>
                <h3 className="font-extrabold text-sm text-slate-850 uppercase tracking-tight">Distribuzione Matrici</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Le tipologie di campione accolte con maggior frequenza</p>
              </div>

              <div className="space-y-3 pt-1">
                {statisticheAggiuntive.matriciOrdinate.map((item) => {
                  const maxConteggio = Math.max(...statisticheAggiuntive.matriciOrdinate.map(m => m.conteggio), 1);
                  const percBar = (item.conteggio / maxConteggio) * 100;
                  
                  return (
                    <div key={item.nome} className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-700">
                        <span className="font-bold">{item.nome}</span>
                        <span className="font-mono text-[10px] text-slate-500 font-bold">{item.conteggio} campioni</span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-slate-700 rounded-full transition-all duration-500" 
                          style={{ width: `${percBar}%` }}
                        ></div>
                      </div>
                    </div>
                  );
                })}

                {statisticheAggiuntive.matriciOrdinate.length === 0 && (
                  <div className="text-center py-6 text-xs text-slate-400">
                    Nessun dato sulle matrici registrato nelle accettazioni.
                  </div>
                )}
              </div>
            </div>

            {/* Box 7: Andamento Mensile Accredia */}
            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-4 lg:col-span-3">
              <div>
                <h3 className="font-extrabold text-sm text-slate-850 uppercase tracking-tight">Andamento Mensile Prove Accreditate</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Rapporti di prova emessi (totali vs marchiati ACCREDIA) e relativa incidenza percentuale</p>
              </div>

              <div className="h-64 mt-4">
                <RechartsResponsiveContainer width="100%" height="100%">
                  <RechartsComposedChart
                    data={statisticheAggiuntive.accrediaMensileData}
                    margin={{ top: 20, right: 30, left: -20, bottom: 5 }}
                  >
                    <RechartsCartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <RechartsXAxis 
                      dataKey="name" 
                      tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 700 }} 
                      stroke="#f1f5f9"
                    />
                    <RechartsYAxis 
                      yAxisId="left" 
                      orientation="left" 
                      tick={{ fill: '#94a3b8', fontSize: 10 }} 
                      stroke="#f1f5f9"
                    />
                    <RechartsYAxis 
                      yAxisId="right" 
                      orientation="right" 
                      tickFormatter={(val) => `${val}%`}
                      tick={{ fill: '#0ea5e9', fontSize: 10, fontWeight: 700 }} 
                      stroke="#f1f5f9"
                    />
                    <RechartsTooltip 
                      contentStyle={{ background: '#0f172a', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '11px', fontWeight: 'bold' }}
                      itemStyle={{ color: '#fff' }}
                      formatter={(value, name) => {
                        if (name === "percentuale") return [`${value}%`, "Incidenza Accredia"];
                        if (name === "totali") return [value, "Totale Rapporti"];
                        if (name === "accredia") return [value, "Rapporti Accredia"];
                        return [value, name];
                      }}
                    />
                    <RechartsLegend wrapperStyle={{ fontSize: '11px', fontWeight: 600, color: '#64748b' }} />
                    <RechartsBar yAxisId="left" dataKey="totali" name="Totale Rapporti" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                    <RechartsBar yAxisId="left" dataKey="accredia" name="Rapporti Accredia" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <RechartsLine 
                      yAxisId="right" 
                      type="monotone" 
                      dataKey="percentuale" 
                      name="Incidenza Accredia %" 
                      stroke="#0ea5e9" 
                      strokeWidth={3} 
                      dot={{ fill: '#0ea5e9', strokeWidth: 2, r: 4 }} 
                    />
                  </RechartsComposedChart>
                </RechartsResponsiveContainer>
              </div>
            </div>

            {/* Box 6: Le 5 Prove Singole più richieste */}
            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-4">
              <div>
                <h3 className="font-extrabold text-sm text-slate-850 uppercase tracking-tight">Top 5 Analisi Richieste</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Metodiche analitiche più valorizzate nei preventivi emessi</p>
              </div>

              <div className="space-y-3 pt-1">
                {statisticheAggiuntive.provePiuRichieste.map((item, idx) => (
                  <div key={item.nome} className="flex justify-between items-center text-xs pb-1 border-b border-slate-100 last:border-0 last:pb-0 font-medium">
                    <div className="flex items-center gap-2 max-w-[200px] truncate">
                      <span className="font-bold text-slate-350 font-mono">#{idx+1}</span>
                      <span className="font-semibold text-slate-800 truncate" title={item.nome}>{item.nome}</span>
                    </div>
                    <span className="font-mono text-slate-900 font-bold bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">
                      x{item.quantita}
                    </span>
                  </div>
                ))}

                {statisticheAggiuntive.provePiuRichieste.length === 0 && (
                  <div className="text-center py-6 text-xs text-slate-400 font-semibold text-rose-600">
                    Nessuna prova singola registrata nei preventivi.
                  </div>
                )}
              </div>
            </div>

          </div>

        </div>
      )}

      {activeSubTab === 'magazzino' && (
        <div className="space-y-6 animate-fadeIn mt-6">
          {/* Card di copertina e filtri per il magazzino */}
          <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h2 className="text-xl font-extrabold text-slate-850 tracking-tight flex items-center gap-2 font-sans md:text-lg">
                <Beaker className="h-5 w-5 text-emerald-600 animate-pulse" />
                Valutazione del Valore Economico di Magazzino
              </h2>
              <p className="text-xs text-slate-400 mt-1 font-sans">
                Visualizza e calcola l'investimento finanziario nei reagenti stoccati e pronti all'uso in laboratorio
              </p>
            </div>

            {/* Pulsanti Filtro Stato Reagenti */}
            <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 self-stretch md:self-auto gap-1">
              <button
                type="button"
                onClick={() => setFilterStatoReagenti('tutti')}
                className={`flex-1 md:flex-none px-3 py-1 text-xs font-bold transition whitespace-nowrap cursor-pointer rounded-lg ${
                  filterStatoReagenti === 'tutti'
                    ? 'bg-indigo-400 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tutti i Prodotti
              </button>
              <button
                type="button"
                onClick={() => setFilterStatoReagenti('nonScaduti')}
                className={`flex-1 md:flex-none px-3 py-1 text-xs font-bold transition whitespace-nowrap cursor-pointer rounded-lg ${
                  filterStatoReagenti === 'nonScaduti'
                    ? 'bg-indigo-400 text-white shadow-xs'
                    : 'text-slate-650 hover:text-slate-900'
                }`}
              >
                Solo Non Scaduti
              </button>
              <button
                type="button"
                onClick={() => setFilterStatoReagenti('scaduti')}
                className={`flex-1 md:flex-none px-3 py-1 text-xs font-bold transition whitespace-nowrap cursor-pointer rounded-lg ${
                  filterStatoReagenti === 'scaduti'
                    ? 'bg-indigo-400 text-white shadow-xs'
                    : 'text-slate-650 hover:text-slate-900'
                }`}
              >
                Solo Scaduti
              </button>
            </div>
          </div>

          {/* Griglia Statistiche di Magazzino */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            {/* KPI 1: Valore Economico Complessivo */}
            <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-6 rounded-2xl shadow-3xs space-y-1">
              <span className="text-[10px] font-extrabold text-emerald-100/90 uppercase tracking-widest block font-sans">
                Valore Inventario {filterStatoReagenti === 'tutti' ? 'Totale' : filterStatoReagenti === 'nonScaduti' ? 'Non Scaduti' : 'Scaduti'}
              </span>
              <div className="text-4xl font-black leading-none pt-1">
                € {valoreMagazzinoTotale.toFixed(2)}
              </div>
              <p className="text-[11px] text-emerald-100/80 pt-2 flex items-center gap-1 font-sans">
                <CheckCircle2 className="h-3.5 w-3.5" /> Basato sul costo d'acquisto registrato
              </p>
            </div>

            {/* KPI 2: Quantità di Referenze diverse */}
            <div className="bg-white border border-slate-150 p-6 rounded-2xl shadow-3xs space-y-1">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest block font-sans">
                Articoli / Referenze in Magazzino
              </span>
              <div className="text-3xl font-black text-slate-900 leading-none pt-1">
                {filteredReagentiPerValore.length} <span className="text-xs text-slate-400 font-semibold uppercase">Prodotti</span>
              </div>
              <p className="text-[11px] text-slate-500 pt-2 flex items-center gap-1 font-sans">
                {reagenti.length - filteredReagentiPerValore.length === 0 ? (
                  <span>Tutti i prodotti del catalogo sono inclusi</span>
                ) : (
                  <span>Esclusi {reagenti.length - filteredReagentiPerValore.length} prodotti per via del filtro</span>
                )}
              </p>
            </div>

            {/* KPI 3: Indicazione Sintetica Scarti ed Errori */}
            <div className="bg-white border border-slate-150 p-6 rounded-2xl shadow-3xs space-y-1">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest block font-sans">
                Valore Scaduto (Giacenza da Eliminare)
              </span>
              <div className="text-3xl font-black text-rose-600 leading-none pt-1">
                € {reagenti.filter(r => getReagenteEffectiveExpiry(r) <= todayDate).reduce((sum, r) => sum + (r.costo || 0), 0).toFixed(2)}
              </div>
              <p className="text-[11px] text-slate-500 pt-2 flex items-center gap-1 font-sans">
                <AlertCircle className="h-3.5 w-3.5 text-rose-500 animate-bounce" /> Perdite dovute a prodotti già scaduti
              </p>
            </div>

          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Tabella / Elenco dei Prodotti valorizzati */}
            <div className="bg-white rounded-2xl border border-slate-150 p-5 shadow-3xs lg:col-span-2 space-y-4">
              <div>
                <h3 className="font-extrabold text-base text-slate-850 tracking-tight font-sans">Dettaglio Inventario & Costi</h3>
                <p className="text-[11px] text-slate-400 font-sans">Lista dei reagenti correnti con costo d'acquisto e anno di inserimento nel sistema</p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-150 text-slate-450 font-bold uppercase tracking-wider text-[10px]">
                      <th className="pb-3 text-left font-sans">Prodotto / Formula</th>
                      <th className="pb-3 text-center font-sans">Anno Acquisto</th>
                      <th className="pb-3 text-center font-sans">Giacenza</th>
                      <th className="pb-3 text-right font-sans">Prezzo Unitario</th>
                      <th className="pb-3 text-right font-sans">Stato Scadenza</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredReagentiPerValore.map((reag) => {
                      const isScad = getReagenteEffectiveExpiry(reag) <= todayDate;
                      const annoAcqDisplay = reag.annoAcquisto || (reag.dataAcquisto ? reag.dataAcquisto.split('-')[0] : 'N/D');
                      return (
                        <tr key={reag.id} className="hover:bg-slate-50/50">
                          <td className="py-3">
                            <span className="font-bold text-slate-800 block">{reag.nome}</span>
                            <span className="text-[10px] text-slate-400 font-mono block mt-0.5">{reag.formulaChimica ? `[${reag.formulaChimica}] · ` : ''}{reag.marcaProduttore}</span>
                          </td>
                          <td className="py-3 text-center font-bold text-slate-650">
                            {annoAcqDisplay}
                          </td>
                          <td className="py-3 text-center font-mono font-medium text-slate-750">
                            {reag.quantitaDisponibile} {reag.unitaMisura}
                          </td>
                          <td className="py-3 text-right font-extrabold text-slate-900">
                            € {reag.costo !== undefined ? Number(reag.costo).toFixed(2) : '0.00'}
                          </td>
                          <td className="py-3 text-right">
                            {isScad ? (
                              <span className="px-2 py-0.5 bg-rose-50 border border-rose-100 text-rose-700 rounded font-extrabold text-[9px] uppercase tracking-wider">
                                Scaduto
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-emerald-50 border border-emerald-100 text-emerald-800 rounded font-bold text-[9px]">
                                Valido
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredReagentiPerValore.length === 0 && (
                      <tr>
                        <td colSpan={5} className="text-center py-12 text-slate-400 font-bold font-sans">
                          Nessun reagente corrisponde ai filtri selezionati.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Grafico Caricamento dei reagentari per valore d'acquisto */}
            <div className="bg-white rounded-2xl border border-slate-150 p-5 shadow-3xs space-y-4 flex flex-col justify-between">
              <div>
                <h3 className="font-extrabold text-base text-slate-850 tracking-tight font-sans">Ripartizione Costo Reagenti</h3>
                <p className="text-[11px] text-slate-400 font-sans">Rappresentazione grafica del valore dei singoli prodotti in magazzino</p>
              </div>

              {filteredReagentiPerValore.length > 0 ? (
                <div className="h-64 mt-4">
                  <RechartsResponsiveContainer width="100%" height="100%">
                    <RechartsBarChart
                      data={filteredReagentiPerValore.map(r => ({
                        name: r.nome.length > 15 ? r.nome.substring(0, 15) + '...' : r.nome,
                        Costo: r.costo || 0
                      }))}
                      margin={{ top: 10, right: 10, left: -25, bottom: 5 }}
                    >
                      <RechartsCartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <RechartsXAxis 
                        dataKey="name" 
                        tick={{ fill: '#94a3b8', fontSize: 9 }} 
                        stroke="#f1f5f9"
                      />
                      <RechartsYAxis 
                        tick={{ fill: '#94a3b8', fontSize: 9 }} 
                        stroke="#f1f5f9"
                      />
                      <RechartsTooltip 
                        contentStyle={{ background: '#0f172a', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '10px' }}
                        itemStyle={{ color: '#10b981' }}
                      />
                      <RechartsBar dataKey="Costo" fill="#10b981" radius={[4, 4, 0, 0]}>
                        {filteredReagentiPerValore.map((_, index) => {
                          const isScad = getReagenteEffectiveExpiry(filteredReagentiPerValore[index]).getTime() <= Math.max(todayDate.getTime(), 0);
                          return (
                            <RechartsCell 
                              key={`cell-${index}`} 
                              fill={isScad ? '#e11d48' : '#10b981'} 
                            />
                          );
                        })}
                      </RechartsBar>
                    </RechartsBarChart>
                  </RechartsResponsiveContainer>
                </div>
              ) : (
                <div className="text-center py-20 text-slate-400 text-xs font-bold font-sans">
                  Nessun valore disponibile
                </div>
              )}

              <div className="border-t border-slate-100 pt-3 flex justify-between text-[10px] text-slate-400 font-bold uppercase tracking-wider font-sans">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500"></span> Validi</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-500"></span> Scaduti</span>
              </div>
            </div>

          </div>

        </div>
      )}

      {/* SOTTOSCHEDA 5: SUBAPPALTI & LIBERI PROFESSIONISTI */}
      {activeSubTab === 'subappalti' && (
        <div className="space-y-6">
          
          {/* Card KPI Subappalti */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-2">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest block">Spesa Esterna Totale</span>
              <div className="text-2xl font-black text-rose-600">
                € {subappaltiStats.totaleSpesaEsterna.toFixed(2)}
              </div>
              <p className="text-[11px] text-slate-500 font-medium">Costo sostenuto presso laboratori esterni partner</p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-2">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest block">Ricavi Prove Subappaltate</span>
              <div className="text-2xl font-black text-indigo-600">
                € {subappaltiStats.totaleRicaviSubappalti.toFixed(2)}
              </div>
              <p className="text-[11px] text-slate-500 font-medium">Fatturato lordo da analisi in subappalto</p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-2">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest block">Margine Lordo Laboratorio</span>
              <div className={`text-2xl font-black ${subappaltiStats.margineLordoTotale >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                € {subappaltiStats.margineLordoTotale.toFixed(2)}
              </div>
              <p className="text-[11px] text-slate-500 font-medium">
                Margine: <span className="font-bold text-slate-700">{subappaltiStats.marginePercentuale.toFixed(1)}%</span>
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-150 shadow-3xs space-y-2">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest block">Volume Prove Esterne</span>
              <div className="text-2xl font-black text-slate-900">
                {subappaltiStats.numProveSubappaltate}
              </div>
              <p className="text-[11px] text-slate-500 font-medium">Numero complessivo di test esternalizzati</p>
            </div>

          </div>

          {/* Griglia Tabella Laboratori ed Elenco Professionisti */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

            {/* Tabella Laboratori Esterni */}
            <div className="bg-white rounded-2xl border border-slate-150 p-5 shadow-3xs space-y-4">
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-indigo-600" />
                    Spesa e Margini per Laboratorio Esterno
                  </h3>
                  <p className="text-xs text-slate-400">ISO/IEC 17025 §6.6 - Valutazione dei fornitori di servizi analitici</p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-150 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                      <th className="pb-3 text-left">Laboratorio Partner</th>
                      <th className="pb-3 text-center">N° Test</th>
                      <th className="pb-3 text-right">Spesa Esterna</th>
                      <th className="pb-3 text-right">Ricavo Lab</th>
                      <th className="pb-3 text-right">Margine</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {subappaltiStats.perLaboratorioList.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-3 font-bold text-slate-800">
                          {item.labNome}
                        </td>
                        <td className="py-3 text-center font-mono font-medium text-slate-650">
                          {item.numProve}
                        </td>
                        <td className="py-3 text-right font-extrabold text-rose-600 font-mono">
                          € {item.spesa.toFixed(2)}
                        </td>
                        <td className="py-3 text-right font-bold text-slate-700 font-mono">
                          € {item.ricavo.toFixed(2)}
                        </td>
                        <td className="py-3 text-right font-extrabold text-emerald-600 font-mono">
                          € {item.margine.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                    {subappaltiStats.perLaboratorioList.length === 0 && (
                      <tr>
                        <td colSpan={5} className="text-center py-12 text-slate-400 font-medium">
                          Nessun dato relativo a subappalti analitici registrato finora.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Tabella Professionisti e Clienti Finali Collegati */}
            <div className="bg-white rounded-2xl border border-slate-150 p-5 shadow-3xs space-y-4">
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                    <Briefcase className="h-5 w-5 text-indigo-600" />
                    Tracciamento Liberi Professionisti & Clienti Finali
                  </h3>
                  <p className="text-xs text-slate-400">Consulenti, agronomi e studi tecnici che richiedono analisi per conto terzi</p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-150 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                      <th className="pb-3 text-left">Professionista / Studio</th>
                      <th className="pb-3 text-left">Cliente Finale Collegato</th>
                      <th className="pb-3 text-center">N° Preventivi</th>
                      <th className="pb-3 text-right">Totale Approvato</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {subappaltiStats.professionistiList.map((prof, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-3 font-bold text-indigo-700">
                          {prof.nomeProfessionista}
                        </td>
                        <td className="py-3 font-medium text-slate-700">
                          {prof.clienteFinale}
                        </td>
                        <td className="py-3 text-center font-bold text-slate-650">
                          {prof.numPreventivi}
                        </td>
                        <td className="py-3 text-right font-extrabold text-emerald-600 font-mono">
                          € {prof.totalePreventivi.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                    {subappaltiStats.professionistiList.length === 0 && (
                      <tr>
                        <td colSpan={4} className="text-center py-12 text-slate-400 font-medium">
                          Nessun preventivo associato a liberi professionisti / studi tecnici.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>

        </div>
      )}

      {/* ==================== SOTTOSCHEDA 6: REPORT KPI RIESAME DELLA DIREZIONE (ISO/IEC 17025 §8.9) ==================== */}
      {activeSubTab === 'riesame' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Header & Controlli Export */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-md text-[10px] font-black uppercase tracking-wider">
                  ISO/IEC 17025 §8.9
                </span>
                <span className="text-xs font-bold text-slate-400">Dati di Ingresso per Riesame della Direzione</span>
              </div>
              <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                <Award className="h-5 w-5 text-emerald-600" />
                Report KPI Qualità, TAT, Revisioni &amp; Accreditamento
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto justify-end">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                <span className="text-[11px] font-bold text-slate-500 uppercase">Periodo:</span>
                <select
                  value={filterAnnoRiesame}
                  onChange={(e) => setFilterAnnoRiesame(e.target.value)}
                  className="bg-transparent text-xs font-extrabold text-slate-800 outline-none cursor-pointer"
                >
                  <option value="Tutti">Storico Completo</option>
                  {anniRiesameDisponibili.map(yr => (
                    <option key={yr} value={yr}>Anno {yr}</option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleExportRiesameExcel}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Esporta Excel (.xlsx)</span>
              </button>

              <button
                type="button"
                onClick={handlePrintRiesamePdf}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Stampa Scheda PDF</span>
              </button>
            </div>
          </div>

          {/* Griglia KPI Principali */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-3xs space-y-1">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Campioni Accettati</div>
              <div className="text-2xl font-black text-slate-900">{riesameStats.totCampioni}</div>
              <div className="text-[11px] text-slate-500 font-semibold">
                Completati: <strong className="text-emerald-700">{riesameStats.campCompletati}</strong> · Inviati:{' '}
                <strong className="text-indigo-700">{riesameStats.campInviati}</strong>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-3xs space-y-1">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">TAT Medio &amp; Puntualità</div>
              <div className="text-2xl font-black text-indigo-700">
                {riesameStats.tatMedioGiorni.toFixed(1)} <span className="text-sm font-bold text-slate-500">gg</span>
              </div>
              <div className="text-[11px] text-slate-500 font-semibold">
                Entro scadenza: <strong className="text-emerald-700">{riesameStats.puntualitaPct.toFixed(1)}%</strong> ({riesameStats.onTimeCount}/{riesameStats.evaluatedDeadlines})
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-3xs space-y-1">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Revisioni RdP (§7.8.8)</div>
              <div className="text-2xl font-black text-amber-600">{riesameStats.campRevisionati.length}</div>
              <div className="text-[11px] text-slate-500 font-semibold">
                Tasso rev.: <strong className="text-amber-700">{riesameStats.tassoRevisionePct.toFixed(1)}%</strong> · Tot. riemissioni: <strong>{riesameStats.totaleRiemissioni}</strong>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-3xs space-y-1">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Quota Prove Accreditate</div>
              <div className="text-2xl font-black text-emerald-700">{riesameStats.pctAccreditate.toFixed(1)}%</div>
              <div className="text-[11px] text-slate-500 font-semibold">
                {riesameStats.detAccreditate}/{riesameStats.totDeterminazioni} det. · Subappalti: <strong className="text-purple-700">{riesameStats.pctSubappaltate.toFixed(1)}%</strong>
              </div>
            </div>
          </div>

          {/* Dettagli Tabellari: Distribuzione Prove & Cause Revisioni */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-3xs space-y-3">
              <h3 className="font-extrabold text-sm text-slate-900 uppercase tracking-wide border-b border-slate-100 pb-2">
                Composizione Determinazioni &amp; Idoneità Campioni
              </h3>
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between items-center p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                  <span className="font-bold text-emerald-950">🛡️ Prove Accreditate ACCREDIA</span>
                  <span className="font-mono font-black text-emerald-800">{riesameStats.detAccreditate} ({riesameStats.pctAccreditate.toFixed(1)}%)</span>
                </div>
                <div className="flex justify-between items-center p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="font-bold text-slate-800">Prove Non Accreditate (*)</span>
                  <span className="font-mono font-black text-slate-700">{riesameStats.detNonAccreditate} ({riesameStats.pctNonAccreditate.toFixed(1)}%)</span>
                </div>
                <div className="flex justify-between items-center p-2.5 rounded-xl bg-purple-50/70 border border-purple-200">
                  <span className="font-bold text-purple-950">Prove Subappaltate a Laboratori Esterni</span>
                  <span className="font-mono font-black text-purple-800">{riesameStats.detSubappaltate} ({riesameStats.pctSubappaltate.toFixed(1)}%)</span>
                </div>
                <div className="flex justify-between items-center p-2.5 rounded-xl bg-indigo-50/60 border border-indigo-200">
                  <span className="font-bold text-indigo-950">Idoneità Campioni (Idonei / Riserva / Non Idonei)</span>
                  <span className="font-mono font-black text-indigo-800">{riesameStats.campIdonei} / {riesameStats.campRiserva} / {riesameStats.campNonIdonei}</span>
                </div>
                <div className="flex justify-between items-center p-2.5 rounded-xl bg-amber-50/60 border border-amber-200">
                  <span className="font-bold text-amber-950">Preventivi Approvati / Emessi</span>
                  <span className="font-mono font-black text-amber-800">
                    {riesameStats.prevApprovatiCount} / {riesameStats.prevTot} ({riesameStats.prevConversionePct.toFixed(1)}%)
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-3xs space-y-3">
              <h3 className="font-extrabold text-sm text-slate-900 uppercase tracking-wide border-b border-slate-100 pb-2">
                Analisi Cause Revisioni RdP (ISO/IEC 17025 §7.8.8)
              </h3>
              {riesameStats.revisioniPerTipologia.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 font-semibold">
                  Nessuna revisione RdP registrata nel periodo selezionato.
                </div>
              ) : (
                <div className="space-y-2">
                  {riesameStats.revisioniPerTipologia.map((row) => {
                    const pct = riesameStats.campRevisionati.length > 0
                      ? (row.count / riesameStats.campRevisionati.length) * 100
                      : 0;
                    return (
                      <div key={row.tipologia} className="space-y-1">
                        <div className="flex justify-between text-xs font-bold text-slate-700">
                          <span>{row.tipologia}</span>
                          <span className="font-mono text-amber-700">{row.count} ({pct.toFixed(0)}%)</span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-amber-500 rounded-full"
                            style={{ width: `${Math.max(6, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
