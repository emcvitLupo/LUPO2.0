import React, { useState, useEffect } from 'react';
import { Prova, LimiteRiferimento, TipoMetodoCalcolo } from '../types';
import { Plus, Search, HelpCircle, Tag, Layers, Trash2, Pencil, ChevronDown, TrendingUp, Info, Check, X, Edit, Calculator, BookOpen, Sparkles, FlaskConical } from 'lucide-react';
import { AcidiGrassiStandardEditor, StandardItemData } from './AcidiGrassiStandardEditor';

import { Download, CheckCircle, AlertCircle, Settings } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { FORMULA_PRESETS, extractVariablesFromFormula } from '../utils/mathLims';
import { getOperatorQualificationLabel } from '../utils/operatorSanitizer';
import {
  analyzeExactDuplicateProve,
  getProvaExactSignature,
  DeduplicateProveResult
} from '../utils/proveDeduplicator';

interface ProveSectionProps {
  operators?: any[];
  prove: Prova[];
  onAddProva: (newProva: Prova) => void;
  onDeleteProva: (id: string) => void;
  onUpdateProva: (updatedProva: Prova) => void;
  onDeduplicateProve?: () => Promise<DeduplicateProveResult>;
  selectedProvaId?: string | null;
  onClearSelectedProvaId?: () => void;
  currentUser?: any;
  userRole?: 'admin' | 'utente' | null;
  onGoToPacchetti?: (fromContextLabel?: string) => void;
}

export function calculateLinearRegression(punti: Array<{ concentrazione: number; incertezza: number }>) {
  if (punti.length < 2) return null;

  // Regressione lineare sui quadrati: X = xi^2 (concentrazione^2), Y = u^2(xi) (incertezza^2)
  const n = punti.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  let sumYY = 0;

  for (const pt of punti) {
    const xSq = pt.concentrazione * pt.concentrazione;
    const ySq = pt.incertezza * pt.incertezza;
    sumX += xSq;
    sumY += ySq;
    sumXY += xSq * ySq;
    sumXX += xSq * xSq;
    sumYY += ySq * ySq;
  }

  const denominator = n * sumXX - sumX * sumX;
  if (denominator === 0) {
    return null;
  }

  const m = (n * sumXY - sumX * sumY) / denominator;
  const q = (sumY - m * sumX) / n;

  // Calcolo R^2
  const meanY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;

  for (const pt of punti) {
    const xSq = pt.concentrazione * pt.concentrazione;
    const ySq = pt.incertezza * pt.incertezza;
    const yEst = m * xSq + q;
    ssTot += Math.pow(ySq - meanY, 2);
    ssRes += Math.pow(ySq - yEst, 2);
  }

  const r2 = ssTot === 0 ? 1 : 1 - (ssRes / ssTot);

  return { m, q, r2 };
}

export function calculateLinearRegressionRipetibilita(punti: Array<{ concentrazione: number; ripetibilita: number }>) {
  if (punti.length < 2) return null;

  const n = punti.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  let sumYY = 0;

  for (const pt of punti) {
    sumX += pt.concentrazione;
    sumY += pt.ripetibilita;
    sumXY += pt.concentrazione * pt.ripetibilita;
    sumXX += pt.concentrazione * pt.concentrazione;
    sumYY += pt.ripetibilita * pt.ripetibilita;
  }

  const denominator = n * sumXX - sumX * sumX;
  if (denominator === 0) {
    return null;
  }

  const m = (n * sumXY - sumX * sumY) / denominator;
  const q = (sumY - m * sumX) / n;

  // Calcolo R^2
  const meanY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;

  for (const pt of punti) {
    const yEst = m * pt.concentrazione + q;
    ssTot += Math.pow(pt.ripetibilita - meanY, 2);
    ssRes += Math.pow(pt.ripetibilita - yEst, 2);
  }

  const r2 = ssTot === 0 ? 1 : 1 - (ssRes / ssTot);

  return { m, q, r2 };
}

interface NormaComboboxProps {
  value: string;
  onChange: (val: string) => void;
  options: string[];
  onSaveNew: (norma: string) => void;
  onUpdate: (oldNorma: string, newNorma: string) => void;
  onDelete: (norma: string) => void;
  placeholder?: string;
  compact?: boolean;
}

function NormaCombobox({
  value,
  onChange,
  options,
  onSaveNew,
  onUpdate,
  onDelete,
  placeholder = "es. Reg. UE 2023/915",
  compact = false,
}: NormaComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [deletingItem, setDeletingItem] = useState<string | null>(null);
  const [newItemInput, setNewItemInput] = useState('');
  const containerRef = React.useRef<HTMLDivElement>(null);

  // Chiude il menu a discesa quando si fa clic all'esterno
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setEditingItem(null);
        setDeletingItem(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredOptions = options.filter(opt =>
    opt.toLowerCase().includes((value || '').toLowerCase())
  );

  const isExactMatch = options.some(
    opt => opt.toLowerCase() === (value || '').trim().toLowerCase()
  );

  const handleStartEdit = (opt: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeletingItem(null);
    setEditingItem(opt);
    setEditingValue(opt);
  };

  const handleSaveEdit = (oldOpt: string, e?: React.MouseEvent | React.FormEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (editingValue.trim() && editingValue.trim() !== oldOpt) {
      onUpdate(oldOpt, editingValue.trim());
      if (value === oldOpt) {
        onChange(editingValue.trim());
      }
    }
    setEditingItem(null);
  };

  const handleStartDelete = (opt: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingItem(null);
    setDeletingItem(opt);
  };

  const handleConfirmDelete = (opt: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onDelete(opt);
    setDeletingItem(null);
  };

  const handleCancelDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDeletingItem(null);
  };

  const handleQuickAdd = (e?: React.FormEvent | React.MouseEvent | React.KeyboardEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (newItemInput.trim()) {
      const clean = newItemInput.trim();
      onSaveNew(clean);
      onChange(clean);
      setNewItemInput('');
      setIsOpen(false);
    }
  };

  const handleSaveCurrentValue = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (value.trim() && !isExactMatch) {
      const clean = value.trim();
      onSaveNew(clean);
      onChange(clean);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Input Unico con pulsanti integrati */}
      <div className="relative flex items-center">
        <input
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          placeholder={placeholder}
          className={`w-full ${
            compact ? 'px-2 py-1 text-xs' : 'px-2.5 py-1.5 text-xs'
          } pr-14 border border-slate-300 bg-white rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-800 transition shadow-2xs`}
        />

        <div className="absolute right-1 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="p-1 text-slate-400 hover:text-slate-600 rounded hover:bg-slate-100 transition cursor-pointer"
              title="Cancella campo"
            >
              <X className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className="p-1 text-slate-500 hover:text-emerald-700 rounded hover:bg-slate-100 transition cursor-pointer"
            title="Apri elenco normative"
          >
            <ChevronDown className={`h-3.5 w-3.5 transform transition-transform duration-150 ${isOpen ? 'rotate-180 text-emerald-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Menu a Discesa Unico e Interattivo */}
      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-72 flex flex-col animate-in fade-in zoom-in-95 duration-100">
          {/* Intestazione archivio */}
          <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[10px] text-slate-500 font-bold uppercase tracking-wider">
            <span>Archivio Normative ({options.length})</span>
            {value && !isExactMatch && (
              <span className="text-emerald-700 normal-case font-bold">Nuova voce non salvata</span>
            )}
          </div>

          {/* Salvataggio Rapido del Testo Digitato */}
          {value.trim() && !isExactMatch && (
            <div className="p-1.5 bg-emerald-50/80 border-b border-emerald-200">
              <button
                type="button"
                onClick={handleSaveCurrentValue}
                className="w-full px-2 py-1 text-[11px] font-bold text-emerald-800 bg-emerald-100/90 hover:bg-emerald-200 rounded-lg flex items-center justify-between transition cursor-pointer"
              >
                <span className="truncate flex items-center gap-1">
                  <Plus className="h-3.5 w-3.5 shrink-0" /> Salva &ldquo;{value.trim()}&rdquo; nell&apos;archivio
                </span>
                <span className="text-[9px] uppercase tracking-wider bg-emerald-700 text-white px-1.5 py-0.5 rounded font-black shrink-0">Salva</span>
              </button>
            </div>
          )}

          {/* Elenco Scrollabile con Modifica ed Eliminazione Inline */}
          <div className="overflow-y-auto flex-1 divide-y divide-slate-100">
            {filteredOptions.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-400 italic">
                Nessuna voce trovata con &ldquo;{value}&rdquo;
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.toLowerCase() === (value || '').trim().toLowerCase();
                const isEditing = editingItem === opt;
                const isDeleting = deletingItem === opt;

                if (isDeleting) {
                  return (
                    <div key={opt} className="p-2 bg-red-50 text-red-900 flex items-center justify-between gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <div className="text-xs font-semibold truncate flex items-center gap-1">
                        <Trash2 className="h-3.5 w-3.5 text-red-600 shrink-0" />
                        <span>Eliminare <strong className="text-red-700">&ldquo;{opt}&rdquo;</strong>?</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => handleConfirmDelete(opt, e)}
                          className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[11px] font-bold transition cursor-pointer shadow-xs"
                        >
                          Elimina
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelDelete}
                          className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded text-[11px] font-medium transition cursor-pointer"
                        >
                          Annulla
                        </button>
                      </div>
                    </div>
                  );
                }

                if (isEditing) {
                  return (
                    <div key={opt} className="p-1.5 bg-amber-50/80 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="text"
                        value={editingValue}
                        onChange={(e) => setEditingValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveEdit(opt, e);
                          if (e.key === 'Escape') setEditingItem(null);
                        }}
                        className="flex-1 px-2 py-1 text-xs border border-amber-400 bg-white rounded font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={(e) => handleSaveEdit(opt, e)}
                        className="p-1 bg-emerald-600 text-white rounded hover:bg-emerald-700 transition cursor-pointer"
                        title="Conferma modifica voce"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingItem(null);
                        }}
                        className="p-1 bg-slate-200 text-slate-600 rounded hover:bg-slate-300 transition cursor-pointer"
                        title="Annulla"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={opt}
                    onClick={() => {
                      onChange(opt);
                      setIsOpen(false);
                    }}
                    className={`group px-2.5 py-1.5 flex items-center justify-between text-xs cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-emerald-50 text-emerald-900 font-bold'
                        : 'hover:bg-slate-50 text-slate-700 font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 flex-1 min-w-0 pr-2">
                      {isSelected && <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                      <span className="truncate">{opt}</span>
                    </div>

                    {/* Azioni rapide per voce: Modifica e Cancella */}
                    <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={(e) => handleStartEdit(opt, e)}
                        className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded transition cursor-pointer"
                        title="Modifica questa voce nell'archivio"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleStartDelete(opt, e)}
                        className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition cursor-pointer"
                        title="Elimina questa voce dall'archivio"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Inserimento Rapido Nuova Voce */}
          <div className="p-2 bg-slate-50 border-t border-slate-200" onClick={(e) => e.stopPropagation()}>
            <div className="flex gap-1.5">
              <input
                type="text"
                placeholder="+ Inserisci nuova voce nell'archivio..."
                value={newItemInput}
                onChange={(e) => setNewItemInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    handleQuickAdd(e);
                  }
                }}
                className="flex-1 px-2 py-1 text-xs border border-slate-200 bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium text-slate-800"
              />
              <button
                type="button"
                onClick={handleQuickAdd}
                disabled={!newItemInput.trim()}
                className="px-2.5 py-1 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-lg transition cursor-pointer flex items-center gap-1 shrink-0"
              >
                <Plus className="h-3 w-3" /> Salva
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface UnitaComboboxProps {
  value: string;
  onChange: (val: string) => void;
  options: string[];
  onSaveNew: (unita: string) => void;
  onUpdate: (oldUnita: string, newUnita: string) => void;
  onDelete: (unita: string) => void;
  placeholder?: string;
  compact?: boolean;
}

