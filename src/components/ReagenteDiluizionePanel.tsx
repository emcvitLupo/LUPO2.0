import React, { useState } from 'react';
import { PreparazioneDiluizioneReagente, Reagente } from '../types';
import { calculateDilutionC2 } from '../utils/reagentarioValuation';
import { ChevronDown, ChevronUp, FlaskConical, Calculator, Check, Trash2 } from 'lucide-react';

interface ReagenteDiluizionePanelProps {
  value: PreparazioneDiluizioneReagente;
  onChange: (next: PreparazioneDiluizioneReagente) => void;
  reagentiDisponibili: Reagente[];
  onApplyFinalVolumeToBottle?: (volumeStr: string, unitaStr: string) => void;
  onApplyExpiryToBottle?: (scadenzaIso: string) => void;
}

const CONC_UNITS = ['mg/L', 'µg/mL', 'µg/L', 'ng/mL', 'g/L', '% p/p', '% v/v', 'mol/L (M)', 'N', 'ppm', 'ppb'];
const VOL_IN_UNITS = ['mL', 'µL', 'L', 'g', 'mg'];
const VOL_OUT_UNITS = ['mL', 'L', 'µL', 'g', 'kg'];

export const createEmptyDiluizione = (): PreparazioneDiluizioneReagente => ({
  attiva: false,
  reagenteMadreId: '',
  reagenteMadreNome: '',
  reagenteMadreLotto: '',
  reagenteMadreScadenza: '',
  concentrazioneIniziale: '',
  unitaConcentrazione: 'µg/mL',
  volumePrelevato: '',
  unitaVolumePrelevato: 'mL',
  solventeId: '',
  solventeNome: '',
  solventeLotto: '',
  solventeScadenza: '',
  volumeFinale: '',
  unitaVolumeFinale: 'mL',
  fattoreDiluizione: '',
  concentrazioneFinale: '',
  unitaConcentrazioneFinale: 'µg/mL',
  dataPreparazione: new Date().toISOString().split('T')[0],
  scadenzaSoluzione: '',
  operatorePreparazione: '',
  vetreriaStrumenti: '',
  notePreparazione: ''
});

