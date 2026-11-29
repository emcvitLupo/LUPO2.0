import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  X,
  Users,
  FileSpreadsheet,
  TestTubeDiagonal,
  Receipt,
  FlaskConical,
  Gauge,
  Beaker,
  ArrowRight,
  CornerDownLeft
} from 'lucide-react';
import {
  Client,
  Prova,
  Preventivo,
  AccettazioneCampione,
  PraticaFatturazione,
  Strumento,
  Reagente
} from '../types';

export interface GlobalSearchResult {
  id: string;
  category: 'clienti' | 'accettazione' | 'preventivi' | 'fatturazione' | 'prove' | 'strumenti' | 'reagentario';
  title: string;
  subtitle: string;
  badge?: string;
  badgeColor?: string;
  targetId: string;
}

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  clients: Client[];
  accettazioni: AccettazioneCampione[];
  preventivi: Preventivo[];
  praticheFatturazione: PraticaFatturazione[];
  prove: Prova[];
  strumenti: Strumento[];
  reagenti: Reagente[];
  hasAccessTo: (areaId: string) => boolean;
  onSelectResult: (result: GlobalSearchResult) => void;
}

const CATEGORY_META: Record<
  GlobalSearchResult['category'],
  { label: string; icon: React.ComponentType<{ className?: string }>; color: string }