function UnitaCombobox({
  value,
  onChange,
  options,
  onSaveNew,
  onUpdate,
  onDelete,
  placeholder = "es. mg/kg",
  compact = false,
}: UnitaComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [deletingItem, setDeletingItem] = useState<string | null>(null);
  const [newItemInput, setNewItemInput] = useState('');
  const containerRef = React.useRef<HTMLDivElement>(null);

  // Chiude il menu a discesa quando si fa clic all'esterno
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setEditingItem(null);
        setDeletingItem(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredOptions = options.filter(opt =>
    opt.toLowerCase().includes((value || '').toLowerCase())
  );

  const isExactMatch = options.some(
    opt => opt.toLowerCase() === (value || '').trim().toLowerCase()
  );

  const handleStartEdit = (opt: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeletingItem(null);
    setEditingItem(opt);
    setEditingValue(opt);
  };

  const handleSaveEdit = (oldOpt: string, e?: React.MouseEvent | React.FormEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (editingValue.trim() && editingValue.trim() !== oldOpt) {
      onUpdate(oldOpt, editingValue.trim());
      if (value === oldOpt) {
        onChange(editingValue.trim());
      }
    }
    setEditingItem(null);
  };

  const handleStartDelete = (opt: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingItem(null);
    setDeletingItem(opt);
  };

  const handleConfirmDelete = (opt: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onDelete(opt);
    setDeletingItem(null);
  };

  const handleCancelDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDeletingItem(null);
  };

  const handleQuickAdd = (e?: React.FormEvent | React.MouseEvent | React.KeyboardEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (newItemInput.trim()) {
      const clean = newItemInput.trim();
      onSaveNew(clean);
      onChange(clean);
      setNewItemInput('');
      setIsOpen(false);
    }
  };

  const handleSaveCurrentValue = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (value.trim() && !isExactMatch) {
      const clean = value.trim();
      onSaveNew(clean);
      onChange(clean);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Input Unico con pulsanti integrati */}
      <div className="relative flex items-center">
        <input
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          placeholder={placeholder}
          className={`w-full ${
            compact ? 'px-2 py-1 text-xs' : 'px-2.5 py-1.5 text-xs'
          } pr-14 border border-slate-300 bg-white rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-800 transition shadow-2xs`}
        />

        <div className="absolute right-1 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="p-1 text-slate-400 hover:text-slate-600 rounded hover:bg-slate-100 transition cursor-pointer"
              title="Cancella campo"
            >
              <X className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className="p-1 text-slate-500 hover:text-emerald-700 rounded hover:bg-slate-100 transition cursor-pointer"
            title="Apri elenco unità di misura"
          >
            <ChevronDown className={`h-3.5 w-3.5 transform transition-transform duration-150 ${isOpen ? 'rotate-180 text-emerald-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Menu a Discesa Unico e Interattivo */}
      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-72 flex flex-col animate-in fade-in zoom-in-95 duration-100">
          {/* Intestazione archivio */}
          <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[10px] text-slate-500 font-bold uppercase tracking-wider">
            <span>Archivio Unità di Misura ({options.length})</span>
            {value && !isExactMatch && (
              <span className="text-emerald-700 normal-case font-bold">Nuova unità</span>
            )}
          </div>

          {/* Salvataggio Rapido del Testo Digitato */}
          {value.trim() && !isExactMatch && (
            <div className="p-1.5 bg-emerald-50/80 border-b border-emerald-200">
              <button
                type="button"
                onClick={handleSaveCurrentValue}
                className="w-full px-2 py-1 text-[11px] font-bold text-emerald-800 bg-emerald-100/90 hover:bg-emerald-200 rounded-lg flex items-center justify-between transition cursor-pointer"
              >
                <span className="truncate flex items-center gap-1">
                  <Plus className="h-3.5 w-3.5 shrink-0" /> Salva &ldquo;{value.trim()}&rdquo; nell&apos;archivio unità
                </span>
                <span className="text-[9px] uppercase tracking-wider bg-emerald-700 text-white px-1.5 py-0.5 rounded font-black shrink-0">Salva</span>
              </button>
            </div>
          )}

          {/* Elenco Scrollabile con Modifica ed Eliminazione Inline */}
          <div className="overflow-y-auto flex-1 divide-y divide-slate-100">
            {filteredOptions.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-400 italic">
                Nessuna unità trovata con &ldquo;{value}&rdquo;
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.toLowerCase() === (value || '').trim().toLowerCase();
                const isEditing = editingItem === opt;
                const isDeleting = deletingItem === opt;

                if (isDeleting) {
                  return (
                    <div key={opt} className="p-2 bg-red-50 text-red-900 flex items-center justify-between gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <div className="text-xs font-semibold truncate flex items-center gap-1">
                        <Trash2 className="h-3.5 w-3.5 text-red-600 shrink-0" />
                        <span>Eliminare unità <strong className="text-red-700">&ldquo;{opt}&rdquo;</strong>?</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => handleConfirmDelete(opt, e)}
                          className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[11px] font-bold transition cursor-pointer shadow-xs"
                        >
                          Elimina
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelDelete}
                          className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded text-[11px] font-medium transition cursor-pointer"
                        >
                          Annulla
                        </button>
                      </div>
                    </div>
                  );
                }

                if (isEditing) {
                  return (
                    <div key={opt} className="p-1.5 bg-amber-50/80 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="text"
                        value={editingValue}
                        onChange={(e) => setEditingValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveEdit(opt, e);
                          if (e.key === 'Escape') setEditingItem(null);
                        }}
                        className="flex-1 px-2 py-1 text-xs border border-amber-400 bg-white rounded font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={(e) => handleSaveEdit(opt, e)}
                        className="p-1 bg-emerald-600 text-white rounded hover:bg-emerald-700 transition cursor-pointer"
                        title="Conferma modifica unità"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingItem(null);
                        }}
                        className="p-1 bg-slate-200 text-slate-600 rounded hover:bg-slate-300 transition cursor-pointer"
                        title="Annulla"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={opt}
                    onClick={() => {
                      onChange(opt);
                      setIsOpen(false);
                    }}
                    className={`group px-2.5 py-1.5 flex items-center justify-between text-xs cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-emerald-50 text-emerald-900 font-bold'
                        : 'hover:bg-slate-50 text-slate-700 font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 flex-1 min-w-0 pr-2">
                      {isSelected && <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                      <span className="truncate font-mono">{opt}</span>
                    </div>

                    {/* Azioni rapide per voce: Modifica e Cancella */}
                    <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={(e) => handleStartEdit(opt, e)}
                        className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded transition cursor-pointer"
                        title="Modifica questa unità nell'archivio"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleStartDelete(opt, e)}
                        className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition cursor-pointer"
                        title="Elimina questa unità dall'archivio"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Inserimento Rapido Nuova Voce */}
          <div className="p-2 bg-slate-50 border-t border-slate-200" onClick={(e) => e.stopPropagation()}>
            <div className="flex gap-1.5">
              <input
                type="text"
                placeholder="+ Inserisci nuova unità nell'archivio..."
                value={newItemInput}
                onChange={(e) => setNewItemInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    handleQuickAdd(e);
                  }
                }}
                className="flex-1 px-2 py-1 text-xs border border-slate-200 bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium text-slate-800"
              />
              <button
                type="button"
                onClick={handleQuickAdd}
                disabled={!newItemInput.trim()}
                className="px-2.5 py-1 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-lg transition cursor-pointer flex items-center gap-1 shrink-0"
              >
                <Plus className="h-3 w-3" /> Salva
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ProveSection({
  operators = [],
  prove,
  onAddProva,
  onDeleteProva,
  onUpdateProva,
  onDeduplicateProve,
  selectedProvaId,
  onClearSelectedProvaId,
  currentUser = null,
  userRole = null,
  onGoToPacchetti
}: ProveSectionProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Tutte');

  useEffect(() => {
    if (selectedProvaId) {
      const match = prove.find(p => p.id === selectedProvaId);
      if (match) {
        setSelectedCategory('Tutte');
        setSearchTerm('');
        setShowAddForm(false);
        setTimeout(() => {
          const el = document.getElementById(`prova-${selectedProvaId}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('ring-4', 'ring-purple-500', 'ring-offset-2', 'scale-[1.01]');
            setTimeout(() => {
              el.classList.remove('ring-4', 'ring-purple-500', 'ring-offset-2', 'scale-[1.01]');
            }, 5000);
          }
        }, 350);
      }
      onClearSelectedProvaId?.();
    }
  }, [selectedProvaId, prove, onClearSelectedProvaId]);


  // Import states
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [importCategory, setImportCategory] = useState<string>('Generale');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccessCount, setImportSuccessCount] = useState(0);
  const [importSkippedCount, setImportSkippedCount] = useState(0);

  // Verifica e bonifica prove duplicate (stesso Nome + stesso Metodo + stessa Categoria)
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const [isDeduplicating, setIsDeduplicating] = useState(false);
  const [dedupFeedback, setDedupFeedback] = useState<string | null>(null);
  const duplicateAnalysis = React.useMemo(() => analyzeExactDuplicateProve(prove), [prove]);

  const handleRunDeduplicateProve = async () => {
    if (!onDeduplicateProve || isDeduplicating) return;
    setIsDeduplicating(true);
    setDedupFeedback(null);
    try {
      const res = await onDeduplicateProve();
      if (res.removedCount === 0) {
        setDedupFeedback('Nessuna prova duplicata da rimuovere.');
      } else {
        setDedupFeedback(
          `Bonifica completata: rimossi ${res.removedCount} duplicati in ${res.groupsCount} ${res.groupsCount === 1 ? 'gruppo' : 'gruppi'} ` +
          `(aggiornati ${res.remappedPacchettiCount} pacchetti, ${res.remappedPreventiviCount} preventivi, ${res.remappedAccettazioniCount} accettazioni).`
        );
      }
    } finally {
      setIsDeduplicating(false);
    }
  };

  const handleImportProve = async () => {
    setImportError(null);
    setImportSuccessCount(0);
    setImportSkippedCount(0);
    
    if (!importText.trim()) {
      setImportError('Incolla i dati dal foglio Excel.');
      return;
    }

    // Parsing tab-separated values (Google Sheets copy-paste)
    const lines = importText.split('\n').map(l => l.trim()).filter(l => l);
    if (lines.length < 2) {
      setImportError('Dati insufficienti o formato non valido. Includi le intestazioni e almeno una riga di dati.');
      return;
    }
    
    // Ignoriamo le intestazioni (prima riga)
    const dataLines = lines.slice(1);
    const parsedProve: Prova[] = [];
    const defaultImportCat = (importCategory || '').trim() || 'Generale';
    
    for (let i = 0; i < dataLines.length; i++) {
      const line = dataLines[i];
      const parts = line.split('\t').map(p => p.trim());
      
      let columns = parts;
      if (columns.length < 3 && line.includes(';')) {
          columns = line.split(';').map(p => p.trim());
      } else if (columns.length < 3 && line.includes(',')) {
          columns = line.split(',').map(p => p.trim());
      }
      
      // Structure: nome prova analitica | metodo analitico | standard | [categoria opzionale]
      const nomeProva = columns[0] || '';
      const metodoAnalitico = columns[1] || '';
      const standard = columns[2] || '';
      const rowCategory = (columns[3] || '').trim() || defaultImportCat;
      
      if (!nomeProva) continue;

      const newProva: Prova = {
        id: `p_${Date.now()}_${i}_${Math.floor(Math.random() * 10000)}`,
        nome: nomeProva,
        categoriaMerceologica: rowCategory,
        metodoAnalitico: metodoAnalitico,
        prezzoListino: 0,
        tempoEsecuzioneGiorni: 1,
        descrizione: standard ? `Standard/Norma: ${standard}` : undefined,
        accreditataAccredia: false,
        puntiIncertezza: [],
        puntiRipetibilita: [],
        limiteQuantificazione: undefined,
        unitaMisura: undefined,
        limitiRiferimento: [],
        formulaCalcolo: undefined,
        tecnicoEsecutore: undefined,
        variabiliCalcolo: []
      };
      
      parsedProve.push(newProva);
    }
    
    if (parsedProve.length === 0) {
      setImportError('Nessuna prova valida trovata nei dati incollati.');
      return;
    }
    
    try {
      // Controllo anti-duplicato su (Nome + Metodo + Categoria) sia rispetto all'archivio che dentro lo stesso foglio incollato
      const seenSignatures = new Set(prove.map((p) => getProvaExactSignature(p)));
      let success = 0;
      let skipped = 0;

      for (const prova of parsedProve) {
        const sig = getProvaExactSignature(prova);
        if (seenSignatures.has(sig)) {
          skipped++;
          continue;
        }
        seenSignatures.add(sig);
        onAddProva(prova);
        success++;
      }

      setImportSkippedCount(skipped);
      if (success > 0) {
        setImportSuccessCount(success);
      } else {
        setImportError(
          `Nessuna nuova prova importata: tutte le ${skipped} righe risultano già presenti nella stessa categoria con lo stesso metodo.`
        );
      }
    } catch (err: any) {
       setImportError('Errore durante l\'importazione delle prove.');
       console.error(err);
    }
  };

  
  const [showManageCategories, setShowManageCategories] = useState(false);
  const [manageCatEditId, setManageCatEditId] = useState<string | null>(null);
  const [manageCatEditValue, setManageCatEditValue] = useState('');

  const INITIAL_CATEGORIES = ["Oli e Grassi", "Vini ed Aceti", "Cereali e Farine", "Allergeni e Tracce", "Terreni e Acque rurale"];
  const [savedCategories, setSavedCategories] = useState<string[]>(() => {
    const saved = localStorage.getItem('lab_categorie_prove');
    if (saved) {
      try { return JSON.parse(saved); } catch(e) {}
    }
    return INITIAL_CATEGORIES;
  });

  const saveCategories = (newCats: string[]) => {
    setSavedCategories(newCats);
    localStorage.setItem('lab_categorie_prove', JSON.stringify(newCats));
  };

  const handleDeleteCategory = (cat: string) => {
    if (confirm(`Sei sicuro di voler eliminare la categoria "${cat}"? Le prove associate verranno spostate in "Altro".`)) {
      saveCategories(savedCategories.filter(c => c !== cat));
      prove.forEach(p => {
        if (p.categoriaMerceologica === cat) {
          onUpdateProva({ ...p, categoriaMerceologica: 'Altro' });
        }
      });
    }
  };

  const handleUpdateCategory = (oldCat: string, newCat: string) => {
    if (!newCat.trim() || oldCat === newCat) {
      setManageCatEditId(null);
      return;
    }
    const cleanNew = newCat.trim();
    const newSaved = savedCategories.map(c => c === oldCat ? cleanNew : c);
    if (!newSaved.includes(cleanNew)) newSaved.push(cleanNew);
    saveCategories(Array.from(new Set(newSaved)));
    
    prove.forEach(p => {
      if (p.categoriaMerceologica === oldCat) {
        onUpdateProva({ ...p, categoriaMerceologica: cleanNew });
      }
    });
    setManageCatEditId(null);
  };

  const [showManageUnita, setShowManageUnita] = useState(false);
  const [manageUnitaEditId, setManageUnitaEditId] = useState<string | null>(null);
  const [manageUnitaEditValue, setManageUnitaEditValue] = useState('');
  const [inputNuovaUnita, setInputNuovaUnita] = useState('');

  const INITIAL_UNITA = ["mg/kg", "% vol", "g/l", "mg/l", "meq O2/kg", "%", "g/100g", "ppm", "ppb", "pH", "Assente"];
  const [savedUnita, setSavedUnita] = useState<string[]>(() => {
    const saved = localStorage.getItem('lab_unita_misura_prove');
    if (saved) {
      try { return JSON.parse(saved); } catch(e) {}
    }
    return INITIAL_UNITA;
  });

  const saveUnita = (newUnita: string[]) => {
    setSavedUnita(newUnita);
    localStorage.setItem('lab_unita_misura_prove', JSON.stringify(newUnita));
  };

  const handleDeleteUnita = (unita: string) => {
    if (confirm(`Sei sicuro di voler eliminare l'unità di misura "${unita}"? Le prove associate non avranno più un'unità definita.`)) {
      saveUnita(savedUnita.filter(u => u !== unita));
      prove.forEach(p => {
        if (p.unitaMisura === unita) {
          onUpdateProva({ ...p, unitaMisura: undefined });
        }
      });
      if (unitaMisura === unita) {
        setUnitaMisura('');
      }
      if (inputLimUnita === unita) setInputLimUnita('');
      if (editLimUnita === unita) setEditLimUnita('');
    }
  };

  const handleSaveNewUnita = (nuovaUnita: string) => {
    const clean = nuovaUnita.trim();
    if (clean && !savedUnita.includes(clean)) {
      saveUnita([...savedUnita, clean]);
    }
  };

  const handleDeleteUnitaDirect = (unita: string) => {
    saveUnita(savedUnita.filter(u => u !== unita));
    prove.forEach(p => {
      if (p.unitaMisura === unita) {
        onUpdateProva({ ...p, unitaMisura: undefined });
      }
    });
    if (unitaMisura === unita) setUnitaMisura('');
    if (inputLimUnita === unita) setInputLimUnita('');
    if (editLimUnita === unita) setEditLimUnita('');
  };

  const handleUpdateUnitaDirect = (oldUnita: string, newUnita: string) => {
    if (!newUnita.trim() || oldUnita === newUnita) return;
    const cleanNew = newUnita.trim();
    const newSaved = savedUnita.map(u => u === oldUnita ? cleanNew : u);
    if (!newSaved.includes(cleanNew)) newSaved.push(cleanNew);
    saveUnita(Array.from(new Set(newSaved)));
    
    prove.forEach(p => {
      if (p.unitaMisura === oldUnita) {
        onUpdateProva({ ...p, unitaMisura: cleanNew });
      }
    });
    if (unitaMisura === oldUnita) setUnitaMisura(cleanNew);
    if (inputLimUnita === oldUnita) setInputLimUnita(cleanNew);
    if (editLimUnita === oldUnita) setEditLimUnita(cleanNew);
  };

  const handleUpdateUnita = (oldUnita: string, newUnita: string) => {
    if (!newUnita.trim() || oldUnita === newUnita) {
      setManageUnitaEditId(null);
      return;
    }
    handleUpdateUnitaDirect(oldUnita, newUnita);
    setManageUnitaEditId(null);
  };

  const handleAddNuovaUnitaModal = () => {
    if (!inputNuovaUnita.trim()) return;
    const clean = inputNuovaUnita.trim();
    if (!savedUnita.includes(clean)) {
      saveUnita([...savedUnita, clean]);
    }
    setInputNuovaUnita('');
  };

  // Gestione Normative e Riferimenti Legislativi per Limiti di Riferimento
  const [showManageNorme, setShowManageNorme] = useState(false);
  const [manageNormaEditId, setManageNormaEditId] = useState<string | null>(null);
  const [manageNormaEditValue, setManageNormaEditValue] = useState('');
  const [inputNuovaNorma, setInputNuovaNorma] = useState('');

  const INITIAL_NORMATIVE_RIFERIMENTO = [
    "Reg. UE 2023/915",
    "Reg. CE 396/2005",
    "Reg. CE 2073/2005",
    "Reg. CE 853/2004",
    "Reg. CE 1881/2006",
    "Reg. CEE 2568/91",
    "Reg. UE 2019/1793",
    "D.Lgs. 18/2023",
    "D.Lgs. 31/2001",
    "D.Lgs. 152/2006",
    "D.M. 28/12/2012",
    "D.M. 174/2004",
    "UNI EN ISO 17025",
    "UNI EN ISO 6579-1",
    "UNI EN ISO 11290-1",
    "UNI EN ISO 4833-1",
    "UNI ISO 21528-2",
    "Farmacopea Ufficiale (FU)",
    "Capitolato Cliente",
    "Valore Guida di Laboratorio"
  ];

  const [savedNorme, setSavedNorme] = useState<string[]>(() => {
    const saved = localStorage.getItem('lab_normative_riferimento_prove');
    if (saved) {
      try { return JSON.parse(saved); } catch(e) {}
    }
    return INITIAL_NORMATIVE_RIFERIMENTO;
  });

  const saveNorme = (newNorme: string[]) => {
    setSavedNorme(newNorme);
    localStorage.setItem('lab_normative_riferimento_prove', JSON.stringify(newNorme));
  };

  const handleSaveNewNorma = (norma: string) => {
    if (!norma.trim()) return;
    const clean = norma.trim();
    if (!savedNorme.includes(clean)) {
      saveNorme([...savedNorme, clean]);
    }
  };

  const handleDeleteNorma = (norma: string) => {
    saveNorme(savedNorme.filter(n => n !== norma));
    if (inputLimNorma === norma) setInputLimNorma('');
    if (editLimNorma === norma) setEditLimNorma('');
  };

  const handleUpdateNorma = (oldNorma: string, newNorma: string) => {
    if (!newNorma.trim() || oldNorma === newNorma) {
      setManageNormaEditId(null);
      return;
    }
    const cleanNew = newNorma.trim();
    const newSaved = savedNorme.map(n => n === oldNorma ? cleanNew : n);
    if (!newSaved.includes(cleanNew)) newSaved.push(cleanNew);
    saveNorme(Array.from(new Set(newSaved)));
    
    setLimitiRiferimento(prev => prev.map(l => l.norma === oldNorma ? { ...l, norma: cleanNew } : l));
    if (inputLimNorma === oldNorma) setInputLimNorma(cleanNew);
    if (editLimNorma === oldNorma) setEditLimNorma(cleanNew);
    setManageNormaEditId(null);
  };

  const handleAddNuovaNormaModal = () => {
    if (!inputNuovaNorma.trim()) return;
    const clean = inputNuovaNorma.trim();
    if (!savedNorme.includes(clean)) {
      saveNorme([...savedNorme, clean]);
    }
    setInputNuovaNorma('');
  };

  const [showAddForm, setShowAddForm] = useState(false);
  const [provaDeletingId, setProvaDeletingId] = useState<string | null>(null);
  const [editingProva, setEditingProva] = useState<Prova | null>(null);
  const [standardAcidiGrassiModalProva, setStandardAcidiGrassiModalProva] = useState<Prova | null>(null);
  const [standardAcidiGrassi, setStandardAcidiGrassi] = useState<StandardItemData[]>([]);

  // Stati per espandere/collassare le aree del form
  const [incertezzaExpanded, setIncertezzaExpanded] = useState(false);
  const [ripetibilitaExpanded, setRipetibilitaExpanded] = useState(false);
  const [limitiExpanded, setLimitiExpanded] = useState(false);
  const [formulaExpanded, setFormulaExpanded] = useState(false);

  // Form states per nuova/modificata prova
  const [nome, setNome] = useState('');
  const [categoria, setCategoria] = useState('Oli e Grassi');
  const [customCategoria, setCustomCategoria] = useState('');
  const [metodo, setMetodo] = useState('');
  const [prezzo, setPrezzo] = useState('');
  const [tempo, setTempo] = useState('');
  const [descrizione, setDescrizione] = useState('');
  const [accreditataAccredia, setAccreditataAccredia] = useState<boolean>(false);
  const [limiteQuantificazione, setLimiteQuantificazione] = useState('');
  const [unitaMisura, setUnitaMisura] = useState('');
  const [customUnita, setCustomUnita] = useState('');
  const [eseguitaAllEsterno, setEseguitaAllEsterno] = useState<boolean>(false);
  const [laboratorioEsternoNome, setLaboratorioEsternoNome] = useState('');
  const [costoEsterno, setCostoEsterno] = useState('');

  // Stati per la relazione concentrazione / incertezza (Richiesta Utente)
  const [puntiIncertezza, setPuntiIncertezza] = useState<Array<{ concentrazione: number; incertezza: number }>>([]);
  const [inputConc, setInputConc] = useState('');
  const [inputInc, setInputInc] = useState('');
  const [editingPuntoIdx, setEditingPuntoIdx] = useState<number | null>(null);
  const [editPuntoConc, setEditPuntoConc] = useState('');
  const [editPuntoInc, setEditPuntoInc] = useState('');

  // Stati per la relazione concentrazione / ripetibilità (Richiesta Utente)
  const [puntiRipetibilita, setPuntiRipetibilita] = useState<Array<{ concentrazione: number; ripetibilita: number }>>([]);
  const [inputRipConc, setInputRipConc] = useState('');
  const [inputRipVal, setInputRipVal] = useState('');
  const [editingPuntoRipIdx, setEditingPuntoRipIdx] = useState<number | null>(null);
  const [editPuntoRipConc, setEditPuntoRipConc] = useState('');
  const [editPuntoRipVal, setEditPuntoRipVal] = useState('');

  // Stati per la gestione dei limiti di riferimento
  const [limitiRiferimento, setLimitiRiferimento] = useState<LimiteRiferimento[]>([]);
  const [inputLimValore, setInputLimValore] = useState('');
  const [inputLimUnita, setInputLimUnita] = useState('');
  const [inputLimNorma, setInputLimNorma] = useState('');
  const [inputLimNote, setInputLimNote] = useState('');

  // Inline editor per i singoli limiti di riferimento
  const [editingLimiteId, setEditingLimiteId] = useState<string | null>(null);
  const [editLimValore, setEditLimValore] = useState('');
  const [editLimUnita, setEditLimUnita] = useState('');
  const [editLimNorma, setEditLimNorma] = useState('');
  const [editLimNote, setEditLimNote] = useState('');

  // Stati per formula di calcolo e variabili
  const [tecnicoEsecutore, setTecnicoEsecutore] = useState('');
  const [tipoMetodoCalcolo, setTipoMetodoCalcolo] = useState<TipoMetodoCalcolo>('nessuno');
  const [formulaCalcolo, setFormulaCalcolo] = useState('');
  const [variabiliCalcolo, setVariabiliCalcolo] = useState<Array<{ simbolo: string; descrizione: string }>>([]);
  const [inputVarSimbolo, setInputVarSimbolo] = useState('');
  const [inputVarDescrizione, setInputVarDescrizione] = useState('');
  const [reportSaturi, setReportSaturi] = useState<boolean>(true);
  const [reportMonoinsaturi, setReportMonoinsaturi] = useState<boolean>(true);
  const [reportPolinsaturi, setReportPolinsaturi] = useState<boolean>(true);

  // Opzioni configurabili per Metodo Microbiologia - Diluizioni Decimali (ISO 7218 + Funzione G²)
  const [microVolumeInoculoMl, setMicroVolumeInoculoMl] = useState<string>('1');
  const [microLimiteMinColonie, setMicroLimiteMinColonie] = useState<string>('10');
  const [microLimiteMaxColonie, setMicroLimiteMaxColonie] = useState<string>('300');
  const [microLivelloConfidenzaG, setMicroLivelloConfidenzaG] = useState<'95%' | '99%'>('95%');
  const [microFormatoNotazione, setMicroFormatoNotazione] = useState<'scientifica' | 'intero'>('scientifica');

  const handleSelectTipoMetodo = (tipo: TipoMetodoCalcolo) => {
    setTipoMetodoCalcolo(tipo);
    if (tipo === 'microbiologia_diluizioni') {
      setFormulaCalcolo('N = ΣC / [V · (n1 + 0,1 · n2) · d1] (ISO 7218 + Test G²)');
      setVariabiliCalcolo([
        { simbolo: 'ΣC', descrizione: 'Somma colonie contate sulle piastre ritenute' },
        { simbolo: 'V', descrizione: 'Volume inoculo per piastra (mL)' },
        { simbolo: 'n1', descrizione: 'Numero piastre ritenute alla 1ª diluizione' },
        { simbolo: 'n2', descrizione: 'Numero piastre ritenute alla 2ª diluizione' },
        { simbolo: 'd1', descrizione: 'Fattore della 1ª diluizione ritenuta (es. 10⁻¹)' },
        { simbolo: 'G²', descrizione: 'Funzione G² di proporzionalità tra diluizioni (2·Σ Oᵢ·ln(Oᵢ/Eᵢ))' }
      ]);
      if (!unitaMisura) {
        setUnitaMisura('UFC/g');
      }
      setFormulaExpanded(true);
    } else if (tipo === 'idrocarburi_totali') {
      setFormulaCalcolo('BF + CF + BDCM + DBCM (LOQ/2)');
      setVariabiliCalcolo([
        { simbolo: 'BF', descrizione: 'Bromoformio (µg/L)' },
        { simbolo: 'CF', descrizione: 'Cloroformio (µg/L)' },
        { simbolo: 'BDCM', descrizione: 'Bromodiclorometano (µg/L)' },
        { simbolo: 'DBCM', descrizione: 'Dibromoclorometano (µg/L)' }
      ]);
      setFormulaExpanded(true);
    } else if (tipo === 'acidi_grassi') {
      setFormulaCalcolo("FAME 37 (F'i = Fi/F_c16, Ai_corr = F'i*Ai, % = Ai_corr/Totale*100)");
      setVariabiliCalcolo([
        { simbolo: 'SFA', descrizione: 'Acidi Grassi Saturi (%)' },
        { simbolo: 'MUFA', descrizione: 'Acidi Grassi Monoinsaturi (%)' },
        { simbolo: 'PUFA', descrizione: 'Acidi Grassi Polinsaturi (%)' },
        { simbolo: 'A_CORR', descrizione: 'Somma Aree Corrette GC-FID' }
      ]);
      setFormulaExpanded(true);
    } else if (tipo === 'kjeldahl') {
      setFormulaCalcolo('((VC - VB) * N * 1.4007 * F) / P');
      setVariabiliCalcolo([
        { simbolo: 'VC', descrizione: 'Volume titolante per il campione (mL)' },
        { simbolo: 'VB', descrizione: 'Volume titolante per il bianco reagenti (mL)' },
        { simbolo: 'N', descrizione: 'Titolo effettivo titolante HCl o NaOH con ftalato KHP (N)' },
        { simbolo: 'F', descrizione: 'Fattore di conversione Kjeldahl (6.25 standard UE 1169/2011)' },
        { simbolo: 'P', descrizione: 'Peso dell\'aliquota di campione pesata (g)' }
      ]);
      setFormulaExpanded(true);
    } else if (tipo === 'personalizzato') {
      setFormulaExpanded(true);
      if (!formulaCalcolo) {
        setFormulaCalcolo('(V * 0.1 * 0.282 * 100) / P');
        setVariabiliCalcolo([
          { simbolo: 'V', descrizione: 'Volume titolante NaOH consumato (mL)' },
          { simbolo: 'P', descrizione: 'Peso del campione (g)' }
        ]);
      }
    } else if (tipo === 'nessuno') {
      setFormulaCalcolo('');
      setVariabiliCalcolo([]);
    }
  };

  const handleAutoExtractVariables = () => {
    if (!formulaCalcolo.trim()) {
      alert('Digita prima una formula aritmetica.');
      return;
    }
    const extracted = extractVariablesFromFormula(formulaCalcolo);
    if (extracted.length === 0) {
      alert('Nessuna variabile alfabetica trovata nella formula digitata.');
      return;
    }
    const updated = extracted.map(sym => {
      const existing = variabiliCalcolo.find(v => v.simbolo.toUpperCase() === sym.toUpperCase());
      return {
        simbolo: sym,
        descrizione: existing?.descrizione || `Valore parametro ${sym}`
      };
    });
    setVariabiliCalcolo(updated);
  };

  const handleAddVariabile = () => {
    if (!inputVarSimbolo.trim() || !inputVarDescrizione.trim()) return;
    const cleanSym = inputVarSimbolo.trim().toUpperCase();
    if (variabiliCalcolo.some(v => v.simbolo.toUpperCase() === cleanSym)) {
      alert(`La variabile ${cleanSym} è già presente.`);
      return;
    }
    setVariabiliCalcolo([...variabiliCalcolo, { simbolo: cleanSym, descrizione: inputVarDescrizione.trim() }]);
    setInputVarSimbolo('');
    setInputVarDescrizione('');
  };

  const handleRemoveVariabile = (idx: number) => {
    setVariabiliCalcolo(variabiliCalcolo.filter((_, i) => i !== idx));
  };

  const handleApplyPresetFormula = (presetIndex: string) => {
    if (presetIndex === '') return;
    const preset = FORMULA_PRESETS[parseInt(presetIndex)];
    if (!preset) return;
    setTipoMetodoCalcolo('personalizzato');
    setFormulaCalcolo(preset.formula);
    setVariabiliCalcolo(preset.variabili.map(v => ({ simbolo: v.simbolo, descrizione: v.descrizione })));
  };

  // Stati per la modifica ed eliminazione delle categorie
  const [editingCategoryName, setEditingCategoryName] = useState<string | null>(null);
  const [newCategoryNameInput, setNewCategoryNameInput] = useState<string>('');
  const [deletingCategoryName, setDeletingCategoryName] = useState<string | null>(null);

  const handleRenameConfirm = (oldName: string) => {
    const trimmed = newCategoryNameInput.trim();
    if (!trimmed || trimmed === oldName) {
      setEditingCategoryName(null);
      return;
    }

    prove.forEach(p => {
      if (p.categoriaMerceologica === oldName) {
        onUpdateProva({
          ...p,
          categoriaMerceologica: trimmed
        });
      }
    });

    if (selectedCategory === oldName) {
      setSelectedCategory(trimmed);
    }
    setEditingCategoryName(null);
  };

  const handleDeleteConfirm = (catName: string) => {
    prove.forEach(p => {
      if (p.categoriaMerceologica === catName) {
        onUpdateProva({
          ...p,
          categoriaMerceologica: 'Generale'
        });
      }
    });

    if (selectedCategory === catName) {
      setSelectedCategory('Tutte');
    }
    setDeletingCategoryName(null);
  };

  const handleAddPunto = () => {
    const conc = parseFloat(inputConc.replace(',', '.'));
    const inc = parseFloat(inputInc.replace(',', '.'));
    
    if (isNaN(conc) || isNaN(inc)) return;
    if (conc < 0 || inc < 0) return;

    // Aggiungi e ordina i punti per concentrazione crescente
    const nuoviPunti = [...puntiIncertezza, { concentrazione: conc, incertezza: inc }]
      .sort((a, b) => a.concentrazione - b.concentrazione);
      
    setPuntiIncertezza(nuoviPunti);
    setInputConc('');
    setInputInc('');
  };

  const handleRemovePunto = (idx: number) => {
    setPuntiIncertezza(puntiIncertezza.filter((_, i) => i !== idx));
    if (editingPuntoIdx === idx) setEditingPuntoIdx(null);
  };

  const handleStartEditPunto = (idx: number, p: { concentrazione: number; incertezza: number }) => {
    setEditingPuntoIdx(idx);
    setEditPuntoConc(p.concentrazione.toString());
    setEditPuntoInc(p.incertezza.toString());
  };

  const handleSavePunto = (idx: number) => {
    const conc = parseFloat(editPuntoConc.replace(',', '.'));
    const inc = parseFloat(editPuntoInc.replace(',', '.'));
    if (isNaN(conc) || isNaN(inc)) return;
    if (conc < 0 || inc < 0) return;

    const nuoviPunti = puntiIncertezza.map((p, i) => {
      if (i === idx) {
        return { concentrazione: conc, incertezza: inc };
      }
      return p;
    }).sort((a, b) => a.concentrazione - b.concentrazione);

    setPuntiIncertezza(nuoviPunti);
    setEditingPuntoIdx(null);
  };

  const handleAddPuntoRip = () => {
    const conc = parseFloat(inputRipConc.replace(',', '.'));
    const rip = parseFloat(inputRipVal.replace(',', '.'));
    
    if (isNaN(conc) || isNaN(rip)) return;
    if (conc < 0 || rip < 0) return;

    // Aggiungi e ordina i punti per concentrazione crescente
    const nuoviPunti = [...puntiRipetibilita, { concentrazione: conc, ripetibilita: rip }]
      .sort((a, b) => a.concentrazione - b.concentrazione);
      
    setPuntiRipetibilita(nuoviPunti);
    setInputRipConc('');
    setInputRipVal('');
  };

  const handleRemovePuntoRip = (idx: number) => {
    setPuntiRipetibilita(puntiRipetibilita.filter((_, i) => i !== idx));
    if (editingPuntoRipIdx === idx) setEditingPuntoRipIdx(null);
  };

  const handleStartEditPuntoRip = (idx: number, p: { concentrazione: number; ripetibilita: number }) => {
    setEditingPuntoRipIdx(idx);
    setEditPuntoRipConc(p.concentrazione.toString());
    setEditPuntoRipVal(p.ripetibilita.toString());
  };

  const handleSavePuntoRip = (idx: number) => {
    const conc = parseFloat(editPuntoRipConc.replace(',', '.'));
    const rip = parseFloat(editPuntoRipVal.replace(',', '.'));
    if (isNaN(conc) || isNaN(rip)) return;
    if (conc < 0 || rip < 0) return;

    const nuoviPunti = puntiRipetibilita.map((p, i) => {
      if (i === idx) {
        return { concentrazione: conc, ripetibilita: rip };
      }
      return p;
    }).sort((a, b) => a.concentrazione - b.concentrazione);

    setPuntiRipetibilita(nuoviPunti);
    setEditingPuntoRipIdx(null);
  };

  const handleAddLimiteRiferimento = () => {
    if (!inputLimValore.trim() || !inputLimNorma.trim()) return;
    const cleanNorma = inputLimNorma.trim();
    const cleanUnita = inputLimUnita.trim() || 'mg/kg';
    const newLim: LimiteRiferimento = {
      id: 'lim_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      valore: inputLimValore.trim(),
      unitaMisura: cleanUnita,
      norma: cleanNorma,
      note: inputLimNote.trim() || undefined
    };
    setLimitiRiferimento([...limitiRiferimento, newLim]);
    
    // Salva automaticamente la nuova norma nell'elenco rapido se non presente
    if (cleanNorma && !savedNorme.includes(cleanNorma)) {
      saveNorme([...savedNorme, cleanNorma]);
    }

    // Salva automaticamente la nuova unità di misura se non presente
    if (cleanUnita && !savedUnita.includes(cleanUnita)) {
      saveUnita([...savedUnita, cleanUnita]);
    }

    setInputLimValore('');
    setInputLimUnita('');
    setInputLimNorma('');
    setInputLimNote('');
  };

  const handleRemoveLimiteRiferimento = (id: string) => {
    setLimitiRiferimento(limitiRiferimento.filter(l => l.id !== id));
  };

  const handleStartEditLimite = (lim: LimiteRiferimento) => {
    setEditingLimiteId(lim.id);
    setEditLimValore(lim.valore);
    setEditLimUnita(lim.unitaMisura);
    setEditLimNorma(lim.norma);
    setEditLimNote(lim.note || '');
  };

  const handleSaveEditLimite = (id: string) => {
    if (!editLimValore.trim() || !editLimNorma.trim()) return;
    const cleanNorma = editLimNorma.trim();
    const cleanUnita = editLimUnita.trim() || 'mg/kg';
    setLimitiRiferimento(limitiRiferimento.map(l => {
      if (l.id === id) {
        return {
          ...l,
          valore: editLimValore.trim(),
          unitaMisura: cleanUnita,
          norma: cleanNorma,
          note: editLimNote.trim() || undefined
        };
      }
      return l;
    }));
    
    if (cleanNorma && !savedNorme.includes(cleanNorma)) {
      saveNorme([...savedNorme, cleanNorma]);
    }

    if (cleanUnita && !savedUnita.includes(cleanUnita)) {
      saveUnita([...savedUnita, cleanUnita]);
    }

    setEditingLimiteId(null);
  };

  const handleOpenEdit = (p: Prova) => {
    setEditingProva(p);
    setNome(p.nome);
    setMetodo(p.metodoAnalitico);
    setPrezzo(p.prezzoListino.toString());
    setTempo(p.tempoEsecuzioneGiorni.toString());
    setDescrizione(p.descrizione || '');
    setAccreditataAccredia(!!p.accreditataAccredia);
    setEseguitaAllEsterno(!!p.eseguitaAllEsterno);
    setLaboratorioEsternoNome(p.laboratorioEsternoNome || '');
    setCostoEsterno(p.costoEsterno !== undefined ? p.costoEsterno.toString() : '');
    setPuntiIncertezza(p.puntiIncertezza || []);
    setPuntiRipetibilita(p.puntiRipetibilita || []);
    setLimiteQuantificazione(p.limiteQuantificazione || '');
    if (p.unitaMisura) {
      if (savedUnita.includes(p.unitaMisura)) {
        setUnitaMisura(p.unitaMisura);
        setCustomUnita('');
      } else {
        setUnitaMisura('Nuova Unità...');
        setCustomUnita(p.unitaMisura);
      }
    } else {
      setUnitaMisura('');
      setCustomUnita('');
    }
    setLimitiRiferimento(p.limitiRiferimento || []);
    setTecnicoEsecutore(p.tecnicoEsecutore || '');
    
    const guessedTipo: TipoMetodoCalcolo = p.tipoMetodoCalcolo || (
      (p.nome?.toLowerCase().includes('idrocarburi') || p.nome?.toLowerCase().includes('trialometani') || p.formulaCalcolo?.includes('BF'))
        ? 'idrocarburi_totali'
        : (p.nome?.toLowerCase().includes('protein') || p.nome?.toLowerCase().includes('azoto') || p.nome?.toLowerCase().includes('kjeldahl') || p.metodoAnalitico?.toLowerCase().includes('kjeldahl') || p.metodoAnalitico?.includes('1871'))
          ? 'kjeldahl'
          : (p.nome?.toLowerCase().includes('acidi grassi') || p.nome?.toLowerCase().includes('composizione acid') || p.nome?.toLowerCase().includes('fame') || p.metodoAnalitico?.includes('12966'))
            ? 'acidi_grassi'
            : p.formulaCalcolo
              ? 'personalizzato'
              : 'nessuno'
    );
    setTipoMetodoCalcolo(guessedTipo);
    setFormulaCalcolo(p.formulaCalcolo || '');
    setVariabiliCalcolo(p.variabiliCalcolo || []);
    setStandardAcidiGrassi(p.standardAcidiGrassi || []);
    setReportSaturi(p.opzioniReportAcidiGrassi?.reportSaturi ?? true);
    setReportMonoinsaturi(p.opzioniReportAcidiGrassi?.reportMonoinsaturi ?? true);
    setReportPolinsaturi(p.opzioniReportAcidiGrassi?.reportPolinsaturi ?? true);
    setMicroVolumeInoculoMl(String(p.opzioniMicrobiologia?.volumeInoculoMl ?? 1));
    setMicroLimiteMinColonie(String(p.opzioniMicrobiologia?.limiteMinColonie ?? 10));
    setMicroLimiteMaxColonie(String(p.opzioniMicrobiologia?.limiteMaxColonie ?? 300));
    setMicroLivelloConfidenzaG(p.opzioniMicrobiologia?.livelloConfidenzaG ?? '95%');
    setMicroFormatoNotazione(p.opzioniMicrobiologia?.formatoNotazione ?? 'scientifica');
    setFormulaExpanded(guessedTipo !== 'nessuno');

    setInputVarSimbolo('');
    setInputVarDescrizione('');
    setInputConc('');
    setInputInc('');
    setInputRipConc('');
    setInputRipVal('');
    setInputLimValore('');
    setInputLimUnita('');
    setInputLimNorma('');
    setInputLimNote('');
    
    // Imposta l'espansione automatica se ci sono già dati salvati
    setIncertezzaExpanded(!!(p.puntiIncertezza && p.puntiIncertezza.length > 0));
    setRipetibilitaExpanded(!!(p.puntiRipetibilita && p.puntiRipetibilita.length > 0));
    setLimitiExpanded(!!(p.limitiRiferimento && p.limitiRiferimento.length > 0));
    
    if (savedCategories.includes(p.categoriaMerceologica)) {
      setCategoria(p.categoriaMerceologica);
      setCustomCategoria('');
    } else {
      setCategoria('Nuova Categoria...');
      setCustomCategoria(p.categoriaMerceologica);
    }
    
    setShowAddForm(true);
  };

  const handleCancelForm = () => {
    setNome('');
    setMetodo('');
    setPrezzo('');
    setTempo('');
    setDescrizione('');
    setCustomCategoria('');
    setCategoria('Oli e Grassi');
    setAccreditataAccredia(false);
    setEseguitaAllEsterno(false);
    setLaboratorioEsternoNome('');
    setCostoEsterno('');
    setPuntiIncertezza([]);
    setPuntiRipetibilita([]);
    setLimiteQuantificazione('');
    setUnitaMisura('');
    setCustomUnita('');
    setLimitiRiferimento([]);
    setTecnicoEsecutore('');
    setTipoMetodoCalcolo('nessuno');
    setFormulaCalcolo('');
    setVariabiliCalcolo([]);
    setStandardAcidiGrassi([]);
    setMicroVolumeInoculoMl('1');
    setMicroLimiteMinColonie('10');
    setMicroLimiteMaxColonie('300');
    setMicroLivelloConfidenzaG('95%');
    setMicroFormatoNotazione('scientifica');
    setInputVarSimbolo('');
    setInputVarDescrizione('');
    setInputConc('');
    setInputInc('');
    setInputRipConc('');
    setInputRipVal('');
    setInputLimValore('');
    setInputLimUnita('');
    setInputLimNorma('');
    setInputLimNote('');
    setEditingLimiteId(null);
    setEditingProva(null);
    
    // Resetta l'espansione dei gruppi
    setIncertezzaExpanded(false);
    setRipetibilitaExpanded(false);
    setLimitiExpanded(false);
    setFormulaExpanded(false);
    
    setShowAddForm(false);
  };

  // Estrae tutte le categorie disponibili in archivio
  const archivioCategorie = Array.from(new Set(prove.map(p => p.categoriaMerceologica)));
  
  const dropdownCategorie = Array.from(new Set([...savedCategories, ...archivioCategorie]));

  // Estrae tutte le unità di misura disponibili in archivio e nei limiti
  const archivioUnita = Array.from(new Set(prove.map(p => p.unitaMisura).filter((u): u is string => !!u)));
  const archivioUnitaLimiti = Array.from(
    new Set(
      prove.flatMap(p => (p.limitiRiferimento || []).map(l => l.unitaMisura?.trim()))
        .filter((u): u is string => typeof u === 'string' && u.length > 0)
    )
  );
  
  const dropdownUnita = Array.from(
    new Set([
      ...savedUnita,
      ...archivioUnita,
      ...archivioUnitaLimiti,
      ...limitiRiferimento.map(l => l.unitaMisura?.trim()).filter((u): u is string => !!u)
    ])
  ).filter(Boolean);

  // Estrae tutte le normative già adoperate nelle altre prove in archivio e nei limiti
  const archivioNormeLimiti = Array.from(
    new Set(
      prove.flatMap(p => (p.limitiRiferimento || []).map(l => l.norma?.trim()))
        .filter((n): n is string => typeof n === 'string' && n.length > 0)
    )
  );

  const dropdownNorme = Array.from(
    new Set([
      ...savedNorme,
      ...archivioNormeLimiti,
      ...limitiRiferimento.map(l => l.norma?.trim()).filter((n): n is string => !!n)
    ])
  ).filter(Boolean).sort((a, b) => a.localeCompare(b, 'it', { sensitivity: 'base' }));

  const handleFilterCategory = (cat: string) => {
    setSelectedCategory(cat);
  };

  // Filtraggio prove
  const filteredProve = prove.filter(p => {
    const matchesSearch = p.nome.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          p.metodoAnalitico.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.categoriaMerceologica.toLowerCase().includes(searchTerm.toLowerCase());
    
    if (selectedCategory === 'Tutte') return matchesSearch;
    return p.categoriaMerceologica === selectedCategory && matchesSearch;
  });

  // Raggruppa le prove filtrate per categoria merceologica
  const groupedProve: Record<string, Prova[]> = {};
  filteredProve.forEach(p => {
    if (!groupedProve[p.categoriaMerceologica]) {
      groupedProve[p.categoriaMerceologica] = [];
    }
    groupedProve[p.categoriaMerceologica].push(p);
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || !metodo.trim() || !prezzo) return;

    const catMerceologica = (categoria === 'Nuova Categoria...' && customCategoria.trim()) 
      ? customCategoria.trim() 
      : categoria;

    if (catMerceologica && !savedCategories.includes(catMerceologica)) {
      saveCategories([...savedCategories, catMerceologica]);
    }

    const finalUnita = (unitaMisura === 'Nuova Unità...' && customUnita.trim())
      ? customUnita.trim()
      : unitaMisura;

    if (finalUnita && !savedUnita.includes(finalUnita)) {
      saveUnita([...savedUnita, finalUnita]);
    }

    // Salva le eventuali nuove normative inserite nei limiti
    const nuoveNormeDaSalvare = limitiRiferimento
      .map(l => l.norma?.trim())
      .filter((n): n is string => !!n && !savedNorme.includes(n));
    if (nuoveNormeDaSalvare.length > 0) {
      saveNorme([...savedNorme, ...nuoveNormeDaSalvare]);
    }

    const finalTipoMetodo = tipoMetodoCalcolo !== 'nessuno' ? tipoMetodoCalcolo : undefined;

    // Blocco anti-duplicato esatto (stesso Nome + stesso Metodo + stessa Categoria/Matrice)
    const candidateSig = getProvaExactSignature({
      nome: nome.trim(),
      metodoAnalitico: metodo.trim(),
      categoriaMerceologica: catMerceologica
    });
    const existingDuplicate = prove.find(
      (p) => p.id !== editingProva?.id && getProvaExactSignature(p) === candidateSig
    );
    if (existingDuplicate) {
      alert(
        `Attenzione: esiste già una prova identica in archivio nella categoria "${catMerceologica}":\n` +
        `• ${existingDuplicate.nome} (${existingDuplicate.metodoAnalitico || 'senza metodo'})\n\n` +
        `Se devi registrare la stessa prova per un'altra matrice, seleziona una Categoria Merceologica diversa; altrimenti modifica la prova già esistente.`
      );
      return;
    }

    if (editingProva) {
      const updatedProva: Prova = {
        ...editingProva,
        nome: nome.trim(),
        categoriaMerceologica: catMerceologica,
        metodoAnalitico: metodo.trim(),
        prezzoListino: parseFloat(prezzo) || 0,
        tempoEsecuzioneGiorni: parseInt(tempo) || 2,
        descrizione: descrizione.trim() || undefined,
        accreditataAccredia: accreditataAccredia,
        eseguitaAllEsterno: eseguitaAllEsterno,
        laboratorioEsternoNome: eseguitaAllEsterno ? (laboratorioEsternoNome.trim() || undefined) : undefined,
        costoEsterno: eseguitaAllEsterno && costoEsterno ? (parseFloat(costoEsterno) || undefined) : undefined,
        puntiIncertezza: puntiIncertezza,
        puntiRipetibilita: puntiRipetibilita,
        limiteQuantificazione: limiteQuantificazione.trim() || undefined,
        unitaMisura: finalUnita.trim() || undefined,
        limitiRiferimento: limitiRiferimento,
        tecnicoEsecutore: tecnicoEsecutore || undefined,
        tipoMetodoCalcolo: finalTipoMetodo,
        formulaCalcolo: finalTipoMetodo ? (formulaCalcolo.trim() || undefined) : undefined,
        variabiliCalcolo: finalTipoMetodo && variabiliCalcolo.length > 0 ? variabiliCalcolo : undefined,
        standardAcidiGrassi: finalTipoMetodo === 'acidi_grassi' 
          ? (standardAcidiGrassi.length > 0 ? standardAcidiGrassi : (editingProva?.standardAcidiGrassi || undefined)) 
          : undefined,
        opzioniReportAcidiGrassi: finalTipoMetodo === 'acidi_grassi' ? {
          reportSaturi,
          reportMonoinsaturi,
          reportPolinsaturi
        } : undefined,
        opzioniMicrobiologia: finalTipoMetodo === 'microbiologia_diluizioni' ? {
          volumeInoculoMl: parseFloat(microVolumeInoculoMl.replace(',', '.')) || 1,
          limiteMinColonie: parseInt(microLimiteMinColonie, 10) || 10,
          limiteMaxColonie: parseInt(microLimiteMaxColonie, 10) || 300,
          livelloConfidenzaG: microLivelloConfidenzaG,
          formatoNotazione: microFormatoNotazione
        } : undefined
      };
      onUpdateProva(updatedProva);
    } else {
      const newProva: Prova = {
        id: 'p_' + Date.now(),
        nome: nome.trim(),
        categoriaMerceologica: catMerceologica,
        metodoAnalitico: metodo.trim(),
        prezzoListino: parseFloat(prezzo) || 0,
        tempoEsecuzioneGiorni: parseInt(tempo) || 2,
        descrizione: descrizione.trim() || undefined,
        accreditataAccredia: accreditataAccredia,
        eseguitaAllEsterno: eseguitaAllEsterno,
        laboratorioEsternoNome: eseguitaAllEsterno ? (laboratorioEsternoNome.trim() || undefined) : undefined,
        costoEsterno: eseguitaAllEsterno && costoEsterno ? (parseFloat(costoEsterno) || undefined) : undefined,
        puntiIncertezza: puntiIncertezza,
        puntiRipetibilita: puntiRipetibilita,
        limiteQuantificazione: limiteQuantificazione.trim() || undefined,
        unitaMisura: finalUnita.trim() || undefined,
        limitiRiferimento: limitiRiferimento,
        tipoMetodoCalcolo: finalTipoMetodo,
        formulaCalcolo: finalTipoMetodo ? (formulaCalcolo.trim() || undefined) : undefined,
        variabiliCalcolo: finalTipoMetodo && variabiliCalcolo.length > 0 ? variabiliCalcolo : undefined,
        standardAcidiGrassi: finalTipoMetodo === 'acidi_grassi' && standardAcidiGrassi.length > 0 ? standardAcidiGrassi : undefined,
        opzioniReportAcidiGrassi: finalTipoMetodo === 'acidi_grassi' ? {
          reportSaturi,
          reportMonoinsaturi,
          reportPolinsaturi
        } : undefined,
        opzioniMicrobiologia: finalTipoMetodo === 'microbiologia_diluizioni' ? {
          volumeInoculoMl: parseFloat(microVolumeInoculoMl.replace(',', '.')) || 1,
          limiteMinColonie: parseInt(microLimiteMinColonie, 10) || 10,
          limiteMaxColonie: parseInt(microLimiteMaxColonie, 10) || 300,
          livelloConfidenzaG: microLivelloConfidenzaG,
          formatoNotazione: microFormatoNotazione
        } : undefined
      };
      onAddProva(newProva);
    }
    
    // Reset form
    setNome('');
    setMetodo('');
    setPrezzo('');
    setTempo('');
    setDescrizione('');
    setCustomCategoria('');
    setCategoria('Oli e Grassi');
    setAccreditataAccredia(false);
    setPuntiIncertezza([]);
    setPuntiRipetibilita([]);
    setLimiteQuantificazione('');
    setUnitaMisura('');
    setCustomUnita('');
    setLimitiRiferimento([]);
    setTipoMetodoCalcolo('nessuno');
    setFormulaCalcolo('');
    setVariabiliCalcolo([]);
    setInputVarSimbolo('');
    setInputVarDescrizione('');
    setInputConc('');
    setInputInc('');
    setInputRipConc('');
    setInputRipVal('');
    setInputLimValore('');
    setInputLimUnita('');
    setInputLimNorma('');
    setInputLimNote('');
    setEditingLimiteId(null);
    setEditingProva(null);
    
    // Resetta l'espansione dei gruppi
    setIncertezzaExpanded(false);
    setRipetibilitaExpanded(false);
    setLimitiExpanded(false);
    setFormulaExpanded(false);
    
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      
      {/* Testata di Controllo & Filtro */}
      <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-lg text-slate-800">
              Tariffario Prove Analitiche
            </h3>
            <p className="text-xs text-slate-400">Strutturato per categorie chimiche e merceologiche del laboratorio</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          {onGoToPacchetti && (
            <button
              type="button"
              onClick={() => onGoToPacchetti('Prove & Metodi')}
              className="flex-1 sm:flex-initial bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg px-3.5 py-2 text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
              title="Vai alla gestione dei Pacchetti Analitici"
            >
              📦 Gestisci Pacchetti Analitici
            </button>
          )}
          {(currentUser !== null || userRole === 'admin') && (
            <>
              <button
                onClick={() => {
                  setDedupFeedback(null);
                  setShowDuplicateModal(true);
                }}
                className={`flex-1 sm:flex-initial rounded-lg px-3.5 py-2 text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer border ${
                  duplicateAnalysis.totalDuplicatesToRemove > 0
                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300 shadow-2xs'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
                title="Verifica e unifica eventuali prove duplicate (stesso Nome + Metodo + Categoria)"
              >
                <span>🔍 Verifica Duplicati</span>
                {duplicateAnalysis.totalDuplicatesToRemove > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-black">
                    {duplicateAnalysis.totalDuplicatesToRemove}
                  </span>
                )}
              </button>
              <button
                onClick={() => {
                  setShowImportModal(true);
                  setImportText('');
                  setImportCategory(selectedCategory !== 'Tutte' ? selectedCategory : (savedCategories[0] || 'Generale'));
                  setImportError(null);
                  setImportSuccessCount(0);
                  setImportSkippedCount(0);
                }}
                className="flex-1 sm:flex-initial bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-4 py-2 text-sm font-semibold flex items-center justify-center gap-1.5 transition shadow cursor-pointer"
                title="Importa da Excel"
              >
                <Download className="h-4.5 w-4.5" /> Importa Excel
              </button>
              <button
                onClick={() => {
                  setIncertezzaExpanded(false);
                  setRipetibilitaExpanded(false);
                  setLimitiExpanded(false);
                  setFormulaExpanded(false);
                  setEditingProva(null);
                  setShowAddForm(true);
                }}
                className="flex-1 sm:flex-initial bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-4 py-2 text-sm font-semibold flex items-center justify-center gap-1.5 transition shadow cursor-pointer"
                id="btn-show-add-prova"
              >
                <Plus className="h-4.5 w-4.5" /> Registra Nuova Prova
              </button>
            </>
          )}
        </div>
      </div>

      {/* Avviso automatico se presenti prove esattamente duplicate (stesso Nome + Metodo + Categoria) */}
      {duplicateAnalysis.totalDuplicatesToRemove > 0 && (currentUser !== null || userRole === 'admin') && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-amber-950">
            <strong className="font-extrabold">
              ⚠️ Rilevati {duplicateAnalysis.totalDuplicatesToRemove} {duplicateAnalysis.totalDuplicatesToRemove === 1 ? 'duplicato esatto' : 'duplicati esatti'} in archivio Prove
            </strong>{' '}
            (stesso Nome, stesso Metodo e stessa Categoria Merceologica). Le prove con lo stesso metodo su matrici diverse non vengono toccate.
          </div>
          <button
            type="button"
            onClick={() => {
              setDedupFeedback(null);
              setShowDuplicateModal(true);
            }}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-extrabold transition cursor-pointer shrink-0 shadow-2xs"
          >
            🧹 Verifica e Unifica
          </button>
        </div>
      )}

      {/* Riquadro Filtri con Ricerca e Dropdown Categorie */}
      <div className="flex flex-col md:flex-row gap-3">
        {/* Ricerca testuale */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" />
          <input
            type="text"
            placeholder="Cerca per nome prova, metodo di prova UNAV, OIV, ISO..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 text-xs md:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium font-sans"
            id="input-search-tests"
          />
        </div>

        {/* Categorie Dropdown Menu */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest hidden sm:inline">Filtra per Area:</span>
          <div className="relative min-w-[210px] w-full sm:w-auto">
            <select
              value={selectedCategory}
              onChange={(e) => handleFilterCategory(e.target.value)}
              className="w-full appearance-none bg-white border border-slate-200 hover:border-emerald-500 rounded-xl px-4 py-2.5 pr-10 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer transition shadow-2xs font-sans"
            >
              <option value="Tutte">📂 Tutte le Categorie ({prove.length})</option>
              {archivioCategorie.map(cat => {
                const count = prove.filter(p => p.categoriaMerceologica === cat).length;
                return (
                  <option key={cat} value={cat}>
                    🔬 {cat} ({count})
                  </option>
                );
              })}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-500">
              <ChevronDown className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>

      {/* Scorciatoie Rapide Aree Categorie (Pillole Interattive) */}
      <div className="flex items-center gap-1.5 flex-wrap pb-3.5 mb-2 overflow-x-auto scrollbar-none select-none border-b border-slate-100">
        <button
          type="button"
          onClick={() => handleFilterCategory('Tutte')}
          className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition cursor-pointer shrink-0 ${
            selectedCategory === 'Tutte'
              ? 'bg-emerald-600 border-emerald-600 text-white shadow-2xs'
              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          📂 Tutte ({prove.length})
        </button>
        {archivioCategorie.map(cat => {
          const count = prove.filter(p => p.categoriaMerceologica === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => handleFilterCategory(cat)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition cursor-pointer shrink-0 ${
                selectedCategory === cat
                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-2xs'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              🔬 {cat} ({count})
            </button>
          );
        })}
      </div>

      {/* Contenuto Principale: Visualizzazione Gruppi o Form di Inserimento */}
      <AnimatePresence mode="wait">
        {showAddForm ? (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.2 }}
            className="bg-white p-6 rounded-xl border border-slate-100 shadow-md"
          >
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-100">
              <h4 className="font-extrabold text-base text-slate-800">
                {editingProva ? `Modifica Prova: ${editingProva.nome}` : 'Aggiungi una Nuova Prova Analitica al Tariffario'}
              </h4>
              <button
                type="button"
                onClick={handleCancelForm}
                className="text-slate-400 hover:text-slate-600 text-sm font-semibold cursor-pointer"
              >
                Annulla
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                    Nome Prova Analitica *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="es. Indice di Polifenoli Totali (IPT)"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                    Unità di Misura
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={unitaMisura}
                      onChange={(e) => {
                        if (e.target.value === "Nuova Unità...") {
                          setUnitaMisura("Nuova Unità...");
                        } else {
                          setUnitaMisura(e.target.value);
                          setCustomUnita('');
                        }
                      }}
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      <option value="">-- Seleziona o digita nuova --</option>
                      {dropdownUnita.map(u => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                      <option value="Nuova Unità...">+ Nuova Unità di Misura...</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setShowManageUnita(true)}
                      className="px-3 py-1.5 border border-slate-200 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 transition cursor-pointer shrink-0"
                      title="Gestisci Unità di Misura"
                    >
                      <Settings className="h-4 w-4" />
                    </button>
                  </div>
                  {unitaMisura === 'Nuova Unità...' && (
                    <div className="mt-2 animate-fadeIn">
                      <input
                        type="text"
                        required
                        placeholder="Digita nuova unità (es. meq/kg)..."
                        value={customUnita}
                        onChange={(e) => setCustomUnita(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-emerald-50/50 font-bold font-mono"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                    Categoria Merceologica *
                  </label>
                  <div className="flex gap-2">
                    <select
                       value={categoria}
                       onChange={(e) => setCategoria(e.target.value)}
                       className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      {dropdownCategorie.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                      <option value="Nuova Categoria...">+ Aggiungi Nuova Categoria...</option>
                    
                    </select>
                    <button
                      type="button"
                      onClick={() => setShowManageCategories(true)}
                      className="px-3 py-1.5 border border-slate-200 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 transition cursor-pointer"
                      title="Gestisci Categorie"
                    >
                      <Settings className="h-4 w-4" />
                    </button>

                    {categoria === 'Nuova Categoria...' && (
                      <input
                        type="text"
                        required
                        placeholder="Nome speciale..."
                        value={customCategoria}
                        onChange={(e) => setCustomCategoria(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-emerald-50/50"
                      />
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                    Tecnico Predefinito
                  </label>
                  <select
                    value={tecnicoEsecutore}
                    onChange={(e) => setTecnicoEsecutore(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 bg-slate-50 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="">-- Nessuno --</option>
                    {(operators || []).filter(op => op.attivo !== false).map(op => (
                      <option key={op.nome} value={op.nome}>{op.nome} ({getOperatorQualificationLabel(op)})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                    Metodo Analitico / Standard *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="es. OIV-MA-AS203-01 / Rapporti ISTISAN"
                    value={metodo}
                    onChange={(e) => setMetodo(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                    Prezzo di Listino (€) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs text-slate-400">€</span>
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="0.00"
                      value={prezzo}
                      onChange={(e) => setPrezzo(e.target.value)}
                      className="w-full pl-7 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                    Tempo Medio (Giorni)
                  </label>
                  <input
                    type="number"
                    placeholder="es. 3"
                    value={tempo}
                    onChange={(e) => setTempo(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                    Limite Quantificazione (LOQ)
                  </label>
                  <input
                    type="text"
                    placeholder="es. 0.01% o 10 mg/kg"
                    value={limiteQuantificazione}
                    onChange={(e) => setLimiteQuantificazione(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Subappalto / Laboratorio Esterno (ISO/IEC 17025 §6.6) */}
              <div className="p-3.5 bg-purple-50/70 border border-purple-200 rounded-xl space-y-3">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="eseguitaAllEsterno"
                    checked={eseguitaAllEsterno}
                    onChange={(e) => setEseguitaAllEsterno(e.target.checked)}
                    className="h-4 w-4 text-purple-600 rounded border-purple-300 focus:ring-purple-500 cursor-pointer"
                  />
                  <label htmlFor="eseguitaAllEsterno" className="text-xs font-extrabold text-purple-900 cursor-pointer flex items-center gap-1.5">
                    <span>🏬 Prova Eseguita in Subappalto presso Laboratorio Esterno Partner (ISO/IEC 17025 §6.6)</span>
                  </label>
                </div>
                {eseguitaAllEsterno && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 animate-fadeIn">
                    <div>
                      <label className="block text-[11px] font-bold text-purple-900 uppercase mb-1">
                        Nome Laboratorio Esterno Partner *
                      </label>
                      <input
                        type="text"
                        placeholder="es. Eurofins, AgroLab, SGS, LabCert..."
                        value={laboratorioEsternoNome}
                        onChange={(e) => setLaboratorioEsternoNome(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs border border-purple-300 bg-white rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-purple-900 uppercase mb-1">
                        Costo d&apos;Acquisto / Spesa Sostenuta dal Lab (€)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1.5 text-xs text-purple-400 font-bold">€</span>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="es. 25.00"
                          value={costoEsterno}
                          onChange={(e) => setCostoEsterno(e.target.value)}
                          className="w-full pl-7 pr-3 py-1.5 text-xs border border-purple-300 bg-white rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none font-mono font-bold text-purple-900"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                  Descrizione Estesa e Requisiti Campione (Consigliato)
                </label>
                <textarea
                  rows={3}
                  placeholder="Minimo quantitativo di campione richiesto, condizioni di trasporto, interferenze chimiche note..."
                  value={descrizione}
                  onChange={(e) => setDescrizione(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                ></textarea>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <h5 className="text-xs font-black text-slate-900 tracking-tight flex items-center gap-1.5">
                    🛡️ Accreditamento ACCREDIA
                  </h5>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                    Spunta questa opzione se il metodo analitico per questa determinazione è accreditato dall&apos;Organo Nazionale ACCREDIA.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accreditataAccredia}
                    onChange={(e) => setAccreditataAccredia(e.target.checked)}
                    className="sr-only peer"
                    id="checkbox-accreditata-accredia"
                  />
                  <div className="w-11 h-6 bg-slate-200 rounded-full peer peer-focus:ring-2 peer-focus:ring-emerald-500 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              {/* Relazione Incertezza - Concentrazione (Richiesta Utente) */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-4">
                <div 
                  className="flex justify-between items-center gap-2 cursor-pointer select-none"
                  onClick={() => setIncertezzaExpanded(!incertezzaExpanded)}
                >
                  <div className="flex-1">
                    <h5 className="text-xs font-black text-slate-900 tracking-tight flex items-center gap-1.5 uppercase">
                      📈 Relazione Concentrazione / Incertezza
                    </h5>
                    <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                      Configura i punti di calibrazione dell&apos;incertezza. L&apos;applicazione calcolerà automaticamente l&apos;incertezza estesa applicando la formula della retta di regressione: radq(intercetta + (risultato² * pendenza)) quando inserirai il risultato nel rapporto di prova.
                    </p>
                  </div>
                  <div className="p-1.5 hover:bg-slate-200/50 rounded-lg transition shrink-0 text-slate-500">
                    <ChevronDown className={`h-5 w-5 transform transition-transform duration-200 ${incertezzaExpanded ? 'rotate-180' : ''}`} />
                  </div>
                </div>

                {incertezzaExpanded && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-200/60 animate-fadeIn">
                    {/* Colonne Inserimento */}
                    <div className="space-y-3">
                      <span className="text-[11px] font-bold text-slate-700 block uppercase tracking-wider">📊 Inserimento Punti Colonna</span>
                      <div className="flex gap-2 items-end">
                        <div className="flex-1">
                          <label className="block text-[9px] text-slate-500 uppercase font-black mb-1">Concentrazione</label>
                          <input
                            type="number"
                            step="any"
                            placeholder="es. 0.10"
                            value={inputConc}
                            onChange={(e) => setInputConc(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 bg-white rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <div className="flex-1">
                          <label className="block text-[9px] text-slate-500 uppercase font-black mb-1">Incertezza Assoluta (±)</label>
                          <input
                            type="number"
                            step="any"
                            placeholder="es. 0.01"
                            value={inputInc}
                            onChange={(e) => setInputInc(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 bg-white rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleAddPunto}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-3 py-1.5 text-xs font-bold transition flex items-center gap-1 shrink-0 h-[32px] cursor-pointer shadow-2xs"
                        >
                          <Plus className="h-4 w-4" /> Aggiungi
                        </button>
                      </div>

                      {/* Elenco dei punti inseriti */}
                      <div className="border border-slate-200 rounded-lg overflow-hidden bg-white max-h-48 overflow-y-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 text-[9px] font-black uppercase">
                              <th className="py-2 px-3">Concentrazione (C)</th>
                              <th className="py-2 px-3">Incertezza Assoluta (U)</th>
                              <th className="py-2 px-3 w-20 text-center">Azioni</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {puntiIncertezza.length === 0 ? (
                              <tr>
                                <td colSpan={3} className="py-4 text-center text-slate-400 italic text-[11px]">
                                  Nessun punto inserito. Il calcolatore automatico non stimerà l&apos;incertezza per questo parametro.
                                </td>
                              </tr>
                            ) : (
                              puntiIncertezza.map((p, idx) => (
                                <tr key={idx} className="hover:bg-slate-50 text-[11px]">
                                  {editingPuntoIdx === idx ? (
                                    <>
                                      <td className="py-1 px-2">
                                        <input
                                          type="text"
                                          value={editPuntoConc}
                                          onChange={(e) => setEditPuntoConc(e.target.value)}
                                          className="w-full px-2 py-1 text-xs font-mono border border-slate-300 rounded focus:ring-1 focus:ring-emerald-500 focus:outline-none font-bold"
                                        />
                                      </td>
                                      <td className="py-1 px-2">
                                        <input
                                          type="text"
                                          value={editPuntoInc}
                                          onChange={(e) => setEditPuntoInc(e.target.value)}
                                          className="w-full px-2 py-1 text-xs font-mono border border-slate-300 rounded focus:ring-1 focus:ring-emerald-500 focus:outline-none font-bold animate-fadeIn"
                                        />
                                      </td>
                                      <td className="py-1 px-2 text-center flex items-center justify-center gap-1.5 h-[34px]">
                                        <button
                                          type="button"
                                          onClick={() => handleSavePunto(idx)}
                                          className="text-emerald-600 hover:text-emerald-800 transition p-1 cursor-pointer"
                                          title="Salva"
                                        >
                                          <Check className="h-4 w-4" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingPuntoIdx(null)}
                                          className="text-slate-400 hover:text-slate-700 transition p-1 cursor-pointer"
                                          title="Annulla"
                                        >
                                          <X className="h-4 w-4" />
                                        </button>
                                      </td>
                                    </>
                                  ) : (
                                    <>
                                      <td className="py-2 px-3 font-mono font-bold text-slate-600">{p.concentrazione}</td>
                                      <td className="py-2 px-3 font-mono font-bold text-teal-700">± {p.incertezza}</td>
                                      <td className="py-2 px-3 text-center flex items-center justify-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => handleStartEditPunto(idx, p)}
                                          className="text-slate-400 hover:text-blue-600 transition p-1 cursor-pointer"
                                          title="Modifica punto"
                                        >
                                          <Edit className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleRemovePunto(idx)}
                                          className="text-slate-400 hover:text-rose-600 transition p-1 cursor-pointer"
                                          title="Rimuovi punto"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </td>
                                    </>
                                  )}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    {/* Grafico di interpolazione */}
                    <div className="bg-slate-100/50 p-3 rounded-xl border border-slate-200/80 flex flex-col justify-between min-h-[170px]">
                      {puntiIncertezza.length >= 2 ? (() => {
                        const regression = calculateLinearRegression(puntiIncertezza);
                        return (
                          <div className="h-full flex flex-col justify-between">
                            <div className="flex justify-between items-center mb-1">
                              <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1">
                                <TrendingUp className="h-4 w-4 text-emerald-600" /> Curva di Taratura Incertezza
                              </span>
                            </div>
                            
                            {regression && (
                              <div className="bg-white/80 backdrop-blur-xs border border-slate-200 shadow-2xs p-2 rounded-lg text-[10px] space-y-0.5 font-mono mb-2 text-slate-705">
                                <div className="flex justify-between items-center text-slate-700">
                                  <span className="font-bold text-slate-500">Equazione Regressione:</span>
                                  <span className="font-extrabold text-teal-800">
                                    u^2(xi) = {regression.m.toFixed(6)} · xi^2 {regression.q >= 0 ? '+' : '-'} {Math.abs(regression.q).toFixed(6)}
                                  </span>
                                </div>
                                <div className="flex justify-between items-center border-t border-slate-100 pt-0.5 text-slate-700">
                                  <span className="font-bold text-slate-500">Coefficiente (R²):</span>
                                  <span className="font-black text-rose-700 bg-rose-50 border border-rose-100 px-1 py-0.2 rounded">
                                    {regression.r2.toFixed(4)}
                                  </span>
                                </div>
                                <div className="flex justify-between items-center border-t border-slate-100 pt-0.5 text-slate-700">
                                  <span className="font-bold text-slate-500">Formula Incertezza RdP:</span>
                                  <span className="font-extrabold text-sky-800" title="radice quadrata (intercetta + ((risultato^2) * pendenza))">
                                    √[{regression.q.toFixed(6)} + (x² * {regression.m.toFixed(6)})]
                                  </span>
                                </div>
                                {puntiIncertezza.length < 3 && (
                                  <div className="border-t border-slate-100 pt-1 mt-0.5 font-sans text-[10px] font-bold text-amber-800 bg-amber-50 rounded px-1.5 py-1">
                                    ⚠️ Solo 2 punti: la retta passa sempre per entrambi (R² = 1) e non è verificabile. Consigliati almeno 3–5 livelli su tutto il campo di misura.
                                  </div>
                                )}
                                {regression.q < 0 && (
                                  <div className="border-t border-slate-100 pt-1 mt-0.5 font-sans text-[10px] font-bold text-rose-700 bg-rose-50 rounded px-1.5 py-1">
                                    ⛔ Intercetta negativa: per concentrazioni inferiori a {Math.sqrt(-regression.q / (regression.m || 1)).toPrecision(3)} il modello non è applicabile e l&apos;incertezza andrà inserita manualmente nel RdP.
                                  </div>
                                )}
                                {regression.m < 0 && (
                                  <div className="border-t border-slate-100 pt-1 mt-0.5 font-sans text-[10px] font-bold text-rose-700 bg-rose-50 rounded px-1.5 py-1">
                                    ⛔ Pendenza negativa: l&apos;incertezza diminuisce all&apos;aumentare della concentrazione. Verificare i punti inseriti.
                                  </div>
                                )}
                              </div>
                            )}

                            <div className="h-44 w-full mt-1.5" style={{ minWidth: 100 }}>
                              <ResponsiveContainer width="100%" height="100%">
                                <LineChart
                                  data={[...puntiIncertezza]
                                    .sort((a, b) => a.concentrazione - b.concentrazione)
                                    .map(pt => ({
                                      concSq: Number((pt.concentrazione * pt.concentrazione).toPrecision(8)),
                                      incSq: Number((pt.incertezza * pt.incertezza).toPrecision(8)),
                                      origConc: pt.concentrazione,
                                      origInc: pt.incertezza
                                    }))}
                                  margin={{ top: 10, right: 20, left: 10, bottom: 22 }}
                                >
                                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                  <XAxis 
                                    dataKey="concSq" 
                                    tick={{ fontSize: 9 }} 
                                    type="number"
                                    scale="linear"
                                    domain={['auto', 'auto']}
                                    label={{ value: 'xi^2', position: 'insideBottom', offset: -12, fontSize: 10, fontWeight: 800, fill: '#334155' }}
                                  />
                                  <YAxis 
                                    tick={{ fontSize: 9 }} 
                                    type="number"
                                    scale="linear"
                                    domain={['auto', 'auto']}
                                    label={{ value: 'u^2(xi)', angle: -90, position: 'insideLeft', offset: 2, fontSize: 10, fontWeight: 800, fill: '#0f766e' }}
                                  />
                                  <Tooltip 
                                    contentStyle={{ fontSize: '10px', borderRadius: '8px' }}
                                    formatter={(val: any) => [val, 'u^2(xi)']}
                                    labelFormatter={(val: any) => `xi^2: ${val}`}
                                  />
                                  <Line 
                                    type="monotone" 
                                    dataKey="incSq" 
                                    stroke="#0f766e" 
                                    strokeWidth={2.5}
                                    dot={{ r: 4, stroke: '#0f766e', strokeWidth: 1.5, fill: '#fff' }} 
                                  />
                                </LineChart>
                              </ResponsiveContainer>
                            </div>
                            <p className="text-[10px] text-emerald-800 bg-emerald-50 border border-emerald-100 p-2 rounded-lg mt-2 leading-relaxed flex items-start gap-1">
                              <Info className="h-3.5 w-3.5 shrink-0 text-emerald-600 mt-0.5" />
                              <span>
                                Curva di taratura riportata sui quadrati (<strong>xi^2</strong> in ascissa e <strong>u^2(xi)</strong> in ordinata) per concentrazioni comprese tra <strong>{puntiIncertezza[0].concentrazione}</strong> e <strong>{puntiIncertezza[puntiIncertezza.length-1].concentrazione}</strong>.
                              </span>
                            </p>
                          </div>
                        );
                      })() : (
                        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
                          <TrendingUp className="h-8 w-8 text-slate-300 mb-2" />
                          <span className="text-xs font-bold text-slate-500">Grafico interattivo non pronto</span>
                          <p className="text-[10px] text-slate-400 mt-1 max-w-[220px] leading-relaxed">
                            Inserisci almeno 2 punti di taratura (concentrazioni diverse) per mostrare l&apos;andamento grafico del fattore di incertezza.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Relazione Concentrazione / Ripetibilità (Richiesta Utente) */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-4">
                <div 
                  className="flex justify-between items-center gap-2 cursor-pointer select-none"
                  onClick={() => setRipetibilitaExpanded(!ripetibilitaExpanded)}
                >
                  <div className="flex-1">
                    <h5 className="text-xs font-black text-slate-900 tracking-tight flex items-center gap-1.5 uppercase">
                      📈 Relazione Concentrazione / Ripetibilità
                    </h5>
                    <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                      Configura i punti di calibrazione della ripetibilità. L&apos;applicazione calcolerà automaticamente la ripetibilità per interpolazione lineare quando inserirai il risultato nel rapporto di prova.
                    </p>
                  </div>
                  <div className="p-1.5 hover:bg-slate-200/50 rounded-lg transition shrink-0 text-slate-500">
                    <ChevronDown className={`h-5 w-5 transform transition-transform duration-200 ${ripetibilitaExpanded ? 'rotate-180' : ''}`} />
                  </div>
                </div>

                {ripetibilitaExpanded && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-200/60 animate-fadeIn">
                    {/* Colonne Inserimento */}
                    <div className="space-y-3">
                      <span className="text-[11px] font-bold text-slate-700 block uppercase tracking-wider">📊 Inserimento Punti Colonna</span>
                      <div className="flex gap-2 items-end">
                        <div className="flex-1">
                          <label className="block text-[9px] text-slate-500 uppercase font-black mb-1">Concentrazione</label>
                          <input
                            type="number"
                            step="any"
                            placeholder="es. 0.10"
                            value={inputRipConc}
                            onChange={(e) => setInputRipConc(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 bg-white rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <div className="flex-1">
                          <label className="block text-[9px] text-slate-500 uppercase font-black mb-1">Ripetibilità Assoluta (±)</label>
                          <input
                            type="number"
                            step="any"
                            placeholder="es. 0.005"
                            value={inputRipVal}
                            onChange={(e) => setInputRipVal(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 bg-white rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleAddPuntoRip}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-3 py-1.5 text-xs font-bold transition flex items-center gap-1 shrink-0 h-[32px] cursor-pointer shadow-2xs"
                        >
                          <Plus className="h-4 w-4" /> Aggiungi
                        </button>
                      </div>

                      {/* Elenco dei punti inseriti */}
                      <div className="border border-slate-200 rounded-lg overflow-hidden bg-white max-h-48 overflow-y-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 text-[9px] font-black uppercase">
                              <th className="py-2 px-3">Concentrazione (C)</th>
                              <th className="py-2 px-3">Ripetibilità Assoluta (R)</th>
                              <th className="py-2 px-3 w-20 text-center">Azioni</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {puntiRipetibilita.length === 0 ? (
                              <tr>
                                <td colSpan={3} className="py-4 text-center text-slate-400 italic text-[11px]">
                                  Nessun punto inserito. Il calcolatore automatico non stimerà la ripetibilità per questo parametro.
                                </td>
                              </tr>
                            ) : (
                              puntiRipetibilita.map((p, idx) => (
                                <tr key={idx} className="hover:bg-slate-50 text-[11px]">
                                  {editingPuntoRipIdx === idx ? (
                                    <>
                                      <td className="py-1 px-2">
                                        <input
                                          type="text"
                                          value={editPuntoRipConc}
                                          onChange={(e) => setEditPuntoRipConc(e.target.value)}
                                          className="w-full px-2 py-1 text-xs font-mono border border-slate-300 rounded focus:ring-1 focus:ring-emerald-500 focus:outline-none font-bold"
                                        />
                                      </td>
                                      <td className="py-1 px-2">
                                        <input
                                          type="text"
                                          value={editPuntoRipVal}
                                          onChange={(e) => setEditPuntoRipVal(e.target.value)}
                                          className="w-full px-2 py-1 text-xs font-mono border border-slate-300 rounded focus:ring-1 focus:ring-emerald-500 focus:outline-none font-bold animate-fadeIn"
                                        />
                                      </td>
                                      <td className="py-1 px-2 text-center flex items-center justify-center gap-1.5 h-[34px]">
                                        <button
                                          type="button"
                                          onClick={() => handleSavePuntoRip(idx)}
                                          className="text-emerald-600 hover:text-emerald-800 transition p-1 cursor-pointer"
                                          title="Salva"
                                        >
                                          <Check className="h-4 w-4" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingPuntoRipIdx(null)}
                                          className="text-slate-400 hover:text-slate-700 transition p-1 cursor-pointer"
                                          title="Annulla"
                                        >
                                          <X className="h-4 w-4" />
                                        </button>
                                      </td>
                                    </>
                                  ) : (
                                    <>
                                      <td className="py-2 px-3 font-mono font-bold text-slate-600">{p.concentrazione}</td>
                                      <td className="py-2 px-3 font-mono font-bold text-indigo-700">± {p.ripetibilita}</td>
                                      <td className="py-2 px-3 text-center flex items-center justify-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => handleStartEditPuntoRip(idx, p)}
                                          className="text-slate-400 hover:text-blue-600 transition p-1 cursor-pointer"
                                          title="Modifica punto"
                                        >
                                          <Edit className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleRemovePuntoRip(idx)}
                                          className="text-slate-400 hover:text-rose-600 transition p-1 cursor-pointer"
                                          title="Rimuovi punto"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </td>
                                    </>
                                  )}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    {/* Grafico di interpolazione */}
                    <div className="bg-slate-100/50 p-3 rounded-xl border border-slate-200/80 flex flex-col justify-between min-h-[170px]">
                      {puntiRipetibilita.length >= 2 ? (() => {
                        const regression = calculateLinearRegressionRipetibilita(puntiRipetibilita);
                        return (
                          <div className="h-full flex flex-col justify-between">
                            <div className="flex justify-between items-center mb-1">
                              <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1">
                                <TrendingUp className="h-4 w-4 text-indigo-600" /> Curva di Taratura Ripetibilità
                              </span>
                            </div>
                            
                            {regression && (
                              <div className="bg-white/80 backdrop-blur-xs border border-slate-200 shadow-2xs p-2 rounded-lg text-[10px] space-y-0.5 font-mono mb-2 text-slate-705">
                                <div className="flex justify-between items-center text-slate-700">
                                  <span className="font-bold text-slate-500">Equazione Regressione:</span>
                                  <span className="font-extrabold text-indigo-850">
                                    y = {regression.m.toFixed(4)}x {regression.q >= 0 ? '+' : '-'} {Math.abs(regression.q).toFixed(4)}
                                  </span>
                                </div>
                                <div className="flex justify-between items-center border-t border-slate-100 pt-0.5 text-slate-700">
                                  <span className="font-bold text-slate-500">Coefficiente (R²):</span>
                                  <span className="font-black text-rose-700 bg-rose-50 border border-rose-100 px-1 py-0.2 rounded">
                                    {regression.r2.toFixed(4)}
                                  </span>
                                </div>
                              </div>
                            )}

                            <div className="h-36 w-full mt-1.5" style={{ minWidth: 100 }}>
                              <ResponsiveContainer width="100%" height="100%">
                                <LineChart
                                  data={puntiRipetibilita.map(pt => ({
                                    conc: pt.concentrazione,
                                    rip: pt.ripetibilita
                                  }))}
                                  margin={{ top: 5, right: 15, left: -20, bottom: 5 }}
                                >
                                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                  <XAxis 
                                    dataKey="conc" 
                                    tick={{ fontSize: 9 }} 
                                    type="number"
                                    scale="linear"
                                  />
                                  <YAxis 
                                    tick={{ fontSize: 9 }} 
                                    type="number"
                                    scale="linear"
                                  />
                                  <Tooltip 
                                    contentStyle={{ fontSize: '10px', borderRadius: '8px' }}
                                    formatter={(val: any) => [`± ${val}`, 'R']}
                                    labelFormatter={(val: any) => `C: ${val}`}
                                  />
                                  <Line 
                                    type="monotone" 
                                    dataKey="rip" 
                                    stroke="#4f46e5" 
                                    strokeWidth={2.5}
                                    dot={{ r: 4, stroke: '#4f46e5', strokeWidth: 1.5, fill: '#fff' }} 
                                  />
                                </LineChart>
                              </ResponsiveContainer>
                            </div>
                            <p className="text-[10px] text-indigo-800 bg-indigo-50 border border-indigo-100 p-2 rounded-lg mt-2 leading-relaxed flex items-start gap-1">
                              <Info className="h-3.5 w-3.5 shrink-0 text-indigo-600 mt-0.5" />
                              <span>
                                Relazione lineare calcolata per concentrazioni comprese tra <strong>{puntiRipetibilita[0].concentrazione}</strong> e <strong>{puntiRipetibilita[puntiRipetibilita.length-1].concentrazione}</strong>.
                              </span>
                            </p>
                          </div>
                        );
                      })() : (
                        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
                          <TrendingUp className="h-8 w-8 text-slate-300 mb-2" />
                          <span className="text-xs font-bold text-slate-500">Grafico interattivo non pronto</span>
                          <p className="text-[10px] text-slate-400 mt-1 max-w-[220px] leading-relaxed">
                            Inserisci almeno 2 punti di taratura (concentrazioni diverse) per mostrare l&apos;andamento grafico della ripetibilità.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>                {/* Gestione Limiti di Riferimento e Normativa legislativa */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-4">
                <div 
                  className="flex justify-between items-center gap-2 cursor-pointer select-none"
                  onClick={() => setLimitiExpanded(!limitiExpanded)}
                >
                  <div className="flex-1">
                    <h5 className="text-xs font-black text-slate-900 tracking-tight flex items-center gap-1.5 uppercase">
                      ⚖️ Limiti di Riferimento & Normativa Applicabile
                    </h5>
                    <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                      Associa uno o più limiti di riferimento e relative normative per questa prova analitica. Durante i preventivi e i rapporti di prova potrai selezionare uno di questi limiti o digitarne uno personalizzato.
                    </p>
                  </div>
                  <div className="p-1.5 hover:bg-slate-200/50 rounded-lg transition shrink-0 text-slate-500">
                    <ChevronDown className={`h-5 w-5 transform transition-transform duration-200 ${limitiExpanded ? 'rotate-180' : ''}`} />
                  </div>
                </div>

                {limitiExpanded && (
                  <div className="space-y-4 pt-4 border-t border-slate-200/60 animate-fadeIn">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-700 block uppercase tracking-wider">📋 Inserisci Nuovo Limite</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setShowManageUnita(true)}
                            className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-lg flex items-center gap-1 transition cursor-pointer"
                            title="Gestisci elenco completo unità di misura"
                          >
                            <Settings className="h-3 w-3" /> Gestisci Unità ({dropdownUnita.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowManageNorme(true)}
                            className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-lg flex items-center gap-1 transition cursor-pointer"
                            title="Gestisci elenco completo normative"
                          >
                            <BookOpen className="h-3 w-3" /> Gestisci Normative ({dropdownNorme.length})
                          </button>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
                        <div>
                          <label className="block text-[9px] text-slate-500 uppercase font-black mb-1">Valore Limite</label>
                          <input
                            type="text"
                            placeholder="es. 0.10 o Assente"
                            value={inputLimValore}
                            onChange={(e) => setInputLimValore(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-500 uppercase font-black mb-1">Unità di Misura</label>
                          <UnitaCombobox
                            value={inputLimUnita}
                            onChange={setInputLimUnita}
                            options={dropdownUnita}
                            onSaveNew={handleSaveNewUnita}
                            onUpdate={handleUpdateUnitaDirect}
                            onDelete={handleDeleteUnitaDirect}
                            placeholder="es. mg/kg"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-500 uppercase font-black mb-1">
                            Norma o Rif. Legislativo
                          </label>
                          <NormaCombobox
                            value={inputLimNorma}
                            onChange={setInputLimNorma}
                            options={dropdownNorme}
                            onSaveNew={handleSaveNewNorma}
                            onUpdate={handleUpdateNorma}
                            onDelete={handleDeleteNorma}
                            placeholder="es. Reg. UE 2023/915"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-500 uppercase font-black mb-1">Note / Applicabilità (Opzionale)</label>
                          <input
                            type="text"
                            placeholder="es. Olio EVO"
                            value={inputLimNote}
                            onChange={(e) => setInputLimNote(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={handleAddLimiteRiferimento}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-4 py-1.5 text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs"
                        >
                          <Plus className="h-4 w-4" /> Aggiungi Limite a Prova
                        </button>
                      </div>
                    </div>

                    {/* Elenco dei limiti inseriti */}
                    <div className="border border-slate-200 rounded-lg overflow-hidden bg-white max-h-60 overflow-y-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 text-[9px] font-black uppercase">
                            <th className="py-2.5 px-3">Valore Limite</th>
                            <th className="py-2.5 px-3 w-36">U.M.</th>
                            <th className="py-2.5 px-3">Norma / Capitolato</th>
                            <th className="py-2.5 px-3">Note Applicabilità</th>
                            <th className="py-2.5 px-3 w-20 text-center">Azioni</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {limitiRiferimento.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-6 text-center text-slate-400 italic text-[11px]">
                                Nessun limite definito. Questa prova non avrà limiti proposti di default.
                              </td>
                            </tr>
                          ) : (
                            limitiRiferimento.map((l) => (
                              <tr key={l.id} className="hover:bg-slate-50/50 text-[11px] transition-colors col-span-5 border-b border-slate-100">
                                {editingLimiteId === l.id ? (
                                  <>
                                    <td className="py-1.5 px-2">
                                      <input
                                        type="text"
                                        value={editLimValore}
                                        onChange={(e) => setEditLimValore(e.target.value)}
                                        className="w-full px-1.5 py-1 text-xs border border-slate-300 rounded font-bold"
                                        autoFocus
                                      />
                                    </td>
                                    <td className="py-1.5 px-2 min-w-[130px]">
                                      <UnitaCombobox
                                        value={editLimUnita}
                                        onChange={setEditLimUnita}
                                        options={dropdownUnita}
                                        onSaveNew={handleSaveNewUnita}
                                        onUpdate={handleUpdateUnitaDirect}
                                        onDelete={handleDeleteUnitaDirect}
                                        placeholder="U.M."
                                        compact
                                      />
                                    </td>
                                    <td className="py-1.5 px-2 min-w-[180px]">
                                      <NormaCombobox
                                        value={editLimNorma}
                                        onChange={setEditLimNorma}
                                        options={dropdownNorme}
                                        onSaveNew={handleSaveNewNorma}
                                        onUpdate={handleUpdateNorma}
                                        onDelete={handleDeleteNorma}
                                        placeholder="Norma o Rif."
                                        compact
                                      />
                                    </td>
                                    <td className="py-1.5 px-2">
                                      <input
                                        type="text"
                                        value={editLimNote}
                                        onChange={(e) => setEditLimNote(e.target.value)}
                                        className="w-full px-1.5 py-1 text-xs border border-slate-300 rounded"
                                      />
                                    </td>
                                    <td className="py-1.5 px-2 text-center">
                                      <div className="flex items-center justify-center gap-1 mt-0.5">
                                        <button
                                          type="button"
                                          onClick={() => handleSaveEditLimite(l.id)}
                                          className="text-emerald-600 hover:text-emerald-850 font-bold px-1 py-0.5 rounded transition cursor-pointer"
                                          title="Salva modifiche"
                                        >
                                          Salva
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingLimiteId(null)}
                                          className="text-slate-400 hover:text-slate-700 px-1 py-0.5 rounded transition cursor-pointer"
                                          title="Annulla"
                                        >
                                          X
                                        </button>
                                      </div>
                                    </td>
                                  </>
                                ) : (
                                  <>
                                    <td className="py-2.5 px-3 font-mono font-bold text-slate-800">{l.valore}</td>
                                    <td className="py-2.5 px-3 font-mono text-slate-700">{l.unitaMisura}</td>
                                    <td className="py-2.5 px-3 text-slate-700 font-semibold">{l.norma}</td>
                                    <td className="py-2.5 px-3 text-slate-550 italic">{l.note || 'Qualsiasi condizione'}</td>
                                    <td className="py-2.5 px-3 text-center">
                                      <div className="flex gap-2 justify-center items-center">
                                        <button
                                          type="button"
                                          onClick={() => handleStartEditLimite(l)}
                                          className="text-slate-400 hover:text-emerald-600 transition cursor-pointer"
                                          title="Modifica riga"
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveLimiteRiferimento(l.id)}
                                          className="text-slate-400 hover:text-rose-600 transition p-1 cursor-pointer"
                                          title="Rimuovi"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </td>
                                  </>
                                )}
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {/* Formula di Calcolo & Metodo Predisposto per la Prova */}
              <div className="bg-indigo-50/20 p-4 rounded-xl border border-indigo-100 space-y-4">
                <div 
                  className="flex justify-between items-center gap-2 cursor-pointer select-none"
                  onClick={() => setFormulaExpanded(!formulaExpanded)}
                >
                  <div className="flex-1 flex items-center gap-2">
                    <span className="p-1 px-1.5 bg-indigo-100 text-indigo-700 rounded-md shrink-0">
                      <Calculator className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-slate-800 text-xs uppercase tracking-wide">
                          📒 Metodo & Formula di Calcolo del Risultato
                        </span>
                        {tipoMetodoCalcolo === 'kjeldahl' && (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold border border-indigo-200">
                            🔬 Metodo Kjeldahl (4 Fasi)
                          </span>
                        )}
                        {tipoMetodoCalcolo === 'idrocarburi_totali' && (
                          <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-bold border border-teal-200">
                            🧪 Idrocarburi Totali (LOQ/2)
                          </span>
                        )}
                        {tipoMetodoCalcolo === 'acidi_grassi' && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold border border-amber-300">
                            🧮 FAME 37 (Acidi Grassi)
                          </span>
                        )}
                        {tipoMetodoCalcolo === 'microbiologia_diluizioni' && (
                          <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 text-[10px] font-bold border border-purple-300">
                            🧫 Microbiologia Diluizioni (ISO 7218 + G²)
                          </span>
                        )}
                        {tipoMetodoCalcolo === 'personalizzato' && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-200">
                            📐 Formula Aritmetica
                          </span>
                        )}
                        {tipoMetodoCalcolo === 'nessuno' && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-medium">
                            Nessun calcolo automatico
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Lega a questa prova la specifica procedura di calcolo (Acidi Grassi FAME 37, Kjeldahl, Idrocarburi LOQ/2 o formula libera) che apparirà automaticamente nel Quaderno di Laboratorio.
                      </p>
                    </div>
                  </div>
                  <div className="p-1.5 hover:bg-indigo-100/50 rounded-lg transition shrink-0 text-indigo-600">
                    <ChevronDown className={`h-5 w-5 transform transition-transform duration-200 ${formulaExpanded ? 'rotate-180' : ''}`} />
                  </div>
                </div>

                {formulaExpanded && (
                  <div className="space-y-4 pt-4 border-t border-indigo-100/60 animate-fadeIn">
                    {/* Selettore Tipo di Calcolo / Motore */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wide block">
                        Seleziona la modalità di calcolo per questa prova:
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectTipoMetodo('acidi_grassi')}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between gap-1 ${
                            tipoMetodoCalcolo === 'acidi_grassi'
                              ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-200 shadow-2xs'
                              : 'bg-white border-slate-200 hover:border-amber-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <FlaskConical className={`h-4 w-4 ${tipoMetodoCalcolo === 'acidi_grassi' ? 'text-amber-700' : 'text-slate-500'}`} />
                            <span className="font-bold text-xs text-slate-900">🧮 Profilo Acidi Grassi (FAME 37)</span>
                          </div>
                          <p className="text-[10px] text-slate-500 leading-tight">
                            GC-FID UNI EN ISO 12966: correzione con standard su acido palmitico C16:0 e calcolo automatico Saturi, Monoinsaturi, Polinsaturi.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSelectTipoMetodo('kjeldahl')}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between gap-1 ${
                            tipoMetodoCalcolo === 'kjeldahl'
                              ? 'bg-indigo-50 border-indigo-500 ring-2 ring-indigo-200 shadow-2xs'
                              : 'bg-white border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <FlaskConical className={`h-4 w-4 ${tipoMetodoCalcolo === 'kjeldahl' ? 'text-indigo-700' : 'text-slate-500'}`} />
                            <span className="font-bold text-xs text-slate-900">🔬 Metodo Kjeldahl (Proteine)</span>
                          </div>
                          <p className="text-[10px] text-slate-500 leading-tight">
                            4 Fasi integrate: Titolo NaOH con ftalato KHP, Titolo HCl, Titolazione distillato e calcolo % proteine con fattore F.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSelectTipoMetodo('idrocarburi_totali')}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between gap-1 ${
                            tipoMetodoCalcolo === 'idrocarburi_totali'
                              ? 'bg-teal-50 border-teal-500 ring-2 ring-teal-200 shadow-2xs'
                              : 'bg-white border-slate-200 hover:border-teal-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <FlaskConical className={`h-4 w-4 ${tipoMetodoCalcolo === 'idrocarburi_totali' ? 'text-teal-700' : 'text-slate-500'}`} />
                            <span className="font-bold text-xs text-slate-900">🧪 Idrocarburi Totali (LOQ/2)</span>
                          </div>
                          <p className="text-[10px] text-slate-500 leading-tight">
                            Somma composti alogenati con regola normata ≤ LOQ → LOQ/2 e propagazione differenziata incertezze.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSelectTipoMetodo('microbiologia_diluizioni')}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between gap-1 ${
                            tipoMetodoCalcolo === 'microbiologia_diluizioni'
                              ? 'bg-purple-50 border-purple-500 ring-2 ring-purple-200 shadow-2xs'
                              : 'bg-white border-slate-200 hover:border-purple-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <FlaskConical className={`h-4 w-4 ${tipoMetodoCalcolo === 'microbiologia_diluizioni' ? 'text-purple-700' : 'text-slate-500'}`} />
                            <span className="font-bold text-xs text-slate-900">🧫 Microbiologia (Diluizioni + G²)</span>
                          </div>
                          <p className="text-[10px] text-slate-500 leading-tight">
                            Conta colonie su diluizioni decimali seriali (ISO 7218): media ponderata, arrotondamento a 2 cifre significative e funzione G² di proporzionalità.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSelectTipoMetodo('personalizzato')}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between gap-1 ${
                            tipoMetodoCalcolo === 'personalizzato'
                              ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-200 shadow-2xs'
                              : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <Calculator className={`h-4 w-4 ${tipoMetodoCalcolo === 'personalizzato' ? 'text-emerald-700' : 'text-slate-500'}`} />
                            <span className="font-bold text-xs text-slate-900">📐 Formula Aritmetica</span>
                          </div>
                          <p className="text-[10px] text-slate-500 leading-tight">
                            Definisci una formula matematica libera con variabili (es. Acidità, Perossidi, Umidità, ecc.).
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSelectTipoMetodo('nessuno')}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between gap-1 ${
                            tipoMetodoCalcolo === 'nessuno'
                              ? 'bg-slate-100 border-slate-400 ring-2 ring-slate-200 shadow-2xs'
                              : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="h-4 w-4 rounded-full border border-slate-400 flex items-center justify-center text-[10px] font-bold text-slate-500">—</span>
                            <span className="font-bold text-xs text-slate-900">⚪ Nessun Calcolo Automatico</span>
                          </div>
                          <p className="text-[10px] text-slate-500 leading-tight">
                            Il valore analitico viene digitato direttamente dall&apos;operatore.
                          </p>
                        </button>
                      </div>
                    </div>

                    {/* DETTAGLIO SE ACIDI GRASSI FAME 37 - AREA 1 STANDARD & OPZIONI RDP */}
                    {tipoMetodoCalcolo === 'acidi_grassi' && (
                      <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-3">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="font-bold text-xs text-amber-950 flex items-center gap-1.5">
                            <FlaskConical className="h-4 w-4 text-amber-600" />
                            Area 1: Standard di Riferimento FAME 37 (Esteri Metilici)
                          </span>
                          <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-950 font-mono text-[10px] font-bold">
                            F&apos;C16 = 1,00
                          </span>
                        </div>
                        <p className="text-[11px] text-amber-900 leading-relaxed">
                          In questa sezione puoi definire o modificare manualmente le concentrazioni mi (µg/mL) e le Aree Standard Area_std dei 37 composti per determinare i fattori F&apos;i. Nel <strong>Quaderno di Laboratorio (Accettazione)</strong> verrà compilata l&apos;<strong>Area 2 (Campione Analitico)</strong>.
                        </p>

                        {/* SELEZIONE DEFAULT FRAZIONI DA RIPORTARE NEL RAPPORTO DI PROVA */}
                        <div className="p-3 bg-white border border-amber-300 rounded-xl space-y-2">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <span className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                              📋 Frazioni da Riportare nel Rapporto di Prova (RdP) di Default:
                            </span>
                            <span className="text-[10px] text-slate-500 italic">
                              (Potrai comunque personalizzare la selezione nel Quaderno di ogni singolo campione)
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                            <label className={`p-2.5 rounded-lg border flex items-center gap-2 cursor-pointer transition select-none ${reportSaturi ? 'bg-rose-50 border-rose-300 text-rose-950 font-bold' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                              <input
                                type="checkbox"
                                checked={reportSaturi}
                                onChange={(e) => setReportSaturi(e.target.checked)}
                                className="rounded border-rose-300 text-rose-600 focus:ring-0 h-4 w-4 accent-rose-600 cursor-pointer"
                              />
                              <div className="flex flex-col">
                                <span className="text-xs">Acidi Grassi Saturi</span>
                                <span className="text-[10px] font-normal opacity-75">SFA (C4:0 - C24:0)</span>
                              </div>
                            </label>

                            <label className={`p-2.5 rounded-lg border flex items-center gap-2 cursor-pointer transition select-none ${reportMonoinsaturi ? 'bg-amber-50 border-amber-300 text-amber-950 font-bold' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                              <input
                                type="checkbox"
                                checked={reportMonoinsaturi}
                                onChange={(e) => setReportMonoinsaturi(e.target.checked)}
                                className="rounded border-amber-300 text-amber-600 focus:ring-0 h-4 w-4 accent-amber-600 cursor-pointer"
                              />
                              <div className="flex flex-col">
                                <span className="text-xs">Acidi Grassi Monoinsaturi</span>
                                <span className="text-[10px] font-normal opacity-75">MUFA (C14:1 - C24:1)</span>
                              </div>
                            </label>

                            <label className={`p-2.5 rounded-lg border flex items-center gap-2 cursor-pointer transition select-none ${reportPolinsaturi ? 'bg-sky-50 border-sky-300 text-sky-950 font-bold' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                              <input
                                type="checkbox"
                                checked={reportPolinsaturi}
                                onChange={(e) => setReportPolinsaturi(e.target.checked)}
                                className="rounded border-sky-300 text-sky-600 focus:ring-0 h-4 w-4 accent-sky-600 cursor-pointer"
                              />
                              <div className="flex flex-col">
                                <span className="text-xs">Acidi Grassi Polinsaturi</span>
                                <span className="text-[10px] font-normal opacity-75">PUFA (Omega 3 & 6)</span>
                              </div>
                            </label>
                          </div>
                        </div>

                        <div className="pt-1">
                          <AcidiGrassiStandardEditor
                            provaNome={nome || 'Composizione Acidi Grassi'}
                            metodoAnalitico={metodo || 'UNI EN ISO 12966-2 / UNI EN ISO 12966-4'}
                            initialStandard={standardAcidiGrassi.length > 0 ? standardAcidiGrassi : (editingProva?.standardAcidiGrassi || undefined)}
                            onSaveStandard={(updatedStd) => setStandardAcidiGrassi(updatedStd)}
                          />
                        </div>
                      </div>
                    )}

                    {/* DETTAGLIO SE KJELDAHL */}
                    {tipoMetodoCalcolo === 'kjeldahl' && (
                      <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-indigo-950 flex items-center gap-1.5">
                            🔬 Formula Ufficiale Kjeldahl
                          </span>
                          <code className="bg-white border border-indigo-200 px-2 py-0.5 rounded font-mono text-xs text-indigo-900 font-bold">
                            {formulaCalcolo}
                          </code>
                        </div>
                        <p className="text-[11px] text-indigo-850 leading-relaxed">
                          Nel <strong>Quaderno di Laboratorio</strong> di questa prova verrà aperta in automatico la procedura guidata a 4 fasi:
                          standardizzazione volumetrica di NaOH con ftalato di potassio (KHP), standardizzazione di HCl, titolazione del distillato e determinazione automatica del tenore proteico (%).
                        </p>
                        <div className="flex flex-wrap gap-1.5 pt-1 text-[10px]">
                          {variabiliCalcolo.map((v, idx) => (
                            <span key={idx} className="bg-white px-2 py-1 rounded border border-indigo-200 text-indigo-900">
                              <strong className="font-mono font-bold">{v.simbolo}</strong>: {v.descrizione}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* DETTAGLIO SE IDROCARBURI TOTALI */}
                    {tipoMetodoCalcolo === 'idrocarburi_totali' && (
                      <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-teal-950 flex items-center gap-1.5">
                            🧪 Assistente Normato Idrocarburi Totali / Trialometani
                          </span>
                          <code className="bg-white border border-teal-200 px-2 py-0.5 rounded font-mono text-xs text-teal-900 font-bold">
                            {formulaCalcolo}
                          </code>
                        </div>
                        <p className="text-[11px] text-teal-850 leading-relaxed">
                          Nel <strong>Quaderno di Laboratorio</strong> di questa prova si aprirà direttamente la scheda dedicata per l&apos;inserimento di
                          Bromoformio, Cloroformio, Bromodiclorometano e Dibromoclorometano, con gestione automatica del limite di quantificazione (&lt; LOQ → LOQ/2) e propagazione corretta delle incertezze estese.
                        </p>
                        <div className="flex flex-wrap gap-1.5 pt-1 text-[10px]">
                          {variabiliCalcolo.map((v, idx) => (
                            <span key={idx} className="bg-white px-2 py-1 rounded border border-teal-200 text-teal-900">
                              <strong className="font-mono font-bold">{v.simbolo}</strong>: {v.descrizione}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* DETTAGLIO SE MICROBIOLOGIA DILUIZIONI DECIMALI (ISO 7218 + FUNZIONE G²) */}
                    {tipoMetodoCalcolo === 'microbiologia_diluizioni' && (
                      <div className="p-3.5 bg-purple-50/70 border border-purple-200 rounded-xl space-y-3">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="font-bold text-xs text-purple-950 flex items-center gap-1.5">
                            🧫 Conta Microbica su Diluizioni Decimali (UNI EN ISO 7218 + Funzione G²)
                          </span>
                          <code className="bg-white border border-purple-200 px-2 py-0.5 rounded font-mono text-[11px] text-purple-900 font-bold">
                            N = ΣC / [V · (n₁ + 0,1·n₂) · d₁]
                          </code>
                        </div>
                        <p className="text-[11px] text-purple-900/90 leading-relaxed">
                          Nel <strong>Quaderno di Laboratorio (Accettazione)</strong> verrà aperta automaticamente la scheda per l&apos;inserimento dei conteggi su piastra per diluizioni decimali (10⁰, 10⁻¹, 10⁻², 10⁻³, 10⁻⁴, 10⁻⁵…), con calcolo della <strong>media ponderata ISO 7218</strong>, gestione casi speciali (&lt; 1, &lt; 4, stime 4–9, &gt; max), arrotondamento a <strong>2 cifre significative</strong> e <strong>Funzione G²</strong> (<code>G² = 2·Σ Oᵢ·ln(Oᵢ/Eᵢ)</code>) per verificare la proporzionalità tra diluizioni consecutive.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 bg-white p-3 rounded-xl border border-purple-200/80">
                          <div>
                            <label className="block text-[9.5px] font-bold text-slate-600 uppercase mb-1">
                              Volume Inoculo V (mL)
                            </label>
                            <div className="flex gap-1">
                              <input
                                type="number"
                                step="any"
                                min="0.01"
                                value={microVolumeInoculoMl}
                                onChange={(e) => setMicroVolumeInoculoMl(e.target.value)}
                                className="w-full px-2 py-1 text-xs font-mono font-bold border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:border-purple-500 outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => setMicroVolumeInoculoMl(microVolumeInoculoMl === '1' ? '0.1' : '1')}
                                className="px-1.5 py-1 text-[9.5px] font-bold bg-purple-100 hover:bg-purple-200 text-purple-900 rounded-lg border border-purple-200 shrink-0 cursor-pointer"
                                title="Alterna tra 1 mL (inclusione) e 0,1 mL (spatolamento)"
                              >
                                {microVolumeInoculoMl === '1' ? '0,1' : '1'}
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[9.5px] font-bold text-slate-600 uppercase mb-1">
                              Colonie Min (Range)
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={microLimiteMinColonie}
                              onChange={(e) => setMicroLimiteMinColonie(e.target.value)}
                              className="w-full px-2 py-1 text-xs font-mono font-bold border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:border-purple-500 outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[9.5px] font-bold text-slate-600 uppercase mb-1">
                              Colonie Max (Piastra)
                            </label>
                            <div className="flex gap-1">
                              <input
                                type="number"
                                min="10"
                                value={microLimiteMaxColonie}
                                onChange={(e) => setMicroLimiteMaxColonie(e.target.value)}
                                className="w-full px-2 py-1 text-xs font-mono font-bold border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:border-purple-500 outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => setMicroLimiteMaxColonie(microLimiteMaxColonie === '300' ? '150' : '300')}
                                className="px-1.5 py-1 text-[9.5px] font-bold bg-purple-100 hover:bg-purple-200 text-purple-900 rounded-lg border border-purple-200 shrink-0 cursor-pointer"
                                title="Alterna tra 300 (CBT) e 150 (Enterobatteri / Lieviti / Muffe)"
                              >
                                {microLimiteMaxColonie === '300' ? '150' : '300'}
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[9.5px] font-bold text-slate-600 uppercase mb-1">
                              Soglia Funzione G²
                            </label>
                            <select
                              value={microLivelloConfidenzaG}
                              onChange={(e) => setMicroLivelloConfidenzaG(e.target.value as '95%' | '99%')}
                              className="w-full px-2 py-1 text-xs font-bold border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:border-purple-500 outline-none cursor-pointer"
                            >
                              <option value="95%">95% (χ² = 3,841)</option>
                              <option value="99%">99% (χ² = 6,635)</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[9.5px] font-bold text-slate-600 uppercase mb-1">
                              Notazione Output
                            </label>
                            <select
                              value={microFormatoNotazione}
                              onChange={(e) => setMicroFormatoNotazione(e.target.value as 'scientifica' | 'intero')}
                              className="w-full px-2 py-1 text-xs font-bold border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:border-purple-500 outline-none cursor-pointer"
                            >
                              <option value="scientifica">Scientifica (1,9 × 10⁴)</option>
                              <option value="intero">Intero (19000)</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10px]">
                          {variabiliCalcolo.map((v, idx) => (
                            <span key={idx} className="bg-white px-2 py-1 rounded border border-purple-200 text-purple-950">
                              <strong className="font-mono font-bold">{v.simbolo}</strong>: {v.descrizione}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* DETTAGLIO SE FORMULA PERSONALIZZATA */}
                    {tipoMetodoCalcolo === 'personalizzato' && (
                      <div className="space-y-3 pt-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wide block">
                            Formula Aritmetica per il Quaderno & RdP
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleAutoExtractVariables}
                              className="px-2.5 py-1 bg-indigo-100 hover:bg-indigo-200 text-indigo-800 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                              title="Estrai automaticamente le variabili alfabetiche dalla formula digitata"
                            >
                              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                              <span>⚡ Auto-rileva Variabili</span>
                            </button>
                          </div>
                        </div>

                        <input
                          type="text"
                          value={formulaCalcolo}
                          onChange={(e) => setFormulaCalcolo(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-800 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                          placeholder="es: (V * 0.1 * 0.282 * 100) / P oppure ((B - A) / C) * 100"
                        />
                        <span className="text-[9px] text-slate-400 block font-sans">
                          Utilizza i simboli definiti sotto (es. V, P, A, B) connessi da operatori (+, -, *, /) e parentesi.
                        </span>

                        <div className="space-y-2 pt-2 border-t border-slate-100">
                          <div className="flex justify-between items-center">
                            <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wide block">
                              Variabili della Formula ({variabiliCalcolo.length})
                            </label>
                            <span className="text-[9px] text-slate-400">
                              Queste variabili diventeranno i campi compilabili nel Quaderno di Laboratorio.
                            </span>
                          </div>
                          
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={inputVarSimbolo}
                              onChange={(e) => setInputVarSimbolo(e.target.value)}
                              placeholder="Simbolo (es. V)"
                              className="w-full sm:w-28 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono uppercase font-bold bg-white"
                            />
                            <input
                              type="text"
                              value={inputVarDescrizione}
                              onChange={(e) => setInputVarDescrizione(e.target.value)}
                              placeholder="Descrizione (es. Volume titolante NaOH consumato in mL)"
                              className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                            />
                            <button
                              type="button"
                              onClick={handleAddVariabile}
                              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-xs transition cursor-pointer flex items-center justify-center gap-1 shrink-0"
                            >
                              <Plus className="h-3.5 w-3.5" /> Aggiungi
                            </button>
                          </div>

                          {variabiliCalcolo.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                              {variabiliCalcolo.map((v, i) => (
                                <div key={i} className="flex items-center justify-between bg-white border border-indigo-200 rounded-lg p-2 text-xs">
                                  <div className="flex items-center gap-2 overflow-hidden">
                                    <span className="font-mono font-black text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded shrink-0">
                                      {v.simbolo}
                                    </span>
                                    <span className="text-slate-600 font-medium truncate" title={v.descrizione}>
                                      {v.descrizione}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveVariabile(i)}
                                    className="text-slate-400 hover:text-rose-600 p-1 transition shrink-0 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-center py-3 border border-dashed border-indigo-200 rounded-lg text-slate-400 italic text-[11px] bg-white/50">
                              Nessuna variabile impostata. Fai clic su &quot;⚡ Auto-rileva Variabili&quot; o aggiungile manualmente.
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCancelForm}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-sm transition hover:bg-slate-50 font-semibold cursor-pointer"
                >
                  Indietro
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-semibold transition shadow cursor-pointer"
                  id="submit-new-prova"
                >
                  {editingProva ? 'Salva Modifiche' : 'Registra Prova in Archivio'}
                </button>
              </div>
            </form>
          </motion.div>
        ) : (
          /* Elenco Gruppi */
          <motion.div
            key="list"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-6"
          >
            {Object.keys(groupedProve).length === 0 ? (
              <div className="text-center py-20 bg-white border border-slate-200 rounded-xl max-w-full">
                <p className="text-slate-400">Nessuna prova analitica trovata con questi requisiti di ricerca.</p>
              </div>
            ) : (
              Object.entries(groupedProve).map(([catMerceologica, listaProve]) => (
                <div key={catMerceologica} className="bg-white border border-slate-100 rounded-xl shadow-sm overflow-hidden p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3.5 border-b border-slate-100 mb-4 bg-slate-50/50 -m-5 p-5 mb-4 gap-3">
                    <div className="flex-1">
                      {editingCategoryName === catMerceologica ? (
                        <div className="flex items-center gap-2 animate-fadeIn max-w-md">
                          <input
                            type="text"
                            value={newCategoryNameInput}
                            onChange={(e) => setNewCategoryNameInput(e.target.value)}
                            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white font-bold text-slate-800 w-full"
                            placeholder="Nuovo nome categoria..."
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleRenameConfirm(catMerceologica);
                              if (e.key === 'Escape') setEditingCategoryName(null);
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => handleRenameConfirm(catMerceologica)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition whitespace-nowrap shadow-2xs"
                          >
                            Salva
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCategoryName(null)}
                            className="bg-white border border-slate-200 text-slate-500 hover:bg-slate-50 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition whitespace-nowrap"
                          >
                            Annulla
                          </button>
                        </div>
                      ) : deletingCategoryName === catMerceologica ? (
                        <div className="flex items-center gap-3 bg-rose-50 border border-rose-150 p-2.5 rounded-lg animate-fadeIn text-[11px] font-bold text-rose-800">
                          <span>Riassegna le {listaProve.length} prove a &quot;Generale&quot; ed elimina questa categoria?</span>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteConfirm(catMerceologica)}
                              className="bg-rose-650 hover:bg-rose-700 text-white rounded px-2.5 py-1 text-[10px] font-bold cursor-pointer transition shadow-2xs"
                            >
                              Sì, elimina
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingCategoryName(null)}
                              className="bg-white border border-slate-200 text-slate-600 rounded px-2.5 py-1 text-[10px] font-bold cursor-pointer transition"
                            >
                              Annulla
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 group/cat">
                          <Tag className="h-4 w-4 text-emerald-600 shrink-0" />
                          <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-wider">
                            {catMerceologica}
                          </h4>
                          
                          {/* Pulsanti Modifica / Elimina Categoria */}
                          <div className="flex items-center gap-0.5 ml-3 opacity-0 group-hover/cat:opacity-100 hover:opacity-100 focus-within:opacity-100 transition duration-150">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCategoryName(catMerceologica);
                                setNewCategoryNameInput(catMerceologica);
                              }}
                              className="text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded p-1 transition cursor-pointer"
                              title="Rinomina questa categoria merceologica"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingCategoryName(catMerceologica)}
                              className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded p-1 transition cursor-pointer"
                              title="Elimina questa categoria merceologica"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    
                    <span className="text-xs font-bold bg-emerald-50 text-emerald-800 px-2.5 py-1 rounded-full shrink-0">
                      {listaProve.length} Prove catalogate
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {listaProve.map(prova => (
                      <div
                        key={prova.id}
                        id={`prova-${prova.id}`}
                        className="p-4 border border-slate-100 rounded-xl bg-slate-50 hover:bg-slate-100/50 transition flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex justify-between items-start gap-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <h5 className="font-bold text-slate-800 text-sm leading-snug">{prova.nome}</h5>
                              {prova.unitaMisura && (
                                <span className="px-1.5 py-0.5 bg-sky-50 text-sky-850 border border-sky-200 rounded font-bold text-[9px] shrink-0" title="Unità di Misura">
                                  {prova.unitaMisura}
                                </span>
                              )}
                            </div>
                            {(currentUser !== null || userRole === 'admin') && (
                              <div className="flex items-center gap-1 shrink-0">
                                {/* Edit Button */}
                                <button
                                  onClick={() => handleOpenEdit(prova)}
                                  className="text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded p-1 transition cursor-pointer"
                                  title="Modifica prova analitica"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>

                                {/* Delete Action Confirm Flow */}
                                {provaDeletingId === prova.id ? (
                                  <div className="flex items-center gap-1 bg-rose-50 p-1 rounded-lg border border-rose-100 animate-fadeIn shrink-0">
                                    <span className="text-[9px] font-bold text-rose-700 px-0.5">Eliminare?</span>
                                    <button
                                      onClick={() => {
                                        onDeleteProva(prova.id);
                                        setProvaDeletingId(null);
                                      }}
                                      className="bg-rose-650 text-white rounded px-1.5 py-0.5 text-[9px] font-bold cursor-pointer hover:bg-rose-700"
                                    >
                                      Sì
                                    </button>
                                    <button
                                      onClick={() => setProvaDeletingId(null)}
                                      className="bg-white border border-slate-200 text-slate-500 rounded px-1.5 py-0.5 text-[9px] font-bold cursor-pointer hover:bg-slate-50"
                                    >
                                      No
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => setProvaDeletingId(prova.id)}
                                    className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded p-1 transition cursor-pointer"
                                    title="Cancella prova analitica"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                          
                          <div className="mt-2 flex flex-wrap gap-2 text-[11px] items-center">
                            <span className="px-2 py-0.5 bg-white border border-slate-200 text-slate-600 rounded-md font-mono font-medium">
                              Rif: {prova.metodoAnalitico}
                            </span>
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded-md">
                              Tempo: {prova.tempoEsecuzioneGiorni} gg
                            </span>
                            {prova.accreditataAccredia && (
                              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md font-bold flex items-center gap-1 text-[10px] uppercase shadow-2xs" title="Prova accreditata ACCREDIA">
                                <span className="w-1.5 h-1.5 bg-emerald-600 rounded-full"></span>
                                Accredia
                              </span>
                            )}
                            {prova.puntiIncertezza && prova.puntiIncertezza.length > 0 && (
                              <span className="px-2 py-0.5 bg-indigo-50 text-indigo-850 border border-indigo-200 rounded-md font-bold flex items-center gap-1 text-[10px]" title="Modello d'incertezza configurato">
                                <TrendingUp className="h-3 w-3 text-indigo-650" />
                                {prova.puntiIncertezza.length} punti incertezza
                              </span>
                            )}
                            {prova.puntiRipetibilita && prova.puntiRipetibilita.length > 0 && (
                              <span className="px-2 py-0.5 bg-violet-50 text-violet-850 border border-violet-200 rounded-md font-bold flex items-center gap-1 text-[10px]" title="Modello di ripetibilità configurato">
                                <TrendingUp className="h-3 w-3 text-violet-650" />
                                {prova.puntiRipetibilita.length} punti ripetibilità
                              </span>
                            )}
                            {prova.limiteQuantificazione && (
                              <span className="px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-md font-bold flex items-center gap-1 text-[10px] shadow-2xs" title="Limite di Quantificazione">
                                LOQ: {prova.limiteQuantificazione}
                              </span>
                            )}
                            {prova.eseguitaAllEsterno && (
                              <span className="px-2 py-0.5 bg-purple-50 text-purple-900 border border-purple-200 rounded-md font-extrabold flex items-center gap-1 text-[10px] shadow-2xs" title="Prova eseguita in subappalto presso laboratorio partner">
                                🏬 Subappalto: {prova.laboratorioEsternoNome || 'Lab Partner'} {prova.costoEsterno !== undefined ? `(Costo: €${prova.costoEsterno.toFixed(2)})` : ''}
                              </span>
                            )}
                          </div>

                          {prova.descrizione && (
                            <p className="text-xs text-slate-400 mt-2.5 leading-relaxed bg-white/40 p-2 rounded">
                              {prova.descrizione}
                            </p>
                          )}

                          {prova.limitiRiferimento && prova.limitiRiferimento.length > 0 && (
                            <div className="mt-3 text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                              <div className="font-extrabold text-[9px] uppercase text-slate-550 tracking-wider mb-2 flex items-center gap-1">
                                ⚖️ Limiti di Riferimento & Normative Associati
                              </div>
                              <div className="divide-y divide-slate-100 max-h-36 overflow-y-auto">
                                {prova.limitiRiferimento.map(lim => (
                                  <div key={lim.id} className="py-1 flex items-start justify-between text-[11px] gap-2">
                                    <div className="font-mono font-black text-slate-800 shrink-0">
                                      {lim.valore} <span className="text-slate-400 font-sans font-medium text-[10px]">{lim.unitaMisura}</span>
                                    </div>
                                    <div className="text-right">
                                      <div className="text-emerald-700 font-semibold leading-tight">{lim.norma}</div>
                                      {lim.note && <div className="text-[10px] text-slate-400 italic font-medium">{lim.note}</div>}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {(prova.tipoMetodoCalcolo || prova.formulaCalcolo) && (
                            <div className="mt-2.5 text-xs bg-indigo-50/50 border border-indigo-200 rounded-lg p-2.5 shadow-2xs">
                              <div className="font-extrabold text-[9px] uppercase tracking-wider mb-1.5 flex items-center justify-between gap-1">
                                <span className="flex items-center gap-1 text-indigo-900">
                                  <Calculator className="h-3 w-3" /> Metodo di Calcolo
                                </span>
                                {prova.tipoMetodoCalcolo === 'kjeldahl' && (
                                  <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold border border-indigo-200 text-[10px]">
                                    🔬 Kjeldahl (4 Fasi)
                                  </span>
                                )}
                                {prova.tipoMetodoCalcolo === 'idrocarburi_totali' && (
                                  <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-bold border border-teal-200 text-[10px]">
                                    🧪 Idrocarburi Totali (LOQ/2)
                                  </span>
                                )}
                                {prova.tipoMetodoCalcolo === 'acidi_grassi' && (
                                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold border border-amber-300 text-[10px]">
                                    🧮 FAME 37 (Acidi Grassi)
                                  </span>
                                )}
                                {prova.tipoMetodoCalcolo === 'microbiologia_diluizioni' && (
                                  <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-900 font-bold border border-purple-300 text-[10px]">
                                    🧫 Microbiologia (ISO 7218 + G²)
                                  </span>
                                )}
                                {(!prova.tipoMetodoCalcolo || prova.tipoMetodoCalcolo === 'personalizzato') && prova.formulaCalcolo && (
                                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold border border-emerald-200 text-[10px]">
                                    📐 Formula RdP
                                  </span>
                                )}
                              </div>
                              {prova.formulaCalcolo && (
                                <div className="font-mono text-xs font-black text-indigo-950 bg-white px-2 py-1 rounded border border-indigo-100/80">
                                  {prova.formulaCalcolo}
                                </div>
                              )}
                              {prova.variabiliCalcolo && prova.variabiliCalcolo.length > 0 && (
                                <div className="mt-1.5 flex flex-wrap gap-1 text-[10px]">
                                  {prova.variabiliCalcolo.map((v, i) => (
                                    <span key={i} className="bg-indigo-100/80 text-indigo-900 font-semibold px-1.5 py-0.5 rounded border border-indigo-200/50">
                                      <strong className="font-mono font-black">{v.simbolo}</strong>: {v.descrizione}
                                    </span>
                                  ))}
                                </div>
                              )}
                              {prova.tipoMetodoCalcolo === 'acidi_grassi' && (
                                <div className="mt-2.5 pt-2 border-t border-amber-200 flex items-center justify-between gap-2">
                                  <span className="text-[10px] text-amber-900 font-medium">
                                    Area 1: Taratura 37 Standard FAME
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setStandardAcidiGrassiModalProva(prova);
                                    }}
                                    className="px-2.5 py-1 text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg shadow-2xs transition flex items-center gap-1 cursor-pointer shrink-0"
                                  >
                                    <FlaskConical className="h-3 w-3 text-amber-200" />
                                    <span>Area 1 • Standard</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-100 flex justify-between items-center text-xs">
                          <span className="text-slate-400">Prezzo Tarifa Listino:</span>
                          <span className="text-sm font-extrabold text-emerald-700">€{prova.prezzoListino.toFixed(2)}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                </div>
              ))
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* IMPORT MODAL */}
      <AnimatePresence>
        {showImportModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50/50">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-600">
                    <Download className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800">Importa Prove da Excel</h3>
                    <p className="text-[10px] text-slate-500">Copia e incolla i dati da Google Sheets o Excel</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowImportModal(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-4">
                <div className="bg-blue-50 text-blue-800 p-4 rounded-xl text-xs">
                  <strong className="block mb-1">Struttura richiesta (incluse le intestazioni nella prima riga):</strong>
                  <code className="bg-white px-2 py-1 rounded text-blue-900 font-mono text-[10px] border border-blue-100">
                    nome prova analitica | metodo analitico | standard | categoria (opzionale)
                  </code>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <label className="text-xs font-bold text-slate-700">
                    Categoria Merceologica predefinita per le righe importate:
                  </label>
                  <select
                    value={importCategory}
                    onChange={(e) => setImportCategory(e.target.value)}
                    className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 min-w-[220px]"
                  >
                    {Array.from(new Set([...savedCategories, ...prove.map((p) => p.categoriaMerceologica).filter(Boolean), 'Generale'])).map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  className="w-full h-56 p-3 text-xs font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 resize-none whitespace-pre"
                  placeholder="Incolla qui i dati..."
                  disabled={importSuccessCount > 0}
                />

                {importError && (
                  <div className="p-3 bg-rose-50 text-rose-600 rounded-xl text-xs flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <p>{importError}</p>
                  </div>
                )}
                
                {importSuccessCount > 0 && (
                  <div className="p-3 bg-emerald-50 text-emerald-700 rounded-xl text-xs flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 shrink-0" />
                    <p>
                      <strong>{importSuccessCount}</strong> prove importate con successo!
                      {importSkippedCount > 0 && ` (${importSkippedCount} duplicati già presenti saltati automaticamente).`}
                    </p>
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
                <button
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200 bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  onClick={handleImportProve}
                  disabled={importSuccessCount > 0}
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                >
                  Importa Dati
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODALE VERIFICA E BONIFICA PROVE DUPLICATE */}
      <AnimatePresence>
        {showDuplicateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]"
            >
              <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
                <div>
                  <h3 className="font-extrabold text-sm text-slate-800 uppercase tracking-wider">
                    🔍 Verifica e Bonifica Prove Duplicate
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Controlla eventuali schede con identico Nome, Metodo Analitico e Categoria Merceologica.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDuplicateModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4 text-xs">
                {dedupFeedback && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{dedupFeedback}</span>
                  </div>
                )}

                {duplicateAnalysis.totalDuplicatesToRemove === 0 ? (
                  <div className="p-6 text-center bg-emerald-50/50 border border-emerald-200 rounded-xl space-y-2">
                    <CheckCircle className="h-8 w-8 text-emerald-600 mx-auto" />
                    <p className="font-extrabold text-emerald-950 text-sm">
                      Nessuna prova duplicata rilevata!
                    </p>
                    <p className="text-slate-600 text-xs max-w-md mx-auto">
                      Eventuali prove con lo stesso nome e metodo appartengono a <strong>Categorie Merceologiche / Matrici diverse</strong> (es. Acqua di Rete vs Tamponi) e sono quindi correttamente distinte.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-950 leading-relaxed">
                      Sono stati trovati <strong>{duplicateAnalysis.totalDuplicatesToRemove}</strong> record duplicati distribuiti in{' '}
                      <strong>{duplicateAnalysis.duplicateGroups.length}</strong> {duplicateAnalysis.duplicateGroups.length === 1 ? 'gruppo' : 'gruppi'}.
                      Cliccando <strong>Unifica e Pulisci</strong>, il sistema manterrà la scheda più completa (integrando eventuali limiti, unità di misura o prezzi mancanti) e aggiornerà automaticamente tutti i collegamenti in Pacchetti, Preventivi e Accettazioni.
                    </div>

                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {duplicateAnalysis.duplicateGroups.map((grp) => (
                        <div key={grp.signature} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-extrabold text-slate-800">{grp.winner.nome}</span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black">
                              {grp.duplicatesToRemove.length + 1} copie → 1 scheda
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            Metodo: {grp.winner.metodoAnalitico || 'Non specificato'} • Categoria: {grp.winner.categoriaMerceologica || 'Generale'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>

              <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDuplicateModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-200 hover:bg-slate-300 rounded-xl cursor-pointer"
                >
                  Chiudi
                </button>
                {duplicateAnalysis.totalDuplicatesToRemove > 0 && onDeduplicateProve && (
                  <button
                    type="button"
                    disabled={isDeduplicating}
                    onClick={handleRunDeduplicateProve}
                    className="px-4 py-2 text-xs font-extrabold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {isDeduplicating ? 'Pulizia in corso...' : `🧹 Unifica e Pulisci (${duplicateAnalysis.totalDuplicatesToRemove})`}
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>


      {/* MANAGE CATEGORIES MODAL */}
      <AnimatePresence>
        {showManageCategories && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50/50">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-600">
                    <Settings className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800">Gestione Categorie</h3>
                    <p className="text-[10px] text-slate-500">Modifica o elimina le categorie merceologiche</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowManageCategories(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto max-h-[60vh] space-y-2">
                {dropdownCategorie.map(cat => (
                  <div key={cat} className="flex items-center justify-between p-2 border border-slate-100 rounded-lg hover:bg-slate-50">
                    {manageCatEditId === cat ? (
                      <div className="flex-1 flex gap-2">
                        <input
                          type="text"
                          value={manageCatEditValue}
                          onChange={(e) => setManageCatEditValue(e.target.value)}
                          className="flex-1 px-2 py-1 text-sm border border-emerald-500 rounded focus:outline-none"
                          autoFocus
                        />
                        <button
                          onClick={() => handleUpdateCategory(cat, manageCatEditValue)}
                          className="p-1.5 bg-emerald-100 text-emerald-700 rounded hover:bg-emerald-200 cursor-pointer"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setManageCatEditId(null)}
                          className="p-1.5 bg-slate-100 text-slate-600 rounded hover:bg-slate-200 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="text-sm font-medium text-slate-700 truncate mr-2">{cat}</span>
                        <div className="flex gap-1 shrink-0">
                          <button
                            onClick={() => {
                              setManageCatEditId(cat);
                              setManageCatEditValue(cat);
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                            title="Modifica"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteCategory(cat)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            title="Elimina"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>

              <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end">
                <button
                  onClick={() => setShowManageCategories(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200 bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Chiudi
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>


      {/* MANAGE UNITS MODAL */}
      <AnimatePresence>
        {showManageUnita && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50/50">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-600">
                    <Settings className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800">Gestione Unità di Misura</h3>
                    <p className="text-[10px] text-slate-500">Aggiungi, modifica o elimina le unità di misura</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowManageUnita(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Form per aggiungere una nuova unità */}
              <div className="p-4 bg-emerald-50/30 border-b border-emerald-100">
                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddNuovaUnitaModal();
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    required
                    placeholder="Nuova unità (es. meq/kg, ppb)..."
                    value={inputNuovaUnita}
                    onChange={(e) => setInputNuovaUnita(e.target.value)}
                    className="flex-1 px-3 py-1.5 text-sm border border-slate-200 bg-white rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none font-bold font-mono"
                  />
                  <button
                    type="submit"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-4 py-1.5 text-xs font-bold transition flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs"
                  >
                    <Plus className="h-4 w-4" /> Aggiungi
                  </button>
                </form>
              </div>

              <div className="p-4 overflow-y-auto max-h-[50vh] space-y-2">
                {dropdownUnita.map(u => (
                  <div key={u} className="flex items-center justify-between p-2 border border-slate-100 rounded-lg hover:bg-slate-50">
                    {manageUnitaEditId === u ? (
                      <div className="flex-1 flex gap-2">
                        <input
                          type="text"
                          value={manageUnitaEditValue}
                          onChange={(e) => setManageUnitaEditValue(e.target.value)}
                          className="flex-1 px-2 py-1 text-sm border border-emerald-500 rounded focus:outline-none font-mono font-bold"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleUpdateUnita(u, manageUnitaEditValue);
                            if (e.key === 'Escape') setManageUnitaEditId(null);
                          }}
                        />
                        <button
                          onClick={() => handleUpdateUnita(u, manageUnitaEditValue)}
                          className="p-1.5 bg-emerald-100 text-emerald-700 rounded hover:bg-emerald-200 cursor-pointer"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setManageUnitaEditId(null)}
                          className="p-1.5 bg-slate-100 text-slate-600 rounded hover:bg-slate-200 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="text-sm font-semibold font-mono text-slate-700 truncate mr-2">{u}</span>
                        <div className="flex gap-1 shrink-0">
                          <button
                            onClick={() => {
                              setManageUnitaEditId(u);
                              setManageUnitaEditValue(u);
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                            title="Modifica"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteUnita(u)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            title="Elimina"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>

              <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end">
                <button
                  onClick={() => setShowManageUnita(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200 bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Chiudi
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MANAGE NORMATIVE DI RIFERIMENTO MODAL */}
      <AnimatePresence>
        {showManageNorme && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50/50">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-600">
                    <BookOpen className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800">Elenco Normative & Riferimenti</h3>
                    <p className="text-[10px] text-slate-500">Normative e riferimenti legislativi per i limiti delle prove ({dropdownNorme.length})</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowManageNorme(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Form per aggiungere una nuova norma */}
              <div className="p-4 bg-emerald-50/30 border-b border-emerald-100">
                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddNuovaNormaModal();
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    required
                    placeholder="Nuova norma (es. Reg. UE 2023/915, D.Lgs. 18/2023)..."
                    value={inputNuovaNorma}
                    onChange={(e) => setInputNuovaNorma(e.target.value)}
                    className="flex-1 px-3 py-1.5 text-sm border border-slate-200 bg-white rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none font-semibold text-slate-800"
                  />
                  <button
                    type="submit"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-4 py-1.5 text-xs font-bold transition flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs"
                  >
                    <Plus className="h-4 w-4" /> Aggiungi
                  </button>
                </form>
              </div>

              <div className="p-4 overflow-y-auto max-h-[50vh] space-y-2">
                {dropdownNorme.map(norma => (
                  <div key={norma} className="flex items-center justify-between p-2.5 border border-slate-100 rounded-lg hover:bg-slate-50">
                    {manageNormaEditId === norma ? (
                      <div className="flex-1 flex gap-2">
                        <input
                          type="text"
                          value={manageNormaEditValue}
                          onChange={(e) => setManageNormaEditValue(e.target.value)}
                          className="flex-1 px-2 py-1 text-sm border border-emerald-500 rounded focus:outline-none font-semibold"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleUpdateNorma(norma, manageNormaEditValue);
                            if (e.key === 'Escape') setManageNormaEditId(null);
                          }}
                        />
                        <button
                          onClick={() => handleUpdateNorma(norma, manageNormaEditValue)}
                          className="p-1.5 bg-emerald-100 text-emerald-700 rounded hover:bg-emerald-200 cursor-pointer"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setManageNormaEditId(null)}
                          className="p-1.5 bg-slate-100 text-slate-600 rounded hover:bg-slate-200 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="text-sm font-semibold text-slate-700 truncate mr-2">{norma}</span>
                        <div className="flex gap-1 shrink-0">
                          <button
                            onClick={() => {
                              setManageNormaEditId(norma);
                              setManageNormaEditValue(norma);
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                            title="Modifica"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteNorma(norma)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            title="Elimina"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>

              <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end">
                <button
                  onClick={() => setShowManageNorme(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200 bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Chiudi
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL CONFIGURAZIONE STANDARD DI RIFERIMENTO (AREA 1) */}
      <AnimatePresence>
        {standardAcidiGrassiModalProva && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh]"
            >
              <div className="p-4 overflow-y-auto">
                <AcidiGrassiStandardEditor
                  provaNome={standardAcidiGrassiModalProva.nome}
                  metodoAnalitico={standardAcidiGrassiModalProva.metodoAnalitico}
                  initialStandard={standardAcidiGrassiModalProva.standardAcidiGrassi}
                  onSaveStandard={(updatedStandard) => {
                    onUpdateProva({
                      ...standardAcidiGrassiModalProva,
                      standardAcidiGrassi: updatedStandard
                    });
                  }}
                  onClose={() => setStandardAcidiGrassiModalProva(null)}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
