import React, { useState, useMemo } from 'react';
import {
  MicrobiologiaDiluizioneRow,
  MicrobiologiaDiluizioniConfig,
  MicrobiologiaDiluizioniData,
  DEFAULT_MICROBIOLOGIA_CONFIG,
  DEFAULT_MICROBIOLOGIA_ROWS,
  calculateMicrobiologiaDiluizioni,
  formatDilutionLabel
} from '../utils/microbiologiaDiluizioni';
import { VariableCalcolo } from '../types';
import {
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  RotateCcw,
  Check,
  FlaskConical,
  Info
} from 'lucide-react';

interface MicrobiologiaDiluizioniWizardProps {
  provaNome: string;
  provaMetodo?: string;
  unitaMisura?: string;
  defaultOptions?: Partial<MicrobiologiaDiluizioniConfig>;
  existingData?: MicrobiologiaDiluizioniData;
  onApplyResult: (payload: {
    valoreRilevato: string;
    incertezza?: string;
    formula: string;
    variabili: VariableCalcolo[];
    microbiologiaData: MicrobiologiaDiluizioniData;
  }) => void;
}

export const MicrobiologiaDiluizioniWizard: React.FC<MicrobiologiaDiluizioniWizardProps> = ({
  provaNome,
  provaMetodo,
  unitaMisura,
  defaultOptions,
  existingData,
  onApplyResult
}) => {
  const [config, setConfig] = useState<MicrobiologiaDiluizioniConfig>(() => ({
    ...DEFAULT_MICROBIOLOGIA_CONFIG,
    ...defaultOptions,
    ...(existingData?.config || {}),
    unitaMisura: existingData?.config?.unitaMisura || unitaMisura || defaultOptions?.unitaMisura || 'UFC/g'
  }));

  const [rows, setRows] = useState<MicrobiologiaDiluizioneRow[]>(() => {
    if (existingData?.righe && existingData.righe.length > 0) {
      return existingData.righe;
    }
    return DEFAULT_MICROBIOLOGIA_ROWS.map(r => ({ ...r }));
  });

  const calc = useMemo(() => calculateMicrobiologiaDiluizioni(rows, config), [rows, config]);

  const handleRowChange = (
    esponente: number,
    field: 'piastra1' | 'piastra2' | 'selezione',
    value: string
  ) => {
    setRows(prev =>
      prev.map(r =>
        r.esponente === esponente
          ? { ...r, [field]: value }
          : r
      )
    );
  };

  const handleAddNextDilution = () => {
    const minExp = rows.reduce((min, r) => Math.min(min, r.esponente), 0);
    setRows(prev => [
      ...prev,
      { esponente: minExp - 1, piastra1: '', piastra2: '', selezione: 'auto' }
    ]);
  };

  const handleRemoveDilution = (esponente: number) => {
    if (rows.length <= 2) return;
    setRows(prev => prev.filter(r => r.esponente !== esponente));
  };

  const handleResetRows = () => {
    setRows(DEFAULT_MICROBIOLOGIA_ROWS.map(r => ({ ...r })));
  };

  const handleApply = () => {
    if (!calc.risultatoFormattato) return;

    const variabili: VariableCalcolo[] = [
      { id: 'v_sc', simbolo: 'ΣC', descrizione: 'Somma colonie piastre ritenute', valore: calc.sommaColonie },
      { id: 'v_vol', simbolo: 'V', descrizione: 'Volume inoculo per piastra (mL)', valore: config.volumeInoculoMl },
      { id: 'v_n1', simbolo: 'n1', descrizione: 'Piastre 1ª diluizione ritenuta', valore: calc.n1 },
      { id: 'v_n2', simbolo: 'n2', descrizione: 'Piastre 2ª diluizione ritenuta', valore: calc.n2 }
    ];

    if (calc.diluizioniRitenute.length > 0) {
      variabili.push({
        id: 'v_d1',
        simbolo: 'd1',
        descrizione: `1ª diluizione ritenuta (${formatDilutionLabel(calc.diluizioniRitenute[0])})`,
        valore: Math.pow(10, calc.diluizioniRitenute[0])
      });
    }
    if (calc.testGDiluizioni.applicabile) {
      variabili.push({
        id: 'v_g2',
        simbolo: 'G²',
        descrizione: `Funzione G² proporzionalità (χ² crit. ${calc.testGDiluizioni.chiQuadroCritico}) — ${calc.testGDiluizioni.proporzionale ? 'PROPORZIONALI' : 'NON PROPORZIONALI'}`,
        valore: calc.testGDiluizioni.g2
      });
    }

    onApplyResult({
      valoreRilevato: calc.risultatoFormattato,
      incertezza: calc.incertezzaNonApplicabile ? 'N/A' : undefined,
      formula: calc.formulaEsplicita || 'N = ΣC / [V · (n1 + 0,1 · n2) · d1] (ISO 7218)',
      variabili,
      microbiologiaData: {
        config,
        righe: rows,
        risultatoCalcolato: calc
      }
    });
  };

  const unitLabel = config.unitaMisura || unitaMisura || 'UFC/g';

  return (
    <div className="bg-purple-50/40 border border-purple-200 rounded-xl p-3.5 space-y-3.5 text-left animate-fadeIn">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-purple-200/80">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-purple-600 text-white rounded-lg">
            <FlaskConical className="h-4 w-4" />
          </div>
          <div>
            <h5 className="text-xs font-black text-purple-950 uppercase tracking-wide">
              Calcolatore Microbiologico a Diluizioni Decimali (UNI EN ISO 7218 + Funzione G²)
            </h5>
            <p className="text-[10px] text-purple-800/80 font-medium">
              {provaNome}{provaMetodo ? ` · ${provaMetodo}` : ''} — Media ponderata, arrotondamento 2 cifre significative e test di proporzionalità G²
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleAddNextDilution}
            className="px-2.5 py-1 bg-white hover:bg-purple-100 text-purple-800 border border-purple-300 rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <span>Aggiungi Diluizione</span>
          </button>
          <button
            type="button"
            onClick={handleResetRows}
            className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
            title="Svuota tutti i conteggi"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Pulisci</span>
          </button>
        </div>
      </div>

      {/* Barra Parametri Operativi */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-white p-2.5 rounded-xl border border-purple-150 text-xs">
        <div>
          <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Inoculo V (mL)</label>
          <div className="flex gap-1">
            <input
              type="number"
              step="any"
              min="0.01"
              value={config.volumeInoculoMl}
              onChange={(e) => setConfig(c => ({ ...c, volumeInoculoMl: parseFloat(e.target.value) || 1 }))}
              className="w-full px-2 py-1 text-xs font-mono font-bold border border-slate-300 rounded-lg bg-slate-50 focus:bg-white outline-none"
            />
            <button
              type="button"
              onClick={() => setConfig(c => ({ ...c, volumeInoculoMl: c.volumeInoculoMl === 1 ? 0.1 : 1 }))}
              className="px-1.5 text-[9.5px] font-bold bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 rounded-lg cursor-pointer shrink-0"
              title="Alterna 1 mL / 0,1 mL"
            >
              {config.volumeInoculoMl === 1 ? '0,1' : '1'}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Min Colonie</label>
          <input
            type="number"
            min="1"
            value={config.limiteMinColonie}
            onChange={(e) => setConfig(c => ({ ...c, limiteMinColonie: parseInt(e.target.value, 10) || 10 }))}
            className="w-full px-2 py-1 text-xs font-mono font-bold border border-slate-300 rounded-lg bg-slate-50 focus:bg-white outline-none"
          />
        </div>

        <div>
          <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Max Colonie</label>
          <div className="flex gap-1">
            <input
              type="number"
              min="10"
              value={config.limiteMaxColonie}
              onChange={(e) => setConfig(c => ({ ...c, limiteMaxColonie: parseInt(e.target.value, 10) || 300 }))}
              className="w-full px-2 py-1 text-xs font-mono font-bold border border-slate-300 rounded-lg bg-slate-50 focus:bg-white outline-none"
            />
            <button
              type="button"
              onClick={() => setConfig(c => ({ ...c, limiteMaxColonie: c.limiteMaxColonie === 300 ? 150 : 300 }))}
              className="px-1.5 text-[9.5px] font-bold bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 rounded-lg cursor-pointer shrink-0"
              title="Alterna 300 (CBT) / 150 (Enterobatteri-Lieviti)"
            >
              {config.limiteMaxColonie === 300 ? '150' : '300'}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Confidenza G²</label>
          <select
            value={config.livelloConfidenzaG}
            onChange={(e) => setConfig(c => ({ ...c, livelloConfidenzaG: e.target.value as '95%' | '99%' }))}
            className="w-full px-2 py-1 text-xs font-bold border border-slate-300 rounded-lg bg-slate-50 focus:bg-white outline-none cursor-pointer"
          >
            <option value="95%">95% (χ²=3,841)</option>
            <option value="99%">99% (χ²=6,635)</option>
          </select>
        </div>

        <div>
          <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Output RdP</label>
          <select
            value={config.formatoNotazione}
            onChange={(e) => setConfig(c => ({ ...c, formatoNotazione: e.target.value as 'scientifica' | 'intero' }))}
            className="w-full px-2 py-1 text-xs font-bold border border-slate-300 rounded-lg bg-slate-50 focus:bg-white outline-none cursor-pointer"
          >
            <option value="scientifica">Scientifica (1,9×10⁴)</option>
            <option value="intero">Intero (19000)</option>
          </select>
        </div>
      </div>

      {/* Tabella Inserimento Conteggi per Diluizione Decimale */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[9.5px] font-black uppercase tracking-wider text-slate-500">
              <th className="py-2 px-3 w-28">Diluizione</th>
              <th className="py-2 px-3">Piastra 1 (colonie o IN)</th>
              <th className="py-2 px-3">Piastra 2 (opz. doppio)</th>
              <th className="py-2 px-3 text-center w-28">Somma / Media</th>
              <th className="py-2 px-3 text-center w-32">Stato ISO</th>
              <th className="py-2 px-2 text-center w-28">Selezione</th>
              <th className="py-2 px-2 w-8"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(row => {
              const isRetained = calc.diluizioniRitenute.includes(row.esponente);
              const vals = [row.piastra1, row.piastra2]
                .map(s => (s || '').trim())
                .filter(Boolean);
              const numVals = vals
                .map(s => Number(s.replace(',', '.')))
                .filter(n => !isNaN(n) && n >= 0 && n <= config.limiteMaxColonie);
              const hasIncont = vals.some(s => {
                const u = s.toUpperCase();
                if (u === 'IN' || u === 'TNTC' || u.startsWith('>')) return true;
                const n = Number(s.replace(',', '.'));
                return !isNaN(n) && n > config.limiteMaxColonie;
              });
              const sumStr =
                numVals.length > 0
                  ? `${numVals.reduce((a, b) => a + b, 0)} (x̄ ${(numVals.reduce((a, b) => a + b, 0) / numVals.length).toFixed(1)})`
                  : hasIncont
                    ? `> ${config.limiteMaxColonie}`
                    : '—';

              return (
                <tr
                  key={row.esponente}
                  className={`transition-colors ${
                    row.selezione === 'exclude'
                      ? 'bg-slate-100/70 opacity-60'
                      : isRetained
                        ? 'bg-emerald-50/50'
                        : 'hover:bg-slate-50/60'
                  }`}
                >
                  <td className="py-1.5 px-3 font-mono font-black text-slate-900">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-900 border border-purple-200 text-[11px]">
                        {formatDilutionLabel(row.esponente)}
                      </span>
                      {row.esponente === 0 && (
                        <span className="text-[9px] font-sans font-bold text-slate-400 uppercase">T.Q.</span>
                      )}
                    </div>
                  </td>
                  <td className="py-1.5 px-3">
                    <input
                      type="text"
                      value={row.piastra1}
                      onChange={(e) => handleRowChange(row.esponente, 'piastra1', e.target.value)}
                      placeholder="es. 185 oppure IN"
                      className="w-full px-2 py-1 text-xs font-mono font-bold border border-slate-300 rounded-lg bg-white focus:ring-1 focus:ring-purple-500 focus:border-purple-500 outline-none"
                    />
                  </td>
                  <td className="py-1.5 px-3">
                    <input
                      type="text"
                      value={row.piastra2 || ''}
                      onChange={(e) => handleRowChange(row.esponente, 'piastra2', e.target.value)}
                      placeholder="(opzionale)"
                      className="w-full px-2 py-1 text-xs font-mono font-semibold border border-slate-200 rounded-lg bg-slate-50/70 focus:bg-white focus:ring-1 focus:ring-purple-500 outline-none"
                    />
                  </td>
                  <td className="py-1.5 px-3 text-center font-mono text-[11px] font-bold text-slate-700">
                    {sumStr}
                  </td>
                  <td className="py-1.5 px-3 text-center">
                    {row.selezione === 'exclude' ? (
                      <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-slate-200 text-slate-600">
                        Esclusa
                      </span>
                    ) : isRetained ? (
                      <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                        ✓ Ritenuta
                      </span>
                    ) : hasIncont ? (
                      <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                        &gt; {config.limiteMaxColonie} (IN)
                      </span>
                    ) : vals.length > 0 ? (
                      <span className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-slate-100 text-slate-500">
                        Non usata
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-300">—</span>
                    )}
                  </td>
                  <td className="py-1.5 px-2 text-center">
                    <select
                      value={row.selezione || 'auto'}
                      onChange={(e) => handleRowChange(row.esponente, 'selezione', e.target.value)}
                      className="px-1.5 py-1 text-[10px] font-bold border border-slate-200 rounded-md bg-white text-slate-700 cursor-pointer"
                    >
                      <option value="auto">Auto ISO</option>
                      <option value="include">Forza Sì</option>
                      <option value="exclude">Escludi</option>
                    </select>
                  </td>
                  <td className="py-1.5 px-2 text-center">
                    {rows.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveDilution(row.esponente)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition cursor-pointer"
                        title="Rimuovi riga diluizione"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Risultati Live: Media Ponderata ISO 7218 + Test Proporzionalità Funzione G² */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Card 1: Risultato ISO 7218 */}
        <div className="bg-white border border-indigo-200 rounded-xl p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-800">
              Risultato ISO 7218 (2 Cifre Significative)
            </span>
            {calc.casoISO !== 'vuoto' && (
              <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                ΣC = {calc.sommaColonie}
              </span>
            )}
          </div>

          {calc.casoISO === 'vuoto' ? (
            <div className="py-4 text-center text-xs text-slate-400 font-medium">
              Inserisci i conteggi delle colonie nella tabella per calcolare il risultato e la funzione G².
            </div>
          ) : (
            <>
              <div className="flex items-baseline gap-2.5 bg-indigo-50/70 border border-indigo-200 rounded-xl px-3 py-2">
                <span className="text-xl font-black font-mono text-indigo-950">
                  {calc.risultatoFormattato}
                </span>
                <span className="text-xs font-extrabold text-indigo-700">{unitLabel}</span>
                {calc.risultatoAlternativo && calc.risultatoAlternativo !== calc.risultatoFormattato && (
                  <span className="text-[10.5px] font-mono text-slate-500 ml-auto">
                    (= {calc.risultatoAlternativo} {unitLabel})
                  </span>
                )}
              </div>
              {calc.formulaEsplicita && (
                <div className="font-mono text-[10px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 break-all">
                  {calc.formulaEsplicita}
                </div>
              )}
              <p className="text-[10.5px] text-slate-600 leading-snug flex items-start gap-1.5">
                <Info className="h-3.5 w-3.5 text-indigo-500 shrink-0 mt-0.5" />
                <span>{calc.notaISO}</span>
              </p>
              {calc.incertezzaPoissonIndicativa && (
                <div className="text-[10px] font-mono text-slate-500 bg-slate-50 rounded px-2 py-1 border border-slate-150">
                  Rif. Poisson (solo Quaderno): <strong className="text-slate-700">{calc.incertezzaPoissonIndicativa}</strong>
                </div>
              )}
            </>
          )}
        </div>

        {/* Card 2: Funzione G² di Proporzionalità tra Diluizioni */}
        <div
          className={`rounded-xl p-3 border space-y-2 ${
            !calc.testGDiluizioni.applicabile
              ? 'bg-white border-slate-200'
              : calc.testGDiluizioni.proporzionale
                ? 'bg-emerald-50/60 border-emerald-300'
                : 'bg-rose-50/70 border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-800">
              Funzione G² · Proporzionalità Diluizioni
            </span>
            {calc.testGDiluizioni.applicabile ? (
              calc.testGDiluizioni.proporzionale ? (
                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9.5px] font-black flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" />
                  PROPORZIONALI
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[9.5px] font-black flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" />
                  NON PROPORZIONALI
                </span>
              )
            ) : (
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[9.5px] font-bold">
                In attesa di 2 diluizioni
              </span>
            )}
          </div>

          {calc.testGDiluizioni.applicabile ? (
            <>
              <div className="grid grid-cols-4 gap-1.5 text-center">
                <div className="bg-white/90 border border-slate-200 rounded-lg p-1.5">
                  <div className="text-[8.5px] font-bold uppercase text-slate-400">G² Calc.</div>
                  <div className={`font-mono text-sm font-black ${calc.testGDiluizioni.proporzionale ? 'text-emerald-800' : 'text-rose-700'}`}>
                    {calc.testGDiluizioni.g2.toFixed(3)}
                  </div>
                </div>
                <div className="bg-white/90 border border-slate-200 rounded-lg p-1.5">
                  <div className="text-[8.5px] font-bold uppercase text-slate-400">χ² ({calc.testGDiluizioni.livelloConfidenza})</div>
                  <div className="font-mono text-sm font-black text-slate-800">
                    {calc.testGDiluizioni.chiQuadroCritico.toFixed(3)}
                  </div>
                </div>
                <div className="bg-white/90 border border-slate-200 rounded-lg p-1.5">
                  <div className="text-[8.5px] font-bold uppercase text-slate-400">p-value</div>
                  <div className="font-mono text-sm font-bold text-slate-700">
                    {calc.testGDiluizioni.pValue !== null ? calc.testGDiluizioni.pValue.toFixed(3) : '—'}
                  </div>
                </div>
                <div className="bg-white/90 border border-slate-200 rounded-lg p-1.5">
                  <div className="text-[8.5px] font-bold uppercase text-slate-400">Rapp. d₁/d₂</div>
                  <div className="font-mono text-sm font-bold text-indigo-800">
                    {calc.testGDiluizioni.rapportoDiluizioni !== null ? `${calc.testGDiluizioni.rapportoDiluizioni}×` : '—'}
                  </div>
                </div>
              </div>

              {/* Tabella Osservato vs Atteso */}
              <div className="bg-white/90 border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-[10px] font-mono">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="py-1 px-2 text-left">Diluizione</th>
                      <th className="py-1 px-2 text-right">Osservato (Oᵢ)</th>
                      <th className="py-1 px-2 text-right">Atteso (Eᵢ)</th>
                      <th className="py-1 px-2 text-right">2·Oᵢ·ln(Oᵢ/Eᵢ)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {calc.testGDiluizioni.dettaglio.map(d => (
                      <tr key={d.etichetta}>
                        <td className="py-1 px-2 font-bold text-slate-800">{d.etichetta}</td>
                        <td className="py-1 px-2 text-right font-bold text-slate-900">{d.osservato}</td>
                        <td className="py-1 px-2 text-right text-slate-600">{d.atteso.toFixed(2)}</td>
                        <td className="py-1 px-2 text-right text-slate-700">{d.contributoG2.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className={`text-[10px] leading-snug font-semibold ${calc.testGDiluizioni.proporzionale ? 'text-emerald-900' : 'text-rose-900'}`}>
                {calc.testGDiluizioni.messaggio}
              </p>

              {/* Eventuale G² globale su tutte le piastre se presenti duplicati */}
              {calc.testGPiastre.applicabile && calc.testGPiastre.gradiLiberta > calc.testGDiluizioni.gradiLiberta && (
                <div className={`text-[9.5px] px-2 py-1 rounded-lg border font-semibold ${calc.testGPiastre.proporzionale ? 'bg-emerald-100/60 border-emerald-200 text-emerald-900' : 'bg-amber-100/70 border-amber-300 text-amber-950'}`}>
                  G² globale piastre (inclusi duplicati, g.l. = {calc.testGPiastre.gradiLiberta}):{' '}
                  <strong className="font-mono">{calc.testGPiastre.g2.toFixed(3)}</strong> vs χ² ={' '}
                  <strong className="font-mono">{calc.testGPiastre.chiQuadroCritico.toFixed(3)}</strong> →{' '}
                  {calc.testGPiastre.proporzionale ? 'Omogenee' : 'Dispersione tra duplicati'}
                </div>
              )}
            </>
          ) : (
            <p className="text-[10.5px] text-slate-500 leading-relaxed py-2">
              {calc.testGDiluizioni.messaggio}
              <br />
              <span className="font-mono text-[9.5px] text-slate-400">
                Formula: G² = 2 · Σ Oᵢ · ln(Oᵢ / Eᵢ) ≤ χ² ({config.livelloConfidenzaG})
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Footer Pulsante Applica al Rapporto di Prova */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-purple-200/80">
        <div className="text-[10px] text-slate-500 font-medium">
          {calc.incertezzaNonApplicabile && calc.casoISO !== 'vuoto'
            ? 'ℹ️ Trattandosi di stima o soglia (< / >), l\'incertezza verrà impostata automaticamente a N/A.'
            : 'Il risultato arrotondato a 2 cifre significative e tutti i conteggi verranno salvati nel Quaderno di Laboratorio.'}
        </div>
        <button
          type="button"
          disabled={!calc.risultatoFormattato}
          onClick={handleApply}
          className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-45 disabled:cursor-not-allowed text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
        >
          <Check className="h-4 w-4" />
          <span>Applica Risultato ({calc.risultatoFormattato || '—'} {unitLabel}) al RdP</span>
        </button>
      </div>
    </div>
  );
};