export const ReagenteDiluizionePanel: React.FC<ReagenteDiluizionePanelProps> = ({
  value,
  onChange,
  reagentiDisponibili,
  onApplyFinalVolumeToBottle,
  onApplyExpiryToBottle
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(Boolean(value?.attiva));

  const updateField = (patch: Partial<PreparazioneDiluizioneReagente>, autoRecalc = false) => {
    const merged: PreparazioneDiluizioneReagente = {
      ...value,
      ...patch,
      attiva: true
    };
    if (autoRecalc) {
      const calc = calculateDilutionC2({
        concentrazioneIniziale: merged.concentrazioneIniziale,
        volumePrelevato: merged.volumePrelevato,
        unitaVolumePrelevato: merged.unitaVolumePrelevato,
        volumeFinale: merged.volumeFinale,
        unitaVolumeFinale: merged.unitaVolumeFinale
      });
      if (calc.valid) {
        merged.fattoreDiluizione = calc.fattoreFormattato || '';
        if (calc.concentrazioneFinale !== undefined) {
          merged.concentrazioneFinale = calc.concentrazioneFinale;
        }
      } else {
        merged.fattoreDiluizione = '';
      }
      if (patch.unitaConcentrazione && !patch.unitaConcentrazioneFinale) {
        merged.unitaConcentrazioneFinale = patch.unitaConcentrazione;
      }
    }
    onChange(merged);
  };

  const liveCalc = calculateDilutionC2({
    concentrazioneIniziale: value.concentrazioneIniziale,
    volumePrelevato: value.volumePrelevato,
    unitaVolumePrelevato: value.unitaVolumePrelevato,
    volumeFinale: value.volumeFinale,
    unitaVolumeFinale: value.unitaVolumeFinale
  });

  const handleSelectMadre = (reagId: string) => {
    if (!reagId) {
      updateField({ reagenteMadreId: '' });
      return;
    }
    const found = reagentiDisponibili.find(r => r.id === reagId);
    if (!found) return;
    updateField({
      reagenteMadreId: found.id,
      reagenteMadreNome: found.nome,
      reagenteMadreLotto: found.lotto || '',
      reagenteMadreScadenza: found.dataNuovaScadenza || found.dataScadenzaChiusa || found.dataScadenza || ''
    });
  };

  const handleSelectSolvente = (reagId: string) => {
    if (!reagId) {
      updateField({ solventeId: '' });
      return;
    }
    const found = reagentiDisponibili.find(r => r.id === reagId);
    if (!found) return;
    updateField({
      solventeId: found.id,
      solventeNome: found.nome,
      solventeLotto: found.lotto || '',
      solventeScadenza: found.dataNuovaScadenza || found.dataScadenzaChiusa || found.dataScadenza || ''
    });
  };

  const handleClear = () => {
    onChange(createEmptyDiluizione());
    setIsOpen(false);
  };

  const summaryBadge =
    value.attiva && (value.concentrazioneFinale || value.fattoreDiluizione || value.solventeNome)
      ? [
          value.fattoreDiluizione ? value.fattoreDiluizione.split(' ')[0] : null,
          value.concentrazioneFinale
            ? `${value.concentrazioneFinale} ${value.unitaConcentrazioneFinale || value.unitaConcentrazione || ''}`.trim()
            : null,
          value.solventeNome ? `in ${value.solventeNome}` : null
        ]
          .filter(Boolean)
          .join(' · ')
      : null;

  return (
    <div className="border border-cyan-200 bg-cyan-50/35 rounded-xl overflow-hidden">
      {/* Header cliccabile (Scheda a Scomparsa) */}
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-cyan-50/80 transition cursor-pointer"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <div className="p-1.5 bg-cyan-100 text-cyan-800 rounded-lg border border-cyan-200">
            <FlaskConical className="h-3.5 w-3.5" />
          </div>
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-950 block">
              Preparazione Diluizione / Soluzione di Lavoro (Opzionale)
            </span>
            <span className="text-[10px] text-cyan-800/80 font-medium block">
              Clicca per registrare diluizioni da standard madre, solventi utilizzati, lotti e nuova concentrazione (es. 1 mL VOC → 10 mL in Metanolo)
            </span>
          </div>
          {summaryBadge && (
            <span className="px-2 py-0.5 bg-cyan-600 text-white rounded-full text-[10px] font-bold font-mono">
              {summaryBadge}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-cyan-800 shrink-0">
          <span className="text-[10px] font-bold uppercase hidden sm:inline">
            {isOpen ? 'Nascondi' : 'Apri Scheda'}
          </span>
          {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </div>
      </button>

      {/* Contenuto espandibile */}
      {isOpen && (
        <div className="p-4 border-t border-cyan-200 bg-white/90 space-y-4">
          {/* 1. Standard / Reagente Madre */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-700">
                1. Standard / Reagente Madre (Soluto di partenza — C₁, V₁)
              </span>
              {reagentiDisponibili.length > 0 && (
                <select
                  value={value.reagenteMadreId || ''}
                  onChange={e => handleSelectMadre(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-[11px] font-semibold text-slate-700 max-w-[260px]"
                  title="Seleziona un flacone già presente in Reagentario per precompilare nome, lotto e scadenza"
                >
                  <option value="">-- Preleva da Reagentario (opz.) --</option>
                  {reagentiDisponibili.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.nome} {r.lotto ? `[Lotto ${r.lotto}]` : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div className="md:col-span-5">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Nome Standard / Reagente Madre
                </label>
                <input
                  type="text"
                  placeholder="es. Standard VOC Mix 2000 µg/mL"
                  value={value.reagenteMadreNome || ''}
                  onChange={e => updateField({ reagenteMadreNome: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Lotto Madre
                </label>
                <input
                  type="text"
                  placeholder="es. A0192837"
                  value={value.reagenteMadreLotto || ''}
                  onChange={e => updateField({ reagenteMadreLotto: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Scadenza Madre
                </label>
                <input
                  type="date"
                  value={value.reagenteMadreScadenza || ''}
                  onChange={e => updateField({ reagenteMadreScadenza: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Concentrazione Iniziale (C₁)
                </label>
                <input
                  type="text"
                  placeholder="es. 2000"
                  value={value.concentrazioneIniziale || ''}
                  onChange={e => updateField({ concentrazioneIniziale: e.target.value }, true)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Unità C₁
                </label>
                <select
                  value={value.unitaConcentrazione || 'µg/mL'}
                  onChange={e => updateField({ unitaConcentrazione: e.target.value }, true)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold"
                >
                  {CONC_UNITS.map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Volume / Qty Prelevata (V₁)
                </label>
                <input
                  type="text"
                  placeholder="es. 1"
                  value={value.volumePrelevato || ''}
                  onChange={e => updateField({ volumePrelevato: e.target.value }, true)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Unità V₁
                </label>
                <select
                  value={value.unitaVolumePrelevato || 'mL'}
                  onChange={e => updateField({ unitaVolumePrelevato: e.target.value }, true)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold"
                >
                  {VOL_IN_UNITS.map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 2. Solvente / Diluente Utilizzato */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-700">
                2. Solvente / Matrice di Diluizione Utilizzato
              </span>
              {reagentiDisponibili.length > 0 && (
                <select
                  value={value.solventeId || ''}
                  onChange={e => handleSelectSolvente(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-[11px] font-semibold text-slate-700 max-w-[260px]"
                  title="Seleziona il solvente già presente in Reagentario (es. Metanolo HPLC) per collegarne lotto e scadenza"
                >
                  <option value="">-- Preleva Solvente dal Reagentario (opz.) --</option>
                  {reagentiDisponibili.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.nome} {r.lotto ? `[Lotto ${r.lotto}]` : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div className="md:col-span-5">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Solvente / Diluente (es. Metanolo HPLC, Acqua Ultrapura)
                </label>
                <input
                  type="text"
                  placeholder="es. Metanolo grado HPLC"
                  value={value.solventeNome || ''}
                  onChange={e => updateField({ solventeNome: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Lotto Solvente
                </label>
                <input
                  type="text"
                  placeholder="es. M25089"
                  value={value.solventeLotto || ''}
                  onChange={e => updateField({ solventeLotto: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Scadenza Solvente
                </label>
                <input
                  type="date"
                  value={value.solventeScadenza || ''}
                  onChange={e => updateField({ solventeScadenza: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                />
              </div>
            </div>
          </div>

          {/* 3. Volume Finale & Calcolo Automatico Nuova Concentrazione (C2 = C1 * V1 / V2) */}
          <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                <Calculator className="h-3.5 w-3.5 text-emerald-700" />
                3. Soluzione Finale Preparata (V₂ &amp; Nuova Concentrazione C₂ = C₁ · V₁ / V₂)
              </span>
              {liveCalc.valid && liveCalc.fattoreFormattato && (
                <span className="px-2 py-0.5 bg-emerald-600 text-white rounded-md text-[10px] font-mono font-bold">
                  Fattore Diluizione: {liveCalc.fattoreFormattato}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              <div className="md:col-span-3">
                <label className="block text-[10px] font-bold uppercase text-emerald-900 mb-1">
                  Volume / Qty Finale (V₂)
                </label>
                <input
                  type="text"
                  placeholder="es. 10"
                  value={value.volumeFinale || ''}
                  onChange={e => updateField({ volumeFinale: e.target.value }, true)}
                  className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-mono font-bold text-slate-900"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-bold uppercase text-emerald-900 mb-1">
                  Unità V₂
                </label>
                <select
                  value={value.unitaVolumeFinale || 'mL'}
                  onChange={e => updateField({ unitaVolumeFinale: e.target.value }, true)}
                  className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-semibold"
                >
                  {VOL_OUT_UNITS.map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-4">
                <label className="block text-[10px] font-bold uppercase text-emerald-900 mb-1">
                  Nuova Concentrazione Finale (C₂)
                </label>
                <input
                  type="text"
                  placeholder="Calcolata automaticamente (modificabile)"
                  value={value.concentrazioneFinale || ''}
                  onChange={e => updateField({ concentrazioneFinale: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-emerald-400 rounded-lg text-xs font-mono font-black text-emerald-950"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-[10px] font-bold uppercase text-emerald-900 mb-1">
                  Unità C₂
                </label>
                <select
                  value={value.unitaConcentrazioneFinale || value.unitaConcentrazione || 'µg/mL'}
                  onChange={e => updateField({ unitaConcentrazioneFinale: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-semibold"
                >
                  {CONC_UNITS.map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
            </div>

            {liveCalc.incompatibileUnita && (
              <p className="text-[10.5px] text-amber-800 font-semibold">
                Nota: le unità di V₁ ({value.unitaVolumePrelevato}) e V₂ ({value.unitaVolumeFinale}) sono di grandezze diverse (es. massa/volume); inserisci manualmente la concentrazione finale C₂.
              </p>
            )}

            {onApplyFinalVolumeToBottle && value.volumeFinale && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onApplyFinalVolumeToBottle(value.volumeFinale || '', value.unitaVolumeFinale || 'mL')}
                  className="px-3 py-1.5 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Check className="h-3.5 w-3.5" />
                  Applica {value.volumeFinale} {value.unitaVolumeFinale || 'mL'} come Quantità Iniziale &amp; Disponibile del flacone
                </button>
              </div>
            )}
          </div>

          {/* 4. Tracciabilità Preparazione (ISO/IEC 17025) */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-3">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Data Preparazione
              </label>
              <input
                type="date"
                value={value.dataPreparazione || ''}
                onChange={e => updateField({ dataPreparazione: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
              />
            </div>
            <div className="md:col-span-3">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[10px] font-bold uppercase text-slate-500">
                  Scadenza Soluzione Diluita
                </label>
                {onApplyExpiryToBottle && value.scadenzaSoluzione && (
                  <button
                    type="button"
                    onClick={() => onApplyExpiryToBottle(value.scadenzaSoluzione || '')}
                    className="text-[9.5px] font-bold text-indigo-600 hover:underline cursor-pointer"
                    title="Copia questa data nella scadenza principale del flacone"
                  >
                    Copia su flacone
                  </button>
                )}
              </div>
              <input
                type="date"
                value={value.scadenzaSoluzione || ''}
                onChange={e => updateField({ scadenzaSoluzione: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Operatore Preparazione
              </label>
              <input
                type="text"
                placeholder="es. Dott.ssa Bianchi"
                value={value.operatorePreparazione || ''}
                onChange={e => updateField({ operatorePreparazione: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Vetreria / Strumentazione Tarata
              </label>
              <input
                type="text"
                placeholder="es. Matraccio 10 mL Cl. A, Pipetta 1 mL"
                value={value.vetreriaStrumenti || ''}
                onChange={e => updateField({ vetreriaStrumenti: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <div className="md:col-span-12">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Note Preparazione &amp; Conservazione (ISO 17025)
              </label>
              <input
                type="text"
                placeholder="es. Trasferito in vial ambrata con tappo PTFE, conservare a -20°C al riparo dalla luce"
                value={value.notePreparazione || ''}
                onChange={e => updateField({ notePreparazione: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
              />
            </div>
          </div>

          {value.attiva && (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleClear}
                className="px-3 py-1 text-[10.5px] font-bold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg inline-flex items-center gap-1 cursor-pointer transition"
              >
                <Trash2 className="h-3 w-3" />
                Svuota e rimuovi scheda diluizione
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
