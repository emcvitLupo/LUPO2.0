import React, { useState } from 'react';
import { Preventivo, Pacchetto, Client, Prova, Operator, LimiteRiferimento, AccettazioneCampione } from '../types';
import { logoAgenzia } from '../assets/images/logos';
import { getOfferValidityStatus, buildOperatorPasswordsMap, verifyOperatorPassword } from '../utils/limsHelpers';
import { getOperatorQualificationLabel } from '../utils/operatorSanitizer';
import {
  computeMultiPackageTotals,
  computePackageVatBreakdown,
  computeVatBreakdownFromGross,
  computeQuoteCategoryTotals,
  groupQuoteItemsByCategory,
  resolveQuoteItemCategory,
  moveArrayItem,
  reorderSubsetInArray,
  reorderCategoryGroupsInArray,
  resolveOrderedPackageProveIds,
  formatEuroIt,
} from '../utils/preventiviPacchettiTotals';
import { isIntermediaryClientType } from '../utils/intermediarioPreventivoHelpers';
import { deduplicateProveForSelection } from '../utils/proveDeduplicator';
import {
  BUILTIN_PLACEHOLDER_CONTRACT_TEXT,
  BUILTIN_PLACEHOLDER_PRIVACY_TEXT,
  LIMS_SETTINGS_SYNCED_EVENT,
  isBuiltinPlaceholderSetting,
  recoverContractPrivacyFromPreventivi
} from '../utils/contractPrivacyPersistence';
import {
  CLAUSE_OPTION_DEFAULTS,
  readStoredStringArray
} from '../utils/clauseArchivePersistence';
import { upsertLimsSettingToSupabase } from '../utils/supabaseClient';
import { Plus, Search, FileText, CheckCircle2, XCircle, Clock, ShoppingBag, Trash2, Tag, Calendar, ChevronRight, Calculator, Download, Pencil, Eye, EyeOff, ChevronUp, ChevronDown, Printer, X, Settings, FolderPlus, Check, ArrowLeft, Copy, TestTubeDiagonal, BadgeEuro, ExternalLink, GripVertical } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const formatDateItalianFullMonth = (dateStr: string): string => {
  if (!dateStr) return '';
  
  // Rimuovi eventuale orario o fusi orari (es. T00:00:00+00:00 o fusi orari con spazio)
  const cleanDateStr = dateStr.split('T')[0].split(' ')[0].trim();
  
  // Gestione formato YYYY-MM-DD
  const dateParts = cleanDateStr.split('-');
  if (dateParts.length !== 3) {
    // Gestione formato DD/MM/YYYY
    const slashesParts = cleanDateStr.split('/');
    if (slashesParts.length === 3) {
      const day = parseInt(slashesParts[0], 10);
      const month = parseInt(slashesParts[1], 10);
      const year = parseInt(slashesParts[2], 10);
      
      const months = [
        'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
        'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
      ];
      
      if (month >= 1 && month <= 12 && !isNaN(day) && !isNaN(year)) {
        return `${day} ${months[month - 1]} ${year}`;
      }
    }
    
    // Fallback generico: rimuovi semplicemente il suffisso temporale dopo la T
    return dateStr.split('T')[0];
  }
  
  const year = parseInt(dateParts[0], 10);
  const month = parseInt(dateParts[1], 10);
  const day = parseInt(dateParts[2], 10);
  
  const months = [
    'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
    'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
  ];
  
  if (month >= 1 && month <= 12 && !isNaN(day) && !isNaN(year)) {
    return `${day} ${months[month - 1]} ${year}`;
  }
  
  return cleanDateStr;
};

const executePrintSheet = (containerId: string, _docTitle: string, onPrintLaunched?: () => void) => {
  const container = document.getElementById(containerId) || document.getElementById('print-area-container');
  if (!container) {
    window.focus();
    window.print();
    if (onPrintLaunched) onPrintLaunched();
    return;
  }

  // Clona il contenitore per garantire la risoluzione assoluta di tutte le immagini e stili
  const clone = container.cloneNode(true) as HTMLElement;
  const imgs = clone.querySelectorAll('img');
  imgs.forEach(img => {
    if (img.src) {
      img.setAttribute('src', img.src);
    }
  });

  const printContent = clone.innerHTML;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const html = `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <base href="${origin}/">
  <title></title>
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    @page { 
      size: A4 portrait; 
      margin: 8mm 10mm; 
    }
    html, body { 
      font-family: 'Inter', system-ui, -apple-system, sans-serif; 
      padding: 0; 
      margin: 0; 
      color: #0f172a; 
      background: white; 
      -webkit-print-color-adjust: exact !important; 
      print-color-adjust: exact !important; 
    }
    .printable-sheet { 
      box-sizing: border-box;
      max-width: 100%; 
      width: 100%; 
      box-shadow: none !important; 
      padding: 4mm 6mm !important; 
      border: none !important; 
    }
    .break-before-page { 
      page-break-before: always !important; 
      break-before: page !important; 
    }
    .break-after-page { 
      page-break-after: always !important; 
      break-after: page !important; 
    }
    .break-inside-avoid, .avoid-break { 
      page-break-inside: avoid !important; 
      break-inside: avoid !important; 
    }
    .page-sheet {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
      box-sizing: border-box;
      width: 100%;
    }
    table { 
      width: 100%; 
      border-collapse: collapse; 
      page-break-inside: auto; 
    }
    tr { 
      page-break-inside: avoid; 
      page-break-after: auto; 
    }
    thead { 
      display: table-header-group; 
    }
    img { 
      -webkit-print-color-adjust: exact !important; 
      print-color-adjust: exact !important; 
      display: inline-block; 
      max-width: 100%; 
    }
  </style>
</head>
<body class="bg-white text-slate-800">
  <div class="printable-sheet">${printContent}</div>
  <script>
    var hasClosed = false;
    function closePrintWin() {
      if (hasClosed) return;
      hasClosed = true;
      try { window.close(); } catch (e) {}
    }
    window.addEventListener('afterprint', function() {
      setTimeout(closePrintWin, 100);
    });
    if (window.matchMedia) {
      var mql = window.matchMedia('print');
      if (mql && typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', function(e) {
          if (!e.matches) setTimeout(closePrintWin, 150);
        });
      }
    }
    function doPrint() {
      const images = Array.from(document.images);
      const imgPromises = images.map(img => {
        if (img.complete) return Promise.resolve();
        return new Promise(resolve => {
          img.onload = resolve;
          img.onerror = resolve;
        });
      });
      Promise.all(imgPromises).then(() => {
        setTimeout(() => {
          window.focus();
          window.print();
          setTimeout(closePrintWin, 400);
        }, 300);
      });
    }
    if (document.readyState === 'complete') {
      doPrint();
    } else {
      window.addEventListener('load', doPrint);
    }
  </script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=1024,height=1000,menubar=yes,toolbar=yes,scrollbars=yes');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
    if (onPrintLaunched) {
      setTimeout(() => onPrintLaunched(), 250);
    }
  } else {
    let secretIframe = document.getElementById('secret-print-iframe') as HTMLIFrameElement;
    if (!secretIframe) {
      secretIframe = document.createElement('iframe');
      secretIframe.id = 'secret-print-iframe';
      secretIframe.style.position = 'fixed';
      secretIframe.style.right = '0';
      secretIframe.style.bottom = '0';
      secretIframe.style.width = '0';
      secretIframe.style.height = '0';
      secretIframe.style.border = '0';
      document.body.appendChild(secretIframe);
    }
    const doc = secretIframe.contentWindow?.document || secretIframe.contentDocument;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
    } else {
      window.focus();
      window.print();
    }
    if (onPrintLaunched) {
      setTimeout(() => onPrintLaunched(), 500);
    }
  }
};

interface PreventiviSectionProps {
  preventivi: Preventivo[];
  pacchetti: Pacchetto[];
  clients: Client[];
  prove: Prova[];
  accettazioni?: AccettazioneCampione[];
  onAddPreventivo: (newPrev: Preventivo) => void;
  onAddPacchetto: (newPack: Pacchetto) => void;
  onUpdatePacchetto: (updatedPack: Pacchetto) => void;
  onDeletePreventivo: (id: string) => void;
  onDeletePacchetto: (id: string) => void;
  onGoToProva?: (id: string, fromLabel?: string) => void;
  operators?: Operator[];
  selectedPreventivoId?: string | null;
  onClearSelectedPreventivo?: () => void;
  printOnlyId?: string | null;
  onCreateAccettazioneFromPreventivo?: (preventivoId: string) => void;
  initialSubTab?: 'preventivi' | 'pacchetti' | null;
  onClearInitialSubTab?: () => void;
  pendingClientIdForNewQuote?: string | null;
  onClearPendingClientIdForNewQuote?: () => void;
  onGoToClient?: (clientId: string, fromLabel?: string) => void;
  onGoToAccettazione?: (accId: string, fromLabel?: string) => void;
  onGoToFatturazione?: (query: string, fromLabel?: string) => void;
}

export function PreventiviSection({
  preventivi,
  pacchetti,
  clients,
  prove,
  accettazioni = [],
  onAddPreventivo,
  onAddPacchetto,
  onUpdatePacchetto,
  onDeletePreventivo,
  onDeletePacchetto,
  onGoToProva,
  operators,
  selectedPreventivoId,
  onClearSelectedPreventivo,
  printOnlyId,
  onCreateAccettazioneFromPreventivo,
  initialSubTab,
  onClearInitialSubTab,
  pendingClientIdForNewQuote,
  onClearPendingClientIdForNewQuote,
  onGoToClient,
  onGoToAccettazione,
  onGoToFatturazione
}: PreventiviSectionProps) {
  const [activeTab, setActiveTab] = useState<'preventivi' | 'pacchetti' | 'condizioni'>(() => initialSubTab || 'preventivi');
  const [condizioniSubTab, setCondizioniSubTab] = useState<'intestazione' | 'operativita' | 'consegna' | 'pagamento' | 'modelli'>('intestazione');
  const [showAddQuote, setShowAddQuote] = useState(false);
  const [showAddPackage, setShowAddPackage] = useState(false);
  const [isLivePreviewCollapsed, setIsLivePreviewCollapsed] = useState(false);

  // States per Tracciabilità Cambio Stato Preventivo
  const [tracingQuoteStatusId, setTracingQuoteStatusId] = useState<string | null>(null);
  const [tracingSelectedStatus, setTracingSelectedStatus] = useState<'In Approvazione' | 'Approvato' | 'Rifiutato' | 'Scaduto'>('In Approvazione');
  const [tracingOperator, setTracingOperator] = useState<string>(() => {
    return operators && operators.length > 0 ? operators[0].nome : 'Dott. Chim. F. Lupo';
  });
  const [tracingCustomOperator, setTracingCustomOperator] = useState<string>('');
  const [tracingPassword, setTracingPassword] = useState<string>('');
  const [tracingError, setTracingError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    title: string;
    desc?: string;
    action: () => void;
  } | null>(null);

  // Mappa delle password degli operatori del laboratorio centralizzata
  const OPERATOR_PASSWORDS = buildOperatorPasswordsMap(operators);

  // States per NUOVO PACCHETTO
  const [packageName, setPackageName] = useState('');
  const [packageDesc, setPackageDesc] = useState('');
  const [packageCategory, setPackageCategory] = useState('Oli e Grassi');
  const [selectedPackProve, setSelectedPackProve] = useState<string[]>([]);
  const [packagePrice, setPackagePrice] = useState('');
  const [editingPacchetto, setEditingPacchetto] = useState<Pacchetto | null>(null);
  const [dragPackProvaIdx, setDragPackProvaIdx] = useState<number | null>(null);
  const [dragSavedPackProva, setDragSavedPackProva] = useState<{ packId: string; index: number } | null>(null);
  const [dragCartItem, setDragCartItem] = useState<{ kind: 'prova' | 'pacchetto'; grpKey: string; index: number } | null>(null);
  const [packProveCategoryFilter, setPackProveCategoryFilter] = useState<string>('Tutte');
  const [packProveSearchTerm, setPackProveSearchTerm] = useState<string>('');

  // States per SALVA PREVENTIVO COME PACCHETTO
  const [saveAsPackageQuote, setSaveAsPackageQuote] = useState<Preventivo | null>(null);
  const [newPackageName, setNewPackageName] = useState('');
  const [newPackageDesc, setNewPackageDesc] = useState('');
  const [newPackageCategory, setNewPackageCategory] = useState('Oli e Grassi');
  const [newPackagePrice, setNewPackagePrice] = useState<number | string>('');

  // States per NUOVO/MODIFICATO PREVENTIVO
  const [editingPreventivo, setEditingPreventivo] = useState<Preventivo | null>(null);
  const [nascondiPrezziSingoli, setNascondiPrezziSingoli] = useState<boolean>(false);
  const [isTotaleManualeForfait, setIsTotaleManualeForfait] = useState<boolean>(false);
  const [totaleManualeForfait, setTotaleManualeForfait] = useState<number | string>('');
  const [forfaitPerGruppo, setForfaitPerGruppo] = useState<Record<string, { enabled: boolean; value: number | string }>>({});
  const [expandedQuoteId, setExpandedQuoteId] = useState<string | null>(null);
  const [printPreviewQuote, setPrintPreviewQuote] = useState<Preventivo | null>(null);
  const [showReportPreviewModal, setShowReportPreviewModal] = useState<boolean>(false);

  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      if (printPreviewQuote) {
        const prevTitle = document.title;
        document.title = " ";
        return () => {
          document.title = prevTitle;
        };
      }
    }
  }, [printPreviewQuote]);

  React.useEffect(() => {
    if (selectedPreventivoId) {
      setActiveTab('preventivi');
      setShowAddQuote(false);
      setExpandedQuoteId(selectedPreventivoId);
      
      const timer = setTimeout(() => {
        const el = document.getElementById(`quote-row-${selectedPreventivoId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 250);

      return () => clearTimeout(timer);
    }
  }, [selectedPreventivoId]);

  const resolvedPrintPrev = React.useMemo(() => {
    if (!printOnlyId) return null;
    let found = preventivi.find(p => p.id === printOnlyId);
    if (!found && typeof window !== 'undefined') {
      try {
        const savedPreview = localStorage.getItem('lab_print_quote_preview');
        if (savedPreview) {
          const parsed = JSON.parse(savedPreview);
          if (parsed.id === printOnlyId) found = parsed;
        }
      } catch (e) {}
    }
    if (!found && typeof window !== 'undefined') {
      try {
        const savedList = JSON.parse(localStorage.getItem('lab_preventivi') || '[]');
        found = savedList.find((p: any) => p.id === printOnlyId);
      } catch (e) {}
    }
    return found || null;
  }, [printOnlyId, preventivi]);

  React.useEffect(() => {
    if (typeof window !== 'undefined' && printOnlyId && resolvedPrintPrev) {
      const handleAfterPrint = () => {
        setTimeout(() => {
          window.close();
        }, 150);
      };
      window.addEventListener('afterprint', handleAfterPrint);
      const printTimer = setTimeout(() => {
        window.focus();
        window.print();
        setTimeout(() => {
          window.close();
        }, 400);
      }, 700);
      return () => {
        clearTimeout(printTimer);
        window.removeEventListener('afterprint', handleAfterPrint);
      };
    }
  }, [printOnlyId, resolvedPrintPrev]);

  const [quoteClienteId, setQuoteClienteId] = useState(clients[0]?.id || '');
  const [professionistaId, setProfessionistaId] = useState<string>('');
  const [professionistaSearchText, setProfessionistaSearchText] = useState<string>('');
  const [isProfessionistaDropdownOpen, setIsProfessionistaDropdownOpen] = useState<boolean>(false);

  const [clienteFinaleId, setClienteFinaleId] = useState<string>('');
  const [clienteFinaleSearchText, setClienteFinaleSearchText] = useState<string>('');
  const [isClienteFinaleDropdownOpen, setIsClienteFinaleDropdownOpen] = useState<boolean>(false);
  const [isPreventivoPerContoTerzi, setIsPreventivoPerContoTerzi] = useState<boolean>(false);
  const [fatturazioneACaricoClienteFinale, setFatturazioneACaricoClienteFinale] = useState<boolean>(false);

  const [clientSearchText, setClientSearchText] = useState(() => {
    const firstClient = clients[0];
    return firstClient ? firstClient.denominazione : '';
  });
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState(false);
  const [quoteNotes, setQuoteNotes] = useState('');
  const [quoteQualityNote, setQuoteQualityNote] = useState('');
  const [quoteDiscount, setQuoteDiscount] = useState<number>(0);
  const [quoteCategoryFilter, setQuoteCategoryFilter] = useState<string>('Tutte');
  const [quoteSearchTerm, setQuoteSearchTerm] = useState<string>('');

  // Stati per la gestione della Revisione Preventivo (pulsante "Integra")
  const [isCreatingRevision, setIsCreatingRevision] = useState<boolean>(false);
  const [revisionOriginalQuote, setRevisionOriginalQuote] = useState<Preventivo | null>(null);
  const [customRevisionCode, setCustomRevisionCode] = useState<string>('');

  // Stati per Numerazione Annuale Preventivi (supporto emissione anticipata fine Dicembre per Nuovo Anno)
  const [quoteAnnoNumerazione, setQuoteAnnoNumerazione] = useState<number>(() => new Date().getFullYear());
  const [quoteDataCreazione, setQuoteDataCreazione] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [quoteCustomCodice, setQuoteCustomCodice] = useState<string>('');
  const [isQuoteCodiceManual, setIsQuoteCodiceManual] = useState<boolean>(false);

  // Calcola lo stato del contatore progressivo e il prossimo codice disponibile per un dato anno
  const getQuoteCounterInfo = (targetYear: number, excludeQuoteId?: string) => {
    let maxNum = 0;
    let countForYear = 0;
    const prefix = `PREV-${targetYear}-`;

    preventivi.forEach(p => {
      if (excludeQuoteId && p.id === excludeQuoteId) return;
      const baseCode = (p.codiceOrigine || p.codice || '').replace(/\s+(Rev\.|R\.)\s*\d+/i, '').trim();
      if (baseCode.startsWith(prefix)) {
        if (!p.isRevisione && !/rev\./i.test(p.codice)) {
          countForYear++;
        }
        const parts = baseCode.split('-');
        if (parts.length >= 3) {
          const num = parseInt(parts[2], 10);
          if (!isNaN(num) && num > maxNum) {
            maxNum = num;
          }
        }
      }
    });

    let nextNum = maxNum + 1;
    let suggestedCode = `${prefix}${String(nextNum).padStart(3, '0')}`;
    while (preventivi.some(p => p.id !== excludeQuoteId && p.codice.trim().toLowerCase() === suggestedCode.toLowerCase())) {
      nextNum++;
      suggestedCode = `${prefix}${String(nextNum).padStart(3, '0')}`;
    }

    return {
      year: targetYear,
      maxExisting: maxNum,
      nextNum,
      countForYear,
      suggestedCode
    };
  };

  // Anni disponibili per filtro e selettore (include anno precedente, corrente, successivo + eventuali anni presenti in archivio)
  const anniNumerazionePreventivi = React.useMemo(() => {
    const curY = new Date().getFullYear();
    const yearsSet = new Set<number>([curY - 1, curY, curY + 1]);
    preventivi.forEach(p => {
      const m = p.codice?.match(/PREV-(\d{4})-/i);
      if (m) {
        const y = parseInt(m[1], 10);
        if (!isNaN(y)) yearsSet.add(y);
      } else if (p.dataCreazione && p.dataCreazione.length >= 4) {
        const y = parseInt(p.dataCreazione.substring(0, 4), 10);
        if (!isNaN(y)) yearsSet.add(y);
      }
    });
    return Array.from(yearsSet).sort((a, b) => b - a);
  }, [preventivi]);

  // Stato espansione sezione Modalità e Condizioni nel form preventivo
  const [isConditionsExpanded, setIsConditionsExpanded] = useState<boolean>(true);

  // Filtri e Ricerche per l'Archivio Storico Preventivi (Richiesta Utente)
  const [prevSearchQuery, setPrevSearchQuery] = useState<string>('');
  const [prevYearFilter, setPrevYearFilter] = useState<string>('Tutti');
  const [prevStatusFilter, setPrevStatusFilter] = useState<string>('Tutti');
  const [prevValidityFilter, setPrevValidityFilter] = useState<string>('Tutti');
  const [prevSortBy, setPrevSortBy] = useState<string>('data-desc');
  const [prevDateFrom, setPrevDateFrom] = useState<string>('');
  const [prevDateTo, setPrevDateTo] = useState<string>('');

  // Filtri e Ricerche per la scheda Pacchetti Analisi
  const [packSearchTerm, setPackSearchTerm] = useState<string>('');
  const [packCategoryFilter, setPackCategoryFilter] = useState<string>('Tutte');
  const [presetFeedbackMsg, setPresetFeedbackMsg] = useState<string | null>(null);

  // Gestione inserimento e correzione manuale del Protocollo (N° e Data)
  const [editingProtocolId, setEditingProtocolId] = useState<string | null>(null);
  const [protocolNumberInput, setProtocolNumberInput] = useState<string>('');
  const [protocolDateInput, setProtocolDateInput] = useState<string>('');

  const handleStartEditProtocol = (prev: Preventivo) => {
    setEditingProtocolId(prev.id);
    setProtocolNumberInput(prev.numeroProtocollo || '');
    setProtocolDateInput(prev.dataProtocollo || prev.dataCreazione || new Date().toISOString().split('T')[0]);
  };

  const handleSaveProtocol = (prev: Preventivo) => {
    const updatedPrev: Preventivo = {
      ...prev,
      numeroProtocollo: protocolNumberInput.trim() || undefined,
      dataProtocollo: protocolDateInput.trim() || undefined
    };
    onAddPreventivo(updatedPrev);
    setEditingProtocolId(null);
  };

  const handleCancelEditProtocol = () => {
    setEditingProtocolId(null);
    setProtocolNumberInput('');
    setProtocolDateInput('');
  };

  // Modelli di Note Predefinite con salvataggio persistente (Richiesta Utente)
  const [presetNotesTemplates, setPresetNotesTemplates] = useState<string[]>(() => {
    const saved = localStorage.getItem('lab_preset_notes_templates');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (err) {
        // ignore
      }
    }
    return [
      '(*) Prova non accreditata da ACCREDIA',
      '(**) Prova effettuata presso "nome laboratorio", numero accreditamento'
    ];
  });

  // Salva automaticamente le note predefinite in localStorage quando cambiano
  React.useEffect(() => {
    localStorage.setItem('lab_preset_notes_templates', JSON.stringify(presetNotesTemplates));
  }, [presetNotesTemplates]);

  // Stati ausiliari per la gestione in-situ dei template note
  const [newPresetNoteText, setNewPresetNoteText] = useState('');
  const [editingNoteIndex, setEditingNoteIndex] = useState<number | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const [showPresetNotesDropdown, setShowPresetNotesDropdown] = useState(false);

  // Custom Form Title, Privacy and Contract Options
  // Master defaults for Contract Conditions (persisted — mai sovrascritti al mount!)
  const [defaultContractModelName, setDefaultContractModelName] = useState(() => {
    return localStorage.getItem('lab_default_contract_model_name') || 'Allegato 1 CONDIZIONI GENERALI - PG 69 Rev. 19 del 18/09/2024';
  });

  const [defaultContractText, setDefaultContractText] = useState(() => {
    return localStorage.getItem('lab_default_contract_text') || BUILTIN_PLACEHOLDER_CONTRACT_TEXT;
  });

  const [defaultPrivacyText, setDefaultPrivacyText] = useState(() => {
    return localStorage.getItem('lab_default_privacy_text') || BUILTIN_PLACEHOLDER_PRIVACY_TEXT;
  });

  const [defaultIncludePrivacy, setDefaultIncludePrivacy] = useState<boolean>(() => {
    return localStorage.getItem('lab_default_include_privacy') !== 'false';
  });

  const [defaultIncludeContract, setDefaultIncludeContract] = useState<boolean>(() => {
    return localStorage.getItem('lab_default_include_contract') !== 'false';
  });

  const [contractPrivacyLockedAt, setContractPrivacyLockedAt] = useState<string>(() => {
    return localStorage.getItem('lab_contract_privacy_locked_at') || '';
  });
  const [contractPrivacyLockFeedback, setContractPrivacyLockFeedback] = useState<string | null>(null);

  const persistContractPrivacySetting = (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // storage full
    }
    upsertLimsSettingToSupabase(key, value).catch(() => {});
  };

  // Salvataggio immediato (0ms) in localStorage + Supabase per tutte le opzioni e i default dell'Archivio Clausole
  const [savedCardFeedback, setSavedCardFeedback] = useState<{ categoryKey: string; message: string } | null>(null);
  const flashClauseCardSaved = (categoryKey: string, message = 'Memorizzato') => {
    setSavedCardFeedback({ categoryKey, message });
    setTimeout(() => {
      setSavedCardFeedback((curr) => (curr?.categoryKey === categoryKey ? null : curr));
    }, 2600);
  };
  const persistClauseSettingImmediate = (key: string, rawValue: string) => {
    try {
      localStorage.setItem(key, rawValue);
    } catch {
      // storage full
    }
    upsertLimsSettingToSupabase(key, rawValue).catch(() => {});
  };

  // Modelli di Titoli del Modulo Predefiniti con salvataggio persistente (Richiesta Utente)
  const [presetTitoloTemplates, setPresetTitoloTemplates] = useState<string[]>(() => {
    const saved = localStorage.getItem('lab_preset_titolo_templates');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (err) {
        // ignore
      }
    }
    return [
      'PROPOSTA DI PREVENTIVO',
      'OFFERTA COMMERCIALE',
      'CONTRATTO DI PROVA',
      'OFFERTA DI PRESTAZIONE ANALITICA'
    ];
  });

  // Salva automaticamente i titoli predefiniti in localStorage quando cambiano
  React.useEffect(() => {
    localStorage.setItem('lab_preset_titolo_templates', JSON.stringify(presetTitoloTemplates));
  }, [presetTitoloTemplates]);

  // Stato di default del Nome del Modulo salvato (es. MOD. BIO-04 REV. 05)
  const [defaultNomeModulo, setDefaultNomeModulo] = useState(() => {
    return localStorage.getItem('lab_default_nome_modulo') || 'MOD. BIO-04 REV. 02';
  });

  const [quoteNomeModulo, setQuoteNomeModulo] = useState(defaultNomeModulo);

  // Stato di default del Titolo del Modulo salvato
  const [defaultTitoloModulo, setDefaultTitoloModulo] = useState(() => {
    return localStorage.getItem('lab_default_titolo_modulo') || 'PROPOSTA DI PREVENTIVO';
  });

  // Stato di default del Codice Modulo delle Condizioni Generali di Contratto
  const [defaultContractModelCode, setDefaultContractModelCode] = useState(() => {
    return localStorage.getItem('lab_default_contract_model_code') || 'PG 69 REV. 19 del 18/09/2024';
  });

  // Stati ausiliari per la gestione in-situ dei template titolo del modulo
  const [newPresetTitoloText, setNewPresetTitoloText] = useState('');
  const [editingTitoloIndex, setEditingTitoloIndex] = useState<number | null>(null);
  const [editingTitoloText, setEditingTitoloText] = useState('');
  const [showPresetTitoloDropdown, setShowPresetTitoloDropdown] = useState(false);

  const [quoteTitoloModulo, setQuoteTitoloModulo] = useState(defaultTitoloModulo);
  const [quoteIncludePrivacy, setQuoteIncludePrivacy] = useState(defaultIncludePrivacy);
  const [quotePrivacyText, setQuotePrivacyText] = useState(defaultPrivacyText);
  const [quoteIncludeContract, setQuoteIncludeContract] = useState(defaultIncludeContract);
  const [quoteContractText, setQuoteContractText] = useState(defaultContractText);
  const [quoteContractModelName, setQuoteContractModelName] = useState(defaultContractModelName);
  const [quoteContractModelCode, setQuoteContractModelCode] = useState(defaultContractModelCode);

  // Sincronizza in tempo reale i modelli contrattuali/privacy quando Supabase completa il caricamento
  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    const hydrateContractAndPrivacyFromStorage = () => {
      const storedContractText = localStorage.getItem('lab_default_contract_text');
      if (storedContractText && !isBuiltinPlaceholderSetting('lab_default_contract_text', storedContractText)) {
        setDefaultContractText(storedContractText);
        if (!editingPreventivo && !isCreatingRevision) {
          setQuoteContractText(storedContractText);
        }
      }

      const storedPrivacyText = localStorage.getItem('lab_default_privacy_text');
      if (storedPrivacyText && !isBuiltinPlaceholderSetting('lab_default_privacy_text', storedPrivacyText)) {
        setDefaultPrivacyText(storedPrivacyText);
        if (!editingPreventivo && !isCreatingRevision) {
          setQuotePrivacyText(storedPrivacyText);
        }
      }

      const storedModelName = localStorage.getItem('lab_default_contract_model_name');
      if (storedModelName && !isBuiltinPlaceholderSetting('lab_default_contract_model_name', storedModelName)) {
        setDefaultContractModelName(storedModelName);
        if (!editingPreventivo && !isCreatingRevision) {
          setQuoteContractModelName(storedModelName);
        }
      }

      const storedModelCode = localStorage.getItem('lab_default_contract_model_code');
      if (storedModelCode && !isBuiltinPlaceholderSetting('lab_default_contract_model_code', storedModelCode)) {
        setDefaultContractModelCode(storedModelCode);
        if (!editingPreventivo && !isCreatingRevision) {
          setQuoteContractModelCode(storedModelCode);
        }
      }

      const storedIncludeContract = localStorage.getItem('lab_default_include_contract');
      if (storedIncludeContract !== null) {
        const val = storedIncludeContract !== 'false';
        setDefaultIncludeContract(val);
        if (!editingPreventivo && !isCreatingRevision) {
          setQuoteIncludeContract(val);
        }
      }

      const storedIncludePrivacy = localStorage.getItem('lab_default_include_privacy');
      if (storedIncludePrivacy !== null) {
        const val = storedIncludePrivacy !== 'false';
        setDefaultIncludePrivacy(val);
        if (!editingPreventivo && !isCreatingRevision) {
          setQuoteIncludePrivacy(val);
        }
      }

      const storedNomeModulo = localStorage.getItem('lab_default_nome_modulo');
      if (storedNomeModulo) {
        setDefaultNomeModulo(storedNomeModulo);
        if (!editingPreventivo && !isCreatingRevision) {
          setQuoteNomeModulo(storedNomeModulo);
        }
      }

      const storedTitoloModulo = localStorage.getItem('lab_default_titolo_modulo');
      if (storedTitoloModulo) {
        setDefaultTitoloModulo(storedTitoloModulo);
        if (!editingPreventivo && !isCreatingRevision) {
          setQuoteTitoloModulo(storedTitoloModulo);
        }
      }

      const storedLockedAt = localStorage.getItem('lab_contract_privacy_locked_at');
      if (storedLockedAt) {
        setContractPrivacyLockedAt(storedLockedAt);
      }

      // Re-idrata anche TUTTI gli elenchi di opzioni e i default dell'Archivio Clausole Commerciali
      const syncOpts = (key: keyof typeof CLAUSE_OPTION_DEFAULTS, setter: React.Dispatch<React.SetStateAction<string[]>>) => {
        if (localStorage.getItem(key) !== null) {
          setter(readStoredStringArray(localStorage, key, CLAUSE_OPTION_DEFAULTS[key]));
        }
      };
      syncOpts('lab_opzioni_validita', setOpzioniValidita);
      syncOpts('lab_opzioni_oggetto', setOpzioniOggetto);
      syncOpts('lab_opzioni_premessa', setOpzioniPremessa);
      syncOpts('lab_opzioni_modalita', setOpzioniModalita);
      syncOpts('lab_opzioni_campionamento', setOpzioniCampionamento);
      syncOpts('lab_opzioni_quantita_campione', setOpzioniQuantitaCampione);
      syncOpts('lab_opzioni_tempo_consegna', setOpzioniTempoConsegna);
      syncOpts('lab_opzioni_invio_rapporto', setOpzioniInvioRapporto);
      syncOpts('lab_opzioni_prova_subappaltata', setOpzioniProvaSubappaltata);
      syncOpts('lab_opzioni_qualita_accredia', setOpzioniNoteQualitaAccredia);
      syncOpts('lab_opzioni_materiali_campionamento', setOpzioniMaterialiCampionamento);
      syncOpts('lab_opzioni_note_accettazione', setOpzioniNoteAccettazione);
      syncOpts('lab_opzioni_altro_condizioni', setOpzioniAltro);

      if (localStorage.getItem('lab_preset_titolo_templates') !== null) {
        setPresetTitoloTemplates(readStoredStringArray(localStorage, 'lab_preset_titolo_templates', [
          'PROPOSTA DI PREVENTIVO',
          'OFFERTA COMMERCIALE',
          'CONTRATTO DI PROVA',
          'OFFERTA DI PRESTAZIONE ANALITICA'
        ]));
      }
      if (localStorage.getItem('lab_preset_nome_modulo_templates') !== null) {
        setPresetNomeModuloTemplates(readStoredStringArray(localStorage, 'lab_preset_nome_modulo_templates', [
          'MOD. BIO-04 REV. 02',
          'MOD. CHIM-01 REV. 04',
          'MOD. ACCR-12 REV. 01',
          'MOD. LIMS-02 REV. 03'
        ]));
      }

      const canUpdateActiveQuote = !showAddQuote && !editingPreventivo && !isCreatingRevision;
      const syncDefaultStr = (
        key: string,
        setDef: React.Dispatch<React.SetStateAction<string>>,
        setQuote: React.Dispatch<React.SetStateAction<string>>
      ) => {
        const val = localStorage.getItem(key);
        if (val !== null) {
          setDef(val);
          if (canUpdateActiveQuote) setQuote(val);
        }
      };
      syncDefaultStr('lab_default_quote_validita', setDefaultQuoteValidita, setQuoteValidita);
      syncDefaultStr('lab_default_quote_oggetto', setDefaultQuoteOggetto, setQuoteOggetto);
      syncDefaultStr('lab_default_quote_premessa', setDefaultQuotePremessa, setQuotePremessa);
      syncDefaultStr('lab_default_quote_campionamento', setDefaultQuoteCampionamento, setQuoteCampionamento);
      syncDefaultStr('lab_default_quote_quantita_campione', setDefaultQuoteQuantitaCampione, setQuoteQuantitaCampione);
      syncDefaultStr('lab_default_quote_tempo_consegna', setDefaultQuoteTempoConsegna, setQuoteTempoConsegna);
      syncDefaultStr('lab_default_quote_invio_rapporto', setDefaultQuoteInvioRapporto, setQuoteInvioRapporto);
      syncDefaultStr('lab_default_quote_prova_subappaltata', setDefaultQuoteProvaSubappaltata, setQuoteProvaSubappaltata);
      syncDefaultStr('lab_default_quote_note_qualita_accredia', setDefaultQuoteNoteQualitaAccredia, setQuoteNoteQualitaAccredia);
      syncDefaultStr('lab_default_quote_materiali_campionamento', setDefaultQuoteMaterialiCampionamento, setQuoteMaterialiCampionamento);
      syncDefaultStr('lab_default_quote_note_accettazione', setDefaultQuoteNoteAccettazione, setQuoteNoteAccettazione);
      syncDefaultStr('lab_default_quote_altro', setDefaultQuoteAltro, setQuoteAltro);

      const storedModArr = localStorage.getItem('lab_default_quote_modalita_arr');
      if (storedModArr !== null) {
        try {
          const parsed = JSON.parse(storedModArr);
          if (Array.isArray(parsed)) {
            setDefaultQuoteModalita(parsed);
            if (canUpdateActiveQuote) setQuoteModalita(parsed);
          }
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener(LIMS_SETTINGS_SYNCED_EVENT, hydrateContractAndPrivacyFromStorage);
    window.addEventListener('storage', hydrateContractAndPrivacyFromStorage);
    return () => {
      window.removeEventListener(LIMS_SETTINGS_SYNCED_EVENT, hydrateContractAndPrivacyFromStorage);
      window.removeEventListener('storage', hydrateContractAndPrivacyFromStorage);
    };
  }, [showAddQuote, editingPreventivo, isCreatingRevision]);

  // Recupero automatico di sicurezza dai preventivi già salvati se in un nuovo browser/aggiornamento
  // i testi personalizzati non fossero ancora in localStorage
  React.useEffect(() => {
    if (typeof window === 'undefined' || !preventivi || preventivi.length === 0) return;

    const localContract = localStorage.getItem('lab_default_contract_text');
    const localPrivacy = localStorage.getItem('lab_default_privacy_text');
    const needsContractRecovery = isBuiltinPlaceholderSetting('lab_default_contract_text', localContract);
    const needsPrivacyRecovery = isBuiltinPlaceholderSetting('lab_default_privacy_text', localPrivacy);

    if (!needsContractRecovery && !needsPrivacyRecovery) return;

    const recovered = recoverContractPrivacyFromPreventivi(preventivi);
    if (needsContractRecovery && recovered.contractText) {
      setDefaultContractText(recovered.contractText);
      if (!editingPreventivo && !isCreatingRevision) {
        setQuoteContractText(recovered.contractText);
      }
      persistContractPrivacySetting('lab_default_contract_text', recovered.contractText);
    }
    if (needsPrivacyRecovery && recovered.privacyText) {
      setDefaultPrivacyText(recovered.privacyText);
      if (!editingPreventivo && !isCreatingRevision) {
        setQuotePrivacyText(recovered.privacyText);
      }
      persistContractPrivacySetting('lab_default_privacy_text', recovered.privacyText);
    }
    if (
      recovered.contractModelName &&
      isBuiltinPlaceholderSetting('lab_default_contract_model_name', localStorage.getItem('lab_default_contract_model_name'))
    ) {
      setDefaultContractModelName(recovered.contractModelName);
      if (!editingPreventivo && !isCreatingRevision) {
        setQuoteContractModelName(recovered.contractModelName);
      }
      persistContractPrivacySetting('lab_default_contract_model_name', recovered.contractModelName);
    }
    if (
      recovered.contractModelCode &&
      isBuiltinPlaceholderSetting('lab_default_contract_model_code', localStorage.getItem('lab_default_contract_model_code'))
    ) {
      setDefaultContractModelCode(recovered.contractModelCode);
      if (!editingPreventivo && !isCreatingRevision) {
        setQuoteContractModelCode(recovered.contractModelCode);
      }
      persistContractPrivacySetting('lab_default_contract_model_code', recovered.contractModelCode);
    }
  }, [preventivi, editingPreventivo, isCreatingRevision]);

  const handleLockCurrentContractAndPrivacy = async () => {
    const nowLabel = new Date().toLocaleString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    const entries: Array<[string, string]> = [
      ['lab_default_contract_text', defaultContractText],
      ['lab_default_privacy_text', defaultPrivacyText],
      ['lab_default_contract_model_name', defaultContractModelName],
      ['lab_default_contract_model_code', defaultContractModelCode],
      ['lab_default_include_contract', String(defaultIncludeContract)],
      ['lab_default_include_privacy', String(defaultIncludePrivacy)],
      ['lab_default_nome_modulo', defaultNomeModulo],
      ['lab_default_titolo_modulo', defaultTitoloModulo],
      ['lab_contract_privacy_locked_at', nowLabel],
    ];
    for (const [k, v] of entries) {
      try {
        localStorage.setItem(k, v);
      } catch {
        // ignore
      }
    }
    setContractPrivacyLockedAt(nowLabel);
    await Promise.all(entries.map(([k, v]) => upsertLimsSettingToSupabase(k, v).catch(() => {})));
    setContractPrivacyLockFeedback(`Modelli contrattuali e privacy fissati e sincronizzati (${nowLabel})`);
    setTimeout(() => setContractPrivacyLockFeedback(null), 6000);
  };

  // Configurable options state for Validity, Subject and Conditions (tutte le 13 categorie persistenti in localStorage + Supabase)
  const [opzioniValidita, setOpzioniValidita] = useState<string[]>(() =>
    readStoredStringArray(localStorage, 'lab_opzioni_validita', CLAUSE_OPTION_DEFAULTS.lab_opzioni_validita)
  );
  const [nuovaValidita, setNuovaValidita] = useState('');
  const [defaultQuoteValidita, setDefaultQuoteValidita] = useState<string>(() => {
    const saved = localStorage.getItem('lab_default_quote_validita');
    return saved !== null ? saved : '90 Giorni';
  });
  const [quoteValidita, setQuoteValidita] = useState<string>(defaultQuoteValidita);

  // 11 Default selections for conditions, stored in localStorage (rispettando anche stringa vuota "" = omesso)
  const [defaultQuoteOggetto, setDefaultQuoteOggetto] = useState<string>(() => {
    const saved = localStorage.getItem('lab_default_quote_oggetto');
    return saved !== null ? saved : 'In risposta alla Vs. cortese richiesta';
  });
  const [defaultQuoteModalita, setDefaultQuoteModalita] = useState<string[]>(() => {
    const savedArr = localStorage.getItem('lab_default_quote_modalita_arr');
    if (savedArr !== null) {
      try {
        const parsed = JSON.parse(savedArr);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    const savedStr = localStorage.getItem('lab_default_quote_modalita');
    if (savedStr) return [savedStr];
    return ['Pagamento: Rimessa diretta a 30 giorni data fattura fine mese.'];
  });
  const [defaultQuoteCampionamento, setDefaultQuoteCampionamento] = useState<string>(() => {
    const saved = localStorage.getItem('lab_default_quote_campionamento');
    return saved !== null ? saved : 'Campionamento a cura del Cliente.';
  });
  const [defaultQuoteQuantitaCampione, setDefaultQuoteQuantitaCampione] = useState<string>(() => {
    const saved = localStorage.getItem('lab_default_quote_quantita_campione');
    return saved !== null ? saved : 'Quantità minima indicata per ciascuna determinazione analitica.';
  });
  const [defaultQuoteTempoConsegna, setDefaultQuoteTempoConsegna] = useState<string>(() => {
    const saved = localStorage.getItem('lab_default_quote_tempo_consegna');
    return saved !== null ? saved : 'Entro 7-10 giorni lavorativi a decorrere dalla data di ricevimento dei campioni.';
  });
  const [defaultQuoteInvioRapporto, setDefaultQuoteInvioRapporto] = useState<string>(() => {
    const saved = localStorage.getItem('lab_default_quote_invio_rapporto');
    return saved !== null ? saved : 'Invio del Rapporto di Prova in formato PDF firmato digitalmente a mezzo e-mail ordinaria o PEC.';
  });
  const [defaultQuoteProvaSubappaltata, setDefaultQuoteProvaSubappaltata] = useState<string>(() => {
    const saved = localStorage.getItem('lab_default_quote_prova_subappaltata');
    return saved !== null ? saved : 'Le prove analitiche verranno interamente eseguite presso la nostra sede autorizzata.';
  });
  const [defaultQuoteNoteQualitaAccredia, setDefaultQuoteNoteQualitaAccredia] = useState<string>(() => {
    const saved = localStorage.getItem('lab_default_quote_note_qualita_accredia');
    return saved !== null ? saved : 'Le prove analitiche contrassegnate dal simbolo (*) non sono coperte da accreditamento ACCREDIA.';
  });
  const [defaultQuoteMaterialiCampionamento, setDefaultQuoteMaterialiCampionamento] = useState<string>(() => {
    const saved = localStorage.getItem('lab_default_quote_materiali_campionamento');
    return saved !== null ? saved : CLAUSE_OPTION_DEFAULTS.lab_opzioni_materiali_campionamento[0];
  });
  const [defaultQuoteNoteAccettazione, setDefaultQuoteNoteAccettazione] = useState<string>(() => {
    const saved = localStorage.getItem('lab_default_quote_note_accettazione');
    return saved !== null ? saved : 'I campioni vengono accettati dal lunedì al giovedì dalle ore 9:00 alle ore 16:00.';
  });
  const [defaultQuoteAltro, setDefaultQuoteAltro] = useState<string>(() => {
    const saved = localStorage.getItem('lab_default_quote_altro');
    return saved !== null ? saved : 'Nessuna dicitura o condizione aggiuntiva concordata.';
  });
  const [defaultQuotePremessa, setDefaultQuotePremessa] = useState<string>(() => {
    const saved = localStorage.getItem('lab_default_quote_premessa');
    return saved !== null ? saved : CLAUSE_OPTION_DEFAULTS.lab_opzioni_premessa[0];
  });

  const [opzioniOggetto, setOpzioniOggetto] = useState<string[]>(() =>
    readStoredStringArray(localStorage, 'lab_opzioni_oggetto', CLAUSE_OPTION_DEFAULTS.lab_opzioni_oggetto)
  );
  const [nuovOggetto, setNuovOggetto] = useState('');
  const [quoteOggetto, setQuoteOggetto] = useState<string>(defaultQuoteOggetto);

  const [opzioniPremessa, setOpzioniPremessa] = useState<string[]>(() =>
    readStoredStringArray(localStorage, 'lab_opzioni_premessa', CLAUSE_OPTION_DEFAULTS.lab_opzioni_premessa)
  );
  const [nuovaPremessa, setNuovaPremessa] = useState('');
  const [quotePremessa, setQuotePremessa] = useState<string>(defaultQuotePremessa);

  const [opzioniModalita, setOpzioniModalita] = useState<string[]>(() =>
    readStoredStringArray(localStorage, 'lab_opzioni_modalita', CLAUSE_OPTION_DEFAULTS.lab_opzioni_modalita)
  );
  const [nuovaModalita, setNuovaModalita] = useState('');
  const [quoteModalita, setQuoteModalita] = useState<string[]>(defaultQuoteModalita);

  // 1. METODO DI CAMPIONAMENTO
  const [opzioniCampionamento, setOpzioniCampionamento] = useState<string[]>(() =>
    readStoredStringArray(localStorage, 'lab_opzioni_campionamento', CLAUSE_OPTION_DEFAULTS.lab_opzioni_campionamento)
  );
  const [nuovoCampionamento, setNuovoCampionamento] = useState('');
  const [quoteCampionamento, setQuoteCampionamento] = useState<string>(defaultQuoteCampionamento);

  // 2. QUANTITÀ DI CAMPIONE
  const [opzioniQuantitaCampione, setOpzioniQuantitaCampione] = useState<string[]>(() =>
    readStoredStringArray(localStorage, 'lab_opzioni_quantita_campione', CLAUSE_OPTION_DEFAULTS.lab_opzioni_quantita_campione)
  );
  const [nuovaQuantitaCampione, setNuovaQuantitaCampione] = useState('');
  const [quoteQuantitaCampione, setQuoteQuantitaCampione] = useState<string>(defaultQuoteQuantitaCampione);

  // 3. TEMPO DI CONSEGNA RISULTATI
  const [opzioniTempoConsegna, setOpzioniTempoConsegna] = useState<string[]>(() =>
    readStoredStringArray(localStorage, 'lab_opzioni_tempo_consegna', CLAUSE_OPTION_DEFAULTS.lab_opzioni_tempo_consegna)
  );
  const [nuovoTempoConsegna, setNuovoTempoConsegna] = useState('');
  const [quoteTempoConsegna, setQuoteTempoConsegna] = useState<string>(defaultQuoteTempoConsegna);

  // 4. MODALITÀ INVIO RAPPORTO DI PROVA
  const [opzioniInvioRapporto, setOpzioniInvioRapporto] = useState<string[]>(() =>
    readStoredStringArray(localStorage, 'lab_opzioni_invio_rapporto', CLAUSE_OPTION_DEFAULTS.lab_opzioni_invio_rapporto)
  );
  const [nuovoInvioRapporto, setNuovoInvioRapporto] = useState('');
  const [quoteInvioRapporto, setQuoteInvioRapporto] = useState<string>(defaultQuoteInvioRapporto);

  // 5. PROVA EFFETTUATA PRESSO ALTRO LABORATORIO
  const [opzioniProvaSubappaltata, setOpzioniProvaSubappaltata] = useState<string[]>(() =>
    readStoredStringArray(localStorage, 'lab_opzioni_prova_subappaltata', CLAUSE_OPTION_DEFAULTS.lab_opzioni_prova_subappaltata)
  );
  const [nuovoProvaSubappaltata, setNuovoProvaSubappaltata] = useState('');
  const [quoteProvaSubappaltata, setQuoteProvaSubappaltata] = useState<string>(defaultQuoteProvaSubappaltata);

  // 10. NOTE DI QUALITÀ ACCREDIA
  const [opzioniNoteQualitaAccredia, setOpzioniNoteQualitaAccredia] = useState<string[]>(() =>
    readStoredStringArray(localStorage, 'lab_opzioni_qualita_accredia', CLAUSE_OPTION_DEFAULTS.lab_opzioni_qualita_accredia)
  );
  const [nuovaNoteQualitaAccredia, setNuovaNoteQualitaAccredia] = useState('');
  const [quoteNoteQualitaAccredia, setQuoteNoteQualitaAccredia] = useState<string>(defaultQuoteNoteQualitaAccredia);

  // 11. MATERIALI FORNITI PER IL CAMPIONAMENTO
  const [opzioniMaterialiCampionamento, setOpzioniMaterialiCampionamento] = useState<string[]>(() =>
    readStoredStringArray(localStorage, 'lab_opzioni_materiali_campionamento', CLAUSE_OPTION_DEFAULTS.lab_opzioni_materiali_campionamento)
  );
  const [nuovaMaterialiCampionamento, setNuovaMaterialiCampionamento] = useState('');
  const [quoteMaterialiCampionamento, setQuoteMaterialiCampionamento] = useState<string>(defaultQuoteMaterialiCampionamento);

  // 12. NOTE PER L'ACCETTAZIONE
  const [opzioniNoteAccettazione, setOpzioniNoteAccettazione] = useState<string[]>(() =>
    readStoredStringArray(localStorage, 'lab_opzioni_note_accettazione', CLAUSE_OPTION_DEFAULTS.lab_opzioni_note_accettazione)
  );
  const [nuovaNoteAccettazione, setNuovaNoteAccettazione] = useState('');
  const [quoteNoteAccettazione, setQuoteNoteAccettazione] = useState<string>(defaultQuoteNoteAccettazione);

  // 13. ALTRO
  const [opzioniAltro, setOpzioniAltro] = useState<string[]>(() =>
    readStoredStringArray(localStorage, 'lab_opzioni_altro_condizioni', CLAUSE_OPTION_DEFAULTS.lab_opzioni_altro_condizioni)
  );
  const [nuovaAltro, setNuovaAltro] = useState('');
  const [quoteAltro, setQuoteAltro] = useState<string>(defaultQuoteAltro);

  // Gestione autonoma Denominazione del Modulo (Preset)
  const [presetNomeModuloTemplates, setPresetNomeModuloTemplates] = useState<string[]>(() => {
    const saved = localStorage.getItem('lab_preset_nome_modulo_templates');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (err) {}
    }
    return [
      'MOD. BIO-04 REV. 02',
      'MOD. CHIM-01 REV. 04',
      'MOD. ACCR-12 REV. 01',
      'MOD. LIMS-02 REV. 03'
    ];
  });

  React.useEffect(() => {
    localStorage.setItem('lab_preset_nome_modulo_templates', JSON.stringify(presetNomeModuloTemplates));
  }, [presetNomeModuloTemplates]);

  const [newPresetNomeModuloText, setNewPresetNomeModuloText] = useState('');
  const [editingNomeModuloIndex, setEditingNomeModuloIndex] = useState<number | null>(null);
  const [editingNomeModuloText, setEditingNomeModuloText] = useState('');
  const [showPresetNomeModuloDropdown, setShowPresetNomeModuloDropdown] = useState(false);

  // Stato per la modifica inline delle opzioni nelle categorie di Modalità e Condizioni
  const [editingOption, setEditingOption] = useState<{
    category: string;
    index: number;
    text: string;
  } | null>(null);

  // Helper uniforme per renderizzare le schede dell'Archivio Modelli e Clausole Commerciali Standard
  const renderClauseArchiveCard = (config: {
    stepNumber: string;
    icon: string;
    title: string;
    categoryKey: string;
    options: string[];
    isMulti?: boolean;
    isOptionActive: (opt: string) => boolean;
    activeCount: number;
    onToggleOption: (opt: string) => void;
    onClearAll: () => void;
    onSaveEdit: (idx: number, oldOpt: string, newText: string, wasActive: boolean) => void;
    onDeleteOption: (idx: number, opt: string) => void;
    deleteConfirmTitle: string;
    newValue: string;
    onNewValueChange: (val: string) => void;
    onAddNew: () => void;
    addLabel: string;
    addPlaceholder: string;
  }) => {
    const {
      stepNumber,
      icon,
      title,
      categoryKey,
      options,
      isMulti = false,
      isOptionActive,
      activeCount,
      onToggleOption,
      onClearAll,
      onSaveEdit,
      onDeleteOption,
      deleteConfirmTitle,
      newValue,
      onNewValueChange,
      onAddNew,
      addLabel,
      addPlaceholder
    } = config;

    return (
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between h-full overflow-hidden">
        {/* Intestazione Scheda */}
        <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 font-mono text-[10px] font-extrabold shrink-0 mt-0.5">
              {stepNumber}
            </span>
            <span className="text-base leading-none shrink-0 mt-0.5">{icon}</span>
            <div className="min-w-0">
              <h5 className="font-extrabold text-xs text-slate-800 uppercase tracking-wider leading-snug">
                {title}
              </h5>
              <span className="text-[10px] text-slate-500 font-semibold block mt-0.5">
                {options.length} {options.length === 1 ? 'voce' : 'voci'} in archivio • {isMulti ? 'Selezione multipla' : 'Selezione singola'}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            {savedCardFeedback?.categoryKey === categoryKey && (
              <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200 text-[9px] font-extrabold whitespace-nowrap animate-fadeIn">
                ✓ {savedCardFeedback.message}
              </span>
            )}
            {activeCount > 0 ? (
              <>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[9.5px] font-extrabold whitespace-nowrap">
                  ✓ {isMulti ? `${activeCount} Attive` : 'Attiva'}
                </span>
                <button
                  type="button"
                  onClick={onClearAll}
                  className="text-[10px] font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer bg-transparent border-none p-0"
                >
                  Deseleziona
                </button>
              </>
            ) : (
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200 text-[9.5px] font-bold whitespace-nowrap">
                Omessa in stampa
              </span>
            )}
          </div>
        </div>

        {/* Lista Opzioni */}
        <div className="p-3.5 space-y-2 max-h-60 overflow-y-auto flex-1">
          {options.map((opt, idx) => {
            const isActive = isOptionActive(opt);
            const isEditing = editingOption?.category === categoryKey && editingOption?.index === idx;

            if (isEditing) {
              return (
                <div
                  key={`${categoryKey}-edit-${idx}`}
                  className="p-2.5 rounded-lg border border-emerald-300 bg-emerald-50/30 shadow-2xs space-y-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <textarea
                    rows={2}
                    value={editingOption.text}
                    onChange={(e) => setEditingOption({ ...editingOption, text: e.target.value })}
                    className="w-full p-2 text-xs border border-slate-300 bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 font-sans text-slate-800"
                    autoFocus
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const newText = editingOption.text.trim();
                        if (newText) {
                          onSaveEdit(idx, opt, newText, isActive);
                          setEditingOption(null);
                        }
                      }}
                      className="px-2.5 py-1 text-[10px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition cursor-pointer"
                    >
                      Salva
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingOption(null)}
                      className="px-2.5 py-1 text-[10px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition cursor-pointer"
                    >
                      Annulla
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={`${categoryKey}-${idx}-${opt.slice(0, 24)}`}
                onClick={() => onToggleOption(opt)}
                className={`flex justify-between items-start gap-2 p-2.5 rounded-lg border shadow-2xs group transition select-none cursor-pointer ${
                  isActive
                    ? 'bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-300'
                    : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  {isMulti ? (
                    <div
                      className={`h-4 w-4 mt-0.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        isActive ? 'border-emerald-600 bg-emerald-600' : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isActive && <Check className="h-3 w-3 text-white" />}
                    </div>
                  ) : (
                    <div
                      className={`h-4 w-4 mt-0.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                        isActive ? 'border-emerald-600 bg-emerald-600' : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isActive && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                    </div>
                  )}
                  <span
                    className={`text-xs leading-relaxed break-words flex-1 ${
                      isActive ? 'text-emerald-950 font-bold' : 'text-slate-700 font-medium'
                    }`}
                    title={opt}
                  >
                    {opt}
                  </span>
                </div>

                <div className="flex items-center gap-0.5 opacity-70 group-hover:opacity-100 focus-within:opacity-100 transition duration-150 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingOption({ category: categoryKey, index: idx, text: opt });
                    }}
                    className="text-slate-400 hover:text-blue-600 hover:bg-blue-50 p-1 rounded transition cursor-pointer"
                    title="Modifica voce"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (options.length <= 1) return;
                      setDeleteConfirm({
                        title: deleteConfirmTitle,
                        desc: `Sei sicuro di voler eliminare la clausola "${opt}"?`,
                        action: () => onDeleteOption(idx, opt)
                      });
                    }}
                    disabled={options.length <= 1}
                    className="text-slate-400 hover:text-red-500 hover:bg-red-50 p-1 rounded transition cursor-pointer disabled:opacity-30"
                    title="Rimuovi voce"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Form Aggiunta ancorato in basso */}
        <div className="p-3.5 bg-slate-50/60 border-t border-slate-200 space-y-1.5">
          <label className="block text-[10px] font-black uppercase text-slate-500 tracking-wider">
            {addLabel}
          </label>
          <textarea
            rows={2}
            placeholder={addPlaceholder}
            value={newValue}
            onChange={(e) => onNewValueChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                onAddNew();
              }
            }}
            className={`w-full px-2.5 py-1.5 text-xs border bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 placeholder:text-slate-400 font-medium resize-none ${
              newValue.trim().length > 0 ? 'border-amber-400 ring-1 ring-amber-200' : 'border-slate-200'
            }`}
          />
          {newValue.trim().length > 0 && (
            <p className="text-[10px] font-bold text-amber-700 m-0 leading-snug">
              Premi Invio o clicca &quot;+ Aggiungi in Archivio&quot; per memorizzare questa voce.
            </p>
          )}
          <button
            type="button"
            onClick={onAddNew}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-1.5 rounded-lg transition cursor-pointer shadow-2xs"
          >
            + Aggiungi in Archivio
          </button>
        </div>
      </div>
    );
  };

  // Wrapper per tutte le categorie a selezione singola dell'Archivio Clausole:
  // salva subito (0ms) su localStorage + Supabase senza dipendere da useEffect al cambio scheda
  const renderSingleSelectClauseArchiveCard = (cfg: {
    stepNumber: string;
    icon: string;
    title: string;
    categoryKey: string;
    optionsKey: string;
    defaultKey: string;
    options: string[];
    setOptions: React.Dispatch<React.SetStateAction<string[]>>;
    defaultValue: string;
    setDefaultValue: React.Dispatch<React.SetStateAction<string>>;
    setQuoteValue: React.Dispatch<React.SetStateAction<string>>;
    deleteConfirmTitle: string;
    newValue: string;
    onNewValueChange: (val: string) => void;
    addLabel: string;
    addPlaceholder: string;
  }) => {
    const syncSelection = (nextVal: string, feedbackMsg = 'Salvato') => {
      cfg.setDefaultValue(nextVal);
      if (!editingPreventivo && !isCreatingRevision) {
        cfg.setQuoteValue(nextVal);
      }
      persistClauseSettingImmediate(cfg.defaultKey, nextVal);
      flashClauseCardSaved(cfg.categoryKey, feedbackMsg);
    };

    const syncOptionsList = (nextList: string[], feedbackMsg = 'Memorizzato') => {
      cfg.setOptions(nextList);
      persistClauseSettingImmediate(cfg.optionsKey, JSON.stringify(nextList));
      flashClauseCardSaved(cfg.categoryKey, feedbackMsg);
    };

    return renderClauseArchiveCard({
      stepNumber: cfg.stepNumber,
      icon: cfg.icon,
      title: cfg.title,
      categoryKey: cfg.categoryKey,
      options: cfg.options,
      isOptionActive: (opt) => cfg.defaultValue === opt,
      activeCount: cfg.defaultValue ? 1 : 0,
      onToggleOption: (opt) => syncSelection(cfg.defaultValue === opt ? '' : opt, cfg.defaultValue === opt ? 'Omessa' : 'Attivata'),
      onClearAll: () => syncSelection('', 'Omessa'),
      onSaveEdit: (idx, _oldOpt, newText, wasActive) => {
        const nextList = [...cfg.options];
        nextList[idx] = newText;
        syncOptionsList(nextList, 'Modificata');
        if (wasActive) {
          syncSelection(newText, 'Modificata');
        }
      },
      onDeleteOption: (idx, opt) => {
        const filtered = cfg.options.filter((_, i) => i !== idx);
        syncOptionsList(filtered, 'Rimossa');
        if (cfg.defaultValue === opt) {
          syncSelection(filtered[0] || '', 'Rimossa');
        }
      },
      deleteConfirmTitle: cfg.deleteConfirmTitle,
      newValue: cfg.newValue,
      onNewValueChange: cfg.onNewValueChange,
      onAddNew: () => {
        const trimmed = cfg.newValue.trim();
        if (!trimmed) return;
        const normalizedNew = trimmed.replace(/\s+/g, ' ').toLowerCase();
        const existingMatch = cfg.options.find(
          (o) => o.trim().replace(/\s+/g, ' ').toLowerCase() === normalizedNew
        );
        if (existingMatch) {
          cfg.onNewValueChange('');
          flashClauseCardSaved(cfg.categoryKey, 'Già in archivio');
          return;
        }
        const nextList = [...cfg.options, trimmed];
        syncOptionsList(nextList, 'Memorizzata');
        cfg.onNewValueChange('');
      },
      addLabel: cfg.addLabel,
      addPlaceholder: cfg.addPlaceholder
    });
  };

  const filterActiveConditions = (p: Preventivo) => {
    const formatText = (text: string | string[] | undefined, fallback?: string | string[]) => {
      const val = text !== undefined ? text : fallback;
      if (!val) return undefined;
      if (Array.isArray(val)) return val.join('\n');
      return val;
    };

    return [
      { key: 'validita', label: "Validità dell'Offerta", text: formatText(p.validitaOfferta, quoteValidita || defaultQuoteValidita) },
      { key: 'pagamento', label: "Condizioni di Pagamento", text: formatText(p.modalitaCondizioni, quoteModalita || defaultQuoteModalita) },
      { key: 'campionamento', label: "Metodo di Campionamento", text: formatText(p.metodoCampionamento, quoteCampionamento || defaultQuoteCampionamento) },
      { key: 'quantita', label: "Quantità Minima Campione", text: formatText(p.quantitaCampione, quoteQuantitaCampione || defaultQuoteQuantitaCampione) },
      { key: 'tempo', label: "Tempi di Consegna Risultati", text: formatText(p.tempoConsegna, quoteTempoConsegna || defaultQuoteTempoConsegna) },
      { key: 'materiali', label: "Materiali di Campionamento", text: formatText(p.materialiCampionamento, quoteMaterialiCampionamento || defaultQuoteMaterialiCampionamento) },
      { key: 'invio', label: "Modalità Invio Rapporto", text: formatText(p.modalitaInvioRapporto, quoteInvioRapporto || defaultQuoteInvioRapporto) },
      { key: 'subappalto', label: "Luogo Esecuzione / Subappalto", text: formatText(p.provaSubappaltata, quoteProvaSubappaltata || defaultQuoteProvaSubappaltata) },
      { key: 'accredia', label: "Qualità e Note ACCREDIA", text: formatText(p.noteQualitaAccredia, quoteNoteQualitaAccredia || defaultQuoteNoteQualitaAccredia), bg: 'bg-amber-50 text-amber-800' },
      { key: 'accettazione', label: "Note di Accettazione Campione", text: formatText(p.noteAccettazione, quoteNoteAccettazione || defaultQuoteNoteAccettazione) },
      { key: 'outro', label: "Altre Clausole e Note", text: formatText(p.altroCondizioni || (p as any).outro || (p as any).altro, quoteAltro || defaultQuoteAltro) },
      { key: 'note', label: "Note Specifiche del Preventivo", text: formatText(p.note), bg: 'bg-indigo-50 text-indigo-850' },
      { key: 'notaQualita', label: "Nota Qualità Personalizzata", text: formatText(p.notaQualitaPersonalizzata), bg: 'bg-emerald-50 text-emerald-850' }
    ].filter(item => item.text && item.text.trim() !== '');
  };

  // Destinatario Finale del Rapporto di Prova (RdP)
  const [quoteDestinatarioFinale, setQuoteDestinatarioFinale] = useState('');
  const [destinatarioSearchText, setDestinatarioSearchText] = useState('');
  const [isDestinatarioDropdownOpen, setIsDestinatarioDropdownOpen] = useState(false);

  // Righe aggiunte individualmente nel preventivo
  const [selectedQuoteProve, setSelectedQuoteProve] = useState<Array<{ 
    provaId: string; 
    quantita: number; 
    prezzoApplicato: number; 
    limitiSelezionati?: LimiteRiferimento[]; 
    opzionale?: boolean; 
    gruppo?: string; 
    uniqueId: string;
    eseguitaAllEsterno?: boolean;
    laboratorioEsternoNome?: string;
    costoEsterno?: number;
  }>>([]);
  const [selectedQuotePacchetti, setSelectedQuotePacchetti] = useState<Array<{ pacchettoId: string; quantita: number; prezzoApplicato: number; opzionale?: boolean; gruppo?: string; uniqueId: string; proveIdsOrdinati?: string[] }>>([]);
  const [activeGruppoName, setActiveGruppoName] = useState<string>('');

  const handleOpenEditPreventivo = (prev: Preventivo) => {
    setEditingPreventivo(prev);
    const codeYearMatch = prev.codice?.match(/PREV-(\d{4})-/i);
    const detectedYear = codeYearMatch
      ? parseInt(codeYearMatch[1], 10)
      : (prev.dataCreazione && prev.dataCreazione.length >= 4 ? parseInt(prev.dataCreazione.substring(0, 4), 10) : new Date().getFullYear());
    setQuoteAnnoNumerazione(!isNaN(detectedYear) ? detectedYear : new Date().getFullYear());
    setQuoteDataCreazione(prev.dataCreazione || new Date().toISOString().split('T')[0]);
    setQuoteCustomCodice(prev.codice || '');
    setIsQuoteCodiceManual(false);

    setQuoteClienteId(prev.clienteId);
    setProfessionistaId(prev.professionistaId || '');
    const exProf = clients.find(c => c.id === prev.professionistaId);
    setProfessionistaSearchText(exProf ? exProf.denominazione : (prev.nomeProfessionista || ''));

    setClienteFinaleId(prev.clienteFinaleId || '');
    const exCliFin = clients.find(c => c.id === prev.clienteFinaleId);
    setClienteFinaleSearchText(exCliFin ? exCliFin.denominazione : (prev.nomeClienteFinale || ''));
    setIsPreventivoPerContoTerzi(Boolean(prev.isPreventivoPerContoTerzi));
    setFatturazioneACaricoClienteFinale(Boolean(prev.fatturazioneACaricoClienteFinale));
    const exC = clients.find(c => c.id === prev.clienteId);
    setClientSearchText(exC ? exC.denominazione : '');
    setQuoteNotes(prev.note || '');
    setQuoteQualityNote(prev.notaQualitaPersonalizzata || '');
    setQuoteDiscount(prev.scontoPercentuale || 0);
    setSelectedQuoteProve((prev.proveSelezionate || []).map(p => ({ ...p, uniqueId: Math.random().toString(36).substring(2, 9) })));
    setSelectedQuotePacchetti((prev.pacchettiSelezionati || []).map(p => ({ ...p, uniqueId: Math.random().toString(36).substring(2, 9) })));
    setNascondiPrezziSingoli(prev.nascondiPrezziSingoli || false);
    setIsTotaleManualeForfait(prev.isTotaleManualeForfait || false);
    setTotaleManualeForfait(prev.totaleManualeForfait !== undefined ? prev.totaleManualeForfait : '');
    const loadedGroupForfaits: Record<string, { enabled: boolean; value: number | string }> = {};
    if (prev.forfaitPerGruppo && typeof prev.forfaitPerGruppo === 'object') {
      Object.entries(prev.forfaitPerGruppo).forEach(([grpKey, grpVal]) => {
        if (grpKey && typeof grpVal === 'number' && Number.isFinite(grpVal) && grpVal >= 0) {
          loadedGroupForfaits[grpKey] = { enabled: true, value: grpVal };
        }
      });
    }
    setForfaitPerGruppo(loadedGroupForfaits);
    setQuoteCategoryFilter('Tutte');

    // Populate custom title, privacy and contract properties
    const isEmessoEdit = prev.stato !== 'In Approvazione';
    setQuoteTitoloModulo(isEmessoEdit ? (prev.titoloModulo || defaultTitoloModulo) : defaultTitoloModulo);
    setQuoteIncludePrivacy(prev.includePrivacy !== undefined ? prev.includePrivacy : true);
    setQuotePrivacyText(prev.privacyText || defaultPrivacyText);
    setQuoteIncludeContract(prev.includeContract !== undefined ? prev.includeContract : true);
    setQuoteContractText(prev.contractText || defaultContractText);
    setQuoteContractModelName(isEmessoEdit ? (prev.contractModelName || defaultContractModelName) : defaultContractModelName);
    setQuoteContractModelCode(isEmessoEdit ? (prev.contractModelCode || defaultContractModelCode) : defaultContractModelCode);
    setQuoteNomeModulo(isEmessoEdit ? (prev.nomeModulo || defaultNomeModulo) : defaultNomeModulo);

    // Populate and select configurable properties
    const val = prev.validitaOfferta || '90 Giorni';
    setOpzioniValidita(current => {
      if (val && !current.includes(val)) {
        return [...current, val];
      }
      return current;
    });
    setQuoteValidita(val);

    const ogg = prev.oggettoOfferta || 'In risposta alla Vs. cortese richiesta';
    setOpzioniOggetto(current => {
      if (ogg && !current.includes(ogg)) {
        return [...current, ogg];
      }
      return current;
    });
    setQuoteOggetto(ogg);

    const prem = prev.premessaOfferta || defaultQuotePremessa;
    setOpzioniPremessa(current => {
      if (prem && !current.includes(prem)) {
        return [...current, prem];
      }
      return current;
    });
    setQuotePremessa(prem);

    const mod = prev.modalitaCondizioni !== undefined ? prev.modalitaCondizioni : ['Pagamento: Rimessa diretta a 30 giorni data fattura fine mese.'];
    const modArray = Array.isArray(mod) ? mod : [mod];
    setOpzioniModalita(current => {
      let updated = [...current];
      modArray.forEach(m => {
        if (m && !updated.includes(m)) {
          updated.push(m);
        }
      });
      return updated;
    });
    setQuoteModalita(modArray);

    const camp = prev.metodoCampionamento !== undefined ? prev.metodoCampionamento : 'Campionamento a cura del Cliente.';
    setOpzioniCampionamento(current => {
      if (camp && !current.includes(camp)) {
        return [...current, camp];
      }
      return current;
    });
    setQuoteCampionamento(camp);

    const quant = prev.quantitaCampione !== undefined ? prev.quantitaCampione : 'Quantità minima indicata per ciascuna determinazione analitica.';
    setOpzioniQuantitaCampione(current => {
      if (quant && !current.includes(quant)) {
        return [...current, quant];
      }
      return current;
    });
    setQuoteQuantitaCampione(quant);

    const tempo = prev.tempoConsegna !== undefined ? prev.tempoConsegna : 'Entro 7-10 giorni lavorativi a decorrere dalla data di ricevimento dei campioni.';
    setOpzioniTempoConsegna(current => {
      if (tempo && !current.includes(tempo)) {
        return [...current, tempo];
      }
      return current;
    });
    setQuoteTempoConsegna(tempo);

    const invio = prev.modalitaInvioRapporto !== undefined ? prev.modalitaInvioRapporto : 'Invio del Rapporto di Prova in formato PDF firmato digitalmente a mezzo e-mail ordinaria o PEC.';
    setOpzioniInvioRapporto(current => {
      if (invio && !current.includes(invio)) {
        return [...current, invio];
      }
      return current;
    });
    setQuoteInvioRapporto(invio);

    const sub = prev.provaSubappaltata !== undefined ? prev.provaSubappaltata : 'Le prove analitiche verranno interamente eseguite presso la nostra sede autorizzata.';
    setOpzioniProvaSubappaltata(current => {
      if (sub && !current.includes(sub)) {
        return [...current, sub];
      }
      return current;
    });
    setQuoteProvaSubappaltata(sub);

    const accredia = prev.noteQualitaAccredia !== undefined ? prev.noteQualitaAccredia : 'Le prove analitiche contrassegnate dal simbolo (*) non sono coperte da accreditamento ACCREDIA.';
    setOpzioniNoteQualitaAccredia(current => {
      if (accredia && !current.includes(accredia)) {
        return [...current, accredia];
      }
      return current;
    });
    setQuoteNoteQualitaAccredia(accredia);

    const mat = prev.materialiCampionamento !== undefined ? prev.materialiCampionamento : 'Contenitori sterili monouso per campionamento microbiologico forniti gratuitamente dal laboratorio Biochem.';
    setOpzioniMaterialiCampionamento(current => {
      if (mat && !current.includes(mat)) {
        return [...current, mat];
      }
      return current;
    });
    setQuoteMaterialiCampionamento(mat);

    const acc = prev.noteAccettazione !== undefined ? prev.noteAccettazione : 'I campioni vengono accettati dal lunedì al giovedì dalle ore 9:00 alle ore 16:00.';
    setOpzioniNoteAccettazione(current => {
      if (acc && !current.includes(acc)) {
        return [...current, acc];
      }
      return current;
    });
    setQuoteNoteAccettazione(acc);

    const alt = prev.altroCondizioni !== undefined ? prev.altroCondizioni : 'Nessuna dicitura o condizione aggiuntiva concordata.';
    setOpzioniAltro(current => {
      if (alt && !current.includes(alt)) {
        return [...current, alt];
      }
      return current;
    });
    setQuoteAltro(alt);

    // Destinatario finale
    setQuoteDestinatarioFinale(prev.destinatarioFinale || '');
    setDestinatarioSearchText(prev.destinatarioFinale || '');

    setShowAddPackage(false);
    setShowAddQuote(true);
  };

  // Crea una Revisione / Offerta Integrativa (o Duplicazione) a partire da un preventivo esistente
  const handleCloneOrRevisionQuote = (prev: Preventivo, isIntegrativo = true) => {
    handleOpenEditPreventivo(prev);
    // Modalità Nuovo Preventivo / Revisione (non sovrascrive l'originale ma crea una nuova revisione)
    setEditingPreventivo(null);

    // Calcolo codice base rimuovendo eventuali suffissi di revisione preesistenti
    const baseCodice = prev.codiceOrigine || prev.codice.replace(/\s+(Rev\.|R\.)\s*\d+/i, '').trim();

    // Calcolo del prossimo numero progressivo di revisione per questo codice base
    let maxRev = 0;
    preventivi.forEach(p => {
      const pBase = p.codiceOrigine || p.codice.replace(/\s+(Rev\.|R\.)\s*\d+/i, '').trim();
      if (pBase === baseCodice) {
        if (p.revisione && p.revisione > maxRev) maxRev = p.revisione;
        const match = p.codice.match(/Rev\.\s*(\d+)/i);
        if (match) {
          const n = parseInt(match[1], 10);
          if (!isNaN(n) && n > maxRev) maxRev = n;
        }
      }
    });
    if (prev.revisione && prev.revisione > maxRev) maxRev = prev.revisione;
    const nextRev = maxRev > 0 ? maxRev + 1 : 1;
    const newRevCode = `${baseCodice} Rev. ${String(nextRev).padStart(2, '0')}`;

    setIsCreatingRevision(true);
    setRevisionOriginalQuote(prev);
    setCustomRevisionCode(newRevCode);

    setQuoteOggetto(
      isIntegrativo
        ? `Integrazione / Prove Aggiuntive a ${baseCodice} (Rev. ${String(nextRev).padStart(2, '0')})`
        : `Revisione Offerta ${baseCodice} (Rev. ${String(nextRev).padStart(2, '0')})`
    );
    setQuoteNotes(
      `Offerta integrativa per ulteriori determinazioni analitiche richieste su campione collegato al preventivo originario ${baseCodice} (Rev. ${String(nextRev).padStart(2, '0')}).`
    );

    setShowAddPackage(false);
    setShowAddQuote(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ── Autosave bozza preventivo lungo (protezione da chiusura accidentale pagina) ──
  const QUOTE_DRAFT_STORAGE_KEY = 'lims_preventivo_form_draft_v1';
  const [quoteDraftSavedAt, setQuoteDraftSavedAt] = useState<string | null>(null);
  const [pendingRestorableDraft, setPendingRestorableDraft] = useState<any | null>(() => {
    try {
      const raw = localStorage.getItem('lims_preventivo_form_draft_v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        ((Array.isArray(parsed.selectedQuoteProve) && parsed.selectedQuoteProve.length > 0) ||
          (Array.isArray(parsed.selectedQuotePacchetti) && parsed.selectedQuotePacchetti.length > 0) ||
          (parsed.quoteNotes && String(parsed.quoteNotes).trim().length > 0))
      ) {
        return parsed;
      }
    } catch {
      // ignore corrupted draft
    }
    return null;
  });

  const clearQuoteDraftStorage = () => {
    try {
      localStorage.removeItem(QUOTE_DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setQuoteDraftSavedAt(null);
    setPendingRestorableDraft(null);
  };

  const handleRestoreSavedDraft = () => {
    if (!pendingRestorableDraft) return;
    const d = pendingRestorableDraft;
    if (d.quoteClienteId) setQuoteClienteId(d.quoteClienteId);
    if (typeof d.clientSearchText === 'string') setClientSearchText(d.clientSearchText);
    if (typeof d.professionistaId === 'string') setProfessionistaId(d.professionistaId);
    if (typeof d.professionistaSearchText === 'string') setProfessionistaSearchText(d.professionistaSearchText);
    if (typeof d.clienteFinaleId === 'string') setClienteFinaleId(d.clienteFinaleId);
    if (typeof d.clienteFinaleSearchText === 'string') setClienteFinaleSearchText(d.clienteFinaleSearchText);
    if (typeof d.isPreventivoPerContoTerzi === 'boolean') setIsPreventivoPerContoTerzi(d.isPreventivoPerContoTerzi);
    if (typeof d.fatturazioneACaricoClienteFinale === 'boolean') setFatturazioneACaricoClienteFinale(d.fatturazioneACaricoClienteFinale);
    if (typeof d.quoteDestinatarioFinale === 'string') setQuoteDestinatarioFinale(d.quoteDestinatarioFinale);
    if (typeof d.destinatarioSearchText === 'string') setDestinatarioSearchText(d.destinatarioSearchText);
    if (Array.isArray(d.selectedQuoteProve)) setSelectedQuoteProve(d.selectedQuoteProve);
    if (Array.isArray(d.selectedQuotePacchetti)) setSelectedQuotePacchetti(d.selectedQuotePacchetti);
    if (typeof d.quoteDiscount === 'number') setQuoteDiscount(d.quoteDiscount);
    if (typeof d.nascondiPrezziSingoli === 'boolean') setNascondiPrezziSingoli(d.nascondiPrezziSingoli);
    if (typeof d.isTotaleManualeForfait === 'boolean') setIsTotaleManualeForfait(d.isTotaleManualeForfait);
    if (d.totaleManualeForfait !== undefined) setTotaleManualeForfait(d.totaleManualeForfait);
    if (d.forfaitPerGruppo && typeof d.forfaitPerGruppo === 'object') setForfaitPerGruppo(d.forfaitPerGruppo);
    if (typeof d.quoteNotes === 'string') setQuoteNotes(d.quoteNotes);
    if (typeof d.quoteQualityNote === 'string') setQuoteQualityNote(d.quoteQualityNote);
    if (typeof d.quoteOggetto === 'string') setQuoteOggetto(d.quoteOggetto);
    setPendingRestorableDraft(null);
    setQuoteDraftSavedAt(d.savedAtLabel || null);
  };

  React.useEffect(() => {
    if (!showAddQuote || editingPreventivo || isCreatingRevision) return;
    const hasMeaningfulContent =
      selectedQuoteProve.length > 0 ||
      selectedQuotePacchetti.length > 0 ||
      quoteNotes.trim().length > 0;
    if (!hasMeaningfulContent) return;

    const timer = setTimeout(() => {
      const nowTime = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
      const payload = {
        quoteClienteId,
        clientSearchText,
        professionistaId,
        professionistaSearchText,
        clienteFinaleId,
        clienteFinaleSearchText,
        isPreventivoPerContoTerzi,
        fatturazioneACaricoClienteFinale,
        quoteDestinatarioFinale,
        destinatarioSearchText,
        selectedQuoteProve,
        selectedQuotePacchetti,
        quoteDiscount,
        nascondiPrezziSingoli,
        isTotaleManualeForfait,
        totaleManualeForfait,
        forfaitPerGruppo,
        quoteNotes,
        quoteQualityNote,
        quoteOggetto,
        savedAtLabel: nowTime,
        savedAtIso: new Date().toISOString()
      };
      try {
        localStorage.setItem(QUOTE_DRAFT_STORAGE_KEY, JSON.stringify(payload));
        setQuoteDraftSavedAt(nowTime);
        setPendingRestorableDraft(null);
      } catch {
        // storage full
      }
    }, 600);

    return () => clearTimeout(timer);
  }, [
    showAddQuote,
    editingPreventivo,
    isCreatingRevision,
    quoteClienteId,
    clientSearchText,
    professionistaId,
    professionistaSearchText,
    clienteFinaleId,
    clienteFinaleSearchText,
    isPreventivoPerContoTerzi,
    fatturazioneACaricoClienteFinale,
    quoteDestinatarioFinale,
    destinatarioSearchText,
    selectedQuoteProve,
    selectedQuotePacchetti,
    quoteDiscount,
    nascondiPrezziSingoli,
    isTotaleManualeForfait,
    totaleManualeForfait,
    forfaitPerGruppo,
    quoteNotes,
    quoteQualityNote,
    quoteOggetto
  ]);

  // Inizia la composizione di un Nuovo Preventivo precaricando tutte le indicazioni da "Modalità e Condizioni"
  const handleStartNewQuote = (overrideTargetYear?: number, preselectedClientId?: string) => {
    setEditingPreventivo(null);
    setIsCreatingRevision(false);
    setRevisionOriginalQuote(null);
    setCustomRevisionCode('');

    const curY = typeof overrideTargetYear === 'number' ? overrideTargetYear : new Date().getFullYear();
    setQuoteAnnoNumerazione(curY);
    setQuoteDataCreazione(new Date().toISOString().split('T')[0]);
    setQuoteCustomCodice(getQuoteCounterInfo(curY).suggestedCode);
    setIsQuoteCodiceManual(false);

    const defId = preselectedClientId || clients[0]?.id || '';
    setQuoteClienteId(defId);
    const defC = clients.find(c => c.id === defId);
    setClientSearchText(defC ? defC.denominazione : '');
    setIsClientDropdownOpen(false);
    setProfessionistaId('');
    setProfessionistaSearchText('');
    setIsProfessionistaDropdownOpen(false);
    setClienteFinaleId('');
    setClienteFinaleSearchText('');
    setIsClienteFinaleDropdownOpen(false);
    const autoThirdParty = isIntermediaryClientType(defC);
    setIsPreventivoPerContoTerzi(autoThirdParty);
    setFatturazioneACaricoClienteFinale(autoThirdParty);

    setSelectedQuoteProve([]);
    setSelectedQuotePacchetti([]);
    setQuoteDiscount(0);
    setNascondiPrezziSingoli(false);
    setIsTotaleManualeForfait(false);
    setTotaleManualeForfait('');
    setForfaitPerGruppo({});
    setQuoteNotes('');
    setQuoteQualityNote('');

    // Precarica tutte le impostazioni standard da "Modalità e Condizioni"
    setQuoteValidita(defaultQuoteValidita);
    setQuoteOggetto(defaultQuoteOggetto);
    setQuotePremessa(defaultQuotePremessa);
    setQuoteModalita(defaultQuoteModalita);
    setQuoteCampionamento(defaultQuoteCampionamento);
    setQuoteQuantitaCampione(defaultQuoteQuantitaCampione);
    setQuoteTempoConsegna(defaultQuoteTempoConsegna);
    setQuoteInvioRapporto(defaultQuoteInvioRapporto);
    setQuoteProvaSubappaltata(defaultQuoteProvaSubappaltata);
    setQuoteNoteQualitaAccredia(defaultQuoteNoteQualitaAccredia);
    setQuoteMaterialiCampionamento(defaultQuoteMaterialiCampionamento);
    setQuoteNoteAccettazione(defaultQuoteNoteAccettazione);
    setQuoteAltro(defaultQuoteAltro);
    setQuoteDestinatarioFinale('');
    setDestinatarioSearchText('');
    setQuoteTitoloModulo(defaultTitoloModulo);
    setQuoteIncludePrivacy(defaultIncludePrivacy);
    setQuotePrivacyText(defaultPrivacyText);
    setQuoteIncludeContract(defaultIncludeContract);
    setQuoteContractText(defaultContractText);
    setQuoteContractModelName(defaultContractModelName);
    setQuoteContractModelCode(defaultContractModelCode);
    setQuoteNomeModulo(defaultNomeModulo);

    setShowAddPackage(false);
    setShowAddQuote(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  React.useEffect(() => {
    if (initialSubTab) {
      setShowAddQuote(false);
      setShowAddPackage(false);
      setActiveTab(initialSubTab);
      onClearInitialSubTab?.();
    }
  }, [initialSubTab, onClearInitialSubTab]);

  React.useEffect(() => {
    if (pendingClientIdForNewQuote) {
      setActiveTab('preventivi');
      handleStartNewQuote(undefined, pendingClientIdForNewQuote);
      onClearPendingClientIdForNewQuote?.();
    }
  }, [pendingClientIdForNewQuote]);

  const handleOpenEditPacchetto = (pack: Pacchetto) => {
    setEditingPacchetto(pack);
    setPackageName(pack.nome);
    setPackageDesc(pack.descrizione || '');
    const targetCat = pack.categoriaMerceologica || 'Oli e Grassi';
    setPackageCategory(targetCat);
    setSelectedPackProve(pack.proveIds);
    setPackagePrice(pack.prezzoScontato.toString());
    setPackProveSearchTerm('');
    const hasCrossCategory = (pack.proveIds || []).some((pid) => {
      const pr = prove.find((x) => x.id === pid);
      return pr && pr.categoriaMerceologica && pr.categoriaMerceologica !== targetCat;
    });
    setPackProveCategoryFilter(hasCrossCategory ? 'Tutte' : '__PACK_CAT__');
    setShowAddQuote(false);
    setShowAddPackage(true);
    // scorriamo l'utente in cima alla pagina per vedere il form chiaramente
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Calcolo totale dinamico per Nuovo Preventivo
const calcolaImponibileQuote = () => {
    const totProve = selectedQuoteProve.filter(p => !p.opzionale).reduce((sum, item) => sum + (item.quantita * item.prezzoApplicato), 0);
    const totPacks = selectedQuotePacchetti.filter(p => !p.opzionale).reduce((sum, item) => sum + (item.quantita * item.prezzoApplicato), 0);
    return totProve + totPacks;
  };

  const calcolaImponibileOpzionale = () => {
    const totProve = selectedQuoteProve.filter(p => p.opzionale).reduce((sum, item) => sum + (item.quantita * item.prezzoApplicato), 0);
    const totPacks = selectedQuotePacchetti.filter(p => p.opzionale).reduce((sum, item) => sum + (item.quantita * item.prezzoApplicato), 0);
    return totProve + totPacks;
  };

  // Estrae la mappa pulita dei forfait per categoria/matrice attivi sulle categorie presenti nel carrello
  const getActiveForfaitPerGruppoMap = (): Record<string, number> => {
    if (isTotaleManualeForfait) return {};
    const cartGroups = groupQuoteItemsByCategory(
      selectedQuoteProve,
      selectedQuotePacchetti,
      (item) => getProvaInfo(item.provaId)?.categoriaMerceologica,
      (item) => getPacchettoInfo(item.pacchettoId)?.categoriaMerceologica
    );
    const activeKeys = new Set(cartGroups.map((g) => g.key));
    const map: Record<string, number> = {};
    Object.entries(forfaitPerGruppo).forEach(([key, entry]) => {
      if (!activeKeys.has(key) || !entry?.enabled) return;
      if (entry.value === '' || entry.value === undefined || entry.value === null) return;
      const parsed = Number(entry.value);
      if (Number.isFinite(parsed) && parsed >= 0) {
        map[key] = parsed;
      }
    });
    return map;
  };

  const getCartCategoryGroups = () =>
    groupQuoteItemsByCategory(
      selectedQuoteProve,
      selectedQuotePacchetti,
      (item) => getProvaInfo(item.provaId)?.categoriaMerceologica,
      (item) => getPacchettoInfo(item.pacchettoId)?.categoriaMerceologica
    );

  const getCartCategoryTotalsSummary = () => {
    const groups = getCartCategoryGroups();
    return computeQuoteCategoryTotals({
      groups,
      discountPercent: quoteDiscount || 0,
      isTotaleManualeForfait,
      totaleManualeForfait,
      forfaitPerGruppo: getActiveForfaitPerGruppoMap(),
    });
  };

  const calcolaTotalePreventivo = () => {
    return getCartCategoryTotalsSummary().totale.imponibileNetto;
  };


const renderGroupedItems = (prev, isPriceHidden, isPrint = false, allowInlineReorder = false) => {
  const canReorder = allowInlineReorder && !isPrint;

  const handleReorderSavedQuoteProva = (grpKey: string, fromIdx: number, toIdx: number) => {
    const nextProve = reorderSubsetInArray(
      prev.proveSelezionate || [],
      (p: any) => resolveQuoteItemCategory(p.gruppo, getProvaInfo(p.provaId)?.categoriaMerceologica) === grpKey,
      fromIdx,
      toIdx
    );
    onAddPreventivo({ ...prev, proveSelezionate: nextProve });
  };

  const handleReorderSavedQuotePacchetto = (grpKey: string, fromIdx: number, toIdx: number) => {
    const nextPacks = reorderSubsetInArray(
      prev.pacchettiSelezionati || [],
      (pk: any) => resolveQuoteItemCategory(pk.gruppo, getPacchettoInfo(pk.pacchettoId)?.categoriaMerceologica) === grpKey,
      fromIdx,
      toIdx
    );
    onAddPreventivo({ ...prev, pacchettiSelezionati: nextPacks });
  };

  const handleReorderSavedQuotePackSubProva = (
    packItemRef: any,
    orderedIds: string[],
    fromIdx: number,
    toIdx: number
  ) => {
    const reorderedIds = moveArrayItem(orderedIds, fromIdx, toIdx);
    const nextPacks = (prev.pacchettiSelezionati || []).map((pk: any) =>
      pk === packItemRef ? { ...pk, proveIdsOrdinati: reorderedIds } : pk
    );
    onAddPreventivo({ ...prev, pacchettiSelezionati: nextPacks });
  };

  const categoryGroups = groupQuoteItemsByCategory(
    prev.proveSelezionate || [],
    prev.pacchettiSelezionati || [],
    (p: any) => getProvaInfo(p.provaId)?.categoriaMerceologica,
    (pk: any) => getPacchettoInfo(pk.pacchettoId)?.categoriaMerceologica
  );

  const categoryTotalsSummary = computeQuoteCategoryTotals({
    groups: categoryGroups,
    discountPercent: prev.scontoPercentuale || 0,
    isTotaleManualeForfait: Boolean(prev.isTotaleManualeForfait),
    totaleManualeForfait: prev.totaleManualeForfait,
    forfaitPerGruppo: prev.forfaitPerGruppo || {},
  });

  // Calcola la lista di tutti i laboratori esterni coinvolti nel preventivo (supportando gli override a livello di riga)
  const allExternalLabs = Array.from(new Set(
    prev.proveSelezionate
      ?.map(item => {
        const pInfo = getProvaInfo(item.provaId);
        const isEsterna = item.eseguitaAllEsterno ?? pInfo?.eseguitaAllEsterno;
        const labNome = (item.laboratorioEsternoNome || pInfo?.laboratorioEsternoNome || '').trim();
        return isEsterna && labNome ? labNome : null;
      })
      .filter((lab): lab is string => Boolean(lab)) || []
  ));

  // Flag globale per l'unica Legenda Unificata a fondo tabella del Preventivo
  const hasAnyNonAccreditedInQuote =
    (prev.proveSelezionate || []).some(item => !getProvaInfo(item.provaId)?.accreditataAccredia) ||
    (prev.pacchettiSelezionati || []).some(item => {
      const pck = getPacchettoInfo(item.pacchettoId);
      return pck?.proveIds?.some(pid => !getProvaInfo(pid)?.accreditataAccredia);
    });

  // Riepilogo IVA per singolo pacchetto e totale di tutti i pacchetti (quando caricati 2 o più pacchetti)
  const effectivePackDiscount = prev.isTotaleManualeForfait ? 0 : (prev.scontoPercentuale || 0);
  const multiPackSummary = computeMultiPackageTotals(prev.pacchettiSelezionati, effectivePackDiscount);

  return (
    <>
      {categoryGroups.map(groupObj => {
    const gruppo = groupObj.key;
    const grpProve = groupObj.prove;
    const grpPack = groupObj.pacchetti;
    const grpSummary = categoryTotalsSummary.perGroup[gruppo];
    const grpSubtotal = grpSummary?.calcolatoLordo || 0;
    const grpSubtotalOpzionale = grpSummary?.opzionaleLordo || 0;
    const grpHasForfait = Boolean(grpSummary?.hasForfait);
    const grpDiscount = grpHasForfait ? 0 : (prev.scontoPercentuale || 0);
    const grpSubtotalScontato = grpSummary?.imponibileNetto || 0;

    return (
      <React.Fragment key={gruppo}>
        {(gruppo !== 'Generale' || categoryGroups.length > 1) && (
          <tr className="bg-slate-100/90 border-y-2 border-slate-300 font-bold print:bg-slate-100/90">
            <td colSpan={isPriceHidden ? 4 : 5} className="py-2 px-3 font-extrabold text-slate-900 text-xs print:text-[11.5px] uppercase tracking-wider">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-slate-500 font-bold">{isPrint ? 'Matrice / Categoria: ' : 'Matrice / Categoria: '}</span>
                  <span className="text-blue-800 font-black ml-1 bg-blue-50 px-2 py-0.5 rounded border border-blue-100 print:bg-transparent print:border-none print:p-0">
                    {gruppo === 'Generale' ? 'Generale / Altre Prove' : gruppo}
                  </span>
                </div>
                {grpHasForfait && (
                  <span className="px-2 py-0.5 text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300 rounded uppercase tracking-wider">
                    A Forfait
                  </span>
                )}
              </div>
            </td>
          </tr>
        )}
        {grpProve.map((item, provaIdx) => {
          const info = getProvaInfo(item.provaId);
          const isEsterna = item.eseguitaAllEsterno ?? info?.eseguitaAllEsterno;
          const labNome = (item.laboratorioEsternoNome || info?.laboratorioEsternoNome || '').trim();
          const labIndex = isEsterna && labNome ? allExternalLabs.indexOf(labNome) : -1;
          const isNonAccreditata = !info?.accreditataAccredia;

          return (
            <tr key={item.uniqueId || `${item.provaId}-${gruppo}-${provaIdx}`} className={`hover:bg-slate-50/55 ${info?.accreditataAccredia ? 'bg-emerald-50/15' : ''}`}>
              <td className="py-2.5 px-3 font-semibold text-slate-900 text-[13.5px] print:text-[12px]">
                <div className="flex items-start gap-1.5">
                  {canReorder && grpProve.length > 1 && (
                    <div className="flex flex-col items-center shrink-0 mt-0.5 print:hidden">
                      <button
                        type="button"
                        disabled={provaIdx === 0}
                        onClick={() => handleReorderSavedQuoteProva(gruppo, provaIdx, provaIdx - 1)}
                        className="p-0.5 rounded text-slate-400 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer leading-none"
                        title="Sposta prova su"
                      >
                        <ChevronUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={provaIdx === grpProve.length - 1}
                        onClick={() => handleReorderSavedQuoteProva(gruppo, provaIdx, provaIdx + 1)}
                        className="p-0.5 rounded text-slate-400 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer leading-none"
                        title="Sposta prova giù"
                      >
                        <ChevronDown className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                  <span>
                    {info?.nome || 'Parametro Chimico'}
                    {/* Asterisco in apice per prova NON accreditata ACCREDIA */}
                    {isNonAccreditata && (
                      <sup className="text-slate-700 font-black ml-0.5 text-[9.5px] leading-none" title="Prova NON accreditata da ACCREDIA">*</sup>
                    )}
                    {/* Numero progressivo in apice per prova eseguita in subappalto */}
                    {labIndex !== -1 && (
                      <sup className="text-purple-700 font-black ml-0.5 text-[9px] leading-none" title={`Prova eseguita in subappalto presso: ${labNome}`}>
                        ({labIndex + 1})
                      </sup>
                    )}
                  </span>
                </div>
                {item.limitiSelezionati && item.limitiSelezionati.length > 0 && (
                  <div className="mt-1.5 space-y-0.5 text-[11px] pl-1 font-normal text-slate-600">
                    <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">Limiti e Note Normative:</div>
                    {item.limitiSelezionati.map(lim => (
                      <div key={lim.id} className="flex flex-wrap items-center gap-1 text-[11.5px] print:text-[10.5px]">
                        <span className="font-mono text-slate-800 font-bold bg-slate-50 px-1 border border-slate-200 rounded">{lim.valore} {lim.unitaMisura}</span>
                        <span className="text-slate-400 font-serif">→</span>
                        <span className="text-emerald-700 font-semibold">{lim.norma}</span>
                        {lim.note && <span className="text-slate-400 text-[10.5px] italic">({lim.note})</span>}
                      </div>
                    ))}
                  </div>
                )}
              </td>
              <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px] print:text-[10px] font-semibold">{info?.metodoAnalitico || 'Generale'}</td>
              <td className="py-2.5 px-3 text-center font-bold text-slate-700 text-[13px] print:text-[11.5px]">{item.quantita}</td>
              {(!isPriceHidden || item.opzionale) ? (
                <>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-500 text-[13px] print:text-[11.5px]">€{item.prezzoApplicato.toFixed(2)}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800 text-[13px] print:text-[11.5px]">€{(item.quantita * item.prezzoApplicato).toFixed(2)}</td>
                </>
              ) : (
                <td className="py-2.5 px-3 text-center text-slate-500 font-semibold text-xs"> - </td>
              )}
            </tr>
          );
        })}
        {grpPack.map((item, packIdx) => {
          const info = getPacchettoInfo(item.pacchettoId);
          const orderedPackProveIds = resolveOrderedPackageProveIds(info?.proveIds, item.proveIdsOrdinati);
          const pkgVat = multiPackSummary.hasMultiplePackages
            ? computePackageVatBreakdown(item, item.opzionale ? 0 : effectivePackDiscount)
            : null;
          return (
            <React.Fragment key={item.uniqueId || `${item.pacchettoId}-${gruppo}-${packIdx}`}>
              <tr className="hover:bg-slate-50/55">
                <td className="py-2.5 px-3 font-bold text-purple-900 text-[13.5px] print:text-[12px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canReorder && grpPack.length > 1 && (
                      <div className="inline-flex items-center gap-0.5 mr-0.5 print:hidden">
                        <button
                          type="button"
                          disabled={packIdx === 0}
                          onClick={() => handleReorderSavedQuotePacchetto(gruppo, packIdx, packIdx - 1)}
                          className="p-0.5 rounded text-purple-400 hover:text-purple-800 hover:bg-purple-100 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                          title="Sposta pacchetto su"
                        >
                          <ChevronUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={packIdx === grpPack.length - 1}
                          onClick={() => handleReorderSavedQuotePacchetto(gruppo, packIdx, packIdx + 1)}
                          className="p-0.5 rounded text-purple-400 hover:text-purple-800 hover:bg-purple-100 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                          title="Sposta pacchetto giù"
                        >
                          <ChevronDown className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                    <span>{info?.nome || 'Pacchetto Analitico'}</span>
                    {item.opzionale && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-300 text-[9.5px] font-bold uppercase">
                        Opzionale
                      </span>
                    )}
                  </div>
                  <div className="text-[10.5px] text-purple-600 font-normal mt-0.5">
                    Include {orderedPackProveIds.length} determinazioni
                  </div>
                  {orderedPackProveIds.length > 0 && (
                    <div className="mt-1 pl-1.5 border-l-2 border-purple-200 space-y-0.5 text-[11.5px] print:text-[10.5px] font-medium text-slate-600">
                      {orderedPackProveIds.map((pid, subIdx) => {
                        const pInfo = getProvaInfo(pid);
                        if (!pInfo) return null;
                        return (
                          <div key={pid} className="flex items-center justify-between gap-1 leading-tight">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="text-purple-400">•</span>
                              <span>
                                {pInfo.nome}
                                {!pInfo.accreditataAccredia && (
                                  <sup className="text-slate-700 font-black ml-0.5 text-[9px] leading-none" title="Prova NON accreditata da ACCREDIA">*</sup>
                                )}
                              </span>
                              {pInfo.metodoAnalitico && (
                                <span className="text-[10.5px] print:text-[9.5px] text-slate-500 font-mono">({pInfo.metodoAnalitico})</span>
                              )}
                            </div>
                            {canReorder && orderedPackProveIds.length > 1 && (
                              <div className="inline-flex items-center gap-0.5 shrink-0 print:hidden">
                                <button
                                  type="button"
                                  disabled={subIdx === 0}
                                  onClick={() => handleReorderSavedQuotePackSubProva(item, orderedPackProveIds, subIdx, subIdx - 1)}
                                  className="p-0.5 rounded text-slate-400 hover:text-purple-800 hover:bg-purple-100 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                  title="Sposta prova del pacchetto su"
                                >
                                  <ChevronUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={subIdx === orderedPackProveIds.length - 1}
                                  onClick={() => handleReorderSavedQuotePackSubProva(item, orderedPackProveIds, subIdx, subIdx + 1)}
                                  className="p-0.5 rounded text-slate-400 hover:text-purple-800 hover:bg-purple-100 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                  title="Sposta prova del pacchetto giù"
                                >
                                  <ChevronDown className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </td>
                <td className="py-2.5 px-3 text-slate-500 italic font-medium text-[11.5px] print:text-[10.5px]">Pacchetto Multi-Analitico</td>
                <td className="py-2.5 px-3 text-center font-bold text-slate-700 text-[13px] print:text-[11.5px]">{item.quantita}</td>
                {(!isPriceHidden || item.opzionale) ? (
                  <>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-500 text-[13px] print:text-[11.5px]">€{item.prezzoApplicato.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-purple-700 text-[13px] print:text-[11.5px]">€{(item.quantita * item.prezzoApplicato).toFixed(2)}</td>
                  </>
                ) : (
                  <td className="py-2.5 px-3 text-center text-slate-500 font-semibold text-xs"> - </td>
                )}
              </tr>
              {pkgVat && (
                <tr className="bg-purple-50/55 border-b border-purple-200/80 print:bg-purple-50/40 avoid-break">
                  <td colSpan={isPriceHidden ? 4 : 5} className="py-1.5 px-3">
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px] print:text-[10.5px]">
                      <span className="font-extrabold uppercase tracking-wider text-purple-900 flex flex-wrap items-center gap-1.5">
                        <span>Riepilogo Pacchetto{info?.nome ? ` — ${info.nome}` : ''}</span>
                        {!item.opzionale && effectivePackDiscount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[9.5px] font-bold">
                            Sconto -{effectivePackDiscount}%
                          </span>
                        )}
                      </span>
                      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 font-mono">
                        <span className="text-slate-700">
                          <span className="font-sans text-[10.5px] font-semibold text-slate-600 mr-1">Imponibile Netto:</span>
                          <strong className="font-bold text-slate-900">{formatEuroIt(pkgVat.imponibileNetto)}</strong>
                        </span>
                        <span className="text-slate-700">
                          <span className="font-sans text-[10.5px] font-semibold text-slate-600 mr-1">IVA (22%):</span>
                          <strong className="font-bold text-slate-800">{formatEuroIt(pkgVat.iva)}</strong>
                        </span>
                        <span className="text-purple-950 bg-purple-100/85 border border-purple-200 px-2 py-0.5 rounded">
                          <span className="font-sans text-[10.5px] font-extrabold uppercase mr-1">TOTALE CON IVA:</span>
                          <strong className="font-black">{formatEuroIt(pkgVat.totaleConIva)}</strong>
                        </span>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </React.Fragment>
          );
        })}
        {grpHasForfait && grpSummary ? (
          <tr className="bg-amber-50/85 border-t border-b-2 border-amber-300 print:bg-amber-50/60 avoid-break">
            <td colSpan={isPriceHidden ? 4 : 5} className="py-2 px-3">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px] print:text-[10.5px]">
                <span className="font-black uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                  <span>Totale a Forfait {gruppo === 'Generale' ? 'Generale / Altre Prove' : gruppo}</span>
                  <span className="px-1.5 py-0.5 text-[9.5px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 rounded uppercase">
                    A Forfait
                  </span>
                </span>
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 font-mono">
                  <span className="text-slate-800">
                    <span className="font-sans text-[10.5px] font-semibold text-amber-900 mr-1">Imponibile Netto:</span>
                    <strong className="font-black text-slate-950">{formatEuroIt(grpSummary.imponibileNetto)}</strong>
                  </span>
                  <span className="text-slate-700">
                    <span className="font-sans text-[10.5px] font-semibold text-amber-900 mr-1">IVA (22%):</span>
                    <strong className="font-bold text-slate-900">{formatEuroIt(grpSummary.iva)}</strong>
                  </span>
                  <span className="text-amber-950 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded">
                    <span className="font-sans text-[10.5px] font-extrabold uppercase mr-1">TOTALE CON IVA:</span>
                    <strong className="font-black">{formatEuroIt(grpSummary.totaleConIva)}</strong>
                  </span>
                </div>
              </div>
            </td>
          </tr>
        ) : !isPriceHidden && (
          <tr className="bg-slate-50/80 border-t border-b border-slate-300">
            <td colSpan={3} className="py-2 px-3 text-right text-slate-600 uppercase tracking-wider text-[11px] font-black">
              Totale parziale {gruppo === 'Generale' ? 'Generale / Altre Prove' : gruppo}:
            </td>
            <td colSpan={2} className="py-2 px-3 text-right font-mono text-slate-900 font-black text-[13px] print:text-xs">
              {grpDiscount > 0 ? (
                <div className="flex flex-col items-end gap-0.5">
                  <span className="text-[10.5px] text-slate-400 line-through font-normal">€{grpSubtotal.toFixed(2)}</span>
                  <span className="text-blue-800 text-[13px] print:text-xs font-black">
                    €{grpSubtotalScontato.toFixed(2)}{' '}
                    <span className="text-[9.5px] font-bold text-blue-600 bg-blue-50 px-1 py-0.2 rounded border border-blue-100 print:bg-transparent print:border-none print:p-0">
                      -{grpDiscount}%
                    </span>
                  </span>
                </div>
              ) : (
                <span>€{grpSubtotal.toFixed(2)}</span>
              )}
            </td>
          </tr>
        )}
        {!isPriceHidden && grpSubtotalOpzionale > 0 && (
          <tr className="bg-slate-50/45 text-slate-500 italic border-b border-slate-200">
            <td colSpan={3} className="py-1.5 px-3 text-right text-slate-400 uppercase tracking-wider text-[10px] font-bold">
              Totale opzionali {gruppo === 'Generale' ? 'Generale / Altre Prove' : gruppo}:
            </td>
            <td colSpan={2} className="py-1.5 px-3 text-right font-mono text-slate-600 font-semibold text-xs">
              €{grpSubtotalOpzionale.toFixed(2)}
            </td>
          </tr>
        )}
      </React.Fragment>
    );
  })}
      {/* TOTALE DI TUTTI I PACCHETTI PRESENTI NEL PREVENTIVO (se 2 o più pacchetti) */}
      {multiPackSummary.hasMultiplePackages && (
        <tr className="bg-purple-100/70 border-y-2 border-purple-300 print:bg-purple-50/80 avoid-break">
          <td colSpan={isPriceHidden ? 4 : 5} className="py-2.5 px-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs print:text-[11px]">
              <div className="flex flex-col gap-0.5">
                <span className="font-black uppercase tracking-wider text-purple-950">
                  Totale Pacchetti nel Preventivo ({multiPackSummary.includedPackageCount}{' '}
                  {multiPackSummary.includedPackageCount === 1 ? 'pacchetto incluso' : 'pacchetti inclusi'})
                </span>
                {multiPackSummary.optionalPackageCount > 0 && (
                  <span className="text-[10.5px] font-medium italic text-purple-800">
                    + {multiPackSummary.optionalPackageCount}{' '}
                    {multiPackSummary.optionalPackageCount === 1 ? 'pacchetto opzionale escluso' : 'pacchetti opzionali esclusi'}:{' '}
                    Imponibile Netto {formatEuroIt(multiPackSummary.totalOptional.imponibileNetto)} &bull; IVA (22%){' '}
                    {formatEuroIt(multiPackSummary.totalOptional.iva)} &bull; TOTALE CON IVA{' '}
                    {formatEuroIt(multiPackSummary.totalOptional.totaleConIva)}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono">
                <span className="text-slate-800">
                  <span className="font-sans text-[10.5px] font-bold text-purple-900 mr-1">Imponibile Netto:</span>
                  <strong className="font-black text-slate-950">{formatEuroIt(multiPackSummary.totalIncluded.imponibileNetto)}</strong>
                </span>
                <span className="text-slate-800">
                  <span className="font-sans text-[10.5px] font-bold text-purple-900 mr-1">IVA (22%):</span>
                  <strong className="font-black text-slate-950">{formatEuroIt(multiPackSummary.totalIncluded.iva)}</strong>
                </span>
                <span className="text-white bg-purple-900 px-2.5 py-1 rounded-md shadow-2xs print:bg-purple-100 print:text-purple-950 print:border print:border-purple-500">
                  <span className="font-sans text-[10.5px] font-extrabold uppercase mr-1.5">TOTALE CON IVA:</span>
                  <strong className="font-black text-[12.5px]">{formatEuroIt(multiPackSummary.totalIncluded.totaleConIva)}</strong>
                </span>
              </div>
            </div>
          </td>
        </tr>
      )}
      {/* UNICA LEGENDA UNIFICATA A FONDO TABELLA DEL PREVENTIVO */}
      {(hasAnyNonAccreditedInQuote || allExternalLabs.length > 0) && (
        <tr className="bg-slate-50/80 border-t-2 border-slate-200">
          <td colSpan={isPriceHidden ? 4 : 5} className="py-2 px-3 text-[10px] print:text-[9.5px] font-semibold text-slate-700">
            <div className="text-[9px] font-extrabold uppercase tracking-wider text-slate-800 font-mono mb-1">
              Legenda Simboli e Note
            </div>
            <div className="space-y-0.5 leading-snug">
              {hasAnyNonAccreditedInQuote && (
                <div className="flex items-start gap-1.5">
                  <sup className="font-black text-slate-900 text-[10px] shrink-0 mt-0.5">*</sup>
                  <span>
                    Le prove contrassegnate con l&apos;asterisco in apice (<sup>*</sup>) <strong>non sono accreditate</strong> da ACCREDIA.
                  </span>
                </div>
              )}
              {allExternalLabs.map((lab, labIdx) => (
                <div key={lab} className="flex items-start gap-1.5">
                  <sup className="font-black text-purple-700 text-[9.5px] shrink-0 mt-0.5">({labIdx + 1})</sup>
                  <span>
                    Prova eseguita in subappalto presso laboratorio esterno: <strong className="font-bold text-slate-900">{lab}</strong>.
                  </span>
                </div>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
};


  // Helper per ottenere informazioni collegate
  const getClienteName = (id: string) => {
    return clients.find(c => c.id === id)?.denominazione || 'Cliente sconosciuto';
  };

  const getProvaInfo = (id: string) => {
    return prove.find(p => p.id === id);
  };

  const getPacchettoInfo = (id: string) => {
    return pacchetti.find(p => p.id === id);
  };

  // Gestione Salvataggio Preventivo come Pacchetto
  const handleOpenSaveAsPackage = (prev: Preventivo) => {
    setSaveAsPackageQuote(prev);
    setNewPackageName(`Pacchetto ${prev.codice}`);
    setNewPackageDesc(`Pacchetto derivato dal preventivo ${prev.codice}`);
    
    const categoriesFromProve = Array.from(new Set(prove.map(p => p.categoriaMerceologica).filter(Boolean)));
    const defaultCat = categoriesFromProve.length > 0 ? categoriesFromProve[0] : "Oli e Grassi";
    setNewPackageCategory(defaultCat);
    setNewPackagePrice(prev.totale);
  };

  const handleConfirmSaveAsPackage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!saveAsPackageQuote) return;
    if (!newPackageName.trim()) {
      alert("Per favore, inserisci un nome per il pacchetto.");
      return;
    }

    const pIds = new Set<string>();
    saveAsPackageQuote.proveSelezionate?.forEach(item => {
      pIds.add(item.provaId);
    });
    saveAsPackageQuote.pacchettiSelezionati?.forEach(item => {
      const pack = pacchetti.find(p => p.id === item.pacchettoId);
      const orderedIds = resolveOrderedPackageProveIds(pack?.proveIds, item.proveIdsOrdinati);
      orderedIds.forEach(pid => pIds.add(pid));
    });

    const selectedPids = Array.from(pIds);
    if (selectedPids.length === 0) {
      alert("Questo preventivo non contiene analisi da poter raggruppare in un pacchetto!");
      return;
    }

    const newPack: Pacchetto = {
      id: 'pa_' + Date.now(),
      nome: newPackageName.trim(),
      descrizione: newPackageDesc.trim(),
      categoriaMerceologica: newPackageCategory,
      proveIds: selectedPids,
      prezzoScontato: parseFloat(newPackagePrice.toString()) || 0
    };

    onAddPacchetto(newPack);
    setSaveAsPackageQuote(null);
    setNewPackageName('');
    setNewPackageDesc('');
    setNewPackagePrice('');
    
    // Switch to packages tab and show them the newly created item
    setActiveTab('pacchetti');
  };

  // Inserimento o modifica del pacchetto nel sistema
  const handleSubmitPackage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!packageName.trim() || selectedPackProve.length === 0 || !packagePrice) return;

    if (editingPacchetto) {
      const updatedPack: Pacchetto = {
        ...editingPacchetto,
        nome: packageName.trim(),
        descrizione: packageDesc.trim(),
        categoriaMerceologica: packageCategory,
        proveIds: selectedPackProve,
        prezzoScontato: parseFloat(packagePrice) || 0
      };
      onUpdatePacchetto(updatedPack);
    } else {
      const newPack: Pacchetto = {
        id: 'pa_' + Date.now(),
        nome: packageName.trim(),
        descrizione: packageDesc.trim(),
        categoriaMerceologica: packageCategory,
        proveIds: selectedPackProve,
        prezzoScontato: parseFloat(packagePrice) || 0
      };
      onAddPacchetto(newPack);
    }

    // Reset Form Pacchetto
    setPackageName('');
    setPackageDesc('');
    setSelectedPackProve([]);
    setPackagePrice('');
    setEditingPacchetto(null);
    setShowAddPackage(false);
  };

  // Inserimento nuovo preventivo nel sistema
  const handleSubmitQuote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteClienteId) return;
    if (selectedQuoteProve.length === 0 && selectedQuotePacchetti.length === 0) {
      alert("Seleziona almeno una prova o un pacchetto per compilare il preventivo!");
      return;
    }

    const totalCalculated = calcolaTotalePreventivo();
    const activeGroupForfaitsMap = getActiveForfaitPerGruppoMap();
    const forfaitPerGruppoToSave = Object.keys(activeGroupForfaitsMap).length > 0 ? activeGroupForfaitsMap : undefined;
    const profObj = clients.find(c => c.id === professionistaId);
    const cliFinObj = clients.find(c => c.id === clienteFinaleId);

    let finalPrev: Preventivo;
    if (editingPreventivo) {
      const targetEditCode = (isQuoteCodiceManual && quoteCustomCodice.trim())
        ? quoteCustomCodice.trim()
        : (quoteCustomCodice.trim() || editingPreventivo.codice);

      if (preventivi.some(p => p.id !== editingPreventivo.id && p.codice.trim().toLowerCase() === targetEditCode.toLowerCase())) {
        alert(`Attenzione: il codice preventivo "${targetEditCode}" è già assegnato a un altro preventivo in archivio. Scegli un numero univoco.`);
        return;
      }

      finalPrev = {
        ...editingPreventivo,
        codice: targetEditCode,
        dataCreazione: quoteDataCreazione || editingPreventivo.dataCreazione,
        clienteId: quoteClienteId,
        professionistaId: professionistaId || undefined,
        nomeProfessionista: profObj ? profObj.denominazione : undefined,
        clienteFinaleId: clienteFinaleId || undefined,
        nomeClienteFinale: cliFinObj ? cliFinObj.denominazione : undefined,
        isPreventivoPerContoTerzi: isPreventivoPerContoTerzi || undefined,
        fatturazioneACaricoClienteFinale: fatturazioneACaricoClienteFinale || undefined,
        proveSelezionate: selectedQuoteProve,
        pacchettiSelezionati: selectedQuotePacchetti,
        totale: totalCalculated,
        scontoPercentuale: quoteDiscount || 0,
        nascondiPrezziSingoli: nascondiPrezziSingoli,
        isTotaleManualeForfait: isTotaleManualeForfait,
        totaleManualeForfait: isTotaleManualeForfait ? (Number(totaleManualeForfait) || 0) : undefined,
        forfaitPerGruppo: forfaitPerGruppoToSave,
        note: quoteNotes.trim() || undefined,
        notaQualitaPersonalizzata: quoteQualityNote.trim() || undefined,
        validitaOfferta: quoteValidita,
        oggettoOfferta: quoteOggetto,
        premessaOfferta: quotePremessa,
        modalitaCondizioni: quoteModalita,
        metodoCampionamento: quoteCampionamento,
        quantitaCampione: quoteQuantitaCampione,
        tempoConsegna: quoteTempoConsegna,
        modalitaInvioRapporto: quoteInvioRapporto,
        provaSubappaltata: quoteProvaSubappaltata,
        noteQualitaAccredia: quoteNoteQualitaAccredia,
        materialiCampionamento: quoteMaterialiCampionamento,
        noteAccettazione: quoteNoteAccettazione,
        altroCondizioni: quoteAltro,
        destinatarioFinale: quoteDestinatarioFinale,
        titoloModulo: quoteTitoloModulo,
        includePrivacy: quoteIncludePrivacy,
        privacyText: quotePrivacyText,
        includeContract: quoteIncludeContract,
        contractText: quoteContractText,
        contractModelName: quoteContractModelName,
        contractModelCode: quoteContractModelCode,
        nomeModulo: quoteNomeModulo
      };
    } else if (isCreatingRevision && revisionOriginalQuote) {
      const baseCodice = revisionOriginalQuote.codiceOrigine || revisionOriginalQuote.codice.replace(/\s+(Rev\.|R\.)\s*\d+/i, '').trim();
      const match = customRevisionCode.match(/Rev\.\s*(\d+)/i);
      const revNum = match ? parseInt(match[1], 10) : (revisionOriginalQuote.revisione || 0) + 1;
      const formattedRevCodice = customRevisionCode.trim() || `${baseCodice} Rev. ${String(revNum).padStart(2, '0')}`;

      finalPrev = {
        id: 'pr_' + Date.now(),
        codice: formattedRevCodice,
        clienteId: quoteClienteId,
        professionistaId: professionistaId || undefined,
        nomeProfessionista: profObj ? profObj.denominazione : undefined,
        clienteFinaleId: clienteFinaleId || undefined,
        nomeClienteFinale: cliFinObj ? cliFinObj.denominazione : undefined,
        isPreventivoPerContoTerzi: isPreventivoPerContoTerzi || undefined,
        fatturazioneACaricoClienteFinale: fatturazioneACaricoClienteFinale || undefined,
        dataCreazione: quoteDataCreazione || new Date().toISOString().split('T')[0],
        stato: 'In Approvazione',
        proveSelezionate: selectedQuoteProve,
        pacchettiSelezionati: selectedQuotePacchetti,
        totale: totalCalculated,
        scontoPercentuale: quoteDiscount || 0,
        nascondiPrezziSingoli: nascondiPrezziSingoli,
        isTotaleManualeForfait: isTotaleManualeForfait,
        totaleManualeForfait: isTotaleManualeForfait ? (Number(totaleManualeForfait) || 0) : undefined,
        forfaitPerGruppo: forfaitPerGruppoToSave,
        note: quoteNotes.trim() || undefined,
        notaQualitaPersonalizzata: quoteQualityNote.trim() || undefined,
        validitaOfferta: quoteValidita,
        oggettoOfferta: quoteOggetto,
        premessaOfferta: quotePremessa,
        modalitaCondizioni: quoteModalita,
        metodoCampionamento: quoteCampionamento,
        quantitaCampione: quoteQuantitaCampione,
        tempoConsegna: quoteTempoConsegna,
        modalitaInvioRapporto: quoteInvioRapporto,
        provaSubappaltata: quoteProvaSubappaltata,
        noteQualitaAccredia: quoteNoteQualitaAccredia,
        materialiCampionamento: quoteMaterialiCampionamento,
        noteAccettazione: quoteNoteAccettazione,
        altroCondizioni: quoteAltro,
        destinatarioFinale: quoteDestinatarioFinale,
        titoloModulo: quoteTitoloModulo,
        includePrivacy: quoteIncludePrivacy,
        privacyText: quotePrivacyText,
        includeContract: quoteIncludeContract,
        contractText: quoteContractText,
        contractModelName: quoteContractModelName,
        contractModelCode: quoteContractModelCode,
        nomeModulo: quoteNomeModulo,
        // Dati Revisione / Integrazione
        isRevisione: true,
        revisione: revNum,
        codiceOrigine: baseCodice,
        preventivoOrigineId: revisionOriginalQuote.id
      };
    } else {
      const counterInfo = getQuoteCounterInfo(quoteAnnoNumerazione);
      const formattedCodice = (isQuoteCodiceManual && quoteCustomCodice.trim())
        ? quoteCustomCodice.trim()
        : counterInfo.suggestedCode;

      if (preventivi.some(p => p.codice.trim().toLowerCase() === formattedCodice.toLowerCase())) {
        alert(`Attenzione: il codice preventivo "${formattedCodice}" è già presente in archivio. Scegli un numero univoco o clicca su "Ricalcola Automatico".`);
        return;
      }

      finalPrev = {
        id: 'pr_' + Date.now(),
        codice: formattedCodice,
        clienteId: quoteClienteId,
        professionistaId: professionistaId || undefined,
        nomeProfessionista: profObj ? profObj.denominazione : undefined,
        clienteFinaleId: clienteFinaleId || undefined,
        nomeClienteFinale: cliFinObj ? cliFinObj.denominazione : undefined,
        isPreventivoPerContoTerzi: isPreventivoPerContoTerzi || undefined,
        fatturazioneACaricoClienteFinale: fatturazioneACaricoClienteFinale || undefined,
        dataCreazione: quoteDataCreazione || new Date().toISOString().split('T')[0],
        stato: 'In Approvazione',
        proveSelezionate: selectedQuoteProve,
        pacchettiSelezionati: selectedQuotePacchetti,
        totale: totalCalculated,
        scontoPercentuale: quoteDiscount || 0,
        nascondiPrezziSingoli: nascondiPrezziSingoli,
        isTotaleManualeForfait: isTotaleManualeForfait,
        totaleManualeForfait: isTotaleManualeForfait ? (Number(totaleManualeForfait) || 0) : undefined,
        forfaitPerGruppo: forfaitPerGruppoToSave,
        note: quoteNotes.trim() || undefined,
        notaQualitaPersonalizzata: quoteQualityNote.trim() || undefined,
        validitaOfferta: quoteValidita,
        oggettoOfferta: quoteOggetto,
        premessaOfferta: quotePremessa,
        modalitaCondizioni: quoteModalita,
        metodoCampionamento: quoteCampionamento,
        quantitaCampione: quoteQuantitaCampione,
        tempoConsegna: quoteTempoConsegna,
        modalitaInvioRapporto: quoteInvioRapporto,
        provaSubappaltata: quoteProvaSubappaltata,
        noteQualitaAccredia: quoteNoteQualitaAccredia,
        materialiCampionamento: quoteMaterialiCampionamento,
        noteAccettazione: quoteNoteAccettazione,
        altroCondizioni: quoteAltro,
        destinatarioFinale: quoteDestinatarioFinale,
        titoloModulo: quoteTitoloModulo,
        includePrivacy: quoteIncludePrivacy,
        privacyText: quotePrivacyText,
        includeContract: quoteIncludeContract,
        contractText: quoteContractText,
        contractModelName: quoteContractModelName,
        contractModelCode: quoteContractModelCode,
        nomeModulo: quoteNomeModulo
      };
    }

    onAddPreventivo(finalPrev);
    clearQuoteDraftStorage();

    // Reset Form Preventivo
    setQuoteClienteId(clients[0]?.id || '');
    setProfessionistaId('');
    setProfessionistaSearchText('');
    setIsProfessionistaDropdownOpen(false);
    setClienteFinaleId('');
    setClienteFinaleSearchText('');
    setIsClienteFinaleDropdownOpen(false);
    setIsPreventivoPerContoTerzi(false);
    setFatturazioneACaricoClienteFinale(false);
    const defC = clients.find(c => c.id === (clients[0]?.id || ''));
    setClientSearchText(defC ? defC.denominazione : '');
    setIsClientDropdownOpen(false);
    setQuoteNotes('');
    setQuoteQualityNote('');
    setQuoteDiscount(0);
    setNascondiPrezziSingoli(false);
    setIsTotaleManualeForfait(false);
    setTotaleManualeForfait('');
    setForfaitPerGruppo({});
    setQuoteCategoryFilter('Tutte');
    setSelectedQuoteProve([]);
    setSelectedQuotePacchetti([]);
    setQuoteValidita(defaultQuoteValidita);
    setQuoteOggetto(defaultQuoteOggetto);
    setQuotePremessa(defaultQuotePremessa);
    setQuoteModalita(defaultQuoteModalita);
    setQuoteCampionamento(defaultQuoteCampionamento);
    setQuoteQuantitaCampione(defaultQuoteQuantitaCampione);
    setQuoteTempoConsegna(defaultQuoteTempoConsegna);
    setQuoteInvioRapporto(defaultQuoteInvioRapporto);
    setQuoteProvaSubappaltata(defaultQuoteProvaSubappaltata);
    setQuoteNoteQualitaAccredia(defaultQuoteNoteQualitaAccredia);
    setQuoteMaterialiCampionamento(defaultQuoteMaterialiCampionamento);
    setQuoteNoteAccettazione(defaultQuoteNoteAccettazione);
    setQuoteAltro(defaultQuoteAltro);
    setQuoteDestinatarioFinale('');
    setDestinatarioSearchText('');
    setQuoteTitoloModulo(defaultTitoloModulo);
    setQuoteIncludePrivacy(defaultIncludePrivacy);
    setQuotePrivacyText(defaultPrivacyText);
    setQuoteIncludeContract(defaultIncludeContract);
    setQuoteContractText(defaultContractText);
    setQuoteContractModelName(defaultContractModelName);
    setQuoteContractModelCode(defaultContractModelCode);
    setQuoteNomeModulo(defaultNomeModulo);
    setEditingPreventivo(null);
    setIsCreatingRevision(false);
    setRevisionOriginalQuote(null);
    setCustomRevisionCode('');
    setShowAddQuote(false);
  };

  // Gestione prove selezionate nel Costruttore di Preventivi
  const handleAddProvaToQuote = (provaId: string) => {
    const pInfo = getProvaInfo(provaId);
    const defaultPrice = pInfo?.prezzoListino || 0;
    const giaIncluso = selectedQuoteProve.find(p => p.provaId === provaId && p.gruppo === activeGruppoName);
    if (giaIncluso) {
      setSelectedQuoteProve(selectedQuoteProve.map(p =>
        p.uniqueId === giaIncluso.uniqueId ? { ...p, quantita: p.quantita + 1 } : p
      ));
    } else {
      setSelectedQuoteProve([...selectedQuoteProve, { 
        provaId, 
        quantita: 1, 
        prezzoApplicato: defaultPrice, 
        uniqueId: Math.random().toString(36).substring(2, 9), 
        gruppo: activeGruppoName,
        eseguitaAllEsterno: pInfo?.eseguitaAllEsterno || false,
        laboratorioEsternoNome: pInfo?.laboratorioEsternoNome || '',
        costoEsterno: pInfo?.costoEsterno || 0
      }]);
    }
  };

  const handleUpdateProvaSubappalto = (uniqueId: string, isEsterno: boolean, labNome?: string) => {
    setSelectedQuoteProve(selectedQuoteProve.map(p => {
      if (p.uniqueId === uniqueId) {
        return {
          ...p,
          eseguitaAllEsterno: isEsterno,
          laboratorioEsternoNome: isEsterno ? (labNome !== undefined ? labNome : (p.laboratorioEsternoNome || '')) : ''
        };
      }
      return p;
    }));
  };

  const handleRemoveProvaFromQuote = (uniqueId: string) => {
    setSelectedQuoteProve(selectedQuoteProve.filter(p => p.uniqueId !== uniqueId));
  };

  const handleUpdateProvaQty = (uniqueId: string, qty: number) => {
    if (qty < 1) return;
    setSelectedQuoteProve(selectedQuoteProve.map(p =>
      p.uniqueId === uniqueId ? { ...p, quantita: qty } : p
    ));
  };

  const handleUpdateProvaPrice = (uniqueId: string, prezzo: number) => {
    setSelectedQuoteProve(selectedQuoteProve.map(p =>
      p.uniqueId === uniqueId ? { ...p, prezzoApplicato: prezzo } : p
    ));
  };

  // Gestione limiti per le prove nel preventivo
  const handleAddLimiteToProva = (uniqueId: string, predefinito?: LimiteRiferimento) => {
    setSelectedQuoteProve(selectedQuoteProve.map(p => {
      if (p.uniqueId === uniqueId) {
        const limiti = p.limitiSelezionati ? [...p.limitiSelezionati] : [];
        const newLim: LimiteRiferimento = predefinito 
          ? { ...predefinito, id: 'lim_' + Date.now() + '_' + Math.random().toString(36).substring(2,6) }
          : {
              id: 'lim_' + Date.now() + '_' + Math.random().toString(36).substring(2,6),
              valore: '',
              unitaMisura: 'mg/kg',
              norma: '',
              note: ''
            };
        return { ...p, limitiSelezionati: [...limiti, newLim] };
      }
      return p;
    }));
  };

  const handleUpdateLimiteOfProva = (uniqueId: string, limiteId: string, fields: Partial<LimiteRiferimento>) => {
    setSelectedQuoteProve(selectedQuoteProve.map(p => {
      if (p.uniqueId === uniqueId) {
        const limiti = (p.limitiSelezionati || []).map(l => {
          if (l.id === limiteId) {
            return { ...l, ...fields };
          }
          return l;
        });
        return { ...p, limitiSelezionati: limiti };
      }
      return p;
    }));
  };

  const handleRemoveLimiteFromProva = (uniqueId: string, limiteId: string) => {
    setSelectedQuoteProve(selectedQuoteProve.map(p => {
      if (p.uniqueId === uniqueId) {
        const limiti = (p.limitiSelezionati || []).filter(l => l.id !== limiteId);
        return { ...p, limitiSelezionati: limiti };
      }
      return p;
    }));
  };

  // Gestione pacchetti selezionati nel Costruttore di Preventivi
  const handleAddPacchettoToQuote = (pacchettoId: string) => {
    const defaultPrice = getPacchettoInfo(pacchettoId)?.prezzoScontato || 0;
    const giaIncluso = selectedQuotePacchetti.find(p => p.pacchettoId === pacchettoId && p.gruppo === activeGruppoName);
    if (giaIncluso) {
      setSelectedQuotePacchetti(selectedQuotePacchetti.map(p =>
        p.uniqueId === giaIncluso.uniqueId ? { ...p, quantita: p.quantita + 1 } : p
      ));
    } else {
      setSelectedQuotePacchetti([...selectedQuotePacchetti, { pacchettoId, quantita: 1, prezzoApplicato: defaultPrice, uniqueId: Math.random().toString(36).substring(2, 9), gruppo: activeGruppoName }]);
    }
  };

  const handleRemovePacchettoFromQuote = (uniqueId: string) => {
    setSelectedQuotePacchetti(selectedQuotePacchetti.filter(p => p.uniqueId !== uniqueId));
  };

  const handleUpdatePacchettoQty = (uniqueId: string, qty: number) => {
    if (qty < 1) return;
    setSelectedQuotePacchetti(selectedQuotePacchetti.map(p =>
      p.uniqueId === uniqueId ? { ...p, quantita: qty } : p
    ));
  };

  const handleUpdateProvaCostoEsterno = (uniqueId: string, costo: number) => {
    setSelectedQuoteProve(selectedQuoteProve.map(p =>
      p.uniqueId === uniqueId ? { ...p, costoEsterno: Math.max(0, costo) } : p
    ));
  };

  // Scompone un pacchetto nel carrello nelle sue singole prove riproporzionando i prezzi al prezzo scontato del pacchetto
  const handleExplodePacchettoInCart = (uniqueId: string) => {
    const packItem = selectedQuotePacchetti.find(p => p.uniqueId === uniqueId);
    if (!packItem) return;
    const packInfo = getPacchettoInfo(packItem.pacchettoId);
    const orderedPackProve = resolveOrderedPackageProveIds(packInfo?.proveIds, packItem.proveIdsOrdinati);
    if (!packInfo || orderedPackProve.length === 0) return;

    const totalListino = orderedPackProve.reduce((sum, pid) => sum + (getProvaInfo(pid)?.prezzoListino || 0), 0);
    const ratio = totalListino > 0 ? packItem.prezzoApplicato / totalListino : 1;

    let accumulated = 0;
    const explodedProve = orderedPackProve.map((pid, idx) => {
      const pInfo = getProvaInfo(pid);
      const baseListino = pInfo?.prezzoListino || 0;
      let unitPrice = Number((baseListino * ratio).toFixed(2));
      if (idx === orderedPackProve.length - 1 && totalListino > 0) {
        unitPrice = Number(Math.max(0, packItem.prezzoApplicato - accumulated).toFixed(2));
      } else {
        accumulated += unitPrice;
      }
      return {
        provaId: pid,
        quantita: packItem.quantita,
        prezzoApplicato: unitPrice,
        opzionale: packItem.opzionale,
        gruppo: packItem.gruppo || packInfo.categoriaMerceologica || activeGruppoName,
        uniqueId: Math.random().toString(36).substring(2, 9) + '_' + idx,
        eseguitaAllEsterno: pInfo?.eseguitaAllEsterno || false,
        laboratorioEsternoNome: pInfo?.laboratorioEsternoNome || '',
        costoEsterno: pInfo?.costoEsterno || 0
      };
    });

    setSelectedQuotePacchetti(selectedQuotePacchetti.filter(p => p.uniqueId !== uniqueId));
    setSelectedQuoteProve([...selectedQuoteProve, ...explodedProve]);
  };

  // Avvia un nuovo preventivo precaricando subito il pacchetto scelto
  const handleUsePackageInNewQuote = (pack: Pacchetto) => {
    handleStartNewQuote();
    setActiveTab('preventivi');
    setSelectedQuotePacchetti([{
      pacchettoId: pack.id,
      quantita: 1,
      prezzoApplicato: pack.prezzoScontato,
      uniqueId: Math.random().toString(36).substring(2, 9),
      gruppo: pack.categoriaMerceologica || ''
    }]);
  };

  // Applica un profilo rapido di Modalità e Condizioni per tipologia di committente
  const handleApplyConditionsPreset = (
    presetType: 'azienda_standard' | 'ente_pubblico' | 'privato_consegna' | 'studio_tecnico',
    alsoSaveAsDefault = false
  ) => {
    let validita = '90 Giorni';
    let modalita: string[] = ['Pagamento: Bonifico bancario 30 gg. D.F.F.M.'];
    let consegna = 'Entro 7-10 giorni lavorativi a decorrere dalla data di ricevimento dei campioni.';
    let invio = 'Invio del Rapporto di Prova in formato PDF firmato digitalmente a mezzo e-mail ordinaria o PEC.';
    let label = 'Azienda Standard (30gg DFFM)';

    if (presetType === 'ente_pubblico') {
      validita = '120 Giorni';
      modalita = ['Pagamento: Bonifico bancario a 30 gg. D.F. previa emissione di Fattura Elettronica PA (Scissione dei pagamenti / Split Payment ex art. 17-ter DPR 633/72).'];
      consegna = 'Entro 15 giorni lavorativi dalla data ufficiale di accettazione del campione.';
      invio = 'Invio del Rapporto di Prova in formato PDF firmato digitalmente a mezzo e-mail ordinaria o PEC.';
      label = 'Ente Pubblico / PA (Split Payment)';
    } else if (presetType === 'privato_consegna') {
      validita = '30 Giorni';
      modalita = ['Pagamento: Rimessa diretta a presentazione fattura.'];
      consegna = 'Entro 7-10 giorni lavorativi a decorrere dalla data di ricevimento dei campioni.';
      invio = 'Invio del Rapporto di Prova in formato PDF firmato digitalmente a mezzo e-mail ordinaria o PEC.';
      label = 'Privato / Pagamento alla Consegna';
    } else if (presetType === 'studio_tecnico') {
      validita = '60 Giorni';
      modalita = ['Pagamento: Rimessa diretta a 30 giorni data fattura fine mese.'];
      consegna = 'Entro 7-10 giorni lavorativi a decorrere dalla data di ricevimento dei campioni.';
      invio = 'Invio del Rapporto di Prova in formato PDF firmato digitalmente a mezzo e-mail ordinaria o PEC.';
      label = 'Studio Tecnico / Professionista';
    }

    const nextValiditaOpts = opzioniValidita.includes(validita) ? opzioniValidita : [...opzioniValidita, validita];
    const nextModalitaOpts = [...opzioniModalita];
    modalita.forEach(m => { if (!nextModalitaOpts.includes(m)) nextModalitaOpts.push(m); });
    const nextConsegnaOpts = opzioniTempoConsegna.includes(consegna) ? opzioniTempoConsegna : [...opzioniTempoConsegna, consegna];
    const nextInvioOpts = opzioniInvioRapporto.includes(invio) ? opzioniInvioRapporto : [...opzioniInvioRapporto, invio];

    setOpzioniValidita(nextValiditaOpts);
    setOpzioniModalita(nextModalitaOpts);
    setOpzioniTempoConsegna(nextConsegnaOpts);
    setOpzioniInvioRapporto(nextInvioOpts);

    persistClauseSettingImmediate('lab_opzioni_validita', JSON.stringify(nextValiditaOpts));
    persistClauseSettingImmediate('lab_opzioni_modalita', JSON.stringify(nextModalitaOpts));
    persistClauseSettingImmediate('lab_opzioni_tempo_consegna', JSON.stringify(nextConsegnaOpts));
    persistClauseSettingImmediate('lab_opzioni_invio_rapporto', JSON.stringify(nextInvioOpts));

    setQuoteValidita(validita);
    setQuoteModalita(modalita);
    setQuoteTempoConsegna(consegna);
    setQuoteInvioRapporto(invio);

    if (alsoSaveAsDefault) {
      setDefaultQuoteValidita(validita);
      setDefaultQuoteModalita(modalita);
      setDefaultQuoteTempoConsegna(consegna);
      setDefaultQuoteInvioRapporto(invio);
      persistClauseSettingImmediate('lab_default_quote_validita', validita);
      persistClauseSettingImmediate('lab_default_quote_modalita_arr', JSON.stringify(modalita));
      persistClauseSettingImmediate('lab_default_quote_tempo_consegna', consegna);
      persistClauseSettingImmediate('lab_default_quote_invio_rapporto', invio);
    }

    setPresetFeedbackMsg(`Profilo "${label}" applicato!`);
    setTimeout(() => setPresetFeedbackMsg(null), 3000);
  };

  // Modifica di stato per i preventivi con Tracciabilità Auditing
  const handleToggleState = (quoteId: string, currentStatus: string) => {
    setTracingQuoteStatusId(quoteId);
    setTracingSelectedStatus(currentStatus as any);
    setTracingPassword('');
    setTracingError(null);
    const foundQuote = preventivi.find(q => q.id === quoteId);
    
    const knownOperators = operators && operators.length > 0 
      ? operators.map(op => op.nome) 
      : ['Dott. Chim. F. Lupo', 'Dott.ssa S. Bianchi', 'Dott. R. Vitale'];
    const defaultOperator = operators && operators.length > 0
      ? operators[0].nome
      : 'Dott. Chim. F. Lupo';

    if (foundQuote && foundQuote.statoHistory && foundQuote.statoHistory.length > 0) {
      // Proponi l'ultimo operatore usato o quello di default
      const lastOp = foundQuote.statoHistory[foundQuote.statoHistory.length - 1].operatore;
      if (knownOperators.includes(lastOp)) {
        setTracingOperator(lastOp);
        setTracingCustomOperator('');
      } else {
        setTracingOperator('Altro');
        setTracingCustomOperator(lastOp);
      }
    } else {
      setTracingOperator(defaultOperator);
      setTracingCustomOperator('');
    }
  };

  const handleConfirmStatusChange = () => {
    if (!tracingQuoteStatusId) return;
    const foundQuote = preventivi.find(q => q.id === tracingQuoteStatusId);
    if (!foundQuote) return;

    // Controllo Password dell'operatore per validare il cambio stato (Richiesta Utente)
    if (!verifyOperatorPassword(tracingOperator, tracingPassword, operators)) {
      setTracingError(`La password di firma inserita per l'operatore ${tracingOperator} non è corretta.`);
      return;
    }

    const op = tracingOperator === 'Altro' ? (tracingCustomOperator.trim() || 'Operatore Generico') : tracingOperator;
    const now = new Date();
    const formattedDate = now.toLocaleString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    const newLog = {
      statoPrecedente: foundQuote.stato,
      statoNuovo: tracingSelectedStatus,
      dataOra: formattedDate,
      operatore: op
    };

    const history = foundQuote.statoHistory ? [...foundQuote.statoHistory, newLog] : [newLog];

    const updated: Preventivo = {
      ...foundQuote,
      stato: tracingSelectedStatus,
      statoHistory: history
    };

    onAddPreventivo(updated);
    setTracingQuoteStatusId(null);
    setTracingCustomOperator('');
    setTracingPassword('');
    setTracingError(null);
  };

  // Esportazione dei dati della prova in formato testuale CSV
  const handleExportCSV = (prev: Preventivo) => {
    const cliente = getClienteName(prev.clienteId);
    
    // Colonne intestazione
    const headers = [
      'Codice Preventivo',
      'Cliente',
      'Data Emissione',
      'Tipologia',
      'Nome della Prova / Pacchetto',
      'Metodo / Dettagli',
      'Tempo Esecuzione (Giorni)',
      'Quantita',
      'Prezzo Unitario (€)',
      'Prezzo Totale (€)'
    ];

    const rows: string[][] = [];

    const isPriceHidden = prev.nascondiPrezziSingoli && (prev.proveSelezionate.length + prev.pacchettiSelezionati.length) > 1;

    // 1. Processa le singole prove selezionate
    prev.proveSelezionate.forEach(item => {
      const pInfo = getProvaInfo(item.provaId);
      rows.push([
        prev.codice,
        cliente,
        prev.dataCreazione,
        'Prova Singola',
        pInfo?.nome ? (pInfo.accreditataAccredia ? pInfo.nome : `${pInfo.nome} (*)`) : 'n/d',
        pInfo?.metodoAnalitico || 'n/d',
        pInfo?.tempoEsecuzioneGiorni?.toString() || 'n/d',
        item.quantita.toString(),
        isPriceHidden ? ' - ' : item.prezzoApplicato.toFixed(2),
        isPriceHidden ? ' - ' : (item.quantita * item.prezzoApplicato).toFixed(2)
      ]);
    });

    // 2. Processa i pacchetti aggiunti
    const csvPackDiscount = prev.isTotaleManualeForfait ? 0 : (prev.scontoPercentuale || 0);
    const csvMultiPackSummary = computeMultiPackageTotals(prev.pacchettiSelezionati, csvPackDiscount);

    prev.pacchettiSelezionati.forEach(item => {
      const packInfo = getPacchettoInfo(item.pacchettoId);
      rows.push([
        prev.codice,
        cliente,
        prev.dataCreazione,
        item.opzionale ? 'Pacchetto (Opzionale)' : 'Pacchetto',
        packInfo?.nome || 'n/d',
        packInfo?.descrizione || 'n/d',
        'Varia',
        item.quantita.toString(),
        isPriceHidden ? ' - ' : item.prezzoApplicato.toFixed(2),
        isPriceHidden ? ' - ' : (item.quantita * item.prezzoApplicato).toFixed(2)
      ]);
      
      // Sotto-voci: elenca anche le singole prove del pacchetto per trasparenza (rispettando l'ordine personalizzato)
      resolveOrderedPackageProveIds(packInfo?.proveIds, item.proveIdsOrdinati).forEach(pId => {
        const pInfo = getProvaInfo(pId);
        rows.push([
          prev.codice,
          cliente,
          prev.dataCreazione,
          `  └─ Prova inclusa in ${packInfo.nome}`,
          pInfo?.nome ? (pInfo.accreditataAccredia ? pInfo.nome : `${pInfo.nome} (*)`) : 'n/d',
          pInfo?.metodoAnalitico || 'n/d',
          pInfo?.tempoEsecuzioneGiorni?.toString() || 'n/d',
          item.quantita.toString(),
          '0.00',
          '0.00'
        ]);
      });

      if (csvMultiPackSummary.hasMultiplePackages) {
        const pkgVat = computePackageVatBreakdown(item, item.opzionale ? 0 : csvPackDiscount);
        rows.push([
          prev.codice,
          cliente,
          prev.dataCreazione,
          `  └─ Riepilogo Fiscale Pacchetto`,
          packInfo?.nome || 'Pacchetto',
          `Imponibile Netto: ${pkgVat.imponibileNetto.toFixed(2)} | IVA (22%): ${pkgVat.iva.toFixed(2)} | TOTALE CON IVA: ${pkgVat.totaleConIva.toFixed(2)}`,
          '',
          '',
          pkgVat.iva.toFixed(2),
          pkgVat.totaleConIva.toFixed(2)
        ]);
      }
    });

    if (csvMultiPackSummary.hasMultiplePackages) {
      rows.push([]);
      rows.push([
        `TOTALE PACCHETTI (${csvMultiPackSummary.includedPackageCount}) - IMPONIBILE NETTO`,
        '', '', '', '', '', '', '', '',
        csvMultiPackSummary.totalIncluded.imponibileNetto.toFixed(2)
      ]);
      rows.push([
        `TOTALE PACCHETTI (${csvMultiPackSummary.includedPackageCount}) - IVA (22%)`,
        '', '', '', '', '', '', '', '',
        csvMultiPackSummary.totalIncluded.iva.toFixed(2)
      ]);
      rows.push([
        `TOTALE PACCHETTI (${csvMultiPackSummary.includedPackageCount}) - TOTALE CON IVA`,
        '', '', '', '', '', '', '', '',
        csvMultiPackSummary.totalIncluded.totaleConIva.toFixed(2)
      ]);
    }

    const csvGroups = groupQuoteItemsByCategory(
      prev.proveSelezionate || [],
      prev.pacchettiSelezionati || [],
      (p) => getProvaInfo(p.provaId)?.categoriaMerceologica,
      (pk) => getPacchettoInfo(pk.pacchettoId)?.categoriaMerceologica
    );
    const csvCatSummary = computeQuoteCategoryTotals({
      groups: csvGroups,
      discountPercent: prev.scontoPercentuale || 0,
      isTotaleManualeForfait: Boolean(prev.isTotaleManualeForfait),
      totaleManualeForfait: prev.totaleManualeForfait,
      forfaitPerGruppo: prev.forfaitPerGruppo || {},
    });

    if (csvCatSummary.hasAnyGroupForfait) {
      rows.push([]);
      csvGroups.forEach((grp) => {
        const gs = csvCatSummary.perGroup[grp.key];
        if (!gs?.hasForfait) return;
        rows.push([
          `FORFAIT CATEGORIA / MATRICE: ${grp.key}`,
          '', '', '', '',
          `Imponibile Netto: ${gs.imponibileNetto.toFixed(2)} | IVA (22%): ${gs.iva.toFixed(2)} | TOTALE CON IVA: ${gs.totaleConIva.toFixed(2)}`,
          '', '',
          gs.iva.toFixed(2),
          gs.imponibileNetto.toFixed(2)
        ]);
      });
    }

    // Riga per il totale
    rows.push([]);
    if (csvCatSummary.scontoTotaleApplicato > 0 && prev.scontoPercentuale && prev.scontoPercentuale > 0) {
      const imponibileLordoCsv = prev.totale + csvCatSummary.scontoTotaleApplicato;
      rows.push([
        'IMPONIBILE LORDO',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        imponibileLordoCsv.toFixed(2)
      ]);
      rows.push([
        `SCONTO APPLICATO (${prev.scontoPercentuale}%)`,
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        `-${csvCatSummary.scontoTotaleApplicato.toFixed(2)}`
      ]);
    }
    const csvQuoteVat = computeVatBreakdownFromGross(prev.totale, 0);
    rows.push([
      'IMPONIBILE NETTO PREVENTIVATO',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      csvQuoteVat.imponibileNetto.toFixed(2)
    ]);
    rows.push([
      'IVA (22%)',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      csvQuoteVat.iva.toFixed(2)
    ]);
    rows.push([
      'TOTALE CON IVA',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      csvQuoteVat.totaleConIva.toFixed(2)
    ]);

    if (prev.note) {
      rows.push([]);
      rows.push(['Note del Preventivo:', prev.note]);
    }

    // Costruzione CSV con codifica UTF-8 BOM per visualizzazione corretta in MS Excel
    const csvContent = [
      headers.map(h => `"${h.replace(/"/g, '""')}"`).join(';'),
      ...rows.map(row => row.map(cell => `"${(cell || '').replace(/"/g, '""')}"`).join(';'))
    ].join('\r\n');

    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${prev.codice}_esportazione.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (printOnlyId) {
    const prev = resolvedPrintPrev || preventivi.find(p => p.id === printOnlyId);

    if (!prev) {
      return (
        <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-6 font-sans">
          <div className="bg-slate-800 p-8 rounded-2xl border border-slate-700 max-w-md w-full text-center shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto mb-4 text-emerald-400">
              <Printer className="h-6 w-6" />
            </div>
            <h3 className="text-base font-extrabold mb-2">Caricamento Stampa Preventivo...</h3>
            <p className="text-xs text-slate-400 mb-6 leading-relaxed">
              Stiamo preparando i dati del preventivo <span className="font-mono text-emerald-400">{printOnlyId}</span>. Se la visualizzazione non si apre automaticamente, torna all'archivio e seleziona nuovamente l'anteprima.
            </p>
            <div className="flex justify-center gap-3">
              <a
                href={window.location.origin + window.location.pathname}
                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold rounded-xl transition inline-block"
              >
                Torna all'Archivio
              </a>
            </div>
          </div>
        </div>
      );
    }

    let client = clients.find(c => c.id === prev?.clienteId);
    if (!client && typeof window !== 'undefined') {
      try {
        const savedClient = localStorage.getItem('lab_print_client_preview');
        if (savedClient) {
          const parsed = JSON.parse(savedClient);
          if (parsed.id === prev?.clienteId) client = parsed;
        }
      } catch (e) {}
    }
    if (!client && typeof window !== 'undefined') {
      try {
        const savedClients = JSON.parse(localStorage.getItem('lab_clients') || '[]');
        client = savedClients.find((c: any) => c.id === prev?.clienteId);
      } catch (e) {}
    }

    if (prev) {
      const isPriceHidden = prev.nascondiPrezziSingoli && (prev.proveSelezionate.length + prev.pacchettiSelezionati.length) > 1;
      
      const subtotal = prev.proveSelezionate.filter(p => !p.opzionale).reduce((sum, item) => sum + (item.quantita * item.prezzoApplicato), 0) +
        prev.pacchettiSelezionati.filter(p => !p.opzionale).reduce((sum, item) => sum + (item.quantita * item.prezzoApplicato), 0);
      const optionalTotal = prev.proveSelezionate.filter(p => p.opzionale).reduce((sum, item) => sum + (item.quantita * item.prezzoApplicato), 0) +
        prev.pacchettiSelezionati.filter(p => p.opzionale).reduce((sum, item) => sum + (item.quantita * item.prezzoApplicato), 0);
      
      const discountAmount = prev.scontoPercentuale ? (subtotal * prev.scontoPercentuale) / 100 : 0;
      const standaloneVat = computeVatBreakdownFromGross(prev.totale, 0);
      const taxableAmount = standaloneVat.imponibileNetto;
      const vatAmount = standaloneVat.iva;
      const totalWithVat = standaloneVat.totaleConIva;

      const hasAccredia = prev.proveSelezionate.some(item => getProvaInfo(item.provaId)?.accreditataAccredia) ||
        prev.pacchettiSelezionati.some(item => getPacchettoInfo(item.pacchettoId)?.proveIds.some(pid => getProvaInfo(pid)?.accreditataAccredia));

      const isEmessoView = prev.stato !== 'In Approvazione';
      const dispTitolo = isEmessoView ? (prev.titoloModulo || defaultTitoloModulo) : defaultTitoloModulo;
      const dispNomeModulo = isEmessoView ? (prev.nomeModulo || defaultNomeModulo) : defaultNomeModulo;
      const dispContractName = isEmessoView ? (prev.contractModelName || defaultContractModelName) : defaultContractModelName;
      const dispContractCode = isEmessoView ? (prev.contractModelCode || defaultContractModelCode) : defaultContractModelCode;

      return (
        <div className="min-h-screen bg-slate-900 flex flex-col print:bg-white print:block">
          {/* Top minimal bar (non-printable) */}
          <div className="bg-slate-950 px-6 py-4 flex justify-between items-center text-white shrink-0 print:hidden shadow-lg border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Printer className="h-5 w-5 text-emerald-400 font-bold" />
              <div>
                <h3 className="font-extrabold text-xs tracking-wider uppercase text-slate-200">Lupo 2.0 — Stampa Preventivo Ufficiale</h3>
                <p className="text-[10px] text-slate-400 font-mono">
                  Preventivo {prev.codice} — {client?.denominazione || 'Cliente'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => executePrintSheet('lims-preventivo-standalone-sheet', `Preventivo_${prev.codice || 'ufficiale'}`, () => {
                  window.close();
                })}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-extrabold text-xs rounded-xl shadow-md border border-emerald-600 flex items-center gap-2 transition cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Lancia Stampa / PDF
              </button>
              <button
                onClick={() => {
                  window.close();
                  // Fallback in case window.close() is blocked by browser policy
                  setTimeout(() => {
                    window.location.href = window.location.origin + window.location.pathname;
                  }, 100);
                }}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-300 font-extrabold text-xs rounded-xl shadow-md border border-slate-700 flex items-center gap-2 transition cursor-pointer"
              >
                Chiudi e Torna all&apos;App
              </button>
            </div>
          </div>

          {/* Fully visible print preview sheet on-screen */}
          <div className="flex-1 bg-slate-900/40 p-6 md:p-12 overflow-y-auto print:p-0 print:bg-white flex justify-center">
            <div 
              id="print-area-container"
              className="bg-white p-8 md:p-14 w-full max-w-4xl shadow-2xl rounded-2xl print:shadow-none print:rounded-none print:p-[1.6cm] font-sans text-slate-800"
            >
              {/* FOGLIO A4 - CONTENITORE PRINCIPALE */}
              <div id="lims-preventivo-standalone-sheet" className="max-w-[720px] mx-auto space-y-8 print:max-w-full print:w-full print:mx-0">
                
                {/* INTESTAZIONE DOCUMENTALE */}
                <div className="border-b-4 border-slate-950 pb-3 mb-5 flex justify-between items-start gap-4">
                  <div className="text-left flex flex-col items-start max-w-xl">
                    <img
                      src={logoAgenzia}
                      onError={(e) => {
                        if ((e.currentTarget as HTMLImageElement).src !== window.location.origin + '/logo_agenzia.png') {
                          (e.currentTarget as HTMLImageElement).src = '/logo_agenzia.png';
                        }
                      }}
                      alt="Agenzia per lo Sviluppo - AZIENDA SPECIALE della Camera di Commercio del Gran Sasso d'Italia"
                      className="h-[46px] sm:h-[50px] w-auto max-w-[230px] sm:max-w-[250px] object-contain object-left block mb-2"
                      referrerPolicy="no-referrer"
                    />
                    
                    <div className="text-left text-[9px] sm:text-[9.5px] text-slate-800 space-y-0.5 leading-snug font-normal">
                      <div>Sede legale ed amministrativa: Corso Vittorio Emanuele n°86 - 67100 L'Aquila</div>
                      <div>Laboratorio: Via degli Opifici n°1 - Z.I. di Bazzano - 67100 L'Aquila</div>
                      <div>P.iva 01751450667</div>
                    </div>
                  </div>
                  <div className="text-right border-l-2 border-slate-200 pl-5 min-w-[150px] flex flex-col items-end justify-between self-stretch">
                    <div className="mt-auto">
                      <span className="text-xs font-black uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-1 rounded border border-emerald-200 inline-block">{dispTitolo}</span>
                      {dispNomeModulo && <p className="text-[9.5px] text-slate-500 font-mono font-bold m-0 mt-0.5 uppercase">{dispNomeModulo}</p>}
                    </div>
                  </div>
                </div>

                {/* AREA METADATI PREVENTIVO / INTESTATARI */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  
                  {/* Blocco Metadati */}
                  <div className="border border-slate-200 p-4 rounded-2xl space-y-1.5 bg-slate-50/20">
                    <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-0.5">Dati Preventivo</span>
                    <div className="flex justify-between items-center text-[12.5px]">
                      <span className="text-slate-400">Codice Documento:</span>
                      <div className="flex items-center gap-1.5 font-mono font-bold text-slate-900">
                        <span>{prev.codice}</span>
                        {(prev.isRevisione || prev.revisione || /rev\./i.test(prev.codice)) && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300 uppercase tracking-wider print:border-amber-400">
                            REV. {String(prev.revisione || (() => {
                              const m = prev.codice.match(/Rev\.\s*(\d+)/i);
                              return m ? m[1] : '01';
                            })()).padStart(2, '0')}
                          </span>
                        )}
                      </div>
                    </div>
                    {(prev.codiceOrigine || (prev.isRevisione && prev.codice.includes('Rev.'))) && (
                      <div className="flex justify-between items-center text-[11.5px] text-amber-800 bg-amber-50/90 px-2 py-1 rounded border border-amber-200">
                        <span className="font-bold">Integrazione/Revisione di:</span>
                        <span className="font-mono font-black">{prev.codiceOrigine || prev.codice.replace(/\s+Rev\.\s*\d+/i, '').trim()}</span>
                      </div>
                    )}
                    {prev.numeroProtocollo && (
                      <div className="flex justify-between text-[12.5px]">
                        <span className="text-slate-400">Protocollo:</span>
                        <span className="font-mono font-bold text-indigo-900">
                          N° {prev.numeroProtocollo} {prev.dataProtocollo ? `del ${formatDateItalianFullMonth(prev.dataProtocollo)}` : ''}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-[12.5px]">
                      <span className="text-slate-400">Data Emissione:</span>
                      <span className="font-mono text-slate-700 font-semibold">{formatDateItalianFullMonth(prev.dataCreazione)}</span>
                    </div>
                    <div className="flex justify-between text-[12.5px]">
                      <span className="text-slate-400">Validità Offerta:</span>
                      <span className="text-slate-700 font-extrabold">{prev.validitaOfferta || '90 Giorni'}</span>
                    </div>
                    <div className="flex justify-between text-[12.5px]">
                      <span className="text-slate-400">Data di Scadenza:</span>
                      <span className="font-mono text-slate-700 font-semibold">
                        {(() => {
                          const status = getOfferValidityStatus(prev.dataCreazione, prev.validitaOfferta);
                          return formatDateItalianFullMonth(status.scadenzaFormattata);
                        })()}
                      </span>
                    </div>
                  </div>

                  {/* Intestatario / Cliente */}
                  <div className="border border-slate-200 p-4 rounded-2xl space-y-1.5">
                    <span className="text-[10px] font-black uppercase text-slate-500 tracking-widest block mb-1">Cliente Spett.le</span>
                    <h4 className="font-bold text-slate-900 text-[15px] leading-tight mb-0">{client?.denominazione || 'Cliente non specificato'}</h4>
                    <p className="text-[12.5px] text-slate-500 leading-snug pt-1">
                      {client?.indirizzo && <span>📍 {client.indirizzo}<br /></span>}
                      {client?.partitaIva && <span>P.IVA: <strong className="font-mono">{client.partitaIva}</strong><br /></span>}
                      {client?.email && <span>✉️ {client.email} | 📞 {client.telefono}</span>}
                    </p>
                    {(() => {
                      const finalCli = prev.clienteFinaleId ? clients.find(c => c.id === prev.clienteFinaleId) : undefined;
                      const finalCliLabel = finalCli?.denominazione || prev.nomeClienteFinale || '';
                      if (prev.fatturazioneACaricoClienteFinale && finalCliLabel) {
                        return (
                          <div className="mt-2.5 pt-2 border-t border-slate-200">
                            <span className="text-[9.5px] font-black uppercase text-indigo-700 tracking-wider block mb-0.5">
                              Condominio / Cliente Finale (Intestatario Fattura &amp; RdP)
                            </span>
                            <span className="text-xs font-bold text-slate-900 leading-tight block">🏢 {finalCliLabel}</span>
                          </div>
                        );
                      }
                      if (prev.isPreventivoPerContoTerzi || prev.fatturazioneACaricoClienteFinale) {
                        return (
                          <div className="mt-2.5 pt-2 border-t border-slate-200">
                            <span className="text-[9.5px] font-black uppercase text-indigo-700 tracking-wider block mb-0.5">
                              Modalità Conto Terzi / Condomini Gestiti
                            </span>
                            <span className="text-[11.5px] font-semibold text-slate-700 leading-tight block">
                              🏢 Fatturazione e Rapporto di Prova intestati al Condominio / Cliente Finale all&apos;accettazione del campione
                            </span>
                          </div>
                        );
                      }
                      if (prev.destinatarioFinale && prev.destinatarioFinale !== 'Stesso Committente' && prev.destinatarioFinale !== client?.denominazione) {
                        return (
                          <div className="mt-2.5 pt-2 border-t border-slate-200">
                            <span className="text-[9.5px] font-black uppercase text-slate-400 tracking-wider block mb-0.5">Destinatario Finale RdP</span>
                            <span className="text-xs font-bold text-slate-800 leading-tight block">🏢 {prev.destinatarioFinale}</span>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                </div>

                {/* INTRODUZIONE / OGGETTO */}
                <div className="text-[12.5px] text-slate-700 leading-relaxed space-y-2 mt-3 mb-2">
                  <div className="font-semibold text-slate-900 text-[12.5px] flex items-baseline gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                    <span className="font-black text-slate-900 uppercase tracking-wide text-xs shrink-0">Oggetto:</span>
                    <span className="font-bold text-slate-800 text-[12.5px]">
                      {prev.oggettoOfferta !== undefined
                        ? (prev.oggettoOfferta === 'In risposta alla Vs. cortese richiesta'
                            ? 'Offerta analitica per esecuzione di prove e servizi di laboratorio'
                            : prev.oggettoOfferta || quoteOggetto || defaultQuoteOggetto || 'Offerta analitica per esecuzione di prove e servizi di laboratorio')
                        : (quoteOggetto || defaultQuoteOggetto || 'Offerta analitica per esecuzione di prove e servizi di laboratorio')}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 font-medium pt-0.5 whitespace-pre-line">
                    {prev.premessaOfferta !== undefined
                      ? (prev.premessaOfferta || quotePremessa || defaultQuotePremessa || "Provvediamo a trasmettere la nostra migliore proposta commerciale relativa all'esecuzione delle prove analitiche, merceologiche o pacchetti forfettari qui specificati:")
                      : (quotePremessa || defaultQuotePremessa || "Provvediamo a trasmettere la nostra migliore proposta commerciale relativa all'esecuzione delle prove analitiche, merceologiche o pacchetti forfettari qui specificati:")}
                  </div>
                </div>

                {/* TABELLA DETTAGLIATA ARTICOLI INCLUSI */}
                <div className="border border-slate-300 rounded-xl overflow-hidden bg-white/50">
                  <table className="w-full text-left border-collapse text-[12.5px]">
                    <thead>
                      <tr 
                        className="bg-[#f2e8dc] text-[#4a3525] font-bold text-[11px] uppercase tracking-wider border-b border-[#dfd2c4]"
                        style={{ backgroundColor: '#f2e8dc', color: '#4a3525' }}
                      >
                        <th className="py-2.5 px-3">Prova</th>
                        <th className="py-2.5 px-3">Metodo</th>
                        <th className="py-2.5 px-3 text-center">Qtà</th>
                        {!isPriceHidden ? (
                          <>
                            <th className="py-2.5 px-3 text-right">Unitario</th>
                            <th className="py-2.5 px-3 text-right">Totale Netto</th>
                          </>
                        ) : (
                          <th className="py-2.5 px-3 text-center">Note Prezzo</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-slate-700">
  {renderGroupedItems(prev, isPriceHidden, true)}
</tbody>
                  </table>
                </div>

                {/* SEZIONE TOTALI PREVENTIVATI */}
                {(() => {
                  const standaloneGroups = groupQuoteItemsByCategory(
                    prev.proveSelezionate || [],
                    prev.pacchettiSelezionati || [],
                    (p) => getProvaInfo(p.provaId)?.categoriaMerceologica,
                    (pk) => getPacchettoInfo(pk.pacchettoId)?.categoriaMerceologica
                  );
                  const standaloneCatSummary = computeQuoteCategoryTotals({
                    groups: standaloneGroups,
                    discountPercent: prev.scontoPercentuale || 0,
                    isTotaleManualeForfait: Boolean(prev.isTotaleManualeForfait),
                    totaleManualeForfait: prev.totaleManualeForfait,
                    forfaitPerGruppo: prev.forfaitPerGruppo || {},
                  });
                  return (
                <div className="flex justify-end pt-2">
                  <div className="w-full sm:w-72 bg-slate-50/60 border border-slate-200 p-4 rounded-2xl space-y-2">
                    {standaloneCatSummary.scontoTotaleApplicato > 0 && prev.scontoPercentuale ? (
                      <>
                        <div className="flex justify-between text-[12.5px] text-slate-500">
                          <span>Imponibile Lordo:</span>
                          <span className="font-mono">€{(prev.totale + standaloneCatSummary.scontoTotaleApplicato).toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-[12.5px] text-rose-600 font-semibold bg-rose-50/80 px-1.5 py-0.5 rounded border border-rose-100">
                          <span>Sconto ({prev.scontoPercentuale}%):</span>
                          <span className="font-mono">-€{standaloneCatSummary.scontoTotaleApplicato.toFixed(2)}</span>
                        </div>
                      </>
                    ) : null}
                    <div className="flex justify-between text-[12.5px] text-slate-700 font-bold">
                      <span className="flex items-center gap-1.5 flex-wrap">
                        Imponibile Netto:
                        {prev.isTotaleManualeForfait ? (
                          <span className="px-1.5 py-0.5 text-[9px] font-extrabold bg-amber-100 text-amber-700 border border-amber-300 rounded uppercase tracking-wider">A Forfait</span>
                        ) : standaloneCatSummary.hasAnyGroupForfait ? (
                          <span className="px-1.5 py-0.5 text-[9px] font-extrabold bg-amber-100 text-amber-700 border border-amber-300 rounded uppercase tracking-wider">
                            {standaloneCatSummary.allIncludedGroupsForfait ? 'A Forfait' : 'Forfait Categorie'}
                          </span>
                        ) : null}
                      </span>
                      <span className="font-mono">€{taxableAmount.toFixed(2)}</span>
                    </div>
                    {optionalTotal > 0 && (
                      <div className="flex justify-between text-[11px] text-slate-400 font-bold italic border-t border-slate-100 pt-1 mt-1">
                        <span>Totale Opzionale (Escluso):</span>
                        <span className="font-mono">+€{optionalTotal.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-[12.5px] text-slate-500">
                      <span>I.V.A. (22%):</span>
                      <span className="font-mono">€{vatAmount.toFixed(2)}</span>
                    </div>
                    <div className="border-t border-slate-300 pt-2 flex justify-between text-[14.5px] font-black text-slate-900 bg-slate-100/60 -mx-4 -mb-4 p-4 rounded-b-2xl">
                      <span>TOTALE CON IVA:</span>
                      <span className="font-mono text-[17px]">€{totalWithVat.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                </div>
                  );
                })()}

                {/* TERMINI ED AREA FIRME (ORGANIZZAZIONE COMPLETA ED ELEGANTE) */}
                <div className="pt-4 border-t border-slate-200 text-xs text-slate-800 space-y-3 avoid-break">
                  {(() => {
                    const activeConditionsList = filterActiveConditions(prev);

                    if (activeConditionsList.length === 0) return null;

                    const renderedItems = activeConditionsList.map((item, index) => {
                      const displayId = String(index + 1);
                      const bgClass = item.bg || "bg-slate-100 text-slate-700";
                      return { ...item, displayId, bgClass };
                    });

                    const midpoint = Math.ceil(renderedItems.length / 2);
                    const leftColItems = renderedItems.slice(0, midpoint);
                    const rightColItems = renderedItems.slice(midpoint);

                    return (
                      <div className="bg-slate-50/50 p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                        <strong className="font-black text-slate-900 block uppercase tracking-wider text-[10.5px] pb-1 border-b border-slate-200">
                          MODALITÀ, CLAUSOLE E CONDIZIONI GENERALI DI FORNITURA
                        </strong>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-[10.5px] text-slate-600 font-semibold leading-relaxed">
                          {/* Colonna 1 */}
                          <div className="space-y-2">
                            {leftColItems.map(item => (
                              <div key={item.key} className="flex items-start gap-2">
                                <span className={`w-4 h-4 rounded-full ${item.bgClass} flex items-center justify-center font-black text-[9px] shrink-0 mt-0.5`}>
                                  {item.displayId}
                                </span>
                                <div>
                                  <span className="text-slate-900 font-extrabold uppercase text-[9px] tracking-wider block">{item.label}:</span>
                                  <div className="text-slate-700 mt-0.5 leading-snug text-justify text-[10px] break-words whitespace-pre-line">{item.text}</div>
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Colonna 2 */}
                          <div className="space-y-2">
                            {rightColItems.map(item => (
                              <div key={item.key} className="flex items-start gap-2">
                                <span className={`w-4 h-4 rounded-full ${item.bgClass} flex items-center justify-center font-black text-[9px] shrink-0 mt-0.5`}>
                                  {item.displayId}
                                </span>
                                <div>
                                  <span className="text-slate-900 font-extrabold uppercase text-[9px] tracking-wider block">{item.label}:</span>
                                  <div className="text-slate-700 mt-0.5 leading-snug text-justify text-[10px] break-words whitespace-pre-line">{item.text}</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                  <p className="m-0 pt-1.5 text-[9.5px] text-slate-400 border-t border-slate-200/50 mt-1.5 italic text-center font-medium">
                    Per accettazione si prega di restituire copia timbrata e firmata della presente proposta di preventivo.
                  </p>

                  {/* Firme per accettazione */}
                  <div className="flex justify-between items-baseline gap-8 text-center pt-3">
                    <div className="flex-1">
                      <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-500 block mb-8">Per Accettazione (Il Cliente)</span>
                      <div className="border-b border-dashed border-slate-300 w-full inline-block"></div>
                      <span className="text-[9px] text-slate-400 mt-1 block font-medium">Timbro e Firma Legale</span>
                    </div>
                    <div className="flex-1">
                      <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-500 block mb-8">Agenzia per lo Sviluppo</span>
                      <div className="border-b border-dashed border-slate-300 w-full inline-block"></div>
                      <span className="text-[9px] text-emerald-800 font-bold mt-1 block font-semibold">Direzione di Laboratorio</span>
                    </div>
                  </div>
                </div>

                {/* INFORMATIVA PRIVACY INTEGRATA */}
                {true && (prev.privacyText || quotePrivacyText || defaultPrivacyText) && (
                  <div className="pt-6 border-t border-slate-300 mt-6 break-before-page avoid-break page-sheet">
                    <div className="flex justify-between items-center border-b-2 border-slate-900 pb-2.5 mb-3.5">
                      <div>
                        <h3 className="text-xs font-black text-slate-900 uppercase tracking-widest m-0 flex items-center gap-2">
                          <span>🛡️ INFORMATIVA PRIVACY</span>
                        </h3>
                        <p className="text-[10px] text-slate-700 font-extrabold tracking-wide uppercase m-0 mt-0.5">
                          Trattamento dei Dati Personali (Reg. UE 2016/679 - GDPR)
                        </p>
                      </div>
                      <div className="text-right text-[8px] text-slate-500 font-mono leading-relaxed">
                        <div className="text-[9px] text-slate-900 font-extrabold uppercase tracking-wide mb-0.5 font-mono">
                          REG. UE 2016/679 (GDPR)
                        </div>
                        Riferimento Preventivo: <strong>{prev.codice}</strong><br />
                        Data d&apos;Emissione: {formatDateItalianFullMonth(prev.dataCreazione)}<br />
                        Cliente Committente: {client?.denominazione}
                      </div>
                    </div>

                    {/* Layout a due colonne per l'informativa sulla privacy */}
                    <div className="text-[9.2px] text-slate-700 text-justify font-sans leading-relaxed mb-4" style={{ columnCount: 2, columnGap: '20px' }}>
                      {(prev.privacyText || quotePrivacyText || defaultPrivacyText).split('\n').map((paragraph, idx) => {
                        const trimmed = paragraph.trim();
                        if (!trimmed) return null;
                        return (
                          <p key={idx} className="mb-2 break-inside-avoid leading-relaxed text-slate-700">
                            {trimmed}
                          </p>
                        );
                      })}
                    </div>
                    
                    {/* Area di Consenso Privacy Sottoscritta */}
                    <div className="grid grid-cols-2 gap-8 pt-3 mt-3 border-t border-slate-200 border-dashed text-center break-inside-avoid">
                      <div className="text-left flex items-start gap-2 max-w-[95%] leading-normal text-[8px] text-slate-500">
                        <span className="inline-block w-3.5 h-3.5 border border-slate-400 rounded-sm bg-white mt-0.5 shrink-0 flex items-center justify-center font-bold text-slate-800 text-[9px]"></span>
                        <span>
                          Il Cliente Committente dichiara di aver ricevuto, letto e pienamente compreso l&apos;informativa soprastante e acconsente espressamente al trattamento dei dati personali forniti per le finalità connesse all&apos;esecuzione del presente mandato.
                        </span>
                      </div>
                      <div>
                        <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 block mb-8">Firma Consenso GDPR del Cliente</span>
                        <div className="border-b border-dashed border-slate-300 w-full inline-block"></div>
                        <span className="text-[8px] text-slate-400 mt-1 block font-medium">Per Accettazione ed Espresso Consenso</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* ALLEGATO CONDIZIONI GENERALI DI CONTRATTO (PAGINA INTEGRATIVA DI STAMPA SU UNA SOLA PAGINA) */}
                {true && (prev.contractText || quoteContractText || defaultContractText) && (
                  <div className="pt-6 border-t border-slate-300 mt-6 break-before-page avoid-break page-sheet">
                    <div className="flex justify-between items-center border-b-2 border-slate-900 pb-2.5 mb-3.5">
                      <div>
                        <h3 className="text-xs font-black text-slate-900 uppercase tracking-widest m-0 flex items-center gap-2">
                          <span>📄 ALLEGATO CONTRATTUALE</span>
                        </h3>
                        <p className="text-[10px] text-slate-700 font-extrabold tracking-wide uppercase m-0 mt-0.5">
                          MODALITÀ, CLAUSOLE E CONDIZIONI GENERALI DI FORNITURA {dispContractName ? `— ${dispContractName}` : ''}
                        </p>
                      </div>
                      <div className="text-right text-[8px] text-slate-500 font-mono leading-relaxed">
                        <div className="text-[9px] text-slate-900 font-extrabold uppercase tracking-wide mb-0.5 font-mono">
                          {dispContractCode}
                        </div>
                        Riferimento Preventivo: <strong>{prev.codice}</strong><br />
                        Data d&apos;Emissione: {formatDateItalianFullMonth(prev.dataCreazione)}<br />
                        Cliente Committente: {client?.denominazione}
                      </div>
                    </div>

                    {/* Layout a due colonne per condizioni generali con corretta formattazione degli articoli e a capo ordinati */}
                    <div className="text-[9.2px] text-slate-700 font-sans leading-snug mb-4" style={{ columnCount: 2, columnGap: '20px' }}>
                      {(prev.contractText || quoteContractText || defaultContractText).split('\n').map((paragraph, idx) => {
                        const trimmed = paragraph.trim();
                        if (!trimmed) return null;
                        
                        const colonIdx = trimmed.indexOf(':');
                        if (colonIdx > 0 && colonIdx < 60) {
                          const titlePart = trimmed.substring(0, colonIdx + 1);
                          const textPart = trimmed.substring(colonIdx + 1).trim();
                          return (
                            <div key={idx} className="mb-2 break-inside-avoid text-justify">
                              <span className="font-extrabold text-slate-900 block mb-0.5 text-[9.2px] uppercase tracking-wide">
                                {titlePart}
                              </span>
                              <p className="m-0 leading-snug text-slate-700">
                                {textPart}
                              </p>
                            </div>
                          );
                        }
                        
                        return (
                          <div key={idx} className="mb-2 break-inside-avoid text-justify">
                            <p className="m-0 leading-snug text-slate-700">
                              {trimmed}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                    
                    {/* Area di Sottoscrizione Principale dell'Allegato */}
                    <div className="grid grid-cols-2 gap-8 pt-3 mt-3 border-t border-slate-200 border-dashed text-center break-inside-avoid">
                      <div>
                        <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 block mb-8">Il Cliente Committente (Timbro e Firma)</span>
                        <div className="border-b border-dashed border-slate-300 w-full inline-block"></div>
                        <span className="text-[8px] text-slate-400 mt-1 block font-medium">Per Accettazione e Sottoscrizione delle Condizioni Generali</span>
                      </div>
                      <div>
                        <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 block mb-8">Agenzia per lo Sviluppo</span>
                        <div className="border-b border-dashed border-slate-300 w-full inline-block"></div>
                        <span className="text-[8px] text-emerald-800 font-extrabold mt-1 block">La Direzione</span>
                      </div>
                    </div>
                  </div>
                )}

              </div>
            </div>
          </div>
        </div>
      );
    }
  }

  const filteredAndSortedQuotes = React.useMemo(() => {
    let result = [...preventivi];

    if (prevSearchQuery.trim()) {
      const q = prevSearchQuery.toLowerCase().trim();
      result = result.filter(prev => {
        const clientName = getClienteName(prev.clienteId).toLowerCase();
        const clientCode = prev.codice.toLowerCase();
        const clientObj = (prev.oggettoOfferta || '').toLowerCase();
        const clientDetails = clients.find(c => c.id === prev.clienteId);
        const clientReferente = clientDetails 
          ? `${clientDetails.nome || ''} ${clientDetails.cognome || ''}`.toLowerCase()
          : '';
        const clientPiva = clientDetails ? (clientDetails.partitaIva || '').toLowerCase() : '';
        const clientProt = (prev.numeroProtocollo || '').toLowerCase();
        const clientProtData = (prev.dataProtocollo || '').toLowerCase();

        return (
          clientName.includes(q) ||
          clientCode.includes(q) ||
          clientObj.includes(q) ||
          clientReferente.includes(q) ||
          clientPiva.includes(q) ||
          clientProt.includes(q) ||
          clientProtData.includes(q)
        );
      });
    }

    if (prevYearFilter !== 'Tutti') {
      result = result.filter(prev => {
        const m = prev.codice?.match(/PREV-(\d{4})-/i);
        if (m) return m[1] === prevYearFilter;
        return (prev.dataCreazione || '').startsWith(prevYearFilter);
      });
    }

    if (prevStatusFilter !== 'Tutti') {
      result = result.filter(prev => prev.stato === prevStatusFilter);
    }

    if (prevDateFrom) {
      result = result.filter(prev => prev.dataCreazione >= prevDateFrom);
    }

    if (prevDateTo) {
      result = result.filter(prev => prev.dataCreazione <= prevDateTo);
    }

    if (prevValidityFilter !== 'Tutti') {
      result = result.filter(prev => {
        const vStatus = getOfferValidityStatus(prev.dataCreazione, prev.validitaOfferta);
        if (prevValidityFilter === 'Validi') {
          return !vStatus.expired;
        } else if (prevValidityFilter === 'Scaduti') {
          return vStatus.expired;
        } else if (prevValidityFilter === 'InScadenza') {
          return !vStatus.expired && vStatus.daysLeft <= 10;
        }
        return true;
      });
    }

    result.sort((a, b) => {
      if (prevSortBy === 'data-desc') {
        return b.dataCreazione.localeCompare(a.dataCreazione) || b.id.localeCompare(a.id);
      }
      if (prevSortBy === 'data-asc') {
        return a.dataCreazione.localeCompare(b.dataCreazione) || a.id.localeCompare(b.id);
      }
      if (prevSortBy === 'importo-desc') {
        return b.totale - a.totale;
      }
      if (prevSortBy === 'importo-asc') {
        return a.totale - b.totale;
      }
      return 0;
    });

    return result;
  }, [preventivi, prevSearchQuery, prevYearFilter, prevStatusFilter, prevDateFrom, prevDateTo, prevValidityFilter, prevSortBy, clients]);

  const formatReportDate = (dateStr?: string) => {
    if (!dateStr) return 'N/D';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  const reportPrintViewContent = (
    <div className="bg-white text-slate-900 font-sans p-2 sm:p-6 space-y-6">
      {/* INTESTAZIONE DEL REPORT UFFICIALE DI LABORATORIO */}
      <div className="border-b-2 border-slate-900 pb-4 flex justify-between items-start">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xl font-serif italic font-extrabold tracking-tight text-slate-900">LUPO 2.0</span>
            <span className="text-[10px] uppercase font-black tracking-widest text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              Lab Management System
            </span>
          </div>
          <h1 className="text-base font-black text-slate-900 uppercase tracking-wide">
            Registro Ufficiale Preventivi e Offerte Commerciali
          </h1>
          <p className="text-[11px] text-slate-600 font-medium">
            Agenzia per lo Sviluppo — Azienda Speciale della Camera di Commercio del Gran Sasso d'Italia
          </p>
        </div>
        <div className="text-right text-[10px] font-mono text-slate-600 space-y-0.5">
          <div>Data Generazione: <strong className="text-slate-900 font-bold">{new Date().toLocaleDateString('it-IT')} {new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</strong></div>
          <div>Operatore: <strong className="text-slate-900 font-bold">{operators[0]?.nome || 'Direzione Commerciale'}</strong></div>
          <div>Documento: <strong className="text-slate-900 font-bold">REP-PREV-{new Date().getFullYear()}</strong></div>
        </div>
      </div>

      {/* PARAMETRI DI SELEZIONE E FILTRO */}
      <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg text-[10.5px] text-slate-700 flex flex-wrap gap-x-6 gap-y-1">
        <div><strong className="text-slate-900 uppercase text-[9.5px]">Stato:</strong> {prevStatusFilter}</div>
        <div><strong className="text-slate-900 uppercase text-[9.5px]">Validità Offerta:</strong> {prevValidityFilter === 'Tutti' ? 'Qualsiasi scadenza' : prevValidityFilter}</div>
        <div><strong className="text-slate-900 uppercase text-[9.5px]">Ricerca Testuale:</strong> {prevSearchQuery ? `"${prevSearchQuery}"` : 'Nessun filtro di testo'}</div>
        <div><strong className="text-slate-900 uppercase text-[9.5px]">Periodo:</strong> {prevDateFrom ? formatReportDate(prevDateFrom) : 'Inizio archivio'} &rarr; {prevDateTo ? formatReportDate(prevDateTo) : 'Oggi'}</div>
      </div>

      {/* RIEPILOGO STATISTICO (KPI CARDS PER LA DIREZIONE) */}
      <div className="grid grid-cols-4 gap-3">
        <div className="border border-slate-300 bg-slate-50/60 p-2.5 rounded text-left">
          <span className="block text-[8.5px] font-black text-slate-500 uppercase tracking-wider">Documenti in Elenco</span>
          <span className="text-sm font-black text-slate-900 font-mono leading-none block mt-1">{filteredAndSortedQuotes.length}</span>
          <span className="text-[9px] text-slate-500 block mt-0.5">su {preventivi.length} totali in archivio</span>
        </div>
        <div className="border border-emerald-300 bg-emerald-50/30 p-2.5 rounded text-left">
          <span className="block text-[8.5px] font-black text-emerald-800 uppercase tracking-wider">Totale Approvato</span>
          <span className="text-sm font-black text-emerald-700 font-mono leading-none block mt-1">
            €{filteredAndSortedQuotes.filter(p => p.stato === 'Approvato').reduce((s, p) => s + p.totale, 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[9px] text-emerald-700 font-bold block mt-0.5">{filteredAndSortedQuotes.filter(p => p.stato === 'Approvato').length} preventivi confermati</span>
        </div>
        <div className="border border-amber-300 bg-amber-50/30 p-2.5 rounded text-left">
          <span className="block text-[8.5px] font-black text-amber-800 uppercase tracking-wider">In Approvazione</span>
          <span className="text-sm font-black text-amber-700 font-mono leading-none block mt-1">
            €{filteredAndSortedQuotes.filter(p => p.stato === 'In Approvazione').reduce((s, p) => s + p.totale, 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[9px] text-amber-700 font-bold block mt-0.5">{filteredAndSortedQuotes.filter(p => p.stato === 'In Approvazione').length} offerte in sospeso</span>
        </div>
        <div className="border border-slate-300 bg-slate-50/60 p-2.5 rounded text-left">
          <span className="block text-[8.5px] font-black text-slate-500 uppercase tracking-wider">Totale Generale Netto</span>
          <span className="text-sm font-black text-slate-900 font-mono leading-none block mt-1">
            €{filteredAndSortedQuotes.reduce((s, p) => s + p.totale, 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[9px] text-slate-500 block mt-0.5">Media: €{filteredAndSortedQuotes.length > 0 ? (filteredAndSortedQuotes.reduce((s, p) => s + p.totale, 0) / filteredAndSortedQuotes.length).toFixed(2) : '0.00'}</span>
        </div>
      </div>

      {/* TABELLA DETTAGLIATA DEL PREVENTIVARIO */}
      <div className="border border-slate-300 rounded overflow-hidden">
        <table className="w-full text-left border-collapse text-[10px]">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold uppercase tracking-wider text-[9px]">
              <th className="py-2 px-2.5 border-r border-slate-200">Codice & Data</th>
              <th className="py-2 px-2.5 border-r border-slate-200">Committente / Referente</th>
              <th className="py-2 px-2.5 border-r border-slate-200">Oggetto Offerta</th>
              <th className="py-2 px-2.5 border-r border-slate-200">Composizione Analitica</th>
              <th className="py-2 px-2 text-center border-r border-slate-200">Stato</th>
              <th className="py-2 px-2.5 text-right">Importo Netto</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-800">
            {filteredAndSortedQuotes.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-8 text-slate-400 italic">
                  Nessun preventivo presente per i parametri specificati.
                </td>
              </tr>
            ) : (
              filteredAndSortedQuotes.map(prev => {
                const clientDetails = clients.find(c => c.id === prev.clienteId);
                const vStatus = getOfferValidityStatus(prev.dataCreazione, prev.validitaOfferta);
                const optionalTotal = (prev.proveSelezionate?.filter(p => p.opzionale).reduce((s, p) => s + (p.quantita * p.prezzoApplicato), 0) || 0) +
                        (prev.pacchettiSelezionati?.filter(p => p.opzionale).reduce((s, p) => s + (p.quantita * p.prezzoApplicato), 0) || 0);
                
                return (
                  <tr key={prev.id} className="break-inside-avoid hover:bg-slate-50/50">
                    <td className="py-2 px-2.5 align-top border-r border-slate-200 font-mono">
                      <div className="font-bold text-slate-900">{prev.codice}</div>
                      <div className="text-[9px] text-slate-500">{formatReportDate(prev.dataCreazione)}</div>
                      {prev.numeroProtocollo && (
                        <div className="text-[8.5px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200/70 px-1 py-0.5 rounded mt-0.5 w-fit">
                          Prot: {prev.numeroProtocollo} {prev.dataProtocollo ? `(${formatReportDate(prev.dataProtocollo)})` : ''}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2.5 align-top border-r border-slate-200">
                      <div className="font-bold text-slate-900">{getClienteName(prev.clienteId)}</div>
                      {clientDetails && (
                        <div className="text-[8.5px] text-slate-500 font-mono">P.IVA: {clientDetails.partitaIva}</div>
                      )}
                      {clientDetails && (clientDetails.nome || clientDetails.cognome) && (
                        <div className="text-[8.5px] text-slate-600">Ref: {clientDetails.nome} {clientDetails.cognome}</div>
                      )}
                    </td>
                    <td className="py-2 px-2.5 align-top border-r border-slate-200 max-w-[180px]">
                      <div className="font-medium text-slate-800 line-clamp-2">
                        {prev.oggettoOfferta || 'Offerta analitica per esecuzione di prove e servizi'}
                      </div>
                    </td>
                    <td className="py-2 px-2.5 align-top border-r border-slate-200">
                      <div className="space-y-1">
                        {prev.proveSelezionate && prev.proveSelezionate.length > 0 && (
                          <div className="text-[9px] text-slate-700">
                            <span className="font-bold text-slate-900">{prev.proveSelezionate.length} Prove:</span>{' '}
                            {prev.proveSelezionate.slice(0, 3).map(ps => getProvaInfo(ps.provaId)?.nome || ps.provaId).join(', ')}
                            {prev.proveSelezionate.length > 3 && ` (+ altre ${prev.proveSelezionate.length - 3})`}
                          </div>
                        )}
                        {prev.pacchettiSelezionati && prev.pacchettiSelezionati.length > 0 && (
                          <div className="text-[9px] text-purple-800 font-medium">
                            <span className="font-bold text-purple-900">{prev.pacchettiSelezionati.length} Pacchetti:</span>{' '}
                            {prev.pacchettiSelezionati.map(pk => getPacchettoInfo(pk.pacchettoId)?.nome || pk.pacchettoId).join(', ')}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-2 align-top text-center border-r border-slate-200">
                      <span className={`inline-block px-1.5 py-0.5 rounded font-black text-[8.5px] uppercase tracking-wider ${
                        prev.stato === 'Approvato' ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' :
                        prev.stato === 'In Approvazione' ? 'bg-amber-100 text-amber-900 border border-amber-300' :
                        prev.stato === 'Invio alla Fatturazione' ? 'bg-blue-100 text-blue-900 border border-blue-300' :
                        'bg-rose-100 text-rose-900 border border-rose-300'
                      }`}>
                        {prev.stato}
                      </span>
                      <div className={`text-[8px] font-mono mt-0.5 ${vStatus.expired ? 'text-rose-700 font-bold' : 'text-slate-500'}`}>
                        {vStatus.text}
                      </div>
                    </td>
                    <td className="py-2 px-2.5 align-top text-right font-mono font-bold text-slate-900">
                      €{prev.totale.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      {optionalTotal > 0 && (
                        <div className="text-[9px] text-slate-400 font-medium italic mt-0.5">
                          +€{optionalTotal.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} opz.
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {filteredAndSortedQuotes.length > 0 && (
            <tfoot>
              <tr className="bg-slate-100 font-black border-t-2 border-slate-900 text-[10px]">
                <td colSpan={5} className="py-2.5 px-3 text-right uppercase tracking-wider">
                  Totale Complessivo Preventivato (Netto):
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono text-xs text-slate-900">
                  €{filteredAndSortedQuotes.reduce((s, p) => s + p.totale, 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* AREA FIRME E TIMBRI GENERALI (FOOTER A4) */}
      <div className="grid grid-cols-2 gap-8 pt-8 mt-4 border-t border-slate-300 text-center break-inside-avoid">
        <div>
          <span className="text-[9px] font-black uppercase tracking-wider text-slate-600 block mb-12">Compilato e Controllato da</span>
          <div className="border-b border-slate-400 w-3/4 mx-auto"></div>
          <span className="text-[8.5px] text-slate-500 mt-1 block font-medium">Ufficio Commerciale / Gestione Preventivi</span>
        </div>
        <div>
          <span className="text-[9px] font-black uppercase tracking-wider text-slate-600 block mb-12">Il Direttore / Responsabile di Laboratorio</span>
          <div className="border-b border-slate-400 w-3/4 mx-auto"></div>
          <span className="text-[8.5px] text-slate-900 font-bold mt-1 block">Agenzia per lo Sviluppo</span>
        </div>
      </div>
      <div className="text-center text-[8px] text-slate-400 font-mono pt-2">
        Documento interno di gestione qualità e commerciale — Lupo 2.0 Lab Management System — Stampa autorizzata
      </div>
    </div>
  );

  const activeViewingQuote = (activeTab === 'preventivi' && expandedQuoteId && !showAddQuote)
    ? preventivi.find(p => p.id === expandedQuoteId) || null
    : null;

  return (
    <div className="space-y-6">
      {/* DEDICATED PRINT-FRIENDLY VIEW FOR PREVENTIVI SECTION */}
      {activeTab === 'preventivi' && !showAddQuote && !editingPreventivo && (
        <div className="hidden print:block print:w-full print:bg-white font-sans text-slate-900">
          {reportPrintViewContent}
        </div>
      )}

      {/* WEB INTERACTIVE UI WRAPPER */}
      <div className="print:hidden space-y-6">
      
      {/* Selettore Tab Superiore */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
        <div className="flex flex-wrap gap-1 bg-slate-100 p-1.5 rounded-xl w-full sm:w-auto">
          <button
            onClick={() => { 
              setExpandedQuoteId(null);
              onClearSelectedPreventivo?.();
              setActiveTab('preventivi'); 
            }}
            className={`px-5 py-2 rounded-lg text-[13px] font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'preventivi'
                ? 'bg-white text-slate-800 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
            id="tab-btn-preventivi"
          >
            <FileText className="h-4 w-4 text-blue-500" />
            Preventivi Emessi
            {showAddQuote && (
              <span className="inline-flex items-center gap-1 bg-blue-100 text-blue-700 text-[11px] font-extrabold px-1.5 py-0.5 rounded-md border border-blue-200">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                in corso
              </span>
            )}
          </button>
          <button
            onClick={() => { 
              setExpandedQuoteId(null);
              setActiveTab('pacchetti'); 
            }}
            className={`px-5 py-2 rounded-lg text-[13px] font-bold transition flex items-center gap-2 ${
              activeTab === 'pacchetti'
                ? 'bg-white text-slate-800 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <ShoppingBag className="h-4 w-4 text-purple-500" />
            Pacchetti Analisi
          </button>
          <button
            onClick={() => { 
              setExpandedQuoteId(null);
              setActiveTab('condizioni'); 
            }}
            className={`px-5 py-2 rounded-lg text-[13px] font-bold transition flex items-center gap-2 ${
              activeTab === 'condizioni'
                ? 'bg-white text-slate-800 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Settings className="h-4 w-4 text-emerald-500" />
            Modalità e Condizioni
          </button>
        </div>

         {activeTab === 'preventivi' ? (
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            {showAddQuote ? (
              <div className="flex items-center gap-2">
                <span className="text-[13px] text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 shadow-2xs">
                  <span className="h-2 w-2 rounded-full bg-blue-500" />
                  Preventivo in lavorazione
                </span>
              </div>
            ) : activeViewingQuote ? (
              <button
                onClick={() => {
                  setExpandedQuoteId(null);
                  onClearSelectedPreventivo?.();
                }}
                className="w-full sm:w-auto bg-slate-100 hover:bg-slate-200 text-slate-800 text-[13px] font-bold rounded-lg px-4 py-2 flex items-center justify-center gap-1.5 transition border border-slate-200 shadow-2xs select-none cursor-pointer"
                id="btn-back-to-quotes-list-top"
                title="Torna all'elenco generale dei preventivi emessi"
              >
                <ArrowLeft className="h-4 w-4 text-slate-600" /> Torna all&apos;Elenco Preventivi
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <button
                  onClick={() => handleStartNewQuote()}
                  className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg px-4 py-2 flex items-center justify-center gap-1.5 transition shadow select-none cursor-pointer"
                  id="btn-new-preventivo"
                >
                  <Plus className="h-4 w-4" /> Componi Preventivo
                </button>
                <button
                  onClick={() => handleStartNewQuote(new Date().getFullYear() + 1)}
                  className="w-full sm:w-auto bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-extrabold rounded-lg px-3.5 py-2 flex items-center justify-center gap-1.5 transition shadow-2xs select-none cursor-pointer"
                  title={`Crea subito un preventivo numerato per la serie del nuovo anno PREV-${new Date().getFullYear() + 1}-001 (utile a fine dicembre per le offerte dell'anno successivo)`}
                  id="btn-new-preventivo-next-year"
                >
                  <span>✨ Preventivo Anno {new Date().getFullYear() + 1}</span>
                </button>
              </div>
            )}
          </div>
        ) : activeTab === 'pacchetti' ? (
          <button
            onClick={() => {
              const cats = Array.from(new Set(prove.map((p) => p.categoriaMerceologica).filter(Boolean)));
              if (cats.length > 0 && !cats.includes(packageCategory)) {
                setPackageCategory(cats[0]);
              }
              setPackProveCategoryFilter('Tutte');
              setPackProveSearchTerm('');
              setShowAddPackage(true);
            }}
            className="w-full sm:w-auto bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold rounded-lg px-4 py-2 flex items-center justify-center gap-1.5 transition shadow select-none"
            id="btn-new-pacchetto"
          >
            <Plus className="h-4 w-4" /> Crea Pacchetto Standard
          </button>
        ) : (
          <div className="text-xs text-slate-400 font-semibold italic bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
            ⚙️ Personalizzazione modelli e clausole commerciali
          </div>
        )}
      </div>

      {/* Banner Avviso Preventivo in corso se ci si trova nel Tab Pacchetti */}
      {showAddQuote && activeTab === 'pacchetti' && (
        <div className="bg-blue-50/90 border border-blue-200 rounded-xl p-3.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shadow-sm animate-fadeIn">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 text-white rounded-lg shrink-0 shadow-sm">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-blue-900 flex items-center gap-2 flex-wrap">
                <span>Stai componendo un preventivo:</span>
                <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-mono text-[11px] font-bold">
                  {quoteClienteId ? getClienteName(quoteClienteId) : 'Cliente non selezionato'}
                </span>
                {(selectedQuoteProve.length > 0 || selectedQuotePacchetti.length > 0) && (
                  <span className="text-[11px] text-blue-700 font-medium">
                    ({selectedQuoteProve.length + selectedQuotePacchetti.length} voci selezionate &bull; Totale: €{calcolaTotalePreventivo().toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                  </span>
                )}
              </div>
              <div className="text-[11px] text-blue-600 mt-0.5">
                Le modifiche e selezioni effettuate nelle clausole vengono sincronizzate. Clicca qui per tornare a completare, salvare o stampare.
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              setActiveTab('preventivi');
            }}
            className="w-full sm:w-auto px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-sm cursor-pointer shrink-0"
            id="btn-return-to-draft-quote"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Torna al Preventivo in Corso
          </button>
        </div>
      )}

      {/* Sezione Contenuto */}
      <AnimatePresence mode="wait">
        
        {/* FORM REGISTRAZIONE / COMPILAZIONE PREVENTIVO */}
        {showAddQuote && activeTab === 'preventivi' ? (
          <motion.div
            key="add-quote"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-white p-6 rounded-xl border border-slate-100 shadow-md grid grid-cols-1 lg:grid-cols-12 gap-6"
          >
            {/* Colonna Sinistra del Form: Scelta Cliente e Prodotti */}
            <div className="lg:col-span-7 space-y-4">
              <div className="pb-3 border-b border-slate-100 flex justify-between items-center">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h4 className="font-extrabold text-slate-800 m-0">
                    {editingPreventivo 
                      ? `Modifica Preventivo: ${editingPreventivo.codice}` 
                      : isCreatingRevision && revisionOriginalQuote
                      ? `Composizione Revisione: ${customRevisionCode}`
                      : 'Composizione Guidata Preventivo Analitico'}
                  </h4>
                  {isCreatingRevision && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300 uppercase tracking-wider">
                      Revisione Integrativa
                    </span>
                  )}
                  {!editingPreventivo && !isCreatingRevision && quoteDraftSavedAt && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      💾 Bozza salvata alle {quoteDraftSavedAt}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => {
                    setShowAddQuote(false);
                    setEditingPreventivo(null);
                    setIsCreatingRevision(false);
                    setRevisionOriginalQuote(null);
                    setCustomRevisionCode('');
                    setQuoteClienteId(clients[0]?.id || '');
                    const defC = clients.find(c => c.id === (clients[0]?.id || ''));
                    setClientSearchText(defC ? defC.denominazione : '');
                    setIsClientDropdownOpen(false);
                    setQuoteNotes('');
                    setQuoteQualityNote('');
                    setQuoteDiscount(0);
                    setNascondiPrezziSingoli(false);
                    setIsTotaleManualeForfait(false);
                    setTotaleManualeForfait('');
                    setSelectedQuoteProve([]);
                    setSelectedQuotePacchetti([]);
                    setQuoteValidita(defaultQuoteValidita);
                    setQuoteOggetto(defaultQuoteOggetto);
                    setQuotePremessa(defaultQuotePremessa);
                    setQuoteModalita(defaultQuoteModalita);
                    setQuoteCampionamento(defaultQuoteCampionamento);
                    setQuoteQuantitaCampione(defaultQuoteQuantitaCampione);
                    setQuoteTempoConsegna(defaultQuoteTempoConsegna);
                    setQuoteInvioRapporto(defaultQuoteInvioRapporto);
                    setQuoteProvaSubappaltata(defaultQuoteProvaSubappaltata);
                    setQuoteNoteQualitaAccredia(defaultQuoteNoteQualitaAccredia);
                    setQuoteMaterialiCampionamento(defaultQuoteMaterialiCampionamento);
                    setQuoteNoteAccettazione(defaultQuoteNoteAccettazione);
                    setQuoteAltro(defaultQuoteAltro);
                    setQuoteDestinatarioFinale('');
                    setDestinatarioSearchText('');
                  }}
                  className="text-xs text-slate-400 hover:text-slate-600 font-bold cursor-pointer"
                >
                  Indietro alla lista
                </button>
              </div>

              {/* Banner Evidenza Revisione / Offerta Integrativa (Richiesta Utente) */}
              {isCreatingRevision && revisionOriginalQuote && (
                <div className="bg-amber-50/90 border-2 border-amber-300 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900 shadow-sm animate-fadeIn">
                  <div className="flex items-start sm:items-center gap-3">
                    <span className="p-2.5 bg-amber-500 text-white rounded-xl text-lg shadow-sm shrink-0">🔄</span>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-black uppercase tracking-wider bg-amber-200 text-amber-900 px-2 py-0.5 rounded border border-amber-300">
                          Revisione del Preventivo
                        </span>
                        <span className="font-mono font-black text-sm text-amber-950">{customRevisionCode}</span>
                      </div>
                      <p className="text-[11px] text-amber-800 m-0 mt-1 leading-snug">
                        Stai creando una revisione/integrazione collegata a <strong>{revisionOriginalQuote.codice}</strong> del {formatDateItalianFullMonth(revisionOriginalQuote.dataCreazione)}.
                        Verrà emesso un nuovo preventivo con riferimento e tracciabilità all&apos;offerta originaria.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                    <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 border border-amber-200 px-2.5 py-1 rounded">
                      Rev. {customRevisionCode.split('Rev.')[1]?.trim() || '01'}
                    </span>
                  </div>
                </div>
              )}

              {/* Banner Ripristino Bozza Salvata Automaticamente */}
              {!editingPreventivo && !isCreatingRevision && pendingRestorableDraft && selectedQuoteProve.length === 0 && selectedQuotePacchetti.length === 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-amber-950 font-medium">
                    💾 <strong>Bozza preventivo trovata</strong> (salvata alle{' '}
                    <span className="font-mono font-bold">{pendingRestorableDraft.savedAtLabel || 'recente'}</span> ·{' '}
                    {(pendingRestorableDraft.selectedQuoteProve?.length || 0)} prove,{' '}
                    {(pendingRestorableDraft.selectedQuotePacchetti?.length || 0)} pacchetti
                    {pendingRestorableDraft.clientSearchText ? ` · ${pendingRestorableDraft.clientSearchText}` : ''}).
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRestoreSavedDraft}
                      className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-extrabold text-[11px] cursor-pointer transition"
                    >
                      Ripristina Bozza
                    </button>
                    <button
                      type="button"
                      onClick={clearQuoteDraftStorage}
                      className="px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg font-bold text-[11px] cursor-pointer transition"
                    >
                      Scarta
                    </button>
                  </div>
                </div>
              )}

              {/* Pannello Controllo Numerazione Preventivo & Competenza Annuale (Gestione Nuovo Anno / Fine Dicembre) */}
              {!isCreatingRevision && (
                <div className="bg-slate-50/90 border border-slate-200 rounded-xl p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        🔢 Numerazione Preventivo & Anno di Competenza
                      </span>
                      <span className="text-[11px] bg-blue-100 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-full font-mono font-bold">
                        {(() => {
                          const info = getQuoteCounterInfo(quoteAnnoNumerazione, editingPreventivo?.id);
                          return info.maxExisting === 0
                            ? `Serie ${quoteAnnoNumerazione}: Riparte da #001`
                            : `Serie ${quoteAnnoNumerazione}: Ultimo #${String(info.maxExisting).padStart(3, '0')} → Prossimo #${String(info.nextNum).padStart(3, '0')}`;
                        })()}
                      </span>
                    </div>

                    {/* Pulsanti Rapidi Scelta Serie Anno (es. 2025 / 2026 / 2027) */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1].map(y => {
                        const isSelectedYear = quoteAnnoNumerazione === y;
                        const isNextYear = y === new Date().getFullYear() + 1;
                        return (
                          <button
                            key={y}
                            type="button"
                            onClick={() => {
                              setQuoteAnnoNumerazione(y);
                              if (!isQuoteCodiceManual) {
                                setQuoteCustomCodice(getQuoteCounterInfo(y, editingPreventivo?.id).suggestedCode);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11.5px] font-extrabold transition cursor-pointer border ${
                              isSelectedYear
                                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                : isNextYear
                                ? 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                            title={isNextYear ? `Emetti preventivo con numerazione del nuovo anno ${y} (riparte da PREV-${y}-001 anche se emesso a fine dicembre ${y - 1})` : `Usa numerazione anno ${y}`}
                          >
                            {isNextYear ? `✨ Serie ${y} (Nuovo Anno)` : `Serie ${y}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    {/* Selettore Anno Numerazione */}
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                        Anno Numerazione
                      </label>
                      <select
                        value={quoteAnnoNumerazione}
                        onChange={(e) => {
                          const y = parseInt(e.target.value, 10);
                          if (!isNaN(y)) {
                            setQuoteAnnoNumerazione(y);
                            if (!isQuoteCodiceManual) {
                              setQuoteCustomCodice(getQuoteCounterInfo(y, editingPreventivo?.id).suggestedCode);
                            }
                          }
                        }}
                        className="w-full px-2.5 py-1.5 text-[13px] font-bold bg-white border border-slate-300 rounded-lg text-slate-800 focus:border-blue-500 focus:outline-none cursor-pointer"
                      >
                        {anniNumerazionePreventivi.map(y => (
                          <option key={y} value={y}>
                            Anno {y} {y === new Date().getFullYear() + 1 ? '(Nuovo Anno)' : y === new Date().getFullYear() ? '(Corrente)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Data Emissione Documento */}
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                        Data Emissione Offerta
                      </label>
                      <input
                        type="date"
                        value={quoteDataCreazione}
                        onChange={(e) => setQuoteDataCreazione(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-[13px] font-bold bg-white border border-slate-300 rounded-lg text-slate-800 focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    {/* Codice Preventivo (Auto o Manuale) */}
                    <div className="sm:col-span-5">
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] font-bold text-slate-500 uppercase">
                          Codice Preventivo
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            if (isQuoteCodiceManual) {
                              setIsQuoteCodiceManual(false);
                              setQuoteCustomCodice(getQuoteCounterInfo(quoteAnnoNumerazione, editingPreventivo?.id).suggestedCode);
                            } else {
                              setIsQuoteCodiceManual(true);
                              if (!quoteCustomCodice) {
                                setQuoteCustomCodice(getQuoteCounterInfo(quoteAnnoNumerazione, editingPreventivo?.id).suggestedCode);
                              }
                            }
                          }}
                          className="text-[11px] font-bold text-blue-600 hover:text-blue-800 underline cursor-pointer"
                        >
                          {isQuoteCodiceManual ? '🔄 Ricalcola Automatico' : '✏️ Modifica Manuale'}
                        </button>
                      </div>
                      <input
                        type="text"
                        value={isQuoteCodiceManual ? quoteCustomCodice : (editingPreventivo && !isQuoteCodiceManual && quoteAnnoNumerazione === (editingPreventivo.codice?.match(/PREV-(\d{4})-/i) ? parseInt(editingPreventivo.codice.match(/PREV-(\d{4})-/i)![1], 10) : quoteAnnoNumerazione) ? editingPreventivo.codice : getQuoteCounterInfo(quoteAnnoNumerazione, editingPreventivo?.id).suggestedCode)}
                        readOnly={!isQuoteCodiceManual}
                        onChange={(e) => {
                          setIsQuoteCodiceManual(true);
                          setQuoteCustomCodice(e.target.value);
                        }}
                        className={`w-full px-2.5 py-1.5 text-[13px] font-mono font-black rounded-lg border outline-none ${
                          isQuoteCodiceManual
                            ? 'bg-white border-amber-400 text-slate-900 ring-1 ring-amber-300'
                            : 'bg-blue-50/60 border-blue-200 text-blue-900 cursor-default'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Nota esplicativa emissione fine dicembre */}
                  {quoteDataCreazione && parseInt(quoteDataCreazione.substring(0, 4), 10) < quoteAnnoNumerazione && (
                    <div className="text-[10.5px] bg-indigo-50 border border-indigo-200 text-indigo-900 px-3 py-1.5 rounded-lg font-medium flex items-center gap-2">
                      <span>✨</span>
                      <span>
                        <strong>Emissione Anticipata Nuovo Anno:</strong> Il preventivo ha data di emissione nel <strong>{quoteDataCreazione.split('-').reverse().join('/')}</strong> ma viene numerato nella serie <strong>{quoteAnnoNumerazione}</strong> (ripartendo da 001 per il nuovo anno).
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Box Cliente */}
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                  Cliente Committente
                </label>
                
                <div className="relative">
                  <div className="flex gap-1 items-center">
                    <div className="relative flex-1">
                      <input
                        type="text"
                        value={clientSearchText}
                        onChange={(e) => {
                          setClientSearchText(e.target.value);
                          setIsClientDropdownOpen(true);
                          if (!e.target.value.trim()) {
                            setQuoteClienteId('');
                          }
                        }}
                        onFocus={(e) => {
                          e.target.select();
                          setIsClientDropdownOpen(true);
                        }}
                        placeholder="Digita le iniziali o il nome per cercare il cliente..."
                        className="w-full pl-3 pr-16 py-2 text-sm border border-slate-200 rounded-lg bg-white font-bold text-slate-700 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none"
                      />
                      {clientSearchText && (
                        <button
                          type="button"
                          onClick={() => {
                            setClientSearchText('');
                            setQuoteClienteId('');
                            setIsClientDropdownOpen(true);
                          }}
                          className="absolute right-8 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-1 rounded-full hover:bg-slate-100"
                          title="Svuota selezione"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsClientDropdownOpen(!isClientDropdownOpen)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-1 rounded-full hover:bg-slate-100"
                      >
                        <ChevronDown className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {isClientDropdownOpen && (
                    <>
                      {/* Backdrop per chiusura al click fuori */}
                      <div 
                        className="fixed inset-0 z-40 cursor-default" 
                        onClick={() => setIsClientDropdownOpen(false)} 
                      />
                      
                      <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg z-50 py-1 font-sans">
                        {(() => {
                          const selectedClient = clients.find(c => c.id === quoteClienteId);
                          const isExactMatch = selectedClient && clientSearchText === selectedClient.denominazione;
                          const query = isExactMatch ? "" : clientSearchText.toLowerCase().trim();
                          
                          const filtered = clients.filter(c => {
                            if (!c) return false;
                            if (!query) return true;
                            return (
                              (c.denominazione || '').toLowerCase().includes(query) ||
                              (c.nome && c.nome.toLowerCase().includes(query)) ||
                              (c.cognome && c.cognome.toLowerCase().includes(query)) ||
                              (c.partitaIva && c.partitaIva.toLowerCase().includes(query)) ||
                              (c.codiceFiscale && c.codiceFiscale.toLowerCase().includes(query))
                            );
                          });

                          // Ordina per dare priorità a chi inizia con le lettere digitate
                          if (query) {
                            filtered.sort((a, b) => {
                              const aDen = (a.denominazione || '').toLowerCase();
                              const bDen = (b.denominazione || '').toLowerCase();
                              const aStarts = aDen.startsWith(query);
                              const bStarts = bDen.startsWith(query);
                              if (aStarts && !bStarts) return -1;
                              if (!aStarts && bStarts) return 1;
                              return (a.denominazione || '').localeCompare(b.denominazione || '');
                            });
                          } else {
                            filtered.sort((a, b) => (a.denominazione || '').localeCompare(b.denominazione || ''));
                          }

                          if (filtered.length === 0) {
                            return (
                              <div className="px-3 py-2.5 text-xs text-slate-500 italic text-center">
                                Nessun cliente trovato per "{clientSearchText}"
                              </div>
                            );
                          }

                          return filtered.map(c => {
                            const isSelected = c.id === quoteClienteId;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => {
                                  setQuoteClienteId(c.id);
                                  setClientSearchText(c.denominazione);
                                  setIsClientDropdownOpen(false);
                                  if (isIntermediaryClientType(c)) {
                                    setIsPreventivoPerContoTerzi(true);
                                    setFatturazioneACaricoClienteFinale(true);
                                  } else if (!clienteFinaleId) {
                                    setIsPreventivoPerContoTerzi(false);
                                    setFatturazioneACaricoClienteFinale(false);
                                  }
                                }}
                                className={`w-full text-left px-3 py-2 text-xs flex flex-col gap-0.5 hover:bg-blue-50 transition cursor-pointer border-b border-slate-50 last:border-0 ${
                                  isSelected ? 'bg-blue-50/70 border-l-2 border-l-blue-600 font-extrabold text-blue-900' : 'text-slate-700 font-medium'
                                }`}
                              >
                                <span className={`text-xs ${isSelected ? 'text-blue-950 font-black' : 'text-slate-950 font-bold'}`}>
                                  {c.denominazione}
                                </span>
                                {(c.nome || c.cognome) && (
                                  <span className="text-[10px] text-slate-500 font-medium italic">
                                    Referente: {c.nome || ''} {c.cognome || ''}
                                  </span>
                                )}
                                <span className="text-[9px] text-slate-400 font-mono">
                                  P.IVA: {c.partitaIva} {c.comune ? `| Comune: ${c.comune}` : ''}
                                </span>
                              </button>
                            );
                          });
                        })()}
                      </div>
                    </>
                  )}
                </div>

                {(() => {
                  const selClient = clients.find(c => c.id === quoteClienteId);
                  if (!selClient) return null;
                  return (
                    <div className="mt-2.5 p-3 bg-emerald-50/15 border border-emerald-100 rounded-lg flex flex-col gap-1.5 animate-fadeIn">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded uppercase tracking-wider">
                          Dati Anagrafica Connessi
                        </span>
                        <span className="text-[11px] text-slate-400 font-medium">ID: {selClient.id}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[13px] text-slate-700 pt-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-400">Referente:</span>
                          <span className="text-slate-800 font-extrabold">
                            {selClient.nome || selClient.cognome ? `${selClient.nome || ''} ${selClient.cognome || ''}` : 'Nessuno'}
                          </span>
                        </div>
                        {selClient.email && (
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="font-semibold text-slate-400">Mail:</span>
                            <span className="text-blue-600 hover:underline truncate font-bold font-sans" title={selClient.email}>
                              {selClient.email}
                            </span>
                          </div>
                        )}
                        {selClient.telefono && (
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-400">Tel:</span>
                            <span className="text-slate-800 font-mono font-bold">{selClient.telefono}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 sm:col-span-2">
                          <span className="font-semibold text-slate-400">Sede:</span>
                          <span className="text-slate-700 font-medium truncate" title={`${selClient.indirizzo || ''} ${selClient.comune || ''}`}>
                            {selClient.indirizzo ? `${selClient.indirizzo}${selClient.comune ? `, ${selClient.comune}` : ''}` : 'Nessuna sede registrata'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Sezione Semplificata: Preventivo per conto di Condominio / Cliente Finale */}
                {(() => {
                  const quoteHolderClient = clients.find(c => c.id === quoteClienteId);
                  const finalCondoClient = clienteFinaleId ? clients.find(c => c.id === clienteFinaleId) : undefined;
                  const isContoTerziActive = isPreventivoPerContoTerzi || fatturazioneACaricoClienteFinale;

                  return (
                    <div className={`p-3 rounded-xl border space-y-2.5 mt-3 transition-colors ${
                      isContoTerziActive
                        ? 'bg-indigo-50/75 border-indigo-300'
                        : 'bg-slate-50 border-slate-200'
                    }`}>
                      {/* Unico interruttore semplice (si attiva anche da solo scegliendo un Amministratore / Commercialista) */}
                      <label className="flex items-start gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={isContoTerziActive}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setIsPreventivoPerContoTerzi(checked);
                            setFatturazioneACaricoClienteFinale(checked);
                            if (!checked) {
                              setClienteFinaleId('');
                              setClienteFinaleSearchText('');
                            }
                          }}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                        <div className="leading-snug flex-1">
                          <span className="font-extrabold text-indigo-950 block text-[13px]">
                            🏢 Preventivo per conto di Condominio / Cliente (paga e riceve il RdP il Condominio/Cliente)
                          </span>
                          <span className="text-[11.5px] text-slate-600 block mt-0.5">
                            {isIntermediaryClientType(quoteHolderClient)
                              ? 'Attivato automaticamente perché l’intestatario del preventivo è un Amministratore / Commercialista / Studio.'
                              : 'Spunta se il preventivo è intestato a un Amministratore di Condominio o Commercialista ma fattura e RdP andranno al Condominio/Cliente.'}
                          </span>
                        </div>
                      </label>

                      {isContoTerziActive && (
                        <div className="space-y-2.5 pt-2 border-t border-indigo-200/80">
                          {/* Selettore unico del Condominio / Cliente Finale (opzionale se vale per più condomini) */}
                          <div className="relative">
                            <label className="block text-[11.5px] font-extrabold text-indigo-950 uppercase mb-1">
                              Condominio / Cliente che paga e riceve il RdP (Opzionale — lascia vuoto se vale per più condomini)
                            </label>
                            <div className="relative">
                              <input
                                type="text"
                                value={clienteFinaleSearchText}
                                onChange={(e) => {
                                  setClienteFinaleSearchText(e.target.value);
                                  setIsClienteFinaleDropdownOpen(true);
                                  if (!e.target.value.trim()) {
                                    setClienteFinaleId('');
                                  }
                                }}
                                onFocus={(e) => {
                                  e.target.select();
                                  setIsClienteFinaleDropdownOpen(true);
                                }}
                                placeholder="Lascia vuoto per scegliere in Accettazione, oppure cerca un Condominio/Cliente..."
                                className="w-full pl-3 pr-14 py-1.5 text-[13px] border border-indigo-300 bg-white rounded-lg font-bold text-slate-800 focus:border-indigo-600 focus:ring-1 focus:ring-indigo-500 outline-none"
                              />
                              {clienteFinaleSearchText && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setClienteFinaleSearchText('');
                                    setClienteFinaleId('');
                                    setIsClienteFinaleDropdownOpen(true);
                                  }}
                                  className="absolute right-7 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-0.5 rounded-full hover:bg-slate-100"
                                  title="Svuota (scegli il Condominio in Accettazione)"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setIsClienteFinaleDropdownOpen(!isClienteFinaleDropdownOpen)}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-0.5 rounded-full hover:bg-slate-100"
                              >
                                <ChevronDown className="h-4 w-4" />
                              </button>
                            </div>

                            {isClienteFinaleDropdownOpen && (
                              <>
                                <div className="fixed inset-0 z-40 cursor-default" onClick={() => setIsClienteFinaleDropdownOpen(false)} />
                                <div className="absolute left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg z-50 py-1 text-xs font-sans">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setClienteFinaleId('');
                                      setClienteFinaleSearchText('');
                                      setIsClienteFinaleDropdownOpen(false);
                                    }}
                                    className={`w-full text-left px-3 py-2 italic hover:bg-indigo-50 border-b border-slate-100 cursor-pointer ${!clienteFinaleId ? 'bg-indigo-50/70 font-extrabold text-indigo-900' : 'text-slate-600'}`}
                                  >
                                    ✨ Sceglierò il Condominio / Cliente direttamente all&apos;Accettazione del campione (valido per più condomini)
                                  </button>
                                  {(() => {
                                    const query = clienteFinaleSearchText.toLowerCase().trim();
                                    const list = clients
                                      .filter(c => c && c.id !== quoteClienteId)
                                      .sort((a, b) => {
                                        const aLinked = a.studioIntermediarioId === quoteClienteId;
                                        const bLinked = b.studioIntermediarioId === quoteClienteId;
                                        if (aLinked && !bLinked) return -1;
                                        if (!aLinked && bLinked) return 1;
                                        return (a.denominazione || '').localeCompare(b.denominazione || '');
                                      });
                                    const filtered = list.filter(c => {
                                      if (!query) return true;
                                      return (
                                        (c.denominazione || '').toLowerCase().includes(query) ||
                                        (c.nome && c.nome.toLowerCase().includes(query)) ||
                                        (c.cognome && c.cognome.toLowerCase().includes(query)) ||
                                        (c.partitaIva && c.partitaIva.toLowerCase().includes(query)) ||
                                        (c.codiceFiscale && c.codiceFiscale.toLowerCase().includes(query))
                                      );
                                    });
                                    if (filtered.length === 0) {
                                      return <div className="px-3 py-2 text-slate-400 italic text-center text-[11px]">Nessun cliente trovato per &quot;{clienteFinaleSearchText}&quot;</div>;
                                    }
                                    return filtered.map(c => {
                                      const isSelected = c.id === clienteFinaleId;
                                      const isLinkedToStudio = c.studioIntermediarioId === quoteClienteId;
                                      return (
                                        <button
                                          key={c.id}
                                          type="button"
                                          onClick={() => {
                                            setClienteFinaleId(c.id);
                                            setClienteFinaleSearchText(c.denominazione);
                                            setIsClienteFinaleDropdownOpen(false);
                                            if (!quoteDestinatarioFinale || quoteDestinatarioFinale === 'Stesso Committente') {
                                              setQuoteDestinatarioFinale(c.denominazione);
                                              setDestinatarioSearchText(c.denominazione);
                                            }
                                          }}
                                          className={`w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-indigo-50 transition cursor-pointer border-b border-slate-50 last:border-0 ${isSelected ? 'bg-indigo-50 font-bold text-indigo-950' : 'text-slate-700'}`}
                                        >
                                          <div>
                                            <span className="font-extrabold text-xs block">{c.denominazione}</span>
                                            {c.comune && <span className="text-[9.5px] text-slate-400 font-medium">{c.comune}</span>}
                                          </div>
                                          {isLinkedToStudio && (
                                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[9px] font-extrabold shrink-0">
                                              ⭐ Collegato allo Studio
                                            </span>
                                          )}
                                        </button>
                                      );
                                    });
                                  })()}
                                </div>
                              </>
                            )}
                          </div>

                          {/* Riepilogo visivo immediato dei 3 ruoli */}
                          <div className="bg-white/95 border border-indigo-200 rounded-lg px-3 py-2 text-[11px] grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <span className="text-[9.5px] font-bold uppercase text-slate-400 block">📄 Preventivo intestato a:</span>
                              <strong className="text-slate-900">{quoteHolderClient?.denominazione || 'Seleziona sopra'}</strong>
                            </div>
                            <div>
                              <span className="text-[9.5px] font-bold uppercase text-emerald-700 block">💳 Chi paga (Fattura) &amp; RdP:</span>
                              <strong className="text-emerald-900">
                                {finalCondoClient
                                  ? finalCondoClient.denominazione
                                  : 'Condominio / Cliente scelto in Accettazione'}
                              </strong>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Selettori rapidi prove con scelta categoria preventiva */}
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase">
                      Filtra per Area/Categoria:
                    </label>
                    <p className="text-[11px] text-slate-400">Scegli la categoria prima di selezionare le prove</p>
                  </div>
                  <select
                    value={quoteCategoryFilter}
                    onChange={(e) => setQuoteCategoryFilter(e.target.value)}
                    className="text-[13px] font-bold bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-705 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer min-w-[200px]"
                  >
                    <option value="Tutte">📂 Tutte le Categorie ({prove.length})</option>
                    {Array.from(new Set(prove.map(p => p.categoriaMerceologica))).map(cat => (
                      <option key={cat} value={cat}>🔬 {cat}</option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-slate-100">
                  <span className="block text-xs font-black text-slate-500 uppercase tracking-wide">
                    Matrice / Nome Gruppo (Opzionale):
                  </span>
                  <div className="relative min-w-[240px]">
                    <input
                      type="text"
                      placeholder="es. Acqua di prima pioggia"
                      value={activeGruppoName}
                      onChange={(e) => setActiveGruppoName(e.target.value)}
                      className="w-full px-2.5 py-1 text-[13px] bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 font-bold text-slate-705 placeholder-slate-400"
                      title="Digita un nome per raggruppare le prove che aggiungerai da ora in poi (es. per matrice diversa o per scarichi diversi)."
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-slate-100">
                  <span className="block text-xs font-black text-slate-500 uppercase tracking-wide">
                    Cerca Parametri Analitici:
                  </span>
                  <div className="relative min-w-[240px]">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 text-slate-400 pointer-events-none">
                      <Search className="h-3 w-3" />
                    </span>
                    <input
                      type="text"
                      placeholder="Cerca per nome, metodo..."
                      value={quoteSearchTerm}
                      onChange={(e) => setQuoteSearchTerm(e.target.value)}
                      className="w-full pl-7.5 pr-7 py-1 text-[13px] bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500 font-bold text-slate-705 placeholder-slate-400"
                    />
                    {quoteSearchTerm && (
                      <button
                        type="button"
                        onClick={() => setQuoteSearchTerm('')}
                        className="absolute inset-y-0 right-0 flex items-center pr-2 text-slate-400 hover:text-slate-700 font-bold cursor-pointer text-[11px]"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                <span className="block text-[13px] font-bold text-slate-500 uppercase mb-2">
                  Aggiungi Prove Analitiche Individuali
                </span>
                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg p-2 bg-slate-50/50 space-y-1">
                  {deduplicateProveForSelection(prove, selectedQuoteProve.map(x => x.provaId))
                    .filter(pr => quoteCategoryFilter === 'Tutte' || pr.categoriaMerceologica === quoteCategoryFilter)
                    .filter(pr => {
                      if (!quoteSearchTerm) return true;
                      const term = quoteSearchTerm.toLowerCase();
                      return (
                        pr.nome.toLowerCase().includes(term) ||
                        (pr.metodoAnalitico && pr.metodoAnalitico.toLowerCase().includes(term)) ||
                        pr.categoriaMerceologica.toLowerCase().includes(term)
                      );
                    })
                    .map(pr => (
                      <div
                        key={pr.id}
                        onClick={() => handleAddProvaToQuote(pr.id)}
                        className={`flex justify-between items-center p-2 rounded hover:bg-white border cursor-pointer transition text-[13px] ${
                          pr.accreditataAccredia 
                            ? 'border-emerald-100/50 hover:border-emerald-300 bg-emerald-50/15' 
                            : 'border-transparent hover:border-slate-100'
                        }`}
                      >
                        <div className="font-semibold text-slate-705 flex items-center gap-1.5">
                          <span>
                            {pr.nome}
                            {!pr.accreditataAccredia && (
                              <sup className="text-slate-700 font-black ml-0.5 text-[9.5px]" title="Prova NON accreditata da ACCREDIA">*</sup>
                            )}
                          </span>
                          {pr.accreditataAccredia && (
                            <span className="px-1.5 py-0.2 bg-emerald-100/70 border border-emerald-300 text-emerald-800 rounded font-black text-[9px] uppercase tracking-wider" title="Metodo Accreditato ACCREDIA">
                              🛡️ Accredia
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-slate-400 font-mono text-[11.5px]">({pr.categoriaMerceologica})</span>
                          <span className="text-emerald-700 font-bold">€{pr.prezzoListino.toFixed(2)}</span>
                          <span className="text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded text-[10.5px] font-bold">+ Aggiungi</span>
                        </div>
                      </div>
                    ))}
                  {prove
                    .filter(pr => quoteCategoryFilter === 'Tutte' || pr.categoriaMerceologica === quoteCategoryFilter)
                    .filter(pr => {
                      if (!quoteSearchTerm) return true;
                      const term = quoteSearchTerm.toLowerCase();
                      return (
                        pr.nome.toLowerCase().includes(term) ||
                        (pr.metodoAnalitico && pr.metodoAnalitico.toLowerCase().includes(term)) ||
                        pr.categoriaMerceologica.toLowerCase().includes(term)
                      );
                    }).length === 0 && (
                    <div className="text-center py-8 text-slate-400 text-[13px] font-semibold">
                      ❌ Nessuna prova analitica corrispondente ai filtri o alle parole cercate.
                    </div>
                  )}
                </div>
              </div>

              {/* Selettori rapidi pacchetti */}
              {pacchetti.length > 0 && (
                <div>
                  <span className="block text-[13px] font-bold text-slate-500 uppercase mb-2">
                    Oppure Seleziona un Pacchetto Preformato (Scontato)
                  </span>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {pacchetti.map(pa => (
                      <div
                        key={pa.id}
                        onClick={() => handleAddPacchettoToQuote(pa.id)}
                        className="bg-purple-50/40 hover:bg-purple-50/90 border border-purple-100 rounded-lg p-3 cursor-pointer transition text-[13px] flex justify-between items-center"
                      >
                        <div>
                          <div className="font-bold text-purple-950">{pa.nome}</div>
                          <div className="text-[11.5px] text-purple-600 mt-1">{pa.proveIds.length} prove incluse</div>
                        </div>
                        <div className="text-right">
                          <div className="font-extrabold text-purple-800">€{pa.prezzoScontato.toFixed(2)}</div>
                          <span className="text-[10.5px] bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded font-bold">Aggiungi</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* NOTE DEL PREVENTIVO E NOTA QUALITÀ */}
              <div className="space-y-3 bg-slate-50/80 p-3.5 rounded-xl border border-slate-200">
                <div className="flex justify-between items-center">
                  <label className="block text-[13px] font-bold text-slate-700 uppercase">
                    📝 Note Specifiche dell&apos;Offerta (Opzionali)
                  </label>
                  {presetNotesTemplates.length > 0 && (
                    <select
                      onChange={(e) => {
                        if (e.target.value) {
                          setQuoteNotes(prev => prev ? `${prev}\n${e.target.value}` : e.target.value);
                          e.target.value = '';
                        }
                      }}
                      defaultValue=""
                      className="text-[11.5px] bg-white border border-slate-200 rounded px-2 py-0.5 text-slate-600 font-bold cursor-pointer"
                    >
                      <option value="" disabled>+ Inserisci Nota Predefinita</option>
                      {presetNotesTemplates.map((tpl, tIdx) => (
                        <option key={tIdx} value={tpl}>{tpl.slice(0, 45)}...</option>
                      ))}
                    </select>
                  )}
                </div>
                <textarea
                  rows={2}
                  placeholder="Inserisci eventuali note o istruzioni speciali per il cliente o per il laboratorio..."
                  value={quoteNotes}
                  onChange={(e) => setQuoteNotes(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-slate-300 bg-white rounded-lg focus:ring-1 focus:ring-blue-500 focus:outline-none"
                />

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                    Nota di Qualità Personalizzata (ACCREDIA / Metodi):
                  </label>
                  <input
                    type="text"
                    placeholder="es. Le prove contrassegnate non sono accreditate ACCREDIA."
                    value={quoteQualityNote}
                    onChange={(e) => setQuoteQualityNote(e.target.value)}
                    className="w-full px-3 py-1.5 text-[13px] border border-slate-300 bg-white rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* MODALITÀ, CLAUSOLE E CONDIZIONI GENERALI DI FORNITURA (Richiesta Utente) */}
              <div className="bg-slate-50/90 border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                <button
                  type="button"
                  onClick={() => setIsConditionsExpanded(!isConditionsExpanded)}
                  className="w-full p-3.5 flex items-center justify-between text-left hover:bg-slate-100/80 transition cursor-pointer bg-slate-100/50"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="p-1.5 bg-emerald-600 text-white rounded-lg text-xs shadow-2xs">💼</span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-slate-800 uppercase tracking-wider">
                          Modalità e Condizioni di Fornitura
                        </span>
                        <span className="text-[10px] bg-emerald-100 text-emerald-800 font-black px-2 py-0.5 rounded-full border border-emerald-200">
                          Precaricate dall&apos;Archivio
                        </span>
                      </div>
                      <p className="text-[10.5px] text-slate-500 m-0 mt-0.5">
                        Tutte le clausole e indicazioni standard sono già applicate alla proposta. Clicca per {isConditionsExpanded ? 'comprimere' : 'espandere e personalizzare'}.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <span className="text-[10px] font-bold uppercase">{isConditionsExpanded ? 'Chiudi' : 'Mostra'}</span>
                    {isConditionsExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </div>
                </button>

                {isConditionsExpanded && (
                  <div className="p-4 space-y-4 border-t border-slate-200 bg-white/70 animate-fadeIn text-xs">
                    
                    {/* Preset Rapidi per Tipologia Committente */}
                    <div className="p-2.5 bg-emerald-50/70 rounded-lg border border-emerald-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="font-extrabold text-[10.5px] text-emerald-950 uppercase tracking-wider block">
                          ⚡ Profili Rapidi Condizioni per Tipologia Cliente:
                        </span>
                        <span className="text-[10px] text-emerald-700 font-medium">
                          Imposta con un click Validità, Pagamento, Consegna e Invio RdP
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleApplyConditionsPreset('azienda_standard', false)}
                          className="px-2 py-1 bg-white hover:bg-emerald-600 text-emerald-900 hover:text-white border border-emerald-300 rounded text-[10px] font-bold transition cursor-pointer shadow-2xs"
                        >
                          🏢 Azienda 30gg
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplyConditionsPreset('ente_pubblico', false)}
                          className="px-2 py-1 bg-white hover:bg-blue-600 text-blue-900 hover:text-white border border-blue-300 rounded text-[10px] font-bold transition cursor-pointer shadow-2xs"
                        >
                          🏛️ Ente Pubblico / PA
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplyConditionsPreset('privato_consegna', false)}
                          className="px-2 py-1 bg-white hover:bg-amber-600 text-amber-900 hover:text-white border border-amber-300 rounded text-[10px] font-bold transition cursor-pointer shadow-2xs"
                        >
                          👤 Privato / Consegna
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplyConditionsPreset('studio_tecnico', false)}
                          className="px-2 py-1 bg-white hover:bg-purple-600 text-purple-900 hover:text-white border border-purple-300 rounded text-[10px] font-bold transition cursor-pointer shadow-2xs"
                        >
                          📐 Studio Tecnico
                        </button>
                      </div>
                    </div>
                    {presetFeedbackMsg && (
                      <div className="px-3 py-1.5 bg-emerald-100 border border-emerald-300 text-emerald-900 rounded-lg text-[11px] font-bold flex items-center gap-1.5 animate-fadeIn">
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                        <span>{presetFeedbackMsg}</span>
                      </div>
                    )}

                    {/* 1. Intestazione & Validità */}
                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80 space-y-2.5">
                      <span className="font-extrabold text-[11px] text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                        <span>✍️</span> 1. Intestazione & Validità Proposta
                      </span>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase">Oggetto dell&apos;Offerta</label>
                            {quoteOggetto.trim() && !opzioniOggetto.includes(quoteOggetto.trim()) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextList = [...opzioniOggetto, quoteOggetto.trim()];
                                  setOpzioniOggetto(nextList);
                                  persistClauseSettingImmediate('lab_opzioni_oggetto', JSON.stringify(nextList));
                                }}
                                className="text-[9.5px] font-extrabold text-emerald-700 hover:text-emerald-900 hover:underline cursor-pointer"
                                title="Salva questo oggetto nell'Archivio Modelli per riutilizzarlo"
                              >
                                💾 Salva in archivio
                              </button>
                            )}
                          </div>
                          <select
                            value={opzioniOggetto.includes(quoteOggetto) ? quoteOggetto : '__CUSTOM__'}
                            onChange={(e) => {
                              if (e.target.value !== '__CUSTOM__') {
                                setQuoteOggetto(e.target.value);
                              }
                            }}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 bg-white rounded-lg font-medium text-slate-700 focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                          >
                            <option value="">— Ometti oggetto dalla stampa —</option>
                            {opzioniOggetto.map((opt, i) => (
                              <option key={i} value={opt}>{opt}</option>
                            ))}
                            {quoteOggetto && !opzioniOggetto.includes(quoteOggetto) && (
                              <option value="__CUSTOM__">✏️ Testo personalizzato (vedi sotto)</option>
                            )}
                          </select>
                          <input
                            type="text"
                            value={quoteOggetto}
                            onChange={(e) => setQuoteOggetto(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 bg-white rounded-lg font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500"
                            placeholder="Oppure personalizza il testo dell'oggetto..."
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">Validità Offerta</label>
                          <select
                            value={quoteValidita}
                            onChange={(e) => setQuoteValidita(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 bg-white rounded-lg font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                          >
                            <option value="">— Ometti validità dalla stampa —</option>
                            {opzioniValidita.map((opt, i) => (
                              <option key={i} value={opt}>{opt}</option>
                            ))}
                            {quoteValidita && !opzioniValidita.includes(quoteValidita) && (
                              <option value={quoteValidita}>{quoteValidita}</option>
                            )}
                          </select>
                        </div>
                        <div className="md:col-span-2 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase">Formula Introduttiva / Premessa</label>
                            {quotePremessa.trim() && !opzioniPremessa.includes(quotePremessa.trim()) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextList = [...opzioniPremessa, quotePremessa.trim()];
                                  setOpzioniPremessa(nextList);
                                  persistClauseSettingImmediate('lab_opzioni_premessa', JSON.stringify(nextList));
                                }}
                                className="text-[9.5px] font-extrabold text-emerald-700 hover:text-emerald-900 hover:underline cursor-pointer"
                                title="Salva questa formula introduttiva nell'Archivio Modelli per riutilizzarla"
                              >
                                💾 Salva in archivio
                              </button>
                            )}
                          </div>
                          <select
                            value={opzioniPremessa.includes(quotePremessa) ? quotePremessa : '__CUSTOM__'}
                            onChange={(e) => {
                              if (e.target.value !== '__CUSTOM__') {
                                setQuotePremessa(e.target.value);
                              }
                            }}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 bg-white rounded-lg font-medium text-slate-700 focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                          >
                            <option value="">— Ometti premessa dalla stampa —</option>
                            {opzioniPremessa.map((opt, i) => (
                              <option key={i} value={opt}>
                                {opt.length > 110 ? `${opt.slice(0, 110)}...` : opt}
                              </option>
                            ))}
                            {quotePremessa && !opzioniPremessa.includes(quotePremessa) && (
                              <option value="__CUSTOM__">✏️ Testo personalizzato (vedi sotto)</option>
                            )}
                          </select>
                          <textarea
                            rows={2}
                            value={quotePremessa}
                            onChange={(e) => setQuotePremessa(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 bg-white rounded-lg text-slate-700 focus:ring-1 focus:ring-emerald-500"
                            placeholder="Oppure personalizza la premessa offerta..."
                          />
                        </div>
                      </div>
                    </div>

                    {/* 2. Operatività & Campionamento */}
                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80 space-y-2.5">
                      <span className="font-extrabold text-[11px] text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                        <span>🧪</span> 2. Operatività & Campionamento
                      </span>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Metodo di Campionamento</label>
                          <select
                            value={quoteCampionamento}
                            onChange={(e) => setQuoteCampionamento(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 bg-white rounded-lg font-medium text-slate-800 focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                          >
                            <option value="">— Ometti dalla stampa —</option>
                            {opzioniCampionamento.map((opt, i) => (
                              <option key={i} value={opt}>{opt}</option>
                            ))}
                            {quoteCampionamento && !opzioniCampionamento.includes(quoteCampionamento) && (
                              <option value={quoteCampionamento}>{quoteCampionamento}</option>
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Quantità Minima Campione</label>
                          <select
                            value={quoteQuantitaCampione}
                            onChange={(e) => setQuoteQuantitaCampione(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 bg-white rounded-lg font-medium text-slate-800 focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                          >
                            <option value="">— Ometti dalla stampa —</option>
                            {opzioniQuantitaCampione.map((opt, i) => (
                              <option key={i} value={opt}>{opt}</option>
                            ))}
                            {quoteQuantitaCampione && !opzioniQuantitaCampione.includes(quoteQuantitaCampione) && (
                              <option value={quoteQuantitaCampione}>{quoteQuantitaCampione}</option>
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Materiali Forniti</label>
                          <select
                            value={quoteMaterialiCampionamento}
                            onChange={(e) => setQuoteMaterialiCampionamento(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 bg-white rounded-lg font-medium text-slate-800 focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                          >
                            <option value="">— Ometti dalla stampa —</option>
                            {opzioniMaterialiCampionamento.map((opt, i) => (
                              <option key={i} value={opt}>{opt}</option>
                            ))}
                            {quoteMaterialiCampionamento && !opzioniMaterialiCampionamento.includes(quoteMaterialiCampionamento) && (
                              <option value={quoteMaterialiCampionamento}>{quoteMaterialiCampionamento}</option>
                            )}
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* 3. Consegna, Invio RdP & Subappalto */}
                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80 space-y-2.5">
                      <span className="font-extrabold text-[11px] text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                        <span>🚚</span> 3. Consegna Risultati & Invio RdP
                      </span>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Tempi di Consegna Risultati</label>
                          <select
                            value={quoteTempoConsegna}
                            onChange={(e) => setQuoteTempoConsegna(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 bg-white rounded-lg font-medium text-slate-800 focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                          >
                            <option value="">— Ometti dalla stampa —</option>
                            {opzioniTempoConsegna.map((opt, i) => (
                              <option key={i} value={opt}>{opt}</option>
                            ))}
                            {quoteTempoConsegna && !opzioniTempoConsegna.includes(quoteTempoConsegna) && (
                              <option value={quoteTempoConsegna}>{quoteTempoConsegna}</option>
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Modalità Invio Rapporto di Prova</label>
                          <select
                            value={quoteInvioRapporto}
                            onChange={(e) => setQuoteInvioRapporto(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 bg-white rounded-lg font-medium text-slate-800 focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                          >
                            <option value="">— Ometti dalla stampa —</option>
                            {opzioniInvioRapporto.map((opt, i) => (
                              <option key={i} value={opt}>{opt}</option>
                            ))}
                            {quoteInvioRapporto && !opzioniInvioRapporto.includes(quoteInvioRapporto) && (
                              <option value={quoteInvioRapporto}>{quoteInvioRapporto}</option>
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Esecuzione / Subappalto</label>
                          <select
                            value={quoteProvaSubappaltata}
                            onChange={(e) => setQuoteProvaSubappaltata(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 bg-white rounded-lg font-medium text-slate-800 focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                          >
                            <option value="">— Ometti dalla stampa —</option>
                            {opzioniProvaSubappaltata.map((opt, i) => (
                              <option key={i} value={opt}>{opt}</option>
                            ))}
                            {quoteProvaSubappaltata && !opzioniProvaSubappaltata.includes(quoteProvaSubappaltata) && (
                              <option value={quoteProvaSubappaltata}>{quoteProvaSubappaltata}</option>
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Note per Accettazione Campione</label>
                          <select
                            value={quoteNoteAccettazione}
                            onChange={(e) => setQuoteNoteAccettazione(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 bg-white rounded-lg font-medium text-slate-800 focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                          >
                            <option value="">— Ometti dalla stampa —</option>
                            {opzioniNoteAccettazione.map((opt, i) => (
                              <option key={i} value={opt}>{opt}</option>
                            ))}
                            {quoteNoteAccettazione && !opzioniNoteAccettazione.includes(quoteNoteAccettazione) && (
                              <option value={quoteNoteAccettazione}>{quoteNoteAccettazione}</option>
                            )}
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* 4. Pagamento, Note Accredia & Allegati */}
                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80 space-y-2.5">
                      <span className="font-extrabold text-xs text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                        <span>💳</span> 4. Condizioni di Pagamento & Note di Qualità
                      </span>
                      <div className="space-y-2">
                        <label className="block text-[11px] font-bold text-slate-500 uppercase">Condizioni di Pagamento Selezionate:</label>
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                          {opzioniModalita.map((m, idx) => {
                            const isChecked = quoteModalita.includes(m);
                            return (
                              <label key={idx} className="flex items-center gap-2 p-1.5 bg-white border border-slate-200 rounded text-xs cursor-pointer hover:bg-slate-100/50">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setQuoteModalita([...quoteModalita, m]);
                                    } else {
                                      setQuoteModalita(quoteModalita.filter(item => item !== m));
                                    }
                                  }}
                                  className="h-3.5 w-3.5 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                                />
                                <span className={isChecked ? 'font-bold text-slate-900' : 'text-slate-600'}>{m}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Qualità e Note ACCREDIA (Selezione Multipla)</label>
                          <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                            {opzioniNoteQualitaAccredia.map((opt, i) => {
                              const currentNotes = quoteNoteQualitaAccredia
                                ? quoteNoteQualitaAccredia.split('\n').map((s) => s.trim()).filter(Boolean)
                                : [];
                              const isChecked = currentNotes.includes(opt.trim());
                              return (
                                <label key={i} className="flex items-start gap-2 p-1.5 bg-white border border-slate-200 rounded text-xs cursor-pointer hover:bg-slate-100/50">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={(e) => {
                                      const trimmedOpt = opt.trim();
                                      const nextNotes = e.target.checked
                                        ? [...currentNotes, trimmedOpt]
                                        : currentNotes.filter((n) => n !== trimmedOpt);
                                      setQuoteNoteQualitaAccredia(nextNotes.join('\n'));
                                    }}
                                    className="h-3.5 w-3.5 mt-0.5 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 shrink-0"
                                  />
                                  <span className={isChecked ? 'font-bold text-slate-900' : 'text-slate-600'}>{opt}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Altre Clausole e Note</label>
                          <select
                            value={quoteAltro}
                            onChange={(e) => setQuoteAltro(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-[13px] border border-slate-300 bg-white rounded-lg font-medium text-slate-800 focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                          >
                            <option value="">— Ometti dalla stampa —</option>
                            {opzioniAltro.map((opt, i) => (
                              <option key={i} value={opt}>{opt}</option>
                            ))}
                            {quoteAltro && !opzioniAltro.includes(quoteAltro) && (
                              <option value={quoteAltro}>{quoteAltro}</option>
                            )}
                          </select>
                        </div>
                      </div>

                      {/* Inclusione Privacy e Allegato Contratto */}
                      <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-200 text-[13px]">
                        <label className="flex items-center gap-1.5 cursor-pointer font-bold text-slate-700">
                          <input
                            type="checkbox"
                            checked={quoteIncludePrivacy}
                            onChange={(e) => setQuoteIncludePrivacy(e.target.checked)}
                            className="h-3.5 w-3.5 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                          />
                          🛡️ Includi Foglio Privacy (GDPR) in Stampa
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer font-bold text-slate-700">
                          <input
                            type="checkbox"
                            checked={quoteIncludeContract}
                            onChange={(e) => setQuoteIncludeContract(e.target.checked)}
                            className="h-3.5 w-3.5 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                          />
                          📄 Includi Foglio Condizioni Generali (Allegato 1)
                        </label>
                      </div>
                    </div>

                  </div>
                )}
              </div>
            </div>

            {/* Colonna Destra del Form: Carrello dinamico / Calcolo totale — espande nello spazio in basso e scorre solo quando pieno */}
            <div className="lg:col-span-5 lg:relative min-h-[520px]">
              <div className="lg:absolute lg:inset-0 bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col justify-between">
                <div className="flex-1 flex flex-col min-h-0">
                  <h5 className="font-bold text-[15px] text-slate-800 mb-3 flex items-center gap-1.5 border-b border-slate-200 pb-2 shrink-0">
                    <Calculator className="h-4 w-4 text-blue-500" />
                    Riepilogo Costi Calcolati
                  </h5>

                  {/* Lista carrello prove e pacchetti raggruppati per Categoria Merceologica / Matrice */}
                  {selectedQuoteProve.length === 0 && selectedQuotePacchetti.length === 0 ? (
                    <div className="text-center py-16 text-slate-400 text-[13px] flex-1 flex items-center justify-center">
                      Nessun servizio selezionato. Fai click sulle prove o sui pacchetti a sinistra per popolare il preventivo.
                    </div>
                  ) : (() => {
                    const cartGroups = getCartCategoryGroups();
                    const nonGeneraleGroupKeys = cartGroups.filter((g) => g.key !== 'Generale').map((g) => g.key);
                    const cartCatTotals = getCartCategoryTotalsSummary();
                    const hasMultipleCartPacks = selectedQuotePacchetti.length >= 2;
                    const cartPackDiscount = isTotaleManualeForfait ? 0 : (quoteDiscount || 0);

                    const handleMoveCartProva = (grpKey: string, fromIdx: number, toIdx: number) => {
                      setSelectedQuoteProve((prev) =>
                        reorderSubsetInArray(
                          prev,
                          (p) => resolveQuoteItemCategory(p.gruppo, getProvaInfo(p.provaId)?.categoriaMerceologica) === grpKey,
                          fromIdx,
                          toIdx
                        )
                      );
                    };

                    const handleMoveCartPacchetto = (grpKey: string, fromIdx: number, toIdx: number) => {
                      setSelectedQuotePacchetti((prev) =>
                        reorderSubsetInArray(
                          prev,
                          (pk) => resolveQuoteItemCategory(pk.gruppo, getPacchettoInfo(pk.pacchettoId)?.categoriaMerceologica) === grpKey,
                          fromIdx,
                          toIdx
                        )
                      );
                    };

                    const handleMoveCartPackSubProva = (
                      uniqueId: string,
                      orderedIds: string[],
                      fromIdx: number,
                      toIdx: number
                    ) => {
                      const nextIds = moveArrayItem(orderedIds, fromIdx, toIdx);
                      setSelectedQuotePacchetti((prev) =>
                        prev.map((pk) => (pk.uniqueId === uniqueId ? { ...pk, proveIdsOrdinati: nextIds } : pk))
                      );
                    };

                    const handleMoveCartCategory = (grpKey: string, direction: -1 | 1) => {
                      const idx = nonGeneraleGroupKeys.indexOf(grpKey);
                      const targetIdx = idx + direction;
                      if (idx < 0 || targetIdx < 0 || targetIdx >= nonGeneraleGroupKeys.length) return;
                      const nextKeys = moveArrayItem(nonGeneraleGroupKeys, idx, targetIdx);
                      setSelectedQuoteProve((prev) =>
                        reorderCategoryGroupsInArray(
                          prev,
                          (p) => getProvaInfo(p.provaId)?.categoriaMerceologica,
                          nextKeys
                        )
                      );
                      setSelectedQuotePacchetti((prev) =>
                        reorderCategoryGroupsInArray(
                          prev,
                          (pk) => getPacchettoInfo(pk.pacchettoId)?.categoriaMerceologica,
                          nextKeys
                        )
                      );
                    };

                    return (
                    <div className="space-y-3.5 flex-1 max-h-[65vh] lg:max-h-none overflow-y-auto pr-1">
                    {cartGroups.map((catGroup) => {
                      const grpKey = catGroup.key;
                      const grpDisplayName = grpKey === 'Generale' ? 'Generale / Altre Prove' : grpKey;
                      const nonGenIdx = nonGeneraleGroupKeys.indexOf(grpKey);
                      const canReorderCategory = nonGeneraleGroupKeys.length > 1 && nonGenIdx !== -1;
                      const grpState = forfaitPerGruppo[grpKey];
                      const isGrpForfaitEnabled = !isTotaleManualeForfait && Boolean(grpState?.enabled);
                      const grpSummary = cartCatTotals.perGroup[grpKey];
                      const grpItemsLabel = [
                        catGroup.prove.length > 0 ? `${catGroup.prove.length} ${catGroup.prove.length === 1 ? 'prova' : 'prove'}` : '',
                        catGroup.pacchetti.length > 0 ? `${catGroup.pacchetti.length} ${catGroup.pacchetti.length === 1 ? 'pacchetto' : 'pacchetti'}` : ''
                      ].filter(Boolean).join(', ');

                      return (
                        <div
                          key={grpKey}
                          className={`rounded-xl border overflow-hidden shadow-2xs ${
                            isGrpForfaitEnabled ? 'border-amber-300 bg-amber-50/20' : 'border-slate-200 bg-white/80'
                          }`}
                        >
                          {/* Intestazione Categoria Merceologica / Matrice */}
                          <div className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${
                            isGrpForfaitEnabled ? 'bg-amber-100/60 border-amber-200' : 'bg-slate-100/90 border-slate-200'
                          }`}>
                            <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                              {canReorderCategory && (
                                <div className="inline-flex items-center gap-0.5 bg-white/80 border border-slate-200 rounded px-0.5 py-0.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={nonGenIdx === 0}
                                    onClick={() => handleMoveCartCategory(grpKey, -1)}
                                    className="p-0.5 text-slate-500 hover:text-blue-700 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                    title="Sposta categoria su"
                                  >
                                    <ChevronUp className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={nonGenIdx === nonGeneraleGroupKeys.length - 1}
                                    onClick={() => handleMoveCartCategory(grpKey, 1)}
                                    className="p-0.5 text-slate-500 hover:text-blue-700 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                    title="Sposta categoria giù"
                                  >
                                    <ChevronDown className="h-3 w-3" />
                                  </button>
                                </div>
                              )}
                              <span className="text-xs font-black text-slate-800 uppercase tracking-wide truncate">
                                🔬 {grpDisplayName}
                              </span>
                              <span className="px-1.5 py-0.5 rounded-full bg-white/90 border border-slate-200 text-[11px] font-bold text-slate-600 shrink-0">
                                {grpItemsLabel}
                              </span>
                              {isGrpForfaitEnabled && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-900 border border-amber-300 text-[9.5px] font-black uppercase tracking-wider shrink-0">
                                  A Forfait
                                </span>
                              )}
                            </div>
                            <span className={`font-mono font-black text-[13.5px] shrink-0 ${
                              isGrpForfaitEnabled ? 'text-amber-900' : 'text-slate-700'
                            }`}>
                              {formatEuroIt(grpSummary?.imponibileNetto || 0)}
                            </span>
                          </div>

                          {/* Prove e Pacchetti appartenenti a questa Categoria / Matrice */}
                          <div className="p-2.5 space-y-2.5">
                    {/* Prove nella categoria */}
                    {catGroup.prove.map((item, provaIdx) => {
                      const info = getProvaInfo(item.provaId);
                      const isDraggingThis =
                        dragCartItem?.kind === 'prova' &&
                        dragCartItem.grpKey === grpKey &&
                        dragCartItem.index === provaIdx;
                      return (
                        <div
                          key={item.uniqueId}
                          draggable={catGroup.prove.length > 1}
                          onDragStart={() => setDragCartItem({ kind: 'prova', grpKey, index: provaIdx })}
                          onDragOver={(e) => {
                            if (dragCartItem?.kind === 'prova' && dragCartItem.grpKey === grpKey) {
                              e.preventDefault();
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (dragCartItem?.kind === 'prova' && dragCartItem.grpKey === grpKey) {
                              handleMoveCartProva(grpKey, dragCartItem.index, provaIdx);
                            }
                            setDragCartItem(null);
                          }}
                          onDragEnd={() => setDragCartItem(null)}
                          className={`p-2.5 rounded-lg border shadow-sm text-[13px] space-y-2 transition ${
                            isDraggingThis ? 'opacity-60 ring-2 ring-blue-400' : ''
                          } ${
                            info?.accreditataAccredia 
                              ? 'bg-emerald-50/15 border-emerald-200 shadow-emerald-50/10' 
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          <div className="flex justify-between items-start gap-2 font-bold text-slate-700">
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {catGroup.prove.length > 1 && (
                                  <span
                                    className="inline-flex items-center gap-0.5 text-[10.5px] font-mono font-extrabold text-slate-500 bg-slate-100 border border-slate-200 px-1 py-0.5 rounded cursor-grab active:cursor-grabbing shrink-0"
                                    title="Trascina per riordinare o usa le frecce ▲/▼"
                                  >
                                    <GripVertical className="h-3 w-3 text-slate-400" />
                                    #{provaIdx + 1}
                                  </span>
                                )}
                                <span className="leading-snug">
                                  {info?.nome || 'Prova'}
                                  {info && !info.accreditataAccredia && (
                                    <sup className="text-slate-700 font-black ml-0.5 text-[9.5px]" title="Prova NON accreditata da ACCREDIA">*</sup>
                                  )}
                                </span>
                                {info?.accreditataAccredia && (
                                  <span className="px-1.5 py-0.5 bg-emerald-100/70 text-emerald-800 text-[9px] rounded font-black tracking-wider uppercase border border-emerald-300 shrink-0">
                                    🛡️ Accredia
                                  </span>
                                )}
                              </div>
                              <div className="text-[11.5px] font-mono font-semibold text-slate-500 flex flex-wrap items-baseline gap-1">
                                <span className="font-sans font-bold text-slate-400 uppercase text-[10px]">Metodo:</span>
                                <span className="text-slate-600">{info?.metodoAnalitico || 'Non specificato'}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              {catGroup.prove.length > 1 && (
                                <>
                                  <button
                                    type="button"
                                    disabled={provaIdx === 0}
                                    onClick={() => handleMoveCartProva(grpKey, provaIdx, provaIdx - 1)}
                                    className="p-1 rounded text-slate-400 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                    title="Sposta prova su"
                                  >
                                    <ChevronUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={provaIdx === catGroup.prove.length - 1}
                                    onClick={() => handleMoveCartProva(grpKey, provaIdx, provaIdx + 1)}
                                    className="p-1 rounded text-slate-400 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                    title="Sposta prova giù"
                                  >
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRemoveProvaFromQuote(item.uniqueId)}
                                className="text-red-500 hover:text-red-700 font-bold shrink-0 px-1 cursor-pointer"
                                title="Rimuovi prova"
                              >
                                ×
                              </button>
                            </div>
                          </div>
                          <div className="flex justify-between items-center pt-1.5 border-t border-slate-100 text-xs">
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-400">Q.ta campioni:</span>
                              <input
                                type="number"
                                min="1"
                                value={item.quantita}
                                onChange={(e) => handleUpdateProvaQty(item.uniqueId, parseInt(e.target.value) || 1)}
                                className="w-10 text-center border rounded bg-slate-50 text-[13px] font-bold leading-tight"
                              />
                            <div className="flex items-center gap-1 ml-3 border-l pl-3 border-slate-200">
                              <input 
                                type="checkbox"
                                checked={!!item.opzionale}
                                onChange={(e) => {
                                  setSelectedQuoteProve(selectedQuoteProve.map(p => 
                                    p.uniqueId === item.uniqueId ? { ...p, opzionale: e.target.checked } : p
                                  ));
                                }}
                                className="h-3 w-3 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                                id={`opz-prova-${item.uniqueId}`}
                              />
                              <label htmlFor={`opz-prova-${item.uniqueId}`} className="text-slate-500 text-[11.5px] cursor-pointer">Opzionale</label>
                            </div>

                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-400">Prezzo cad:</span>
                              <input
                                type="number"
                                step="0.5"
                                value={item.prezzoApplicato}
                                onChange={(e) => handleUpdateProvaPrice(item.uniqueId, parseFloat(e.target.value) || 0)}
                                className="w-16 text-center border rounded bg-slate-50 text-[13px] font-bold leading-tight"
                              />
                            </div>
                          </div>

                          {/* Gestione Limiti Selezionati per Prova nel Preventivo */}
                          <div className="mt-2 pt-2 border-t border-dashed border-slate-200 text-xs space-y-1.5">
                            <div className="flex justify-between items-center font-bold text-slate-500 text-[10.5px] uppercase tracking-wider">
                              <span>⚖️ Limiti di Riferimento ({item.limitiSelezionati?.length || 0})</span>
                              <div className="flex gap-1">
                                {info?.limitiRiferimento && info.limitiRiferimento.length > 0 && (
                                  <select
                                    onChange={(e) => {
                                      const picked = info.limitiRiferimento?.find(l => l.id === e.target.value);
                                      if (picked) handleAddLimiteToProva(item.uniqueId, picked);
                                      e.target.value = "";
                                    }}
                                    className="bg-slate-200 hover:bg-slate-200 text-slate-700 border border-slate-300 text-[10.5px] font-bold px-1 py-0.5 rounded focus:outline-none"
                                  >
                                    <option value="">+ Predefinito</option>
                                    {info.limitiRiferimento.map(lim => (
                                      <option key={lim.id} value={lim.id}>
                                        {lim.valore} {lim.unitaMisura} - {lim.norma.substring(0, 15)}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            </div>

                            {item.limitiSelezionati && item.limitiSelezionati.length > 0 && (
                              <div className="space-y-1.5 max-h-48 overflow-y-auto pt-1 bg-slate-50 p-2 rounded border border-slate-200">
                                {item.limitiSelezionati.map((limSel) => (
                                  <div key={limSel.id} className="grid grid-cols-12 gap-1 items-center bg-white p-1.5 rounded border border-slate-200 relative group shadow-2xs">
                                    <div className="col-span-3">
                                      <input
                                        type="text"
                                        value={limSel.valore}
                                        onChange={(e) => handleUpdateLimiteOfProva(item.uniqueId, limSel.id, { valore: e.target.value })}
                                        placeholder="Limite"
                                        className="w-full text-[11.5px] font-bold border border-slate-200 rounded px-1 py-0.5 bg-slate-50 text-slate-800 focus:bg-white"
                                        title="Valore Limite"
                                      />
                                    </div>
                                    <div className="col-span-2">
                                      <input
                                        type="text"
                                        value={limSel.unitaMisura}
                                        onChange={(e) => handleUpdateLimiteOfProva(item.uniqueId, limSel.id, { unitaMisura: e.target.value })}
                                        placeholder="U.M."
                                        className="w-full text-[10.5px] border border-slate-200 rounded px-0.5 py-0.5 bg-slate-50 focus:bg-white text-center"
                                        title="Unità di Misura"
                                      />
                                    </div>
                                    <div className="col-span-6">
                                      <input
                                        type="text"
                                        value={limSel.norma}
                                        onChange={(e) => handleUpdateLimiteOfProva(item.uniqueId, limSel.id, { norma: e.target.value })}
                                        placeholder="Norma/Riferimento"
                                        className="w-full text-[11.5px] border border-slate-200 rounded px-1 py-0.5 bg-slate-50 focus:bg-white text-slate-700 font-semibold"
                                        title="Riferimento Legale/Capitolato"
                                      />
                                    </div>
                                    <div className="col-span-1 text-center">
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveLimiteFromProva(item.uniqueId, limSel.id)}
                                        className="text-slate-400 hover:text-red-500 font-bold"
                                        title="Rimuovi"
                                      >
                                        ×
                                      </button>
                                    </div>
                                    <div className="col-span-12 mt-1">
                                      <input
                                        type="text"
                                        value={limSel.note || ''}
                                        onChange={(e) => handleUpdateLimiteOfProva(item.uniqueId, limSel.id, { note: e.target.value })}
                                        placeholder="Note / Condizioni applicabilità..."
                                        className="w-full text-[10.5px] italic border-none bg-transparent hover:bg-slate-50 px-1 py-0.2 focus:bg-white text-slate-400 focus:outline-none"
                                        title="Note / Condizioni"
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Gestione Subappalto / Laboratorio Esterno a livello di riga preventivo */}
                          <div className="mt-2 pt-2 border-t border-dashed border-slate-200 text-xs bg-purple-50/30 p-2 rounded border border-purple-100/60">
                            <div className="flex items-center justify-between">
                              <label className="flex items-center gap-1.5 cursor-pointer font-bold text-slate-700 text-[11.5px]">
                                <input
                                  type="checkbox"
                                  checked={item.eseguitaAllEsterno ?? info?.eseguitaAllEsterno ?? false}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    const defaultLab = (item.laboratorioEsternoNome || info?.laboratorioEsternoNome || '').trim();
                                    handleUpdateProvaSubappalto(item.uniqueId, checked, defaultLab);
                                  }}
                                  className="h-3 w-3 text-purple-600 rounded border-slate-300 focus:ring-purple-500"
                                />
                                <span className="flex items-center gap-1 text-purple-900">
                                  🏢 Prova eseguita all&apos;esterno (Subappalto)
                                </span>
                              </label>
                              {(item.eseguitaAllEsterno ?? info?.eseguitaAllEsterno) && (
                                <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-1.5 py-0.2 rounded border border-purple-200 uppercase">
                                  Subappalto
                                </span>
                              )}
                            </div>

                            {(item.eseguitaAllEsterno ?? info?.eseguitaAllEsterno) && (
                              <div className="mt-1.5 space-y-1.5">
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] text-slate-500 font-semibold shrink-0">Lab esterno:</span>
                                  <input
                                    type="text"
                                    value={item.laboratorioEsternoNome !== undefined ? item.laboratorioEsternoNome : (info?.laboratorioEsternoNome || '')}
                                    onChange={(e) => handleUpdateProvaSubappalto(item.uniqueId, true, e.target.value)}
                                    placeholder="es. Laboratorio Chimico Certificato S.r.l."
                                    className="w-full text-xs px-2 py-0.5 border border-purple-300 bg-white rounded font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-purple-500"
                                  />
                                </div>
                                <div className="flex items-center justify-between gap-2 bg-white/80 px-2 py-1 rounded border border-purple-200/70">
                                  <span className="text-[10.5px] text-purple-800 font-bold">Costo vivo subappalto cad. (solo uso interno):</span>
                                  <div className="flex items-center gap-1">
                                    <span className="text-[11px] font-bold text-purple-700">€</span>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.5"
                                      value={item.costoEsterno !== undefined ? item.costoEsterno : (info?.costoEsterno || 0)}
                                      onChange={(e) => handleUpdateProvaCostoEsterno(item.uniqueId, parseFloat(e.target.value) || 0)}
                                      className="w-16 text-center text-xs font-mono font-bold border border-purple-300 bg-purple-50/40 rounded px-1 py-0.5 text-purple-950"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Pacchetti nella categoria */}
                    {catGroup.pacchetti.map((item, packIdx) => {
                      const info = getPacchettoInfo(item.pacchettoId);
                      const orderedPackProveIds = resolveOrderedPackageProveIds(info?.proveIds, item.proveIdsOrdinati);
                      const isDraggingThisPack =
                        dragCartItem?.kind === 'pacchetto' &&
                        dragCartItem.grpKey === grpKey &&
                        dragCartItem.index === packIdx;
                      const cartPkgVat = hasMultipleCartPacks
                        ? computePackageVatBreakdown(item, item.opzionale ? 0 : cartPackDiscount)
                        : null;
                      return (
                        <div
                          key={item.uniqueId}
                          draggable={catGroup.pacchetti.length > 1}
                          onDragStart={() => setDragCartItem({ kind: 'pacchetto', grpKey, index: packIdx })}
                          onDragOver={(e) => {
                            if (dragCartItem?.kind === 'pacchetto' && dragCartItem.grpKey === grpKey) {
                              e.preventDefault();
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (dragCartItem?.kind === 'pacchetto' && dragCartItem.grpKey === grpKey) {
                              handleMoveCartPacchetto(grpKey, dragCartItem.index, packIdx);
                            }
                            setDragCartItem(null);
                          }}
                          onDragEnd={() => setDragCartItem(null)}
                          className={`bg-purple-50/50 p-2.5 rounded-lg border border-purple-200 text-[13px] space-y-2 transition ${
                            isDraggingThisPack ? 'opacity-60 ring-2 ring-purple-400' : ''
                          }`}
                        >
                          <div className="flex justify-between items-start font-bold text-purple-950 gap-2">
                            <div className="min-w-0 flex-1">
                              <span className="truncate flex items-center gap-1.5">
                                {catGroup.pacchetti.length > 1 && (
                                  <span
                                    className="inline-flex items-center gap-0.5 text-[10.5px] font-mono font-extrabold text-purple-700 bg-white border border-purple-200 px-1 py-0.5 rounded cursor-grab active:cursor-grabbing shrink-0"
                                    title="Trascina per riordinare il pacchetto"
                                  >
                                    <GripVertical className="h-3 w-3 text-purple-400" />
                                    #{packIdx + 1}
                                  </span>
                                )}
                                {info?.nome || 'Pacchetto'}
                              </span>
                              {orderedPackProveIds.length > 0 && (
                                <div className="mt-1 space-y-0.5">
                                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-purple-700">
                                    <span>
                                      Include {orderedPackProveIds.length} {orderedPackProveIds.length === 1 ? 'prova' : 'prove'}:
                                    </span>
                                    {item.proveIdsOrdinati && item.proveIdsOrdinati.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedQuotePacchetti((prev) =>
                                            prev.map((pk) =>
                                              pk.uniqueId === item.uniqueId ? { ...pk, proveIdsOrdinati: undefined } : pk
                                            )
                                          );
                                        }}
                                        className="text-[10.5px] text-purple-600 hover:text-purple-900 underline cursor-pointer"
                                        title="Ripristina l'ordine standard definito nel pacchetto"
                                      >
                                        ↺ Ordine pacchetto
                                      </button>
                                    )}
                                  </div>
                                  <div className="pl-2 border-l-2 border-purple-200 space-y-0.5 text-xs font-medium text-slate-700">
                                    {orderedPackProveIds.map((pid, subIdx) => {
                                      const pInfo = getProvaInfo(pid);
                                      if (!pInfo) return null;
                                      return (
                                        <div key={pid} className="leading-snug flex items-center justify-between gap-1.5 py-0.5">
                                          <div className="flex flex-wrap items-baseline gap-x-1.5 min-w-0 flex-1">
                                            <span className="font-semibold text-purple-950">
                                              {subIdx + 1}. {pInfo.nome}
                                              {!pInfo.accreditataAccredia && (
                                                <sup className="text-slate-700 font-black ml-0.5 text-[9px]" title="Prova NON accreditata da ACCREDIA">*</sup>
                                              )}
                                            </span>
                                            <span className="font-mono text-[11px] text-slate-500">
                                              ({pInfo.metodoAnalitico || 'Metodo non specificato'})
                                            </span>
                                          </div>
                                          {orderedPackProveIds.length > 1 && (
                                            <div className="inline-flex items-center gap-0.5 shrink-0">
                                              <button
                                                type="button"
                                                disabled={subIdx === 0}
                                                onClick={() => handleMoveCartPackSubProva(item.uniqueId, orderedPackProveIds, subIdx, subIdx - 1)}
                                                className="p-0.5 rounded text-purple-400 hover:text-purple-800 hover:bg-purple-100 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                                title="Sposta prova su"
                                              >
                                                <ChevronUp className="h-3 w-3" />
                                              </button>
                                              <button
                                                type="button"
                                                disabled={subIdx === orderedPackProveIds.length - 1}
                                                onClick={() => handleMoveCartPackSubProva(item.uniqueId, orderedPackProveIds, subIdx, subIdx + 1)}
                                                className="p-0.5 rounded text-purple-400 hover:text-purple-800 hover:bg-purple-100 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                                title="Sposta prova giù"
                                              >
                                                <ChevronDown className="h-3 w-3" />
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {catGroup.pacchetti.length > 1 && (
                                <>
                                  <button
                                    type="button"
                                    disabled={packIdx === 0}
                                    onClick={() => handleMoveCartPacchetto(grpKey, packIdx, packIdx - 1)}
                                    className="p-0.5 rounded text-purple-400 hover:text-purple-800 hover:bg-purple-100 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                    title="Sposta pacchetto su"
                                  >
                                    <ChevronUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={packIdx === catGroup.pacchetti.length - 1}
                                    onClick={() => handleMoveCartPacchetto(grpKey, packIdx, packIdx + 1)}
                                    className="p-0.5 rounded text-purple-400 hover:text-purple-800 hover:bg-purple-100 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                    title="Sposta pacchetto giù"
                                  >
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => handleExplodePacchettoInCart(item.uniqueId)}
                                className="px-2 py-0.5 bg-white hover:bg-purple-600 text-purple-800 hover:text-white border border-purple-300 rounded text-[10.5px] font-extrabold transition cursor-pointer shadow-2xs"
                                title="Scomponi il pacchetto nelle sue singole prove mantenendo il prezzo scontato riproporzionato (utile per rimuovere o modificare una singola prova)"
                              >
                                🔓 Esplodi prove
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemovePacchettoFromQuote(item.uniqueId)}
                                className="text-purple-600 hover:text-purple-900 font-bold text-sm px-1 cursor-pointer"
                                title="Rimuovi pacchetto"
                              >
                                ×
                              </button>
                            </div>
                          </div>
                          <div className="flex justify-between items-center pt-1.5 border-t border-purple-100 text-xs">
                            <div className="flex items-center gap-1.5">
                              <span className="text-purple-700">Q.ta:</span>
                              <input
                                type="number"
                                min="1"
                                value={item.quantita}
                                onChange={(e) => handleUpdatePacchettoQty(item.uniqueId, parseInt(e.target.value) || 1)}
                                className="w-10 text-center border rounded bg-white text-[13px] font-bold leading-tight"
                              />
                            <div className="flex items-center gap-1 ml-3 border-l pl-3 border-slate-200">
                              <input 
                                type="checkbox"
                                checked={!!item.opzionale}
                                onChange={(e) => {
                                  setSelectedQuotePacchetti(selectedQuotePacchetti.map(p => 
                                    p.uniqueId === item.uniqueId ? { ...p, opzionale: e.target.checked } : p
                                  ));
                                }}
                                className="h-3 w-3 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                                id={`opz-pack-${item.uniqueId}`}
                              />
                              <label htmlFor={`opz-pack-${item.uniqueId}`} className="text-slate-500 text-[11.5px] cursor-pointer">Opzionale</label>
                            </div>

                            </div>
                            <div className="text-right">
                              <span className="text-slate-400 mr-2">Totale pacchetto:</span>
                              <span className="font-extrabold text-purple-900">€{(item.quantita * item.prezzoApplicato).toFixed(2)}</span>
                            </div>
                          </div>
                          {cartPkgVat && (
                            <div className="grid grid-cols-3 gap-1.5 pt-1.5 border-t border-purple-200/80 bg-white/75 -mx-1 px-2 py-1.5 rounded-md text-[11.5px]">
                              <div>
                                <span className="block text-[10px] font-semibold text-slate-500">
                                  Imponibile Netto{!item.opzionale && cartPackDiscount > 0 ? ` (-${cartPackDiscount}%)` : ''}
                                </span>
                                <span className="font-mono font-bold text-slate-800">{formatEuroIt(cartPkgVat.imponibileNetto)}</span>
                              </div>
                              <div>
                                <span className="block text-[10px] font-semibold text-slate-500">IVA (22%)</span>
                                <span className="font-mono font-bold text-slate-700">{formatEuroIt(cartPkgVat.iva)}</span>
                              </div>
                              <div className="text-right">
                                <span className="block text-[10px] font-extrabold text-purple-800 uppercase">TOTALE CON IVA</span>
                                <span className="font-mono font-black text-purple-950">{formatEuroIt(cartPkgVat.totaleConIva)}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                          </div>

                          {/* Forfait manuale dedicato alla singola Categoria Merceologica / Matrice */}
                          <div className={`px-3 py-2 border-t text-xs space-y-2 ${
                            isGrpForfaitEnabled
                              ? 'bg-amber-50 border-amber-200'
                              : 'bg-slate-50/80 border-slate-200/80'
                          }`}>
                            <div className="flex items-center justify-between gap-2">
                              <label className={`flex items-center gap-1.5 font-bold cursor-pointer ${
                                isTotaleManualeForfait ? 'text-slate-400 cursor-not-allowed' : 'text-slate-700'
                              }`}>
                                <input
                                  type="checkbox"
                                  disabled={isTotaleManualeForfait}
                                  checked={isGrpForfaitEnabled}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setForfaitPerGruppo((prevMap) => ({
                                      ...prevMap,
                                      [grpKey]: {
                                        enabled: checked,
                                        value: checked
                                          ? (prevMap[grpKey]?.value !== undefined && prevMap[grpKey]?.value !== ''
                                              ? prevMap[grpKey].value
                                              : (grpSummary?.calcolatoLordo ? grpSummary.calcolatoLordo.toFixed(2) : ''))
                                          : ''
                                      }
                                    }));
                                  }}
                                  className="h-3.5 w-3.5 rounded border-slate-300 text-amber-500 focus:ring-amber-400 cursor-pointer disabled:opacity-40"
                                />
                                <span className="text-xs">
                                  Forfait per <span className="text-amber-800 font-extrabold">{grpDisplayName}</span>
                                </span>
                              </label>
                              {!isGrpForfaitEnabled && (
                                <span className="text-[11px] font-mono text-slate-500">
                                  Listino: <strong>{formatEuroIt(grpSummary?.calcolatoLordo || 0)}</strong>
                                </span>
                              )}
                            </div>

                            {isGrpForfaitEnabled && (
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-extrabold text-amber-900 text-[13px]">€</span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    placeholder={`es. ${(grpSummary?.calcolatoLordo || 150).toFixed(2)}`}
                                    value={grpState?.value ?? ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setForfaitPerGruppo((prevMap) => ({
                                        ...prevMap,
                                        [grpKey]: { enabled: true, value: val }
                                      }));
                                    }}
                                    className="flex-1 px-2.5 py-1 text-[13px] font-mono font-bold border border-amber-300 bg-white rounded-lg focus:ring-2 focus:ring-amber-400 focus:outline-none text-slate-900"
                                  />
                                  <span className="text-[11px] text-slate-500 shrink-0">
                                    Listino: <strong className="font-mono text-slate-700">{formatEuroIt(grpSummary?.calcolatoLordo || 0)}</strong>
                                  </span>
                                </div>
                                {grpSummary && (
                                  <div className="grid grid-cols-3 gap-1.5 bg-white/80 px-2 py-1 rounded border border-amber-200 text-[11px]">
                                    <div>
                                      <span className="block text-[9.5px] font-semibold text-slate-500">Imponibile Netto</span>
                                      <span className="font-mono font-bold text-slate-900">{formatEuroIt(grpSummary.imponibileNetto)}</span>
                                    </div>
                                    <div>
                                      <span className="block text-[9.5px] font-semibold text-slate-500">IVA (22%)</span>
                                      <span className="font-mono font-bold text-slate-700">{formatEuroIt(grpSummary.iva)}</span>
                                    </div>
                                    <div className="text-right">
                                      <span className="block text-[9.5px] font-extrabold text-amber-800 uppercase">TOTALE CON IVA</span>
                                      <span className="font-mono font-black text-amber-950">{formatEuroIt(grpSummary.totaleConIva)}</span>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                    );
                  })()}
              </div>

              {/* Box Calcolatore Finale delle tasse ed invio */}
              <div className="mt-4 pt-3 border-t border-slate-200 space-y-3 shrink-0">
                {(() => {
                  const cartMultiPack = computeMultiPackageTotals(
                    selectedQuotePacchetti,
                    isTotaleManualeForfait ? 0 : (quoteDiscount || 0)
                  );
                  if (!cartMultiPack.hasMultiplePackages) return null;
                  return (
                    <div className="bg-purple-50/80 border border-purple-200 rounded-xl p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-purple-900 border-b border-purple-200/70 pb-1">
                        <span>
                          Totale Pacchetti ({cartMultiPack.includedPackageCount}{' '}
                          {cartMultiPack.includedPackageCount === 1 ? 'incluso' : 'inclusi'})
                        </span>
                        {cartMultiPack.discountPercent > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[9px] font-bold">
                            Sconto -{cartMultiPack.discountPercent}%
                          </span>
                        )}
                      </div>
                      <div className="flex justify-between items-center text-[11px] text-slate-700">
                        <span className="font-semibold">Imponibile Netto:</span>
                        <span className="font-mono font-bold text-slate-900">{formatEuroIt(cartMultiPack.totalIncluded.imponibileNetto)}</span>
                      </div>
                      <div className="flex justify-between items-center text-[11px] text-slate-600">
                        <span className="font-semibold">IVA (22%):</span>
                        <span className="font-mono font-bold text-slate-800">{formatEuroIt(cartMultiPack.totalIncluded.iva)}</span>
                      </div>
                      <div className="flex justify-between items-center text-xs font-black text-purple-950 pt-1 border-t border-purple-200">
                        <span>TOTALE CON IVA:</span>
                        <span className="font-mono text-sm">{formatEuroIt(cartMultiPack.totalIncluded.totaleConIva)}</span>
                      </div>
                      {cartMultiPack.optionalPackageCount > 0 && (
                        <div className="text-[9.5px] text-purple-800 italic pt-0.5">
                          Opzionali ({cartMultiPack.optionalPackageCount}): Imponibile {formatEuroIt(cartMultiPack.totalOptional.imponibileNetto)} &bull; IVA {formatEuroIt(cartMultiPack.totalOptional.iva)} &bull; Tot. {formatEuroIt(cartMultiPack.totalOptional.totaleConIva)}
                        </div>
                      )}
                    </div>
                  );
                })()}
                <div className="flex justify-between items-center text-[13px]">
                  <span className="font-bold text-slate-500 uppercase">Totale Imponibile (Fisso):</span>
                  <span className="font-bold text-slate-800 font-mono">
                    €{calcolaImponibileQuote().toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                
                {calcolaImponibileOpzionale() > 0 && (
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-400 uppercase">Costi Opzionali (Non Inclusi):</span>
                    <span className="font-bold text-slate-400 font-mono italic">
                      +€{calcolaImponibileOpzionale().toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                )}

                {/* Sconto Input */}
                <div className="flex items-center justify-between gap-4 bg-slate-100/60 p-2.5 rounded-lg border border-slate-200 text-[13px]">
                  <span className="font-bold text-slate-600 flex items-center gap-1">
                    <Tag className="h-3.5 w-3.5 text-blue-500" /> Sconto Cliente (%):
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      placeholder="0"
                      value={quoteDiscount || ''}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setQuoteDiscount(isNaN(val) ? 0 : Math.max(0, Math.min(100, val)));
                      }}
                      className="w-14 px-1.5 py-1 text-center bg-white border border-slate-300 rounded font-bold text-slate-700 font-sans text-[13px] focus:ring-1 focus:ring-blue-500 focus:outline-none"
                    />
                    <span className="font-bold text-slate-500">%</span>
                  </div>
                </div>

                {/* Opzione nascondi prezzi singole prove (se voci > 1) */}
                {(selectedQuoteProve.length + selectedQuotePacchetti.length) > 1 && (
                  <div className="flex items-center justify-between gap-4 bg-slate-100 p-2.5 rounded-lg border border-slate-200 text-[13px] shadow-2xs">
                    <span className="font-bold text-slate-600 flex items-center gap-1.5">
                      <EyeOff className="h-3.5 w-3.5 text-indigo-500" /> Nascondi costi singoli prove:
                    </span>
                    <input
                      type="checkbox"
                      checked={nascondiPrezziSingoli}
                      onChange={(e) => setNascondiPrezziSingoli(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer h-4 w-4"
                    />
                  </div>
                )}

                {/* Riepilogo rapido Forfait per Categoria / Matrice (se attivo su 1+ categorie) */}
                {(() => {
                  const cartGroups = getCartCategoryGroups();
                  const cartCatTotals = getCartCategoryTotalsSummary();
                  if (!cartCatTotals.hasAnyGroupForfait) return null;
                  return (
                    <div className="bg-amber-50/80 border border-amber-300 rounded-xl p-2.5 space-y-1 text-xs">
                      <div className="text-[10px] font-black uppercase tracking-wider text-amber-900 border-b border-amber-200 pb-1">
                        Riepilogo per Categoria / Matrice ({cartGroups.length})
                      </div>
                      {cartGroups.map((g) => {
                        const gs = cartCatTotals.perGroup[g.key];
                        if (!gs) return null;
                        return (
                          <div key={g.key} className="flex justify-between items-center text-[11px]">
                            <span className="font-semibold text-slate-700 flex items-center gap-1.5 truncate">
                              <span className="truncate">{g.key === 'Generale' ? 'Generale' : g.key}</span>
                              {gs.hasForfait && (
                                <span className="px-1 py-0.2 bg-amber-100 text-amber-800 border border-amber-300 rounded text-[8.5px] font-black uppercase shrink-0">
                                  Forfait
                                </span>
                              )}
                            </span>
                            <span className="font-mono font-bold text-slate-900 shrink-0">{formatEuroIt(gs.imponibileNetto)}</span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* Opzione Totale Manuale a Forfait Globale */}
                <div className={`p-2.5 rounded-lg border text-xs shadow-2xs transition-all ${isTotaleManualeForfait ? 'bg-amber-50 border-amber-300' : 'bg-slate-100 border-slate-200'}`}>
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-bold text-slate-600 flex items-center gap-1.5">
                      <svg className="h-3.5 w-3.5 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                      </svg>
                      Totale a Forfait / Corpo Unico (tutto il preventivo):
                    </span>
                    <input
                      type="checkbox"
                      checked={isTotaleManualeForfait}
                      onChange={(e) => {
                        setIsTotaleManualeForfait(e.target.checked);
                        if (!e.target.checked) setTotaleManualeForfait('');
                      }}
                      className="rounded border-slate-300 text-amber-500 focus:ring-amber-400 cursor-pointer h-4 w-4"
                    />
                  </div>
                  {!isTotaleManualeForfait && getCartCategoryGroups().length >= 2 && (
                    <p className="text-[9.5px] text-slate-500 mt-1.5 leading-snug">
                      💡 Hai caricato {getCartCategoryGroups().length} categorie/matrici: puoi impostare un <strong>forfait separato per ciascuna categoria</strong> nei riquadri sopra, oppure attivare qui un <strong>forfait unico globale</strong>.
                    </p>
                  )}
                  {isTotaleManualeForfait && (
                    <div className="mt-2.5 space-y-1.5">
                      <p className="text-[10px] text-amber-700 font-semibold">
                        ℹ️ Il totale che inserisci qui sostituisce il calcolo automatico e gli eventuali forfait per categoria. I prezzi singoli restano visibili internamente, ma il totale fatturato sarà quello che indichi.
                      </p>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-700 text-sm">€</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="es. 500.00"
                          value={totaleManualeForfait}
                          onChange={(e) => setTotaleManualeForfait(e.target.value)}
                          className="flex-1 px-3 py-1.5 text-sm font-bold border border-amber-300 bg-white rounded-lg focus:ring-2 focus:ring-amber-400 focus:outline-none"
                        />
                      </div>
                      {Number(totaleManualeForfait) > 0 && (
                        <div className="text-[10px] text-slate-500 font-medium">
                          Calcolo automatico (riferimento interno): <span className="font-mono font-bold text-slate-700">€ {calcolaImponibileQuote().toLocaleString('it-IT', { minimumFractionDigits: 2 })}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {(() => {
                  const cartSummaryForTotals = getCartCategoryTotalsSummary();
                  const cartTotalVat = cartSummaryForTotals.totale;
                  return (
                    <>
                      {!isTotaleManualeForfait && cartSummaryForTotals.scontoTotaleApplicato > 0 && (
                        <div className="flex justify-between items-center text-xs text-rose-600 font-bold px-1">
                          <span>Valore Sconto ({quoteDiscount}%):</span>
                          <span>-{formatEuroIt(cartSummaryForTotals.scontoTotaleApplicato)}</span>
                        </div>
                      )}
                      <div className={`pt-2 border-t space-y-1.5 ${(isTotaleManualeForfait || cartSummaryForTotals.hasAnyGroupForfait) ? 'border-amber-300' : 'border-slate-200'}`}>
                        <div className="flex justify-between items-center">
                          <span className="font-extrabold text-slate-700 text-xs uppercase flex items-center gap-1.5 flex-wrap">
                            Imponibile Netto:
                            {isTotaleManualeForfait ? (
                              <span className="px-1.5 py-0.5 text-[9px] font-extrabold bg-amber-100 text-amber-700 border border-amber-300 rounded uppercase tracking-wider">
                                A Forfait
                              </span>
                            ) : cartSummaryForTotals.hasAnyGroupForfait ? (
                              <span className="px-1.5 py-0.5 text-[9px] font-extrabold bg-amber-100 text-amber-700 border border-amber-300 rounded uppercase tracking-wider">
                                {cartSummaryForTotals.allIncludedGroupsForfait ? 'A Forfait' : 'Forfait Categorie'}
                              </span>
                            ) : null}
                          </span>
                          <span className={`font-black text-base font-mono ${(isTotaleManualeForfait || cartSummaryForTotals.hasAnyGroupForfait) ? 'text-amber-700' : 'text-slate-900'}`}>
                            {formatEuroIt(cartTotalVat.imponibileNetto)}
                          </span>
                        </div>
                        <div className="flex justify-between items-center text-xs text-slate-500">
                          <span className="font-bold">IVA (22%):</span>
                          <span className="font-mono font-bold text-slate-700">{formatEuroIt(cartTotalVat.iva)}</span>
                        </div>
                        <div className="flex justify-between items-center pt-1.5 border-t border-slate-200">
                          <span className="font-black text-slate-900 text-xs uppercase">TOTALE CON IVA:</span>
                          <span className={`font-black text-lg font-mono ${(isTotaleManualeForfait || cartSummaryForTotals.hasAnyGroupForfait) ? 'text-amber-800' : 'text-slate-950'}`}>
                            {formatEuroIt(cartTotalVat.totaleConIva)}
                          </span>
                        </div>
                      </div>
                    </>
                  );
                })()}

                {/* Analisi Marginalità Interna e Costi Subappalto (Solo Operatore) */}
                {(() => {
                  const subCostProve = selectedQuoteProve
                    .filter(p => !p.opzionale && (p.eseguitaAllEsterno ?? getProvaInfo(p.provaId)?.eseguitaAllEsterno))
                    .reduce((sum, p) => {
                      const c = p.costoEsterno !== undefined ? p.costoEsterno : (getProvaInfo(p.provaId)?.costoEsterno || 0);
                      return sum + (c * p.quantita);
                    }, 0);
                  const subCostPacks = selectedQuotePacchetti
                    .filter(pk => !pk.opzionale)
                    .reduce((sum, pk) => {
                      const pckInfo = getPacchettoInfo(pk.pacchettoId);
                      if (!pckInfo) return sum;
                      const packSub = pckInfo.proveIds.reduce((s, pid) => {
                        const pr = getProvaInfo(pid);
                        return s + (pr?.eseguitaAllEsterno ? (pr.costoEsterno || 0) : 0);
                      }, 0);
                      return sum + (packSub * pk.quantita);
                    }, 0);
                  const totalSubCost = subCostProve + subCostPacks;
                  const hasAnySubappalto = selectedQuoteProve.some(p => p.eseguitaAllEsterno ?? getProvaInfo(p.provaId)?.eseguitaAllEsterno) || totalSubCost > 0;
                  if (!hasAnySubappalto) return null;

                  const netRevenue = calcolaTotalePreventivo();
                  const netMargin = netRevenue - totalSubCost;
                  const marginPct = netRevenue > 0 ? Math.round((netMargin / netRevenue) * 100) : 0;

                  return (
                    <div className="p-2.5 bg-purple-50/70 border border-purple-200 rounded-lg text-[10.5px] space-y-1">
                      <div className="font-black text-purple-950 uppercase tracking-wider text-[9.5px] flex items-center justify-between">
                        <span>📊 Marginalità Interna (Solo Operatore)</span>
                        <span className={`px-1.5 py-0.2 rounded font-bold ${netMargin >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                          Margine {marginPct}%
                        </span>
                      </div>
                      <div className="flex justify-between text-purple-800 font-semibold">
                        <span>Costi vivi subappalto esterno:</span>
                        <span className="font-mono font-bold">-€{totalSubCost.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-slate-900 font-extrabold border-t border-purple-200/70 pt-1">
                        <span>Margine Netto Laboratorio:</span>
                        <span className={`font-mono ${netMargin >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          €{netMargin.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddQuote(false);
                      setEditingPreventivo(null);
                      setQuoteClienteId(clients[0]?.id || '');
                      setQuoteNotes('');
                      setQuoteQualityNote('');
                      setQuoteDiscount(0);
                      setNascondiPrezziSingoli(false);
                      setIsTotaleManualeForfait(false);
                      setTotaleManualeForfait('');
                      setSelectedQuoteProve([]);
                      setSelectedQuotePacchetti([]);
                      setQuoteValidita(defaultQuoteValidita);
                      setQuoteOggetto(defaultQuoteOggetto);
                      setQuotePremessa(defaultQuotePremessa);
                      setQuoteModalita(defaultQuoteModalita);
                      setQuoteNoteQualitaAccredia(defaultQuoteNoteQualitaAccredia);
                      setQuoteMaterialiCampionamento(defaultQuoteMaterialiCampionamento);
                      setQuoteNoteAccettazione(defaultQuoteNoteAccettazione);
                      setQuoteAltro(defaultQuoteAltro);
                      setQuoteDestinatarioFinale('');
                      setDestinatarioSearchText('');
                      setQuoteTitoloModulo(defaultTitoloModulo);
                      setQuoteIncludePrivacy(defaultIncludePrivacy);
                      setQuotePrivacyText(defaultPrivacyText);
                      setQuoteIncludeContract(defaultIncludeContract);
                      setQuoteContractText(defaultContractText);
                      setQuoteCampionamento(defaultQuoteCampionamento);
                      setQuoteQuantitaCampione(defaultQuoteQuantitaCampione);
                      setQuoteTempoConsegna(defaultQuoteTempoConsegna);
                      setQuoteInvioRapporto(defaultQuoteInvioRapporto);
                      setQuoteProvaSubappaltata(defaultQuoteProvaSubappaltata);
                      setIsCreatingRevision(false);
                      setRevisionOriginalQuote(null);
                      setCustomRevisionCode('');
                    }}
                    className="py-2 border border-slate-300 text-slate-600 rounded-lg text-[13px] font-bold transition hover:bg-white cursor-pointer"
                  >
                    Annulla
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitQuote}
                    className="py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[13px] font-bold transition shadow cursor-pointer flex items-center justify-center gap-1.5"
                    id="btn-registra-preventivo"
                  >
                    {editingPreventivo 
                      ? 'Salva Modifiche' 
                      : isCreatingRevision 
                      ? `Emetti Revisione (${customRevisionCode || 'Rev.'})` 
                      : 'Emetti ed Invia'}
                  </button>
                </div>
              </div>
              </div>
            </div>
          </motion.div>
        ) : showAddPackage && activeTab === 'pacchetti' ? (
          /* FORM CREAZIONE NUOVO PACCHETTO STANDARD */
          <motion.div
            key="add-package"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-white p-6 rounded-xl border border-slate-100 shadow-md max-w-2xl mx-auto"
          >
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-100">
              <h4 className="font-extrabold text-base text-slate-800">
                {editingPacchetto ? `Modifica Pacchetto Standard: ${editingPacchetto.nome}` : 'Crea un Nuovo Pacchetto Analitico Standard'}
              </h4>
              <button
                type="button"
                onClick={() => {
                  setShowAddPackage(false);
                  setEditingPacchetto(null);
                  setPackageName('');
                  setPackageDesc('');
                  setSelectedPackProve([]);
                  setPackagePrice('');
                }}
                className="text-slate-400 hover:text-slate-600 text-[13px] font-bold"
              >
                Annulla
              </button>
            </div>

            <form onSubmit={handleSubmitPackage} className="space-y-4 text-[13px]">
              <div>
                <label className="block text-slate-600 font-bold uppercase mb-1">Nome Pacchetto Commerciale *</label>
                <input
                  type="text"
                  required
                  placeholder="es. Analisi Completa Terreni Agrari"
                  value={packageName}
                  onChange={(e) => setPackageName(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-[13.5px]"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-bold uppercase mb-1">Descrizione Pacchetto</label>
                <textarea
                  rows={2}
                  placeholder="Seleziona questo pacchetto per determinare i nutrienti principali dei terreni dei coltivatori..."
                  value={packageDesc}
                  onChange={(e) => setPackageDesc(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-[13.5px]"
                ></textarea>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1">Categoria Merceologica Correlata</label>
                  <select
                    value={packageCategory}
                    onChange={(e) => setPackageCategory(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white text-[13.5px]"
                  >
                    {(() => {
                      const categoriesFromProve = Array.from(new Set(prove.map(p => p.categoriaMerceologica).filter(Boolean)));
                      const finalCategories = categoriesFromProve.length > 0 
                        ? categoriesFromProve 
                        : ["Oli e Grassi", "Vini ed Aceti", "Cereali e Farine", "Allergeni e Tracce", "Terreni e Acque rurale"];
                      return finalCategories.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ));
                    })()}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-bold uppercase mb-1">Prezzo Forfettario Scontato (€) *</label>
                  <input
                    type="number"
                    required
                    placeholder="Valore complessivo scontato"
                    value={packagePrice}
                    onChange={(e) => setPackagePrice(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-[13.5px]"
                  />
                </div>
              </div>

              {/* Lista di prove registrate per la spunta multi-selettore con Barra di Ricerca Avanzata e filtro Categoria/Matrice */}
              {(() => {
                const uniqueCatalogProve = deduplicateProveForSelection(prove, selectedPackProve);
                const allPackCategories = Array.from(
                  new Set(uniqueCatalogProve.map((p) => p.categoriaMerceologica).filter(Boolean))
                );
                const proveInPackCategory = uniqueCatalogProve.filter(
                  (p) => p.categoriaMerceologica === packageCategory
                );

                const effectiveCategoryFilter =
                  packProveCategoryFilter === '__PACK_CAT__'
                    ? (proveInPackCategory.length > 0 ? packageCategory : 'Tutte')
                    : packProveCategoryFilter;

                const matchesSearchTokens = (p: Prova, tokens: string[]) => {
                  if (tokens.length === 0) return true;
                  const haystack = [
                    p.nome,
                    p.metodoAnalitico,
                    p.categoriaMerceologica,
                    p.unitaMisura,
                    p.descrizione
                  ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                  return tokens.every((tok) => haystack.includes(tok));
                };

                const searchTokens = packProveSearchTerm
                  .trim()
                  .toLowerCase()
                  .split(/\s+/)
                  .filter(Boolean);

                const categoryScopedList =
                  effectiveCategoryFilter === 'Tutte'
                    ? uniqueCatalogProve
                    : uniqueCatalogProve.filter((p) => p.categoriaMerceologica === effectiveCategoryFilter);

                const directFiltered = categoryScopedList.filter((p) => matchesSearchTokens(p, searchTokens));
                const usedCrossCategoryFallback =
                  effectiveCategoryFilter !== 'Tutte' &&
                  searchTokens.length > 0 &&
                  directFiltered.length === 0;

                const filteredPackProve = usedCrossCategoryFallback
                  ? uniqueCatalogProve.filter((p) => matchesSearchTokens(p, searchTokens))
                  : directFiltered;

                const selectedListinoSum = selectedPackProve.reduce(
                  (sum, pid) => sum + (Number(getProvaInfo(pid)?.prezzoListino) || 0),
                  0
                );
                const allVisibleSelected =
                  filteredPackProve.length > 0 &&
                  filteredPackProve.every((p) => selectedPackProve.includes(p.id));

                return (
                  <div className="space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label htmlFor="input-search-package-prove" className="block text-slate-700 font-extrabold uppercase">
                        🔍 Seleziona e Cerca le Prove del Pacchetto *
                      </label>
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPackProveCategoryFilter('Tutte')}
                          className={`px-2 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                            effectiveCategoryFilter === 'Tutte'
                              ? 'bg-purple-600 text-white shadow-2xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                          title="Cerca e mostra le prove di tutte le categorie/matrici"
                        >
                          📂 Tutte ({uniqueCatalogProve.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPackProveCategoryFilter('__PACK_CAT__')}
                          disabled={proveInPackCategory.length === 0}
                          className={`px-2 py-1 rounded-md text-[11px] font-bold transition cursor-pointer disabled:opacity-40 ${
                            effectiveCategoryFilter === packageCategory && packProveCategoryFilter === '__PACK_CAT__'
                              ? 'bg-purple-600 text-white shadow-2xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                          title={`Filtra solo le prove della categoria "${packageCategory}"`}
                        >
                          🔬 Solo {packageCategory} ({proveInPackCategory.length})
                        </button>
                      </div>
                    </div>

                    {/* Barra di Ricerca Prove + Filtro Categoria */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 bg-purple-50/40 border border-purple-200/80 rounded-xl">
                      <div className="sm:col-span-7 relative">
                        <Search className="h-3.5 w-3.5 text-purple-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="input-search-package-prove"
                          type="text"
                          value={packProveSearchTerm}
                          onChange={(e) => setPackProveSearchTerm(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                            } else if (e.key === 'Escape') {
                              setPackProveSearchTerm('');
                            }
                          }}
                          placeholder="Cerca prova per nome, metodo, norma o matrice (es. coli 9308)..."
                          className="w-full pl-8 pr-7 py-1.5 text-[13px] bg-white border border-purple-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 font-medium text-slate-800 placeholder:text-slate-400"
                        />
                        {packProveSearchTerm && (
                          <button
                            type="button"
                            onClick={() => setPackProveSearchTerm('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer px-0.5"
                            title="Pulisci ricerca"
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      <div className="sm:col-span-5">
                        <select
                          value={effectiveCategoryFilter}
                          onChange={(e) => setPackProveCategoryFilter(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-[13px] font-bold bg-white border border-purple-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
                          title="Filtra elenco prove per categoria merceologica"
                        >
                          <option value="Tutte">📂 Tutte le Categorie ({uniqueCatalogProve.length})</option>
                          {allPackCategories.map((cat) => (
                            <option key={cat} value={cat}>
                              🔬 {cat} ({uniqueCatalogProve.filter((p) => p.categoriaMerceologica === cat).length})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-purple-100 text-xs">
                        <span className="text-slate-600 font-semibold">
                          Mostrate <strong className="text-slate-900">{filteredPackProve.length}</strong> di{' '}
                          <strong>{uniqueCatalogProve.length}</strong> prove •{' '}
                          <strong className="text-purple-800">{selectedPackProve.length} selezionate</strong>
                          {selectedPackProve.length > 0 && (
                            <span className="text-slate-500 font-mono ml-1">
                              (Listino: €{selectedListinoSum.toFixed(2)})
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-2">
                          {filteredPackProve.length > 0 && filteredPackProve.length <= 30 && !allVisibleSelected && (
                            <button
                              type="button"
                              onClick={() => {
                                const merged = Array.from(
                                  new Set([...selectedPackProve, ...filteredPackProve.map((p) => p.id)])
                                );
                                setSelectedPackProve(merged);
                              }}
                              className="text-[11.5px] font-extrabold text-purple-700 hover:text-purple-900 hover:underline cursor-pointer"
                            >
                              ✓ Seleziona filtrate
                            </button>
                          )}
                          {selectedPackProve.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedPackProve([])}
                              className="text-[11.5px] font-bold text-rose-600 hover:text-rose-800 hover:underline cursor-pointer"
                            >
                              ✕ Svuota selezione
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {usedCrossCategoryFallback && filteredPackProve.length > 0 && (
                      <div className="px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-xs font-semibold">
                        ℹ️ Nessuna corrispondenza in <strong>{effectiveCategoryFilter}</strong>: mostrate{' '}
                        <strong>{filteredPackProve.length}</strong> prove trovate nelle altre categorie.
                      </div>
                    )}

                    <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg p-2 bg-slate-50 space-y-1">
                      {filteredPackProve.length === 0 ? (
                        <div className="text-center py-6 text-slate-400 text-[13px] italic">
                          Nessuna prova trovata per &quot;{packProveSearchTerm}&quot;. Prova con un termine diverso.
                        </div>
                      ) : (
                        filteredPackProve.map((p) => {
                          const selected = selectedPackProve.includes(p.id);
                          return (
                            <label
                              key={p.id}
                              className={`flex items-start justify-between gap-2 cursor-pointer py-1.5 px-2 rounded-md border transition ${
                                selected
                                  ? 'bg-purple-50/70 border-purple-200'
                                  : 'bg-white/70 border-transparent hover:bg-white hover:border-slate-200'
                              }`}
                            >
                              <div className="flex items-start gap-2 min-w-0 flex-1">
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  onChange={() => {
                                    if (selected) {
                                      setSelectedPackProve(selectedPackProve.filter((id) => id !== p.id));
                                    } else {
                                      setSelectedPackProve([...selectedPackProve, p.id]);
                                    }
                                  }}
                                  className="mt-0.5 rounded border-slate-300 text-purple-600 focus:ring-purple-500 shrink-0"
                                />
                                <div className="text-[13px] min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-semibold text-slate-800">
                                      {p.nome}
                                      {!p.accreditataAccredia && (
                                        <sup className="text-slate-700 font-black ml-0.5 text-[9.5px]" title="Prova NON accreditata da ACCREDIA">*</sup>
                                      )}
                                    </span>
                                    {p.accreditataAccredia && (
                                      <span className="px-1.5 py-0.5 bg-emerald-100/80 text-emerald-800 border border-emerald-300 rounded text-[9.5px] font-black uppercase tracking-wider shrink-0">
                                        🛡️ Accredia
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11.5px] text-slate-500 font-mono flex flex-wrap items-center gap-x-1.5 mt-0.5">
                                    <span>{p.metodoAnalitico || 'Metodo non specificato'}</span>
                                    {p.unitaMisura && (
                                      <span className="text-slate-400">• {p.unitaMisura}</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="flex flex-col items-end gap-0.5 shrink-0">
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 text-[10.5px] font-bold whitespace-nowrap">
                                  🔬 {p.categoriaMerceologica || 'Generale'}
                                </span>
                                <span className="font-mono font-bold text-xs text-emerald-700">
                                  €{(Number(p.prezzoListino) || 0).toFixed(2)}
                                </span>
                              </div>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Ordine personalizzato delle prove selezionate nel pacchetto */}
              {selectedPackProve.length > 0 && (
                <div className="border border-purple-200 rounded-xl bg-purple-50/35 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-purple-950 uppercase tracking-wider">
                      📋 Ordine delle Prove nel Pacchetto ({selectedPackProve.length})
                    </span>
                    {selectedPackProve.length > 1 && (
                      <span className="text-[11px] font-semibold text-purple-700">
                        Trascina una riga o usa ▲ / ▼ per cambiare l&apos;ordine
                      </span>
                    )}
                  </div>
                  <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                    {selectedPackProve.map((pid, idx) => {
                      const pInfo = getProvaInfo(pid);
                      return (
                        <div
                          key={pid}
                          draggable={selectedPackProve.length > 1}
                          onDragStart={() => setDragPackProvaIdx(idx)}
                          onDragOver={(e) => {
                            if (dragPackProvaIdx !== null) e.preventDefault();
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (dragPackProvaIdx !== null) {
                              setSelectedPackProve((prev) => moveArrayItem(prev, dragPackProvaIdx, idx));
                            }
                            setDragPackProvaIdx(null);
                          }}
                          onDragEnd={() => setDragPackProvaIdx(null)}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white rounded-lg border transition ${
                            dragPackProvaIdx === idx ? 'border-purple-400 opacity-60 ring-1 ring-purple-300' : 'border-purple-200/80 hover:border-purple-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            {selectedPackProve.length > 1 && (
                              <GripVertical className="h-3.5 w-3.5 text-purple-400 cursor-grab active:cursor-grabbing shrink-0" />
                            )}
                            <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-mono text-[11px] font-extrabold shrink-0">
                              #{idx + 1}
                            </span>
                            <div className="min-w-0 truncate">
                              <span className="font-bold text-[13px] text-slate-800">{pInfo?.nome || pid}</span>
                              {pInfo?.metodoAnalitico && (
                                <span className="text-[11.5px] text-slate-500 font-mono ml-1.5">({pInfo.metodoAnalitico})</span>
                              )}
                              {pInfo?.categoriaMerceologica && (
                                <span className="text-[10.5px] text-purple-700 bg-purple-50 border border-purple-200 px-1.5 py-0.5 rounded font-bold ml-1.5">
                                  🔬 {pInfo.categoriaMerceologica}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {selectedPackProve.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => setSelectedPackProve((prev) => moveArrayItem(prev, idx, idx - 1))}
                                  className="p-1 rounded text-purple-500 hover:text-purple-900 hover:bg-purple-100 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                  title="Sposta su"
                                >
                                  <ChevronUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === selectedPackProve.length - 1}
                                  onClick={() => setSelectedPackProve((prev) => moveArrayItem(prev, idx, idx + 1))}
                                  className="p-1 rounded text-purple-500 hover:text-purple-900 hover:bg-purple-100 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                  title="Sposta giù"
                                >
                                  <ChevronDown className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedPackProve((prev) => prev.filter((id) => id !== pid))}
                              className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer font-bold"
                              title="Rimuovi dal pacchetto"
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddPackage(false);
                    setEditingPacchetto(null);
                    setPackageName('');
                    setPackageDesc('');
                    setSelectedPackProve([]);
                    setPackagePrice('');
                  }}
                  className="px-4 py-1.5 border border-slate-200 text-slate-600 rounded-lg text-[13px]"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-[13px] font-bold transition"
                  id="submit-new-package"
                >
                  {editingPacchetto ? 'Salva Modifiche Pacchetto' : 'Registra Pacchetto Commerciale'}
                </button>
              </div>

            </form>
          </motion.div>
        ) : (
          /* VISUALIZZAZIONE TABELLE standard */
          <motion.div
            key={activeTab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-4"
          >
            {activeTab === 'preventivi' ? (
              activeViewingQuote ? (
                /* FINESTRA DEDICATA: SCHEDA VOCI PREVENTIVO */
                <motion.div
                  key={`view-quote-detail-${activeViewingQuote.id}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="space-y-4"
                >
                  {/* Barra Superiore con Pulsante Torna all'Elenco e Azioni Rapide */}
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => {
                          setExpandedQuoteId(null);
                          onClearSelectedPreventivo?.();
                        }}
                        className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 rounded-lg text-[13px] font-bold transition cursor-pointer border border-slate-200 shadow-2xs"
                        title="Ritorna all'elenco dei preventivi"
                        id="btn-back-to-quotes-list"
                      >
                        <ArrowLeft className="h-4 w-4 text-slate-600" />
                        <span>Torna all&apos;Elenco Preventivi</span>
                      </button>
                      <div className="hidden sm:block h-5 w-px bg-slate-200" />
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13px] text-slate-400 font-medium">Preventivo:</span>
                        <span className="font-mono font-black text-[15px] text-blue-900 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded">
                          {activeViewingQuote.codice}
                        </span>
                        {(activeViewingQuote.isRevisione || activeViewingQuote.revisione || /rev\./i.test(activeViewingQuote.codice)) && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-black bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs animate-fadeIn">
                            🔄 REVISIONE {String(activeViewingQuote.revisione || (() => {
                              const m = activeViewingQuote.codice.match(/Rev\.\s*(\d+)/i);
                              return m ? m[1] : '01';
                            })()).padStart(2, '0')}
                            {activeViewingQuote.codiceOrigine && (
                              <span className="font-semibold text-amber-800 text-xs">
                                (Integrazione di {activeViewingQuote.codiceOrigine})
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Azioni Rapide per questo Preventivo */}
                    <div className="flex flex-wrap items-center gap-2">
                      {onCreateAccettazioneFromPreventivo && (
                        <button
                          onClick={() => onCreateAccettazioneFromPreventivo(activeViewingQuote.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition text-[13px] font-extrabold cursor-pointer shadow-2xs ${
                            activeViewingQuote.stato === 'Approvato'
                              ? 'bg-teal-600 text-white hover:bg-teal-700 border-teal-700'
                              : 'bg-teal-50 text-teal-800 hover:bg-teal-600 hover:text-white border-teal-200'
                          }`}
                          title="Apri direttamente la scheda di Nuova Accettazione Campione precompilata con questo preventivo"
                        >
                          <span>🧪 Accetta Campione</span>
                        </button>
                      )}

                      <button
                        onClick={() => handleOpenEditPreventivo(activeViewingQuote)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white rounded-lg border border-blue-200 transition text-[13px] font-bold cursor-pointer shadow-2xs"
                        title="Modifica questo preventivo"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Modifica</span>
                      </button>

                      <button
                        onClick={() => handleCloneOrRevisionQuote(activeViewingQuote, true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-800 hover:bg-amber-600 hover:text-white rounded-lg border border-amber-200 transition text-[13px] font-bold cursor-pointer shadow-2xs"
                        title="Crea una revisione o un'offerta integrativa per prove aggiuntive"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Crea Revisione / Integrazione</span>
                      </button>

                      <button
                        onClick={() => handleOpenSaveAsPackage(activeViewingQuote)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white rounded-lg border border-emerald-200 transition text-[13px] font-bold cursor-pointer shadow-2xs"
                        title="Salva questo preventivo come pacchetto di analisi riutilizzabile"
                      >
                        <FolderPlus className="h-3.5 w-3.5" />
                        <span>Salva come Pacchetto</span>
                      </button>

                      <button
                        onClick={() => {
                          try {
                            localStorage.setItem('lab_print_quote_preview', JSON.stringify(activeViewingQuote));
                            localStorage.setItem('lab_preventivi', JSON.stringify(preventivi));
                          } catch (err) {}
                          setPrintPreviewQuote(activeViewingQuote);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-600 text-purple-700 hover:text-white rounded-lg border border-purple-200 transition text-[13px] font-bold cursor-pointer shadow-2xs"
                        title="Vedi anteprima di stampa ufficiale"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Stampa Ufficiale</span>
                      </button>
                    </div>
                  </div>

                  {/* Contenitore Principale Voci Preventivo */}
                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4 text-[13px]">
                    {/* Intestazione Preventivo & Validità */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                      <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <h3 className="text-xl font-black text-slate-800 font-mono flex items-center gap-2">
                            <FileText className="h-5 w-5 text-blue-600" />
                            {activeViewingQuote.codice}
                          </h3>
                          {/* Badge Stato Contabile con cambio rapido */}
                          <button
                            onClick={() => handleToggleState(activeViewingQuote.id, activeViewingQuote.stato)}
                            className={`px-3 py-1 rounded-full text-xs font-extrabold tracking-wide uppercase transition cursor-pointer select-none inline-flex items-center gap-1.5 ${
                              activeViewingQuote.stato === 'Approvato'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                : activeViewingQuote.stato === 'In Approvazione'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
                                : activeViewingQuote.stato === 'Scaduto'
                                ? 'bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100'
                                : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                            }`}
                            title="Clicca per cambiare lo stato contabile con tracciabilità audit"
                          >
                            {activeViewingQuote.stato === 'Approvato' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                            {activeViewingQuote.stato === 'In Approvazione' && <Clock className="h-3.5 w-3.5 shrink-0" />}
                            {activeViewingQuote.stato === 'Rifiutato' && <XCircle className="h-3.5 w-3.5 shrink-0" />}
                            {activeViewingQuote.stato === 'Scaduto' && <XCircle className="h-3.5 w-3.5 shrink-0" />}
                            <span>{activeViewingQuote.stato}</span>
                          </button>

                          {activeViewingQuote.nascondiPrezziSingoli && (activeViewingQuote.proveSelezionate.length + activeViewingQuote.pacchettiSelezionati.length) > 1 && (
                            <span className="text-[11px] text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1 shadow-2xs">
                              <EyeOff className="h-3.5 w-3.5" /> Prezzi delle singole voci nascosti in stampa
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          Data emissione: <strong className="text-slate-700 font-sans">{formatDateItalianFullMonth(activeViewingQuote.dataCreazione)}</strong>
                        </p>

                        {/* Riquadro Protocollo Ufficiale con modifica rapida */}
                        <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                          {editingProtocolId === activeViewingQuote.id ? (
                            <div className="bg-blue-50/95 border border-blue-200 p-2 rounded-lg flex items-center gap-2 flex-wrap shadow-2xs animate-fadeIn">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-bold text-slate-500 uppercase">N° Prot:</span>
                                <input
                                  type="text"
                                  value={protocolNumberInput}
                                  onChange={(e) => setProtocolNumberInput(e.target.value)}
                                  placeholder="es. 2026/045"
                                  className="w-28 text-xs font-mono font-bold px-2 py-1 bg-white border border-blue-300 rounded focus:ring-1 focus:ring-blue-500 focus:outline-none"
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveProtocol(activeViewingQuote);
                                    if (e.key === 'Escape') handleCancelEditProtocol();
                                  }}
                                />
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-bold text-slate-500 uppercase">Data:</span>
                                <input
                                  type="date"
                                  value={protocolDateInput}
                                  onChange={(e) => setProtocolDateInput(e.target.value)}
                                  className="text-xs font-sans px-2 py-1 bg-white border border-blue-300 rounded focus:ring-1 focus:ring-blue-500 focus:outline-none"
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveProtocol(activeViewingQuote);
                                    if (e.key === 'Escape') handleCancelEditProtocol();
                                  }}
                                />
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleSaveProtocol(activeViewingQuote)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded shadow-2xs cursor-pointer transition"
                                  title="Salva protocollo"
                                >
                                  <Check className="h-3 w-3" /> Salva
                                </button>
                                <button
                                  type="button"
                                  onClick={handleCancelEditProtocol}
                                  className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-slate-300 hover:bg-slate-100 text-slate-600 text-[11px] font-semibold rounded cursor-pointer transition"
                                  title="Annulla modifiche"
                                >
                                  <X className="h-3 w-3" /> Annulla
                                </button>
                              </div>
                            </div>
                          ) : activeViewingQuote.numeroProtocollo ? (
                            <div className="inline-flex items-center gap-2 bg-indigo-50/70 border border-indigo-200/80 px-2.5 py-1 rounded-lg">
                              <span className="text-xs text-indigo-900 font-bold font-mono">
                                Protocollo: N° {activeViewingQuote.numeroProtocollo}
                              </span>
                              {activeViewingQuote.dataProtocollo && (
                                <span className="text-[11px] text-slate-600 font-medium">
                                  del {formatDateItalianFullMonth(activeViewingQuote.dataProtocollo)}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => handleStartEditProtocol(activeViewingQuote)}
                                className="p-0.5 hover:bg-indigo-100 rounded text-indigo-600 transition cursor-pointer"
                                title="Modifica / correggi numero e data protocollo"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleStartEditProtocol(activeViewingQuote)}
                              className="text-[11px] font-medium text-slate-500 hover:text-blue-600 border border-dashed border-slate-300 hover:border-blue-400 hover:bg-blue-50/50 px-2.5 py-1 rounded-lg transition cursor-pointer inline-flex items-center gap-1.5"
                              title="Inserisci manualmente numero di protocollo e data"
                            >
                              <Plus className="h-3 w-3" />
                              <span>Assegna Protocollo</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Validità Offerta */}
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-left md:text-right min-w-[220px]">
                        <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Validità Commerciale</span>
                        {(() => {
                          const status = getOfferValidityStatus(activeViewingQuote.dataCreazione, activeViewingQuote.validitaOfferta);
                          const scadenzaFormattata = formatDateItalianFullMonth(status.scadenzaFormattata);
                          if (status.expired) {
                            return (
                              <div className="mt-1">
                                <span className="text-xs font-black text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded inline-flex items-center gap-1">
                                  ⚠️ Offerta Scaduta ({scadenzaFormattata})
                                </span>
                              </div>
                            );
                          } else if (status.isToday) {
                            return (
                              <div className="mt-1">
                                <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded inline-flex items-center gap-1">
                                  Scade oggi ({scadenzaFormattata})
                                </span>
                              </div>
                            );
                          } else {
                            return (
                              <div className="mt-1 flex items-center md:justify-end gap-1.5">
                                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                                  ⏳ {status.daysLeft} gg rimasti
                                </span>
                                <span className="text-[11px] text-slate-500 font-medium">fino al {scadenzaFormattata}</span>
                              </div>
                            );
                          }
                        })()}
                      </div>
                    </div>

                    {/* Dati Committente / Cliente */}
                    {(() => {
                      const cl = clients.find(c => c.id === activeViewingQuote.clienteId);
                      return (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/80 text-[13px]">
                          <div>
                            <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider block">Intestatario / Cliente:</span>
                            <span className="font-black text-slate-900 text-[15px] block mt-0.5">{cl?.denominazione || getClienteName(activeViewingQuote.clienteId)}</span>
                            {cl?.email && <span className="text-xs text-slate-500 block truncate">Email: {cl.email}</span>}
                          </div>
                          <div>
                            <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider block">P.IVA / Codice Fiscale:</span>
                            <span className="font-mono font-bold text-slate-700 block mt-0.5">{cl?.partitaIva || cl?.codiceFiscale || 'N.D.'}</span>
                            {cl?.pec && <span className="text-xs text-slate-500 block truncate">PEC: {cl.pec}</span>}
                          </div>
                          <div>
                            <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider block">Indirizzo & Recapiti:</span>
                            <span className="text-slate-700 block mt-0.5">{cl?.indirizzo ? `${cl.indirizzo}${cl.comune ? ` - ${cl.comune}` : ''}` : 'N.D.'}</span>
                            {cl?.telefono && <span className="text-xs text-slate-500 block">Tel: {cl.telefono}</span>}
                          </div>
                        </div>
                      );
                    })()}

                    {/* QUADRO SINOTTICO DIFFERENZE REVISIONE (se questo preventivo è una revisione/integrazione) */}
                    {(() => {
                      const isRev = !!(activeViewingQuote.isRevisione || activeViewingQuote.revisione || /rev\./i.test(activeViewingQuote.codice));
                      if (!isRev) return null;
                      const baseCode = activeViewingQuote.codiceOrigine || activeViewingQuote.codice.replace(/\s+Rev\.\s*\d+/i, '').trim();
                      const parentQuote = preventivi.find(p => p.id === activeViewingQuote.preventivoOrigineId)
                        || preventivi.find(p => p.id !== activeViewingQuote.id && p.codice === baseCode);
                      if (!parentQuote) return null;

                      const oldProveIds = new Set((parentQuote.proveSelezionate || []).map(x => x.provaId));
                      const newProveIds = new Set((activeViewingQuote.proveSelezionate || []).map(x => x.provaId));
                      const addedProve = (activeViewingQuote.proveSelezionate || []).filter(x => !oldProveIds.has(x.provaId));
                      const removedProve = (parentQuote.proveSelezionate || []).filter(x => !newProveIds.has(x.provaId));

                      const oldPackIds = new Set((parentQuote.pacchettiSelezionati || []).map(x => x.pacchettoId));
                      const newPackIds = new Set((activeViewingQuote.pacchettiSelezionati || []).map(x => x.pacchettoId));
                      const addedPacks = (activeViewingQuote.pacchettiSelezionati || []).filter(x => !oldPackIds.has(x.pacchettoId));
                      const removedPacks = (parentQuote.pacchettiSelezionati || []).filter(x => !newPackIds.has(x.pacchettoId));

                      const deltaTotale = activeViewingQuote.totale - parentQuote.totale;
                      const deltaSconto = (activeViewingQuote.scontoPercentuale || 0) - (parentQuote.scontoPercentuale || 0);

                      return (
                        <div className="p-3.5 bg-amber-50/80 border border-amber-300 rounded-xl space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-amber-200">
                            <span className="font-black text-amber-950 uppercase tracking-wider text-[10.5px] flex items-center gap-1.5">
                              🔄 Confronto Differenze rispetto al Preventivo Originale ({parentQuote.codice})
                            </span>
                            <span className={`font-mono font-black px-2 py-0.5 rounded text-[11px] ${
                              deltaTotale > 0 ? 'bg-amber-200 text-amber-950' : deltaTotale < 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                            }`}>
                              Δ Importo Netto: {deltaTotale >= 0 ? `+€${deltaTotale.toFixed(2)}` : `-€${Math.abs(deltaTotale).toFixed(2)}`}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
                            <div className="bg-white/90 p-2 rounded border border-amber-200/80">
                              <span className="font-extrabold text-emerald-800 block text-[10px] uppercase">➕ Voci Integrate / Aggiunte:</span>
                              {(addedProve.length === 0 && addedPacks.length === 0) ? (
                                <span className="text-slate-400 italic text-[10.5px]">Nessuna nuova voce aggiunta</span>
                              ) : (
                                <ul className="mt-1 space-y-0.5 text-slate-700 font-semibold">
                                  {addedProve.map((ap, i) => (
                                    <li key={i}>• {getProvaInfo(ap.provaId)?.nome || 'Prova'} (x{ap.quantita})</li>
                                  ))}
                                  {addedPacks.map((apk, i) => (
                                    <li key={i}>• 📦 {getPacchettoInfo(apk.pacchettoId)?.nome || 'Pacchetto'} (x{apk.quantita})</li>
                                  ))}
                                </ul>
                              )}
                            </div>
                            <div className="bg-white/90 p-2 rounded border border-amber-200/80">
                              <span className="font-extrabold text-rose-800 block text-[10px] uppercase">➖ Voci Rimosse:</span>
                              {(removedProve.length === 0 && removedPacks.length === 0) ? (
                                <span className="text-slate-400 italic text-[10.5px]">Nessuna voce rimossa</span>
                              ) : (
                                <ul className="mt-1 space-y-0.5 text-slate-700 font-semibold">
                                  {removedProve.map((rp, i) => (
                                    <li key={i}>• {getProvaInfo(rp.provaId)?.nome || 'Prova'}</li>
                                  ))}
                                  {removedPacks.map((rpk, i) => (
                                    <li key={i}>• 📦 {getPacchettoInfo(rpk.pacchettoId)?.nome || 'Pacchetto'}</li>
                                  ))}
                                </ul>
                              )}
                            </div>
                            <div className="bg-white/90 p-2 rounded border border-amber-200/80 space-y-1">
                              <span className="font-extrabold text-amber-900 block text-[10px] uppercase">📊 Sintesi Economica:</span>
                              <div className="text-slate-700">Originale ({parentQuote.codice}): <strong className="font-mono">€{parentQuote.totale.toFixed(2)}</strong></div>
                              <div className="text-slate-900">Revisione attuale: <strong className="font-mono">€{activeViewingQuote.totale.toFixed(2)}</strong></div>
                              {deltaSconto !== 0 && (
                                <div className="text-rose-700 font-bold text-[10px]">
                                  Sconto: da {parentQuote.scontoPercentuale || 0}% a {activeViewingQuote.scontoPercentuale || 0}%
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Elenco Voci & Prove Incluse */}
                    {(() => {
                      const isPriceHidden = activeViewingQuote.nascondiPrezziSingoli && (activeViewingQuote.proveSelezionate.length + activeViewingQuote.pacchettiSelezionati.length) > 1;
                      const totVoci = activeViewingQuote.proveSelezionate.length + activeViewingQuote.pacchettiSelezionati.length;

                      return (
                        <div className="space-y-3 pt-2">
                          <div className="flex justify-between items-center">
                            <div className="text-[13px] font-black text-slate-700 uppercase tracking-wider flex flex-wrap items-center gap-2">
                              <span>📊 Voci e Prove del Tariffario Inclusi</span>
                              <span className="text-[11.5px] bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 rounded-full font-bold font-mono">
                                {totVoci} {totVoci === 1 ? 'Voce' : 'Voci'} ({activeViewingQuote.proveSelezionate?.length || 0} Prove, {activeViewingQuote.pacchettiSelezionati?.length || 0} Pacchetti)
                              </span>
                              <span className="text-[11px] bg-slate-100 text-slate-600 border border-slate-200 px-2 py-0.5 rounded-full font-semibold normal-case tracking-normal print:hidden">
                                ⇅ Usa ▲ / ▼ per riordinare le prove
                              </span>
                            </div>
                          </div>

                          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                            <table className="w-full text-left border-collapse text-[13px]">
                              <thead>
                                <tr 
                                  className="bg-[#f2e8dc] text-[#4a3525] font-bold text-[11px] uppercase tracking-wider border-b border-[#dfd2c4]"
                                  style={{ backgroundColor: '#f2e8dc', color: '#4a3525' }}
                                >
                                  <th className="py-2.5 px-3.5">Prova / Pacchetto / Parametro</th>
                                  <th className="py-2.5 px-3.5">Metodo Analitico</th>
                                  <th className="py-2.5 px-3.5 text-center">Qtà</th>
                                  {!isPriceHidden ? (
                                    <>
                                      <th className="py-2.5 px-3.5 text-right">Unitario</th>
                                      <th className="py-2.5 px-3.5 text-right">Totale Netto</th>
                                    </>
                                  ) : (
                                    <th className="py-2.5 px-3.5 text-center">Note Prezzo</th>
                                  )}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200">
                                {renderGroupedItems(activeViewingQuote, isPriceHidden, false, true)}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })()}

                    {/* MODALITÀ E CONDIZIONI APPLICATE AL PREVENTIVO */}
                    {(() => {
                      const activeConds = filterActiveConditions(activeViewingQuote);
                      if (activeConds.length === 0) return null;
                      return (
                        <div className="py-3.5 px-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                          <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                            <span className="font-black text-slate-700 uppercase text-[11.5px] tracking-wider flex items-center gap-1.5">
                              📋 Modalità, Clausole e Condizioni di Fornitura Applicate ({activeConds.length})
                            </span>
                            <span className="text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded font-bold">
                              {activeViewingQuote.validitaOfferta || 'Validità 90 Giorni'}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[13px]">
                            {activeConds.map((cond, cIdx) => (
                              <div key={cond.key || cIdx} className="bg-white p-2.5 rounded-lg border border-slate-200/80 shadow-2xs space-y-1">
                                <span className="font-extrabold text-[11.5px] text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                                  <span className="w-4 h-4 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-[10px] font-black">
                                    {cIdx + 1}
                                  </span>
                                  {cond.label}:
                                </span>
                                <div className="text-[12.5px] text-slate-700 pl-5 whitespace-pre-line leading-relaxed font-sans">
                                  {cond.text}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Note di preventivo */}
                    {activeViewingQuote.note && (
                      <div className="py-3 px-4 bg-emerald-50/20 border border-emerald-200 rounded-xl text-slate-700 text-xs leading-relaxed">
                        <span className="font-bold text-emerald-800 block uppercase text-[10px] tracking-wider mb-1">
                          Note Specifiche del Preventivo:
                        </span>
                        <p className="italic m-0 text-slate-600 font-medium">&quot;{activeViewingQuote.note}&quot;</p>
                      </div>
                    )}

                    {/* Registro Audit e Tracciabilità Stati */}
                    <div className="py-3.5 px-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                      <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                        <span className="font-black text-slate-600 uppercase text-[10px] tracking-wider flex items-center gap-1.5">
                          📊 Registro Audit e Tracciabilità Stati
                        </span>
                        <span className="text-[10px] bg-slate-200 text-slate-700 px-2.5 py-0.5 rounded-full font-bold">
                          {activeViewingQuote.statoHistory?.length || 0} Eventi registrati
                        </span>
                      </div>
                      {activeViewingQuote.statoHistory && activeViewingQuote.statoHistory.length > 0 ? (
                        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                          {activeViewingQuote.statoHistory.map((h, hIdx) => (
                            <div key={hIdx} className="text-xs flex justify-between items-start p-2 bg-white border border-slate-200/80 rounded-lg shadow-2xs">
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="font-bold text-slate-400 text-[10px] uppercase">Cambio Stato:</span>
                                  <span className="text-slate-400 font-bold font-mono text-[10px] uppercase line-through">{h.statoPrecedente || 'Iniziale'}</span>
                                  <span className="text-slate-400 font-bold">&rarr;</span>
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-black tracking-wider uppercase ${
                                    h.statoNuovo === 'Approvato' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                    h.statoNuovo === 'Invio alla Fatturazione' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                                    h.statoNuovo === 'In Approvazione' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                                    'bg-rose-50 text-rose-700 border border-rose-200'
                                  }`}>{h.statoNuovo}</span>
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  Modificato da: <strong className="text-slate-800 font-bold">{h.operatore}</strong>
                                </div>
                              </div>
                              <span className="text-[11px] text-slate-400 font-mono font-bold shrink-0">{h.dataOra}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-slate-400 text-xs italic leading-relaxed">
                          Nessuna modifica di stato registrata. Clicca sul badge dello stato contabile per registrare un cambio stato tracciabile e firmato.
                        </p>
                      )}
                    </div>

                    {/* Totali Riassunti */}
                    {(() => {
                      const detailVat = computeVatBreakdownFromGross(activeViewingQuote.totale, 0);
                      const detailGroups = groupQuoteItemsByCategory(
                        activeViewingQuote.proveSelezionate || [],
                        activeViewingQuote.pacchettiSelezionati || [],
                        (p) => getProvaInfo(p.provaId)?.categoriaMerceologica,
                        (pk) => getPacchettoInfo(pk.pacchettoId)?.categoriaMerceologica
                      );
                      const detailCatSummary = computeQuoteCategoryTotals({
                        groups: detailGroups,
                        discountPercent: activeViewingQuote.scontoPercentuale || 0,
                        isTotaleManualeForfait: Boolean(activeViewingQuote.isTotaleManualeForfait),
                        totaleManualeForfait: activeViewingQuote.totaleManualeForfait,
                        forfaitPerGruppo: activeViewingQuote.forfaitPerGruppo || {},
                      });
                      return (
                        <div className="pt-4 border-t border-slate-200 flex flex-col items-end space-y-2">
                          <div className="w-full sm:w-80 bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 shadow-2xs">
                            {detailCatSummary.scontoTotaleApplicato > 0 && activeViewingQuote.scontoPercentuale ? (
                              <>
                                <div className="flex justify-between text-slate-500 font-medium text-[13px]">
                                  <span>Imponibile Lordo:</span>
                                  <span className="font-mono font-bold text-slate-700">€{(activeViewingQuote.totale + detailCatSummary.scontoTotaleApplicato).toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between text-rose-600 font-bold text-[13px] bg-rose-50 px-2 py-1 rounded-lg border border-rose-100">
                                  <span>Sconto Applicato ({activeViewingQuote.scontoPercentuale}%):</span>
                                  <span className="font-mono">-€{detailCatSummary.scontoTotaleApplicato.toFixed(2)}</span>
                                </div>
                              </>
                            ) : null}
                            <div className="flex justify-between items-center text-[13px] font-bold text-slate-800">
                              <span className="flex items-center gap-1.5 flex-wrap">
                                Imponibile Netto:
                                {activeViewingQuote.isTotaleManualeForfait ? (
                                  <span className="px-1.5 py-0.5 text-[9px] font-extrabold bg-amber-100 text-amber-700 border border-amber-300 rounded uppercase tracking-wider">A Forfait</span>
                                ) : detailCatSummary.hasAnyGroupForfait ? (
                                  <span className="px-1.5 py-0.5 text-[9px] font-extrabold bg-amber-100 text-amber-700 border border-amber-300 rounded uppercase tracking-wider">
                                    {detailCatSummary.allIncludedGroupsForfait ? 'A Forfait' : 'Forfait Categorie'}
                                  </span>
                                ) : null}
                              </span>
                              <span className="font-mono">{formatEuroIt(detailVat.imponibileNetto)}</span>
                            </div>
                            <div className="flex justify-between items-center text-[13px] text-slate-600">
                              <span>IVA (22%):</span>
                              <span className="font-mono font-semibold">{formatEuroIt(detailVat.iva)}</span>
                            </div>
                            <div className="bg-slate-900 text-white rounded-xl px-4 py-2.5 flex justify-between items-baseline gap-3 shadow-md mt-1">
                              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">TOTALE CON IVA:</span>
                              <span className="text-xl font-black text-amber-400 font-mono">
                                {formatEuroIt(detailVat.totaleConIva)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </motion.div>
              ) : (
              /* TABELLA PREVENTIVI */
              <div className="bg-white border border-slate-100 rounded-xl shadow-sm overflow-hidden p-5">
                <h4 className="font-extrabold text-[15px] text-slate-800 uppercase tracking-wider mb-4 border-b border-slate-100 pb-2 flex justify-between items-center">
                  <span>Archivio Storico Preventivi Elaborati</span>
                  <span className="text-[12.5px] font-mono lowercase text-slate-400">fai clic sullo stato per modificarlo rapidamente</span>
                </h4>

                {/* Pannello Ricerca e Filtri (Richiesta Utente) */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4.5 mb-5 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                    <span className="text-[13px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      🔎 Filtri di Ricerca ed Ordinamento Preventivi
                    </span>
                    {(prevSearchQuery || prevYearFilter !== 'Tutti' || prevStatusFilter !== 'Tutti' || prevValidityFilter !== 'Tutti' || prevDateFrom || prevDateTo || prevSortBy !== 'data-desc') && (
                      <button
                        onClick={() => {
                          setPrevSearchQuery('');
                          setPrevYearFilter('Tutti');
                          setPrevStatusFilter('Tutti');
                          setPrevValidityFilter('Tutti');
                          setPrevDateFrom('');
                          setPrevDateTo('');
                          setPrevSortBy('data-desc');
                        }}
                        className="text-[11px] font-black text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-150 px-2.5 py-1 rounded transition flex items-center gap-1 cursor-pointer self-start md:self-auto"
                      >
                        Reset Filtri ↩
                      </button>
                    )}
                  </div>

                  {/* Barra Stato Contatori Progressivi Annuali (Verifica immediata numerazione per anno) */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 pb-2 border-b border-slate-200/70">
                    <span className="text-[11px] font-black uppercase text-slate-500 tracking-wider">
                      🔢 Contatori Serie Annuali:
                    </span>
                    {anniNumerazionePreventivi.slice(0, 4).map(y => {
                      const cInfo = getQuoteCounterInfo(y);
                      const isActiveYear = prevYearFilter === String(y);
                      return (
                        <button
                          key={y}
                          type="button"
                          onClick={() => setPrevYearFilter(isActiveYear ? 'Tutti' : String(y))}
                          className={`px-2.5 py-1 rounded-lg text-[11.5px] font-mono font-bold transition cursor-pointer border flex items-center gap-1.5 ${
                            isActiveYear
                              ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50/50'
                          }`}
                          title={`Clicca per filtrare i preventivi della serie ${y}. Prossimo codice disponibile: ${cInfo.suggestedCode}`}
                        >
                          <span className="font-sans font-black">Anno {y}:</span>
                          <span>{cInfo.countForYear} emessi</span>
                          <span className={isActiveYear ? 'text-blue-100' : 'text-emerald-700 font-extrabold'}>
                            (Prossimo: {cInfo.suggestedCode})
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-3">
                    {/* Barra Ricerca Cliente / Codice */}
                    <div className="sm:col-span-2 md:col-span-3 relative">
                      <label className="block text-[10.5px] font-black uppercase text-slate-400 tracking-wider mb-1">Cerca Cliente o Codice</label>
                      <div className="relative">
                        <input
                          type="text"
                          value={prevSearchQuery}
                          onChange={(e) => setPrevSearchQuery(e.target.value)}
                          placeholder="Digita P.IVA, cliente o codice..."
                          className="w-full text-[13px] font-bold pl-8.5 pr-7 py-1.5 bg-white border border-slate-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-lg outline-none placeholder-slate-400 text-slate-805"
                        />
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                        {prevSearchQuery && (
                          <button
                            onClick={() => setPrevSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 font-black cursor-pointer text-xs"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Filtro per Anno Serie */}
                    <div className="md:col-span-1">
                      <label className="block text-[10.5px] font-black uppercase text-slate-400 tracking-wider mb-1">Anno Serie</label>
                      <select
                        value={prevYearFilter}
                        onChange={(e) => setPrevYearFilter(e.target.value)}
                        className="w-full text-[13px] font-bold p-1.5 bg-white border border-slate-200 focus:border-blue-500 rounded-lg outline-none text-slate-805 cursor-pointer"
                      >
                        <option value="Tutti">📅 Tutti</option>
                        {anniNumerazionePreventivi.map(y => (
                          <option key={y} value={String(y)}>{y}</option>
                        ))}
                      </select>
                    </div>

                    {/* Filtro per Stato */}
                    <div className="md:col-span-2">
                      <label className="block text-[10.5px] font-black uppercase text-slate-400 tracking-wider mb-1">Stato</label>
                      <select
                        value={prevStatusFilter}
                        onChange={(e) => setPrevStatusFilter(e.target.value)}
                        className="w-full text-[13px] font-bold p-1.5 bg-white border border-slate-200 focus:border-blue-500 rounded-lg outline-none text-slate-805 cursor-pointer"
                      >
                        <option value="Tutti">🟢 Tutti gli stati</option>
                        <option value="In Approvazione">⏳ In Approvazione</option>
                        <option value="Approvato">✅ Approvato</option>
                        <option value="Rifiutato">❌ Rifiutato</option>
                        <option value="Scaduto">⚠️ Scaduto</option>
                      </select>
                    </div>

                    {/* Filtro per Validità Offerta */}
                    <div className="md:col-span-2">
                      <label className="block text-[10.5px] font-black uppercase text-slate-400 tracking-wider mb-1">Validità Offerta</label>
                      <select
                        value={prevValidityFilter}
                        onChange={(e) => setPrevValidityFilter(e.target.value)}
                        className="w-full text-[13px] font-bold p-1.5 bg-white border border-slate-200 focus:border-blue-500 rounded-lg outline-none text-slate-805 cursor-pointer"
                      >
                        <option value="Tutti">⏱️ Qualsiasi scadenza</option>
                        <option value="Validi">⏳ Offerte Valide</option>
                        <option value="InScadenza">⚠️ In Scadenza (≤10 gg)</option>
                        <option value="Scaduti">❌ Offerte Scadute</option>
                      </select>
                    </div>

                    {/* Range Date - DA */}
                    <div className="md:col-span-1">
                      <label className="block text-[10.5px] font-black uppercase text-slate-400 tracking-wider mb-1">Dal</label>
                      <input
                        type="date"
                        value={prevDateFrom}
                        onChange={(e) => setPrevDateFrom(e.target.value)}
                        className="w-full text-[13px] font-bold p-1 bg-white border border-slate-200 focus:border-blue-500 rounded-lg outline-none text-slate-855 cursor-pointer"
                      />
                    </div>

                    {/* Range Date - A */}
                    <div className="md:col-span-1">
                      <label className="block text-[10.5px] font-black uppercase text-slate-400 tracking-wider mb-1">Al</label>
                      <input
                        type="date"
                        value={prevDateTo}
                        onChange={(e) => setPrevDateTo(e.target.value)}
                        className="w-full text-[13px] font-bold p-1 bg-white border border-slate-200 focus:border-blue-500 rounded-lg outline-none text-slate-855 cursor-pointer"
                      />
                    </div>

                    {/* Ordinamento */}
                    <div className="md:col-span-2">
                      <label className="block text-[10.5px] font-black uppercase text-slate-400 tracking-wider mb-1">Ordina per</label>
                      <select
                        value={prevSortBy}
                        onChange={(e) => setPrevSortBy(e.target.value)}
                        className="w-full text-[13px] font-bold p-1.5 bg-white border border-slate-200 focus:border-blue-500 rounded-lg outline-none text-slate-805 cursor-pointer"
                      >
                        <option value="data-desc">📅 Più recenti</option>
                        <option value="data-asc">📅 Meno recenti</option>
                        <option value="importo-desc">💰 Totale descrescente</option>
                        <option value="importo-asc">💰 Totale crescente</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Stats Riepilogative dei Preventivi Filtrati */}
                {preventivi.length > 0 && (
                  (() => {
                    const filteredQuotesCount = filteredAndSortedQuotes.length;
                    const filteredTotalSum = filteredAndSortedQuotes.reduce((sum, p) => sum + p.totale, 0);
                    const approvedCount = filteredAndSortedQuotes.filter(p => p.stato === 'Approvato').length;
                    const filteredApprovatiSum = filteredAndSortedQuotes.filter(p => p.stato === 'Approvato').reduce((sum, p) => sum + p.totale, 0);
                    const pendingCount = filteredAndSortedQuotes.filter(p => p.stato === 'In Approvazione').length;
                    const filteredPendingSum = filteredAndSortedQuotes.filter(p => p.stato === 'In Approvazione').reduce((sum, p) => sum + p.totale, 0);

                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5 animate-fadeIn">
                        <div className="bg-slate-50 border border-slate-200/80 p-3 rounded-xl text-left">
                          <span className="block text-[10.5px] font-black text-slate-400 uppercase tracking-widest">Totale Preventivi</span>
                          <span className="text-lg font-black text-slate-800 font-mono leading-none block mt-1">{filteredQuotesCount}</span>
                          <span className="text-[11px] font-medium text-slate-400 block mt-0.5">su {preventivi.length} registrati</span>
                        </div>

                        <div className="bg-emerald-50/30 border border-emerald-100 p-3 rounded-xl text-left">
                          <span className="block text-[10.5px] font-black text-emerald-800/80 uppercase tracking-widest">Approvati</span>
                          <span className="text-lg font-black text-emerald-700 font-mono leading-none block mt-1">
                            €{filteredApprovatiSum.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                          <span className="text-[11px] font-bold text-emerald-600 block mt-0.5">{approvedCount} preventivi</span>
                        </div>

                        <div className="bg-amber-50/30 border border-amber-100 p-3 rounded-xl text-left">
                          <span className="block text-[10.5px] font-black text-amber-800/80 uppercase tracking-widest">In Approvazione</span>
                          <span className="text-lg font-black text-amber-700 font-mono leading-none block mt-1">
                            €{filteredPendingSum.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                          <span className="text-[11px] font-bold text-amber-600 block mt-0.5">{pendingCount} in attesa</span>
                        </div>

                        <div className="bg-slate-50 border border-slate-200/80 p-3 rounded-xl text-left">
                          <span className="block text-[10.5px] font-black text-slate-400 uppercase tracking-widest">Valore Complessivo</span>
                          <span className="text-lg font-black text-slate-900 font-mono leading-none block mt-1">
                            €{filteredTotalSum.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                          <span className="text-[11px] font-medium text-slate-400 block mt-0.5">Imponibile filtrato</span>
                        </div>
                      </div>
                    );
                  })()
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider bg-slate-50/55 text-[11px]">
                        <th className="py-2.5 px-3">Codice</th>
                        <th className="py-2.5 px-3">Protocollo (N° e Data)</th>
                        <th className="py-2.5 px-3">Cliente</th>
                        <th className="py-2.5 px-3">Emissione e Validità</th>
                        <th className="py-2.5 px-3">Voci</th>
                        <th className="py-2.5 px-3 text-right">Totale Netto</th>
                        <th className="py-2.5 px-3 text-center">Stato</th>
                        <th className="py-2.5 px-3 text-center">Azioni</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {preventivi.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center py-10 text-slate-400">
                            Nessun preventivo elaborato in archivio. Clicca su "Componi Preventivo" in alto.
                          </td>
                        </tr>
                      ) : (() => {
                        const filteredList = filteredAndSortedQuotes;

                        if (filteredList.length === 0) {
                          return (
                            <tr>
                              <td colSpan={8} className="text-center py-10 text-slate-400 font-semibold italic">
                                Nessun preventivo corrisponde ai filtri di ricerca impostati.
                              </td>
                            </tr>
                          );
                        }

                        return filteredList.map(prev => {
                          const totVoci = prev.proveSelezionate.length + prev.pacchettiSelezionati.length;
                          return (
                            <tr 
                              key={prev.id}
                              id={`quote-row-${prev.id}`}
                              className={`transition duration-300 border-b border-slate-100 ${
                                selectedPreventivoId === prev.id 
                                  ? 'bg-amber-50/50 hover:bg-amber-100/50 ring-2 ring-amber-400 ring-offset-0' 
                                  : 'hover:bg-slate-50/50'
                              }`}
                            >
                              <td className="py-3 px-3">
                                <button
                                  onClick={() => {
                                    setExpandedQuoteId(prev.id);
                                    if (selectedPreventivoId) {
                                      onClearSelectedPreventivo?.();
                                    }
                                  }}
                                  className="font-mono font-bold text-blue-600 hover:text-blue-800 transition cursor-pointer text-left flex items-center gap-1.5 focus:outline-none group"
                                  title="Clicca per aprire la scheda del preventivo (visualizza, modifica o stampa)"
                                >
                                  <Eye className="h-3.5 w-3.5 text-blue-500 group-hover:scale-110 transition-transform" />
                                  <span className="underline decoration-blue-300 underline-offset-2 hover:decoration-blue-600">{prev.codice}</span>
                                </button>
                                {(prev.isRevisione || prev.revisione || /rev\./i.test(prev.codice)) && (
                                  <div className="mt-1 flex items-center gap-1 flex-wrap">
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-black bg-amber-100 text-amber-800 border border-amber-300 shadow-2xs">
                                      🔄 REV. {String(prev.revisione || (() => {
                                        const m = prev.codice.match(/Rev\.\s*(\d+)/i);
                                        return m ? m[1] : '01';
                                      })()).padStart(2, '0')}
                                    </span>
                                    {prev.codiceOrigine && (
                                      <span className="text-[10px] text-slate-400 font-medium font-mono">
                                        di {prev.codiceOrigine}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3">
                                {editingProtocolId === prev.id ? (
                                  <div className="bg-blue-50/90 border border-blue-200 p-2 rounded-lg space-y-1.5 min-w-[210px] shadow-sm animate-fadeIn" onClick={(e) => e.stopPropagation()}>
                                    <div className="space-y-0.5">
                                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide">N° Protocollo:</label>
                                      <input
                                        type="text"
                                        value={protocolNumberInput}
                                        onChange={(e) => setProtocolNumberInput(e.target.value)}
                                        placeholder="es. 2026/045"
                                        className="w-full text-[13px] font-mono font-bold px-2 py-1 bg-white border border-blue-300 rounded focus:ring-1 focus:ring-blue-500 focus:outline-none"
                                        autoFocus
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') handleSaveProtocol(prev);
                                          if (e.key === 'Escape') handleCancelEditProtocol();
                                        }}
                                      />
                                    </div>
                                    <div className="space-y-0.5">
                                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide">Data Protocollo:</label>
                                      <input
                                        type="date"
                                        value={protocolDateInput}
                                        onChange={(e) => setProtocolDateInput(e.target.value)}
                                        className="w-full text-[13px] font-sans px-2 py-1 bg-white border border-blue-300 rounded focus:ring-1 focus:ring-blue-500 focus:outline-none"
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') handleSaveProtocol(prev);
                                          if (e.key === 'Escape') handleCancelEditProtocol();
                                        }}
                                      />
                                    </div>
                                    <div className="flex items-center justify-between pt-1 border-t border-blue-100">
                                      <button
                                        type="button"
                                        onClick={() => handleSaveProtocol(prev)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11.5px] font-bold rounded shadow-2xs cursor-pointer transition"
                                        title="Salva protocollo"
                                      >
                                        <Check className="h-3 w-3" /> Salva
                                      </button>
                                      <button
                                        type="button"
                                        onClick={handleCancelEditProtocol}
                                        className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-slate-300 hover:bg-slate-100 text-slate-600 text-[11.5px] font-semibold rounded cursor-pointer transition"
                                        title="Annulla modifiche"
                                      >
                                        <X className="h-3 w-3" /> Annulla
                                      </button>
                                    </div>
                                  </div>
                                ) : prev.numeroProtocollo ? (
                                  <div className="flex items-center justify-between gap-2 group/prot min-w-[150px]">
                                    <div className="flex flex-col">
                                      <span className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 rounded font-mono inline-block w-fit">
                                        N° {prev.numeroProtocollo}
                                      </span>
                                      {prev.dataProtocollo && (
                                        <span className="text-[11px] text-slate-500 font-sans mt-0.5 flex items-center gap-1">
                                          <Calendar className="h-3 w-3 text-slate-400" />
                                          {formatDateItalianFullMonth(prev.dataProtocollo)}
                                        </span>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditProtocol(prev)}
                                      className="opacity-70 group-hover/prot:opacity-100 p-1 hover:bg-blue-50 hover:text-blue-700 rounded text-slate-400 transition cursor-pointer"
                                      title="Modifica / correggi numero e data protocollo"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditProtocol(prev)}
                                    className="text-xs font-medium text-slate-400 hover:text-blue-600 border border-dashed border-slate-300 hover:border-blue-400 hover:bg-blue-50/40 px-2.5 py-1 rounded-lg transition cursor-pointer inline-flex items-center gap-1"
                                    title="Inserisci manualmente numero di protocollo e data"
                                  >
                                    <Plus className="h-3 w-3" />
                                    <span>Protocollo</span>
                                  </button>
                                )}
                              </td>
                              <td className="py-3 px-3 font-semibold text-[13.5px]">
                                {onGoToClient ? (
                                  <button
                                    type="button"
                                    onClick={() => onGoToClient(prev.clienteId, `Preventivo ${prev.codice}`)}
                                    className="text-left font-bold text-slate-800 hover:text-blue-600 hover:underline transition cursor-pointer"
                                    title="Clicca per aprire la scheda anagrafica del cliente"
                                  >
                                    {getClienteName(prev.clienteId)}
                                  </button>
                                ) : (
                                  getClienteName(prev.clienteId)
                                )}
                                {(() => {
                                  const linkedAccs = accettazioni.filter(a => a.preventivoAssociatoId === prev.id);
                                  if (linkedAccs.length === 0) return null;
                                  return (
                                    <div className="mt-1 flex flex-wrap items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => onGoToAccettazione?.(linkedAccs[0].id, `Preventivo ${prev.codice}`)}
                                        className="text-[10.5px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-1.5 py-0.5 rounded inline-flex items-center gap-1 cursor-pointer transition"
                                        title={`Vai ai campioni collegati (${linkedAccs.map(a => a.codiceAccettazione).join(', ')})`}
                                      >
                                        <TestTubeDiagonal className="h-2.5 w-2.5 text-indigo-600" />
                                        <span>{linkedAccs.length} {linkedAccs.length === 1 ? `Campione (${linkedAccs[0].codiceAccettazione})` : 'Campioni'}</span>
                                        <ExternalLink className="h-2 w-2 opacity-70" />
                                      </button>
                                      {onGoToFatturazione && (
                                        <button
                                          type="button"
                                          onClick={() => onGoToFatturazione(prev.codice, `Preventivo ${prev.codice}`)}
                                          className="text-[10.5px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded inline-flex items-center gap-1 cursor-pointer transition"
                                          title="Vedi pratiche di fatturazione collegate a questo preventivo"
                                        >
                                          <BadgeEuro className="h-2.5 w-2.5 text-amber-600" />
                                          <span>Fatture</span>
                                          <ExternalLink className="h-2 w-2 opacity-70" />
                                        </button>
                                      )}
                                    </div>
                                  );
                                })()}
                              </td>
                              <td className="py-3 px-3 text-slate-500 font-medium font-sans">
                                {(() => {
                                  const status = getOfferValidityStatus(prev.dataCreazione, prev.validitaOfferta);
                                  const emissioneFormattata = formatDateItalianFullMonth(prev.dataCreazione);
                                  const scadenzaFormattata = formatDateItalianFullMonth(status.scadenzaFormattata);
                                  
                                  if (status.expired) {
                                    return (
                                      <div className="flex flex-col gap-0.5" title={`Data Scadenza: ${scadenzaFormattata} (Validità: ${prev.validitaOfferta || '90 Giorni'})`}>
                                        <span className="text-slate-400 line-through font-medium text-xs">{emissioneFormattata}</span>
                                        <span className="text-[11.5px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md inline-flex items-center gap-1 w-fit mt-0.5">
                                          Scaduto ({scadenzaFormattata})
                                        </span>
                                      </div>
                                    );
                                  } else if (status.isToday) {
                                    return (
                                      <div className="flex flex-col gap-0.5" title={`Data Scadenza: ${scadenzaFormattata} (Validità: ${prev.validitaOfferta || '90 Giorni'})`}>
                                        <span className="text-slate-800 font-semibold text-xs">{emissioneFormattata}</span>
                                        <span className="text-[11.5px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md inline-flex items-center gap-1 w-fit mt-0.5">
                                          Scade oggi ({scadenzaFormattata})
                                        </span>
                                      </div>
                                    );
                                  } else if (status.daysLeft <= 30) {
                                    return (
                                      <div className="flex flex-col gap-0.5" title={`Data Scadenza: ${scadenzaFormattata} (Validità: ${prev.validitaOfferta || '90 Giorni'})`}>
                                        <span className="text-slate-700 font-medium text-xs">{emissioneFormattata}</span>
                                        <span className="text-[11.5px] font-semibold text-amber-700">
                                          Scade tra {status.daysLeft} gg · {scadenzaFormattata}
                                        </span>
                                      </div>
                                    );
                                  } else {
                                    return (
                                      <div className="flex flex-col gap-0.5" title={`Data Scadenza: ${scadenzaFormattata} (Validità: ${prev.validitaOfferta || '90 Giorni'})`}>
                                        <span className="text-slate-700 font-medium text-xs">{emissioneFormattata}</span>
                                        <span className="text-[11.5px] text-emerald-700 font-medium">
                                          Valido {status.daysLeft} gg · {scadenzaFormattata}
                                        </span>
                                      </div>
                                    );
                                  }
                                })()}
                              </td>
                              <td className="py-3 px-3">
                                <span className="font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-xs">
                                  {totVoci} {totVoci === 1 ? 'voce' : 'voci'}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-right font-mono">
                                <span className="font-extrabold text-[14px] text-slate-800 block">
                                  €{prev.totale.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                                {prev.scontoPercentuale && prev.scontoPercentuale > 0 ? (
                                  <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-100 inline-block mt-0.5">
                                    Sconto {prev.scontoPercentuale}%
                                  </span>
                                ) : null}
                              </td>
                              <td className="py-3 px-3 text-center">
                                <button
                                  onClick={() => handleToggleState(prev.id, prev.stato)}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold tracking-wide uppercase transition cursor-pointer select-none inline-flex items-center gap-1 ${
                                    prev.stato === 'Approvato'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                                      : prev.stato === 'In Approvazione'
                                      ? 'bg-amber-50 text-amber-700 border border-amber-100'
                                      : prev.stato === 'Scaduto'
                                      ? 'bg-orange-50 text-orange-700 border border-orange-100'
                                      : 'bg-rose-50 text-rose-700 border border-rose-100'
                                  }`}
                                  title="Clicca per cambiare rapidamente lo stato contabile"
                                >
                                  {prev.stato === 'Approvato' && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                                  {prev.stato === 'In Approvazione' && <Clock className="h-3 w-3 shrink-0" />}
                                  {prev.stato === 'Rifiutato' && <XCircle className="h-3 w-3 shrink-0" />}
                                  {prev.stato === 'Scaduto' && <XCircle className="h-3 w-3 shrink-0" />}
                                  {prev.stato}
                                </button>
                              </td>
                              <td className="py-3 px-3 text-center">
                                <div className="flex items-center justify-center gap-1.5">
                                  {/* Pulsante Crea Accettazione se Approvato */}
                                  {prev.stato === 'Approvato' && onCreateAccettazioneFromPreventivo && (
                                    <button
                                      onClick={() => onCreateAccettazioneFromPreventivo(prev.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg transition text-xs font-semibold cursor-pointer h-[28px] shadow-2xs"
                                      title="Crea subito una Nuova Accettazione Campione agganciata a questo preventivo approvato"
                                    >
                                      <TestTubeDiagonal className="h-3 w-3" />
                                      <span>Accetta</span>
                                    </button>
                                  )}

                                  {/* Pulsante Crea Pacchetto */}
                                  <button
                                    onClick={() => handleOpenSaveAsPackage(prev)}
                                    className="inline-flex items-center gap-1 px-2 py-1 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg border border-slate-200 transition text-xs font-medium cursor-pointer h-[28px]"
                                    title="Salva questo preventivo come pacchetto di analisi riutilizzabile"
                                  >
                                    <FolderPlus className="h-3 w-3 text-slate-400" />
                                    Pacchetto
                                  </button>

                                  {/* Pulsante Revisiona / Integra */}
                                  <button
                                    onClick={() => handleCloneOrRevisionQuote(prev, true)}
                                    className="inline-flex items-center gap-1 px-2 py-1 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg border border-slate-200 transition text-xs font-medium cursor-pointer h-[28px]"
                                    title="Crea una revisione o un'offerta integrativa per prove aggiuntive"
                                  >
                                    <Copy className="h-3 w-3 text-slate-400" />
                                    Integra
                                  </button>

                                  {false && (
                                    <button
                                      onClick={() => handleExportCSV(prev)}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white text-slate-600 hover:bg-slate-50 rounded-lg border border-slate-200 transition text-xs font-medium cursor-pointer h-[28px]"
                                      title="Esporta i dettagli delle prove in CSV"
                                    >
                                      <Download className="h-3 w-3" />
                                      CSV
                                    </button>
                                  )}

                                  <button
                                    onClick={() => {
                                      try {
                                        localStorage.setItem('lab_print_quote_preview', JSON.stringify(prev));
                                        localStorage.setItem('lab_preventivi', JSON.stringify(preventivi));
                                      } catch (err) {}
                                      setPrintPreviewQuote(prev);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition text-xs font-semibold cursor-pointer h-[28px] shadow-2xs"
                                    title="Vedi anteprima di stampa ufficiale"
                                    id={`btn-stampa-${prev.id}`}
                                  >
                                    <Printer className="h-3 w-3" />
                                    Stampa
                                  </button>

                                  <button
                                    onClick={() => setDeleteConfirm({
                                      title: 'Conferma eliminazione preventivo',
                                      desc: `Sei sicuro di voler eliminare definitivamente il preventivo ${prev.codice}? Questa operazione è irreversibile.`,
                                      action: () => onDeletePreventivo(prev.id)
                                    })}
                                    className="text-slate-400 hover:text-red-500 hover:bg-red-50 p-1.5 transition rounded-lg"
                                    title="Cancella preventivo"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      })()
                      }
                    </tbody>
                  </table>
                </div>
              </div>
              )
            ) : activeTab === 'pacchetti' ? (
              /* VISUALIZZAZIONE PACCHETTI STANDARD CON BARRA DI RICERCA E FILTRO CATEGORIA */
              <div className="space-y-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={packSearchTerm}
                      onChange={(e) => setPackSearchTerm(e.target.value)}
                      placeholder="Cerca pacchetto per nome, descrizione o prova inclusa..."
                      className="w-full pl-9 pr-8 py-1.5 text-[13.5px] font-semibold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                    {packSearchTerm && (
                      <button
                        type="button"
                        onClick={() => setPackSearchTerm('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 font-bold text-xs cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {['Tutte', ...Array.from(new Set(pacchetti.map(p => p.categoriaMerceologica).filter(Boolean)))].map(cat => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setPackCategoryFilter(cat)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                          packCategoryFilter === cat
                            ? 'bg-purple-600 text-white shadow-2xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {pacchetti.length === 0 ? (
                  <div className="col-span-3 text-center py-20 bg-white border border-slate-200 rounded-xl text-slate-400 py-10">
                    Nessun pacchetto standard definito nel listino commerciale del laboratorio.
                  </div>
                ) : (
                  pacchetti
                    .filter(pack => packCategoryFilter === 'Tutte' || pack.categoriaMerceologica === packCategoryFilter)
                    .filter(pack => {
                      if (!packSearchTerm.trim()) return true;
                      const q = packSearchTerm.toLowerCase();
                      const matchName = (pack.nome || '').toLowerCase().includes(q) || (pack.descrizione || '').toLowerCase().includes(q) || (pack.categoriaMerceologica || '').toLowerCase().includes(q);
                      const matchProva = (pack.proveIds || []).some(pid => (getProvaInfo(pid)?.nome || '').toLowerCase().includes(q));
                      return matchName || matchProva;
                    })
                    .map(pack => {
                    const packProveIds = Array.isArray(pack.proveIds) ? pack.proveIds : [];
                    const totalSinglePrices = packProveIds.reduce((sum, pid) => sum + (Number(getProvaInfo(pid)?.prezzoListino) || 0), 0);
                    const discountAmount = totalSinglePrices - (Number(pack.prezzoScontato) || 0);
                    const discountPct = totalSinglePrices > 0 ? Math.round((discountAmount / totalSinglePrices) * 100) : 0;

                    return (
                      <div key={pack.id} className="bg-white border border-slate-100 rounded-xl p-5 shadow-sm flex flex-col justify-between">
                        <div>
                          <div className="flex justify-between items-start gap-1">
                            <span className="text-[11px] font-bold text-purple-600 bg-purple-50 border border-purple-100 px-2 py-0.5 rounded-full uppercase tracking-wider">
                              {pack.categoriaMerceologica}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleOpenEditPacchetto(pack)}
                                className="text-slate-400 hover:text-blue-600 transition p-1"
                                title="Modifica pacchetto"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => setDeleteConfirm({
                                  title: 'Conferma eliminazione pacchetto',
                                  desc: `Sei sicuro di voler eliminare definitivamente il pacchetto "${pack.nome}"? Questa operazione è irreversibile.`,
                                  action: () => onDeletePacchetto(pack.id)
                                })}
                                className="text-slate-300 hover:text-red-500 transition p-1"
                                title="Elimina pacchetto"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          <h5 className="font-extrabold text-[15.5px] text-slate-800 mt-2.5 leading-snug">
                            {pack.nome}
                          </h5>

                          <p className="text-[13px] text-slate-500 mt-2 leading-relaxed">
                            {pack.descrizione || 'Nessuna descrizione commerciale inserita.'}
                          </p>

                          {/* Prove incluse */}
                          <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-widest block">
                                Costituzione del Pacchetto:
                              </span>
                              {pack.proveIds.length > 1 && (
                                <span className="text-[10.5px] font-semibold text-purple-600">
                                  ⇅ Trascina o ▲/▼
                                </span>
                              )}
                            </div>
                            <ul className="space-y-1.5">
                              {pack.proveIds.map((pid, idx) => {
                                const info = getProvaInfo(pid);
                                const isDraggingSaved =
                                  dragSavedPackProva?.packId === pack.id && dragSavedPackProva.index === idx;
                                return (
                                  <li
                                    key={pid}
                                    draggable={pack.proveIds.length > 1}
                                    onDragStart={() => setDragSavedPackProva({ packId: pack.id, index: idx })}
                                    onDragOver={(e) => {
                                      if (dragSavedPackProva?.packId === pack.id) e.preventDefault();
                                    }}
                                    onDrop={(e) => {
                                      e.preventDefault();
                                      if (dragSavedPackProva?.packId === pack.id && dragSavedPackProva.index !== idx) {
                                        onUpdatePacchetto({
                                          ...pack,
                                          proveIds: moveArrayItem(pack.proveIds, dragSavedPackProva.index, idx)
                                        });
                                      }
                                      setDragSavedPackProva(null);
                                    }}
                                    onDragEnd={() => setDragSavedPackProva(null)}
                                    className={`text-[13px] text-slate-600 flex justify-between items-start gap-1 p-1 rounded transition ${
                                      isDraggingSaved ? 'bg-purple-50 ring-1 ring-purple-300 opacity-60' : 'hover:bg-slate-50/70'
                                    }`}
                                  >
                                    <div className="flex items-start gap-1 min-w-0 flex-1">
                                      {pack.proveIds.length > 1 && (
                                        <span
                                          className="text-[11px] font-mono font-bold text-purple-600 mt-0.5 cursor-grab active:cursor-grabbing shrink-0 flex items-center"
                                          title="Trascina per riordinare"
                                        >
                                          <GripVertical className="h-3 w-3 text-purple-300" />
                                          {idx + 1}.
                                        </span>
                                      )}
                                      {pack.proveIds.length <= 1 && (
                                        <ChevronRight className="h-3 w-3 text-purple-400 mt-0.5 shrink-0" />
                                      )}
                                      <div className="leading-tight min-w-0">
                                        <button
                                          type="button"
                                          onClick={() => onGoToProva?.(pid)}
                                          className="font-semibold text-left text-slate-700 hover:text-purple-700 hover:underline cursor-pointer"
                                          title="Clicca per collegarti a questa prova nell'area PROVE"
                                        >
                                          <span>
                                            {info?.nome || 'Parametro Chimico'}
                                            {info && !info.accreditataAccredia && (
                                              <sup className="text-slate-700 font-black ml-0.5 text-[9.5px]" title="Prova NON accreditata da ACCREDIA">*</sup>
                                            )}
                                          </span>
                                          <span className="text-[10px] text-slate-400 font-normal ml-1 shrink-0 bg-slate-100 px-1 py-0.2 rounded">(collega 🔗)</span>
                                          {info && (
                                            <span className="text-[11px] text-slate-500 block font-mono mt-0.5">
                                              {info.metodoAnalitico} {info.accreditataAccredia && '• Accredia 🛡️'}
                                            </span>
                                          )}
                                        </button>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0 ml-1">
                                      {pack.proveIds.length > 1 && (
                                        <div className="inline-flex items-center gap-0.5">
                                          <button
                                            type="button"
                                            disabled={idx === 0}
                                            onClick={() =>
                                              onUpdatePacchetto({
                                                ...pack,
                                                proveIds: moveArrayItem(pack.proveIds, idx, idx - 1)
                                              })
                                            }
                                            className="p-0.5 rounded text-slate-400 hover:text-purple-700 hover:bg-purple-50 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                            title="Sposta prova su"
                                          >
                                            <ChevronUp className="h-3 w-3" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={idx === pack.proveIds.length - 1}
                                            onClick={() =>
                                              onUpdatePacchetto({
                                                ...pack,
                                                proveIds: moveArrayItem(pack.proveIds, idx, idx + 1)
                                              })
                                            }
                                            className="p-0.5 rounded text-slate-400 hover:text-purple-700 hover:bg-purple-50 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                            title="Sposta prova giù"
                                          >
                                            <ChevronDown className="h-3 w-3" />
                                          </button>
                                        </div>
                                      )}
                                      <span className="font-mono text-slate-500 text-xs whitespace-nowrap">
                                        {info ? `€${(Number(info.prezzoListino) || 0).toFixed(2)}` : '—'}
                                      </span>
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>

                            {totalSinglePrices > 0 && (
                              <div className="bg-purple-50/30 rounded-lg p-2.5 mt-2.5 border border-purple-100/50 text-xs space-y-0.5">
                                <div className="flex justify-between font-bold text-purple-950">
                                  <span>Valore di listino cumulat.:</span>
                                  <span className="font-mono">€{totalSinglePrices.toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between text-purple-700 font-semibold text-[11px]">
                                  <span>Sconto incorporato:</span>
                                  <span>-{discountPct}% (-€{discountAmount.toFixed(2)})</span>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="mt-6 pt-3 border-t border-slate-100 flex justify-between items-center bg-slate-50 -mx-5 -mb-5 px-5 py-3 rounded-b-xl">
                          <div>
                            <span className="text-[11px] font-bold text-slate-500 uppercase block">Tariffa Forfettaria:</span>
                            <span className="text-lg font-extrabold text-purple-700">
                              €{pack.prezzoScontato.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleUsePackageInNewQuote(pack)}
                            className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-[13px] font-extrabold transition cursor-pointer shadow-2xs flex items-center gap-1"
                            title="Crea subito un nuovo preventivo con questo pacchetto già inserito nel carrello"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Usa in Preventivo</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
                </div>
              </div>
            ) : (
              /* SEZIONE GESTIONE MODALITÀ, CONDIZIONI E TEMPLATE STANDARD (Richiesta Utente) */
              <div className="space-y-6">
                <div className="bg-white p-6 rounded-xl border border-slate-100 shadow-sm animate-fadeIn">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-100">
                    <div>
                      <h4 className="font-extrabold text-base text-slate-800 uppercase tracking-wider flex items-center gap-2">
                        <span>💼 Archivio Modelli e Clausole Commerciali Standard</span>
                      </h4>
                      <p className="text-xs text-slate-500 mt-1">
                        Crea, seleziona e gestisci le clausole standard per campionamento, quantità, tempistiche, modalità di invio dei rapporti di prova e subappalto.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      {showAddQuote && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('preventivi')}
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-extrabold transition flex items-center gap-2 shadow-sm cursor-pointer border border-blue-500 hover:shadow-md shrink-0"
                          id="btn-return-quote-from-condizioni"
                          title="Ritorna al preventivo che stai componendo"
                        >
                          <ArrowLeft className="h-4 w-4" />
                          Torna al Preventivo in corso
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                        // Ripristina i valori di fabbrica originali e sincronizza subito in locale + Supabase
                        const applyResetOpts = (
                          key: keyof typeof CLAUSE_OPTION_DEFAULTS,
                          setOpts: React.Dispatch<React.SetStateAction<string[]>>,
                          defaultKey: string,
                          defVal: string,
                          setDef: React.Dispatch<React.SetStateAction<string>>,
                          setQ: React.Dispatch<React.SetStateAction<string>>
                        ) => {
                          const list = [...CLAUSE_OPTION_DEFAULTS[key]];
                          setOpts(list);
                          setDef(defVal);
                          setQ(defVal);
                          persistClauseSettingImmediate(key, JSON.stringify(list));
                          persistClauseSettingImmediate(defaultKey, defVal);
                        };

                        applyResetOpts('lab_opzioni_validita', setOpzioniValidita, 'lab_default_quote_validita', '90 Giorni', setDefaultQuoteValidita, setQuoteValidita);
                        applyResetOpts('lab_opzioni_oggetto', setOpzioniOggetto, 'lab_default_quote_oggetto', CLAUSE_OPTION_DEFAULTS.lab_opzioni_oggetto[0], setDefaultQuoteOggetto, setQuoteOggetto);
                        applyResetOpts('lab_opzioni_premessa', setOpzioniPremessa, 'lab_default_quote_premessa', CLAUSE_OPTION_DEFAULTS.lab_opzioni_premessa[0], setDefaultQuotePremessa, setQuotePremessa);

                        const modList = [...CLAUSE_OPTION_DEFAULTS.lab_opzioni_modalita];
                        const modDef = [modList[0]];
                        setOpzioniModalita(modList);
                        setQuoteModalita(modDef);
                        setDefaultQuoteModalita(modDef);
                        persistClauseSettingImmediate('lab_opzioni_modalita', JSON.stringify(modList));
                        persistClauseSettingImmediate('lab_default_quote_modalita_arr', JSON.stringify(modDef));

                        applyResetOpts('lab_opzioni_campionamento', setOpzioniCampionamento, 'lab_default_quote_campionamento', CLAUSE_OPTION_DEFAULTS.lab_opzioni_campionamento[0], setDefaultQuoteCampionamento, setQuoteCampionamento);
                        applyResetOpts('lab_opzioni_quantita_campione', setOpzioniQuantitaCampione, 'lab_default_quote_quantita_campione', CLAUSE_OPTION_DEFAULTS.lab_opzioni_quantita_campione[0], setDefaultQuoteQuantitaCampione, setQuoteQuantitaCampione);
                        applyResetOpts('lab_opzioni_tempo_consegna', setOpzioniTempoConsegna, 'lab_default_quote_tempo_consegna', CLAUSE_OPTION_DEFAULTS.lab_opzioni_tempo_consegna[0], setDefaultQuoteTempoConsegna, setQuoteTempoConsegna);
                        applyResetOpts('lab_opzioni_invio_rapporto', setOpzioniInvioRapporto, 'lab_default_quote_invio_rapporto', CLAUSE_OPTION_DEFAULTS.lab_opzioni_invio_rapporto[0], setDefaultQuoteInvioRapporto, setQuoteInvioRapporto);
                        applyResetOpts('lab_opzioni_prova_subappaltata', setOpzioniProvaSubappaltata, 'lab_default_quote_prova_subappaltata', CLAUSE_OPTION_DEFAULTS.lab_opzioni_prova_subappaltata[0], setDefaultQuoteProvaSubappaltata, setQuoteProvaSubappaltata);
                        applyResetOpts('lab_opzioni_qualita_accredia', setOpzioniNoteQualitaAccredia, 'lab_default_quote_note_qualita_accredia', CLAUSE_OPTION_DEFAULTS.lab_opzioni_qualita_accredia[0], setDefaultQuoteNoteQualitaAccredia, setQuoteNoteQualitaAccredia);
                        applyResetOpts('lab_opzioni_materiali_campionamento', setOpzioniMaterialiCampionamento, 'lab_default_quote_materiali_campionamento', CLAUSE_OPTION_DEFAULTS.lab_opzioni_materiali_campionamento[0], setDefaultQuoteMaterialiCampionamento, setQuoteMaterialiCampionamento);
                        applyResetOpts('lab_opzioni_note_accettazione', setOpzioniNoteAccettazione, 'lab_default_quote_note_accettazione', CLAUSE_OPTION_DEFAULTS.lab_opzioni_note_accettazione[0], setDefaultQuoteNoteAccettazione, setQuoteNoteAccettazione);
                        applyResetOpts('lab_opzioni_altro_condizioni', setOpzioniAltro, 'lab_default_quote_altro', CLAUSE_OPTION_DEFAULTS.lab_opzioni_altro_condizioni[2], setDefaultQuoteAltro, setQuoteAltro);

                        const defaultModuli = [
                          'MOD. BIO-04 REV. 02',
                          'MOD. CHIM-01 REV. 04',
                          'MOD. ACCR-12 REV. 01',
                          'MOD. LIMS-02 REV. 03'
                        ];
                        setPresetNomeModuloTemplates(defaultModuli);
                        persistClauseSettingImmediate('lab_preset_nome_modulo_templates', JSON.stringify(defaultModuli));
                        setQuoteNomeModulo('MOD. BIO-04 REV. 02');
                      }}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition shrink-0 cursor-pointer"
                    >
                      🔄 Ripristina Default
                    </button>
                    </div>
                  </div>

                  {/* BARRA PROFILI RAPIDI PER TIPOLOGIA DI COMMITTENTE IN MODALITÀ E CONDIZIONI */}
                  <div className="mt-4 p-3.5 bg-emerald-50/70 rounded-xl border border-emerald-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-black text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                        ⚡ Profili Rapidi Condizioni per Tipologia di Committente
                      </span>
                      <p className="text-[11px] text-emerald-800 mt-0.5">
                        Applica e salva come predefinito con un solo click l&apos;assetto di Validità, Pagamento, Consegna e Invio RdP:
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleApplyConditionsPreset('azienda_standard', true)}
                        className="px-3 py-1.5 bg-white hover:bg-emerald-600 text-emerald-900 hover:text-white border border-emerald-300 rounded-lg text-xs font-bold transition cursor-pointer shadow-2xs"
                      >
                        🏢 Azienda Standard (30gg DFFM)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyConditionsPreset('ente_pubblico', true)}
                        className="px-3 py-1.5 bg-white hover:bg-blue-600 text-blue-900 hover:text-white border border-blue-300 rounded-lg text-xs font-bold transition cursor-pointer shadow-2xs"
                      >
                        🏛️ Ente Pubblico / PA (Split Payment)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyConditionsPreset('privato_consegna', true)}
                        className="px-3 py-1.5 bg-white hover:bg-amber-600 text-amber-900 hover:text-white border border-amber-300 rounded-lg text-xs font-bold transition cursor-pointer shadow-2xs"
                      >
                        👤 Privato (Pagamento alla Consegna)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyConditionsPreset('studio_tecnico', true)}
                        className="px-3 py-1.5 bg-white hover:bg-purple-600 text-purple-900 hover:text-white border border-purple-300 rounded-lg text-xs font-bold transition cursor-pointer shadow-2xs"
                      >
                        📐 Studio Tecnico / Professionista
                      </button>
                    </div>
                  </div>
                  {presetFeedbackMsg && (
                    <div className="mt-2 px-3.5 py-2 bg-emerald-100 border border-emerald-300 text-emerald-900 rounded-lg text-xs font-bold flex items-center gap-2 animate-fadeIn">
                      <Check className="h-4 w-4 text-emerald-700" />
                      <span>{presetFeedbackMsg}</span>
                    </div>
                  )}

                  {/* BARRA DI NAVIGAZIONE SUB-TABS PER MODALITÀ E CONDIZIONI */}
                  <div className="mt-5 p-1.5 bg-slate-100/90 rounded-xl border border-slate-200 flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'intestazione' as const, icon: '📝', label: 'Intestazioni & Validità', count: 3 },
                      { id: 'operativita' as const, icon: '🧪', label: 'Operatività & Campionamento', count: 4 },
                      { id: 'consegna' as const, icon: '🚚', label: 'Consegna & Subappalto', count: 3 },
                      { id: 'pagamento' as const, icon: '💳', label: 'Pagamento & Note Varie', count: 3 },
                      { id: 'modelli' as const, icon: '⚖️', label: 'Modelli Contrattuali & Allegati', count: 3 }
                    ].map((tab) => {
                      const isTabActive = condizioniSubTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setCondizioniSubTab(tab.id)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                            isTabActive
                              ? 'bg-emerald-600 text-white shadow-2xs'
                              : 'bg-white/80 text-slate-700 hover:bg-white border border-transparent hover:border-slate-200'
                          }`}
                        >
                          <span>{tab.icon} {tab.label}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                              isTabActive ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'
                            }`}
                          >
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* SOTTO-CARTELLA 1: INTESTAZIONI & VALIDITÀ */}
                  {condizioniSubTab === 'intestazione' && (
                    <div className="mt-5 space-y-4 font-sans animate-fadeIn">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 bg-slate-50 rounded-xl border border-slate-200">
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg">📝</span>
                          <div>
                            <h5 className="font-extrabold text-xs text-slate-800 uppercase tracking-wider">
                              Intestazioni & Validità dell&apos;Offerta
                            </h5>
                            <p className="text-[11px] text-slate-500 m-0">
                              Definisci l&apos;oggetto, la formula introduttiva e la durata standard della proposta commerciale.
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold self-start sm:self-center shrink-0">
                          {[defaultQuoteOggetto, defaultQuotePremessa, defaultQuoteValidita].filter(Boolean).length}/3 sezioni attive
                        </span>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                        {renderSingleSelectClauseArchiveCard({
                          stepNumber: '01',
                          icon: '✍️',
                          title: 'Titolo / Oggetto della Proposta',
                          categoryKey: 'oggetto',
                          optionsKey: 'lab_opzioni_oggetto',
                          defaultKey: 'lab_default_quote_oggetto',
                          options: opzioniOggetto,
                          setOptions: setOpzioniOggetto,
                          defaultValue: defaultQuoteOggetto,
                          setDefaultValue: setDefaultQuoteOggetto,
                          setQuoteValue: setQuoteOggetto,
                          deleteConfirmTitle: 'Conferma eliminazione oggetto offerta',
                          newValue: nuovOggetto,
                          onNewValueChange: setNuovOggetto,
                          addLabel: 'Nuovo Titolo Oggetto',
                          addPlaceholder: 'Es: Offerta per analisi chimiche e microbiologiche...'
                        })}

                        {renderSingleSelectClauseArchiveCard({
                          stepNumber: '02',
                          icon: '📄',
                          title: 'Formula Introduttiva (Premessa)',
                          categoryKey: 'premessa',
                          optionsKey: 'lab_opzioni_premessa',
                          defaultKey: 'lab_default_quote_premessa',
                          options: opzioniPremessa,
                          setOptions: setOpzioniPremessa,
                          defaultValue: defaultQuotePremessa,
                          setDefaultValue: setDefaultQuotePremessa,
                          setQuoteValue: setQuotePremessa,
                          deleteConfirmTitle: 'Conferma eliminazione formula introduttiva',
                          newValue: nuovaPremessa,
                          onNewValueChange: setNuovaPremessa,
                          addLabel: 'Nuova Formula Introduttiva',
                          addPlaceholder: 'Es: Con la presente sottoponiamo la nostra migliore offerta...'
                        })}

                        {renderSingleSelectClauseArchiveCard({
                          stepNumber: '03',
                          icon: '📅',
                          title: "Validità dell'Offerta",
                          categoryKey: 'validita',
                          optionsKey: 'lab_opzioni_validita',
                          defaultKey: 'lab_default_quote_validita',
                          options: opzioniValidita,
                          setOptions: setOpzioniValidita,
                          defaultValue: defaultQuoteValidita,
                          setDefaultValue: setDefaultQuoteValidita,
                          setQuoteValue: setQuoteValidita,
                          deleteConfirmTitle: 'Conferma eliminazione termine di validità',
                          newValue: nuovaValidita,
                          onNewValueChange: setNuovaValidita,
                          addLabel: 'Nuovo Termine di Validità',
                          addPlaceholder: 'Es: 45 Giorni dalla data di emissione...'
                        })}
                      </div>
                    </div>
                  )}

                  {/* SOTTO-CARTELLA 2: OPERATIVITÀ & CAMPIONAMENTO (GRIGLIA 2x2 BILANCIATA) */}
                  {condizioniSubTab === 'operativita' && (
                    <div className="mt-5 space-y-4 font-sans animate-fadeIn">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 bg-slate-50 rounded-xl border border-slate-200">
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg">🧪</span>
                          <div>
                            <h5 className="font-extrabold text-xs text-slate-800 uppercase tracking-wider">
                              Operatività, Campionamento & Accettazione
                            </h5>
                            <p className="text-[11px] text-slate-500 m-0">
                              Imposta le clausole tecniche relative a prelievo, quantità minime, contenitori e orari di accettazione.
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold self-start sm:self-center shrink-0">
                          {[defaultQuoteCampionamento, defaultQuoteQuantitaCampione, defaultQuoteMaterialiCampionamento, defaultQuoteNoteAccettazione].filter(Boolean).length}/4 sezioni attive
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {renderSingleSelectClauseArchiveCard({
                          stepNumber: '01',
                          icon: '🧪',
                          title: 'Metodo di Campionamento',
                          categoryKey: 'campionamento',
                          optionsKey: 'lab_opzioni_campionamento',
                          defaultKey: 'lab_default_quote_campionamento',
                          options: opzioniCampionamento,
                          setOptions: setOpzioniCampionamento,
                          defaultValue: defaultQuoteCampionamento,
                          setDefaultValue: setDefaultQuoteCampionamento,
                          setQuoteValue: setQuoteCampionamento,
                          deleteConfirmTitle: 'Conferma eliminazione metodo campionamento',
                          newValue: nuovoCampionamento,
                          onNewValueChange: setNuovoCampionamento,
                          addLabel: 'Nuovo Metodo di Campionamento',
                          addPlaceholder: 'Es: Campionamento a cura del cliente...'
                        })}

                        {renderSingleSelectClauseArchiveCard({
                          stepNumber: '02',
                          icon: '⚖️',
                          title: 'Quantità Minima di Campione',
                          categoryKey: 'quantita',
                          optionsKey: 'lab_opzioni_quantita_campione',
                          defaultKey: 'lab_default_quote_quantita_campione',
                          options: opzioniQuantitaCampione,
                          setOptions: setOpzioniQuantitaCampione,
                          defaultValue: defaultQuoteQuantitaCampione,
                          setDefaultValue: setDefaultQuoteQuantitaCampione,
                          setQuoteValue: setQuoteQuantitaCampione,
                          deleteConfirmTitle: 'Conferma eliminazione quantità di campione',
                          newValue: nuovaQuantitaCampione,
                          onNewValueChange: setNuovaQuantitaCampione,
                          addLabel: 'Nuova Quantità / Istruzioni',
                          addPlaceholder: 'Es: Almeno 1 Litro in contenitore sterile...'
                        })}

                        {renderSingleSelectClauseArchiveCard({
                          stepNumber: '03',
                          icon: '🧴',
                          title: 'Materiali di Campionamento',
                          categoryKey: 'materialicampionamento',
                          optionsKey: 'lab_opzioni_materiali_campionamento',
                          defaultKey: 'lab_default_quote_materiali_campionamento',
                          options: opzioniMaterialiCampionamento,
                          setOptions: setOpzioniMaterialiCampionamento,
                          defaultValue: defaultQuoteMaterialiCampionamento,
                          setDefaultValue: setDefaultQuoteMaterialiCampionamento,
                          setQuoteValue: setQuoteMaterialiCampionamento,
                          deleteConfirmTitle: 'Conferma eliminazione materiale campionamento',
                          newValue: nuovaMaterialiCampionamento,
                          onNewValueChange: setNuovaMaterialiCampionamento,
                          addLabel: 'Nuovo Materiale di Campionamento',
                          addPlaceholder: 'Es: Contenitori sterili forniti gratuitamente dal laboratorio...'
                        })}

                        {renderSingleSelectClauseArchiveCard({
                          stepNumber: '04',
                          icon: '📥',
                          title: "Note e Orari per l'Accettazione",
                          categoryKey: 'noteaccettazione',
                          optionsKey: 'lab_opzioni_note_accettazione',
                          defaultKey: 'lab_default_quote_note_accettazione',
                          options: opzioniNoteAccettazione,
                          setOptions: setOpzioniNoteAccettazione,
                          defaultValue: defaultQuoteNoteAccettazione,
                          setDefaultValue: setDefaultQuoteNoteAccettazione,
                          setQuoteValue: setQuoteNoteAccettazione,
                          deleteConfirmTitle: 'Conferma eliminazione nota accettazione',
                          newValue: nuovaNoteAccettazione,
                          onNewValueChange: setNuovaNoteAccettazione,
                          addLabel: 'Nuova Nota Accettazione',
                          addPlaceholder: 'Es: I campioni vengono accettati dal lunedì al giovedì...'
                        })}
                      </div>
                    </div>
                  )}

                  {/* SOTTO-CARTELLA 3: CONSEGNA, INVIO & SUBAPPALTO */}
                  {condizioniSubTab === 'consegna' && (
                    <div className="mt-5 space-y-4 font-sans animate-fadeIn">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 bg-slate-50 rounded-xl border border-slate-200">
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg">🚚</span>
                          <div>
                            <h5 className="font-extrabold text-xs text-slate-800 uppercase tracking-wider">
                              Consegna, Invio RdP & Subappalto
                            </h5>
                            <p className="text-[11px] text-slate-500 m-0">
                              Gestisci i tempi di emissione, i canali di consegna dei Rapporti di Prova e l&apos;eventuale subappalto a laboratori esterni.
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold self-start sm:self-center shrink-0">
                          {[defaultQuoteTempoConsegna, defaultQuoteInvioRapporto, defaultQuoteProvaSubappaltata].filter(Boolean).length}/3 sezioni attive
                        </span>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                        {renderSingleSelectClauseArchiveCard({
                          stepNumber: '01',
                          icon: '⏱️',
                          title: 'Tempo di Consegna RdP',
                          categoryKey: 'tempoconsegna',
                          optionsKey: 'lab_opzioni_tempo_consegna',
                          defaultKey: 'lab_default_quote_tempo_consegna',
                          options: opzioniTempoConsegna,
                          setOptions: setOpzioniTempoConsegna,
                          defaultValue: defaultQuoteTempoConsegna,
                          setDefaultValue: setDefaultQuoteTempoConsegna,
                          setQuoteValue: setQuoteTempoConsegna,
                          deleteConfirmTitle: 'Conferma eliminazione tempo di consegna',
                          newValue: nuovoTempoConsegna,
                          onNewValueChange: setNuovoTempoConsegna,
                          addLabel: 'Nuovo Tempo di Consegna',
                          addPlaceholder: 'Es: Consegna entro 5-7 giorni lavorativi...'
                        })}

                        {renderSingleSelectClauseArchiveCard({
                          stepNumber: '02',
                          icon: '✉️',
                          title: 'Modalità Invio Rapporto di Prova',
                          categoryKey: 'inviorapporto',
                          optionsKey: 'lab_opzioni_invio_rapporto',
                          defaultKey: 'lab_default_quote_invio_rapporto',
                          options: opzioniInvioRapporto,
                          setOptions: setOpzioniInvioRapporto,
                          defaultValue: defaultQuoteInvioRapporto,
                          setDefaultValue: setDefaultQuoteInvioRapporto,
                          setQuoteValue: setQuoteInvioRapporto,
                          deleteConfirmTitle: 'Conferma eliminazione modalità invio rapporto di prova',
                          newValue: nuovoInvioRapporto,
                          onNewValueChange: setNuovoInvioRapporto,
                          addLabel: 'Nuova Modalità Invio RdP',
                          addPlaceholder: "Es: Invio tramite PEC all'indirizzo indicato..."
                        })}

                        {renderSingleSelectClauseArchiveCard({
                          stepNumber: '03',
                          icon: '🤝',
                          title: 'Esecuzione Prove Terze / Subappalto',
                          categoryKey: 'provasubappaltata',
                          optionsKey: 'lab_opzioni_prova_subappaltata',
                          defaultKey: 'lab_default_quote_prova_subappaltata',
                          options: opzioniProvaSubappaltata,
                          setOptions: setOpzioniProvaSubappaltata,
                          defaultValue: defaultQuoteProvaSubappaltata,
                          setDefaultValue: setDefaultQuoteProvaSubappaltata,
                          setQuoteValue: setQuoteProvaSubappaltata,
                          deleteConfirmTitle: 'Conferma eliminazione clausola esecuzione prove terze',
                          newValue: nuovoProvaSubappaltata,
                          onNewValueChange: setNuovoProvaSubappaltata,
                          addLabel: 'Nuova Clausola Subappalto / Sede',
                          addPlaceholder: 'Es: Alcune analisi potranno essere subappaltate...'
                        })}
                      </div>
                    </div>
                  )}

                  {/* SOTTO-CARTELLA 4: PAGAMENTO & NOTE VARIE (UNIFICATA IN UN'UNICA GRIGLIA A 3 COLONNE) */}
                  {condizioniSubTab === 'pagamento' && (() => {
                    const selectedAccrediaNotes = defaultQuoteNoteQualitaAccredia
                      ? defaultQuoteNoteQualitaAccredia.split('\n').map((s) => s.trim()).filter(Boolean)
                      : [];
                    const activeSections =
                      (defaultQuoteModalita.length > 0 ? 1 : 0) +
                      (selectedAccrediaNotes.length > 0 ? 1 : 0) +
                      (defaultQuoteAltro ? 1 : 0);

                    const saveModalitaDefault = (nextArr: string[], msg = 'Salvato') => {
                      setDefaultQuoteModalita(nextArr);
                      if (!editingPreventivo && !isCreatingRevision) setQuoteModalita(nextArr);
                      persistClauseSettingImmediate('lab_default_quote_modalita_arr', JSON.stringify(nextArr));
                      flashClauseCardSaved('modalita', msg);
                    };

                    const saveAccrediaDefault = (nextStr: string, msg = 'Salvato') => {
                      setDefaultQuoteNoteQualitaAccredia(nextStr);
                      if (!editingPreventivo && !isCreatingRevision) setQuoteNoteQualitaAccredia(nextStr);
                      persistClauseSettingImmediate('lab_default_quote_note_qualita_accredia', nextStr);
                      flashClauseCardSaved('qualitaaccredia', msg);
                    };

                    return (
                      <div className="mt-5 space-y-4 font-sans animate-fadeIn">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 bg-slate-50 rounded-xl border border-slate-200">
                          <div className="flex items-center gap-2.5">
                            <span className="text-lg">💳</span>
                            <div>
                              <h5 className="font-extrabold text-xs text-slate-800 uppercase tracking-wider">
                                Pagamento, Note Qualità ACCREDIA & Clausole Varie
                              </h5>
                              <p className="text-[11px] text-slate-500 m-0">
                                Configura le condizioni di pagamento, le note di accreditamento ISO 17025 e le eventuali diciture aggiuntive.
                              </p>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold self-start sm:self-center shrink-0">
                            {activeSections}/3 sezioni attive
                          </span>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                          {renderClauseArchiveCard({
                            stepNumber: '01',
                            icon: '💳',
                            title: 'Modalità e Condizioni di Pagamento',
                            categoryKey: 'modalita',
                            options: opzioniModalita,
                            isMulti: true,
                            isOptionActive: (opt) => defaultQuoteModalita.includes(opt),
                            activeCount: defaultQuoteModalita.length,
                            onToggleOption: (opt) => {
                              const nextArr = defaultQuoteModalita.includes(opt)
                                ? defaultQuoteModalita.filter((m) => m !== opt)
                                : [...defaultQuoteModalita, opt];
                              saveModalitaDefault(nextArr);
                            },
                            onClearAll: () => saveModalitaDefault([], 'Omesse'),
                            onSaveEdit: (idx, oldOpt, newText, wasActive) => {
                              const nextOpts = [...opzioniModalita];
                              nextOpts[idx] = newText;
                              setOpzioniModalita(nextOpts);
                              persistClauseSettingImmediate('lab_opzioni_modalita', JSON.stringify(nextOpts));
                              if (wasActive) {
                                saveModalitaDefault(defaultQuoteModalita.map((m) => (m === oldOpt ? newText : m)), 'Modificata');
                              } else {
                                flashClauseCardSaved('modalita', 'Modificata');
                              }
                            },
                            onDeleteOption: (_idx, opt) => {
                              const filtered = opzioniModalita.filter((o) => o !== opt);
                              setOpzioniModalita(filtered);
                              persistClauseSettingImmediate('lab_opzioni_modalita', JSON.stringify(filtered));
                              saveModalitaDefault(defaultQuoteModalita.filter((m) => m !== opt), 'Rimossa');
                            },
                            deleteConfirmTitle: 'Conferma eliminazione modalità di pagamento',
                            newValue: nuovaModalita,
                            onNewValueChange: setNuovaModalita,
                            onAddNew: () => {
                              const trimmed = nuovaModalita.trim();
                              if (!trimmed) return;
                              const norm = trimmed.replace(/\s+/g, ' ').toLowerCase();
                              if (opzioniModalita.some((o) => o.trim().replace(/\s+/g, ' ').toLowerCase() === norm)) {
                                setNuovaModalita('');
                                flashClauseCardSaved('modalita', 'Già in archivio');
                                return;
                              }
                              const nextOpts = [...opzioniModalita, trimmed];
                              setOpzioniModalita(nextOpts);
                              persistClauseSettingImmediate('lab_opzioni_modalita', JSON.stringify(nextOpts));
                              setNuovaModalita('');
                              flashClauseCardSaved('modalita', 'Memorizzata');
                            },
                            addLabel: 'Nuova Modalità di Pagamento',
                            addPlaceholder: 'Es: Pagamento: RI.BA. 60 giorni d.f.f.m.'
                          })}

                          {renderClauseArchiveCard({
                            stepNumber: '02',
                            icon: '🎖️',
                            title: 'Note di Qualità ACCREDIA',
                            categoryKey: 'qualitaaccredia',
                            options: opzioniNoteQualitaAccredia,
                            isMulti: true,
                            isOptionActive: (opt) => selectedAccrediaNotes.includes(opt.trim()),
                            activeCount: selectedAccrediaNotes.length,
                            onToggleOption: (opt) => {
                              const trimmedOpt = opt.trim();
                              const nextNotes = selectedAccrediaNotes.includes(trimmedOpt)
                                ? selectedAccrediaNotes.filter((n) => n !== trimmedOpt)
                                : [...selectedAccrediaNotes, trimmedOpt];
                              saveAccrediaDefault(nextNotes.join('\n'));
                            },
                            onClearAll: () => saveAccrediaDefault('', 'Omesse'),
                            onSaveEdit: (idx, oldOpt, newText, wasActive) => {
                              const nextOpts = [...opzioniNoteQualitaAccredia];
                              nextOpts[idx] = newText;
                              setOpzioniNoteQualitaAccredia(nextOpts);
                              persistClauseSettingImmediate('lab_opzioni_qualita_accredia', JSON.stringify(nextOpts));
                              if (wasActive) {
                                const updatedNotes = selectedAccrediaNotes.map((n) => (n === oldOpt.trim() ? newText : n));
                                saveAccrediaDefault(updatedNotes.join('\n'), 'Modificata');
                              } else {
                                flashClauseCardSaved('qualitaaccredia', 'Modificata');
                              }
                            },
                            onDeleteOption: (_idx, opt) => {
                              const filtered = opzioniNoteQualitaAccredia.filter((o) => o !== opt);
                              setOpzioniNoteQualitaAccredia(filtered);
                              persistClauseSettingImmediate('lab_opzioni_qualita_accredia', JSON.stringify(filtered));
                              const updatedNotes = selectedAccrediaNotes.filter((n) => n !== opt.trim());
                              saveAccrediaDefault(updatedNotes.join('\n'), 'Rimossa');
                            },
                            deleteConfirmTitle: 'Conferma eliminazione nota ACCREDIA',
                            newValue: nuovaNoteQualitaAccredia,
                            onNewValueChange: setNuovaNoteQualitaAccredia,
                            onAddNew: () => {
                              const trimmed = nuovaNoteQualitaAccredia.trim();
                              if (!trimmed) return;
                              const norm = trimmed.replace(/\s+/g, ' ').toLowerCase();
                              if (opzioniNoteQualitaAccredia.some((o) => o.trim().replace(/\s+/g, ' ').toLowerCase() === norm)) {
                                setNuovaNoteQualitaAccredia('');
                                flashClauseCardSaved('qualitaaccredia', 'Già in archivio');
                                return;
                              }
                              const nextOpts = [...opzioniNoteQualitaAccredia, trimmed];
                              setOpzioniNoteQualitaAccredia(nextOpts);
                              persistClauseSettingImmediate('lab_opzioni_qualita_accredia', JSON.stringify(nextOpts));
                              setNuovaNoteQualitaAccredia('');
                              flashClauseCardSaved('qualitaaccredia', 'Memorizzata');
                            },
                            addLabel: 'Nuova Nota ACCREDIA',
                            addPlaceholder: 'Es: Le prove segnate con (*) non sono accreditate...'
                          })}

                          {renderSingleSelectClauseArchiveCard({
                            stepNumber: '03',
                            icon: '📌',
                            title: 'Altre Clausole / Condizioni Aggiuntive',
                            categoryKey: 'altro',
                            optionsKey: 'lab_opzioni_altro_condizioni',
                            defaultKey: 'lab_default_quote_altro',
                            options: opzioniAltro,
                            setOptions: setOpzioniAltro,
                            defaultValue: defaultQuoteAltro,
                            setDefaultValue: setDefaultQuoteAltro,
                            setQuoteValue: setQuoteAltro,
                            deleteConfirmTitle: 'Conferma eliminazione clausola "Altro"',
                            newValue: nuovaAltro,
                            onNewValueChange: setNuovaAltro,
                            addLabel: 'Nuova Clausola Aggiuntiva',
                            addPlaceholder: 'Es: Per qualsiasi contestazione rivolgersi a...'
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* SOTTO-CARTELLA 5: MODELLI CONTRATTUALI & ALLEGATI */}
                  {condizioniSubTab === 'modelli' && (
                    <div className="mt-5 space-y-4 font-sans animate-fadeIn">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-slate-50 rounded-xl border border-slate-200">
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg">⚖️</span>
                          <div>
                            <h5 className="font-extrabold text-xs text-slate-800 uppercase tracking-wider">
                              Modelli Contrattuali, Codici Modulo & Informativa Privacy
                            </h5>
                            <p className="text-[11px] text-slate-500 m-0">
                              Configura titoli, codici identificativi, condizioni generali in allegato e informativa GDPR.
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold">
                            🔒 Protetti dagli aggiornamenti{contractPrivacyLockedAt ? ` • Salvati ${contractPrivacyLockedAt}` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={handleLockCurrentContractAndPrivacy}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-extrabold transition cursor-pointer shadow-2xs flex items-center gap-1.5"
                            title="Salva e blocca subito in locale e su Supabase le condizioni contrattuali e la privacy attualmente caricate"
                          >
                            <span>💾 Fissa e Blocca Testi Caricati Ora</span>
                          </button>
                        </div>
                      </div>

                      {contractPrivacyLockFeedback && (
                        <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-2">
                          <span>✅</span>
                          <span>{contractPrivacyLockFeedback}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                        {/* 01. CONTRATTO PRINCIPALE (PREVENTIVO) */}
                        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between h-full overflow-hidden">
                          <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex items-center gap-2.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 font-mono text-[10px] font-extrabold">
                              01
                            </span>
                            <span className="text-base leading-none">⚖️</span>
                            <h6 className="font-extrabold text-xs text-slate-800 uppercase tracking-wider">
                              Contratto Principale (Preventivo)
                            </h6>
                          </div>

                          <div className="p-4 space-y-4 flex-1">
                            <div className="space-y-1.5">
                              <label className="block text-[10px] font-black uppercase text-slate-500 tracking-wider">
                                Titolo del Documento
                              </label>
                              <input
                                type="text"
                                value={defaultTitoloModulo}
                                onChange={(e) => {
                                  setDefaultTitoloModulo(e.target.value);
                                  setQuoteTitoloModulo(e.target.value);
                                  persistContractPrivacySetting('lab_default_titolo_modulo', e.target.value);
                                }}
                                placeholder="Es: PROPOSTA DI PREVENTIVO"
                                className="w-full px-3 py-1.5 text-xs border border-slate-300 bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 font-bold text-slate-800"
                              />

                              <div className="space-y-1.5 pt-1 max-h-40 overflow-y-auto pr-1">
                                <span className="block text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">
                                  Template rapidi disponibili:
                                </span>
                                {presetTitoloTemplates.map((t, tIdx) => {
                                  const isSel = defaultTitoloModulo === t;
                                  const isEditingT = editingTitoloIndex === tIdx;
                                  if (isEditingT) {
                                    return (
                                      <div key={t + tIdx} className="flex gap-1 items-center p-1.5 bg-slate-50 rounded-lg border border-slate-200">
                                        <input
                                          type="text"
                                          value={editingTitoloText}
                                          onChange={(e) => setEditingTitoloText(e.target.value)}
                                          className="flex-1 px-2 py-0.5 text-[11px] border border-slate-300 rounded bg-white font-bold"
                                          autoFocus
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (editingTitoloText.trim()) {
                                              const updated = [...presetTitoloTemplates];
                                              updated[tIdx] = editingTitoloText.trim();
                                              setPresetTitoloTemplates(updated);
                                              if (isSel) {
                                                setDefaultTitoloModulo(editingTitoloText.trim());
                                                setQuoteTitoloModulo(editingTitoloText.trim());
                                              }
                                              setEditingTitoloIndex(null);
                                            }
                                          }}
                                          className="text-emerald-600 hover:text-emerald-700 font-extrabold text-[10px] px-1 cursor-pointer"
                                        >
                                          Salva
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingTitoloIndex(null)}
                                          className="text-slate-400 hover:text-slate-600 font-extrabold text-[10px] px-1 cursor-pointer"
                                        >
                                          Annulla
                                        </button>
                                      </div>
                                    );
                                  }
                                  return (
                                    <div
                                      key={t}
                                      className={`flex justify-between items-center px-2.5 py-1.5 rounded-lg text-xs border transition duration-150 ${
                                        isSel
                                          ? 'bg-emerald-50/70 border-emerald-300 font-bold text-emerald-950'
                                          : 'bg-slate-50/50 border-slate-200 text-slate-700 hover:bg-slate-100/60'
                                      }`}
                                    >
                                      <span
                                        className="cursor-pointer flex-1 truncate"
                                        onClick={() => {
                                          setDefaultTitoloModulo(t);
                                          setQuoteTitoloModulo(t);
                                        }}
                                      >
                                        {t}
                                      </span>
                                      <div className="flex items-center gap-1 shrink-0 ml-2">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingTitoloIndex(tIdx);
                                            setEditingTitoloText(t);
                                          }}
                                          className="text-slate-400 hover:text-blue-600 p-0.5 rounded cursor-pointer"
                                          title="Modifica"
                                        >
                                          <Pencil className="h-3 w-3" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const updated = presetTitoloTemplates.filter((_, i) => i !== tIdx);
                                            setPresetTitoloTemplates(updated);
                                            if (isSel && updated.length > 0) {
                                              setDefaultTitoloModulo(updated[0]);
                                              setQuoteTitoloModulo(updated[0]);
                                            }
                                          }}
                                          className="text-slate-400 hover:text-red-500 p-0.5 rounded cursor-pointer"
                                          title="Elimina"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              <div className="flex gap-1.5 pt-1">
                                <input
                                  type="text"
                                  placeholder="Nuovo template titolo..."
                                  value={newPresetTitoloText}
                                  onChange={(e) => setNewPresetTitoloText(e.target.value)}
                                  className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (newPresetTitoloText.trim() && !presetTitoloTemplates.includes(newPresetTitoloText.trim())) {
                                      setPresetTitoloTemplates([...presetTitoloTemplates, newPresetTitoloText.trim()]);
                                      setDefaultTitoloModulo(newPresetTitoloText.trim());
                                      setQuoteTitoloModulo(newPresetTitoloText.trim());
                                      setNewPresetTitoloText('');
                                    }
                                  }}
                                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-lg transition cursor-pointer shrink-0"
                                >
                                  + Aggiungi
                                </button>
                              </div>
                            </div>

                            <div className="space-y-1.5 pt-3 border-t border-slate-100">
                              <label className="block text-[10px] font-black uppercase text-slate-500 tracking-wider">
                                Codice del Modulo
                              </label>
                              <input
                                type="text"
                                value={quoteNomeModulo}
                                onChange={(e) => {
                                  setQuoteNomeModulo(e.target.value);
                                  setDefaultNomeModulo(e.target.value);
                                  persistContractPrivacySetting('lab_default_nome_modulo', e.target.value);
                                }}
                                placeholder="Es: MOD. BIO-04 REV. 02"
                                className="w-full px-3 py-1.5 text-xs border border-slate-300 bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 font-mono font-bold text-slate-800"
                              />
                            </div>
                          </div>

                          <div className="px-4 py-2.5 bg-slate-50/60 border-t border-slate-200 text-[10px] text-slate-500 italic">
                            Le modifiche impostate diventano il valore predefinito per tutti i nuovi preventivi.
                          </div>
                        </div>

                        {/* 02. CONDIZIONI GENERALI DI CONTRATTO (ALLEGATO) */}
                        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between h-full overflow-hidden">
                          <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 font-mono text-[10px] font-extrabold shrink-0">
                                02
                              </span>
                              <span className="text-base leading-none shrink-0">📄</span>
                              <h6 className="font-extrabold text-xs text-slate-800 uppercase tracking-wider truncate">
                                Condizioni Generali (Allegato)
                              </h6>
                            </div>
                            <span
                              className={`text-[9.5px] font-black px-2 py-0.5 rounded-full shrink-0 ${
                                defaultIncludeContract
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {defaultIncludeContract ? 'ATTIVO' : 'ESCLUSO'}
                            </span>
                          </div>

                          <div className="p-4 space-y-3.5 flex-1">
                            <label
                              htmlFor="default-include-contract-checkbox"
                              className="flex items-center gap-2.5 p-2.5 bg-slate-50 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-100/70 transition"
                            >
                              <input
                                id="default-include-contract-checkbox"
                                type="checkbox"
                                checked={defaultIncludeContract}
                                onChange={(e) => {
                                  setDefaultIncludeContract(e.target.checked);
                                  setQuoteIncludeContract(e.target.checked);
                                  persistContractPrivacySetting('lab_default_include_contract', String(e.target.checked));
                                }}
                                className="h-4 w-4 text-emerald-600 border-slate-300 rounded focus:ring-emerald-500 cursor-pointer"
                              />
                              <span className="text-xs font-bold text-slate-700">
                                Includi automaticamente nella stampa
                              </span>
                            </label>

                            <div className="space-y-1.5">
                              <label className="block text-[10px] font-black uppercase text-slate-500 tracking-wider">
                                Titolo dell&apos;Allegato
                              </label>
                              <input
                                type="text"
                                value={defaultContractModelName}
                                onChange={(e) => {
                                  setDefaultContractModelName(e.target.value);
                                  setQuoteContractModelName(e.target.value);
                                  persistContractPrivacySetting('lab_default_contract_model_name', e.target.value);
                                }}
                                placeholder="Es: CONDIZIONI GENERALI DI CONTRATTO"
                                className="w-full px-3 py-1.5 text-xs border border-slate-300 bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 font-bold text-slate-800"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="block text-[10px] font-black uppercase text-slate-500 tracking-wider">
                                Codice Modulo Allegato
                              </label>
                              <input
                                type="text"
                                value={defaultContractModelCode}
                                onChange={(e) => {
                                  setDefaultContractModelCode(e.target.value);
                                  setQuoteContractModelCode(e.target.value);
                                  persistContractPrivacySetting('lab_default_contract_model_code', e.target.value);
                                }}
                                placeholder="Es: MOD. CONTR-01 REV. 01"
                                className="w-full px-3 py-1.5 text-xs border border-slate-300 bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 font-mono font-bold text-slate-800"
                              />
                              <p className="text-[10px] text-slate-400 leading-relaxed m-0">
                                Stampato in <strong>alto a destra</strong> sul foglio delle condizioni generali.
                              </p>
                            </div>

                            <div className="space-y-1.5">
                              <label className="block text-[10px] font-black uppercase text-slate-500 tracking-wider">
                                Articoli / Clausole Contrattuali dell&apos;Allegato
                              </label>
                              <textarea
                                rows={6}
                                value={defaultContractText}
                                onChange={(e) => {
                                  setDefaultContractText(e.target.value);
                                  setQuoteContractText(e.target.value);
                                  persistContractPrivacySetting('lab_default_contract_text', e.target.value);
                                }}
                                placeholder="Scrivi qui gli articoli contrattuali del modello..."
                                className="w-full p-2.5 text-xs border border-slate-300 bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 font-sans leading-relaxed resize-y text-slate-700 font-medium"
                              />
                            </div>
                          </div>

                          <div className="px-4 py-2.5 bg-slate-50/60 border-t border-slate-200 text-[10px] text-slate-500 italic">
                            Testo protetto e sincronizzato automaticamente in locale e su Supabase.
                          </div>
                        </div>

                        {/* 03. INFORMATIVA PRIVACY (GDPR) */}
                        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between h-full overflow-hidden">
                          <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 font-mono text-[10px] font-extrabold shrink-0">
                                03
                              </span>
                              <span className="text-base leading-none shrink-0">🔒</span>
                              <h6 className="font-extrabold text-xs text-slate-800 uppercase tracking-wider truncate">
                                Informativa Privacy (GDPR)
                              </h6>
                            </div>
                            <span
                              className={`text-[9.5px] font-black px-2 py-0.5 rounded-full shrink-0 ${
                                defaultIncludePrivacy
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {defaultIncludePrivacy ? 'ATTIVO' : 'ESCLUSO'}
                            </span>
                          </div>

                          <div className="p-4 space-y-3.5 flex-1">
                            <label
                              htmlFor="default-include-privacy-checkbox"
                              className="flex items-center gap-2.5 p-2.5 bg-slate-50 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-100/70 transition"
                            >
                              <input
                                id="default-include-privacy-checkbox"
                                type="checkbox"
                                checked={defaultIncludePrivacy}
                                onChange={(e) => {
                                  setDefaultIncludePrivacy(e.target.checked);
                                  setQuoteIncludePrivacy(e.target.checked);
                                  persistContractPrivacySetting('lab_default_include_privacy', String(e.target.checked));
                                }}
                                className="h-4 w-4 text-emerald-600 border-slate-300 rounded focus:ring-emerald-500 cursor-pointer"
                              />
                              <span className="text-xs font-bold text-slate-700">
                                Includi automaticamente nella stampa
                              </span>
                            </label>

                            <div className="space-y-1.5">
                              <label className="block text-[10px] font-black uppercase text-slate-500 tracking-wider">
                                Testo Informativa sul Trattamento dei Dati (GDPR)
                              </label>
                              <textarea
                                rows={10}
                                value={defaultPrivacyText}
                                onChange={(e) => {
                                  setDefaultPrivacyText(e.target.value);
                                  setQuotePrivacyText(e.target.value);
                                  persistContractPrivacySetting('lab_default_privacy_text', e.target.value);
                                }}
                                placeholder="Scrivi qui l'informativa GDPR standard..."
                                className="w-full p-2.5 text-xs border border-slate-300 bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 font-sans leading-relaxed resize-y text-slate-700 font-medium"
                              />
                            </div>
                          </div>

                          <div className="px-4 py-2.5 bg-slate-50/60 border-t border-slate-200 text-[10px] text-slate-500 italic">
                            💡 Tutte le modifiche digitate sono memorizzate al volo e protette dagli aggiornamenti.
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Spiegazione Info box */}
                  <div className="mt-5 bg-emerald-50 border border-emerald-200 p-4 rounded-xl flex items-start gap-3">
                    <span className="text-xl">💡</span>
                    <div className="text-xs text-slate-700 space-y-1.5">
                      <strong className="block text-emerald-900 font-extrabold uppercase tracking-wider text-[10px]">
                        Scelte rapide, automatiche e trasparenti
                      </strong>
                      <p className="m-0 text-slate-700 leading-relaxed">
                        Clicca su un elemento qualsiasi per attivarlo (sarà evidenziato con la bordatura <strong className="text-emerald-700">verde</strong>). Quando componi o modifichi un preventivo, non dovrai più selezionare ripetutamente queste voci: <strong>il sistema prenderà in automatico le opzioni standard selezionate in questa scheda</strong> e le stamperà direttamente sulla lettera di preventivo ufficiale.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}

      </AnimatePresence>

      {/* MODALE DI ANTEPRIMA DI STAMPA UFFICIALE */}
      <AnimatePresence>
        {printPreviewQuote && (() => {
          const prev = printPreviewQuote;
          const client = clients.find(c => c.id === prev.clienteId);
          
          // Calcola subtotale e importi
          const subtotal = prev.proveSelezionate.filter(p => !p.opzionale).reduce((sum, item) => sum + (item.quantita * item.prezzoApplicato), 0) +
        prev.pacchettiSelezionati.filter(p => !p.opzionale).reduce((sum, item) => sum + (item.quantita * item.prezzoApplicato), 0);
      const optionalTotal = prev.proveSelezionate.filter(p => p.opzionale).reduce((sum, item) => sum + (item.quantita * item.prezzoApplicato), 0) +
        prev.pacchettiSelezionati.filter(p => p.opzionale).reduce((sum, item) => sum + (item.quantita * item.prezzoApplicato), 0);
          
          const discountAmount = prev.scontoPercentuale ? (subtotal * prev.scontoPercentuale) / 100 : 0;
          const modalVat = computeVatBreakdownFromGross(prev.totale, 0);
          const taxableAmount = modalVat.imponibileNetto;
          const vatAmount = modalVat.iva;
          const totalWithVat = modalVat.totaleConIva;

          const hasAccredia = prev.proveSelezionate.some(item => getProvaInfo(item.provaId)?.accreditataAccredia) ||
            prev.pacchettiSelezionati.some(item => getPacchettoInfo(item.pacchettoId)?.proveIds.some(pid => getProvaInfo(pid)?.accreditataAccredia));

          const isEmessoModal = prev.stato !== 'In Approvazione';
          const dispTitolo = isEmessoModal ? (prev.titoloModulo || defaultTitoloModulo) : defaultTitoloModulo;
          const dispNomeModulo = isEmessoModal ? (prev.nomeModulo || defaultNomeModulo) : defaultNomeModulo;
          const dispContractName = isEmessoModal ? (prev.contractModelName || defaultContractModelName) : defaultContractModelName;
          const dispContractCode = isEmessoModal ? (prev.contractModelCode || defaultContractModelCode) : defaultContractModelCode;

          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 md:p-10 print:fixed print:inset-0 print:z-[9999] print:bg-white print:p-0 print:block overflow-y-auto"
            >
              <div className="bg-white rounded-3xl w-full max-w-4xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden print:max-h-none print:shadow-none print:rounded-none border border-slate-100 print:border-none">
                
                {/* INTESTAZIONE MODALE (NASCOSTA NELLA STAMPA REALE) */}
                <div className="bg-slate-900 px-6 py-4 flex justify-between items-center text-white shrink-0 print:hidden">
                  <div className="flex items-center gap-2">
                    <Printer className="h-5 w-5 text-purple-400 font-bold" />
                    <div>
                      <h3 className="font-extrabold text-sm tracking-wide">ANTEPRIMA DI STAMPA UFFICIALE</h3>
                      <p className="text-[10px] text-slate-400 font-mono flex flex-wrap items-center gap-2">
                        <span>Documento commerciale {prev.codice}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => executePrintSheet('lims-preventivo-modal-sheet', `Preventivo_${prev.codice || 'ufficiale'}`, () => setPrintPreviewQuote(null))}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-extrabold text-xs rounded-xl shadow-md border border-emerald-600 flex items-center gap-2 transition cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Lancia Stampa / Salva in PDF
                    </button>
                    <button
                      onClick={() => setPrintPreviewQuote(null)}
                      className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl border border-slate-700 hover:border-slate-600 transition cursor-pointer"
                      title="Chiudi anteprima"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* AREA DI STAMPA EFFETTIVA (STILE A4 FISICO CON MARGINI MA RESPONSIVE) */}
                <div 
                  id="print-area-container"
                  className="overflow-y-auto p-8 md:p-12 bg-white flex-1 font-sans text-slate-800 print:p-0 print:overflow-visible"
                >
                  {/* FOGLIO A4 - CONTENITORE PRINCIPALE */}
                  <div id="lims-preventivo-modal-sheet" className="max-w-[720px] mx-auto space-y-8 print:max-w-full print:w-full print:mx-0">
                    
                    {/* INTESTAZIONE DOCUMENTALE */}
                    <div className="border-b-4 border-slate-950 pb-3 mb-5 flex justify-between items-start gap-4">
                      <div className="text-left flex flex-col items-start max-w-xl">
                        <img
                          src={logoAgenzia}
                          onError={(e) => {
                            if ((e.currentTarget as HTMLImageElement).src !== window.location.origin + '/logo_agenzia.png') {
                              (e.currentTarget as HTMLImageElement).src = '/logo_agenzia.png';
                            }
                          }}
                          alt="Agenzia per lo Sviluppo - AZIENDA SPECIALE della Camera di Commercio del Gran Sasso d'Italia"
                          className="h-[46px] sm:h-[50px] w-auto max-w-[230px] sm:max-w-[250px] object-contain object-left block mb-2"
                          referrerPolicy="no-referrer"
                        />
                        
                        <div className="text-left text-[9px] sm:text-[9.5px] text-slate-800 space-y-0.5 leading-snug font-normal">
                          <div>Sede legale ed amministrativa: Corso Vittorio Emanuele n°86 - 67100 L'Aquila</div>
                          <div>Laboratorio: Via degli Opifici n°1 - Z.I. di Bazzano - 67100 L'Aquila</div>
                          <div>P.iva 01751450667</div>
                        </div>
                      </div>

                      <div className="text-right border-l-2 border-slate-200 pl-5 min-w-[150px] flex flex-col items-end justify-between self-stretch">
                        <div className="mt-auto">
                          <span className="text-xs font-black uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-1 rounded border border-emerald-200 block">
                            {dispTitolo}
                          </span>
                          {dispNomeModulo && (
                            <span className="text-[9.5px] text-slate-500 font-mono mt-0.5 uppercase block tracking-wider font-bold">
                              {dispNomeModulo}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* BLOCCO METADATI PREVENTIVO + INFORMAZIONI CLIENTE */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      {/* Dati Documento */}
                      <div className="bg-slate-50/75 border border-slate-200 p-4 rounded-2xl space-y-1.5">
                        <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest block mb-0.5">Dati Preventivo</span>
                        <div className="flex justify-between items-center text-[12.5px]">
                          <span className="text-slate-400">Codice Documento:</span>
                          <div className="flex items-center gap-1.5 font-mono font-bold text-slate-900">
                            <span>{prev.codice}</span>
                            {(prev.isRevisione || prev.revisione || /rev\./i.test(prev.codice)) && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300 uppercase tracking-wider print:border-amber-400">
                                REV. {String(prev.revisione || (() => {
                                  const m = prev.codice.match(/Rev\.\s*(\d+)/i);
                                  return m ? m[1] : '01';
                                })()).padStart(2, '0')}
                              </span>
                            )}
                          </div>
                        </div>
                        {(prev.codiceOrigine || (prev.isRevisione && prev.codice.includes('Rev.'))) && (
                          <div className="flex justify-between items-center text-[11.5px] text-amber-800 bg-amber-50/90 px-2 py-1 rounded border border-amber-200">
                            <span className="font-bold">Integrazione/Revisione di:</span>
                            <span className="font-mono font-black">{prev.codiceOrigine || prev.codice.replace(/\s+Rev\.\s*\d+/i, '').trim()}</span>
                          </div>
                        )}
                        {prev.numeroProtocollo && (
                          <div className="flex justify-between text-[12.5px]">
                            <span className="text-slate-400">Protocollo:</span>
                            <span className="font-mono font-bold text-indigo-900">
                              N° {prev.numeroProtocollo} {prev.dataProtocollo ? `del ${formatDateItalianFullMonth(prev.dataProtocollo)}` : ''}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between text-[12.5px]">
                          <span className="text-slate-400">Data Emissione:</span>
                          <span className="font-mono text-slate-700 font-semibold">{formatDateItalianFullMonth(prev.dataCreazione)}</span>
                        </div>
                        <div className="flex justify-between text-[12.5px]">
                          <span className="text-slate-400">Validità Offerta:</span>
                          <span className="text-slate-700 font-extrabold">{prev.validitaOfferta || '90 Giorni'}</span>
                        </div>
                        <div className="flex justify-between text-[12.5px]">
                          <span className="text-slate-400">Data di Scadenza:</span>
                          <span className="font-mono text-slate-700 font-semibold">
                            {(() => {
                              const status = getOfferValidityStatus(prev.dataCreazione, prev.validitaOfferta);
                              return formatDateItalianFullMonth(status.scadenzaFormattata);
                            })()}
                          </span>
                        </div>
                      </div>

                      {/* Intestatario / Cliente */}
                      <div className="border border-slate-200 p-4 rounded-2xl space-y-1.5">
                        <span className="text-[10px] font-black uppercase text-slate-500 tracking-widest block mb-1">Cliente Spett.le</span>
                        <h4 className="font-bold text-slate-900 text-[15px] leading-tight mb-0">{client?.denominazione || 'Cliente non specificato'}</h4>
                        <p className="text-[12.5px] text-slate-500 leading-snug pt-1">
                          {client?.indirizzo && <span>📍 {client.indirizzo}<br /></span>}
                          {client?.partitaIva && <span>P.IVA: <strong className="font-mono">{client.partitaIva}</strong><br /></span>}
                          {client?.email && <span>✉️ {client.email} | 📞 {client.telefono}</span>}
                        </p>
                        {(() => {
                          const finalCli = prev.clienteFinaleId ? clients.find(c => c.id === prev.clienteFinaleId) : undefined;
                          const finalCliLabel = finalCli?.denominazione || prev.nomeClienteFinale || '';
                          if (prev.fatturazioneACaricoClienteFinale && finalCliLabel) {
                            return (
                              <div className="mt-2.5 pt-2 border-t border-slate-200">
                                <span className="text-[9.5px] font-black uppercase text-indigo-700 tracking-wider block mb-0.5">
                                  Condominio / Cliente Finale (Intestatario Fattura &amp; RdP)
                                </span>
                                <span className="text-xs font-bold text-slate-900 leading-tight block">🏢 {finalCliLabel}</span>
                              </div>
                            );
                          }
                          if (prev.isPreventivoPerContoTerzi || prev.fatturazioneACaricoClienteFinale) {
                            return (
                              <div className="mt-2.5 pt-2 border-t border-slate-200">
                                <span className="text-[9.5px] font-black uppercase text-indigo-700 tracking-wider block mb-0.5">
                                  Modalità Conto Terzi / Condomini Gestiti
                                </span>
                                <span className="text-[11.5px] font-semibold text-slate-700 leading-tight block">
                                  🏢 Fatturazione e Rapporto di Prova intestati al Condominio / Cliente Finale all&apos;accettazione del campione
                                </span>
                              </div>
                            );
                          }
                          if (prev.destinatarioFinale && prev.destinatarioFinale !== 'Stesso Committente' && prev.destinatarioFinale !== client?.denominazione) {
                            return (
                              <div className="mt-2.5 pt-2 border-t border-slate-200">
                                <span className="text-[9.5px] font-black uppercase text-slate-400 tracking-wider block mb-0.5">Destinatario Finale RdP</span>
                                <span className="text-xs font-bold text-slate-800 leading-tight block">🏢 {prev.destinatarioFinale}</span>
                              </div>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    </div>

                    {/* INTRODUZIONE / OGGETTO */}
                    <div className="text-[12.5px] text-slate-700 leading-relaxed space-y-2 mt-3 mb-2">
                      <div className="font-semibold text-slate-900 text-[12.5px] flex items-baseline gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                        <span className="font-black text-slate-900 uppercase tracking-wide text-xs shrink-0">Oggetto:</span>
                        <span className="font-bold text-slate-800 text-[12.5px]">
                          {prev.oggettoOfferta !== undefined
                            ? (prev.oggettoOfferta === 'In risposta alla Vs. cortese richiesta'
                                ? 'Offerta analitica per esecuzione di prove e servizi di laboratorio'
                                : prev.oggettoOfferta || quoteOggetto || defaultQuoteOggetto || 'Offerta analitica per esecuzione di prove e servizi di laboratorio')
                            : (quoteOggetto || defaultQuoteOggetto || 'Offerta analitica per esecuzione di prove e servizi di laboratorio')}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 font-medium pt-0.5 whitespace-pre-line">
                        {prev.premessaOfferta !== undefined
                          ? (prev.premessaOfferta || quotePremessa || defaultQuotePremessa || "Provvediamo a trasmettere la nostra migliore proposta commerciale relativa all'esecuzione delle prove analitiche, merceologiche o pacchetti forfettari qui specificati:")
                          : (quotePremessa || defaultQuotePremessa || "Provvediamo a trasmettere la nostra migliore proposta commerciale relativa all'esecuzione delle prove analitiche, merceologiche o pacchetti forfettari qui specificati:")}
                      </div>
                    </div>

                    {/* TABELLA DETTAGLIATA ARTICOLI INCLUSI */}
                    {(() => {
                      const isPriceHidden = prev.nascondiPrezziSingoli && (prev.proveSelezionate.length + prev.pacchettiSelezionati.length) > 1;
                      return (
                        <>
                          <div className="border border-slate-300 rounded-xl overflow-hidden bg-white/50">
                            <table className="w-full text-left border-collapse text-[12.5px]">
                              <thead>
                                <tr 
                                  className="bg-[#f2e8dc] text-[#4a3525] font-bold text-[11px] uppercase tracking-wider border-b border-[#dfd2c4]"
                                  style={{ backgroundColor: '#f2e8dc', color: '#4a3525' }}
                                >
                                  <th className="py-2.5 px-3">Prova</th>
                                  <th className="py-2.5 px-3">Metodo</th>
                                  <th className="py-2.5 px-3 text-center">Qtà</th>
                                  {!isPriceHidden ? (
                                    <>
                                      <th className="py-2.5 px-3 text-right">Unitario</th>
                                      <th className="py-2.5 px-3 text-right">Totale Netto</th>
                                    </>
                                  ) : (
                                    <th className="py-2.5 px-3 text-center">Note Prezzo</th>
                                  )}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200 text-slate-700">
  {renderGroupedItems(prev, isPriceHidden, true)}
</tbody>
                            </table>
                          </div>
                        </>
                      );
                    })()}

                    {/* SEZIONE TOTALI PREVENTIVATI */}
                    {(() => {
                      const modalGroups = groupQuoteItemsByCategory(
                        prev.proveSelezionate || [],
                        prev.pacchettiSelezionati || [],
                        (p) => getProvaInfo(p.provaId)?.categoriaMerceologica,
                        (pk) => getPacchettoInfo(pk.pacchettoId)?.categoriaMerceologica
                      );
                      const modalCatSummary = computeQuoteCategoryTotals({
                        groups: modalGroups,
                        discountPercent: prev.scontoPercentuale || 0,
                        isTotaleManualeForfait: Boolean(prev.isTotaleManualeForfait),
                        totaleManualeForfait: prev.totaleManualeForfait,
                        forfaitPerGruppo: prev.forfaitPerGruppo || {},
                      });
                      return (
                    <div className="flex justify-end pt-2">
                      <div className="w-full sm:w-72 bg-slate-50/60 border border-slate-200 p-4 rounded-2xl space-y-2">
                        {modalCatSummary.scontoTotaleApplicato > 0 && prev.scontoPercentuale ? (
                          <>
                            <div className="flex justify-between text-[12.5px] text-slate-500">
                              <span>Imponibile Lordo:</span>
                              <span className="font-mono">€{(prev.totale + modalCatSummary.scontoTotaleApplicato).toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between text-[12.5px] text-rose-600 font-semibold bg-rose-50/80 px-1.5 py-0.5 rounded border border-rose-100">
                              <span>Sconto ({prev.scontoPercentuale}%):</span>
                              <span className="font-mono">-€{modalCatSummary.scontoTotaleApplicato.toFixed(2)}</span>
                            </div>
                          </>
                        ) : null}
                        <div className="flex justify-between text-[12.5px] text-slate-700 font-bold">
                          <span className="flex items-center gap-1.5 flex-wrap">
                            Imponibile Netto:
                            {prev.isTotaleManualeForfait ? (
                              <span className="px-1.5 py-0.5 text-[9px] font-extrabold bg-amber-100 text-amber-700 border border-amber-300 rounded uppercase tracking-wider">A Forfait</span>
                            ) : modalCatSummary.hasAnyGroupForfait ? (
                              <span className="px-1.5 py-0.5 text-[9px] font-extrabold bg-amber-100 text-amber-700 border border-amber-300 rounded uppercase tracking-wider">
                                {modalCatSummary.allIncludedGroupsForfait ? 'A Forfait' : 'Forfait Categorie'}
                              </span>
                            ) : null}
                          </span>
                          <span className="font-mono">€{taxableAmount.toFixed(2)}</span>
                        </div>
                        {optionalTotal > 0 && (
                          <div className="flex justify-between text-[11px] text-slate-400 font-bold italic border-t border-slate-100 pt-1 mt-1">
                            <span>Totale Opzionale (Escluso):</span>
                            <span className="font-mono">+€{optionalTotal.toFixed(2)}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-[12.5px] text-slate-500">
                          <span>I.V.A. (22%):</span>
                          <span className="font-mono">€{vatAmount.toFixed(2)}</span>
                        </div>
                        <div className="border-t border-slate-300 pt-2 flex justify-between text-[14.5px] font-black text-slate-900 bg-slate-100/60 -mx-4 -mb-4 p-4 rounded-b-2xl">
                          <span>TOTALE CON IVA:</span>
                          <span className="font-mono text-[17px]">€{totalWithVat.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                      </div>
                    </div>
                      );
                    })()}

                    {/* TERMINI ED AREA FIRME (ORGANIZZAZIONE COMPLETA ED ELEGANTE) */}
                    <div className="pt-4 border-t border-slate-200 text-xs text-slate-800 space-y-3 avoid-break">
                      {(() => {
                        const activeConditionsList = filterActiveConditions(prev);

                        if (activeConditionsList.length === 0) return null;

                        const renderedItems = activeConditionsList.map((item, index) => {
                          const displayId = String(index + 1);
                          const bgClass = item.bg || "bg-slate-100 text-slate-700";
                          return { ...item, displayId, bgClass };
                        });

                        const midpoint = Math.ceil(renderedItems.length / 2);
                        const leftColItems = renderedItems.slice(0, midpoint);
                        const rightColItems = renderedItems.slice(midpoint);

                        return (
                          <div className="bg-slate-50/50 p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                            <strong className="font-black text-slate-900 block uppercase tracking-wider text-[10.5px] pb-1 border-b border-slate-200">
                              MODALITÀ, CLAUSOLE E CONDIZIONI GENERALI DI FORNITURA
                            </strong>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-[10.5px] text-slate-600 font-semibold leading-relaxed">
                              {/* Colonna 1 */}
                              <div className="space-y-2">
                                {leftColItems.map(item => (
                                  <div key={item.key} className="flex items-start gap-2">
                                    <span className={`w-4 h-4 rounded-full ${item.bgClass} flex items-center justify-center font-black text-[9px] shrink-0 mt-0.5`}>
                                      {item.displayId}
                                    </span>
                                    <div>
                                      <span className="text-slate-900 font-extrabold uppercase text-[9px] tracking-wider block">{item.label}:</span>
                                      <div className="text-slate-700 mt-0.5 leading-snug text-justify text-[10px] break-words whitespace-pre-line">{item.text}</div>
                                    </div>
                                  </div>
                                ))}
                              </div>

                              {/* Colonna 2 */}
                              <div className="space-y-2">
                                {rightColItems.map(item => (
                                  <div key={item.key} className="flex items-start gap-2">
                                    <span className={`w-4 h-4 rounded-full ${item.bgClass} flex items-center justify-center font-black text-[9px] shrink-0 mt-0.5`}>
                                      {item.displayId}
                                    </span>
                                    <div>
                                      <span className="text-slate-900 font-extrabold uppercase text-[9px] tracking-wider block">{item.label}:</span>
                                      <div className="text-slate-700 mt-0.5 leading-snug text-justify text-[10px] break-words whitespace-pre-line">{item.text}</div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                      <p className="m-0 pt-1.5 text-[9.5px] text-slate-400 border-t border-slate-200/50 mt-1.5 italic text-center font-medium">
                        Per accettazione si prega di restituire copia timbrata e firmata della presente proposta di preventivo.
                      </p>

                      {/* Firme per accettazione */}
                      <div className="flex justify-between items-baseline gap-8 text-center pt-3">
                        <div className="flex-1">
                          <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-500 block mb-8">Per Accettazione (Il Cliente)</span>
                          <div className="border-b border-dashed border-slate-300 w-full inline-block"></div>
                          <span className="text-[9px] text-slate-400 mt-1 block font-medium">Timbro e Firma Legale</span>
                        </div>
                        <div className="flex-1">
                          <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-500 block mb-8">Agenzia per lo Sviluppo</span>
                          <div className="border-b border-dashed border-slate-300 w-full inline-block"></div>
                          <span className="text-[9px] text-emerald-800 font-bold mt-1 block font-semibold">Direzione di Laboratorio</span>
                        </div>
                      </div>
                    </div>

                    {/* INFORMATIVA PRIVACY INTEGRATA */}
                    {(prev.includePrivacy !== false) && (prev.privacyText || quotePrivacyText || defaultPrivacyText) && (
                      <div className="pt-6 border-t border-slate-300 mt-6 break-before-page avoid-break page-sheet">
                        <div className="flex justify-between items-center border-b-2 border-slate-900 pb-2.5 mb-3.5">
                          <div>
                            <h3 className="text-xs font-black text-slate-900 uppercase tracking-widest m-0 flex items-center gap-2">
                              <span>🛡️ INFORMATIVA PRIVACY</span>
                            </h3>
                            <p className="text-[10px] text-slate-700 font-extrabold tracking-wide uppercase m-0 mt-0.5">
                              Trattamento dei Dati Personali (Reg. UE 2016/679 - GDPR)
                            </p>
                          </div>
                          <div className="text-right text-[8px] text-slate-500 font-mono leading-relaxed">
                            <div className="text-[9px] text-slate-900 font-extrabold uppercase tracking-wide mb-0.5 font-mono">
                              REG. UE 2016/679 (GDPR)
                            </div>
                            Riferimento Preventivo: <strong>{prev.codice}</strong><br />
                            Data d&apos;Emissione: {formatDateItalianFullMonth(prev.dataCreazione)}<br />
                            Cliente Committente: {client?.denominazione}
                          </div>
                        </div>

                        {/* Layout a due colonne per l'informativa sulla privacy */}
                        <div className="text-[9.2px] text-slate-700 text-justify font-sans leading-relaxed mb-4" style={{ columnCount: 2, columnGap: '20px' }}>
                          {(prev.privacyText || quotePrivacyText || defaultPrivacyText).split('\n').map((paragraph, idx) => {
                            const trimmed = paragraph.trim();
                            if (!trimmed) return null;
                            return (
                              <p key={idx} className="mb-2 break-inside-avoid leading-relaxed text-slate-700">
                                {trimmed}
                              </p>
                            );
                          })}
                        </div>
                        
                        {/* Area di Consenso Privacy Sottoscritta */}
                        <div className="grid grid-cols-2 gap-8 pt-3 mt-3 border-t border-slate-200 border-dashed text-center break-inside-avoid">
                          <div className="text-left flex items-start gap-2 max-w-[95%] leading-normal text-[8px] text-slate-500">
                            <span className="inline-block w-3.5 h-3.5 border border-slate-400 rounded-sm bg-white mt-0.5 shrink-0 flex items-center justify-center font-bold text-slate-800 text-[9px]"></span>
                            <span>
                              Il Cliente Committente dichiara di aver ricevuto, letto e pienamente compreso l&apos;informativa soprastante e acconsente espressamente al trattamento dei dati personali forniti per le finalità connesse all&apos;esecuzione del presente mandato.
                            </span>
                          </div>
                          <div>
                            <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 block mb-8">Firma Consenso GDPR del Cliente</span>
                            <div className="border-b border-dashed border-slate-300 w-full inline-block"></div>
                            <span className="text-[8px] text-slate-400 mt-1 block font-medium">Per Accettazione ed Espresso Consenso</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* ALLEGATO CONDIZIONI GENERALI DI CONTRATTO (PAGINA INTEGRATIVA DI STAMPA SU UNA SOLA PAGINA) */}
                    {(prev.includeContract !== false) && (prev.contractText || quoteContractText || defaultContractText) && (
                      <div className="pt-6 border-t border-slate-300 mt-6 break-before-page avoid-break page-sheet">
                        <div className="flex justify-between items-center border-b-2 border-slate-900 pb-2.5 mb-3.5">
                          <div>
                            <h3 className="text-xs font-black text-slate-900 uppercase tracking-widest m-0 flex items-center gap-2">
                              <span>📄 ALLEGATO CONTRATTUALE</span>
                            </h3>
                            <p className="text-[10px] text-slate-700 font-extrabold tracking-wide uppercase m-0 mt-0.5">
                              MODALITÀ, CLAUSOLE E CONDIZIONI GENERALI DI FORNITURA {dispContractName ? `— ${dispContractName}` : ''}
                            </p>
                          </div>
                          <div className="text-right text-[8px] text-slate-500 font-mono leading-relaxed">
                            <div className="text-[9px] text-slate-900 font-extrabold uppercase tracking-wide mb-0.5 font-mono">
                              {dispContractCode}
                            </div>
                            Riferimento Preventivo: <strong>{prev.codice}</strong><br />
                            Data d&apos;Emissione: {formatDateItalianFullMonth(prev.dataCreazione)}<br />
                            Cliente Committente: {client?.denominazione}
                          </div>
                        </div>

                        {/* Layout a due colonne per condizioni generali con corretta formattazione degli articoli e a capo ordinati */}
                        <div className="text-[9.2px] text-slate-700 font-sans leading-snug mb-4" style={{ columnCount: 2, columnGap: '20px' }}>
                          {(prev.contractText || quoteContractText || defaultContractText).split('\n').map((paragraph, idx) => {
                            const trimmed = paragraph.trim();
                            if (!trimmed) return null;
                            
                            const colonIdx = trimmed.indexOf(':');
                            if (colonIdx > 0 && colonIdx < 60) {
                              const titlePart = trimmed.substring(0, colonIdx + 1);
                              const textPart = trimmed.substring(colonIdx + 1).trim();
                              return (
                                <div key={idx} className="mb-2 break-inside-avoid text-justify">
                                  <span className="font-extrabold text-slate-900 block mb-0.5 text-[9.2px] uppercase tracking-wide">
                                    {titlePart}
                                  </span>
                                  <p className="m-0 leading-snug text-slate-700">
                                    {textPart}
                                  </p>
                                </div>
                              );
                            }
                            
                            return (
                              <div key={idx} className="mb-2 break-inside-avoid text-justify">
                                <p className="m-0 leading-snug text-slate-700">
                                  {trimmed}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                        
                        {/* Area di Sottoscrizione Principale dell'Allegato */}
                        <div className="grid grid-cols-2 gap-8 pt-3 mt-3 border-t border-slate-200 border-dashed text-center break-inside-avoid">
                          <div>
                            <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 block mb-8">Il Cliente Committente (Timbro e Firma)</span>
                            <div className="border-b border-dashed border-slate-300 w-full inline-block"></div>
                            <span className="text-[8px] text-slate-400 mt-1 block font-medium">Per Accettazione e Sottoscrizione delle Condizioni Generali</span>
                          </div>
                          <div>
                            <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 block mb-8">Agenzia per lo Sviluppo</span>
                            <div className="border-b border-dashed border-slate-300 w-full inline-block"></div>
                            <span className="text-[8px] text-emerald-800 font-extrabold mt-1 block">La Direzione</span>
                          </div>
                        </div>
                      </div>
                    )}

                  </div>
                </div>

              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* MODAL TRACCIABILITA CAMBIO STATO (Richiesta Utente) */}
      <AnimatePresence>
        {tracingQuoteStatusId && (() => {
          const matchingQuote = preventivi.find(q => q.id === tracingQuoteStatusId);
          if (!matchingQuote) return null;
          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
              <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden"
              >
                {/* Header */}
                <div className="bg-slate-900 text-white p-5 flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <FileText className="h-5 w-5 text-amber-400" />
                    <div>
                      <h3 className="font-extrabold text-sm uppercase tracking-wider">Cambio Stato Tracciabile</h3>
                      <p className="text-[10px] text-slate-400 font-mono">Preventivo: {matchingQuote.codice}</p>
                    </div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => setTracingQuoteStatusId(null)}
                    className="p-1 hover:bg-white/10 rounded-lg text-slate-300 hover:text-white transition cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Content */}
                <div className="p-5 space-y-4 text-xs">
                  {/* Stato Attuale */}
                  <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl flex justify-between items-center">
                    <span className="font-bold text-slate-500">Stato Attuale:</span>
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                      matchingQuote.stato === 'Approvato' ? 'bg-emerald-50 text-emerald-700 border border-emerald-300' :
                      matchingQuote.stato === 'In Approvazione' ? 'bg-amber-50 text-amber-700 border border-amber-300' :
                      matchingQuote.stato === 'Scaduto' ? 'bg-orange-50 text-orange-700 border border-orange-250' :
                      'bg-rose-50 text-rose-700 border border-rose-250'
                    }`}>{matchingQuote.stato}</span>
                  </div>

                  {/* Storico Approvazioni (Audit Trail) */}
                  <div className="space-y-1.5 p-3 bg-slate-50 border border-slate-100/80 rounded-xl text-left">
                    <span className="font-black text-slate-500 uppercase text-[9px] tracking-widest block mb-1">
                      🕒 Storico delle Approvazioni (Audit Trail)
                    </span>
                    {matchingQuote.statoHistory && matchingQuote.statoHistory.length > 0 ? (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {matchingQuote.statoHistory.map((h, hIdx) => (
                          <div key={hIdx} className="text-[10px] flex justify-between items-start p-2 bg-white border border-slate-200 rounded-lg shadow-2xs">
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
                                <span className="text-slate-400 font-extrabold font-mono text-[8.5px] uppercase line-through">{h.statoPrecedente || 'Iniziale'}</span>
                                <span className="text-slate-500 font-bold">&rarr;</span>
                                <span className={`px-1 py-0.2 rounded text-[8.5px] font-black tracking-wider uppercase ${
                                  h.statoNuovo === 'Approvato' ? 'bg-emerald-50 text-emerald-700 font-black border border-emerald-200' :
                                  h.statoNuovo === 'Invio alla Fatturazione' ? 'bg-blue-50 text-blue-700 font-black border border-blue-150' :
                                  h.statoNuovo === 'In Approvazione' ? 'bg-amber-50 text-amber-700 font-bold border border-amber-150' :
                                  h.statoNuovo === 'Scaduto' ? 'bg-orange-50 text-orange-700 font-bold border border-orange-150' :
                                  'bg-rose-50 text-rose-700 border border-rose-150'
                                }`}>{h.statoNuovo}</span>
                              </div>
                              <div className="text-[9.5px] text-slate-500">
                                Gestito da: <strong className="text-slate-800 font-bold">{h.operatore}</strong>
                              </div>
                            </div>
                            <span className="text-[9px] text-slate-400 font-mono font-bold shrink-0">{h.dataOra}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-400 text-[10px] italic leading-relaxed px-1">
                        Nessun passaggio di stato registrato in precedenza (questo è lo stato iniziale).
                      </p>
                    )}
                  </div>

                  {/* Seleziona Nuovo Stato */}
                  <div className="space-y-1.5">
                    <label className="block font-black text-slate-500 uppercase text-[9px] tracking-widest">
                      Seleziona Nuovo Stato Contabile (*):
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { val: 'In Approvazione', label: '⏳ In Approvazione' },
                        { val: 'Approvato', label: '✅ Approvato' },
                        { val: 'Rifiutato', label: '❌ Rifiutato' },
                        { val: 'Scaduto', label: '⚠️ Scaduto' }
                      ].map(st => (
                        <button
                          key={st.val}
                          type="button"
                          onClick={() => setTracingSelectedStatus(st.val as any)}
                          className={`p-2.5 rounded-xl border text-center font-bold tracking-tight text-[10px] transition cursor-pointer flex flex-col items-center justify-center gap-1 leading-tight ${
                            tracingSelectedStatus === st.val
                              ? 'bg-indigo-400 text-white border-indigo-400 shadow-md'
                              : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Operatore Firma */}
                  <div className="space-y-2">
                    <label className="block font-black text-slate-500 uppercase text-[9px] tracking-widest">
                      Operatore che effettua la modifica (*):
                    </label>
                    <select
                      value={tracingOperator}
                      onChange={(e) => {
                        setTracingOperator(e.target.value);
                        setTracingPassword('');
                        setTracingError(null);
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900"
                    >
                      {operators && operators.length > 0 ? (
                        operators.filter(op => op.attivo !== false).map(op => (
                          <option key={op.nome} value={op.nome}>{op.nome} ({getOperatorQualificationLabel(op)})</option>
                        ))
                      ) : (
                        <>
                          <option value="Dott. Chim. F. Lupo">Dott. Chim. F. Lupo (Biochem)</option>
                          <option value="Dott.ssa S. Bianchi">Dott.ssa S. Bianchi (Lab Tech)</option>
                          <option value="Dott. R. Vitale">Dott. R. Vitale (emcvit@gmail.com)</option>
                        </>
                      )}
                      <option value="Altro">Altro operatore (inserimento manuale)</option>
                    </select>

                    {tracingOperator === 'Altro' && (
                      <input
                        type="text"
                        value={tracingCustomOperator}
                        onChange={(e) => setTracingCustomOperator(e.target.value)}
                        placeholder="Nome e Cognome operatore..."
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900 mt-1.5 animate-fadeIn"
                        required
                      />
                    )}
                  </div>

                  {/* Codice Password Firma di Sicurezza (Richiesta Utente) */}
                  <div className="space-y-1.5 text-left">
                    <label className="block font-black text-rose-850 uppercase text-[9px] tracking-widest flex items-center gap-1">
                      🔐 Password di Firma Operatore (*):
                    </label>
                    <input
                      type="password"
                      required
                      value={tracingPassword}
                      onChange={(e) => {
                        setTracingPassword(e.target.value);
                        setTracingError(null);
                      }}
                      placeholder="Inserisci password per confermare la firma sul cambio stato..."
                      className="w-full text-xs font-semibold p-2.5 bg-white border border-rose-200 focus:border-rose-500 focus:ring-1 focus:ring-rose-500 rounded-xl outline-none placeholder-slate-400 text-slate-805"
                    />
                    <p className="text-[9.5px] text-slate-400 leading-normal">
                      Digita la password di firma configurata per l&apos;operatore in <strong>Gestione Operatori &amp; Password</strong>.
                    </p>
                  </div>

                  {/* Visualizzazione dell'errore (Richiesta Utente) */}
                  {tracingError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-left font-bold text-xs text-rose-800 animate-fadeIn">
                      ⚠️ {tracingError}
                    </div>
                  )}

                  {/* Informazioni d'ora e data */}
                  <div className="p-3 bg-indigo-50/40 border border-indigo-100 rounded-xl text-[10.5px] leading-normal text-indigo-950 flex items-start gap-2">
                    <Clock className="h-4 w-4 text-indigo-700 shrink-0 mt-0.5" />
                    <div>
                      <strong>Marcatura Temporale Automatica:</strong>
                      <p className="text-slate-500 font-mono font-semibold mt-0.5">{new Date().toLocaleString('it-IT')}</p>
                    </div>
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="p-4 bg-slate-50 border-t border-slate-100 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTracingQuoteStatusId(null)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold hover:bg-slate-100 transition cursor-pointer text-center"
                  >
                    Annulla
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmStatusChange}
                    className="flex-1 py-2.5 rounded-xl bg-indigo-400 text-white font-bold hover:bg-indigo-500 transition shadow-md cursor-pointer text-center"
                  >
                    Registra e Salva
                  </button>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* MODAL DI CONFERMA CANCELLAZIONE REUSABLE */}
      <AnimatePresence>
        {deleteConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs font-sans"
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              className="bg-white rounded-2xl shadow-xl border border-slate-200 p-5 max-w-sm w-full space-y-4"
            >
              <div className="flex items-start gap-4">
                <div className="h-10 w-10 rounded-full bg-red-50 border border-red-100 flex items-center justify-center shrink-0">
                  <Trash2 className="h-5 w-5 text-red-605" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-extrabold text-sm text-slate-900">
                    {deleteConfirm.title}
                  </h4>
                  {deleteConfirm.desc && (
                    <p className="text-xs text-slate-500 leading-relaxed font-semibold">
                      {deleteConfirm.desc}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirm(null)}
                  className="flex-1 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold hover:bg-slate-50 transition text-xs cursor-pointer text-center"
                >
                  Annulla
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteConfirm.action();
                    setDeleteConfirm(null);
                  }}
                  className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold transition shadow-xs text-xs cursor-pointer text-center"
                >
                  Sì, elimina
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL DI SALVATAGGIO PREVENTIVO COME PACCHETTO */}
      <AnimatePresence>
        {saveAsPackageQuote && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs font-sans"
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden max-w-md w-full"
            >
              <form onSubmit={handleConfirmSaveAsPackage}>
                <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                  <div className="flex items-center gap-2">
                    <div className="h-9 w-9 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center">
                      <FolderPlus className="h-4.5 w-4.5 text-emerald-600" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-[15px] text-slate-900">Salva come Pacchetto</h4>
                      <p className="text-[11px] text-slate-400 font-bold">Crea un pacchetto forfettario riutilizzabile</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSaveAsPackageQuote(null)}
                    className="p-1 hover:bg-slate-200 rounded-lg text-slate-400 hover:text-slate-700 transition cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider">
                      Nome Specifico Pacchetto (*)
                    </label>
                    <input
                      type="text"
                      required
                      value={newPackageName}
                      onChange={(e) => setNewPackageName(e.target.value)}
                      placeholder="es. Pacchetto Nutrienti Terreno Avanzato"
                      className="w-full text-[13px] font-semibold p-2.5 bg-white border border-slate-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl outline-none placeholder-slate-400 text-slate-805"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider">
                      Descrizione
                    </label>
                    <textarea
                      value={newPackageDesc}
                      onChange={(e) => setNewPackageDesc(e.target.value)}
                      placeholder="Fornisci una descrizione delle analisi racchiuse in questo pacchetto..."
                      className="w-full text-[13px] font-semibold p-2.5 bg-white border border-slate-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl outline-none placeholder-slate-400 text-slate-805 h-20 resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider">
                        Categoria Merceologica
                      </label>
                      <select
                        value={newPackageCategory}
                        onChange={(e) => setNewPackageCategory(e.target.value)}
                        className="w-full text-[13px] font-bold p-2.5 bg-white border border-slate-200 rounded-xl text-slate-700 outline-none"
                      >
                        {(() => {
                          const categoriesFromProve = Array.from(new Set(prove.map(p => p.categoriaMerceologica).filter(Boolean)));
                          const finalCategories = categoriesFromProve.length > 0 
                            ? categoriesFromProve 
                            : ["Oli e Grassi", "Vini ed Aceti", "Cereali e Farine", "Allergeni e Tracce", "Terreni e Acque rurale"];
                          return finalCategories.map(cat => (
                            <option key={cat} value={cat}>{cat}</option>
                          ));
                        })()}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider">
                        Prezzo Scontato Forfettario (€) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={newPackagePrice}
                        onChange={(e) => setNewPackagePrice(e.target.value)}
                        className="w-full text-[13px] font-bold p-2.5 bg-white border border-slate-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl outline-none text-slate-805"
                      />
                    </div>
                  </div>

                  <div className="p-3 bg-emerald-50/40 border border-emerald-100 rounded-xl">
                    <span className="block text-[10px] font-black text-emerald-800 uppercase tracking-widest mb-1">
                      Analisi incluse nel pacchetto:
                    </span>
                    <div className="max-h-24 overflow-y-auto text-xs font-bold text-slate-600 space-y-0.5 pr-1">
                      {(() => {
                        const directProve = saveAsPackageQuote.proveSelezionate?.map(p => getProvaInfo(p.provaId)?.nome).filter(Boolean) || [];
                        const packProveNames: string[] = [];
                        saveAsPackageQuote.pacchettiSelezionati?.forEach(item => {
                          const pInfo = getPacchettoInfo(item.pacchettoId);
                          resolveOrderedPackageProveIds(pInfo?.proveIds, item.proveIdsOrdinati).forEach(pid => {
                            const name = getProvaInfo(pid)?.nome;
                            if (name) packProveNames.push(name);
                          });
                        });
                        const allCombined = Array.from(new Set([...directProve, ...packProveNames]));
                        if (allCombined.length === 0) return <span className="italic text-slate-400">Nessuna prova rilevata</span>;
                        return allCombined.map((name, idx) => (
                          <div key={idx} className="flex items-center gap-1.5 py-0.5 border-b border-slate-100/60 last:border-0">
                            <span className="text-emerald-500 shrink-0">✓</span>
                            <span className="truncate">{name}</span>
                          </div>
                        ));
                      })()}
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 border-t border-slate-100 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSaveAsPackageQuote(null)}
                    className="flex-1 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-100 transition text-[13px] cursor-pointer text-center"
                  >
                    Annulla
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition shadow-md text-[13px] cursor-pointer text-center"
                  >
                    Salva Pacchetto
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>

      {/* MODALE DI ANTEPRIMA A SCHERMO DEL REPORT DI STAMPA PREVENTIVI */}
      {showReportPreviewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex flex-col items-center justify-center p-4 sm:p-6 print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden animate-fadeIn">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-600 rounded-lg text-white shadow-xs">
                  <Printer className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base tracking-wide uppercase">Anteprima Report PDF — Registro Preventivi</h3>
                  <p className="text-[11px] text-slate-400">Visualizzazione esatta del layout generato per la stampa o l&apos;esportazione PDF</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    window.focus();
                    window.print();
                  }}
                  className="bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white text-xs font-black px-4 py-2 rounded-xl flex items-center gap-2 transition shadow cursor-pointer"
                >
                  <Printer className="h-4 w-4" /> Stampa PDF / Esporta
                </button>
                <button
                  type="button"
                  onClick={() => setShowReportPreviewModal(false)}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white p-2 rounded-xl transition cursor-pointer"
                  title="Chiudi anteprima"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Modal Body (Exact Print View Render) */}
            <div className="p-6 sm:p-8 overflow-y-auto flex-1 bg-slate-100">
              <div className="bg-white shadow-lg border border-slate-300 max-w-4xl mx-auto p-8 rounded-sm">
                {reportPrintViewContent}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center text-xs text-slate-500 shrink-0">
              <span>Suggerimento: Nella finestra di stampa del browser seleziona "Salva come PDF" per generare il file di report ufficiale.</span>
              <button
                type="button"
                onClick={() => setShowReportPreviewModal(false)}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg transition cursor-pointer"
              >
                Chiudi Anteprima
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