> = {
  clienti: { label: 'Clienti', icon: Users, color: 'text-blue-600 bg-blue-50 border-blue-200' },
  accettazione: { label: 'Campioni & RdP', icon: TestTubeDiagonal, color: 'text-indigo-600 bg-indigo-50 border-indigo-200' },
  preventivi: { label: 'Preventivi', icon: FileSpreadsheet, color: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
  fatturazione: { label: 'Fatturazione', icon: Receipt, color: 'text-amber-600 bg-amber-50 border-amber-200' },
  prove: { label: 'Prove & Tariffario', icon: FlaskConical, color: 'text-orange-600 bg-orange-50 border-orange-200' },
  strumenti: { label: 'Strumentazione', icon: Gauge, color: 'text-cyan-600 bg-cyan-50 border-cyan-200' },
  reagentario: { label: 'Reagentario', icon: Beaker, color: 'text-purple-600 bg-purple-50 border-purple-200' }
};

export function GlobalSearchModal({
  isOpen,
  onClose,
  clients,
  accettazioni,
  preventivi,
  praticheFatturazione,
  prove,
  strumenti,
  reagenti,
  hasAccessTo,
  onSelectResult
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | GlobalSearchResult['category']>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveCategory('all');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  const clientsById = useMemo(() => {
    const map = new Map<string, Client>();
    clients.forEach(c => map.set(c.id, c));
    return map;
  }, [clients]);

  const results = useMemo<GlobalSearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    const list: GlobalSearchResult[] = [];

    const matchText = (...fields: Array<string | number | undefined | null>) => {
      if (!q) return true;
      return fields.some(f => f !== undefined && f !== null && String(f).toLowerCase().includes(q));
    };

    if (hasAccessTo('accettazione')) {
      accettazioni.forEach(acc => {
        const cliente = clientsById.get(acc.intestatarioRapportoClienteId);
        if (
          matchText(
            acc.codiceAccettazione,
            acc.descrizioneCampione,
            acc.matrice,
            cliente?.denominazione,
            cliente?.partitaIva,
            acc.dataAccettazione,
            acc.analisiStato
          )
        ) {
          list.push({
            id: `acc-${acc.id}`,
            category: 'accettazione',
            title: `${acc.codiceAccettazione} — ${acc.descrizioneCampione || acc.matrice}`,
            subtitle: `${cliente?.denominazione || 'Cliente N/D'} · Acc. ${acc.dataAccettazione || 'N/D'}`,
            badge: acc.analisiStato,
            badgeColor:
              acc.analisiStato === 'Completato'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-indigo-50 text-indigo-700 border-indigo-200',
            targetId: acc.id
          });
        }
      });
    }

    if (hasAccessTo('clienti')) {
      clients.forEach(c => {
        if (matchText(c.denominazione, c.partitaIva, c.codiceFiscale, c.email, c.comune, c.telefono)) {
          list.push({
            id: `cli-${c.id}`,
            category: 'clienti',
            title: c.denominazione,
            subtitle: [c.partitaIva ? `P.IVA ${c.partitaIva}` : null, c.comune, c.email].filter(Boolean).join(' · ') || 'Anagrafica cliente',
            badge: c.codiceDestinatario || undefined,
            badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
            targetId: c.id
          });
        }
      });
    }

    if (hasAccessTo('preventivi')) {
      preventivi.forEach(prev => {
        const cliente = clientsById.get(prev.clienteId);
        if (
          matchText(
            prev.codice,
            cliente?.denominazione,
            prev.oggettoOfferta,
            prev.stato,
            prev.dataCreazione,
            prev.numeroProtocollo
          )
        ) {
          list.push({
            id: `prev-${prev.id}`,
            category: 'preventivi',
            title: `${prev.codice} — ${cliente?.denominazione || 'Cliente N/D'}`,
            subtitle: `${prev.oggettoOfferta || 'Offerta analitica'} · € ${(prev.totale || 0).toLocaleString('it-IT', { minimumFractionDigits: 2 })}`,
            badge: prev.stato,
            badgeColor:
              prev.stato === 'Approvato'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : prev.stato === 'Rifiutato'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200',
            targetId: prev.id
          });
        }
      });
    }

    if (hasAccessTo('fatturazione')) {
      praticheFatturazione.forEach(prat => {
        if (
          matchText(
            prat.numeroCampione,
            prat.numeroFattura,
            prat.numeroPreventivo,
            prat.nomeCliente,
            prat.partitaIva,
            prat.numeroProtocolloRdP,
            prat.statoFatturazione
          )
        ) {
          list.push({
            id: `fat-${prat.id}`,
            category: 'fatturazione',
            title: `${prat.numeroFattura ? `Fatt. ${prat.numeroFattura} · ` : ''}${prat.numeroCampione} — ${prat.nomeCliente}`,
            subtitle: `Prev. ${prat.numeroPreventivo || 'N/D'} · Netto € ${(prat.importo || 0).toLocaleString('it-IT', { minimumFractionDigits: 2 })}${prat.pagato ? ' · Saldato' : ''}`,
            badge: prat.statoFatturazione,
            badgeColor:
              prat.statoFatturazione === 'Annullato'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : prat.pagato
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : prat.statoFatturazione === 'Fatturato'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200',
            targetId: prat.numeroFattura || prat.numeroCampione || prat.nomeCliente
          });
        }
      });
    }

    if (hasAccessTo('prove')) {
      prove.forEach(pr => {
        if (matchText(pr.nome, pr.metodoAnalitico, pr.categoriaMerceologica, pr.descrizione)) {
          list.push({
            id: `prv-${pr.id}`,
            category: 'prove',
            title: pr.nome,
            subtitle: `${pr.metodoAnalitico || 'Metodo N/D'} · ${pr.categoriaMerceologica || 'Generale'} · € ${(pr.prezzoListino || 0).toFixed(2)}`,
            badge: pr.accreditataAccredia ? 'ACCREDIA' : undefined,
            badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-200',
            targetId: pr.id
          });
        }
      });
    }

    if (hasAccessTo('strumenti')) {
      strumenti.forEach(s => {
        if (matchText(s.codice, s.nome, s.marca, s.modello, s.matricola, s.collocazione)) {
          list.push({
            id: `str-${s.id}`,
            category: 'strumenti',
            title: `${s.codice} — ${s.nome}`,
            subtitle: `${s.marca} ${s.modello}${s.prossimaTaratura ? ` · Prossima taratura: ${s.prossimaTaratura}` : ''}`,
            badge: s.attivo === false ? 'Fuori servizio' : 'Strumento',
            badgeColor: s.attivo === false ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-cyan-50 text-cyan-800 border-cyan-200',
            targetId: s.id
          });
        }
      });
    }

    if (hasAccessTo('reagentario')) {
      reagenti.forEach(r => {
        if (matchText(r.nome, r.lotto, r.formulaChimica, r.marcaProduttore, r.codiceMR)) {
          list.push({
            id: `rea-${r.id}`,
            category: 'reagentario',
            title: r.nome || 'Reagente',
            subtitle: `Lotto: ${r.lotto || 'N/D'} · Scad: ${r.dataNuovaScadenza || r.dataScadenzaChiusa || r.dataScadenza || 'N/D'}`,
            badge: r.codiceMR || 'Reagente',
            badgeColor: 'bg-purple-50 text-purple-800 border-purple-200',
            targetId: r.id
          });
        }
      });
    }

    if (!q) {
      // Senza testo mostra gli elementi più recenti (max 12) come accesso rapido
      return list.slice(0, 12);
    }

    return list;
  }, [
    query,
    clients,
    clientsById,
    accettazioni,
    preventivi,
    praticheFatturazione,
    prove,
    strumenti,
    reagenti,
    hasAccessTo
  ]);

  const filteredResults = useMemo(() => {
    const base = activeCategory === 'all' ? results : results.filter(r => r.category === activeCategory);
    return base.slice(0, 40);
  }, [results, activeCategory]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, activeCategory]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => (filteredResults.length > 0 ? (prev + 1) % filteredResults.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev =>
          filteredResults.length > 0 ? (prev - 1 + filteredResults.length) % filteredResults.length : 0
        );
      } else if (e.key === 'Enter' && filteredResults[selectedIndex]) {
        e.preventDefault();
        onSelectResult(filteredResults[selectedIndex]);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, filteredResults, selectedIndex, onSelectResult, onClose]);

  if (!isOpen) return null;

  const categoryCounts = results.reduce<Record<string, number>>((acc, item) => {
    acc[item.category] = (acc[item.category] || 0) + 1;
    return acc;
  }, {});

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-start justify-center pt-12 sm:pt-20 px-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[78vh] text-left"
        onClick={e => e.stopPropagation()}
      >
        {/* Barra di ricerca principale */}
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center gap-3 bg-white">
          <Search className="h-5 w-5 text-indigo-600 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Cerca campione (ACC-...), preventivo (PREV-...), cliente, P.IVA, fattura, prova o strumento..."
            className="flex-1 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              title="Pulisci ricerca"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <kbd className="hidden sm:inline-block px-2 py-0.5 text-[10px] font-mono font-bold text-slate-500 bg-slate-100 border border-slate-200 rounded-md">
            ESC
          </kbd>
        </div>

        {/* Filtri rapidi per categoria */}
        <div className="px-4 py-2 bg-slate-50 border-b border-slate-150 flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold transition shrink-0 cursor-pointer ${
              activeCategory === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            Tutti ({results.length})
          </button>
          {(Object.keys(CATEGORY_META) as GlobalSearchResult['category'][]).map(cat => {
            const count = categoryCounts[cat] || 0;
            if (count === 0) return null;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition shrink-0 cursor-pointer ${
                  activeCategory === cat
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {CATEGORY_META[cat].label} ({count})
              </button>
            );
          })}
        </div>

        {/* Lista risultati */}
        <div className="overflow-y-auto flex-1 divide-y divide-slate-100">
          {filteredResults.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-1.5">
              <p className="text-sm font-bold text-slate-700">Nessun risultato trovato per &ldquo;{query}&rdquo;</p>
              <p className="text-xs text-slate-400">
                Prova a cercare con un codice campione, numero preventivo, ragione sociale, P.IVA o metodo analitico.
              </p>
            </div>
          ) : (
            filteredResults.map((item, idx) => {
              const meta = CATEGORY_META[item.category];
              const Icon = meta.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    onSelectResult(item);
                    onClose();
                  }}
                  className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                    isSelected ? 'bg-indigo-50/80' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`p-2 rounded-xl border shrink-0 ${meta.color}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-slate-900 truncate">{item.title}</span>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                          {meta.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{item.subtitle}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.badge && (
                      <span
                        className={`px-2 py-0.5 rounded-md text-[9.5px] font-bold border ${
                          item.badgeColor || 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    <ArrowRight className={`h-3.5 w-3.5 ${isSelected ? 'text-indigo-600' : 'text-slate-300'}`} />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer scorciatoie tastiera */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[10.5px] text-slate-500">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded font-mono text-[9.5px]">↑↓</kbd>
              Naviga
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded font-mono text-[9.5px] inline-flex items-center">
                <CornerDownLeft className="h-2.5 w-2.5" />
              </kbd>
              Apri scheda
            </span>
          </div>
          <span className="font-mono font-bold text-slate-400">Ricerca Globale LUPO 2.0</span>
        </div>
      </div>
    </div>
  );
}
