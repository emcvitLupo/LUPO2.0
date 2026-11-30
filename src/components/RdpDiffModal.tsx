import React, { useState, useEffect, useMemo } from 'react';
import { AccettazioneCampione, RevisioneRDP, Operator, Prova, Client } from '../types';
import { computeRdpDiff } from '../utils/rdpDiff';
import { getTechnicalSigners, verifyOperatorPassword } from '../utils/limsHelpers';
import { getOperatorQualificationLabel } from '../utils/operatorSanitizer';
import { X, CheckCircle2, AlertTriangle, ArrowRight, ShieldCheck, FileText, Filter, RotateCcw, History, Printer } from 'lucide-react';

interface RdpDiffModalProps {
  isOpen: boolean;
  onClose: () => void;
  accettazione: AccettazioneCampione | null;
  snapshotConfronto?: RevisioneRDP | null;
  operators: Operator[];
  prove?: Prova[];
  clients?: Client[];
  currentUser?: string;
  onApproveRevision?: (accettazioneId: string, operatore: string, motivo: string, tipologia: string) => void;
  onCancelRevisionBozza?: (accettazioneId: string, operatore?: string) => void;
  onOpenPrintRdp?: (accettazioneId: string) => void;
}

export const RdpDiffModal: React.FC<RdpDiffModalProps> = ({
  isOpen,
  onClose,
  accettazione,
  snapshotConfronto,
  operators,
  prove = [],
  clients = [],
  currentUser,
  onApproveRevision,
  onCancelRevisionBozza,
  onOpenPrintRdp,
}) => {
  const technicalResponsibles = useMemo(() => getTechnicalSigners(operators), [operators]);
  const [selectedSezione, setSelectedSezione] = useState<string>('Tutte');
  const [approvingOperator, setApprovingOperator] = useState<string>(() => {
    if (currentUser && operators.some(o => o.nome === currentUser)) return currentUser;
    return getTechnicalSigners(operators)[0]?.nome || '';
  });
  const [operatorPin, setOperatorPin] = useState<string>('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [isApproving, setIsApproving] = useState<boolean>(false);
  const [openPrintAfterApprove, setOpenPrintAfterApprove] = useState<boolean>(true);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string>('');
  const [confirmCancelBozza, setConfirmCancelBozza] = useState<boolean>(false);

  const storicoList = accettazione?.storicoRevisioni || [];

  useEffect(() => {
    if (snapshotConfronto) {
      setSelectedSnapshotId(snapshotConfronto.id);
    } else if (storicoList.length > 0) {
      setSelectedSnapshotId(storicoList[storicoList.length - 1].id);
    } else {
      setSelectedSnapshotId('');
    }
    setConfirmCancelBozza(false);
    setPinError(null);
  }, [accettazione?.id, snapshotConfronto, storicoList.length]);

  if (!isOpen || !accettazione) return null;

  // Determine comparison target
  const oldSnapshot: RevisioneRDP | undefined =
    snapshotConfronto ||
    storicoList.find(s => s.id === selectedSnapshotId) ||
    (storicoList.length > 0 ? storicoList[storicoList.length - 1] : undefined);

  if (!oldSnapshot) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
        <div className="bg-white rounded-3xl p-8 max-w-md w-full text-center space-y-4 shadow-2xl border border-slate-100">
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl w-fit mx-auto">
            <FileText className="h-8 w-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-850">Nessuna Revisione Precedente</h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            Questo Rapporto di Prova ({accettazione.codiceAccettazione}) è attualmente in <strong>Emissione Originale (Rev. 00)</strong>. Non ci sono revisioni precedenti con cui effettuare il confronto.
          </p>
          <button
            onClick={onClose}
            className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs uppercase tracking-wider transition-colors cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      </div>
    );
  }

  const diffResult = computeRdpDiff(oldSnapshot, accettazione, prove, clients);
  const revVecchia = String(oldSnapshot.numeroRevisione).padStart(2, '0');
  const revNuova = String(accettazione.revisioneCorrente ?? 1).padStart(2, '0');

  const filteredItems = selectedSezione === 'Tutte'
    ? diffResult.items
    : diffResult.items.filter(i => i.sezione === selectedSezione);

  const sezioni = ['Tutte', 'Dati Anagrafici', 'Parametri Analitici', 'Dati Campione', 'Note e Conformità', 'Firmatari e Date'];

  const handleConfirmApproval = () => {
    if (!onApproveRevision || !approvingOperator) {
      setPinError('Seleziona il responsabile firmatario.');
      return;
    }

    if (!operatorPin.trim()) {
      setPinError('⚠️ Inserisci la password/PIN operatore per convalidare la firma.');
      return;
    }

    if (!verifyOperatorPassword(approvingOperator, operatorPin, operators)) {
      setPinError('⚠️ Password / PIN Operatore non corretto. Inserisci la password per autorizzare la firma.');
      return;
    }

    setPinError(null);
    setIsApproving(true);
    onApproveRevision(
      accettazione.id,
      approvingOperator,
      accettazione.revisioneMotivo || 'Revisione controllata approvata',
      accettazione.tipologiaRevisione || 'Rettifica valore analitico / ricalcolo'
    );
    setIsApproving(false);
    const shouldOpenPrint = openPrintAfterApprove && Boolean(onOpenPrintRdp);
    const targetAccId = accettazione.id;
    onClose();
    if (shouldOpenPrint && onOpenPrintRdp) {
      setTimeout(() => onOpenPrintRdp(targetAccId), 120);
    }
  };

  const handlePrintAuditDiffSheet = () => {
    const escapeHtml = (s: string) =>
      String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const rowsHtml = diffResult.items.length > 0
      ? diffResult.items
          .map(
            (it) => `
          <tr>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;font-weight:700;color:#0f172a;">
              ${escapeHtml(it.campo)}
              <div style="font-size:9px;color:#64748b;text-transform:uppercase;margin-top:2px;">${escapeHtml(it.sezione)}</div>
            </td>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;background:#fef2f2;color:#991b1b;text-decoration:line-through;">${escapeHtml(it.vecchioValore)}</td>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;background:#ecfdf5;color:#065f46;font-weight:700;">${escapeHtml(it.nuovoValore)}</td>
            <td style="padding:7px 9px;border:1px solid #cbd5e1;text-align:center;font-size:10px;text-transform:uppercase;font-weight:700;">${escapeHtml(it.tipoModifica)}</td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="4" style="padding:14px;border:1px solid #cbd5e1;text-align:center;color:#64748b;">Nessuna variazione rilevata rispetto a Rev. ${revVecchia}.</td></tr>`;

    const win = window.open('', '_blank', 'width=980,height=900,scrollbars=yes');
    if (!win) return;
    win.document.open();
    win.document.write(`<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>Foglio_Diff_Revisione_${escapeHtml(accettazione.codiceAccettazione)}_Rev${revNuova}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: Inter, system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; font-size: 11px; line-height: 1.4; }
    .hdr { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; }
    .badge { display: inline-block; background: #eef2ff; border: 1px solid #c7d2fe; color: #3730a3; padding: 2px 8px; border-radius: 6px; font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; margin-bottom: 14px; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 8px 9px; text-align: left; text-transform: uppercase; font-size: 9.5px; letter-spacing: 0.04em; color: #334155; }
    .foot { margin-top: 18px; border-top: 1px dashed #cbd5e1; padding-top: 10px; font-size: 9.5px; color: #475569; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <span class="badge">ISO/IEC 17025 §7.8.8 · Fascicolo Qualità</span>
      <h1 style="margin:6px 0 0;font-size:16px;">Verbale di Confronto Revisioni RdP (Prima → Dopo)</h1>
    </div>
    <div style="text-align:right;font-family:monospace;">
      <div style="font-weight:800;font-size:13px;">${escapeHtml(accettazione.codiceAccettazione)}</div>
      <div style="font-size:10px;color:#475569;">Confronto Rev. ${revVecchia} → Rev. ${revNuova} (${escapeHtml(accettazione.statoRevisione || 'Vigente')})</div>
    </div>
  </div>
  <div class="meta">
    <div><strong>Campione:</strong> ${escapeHtml(accettazione.descrizioneCampione || 'N/D')}</div>
    <div><strong>Tipologia Revisione:</strong> ${escapeHtml(accettazione.tipologiaRevisione || 'Non specificata')}</div>
    <div><strong>Motivazione:</strong> ${escapeHtml(accettazione.revisioneMotivo || 'Non specificata')}</div>
    <div><strong>Firmatario Tecnico:</strong> ${escapeHtml(accettazione.firmatarioTecnico || 'Da approvare')} · ${escapeHtml(accettazione.dataRevisione || new Date().toLocaleDateString('it-IT'))}</div>
  </div>
  <p style="margin:0 0 8px;font-weight:700;">${escapeHtml(diffResult.riepilogoTestuale)}</p>
  <table>
    <thead>
      <tr>
        <th style="width:28%;">Campo / Parametro</th>
        <th style="width:30%;">Prima (Rev. ${revVecchia})</th>
        <th style="width:30%;">Dopo (Rev. ${revNuova})</th>
        <th style="width:12%;text-align:center;">Esito</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="foot">
    <span>Documento ad uso interno qualità · Laboratorio Chimico Merceologico — Agenzia per lo Sviluppo</span>
    <span>Generato il ${new Date().toLocaleString('it-IT')}</span>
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-2 sm:p-5 overflow-y-auto animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-5xl w-full flex flex-col max-h-[94vh] overflow-hidden">
        
        {/* HEADER */}
        <div className="p-6 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-[10px] font-black uppercase tracking-widest rounded-md">
                ISO/IEC 17025 §7.8.8
              </span>
              <span className="text-xs text-slate-400 font-mono">
                {accettazione.codiceAccettazione}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white tracking-tight flex items-center gap-2.5">
              Confronto Revisioni & Diff
              <span className="flex items-center gap-1.5 text-xs font-mono font-bold bg-slate-800 px-3 py-1 rounded-xl border border-slate-700 text-slate-300">
                <span>Rev. {revVecchia}</span>
                <ArrowRight className="h-3 w-3 text-indigo-400" />
                <span className="text-indigo-300 font-black">Rev. {revNuova}</span>
              </span>
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* METADATI REVISIONE & SOMMARIO */}
        <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 text-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-slate-700">Tipologia Revisione:</span>
              <span className="px-2.5 py-0.5 bg-indigo-100 text-indigo-800 font-semibold rounded-lg text-[11px]">
                {accettazione.tipologiaRevisione || oldSnapshot.tipologiaRevisione || 'Non specificata'}
              </span>
              <span className="text-slate-400">|</span>
              <span className="text-slate-500">
                Stato: <strong className={accettazione.statoRevisione === 'In Bozza' ? 'text-amber-600' : 'text-emerald-700'}>
                  {accettazione.statoRevisione || 'Vigente'}
                </strong>
              </span>
            </div>
            {accettazione.revisioneMotivo && (
              <p className="text-slate-600 text-[11px] italic">
                &ldquo;{accettazione.revisioneMotivo}&rdquo;
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {storicoList.length > 1 && (
              <div className="flex items-center gap-1.5 bg-white border border-slate-200 px-2.5 py-1 rounded-xl">
                <History className="h-3.5 w-3.5 text-indigo-600" />
                <span className="text-[10px] font-bold text-slate-500 uppercase">Confronta con:</span>
                <select
                  value={oldSnapshot.id}
                  onChange={(e) => setSelectedSnapshotId(e.target.value)}
                  className="text-xs font-bold text-indigo-900 bg-transparent focus:outline-none cursor-pointer"
                >
                  {storicoList.map((s) => (
                    <option key={s.id} value={s.id}>
                      Rev. {String(s.numeroRevisione).padStart(2, '0')} ({s.dataOraEmissione?.split(' ')[0] || 'Orig.'})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 ${
              diffResult.hasChanges ? 'bg-amber-100 text-amber-900 border border-amber-200' : 'bg-emerald-100 text-emerald-900 border border-emerald-200'
            }`}>
              {diffResult.hasChanges ? (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  <span>{diffResult.totalChanges} variazioni rilevate</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Nessuna variazione</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* FILTRI PER SEZIONE */}
        <div className="px-5 py-3 border-b border-slate-100 flex items-center gap-2 overflow-x-auto shrink-0 bg-white">
          <Filter className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0">Filtra per:</span>
          {sezioni.map(sez => (
            <button
              key={sez}
              onClick={() => setSelectedSezione(sez)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                selectedSezione === sez
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {sez}
            </button>
          ))}
        </div>

        {/* TABELLA CONFRONTO DIFF */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {filteredItems.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto mb-2" />
              Nessuna differenza trovata in questa sezione.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-4">Campo / Parametro</th>
                    <th className="py-2.5 px-4 bg-red-50/50 text-red-900 border-l border-r border-slate-200">
                      Rev. {revVecchia} (Precedente)
                    </th>
                    <th className="py-2.5 px-4 bg-emerald-50/50 text-emerald-900">
                      Rev. {revNuova} (Nuova)
                    </th>
                    <th className="py-2.5 px-3 text-center">Tipo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-150 font-mono">
                  {filteredItems.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-sans font-medium text-slate-800">
                        <div className="font-bold text-slate-900">{item.campo}</div>
                        <span className="text-[10px] text-slate-400 uppercase tracking-wider">{item.sezione}</span>
                      </td>
                      <td className="py-3 px-4 bg-red-50/20 text-red-700 border-l border-r border-slate-200">
                        <span className="line-through bg-red-100/80 px-1.5 py-0.5 rounded text-red-800">
                          {item.vecchioValore}
                        </span>
                      </td>
                      <td className="py-3 px-4 bg-emerald-50/20 text-emerald-700">
                        <span className="bg-emerald-100/90 font-bold px-1.5 py-0.5 rounded text-emerald-900">
                          {item.nuovoValore}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          item.tipoModifica === 'modificato'
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : item.tipoModifica === 'aggiunto'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-red-100 text-red-800 border border-red-200'
                        }`}>
                          {item.tipoModifica}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* FOOTER DI APPROVAZIONE / AZIONI (Layout a 2 fasce senza tagli orizzontali) */}
        <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 flex flex-col gap-3 shrink-0">
          {/* Fascia 1 (solo in Bozza): Convalida e Firma con PIN a piena larghezza */}
          {accettazione.statoRevisione === 'In Bozza' && onApproveRevision && (
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  Convalida e Firma Ufficiale Revisione {revNuova}
                </span>
                {onOpenPrintRdp ? (
                  <label className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-emerald-900 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={openPrintAfterApprove}
                      onChange={(e) => setOpenPrintAfterApprove(e.target.checked)}
                      className="rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500 h-3.5 w-3.5 cursor-pointer"
                    />
                    <span>Apri subito Stampa RdP Rev. {revNuova} dopo la firma</span>
                  </label>
                ) : (
                  <span className="text-[10px] font-semibold text-emerald-700 hidden sm:inline">
                    Richiede Responsabile Tecnico autorizzato + PIN personale
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                <select
                  value={approvingOperator}
                  onChange={(e) => {
                    setApprovingOperator(e.target.value);
                    setPinError(null);
                  }}
                  className="md:col-span-5 w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 outline-none"
                >
                  <option value="">-- Seleziona Responsabile Tecnico --</option>
                  {technicalResponsibles.map(op => (
                    <option key={op.nome} value={op.nome}>
                      {op.nome} ({getOperatorQualificationLabel(op)})
                    </option>
                  ))}
                </select>

                <input
                  type="password"
                  placeholder="Password / PIN Operatore"
                  value={operatorPin}
                  onChange={(e) => {
                    setOperatorPin(e.target.value);
                    setPinError(null);
                  }}
                  className="md:col-span-3 w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 outline-none"
                />

                <button
                  type="button"
                  disabled={!approvingOperator || !operatorPin.trim() || isApproving}
                  onClick={handleConfirmApproval}
                  className={`md:col-span-4 w-full px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap ${
                    !approvingOperator || !operatorPin.trim() || isApproving ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>Approva e Firma Rev. {revNuova}</span>
                </button>
              </div>
              {pinError && (
                <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1 font-bold">
                  {pinError}
                </div>
              )}
            </div>
          )}

          {/* Fascia 2: Nota ISO a sinistra + Annulla Bozza e Chiudi a destra */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px] text-slate-500 text-left flex-1 min-w-[220px]">
              📌 <strong>Conformità ISO 17025:</strong> Tutte le variazioni vengono registrate nel registro storico ed evidenziate con <sup className="font-mono font-bold text-amber-700">[Δ]</sup> sul certificato.
            </div>

            <div className="flex flex-wrap items-center gap-2 justify-end shrink-0">
              <button
                type="button"
                onClick={handlePrintAuditDiffSheet}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-bold rounded-xl text-xs uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="Stampa il foglio riepilogativo Prima → Dopo per il fascicolo qualità / audit ACCREDIA"
              >
                <Printer className="h-3.5 w-3.5 shrink-0" />
                <span>Stampa Foglio Diff</span>
              </button>

              {accettazione.statoRevisione !== 'In Bozza' && onOpenPrintRdp && (
                <button
                  type="button"
                  onClick={() => {
                    const targetId = accettazione.id;
                    onClose();
                    setTimeout(() => onOpenPrintRdp(targetId), 80);
                  }}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap"
                  title="Apri subito l'anteprima di stampa del Rapporto di Prova in questa revisione"
                >
                  <Printer className="h-3.5 w-3.5 shrink-0" />
                  <span>Stampa RdP Rev. {revNuova}</span>
                </button>
              )}

              {accettazione.statoRevisione === 'In Bozza' && onCancelRevisionBozza && (
                confirmCancelBozza ? (
                  <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl text-xs">
                    <span className="text-rose-800 font-bold whitespace-nowrap">Ripristinare Rev. {revVecchia}?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onCancelRevisionBozza(accettazione.id, approvingOperator || currentUser);
                        setConfirmCancelBozza(false);
                        onClose();
                      }}
                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Sì, Ripristina
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmCancelBozza(false)}
                      className="px-2 py-1 bg-white border border-slate-200 text-slate-600 font-bold rounded-lg cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmCancelBozza(true)}
                    className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl text-xs uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    title="Annulla la bozza in lavorazione e ripristina i dati della versione precedente"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                    <span>Annulla Bozza (Torna a Rev. {revVecchia})</span>
                  </button>
                )
              )}

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold rounded-xl text-xs uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap"
              >
                Chiudi
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};
