import React, { useEffect, useMemo, useState } from 'react';
import { AccettazioneCampione, Operator, Prova, Strumento } from '../types';
import {
  getDepartmentSigners,
  getTechnicalSigners,
  verifyOperatorPassword
} from '../utils/limsHelpers';
import { getOperatorQualificationLabel } from '../utils/operatorSanitizer';
import { evaluateRdpPreEmissionChecklist } from '../utils/rdpPreEmissionCheck';
import { isRdpApprovedForEmission } from '../utils/rdpComplianceDt09';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Lock,
  X,
  FileCheck2,
  KeyRound,
  Calendar,
  Printer,
  ClipboardCheck
} from 'lucide-react';

interface RdpApprovalModalProps {
  isOpen: boolean;
  onClose: () => void;
  accettazione: AccettazioneCampione | null;
  operators: Operator[];
  prove: Prova[];
  strumenti?: Strumento[];
  currentUser?: string;
  onCompleteTechnicalReview: (
    accettazioneId: string,
    revisore: string,
    ruoloRevisore: string,
    noteRiesame: string
  ) => void;
  onApproveOriginalRdp: (
    accettazioneId: string,
    approvatore: string,
    ruoloApprovatore: string,
    dataEmissioneIso: string
  ) => void;
  onOpenPrintRdp?: (accettazioneId: string) => void;
}

export const RdpApprovalModal: React.FC<RdpApprovalModalProps> = ({
  isOpen,
  onClose,
  accettazione,
  operators,
  prove,
  strumenti = [],
  currentUser,
  onCompleteTechnicalReview,
  onApproveOriginalRdp,
  onOpenPrintRdp
}) => {
  const activeOperators = useMemo(
    () => (operators || []).filter(o => o.attivo !== false),
    [operators]
  );

  const reviewerCandidates = useMemo(() => {
    const dept = getDepartmentSigners(activeOperators);
    const tech = getTechnicalSigners(activeOperators);
    const seen = new Set<string>();
    const combined: Operator[] = [];
    [...dept, ...tech, ...activeOperators].forEach(op => {
      const key = op.nome.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(op);
      }
    });
    return combined;
  }, [activeOperators]);

  const technicalSigners = useMemo(
    () => getTechnicalSigners(activeOperators),
    [activeOperators]
  );

  const [selectedReviewer, setSelectedReviewer] = useState<string>('');
  const [reviewerPin, setReviewerPin] = useState<string>('');
  const [noteRiesame, setNoteRiesame] = useState<string>('');
  const [reviewError, setReviewError] = useState<string | null>(null);

  const [selectedApprover, setSelectedApprover] = useState<string>('');
  const [approverPin, setApproverPin] = useState<string>('');
  const [emissionDateIso, setEmissionDateIso] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [openPrintAfterApprove, setOpenPrintAfterApprove] = useState<boolean>(true);
  const [approvalError, setApprovalError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !accettazione) return;

    const preferredReviewer =
      accettazione.riesaminatoDa ||
      accettazione.firmatarioReparto1 ||
      (currentUser && reviewerCandidates.some(o => o.nome === currentUser) ? currentUser : '') ||
      reviewerCandidates[0]?.nome ||
      '';
    setSelectedReviewer(preferredReviewer);
    setNoteRiesame(accettazione.noteRiesameTecnico || '');
    setReviewerPin('');
    setReviewError(null);

    const preferredApprover =
      (accettazione.firmatarioTecnico &&
        technicalSigners.some(o => o.nome === accettazione.firmatarioTecnico)
        ? accettazione.firmatarioTecnico
        : '') ||
      (currentUser && technicalSigners.some(o => o.nome === currentUser) ? currentUser : '') ||
      technicalSigners[0]?.nome ||
      '';
    setSelectedApprover(preferredApprover);
    setApproverPin('');
    setApprovalError(null);

    const todayIso = new Date().toISOString().split('T')[0];
    setEmissionDateIso(accettazione.dataEmissioneRdp || todayIso);
  }, [isOpen, accettazione?.id, reviewerCandidates, technicalSigners, currentUser]);

  if (!isOpen || !accettazione) return null;

  // Valutazione pre-emissione con il firmatario tecnico correntemente selezionato
  const simulatedAcc: AccettazioneCampione = {
    ...accettazione,
    firmatarioTecnico: selectedApprover || accettazione.firmatarioTecnico
  };
  const checklist = evaluateRdpPreEmissionChecklist(simulatedAcc, prove, strumenti);
  // Escludiamo il controllo "dt09_approvazione" stesso per valutare i prerequisiti tecnici di approvazione
  const technicalChecks = checklist.items.filter(it => it.id !== 'dt09_approvazione');
  const blockingTechnicalErrors = technicalChecks.filter(it => it.severity === 'error');

  const isCompleted = accettazione.analisiStato === 'Completato';
  const isReviewed = Boolean(
    accettazione.riesaminatoDa &&
      (accettazione.statoEmissioneRdp === 'Riesaminato' || accettazione.statoEmissioneRdp === 'Approvato')
  );
  const isApproved = isRdpApprovedForEmission(accettazione);

  const handleConfirmTechnicalReview = () => {
    setReviewError(null);
    if (!isCompleted) {
      setReviewError('Completa prima tutte le prove e imposta lo stato del campione su "Completato".');
      return;
    }
    if (!selectedReviewer) {
      setReviewError('Seleziona un operatore abilitato al Riesame Tecnico.');
      return;
    }
    if (!reviewerPin.trim()) {
      setReviewError('Inserisci la password/PIN personale del revisore tecnico per registrare il riesame.');
      return;
    }
    if (!verifyOperatorPassword(selectedReviewer, reviewerPin, operators)) {
      setReviewError('Password / PIN del revisore non corretto.');
      return;
    }

    const opObj = reviewerCandidates.find(o => o.nome === selectedReviewer);
    const ruolo = opObj ? getOperatorQualificationLabel(opObj) : 'Responsabile di Reparto';
    onCompleteTechnicalReview(accettazione.id, selectedReviewer, ruolo, noteRiesame.trim());
    setReviewerPin('');
  };

  const handleConfirmFinalApproval = () => {
    setApprovalError(null);
    if (!isCompleted) {
      setApprovalError('Lo stato del campione deve essere "Completato" prima dell’approvazione.');
      return;
    }
    if (!isReviewed) {
      setApprovalError('ACCREDIA DT-09-DL §7.8.1.1: completa prima il Riesame Tecnico (Fase 1) prima di autorizzare l’emissione.');
      return;
    }
    if (blockingTechnicalErrors.length > 0) {
      setApprovalError(
        `Impossibile approvare: risolvi prima le ${blockingTechnicalErrors.length} criticità bloccanti nella Checklist Pre-Emissione.`
      );
      return;
    }
    if (!selectedApprover) {
      setApprovalError('Seleziona un Responsabile Tecnico abilitato alla firma in Anagrafica Operatori.');
      return;
    }
    if (!emissionDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(emissionDateIso)) {
      setApprovalError('Indica una Data di Emissione valida (YYYY-MM-DD).');
      return;
    }
    const minRefDate = (accettazione.dataTermineProva || accettazione.dataAccettazione || '').split('T')[0];
    if (minRefDate && emissionDateIso < minRefDate) {
      setApprovalError(
        `La Data di Emissione (${emissionDateIso.split('-').reverse().join('/')}) non può precedere la data di termine prova/accettazione (${minRefDate.split('-').reverse().join('/')}).`
      );
      return;
    }
    if (!approverPin.trim()) {
      setApprovalError('Inserisci la password/PIN personale del firmatario per autorizzare l’emissione.');
      return;
    }
    if (!verifyOperatorPassword(selectedApprover, approverPin, operators)) {
      setApprovalError('Password / PIN del Responsabile Tecnico non corretto.');
      return;
    }

    const opObj = technicalSigners.find(o => o.nome === selectedApprover);
    const ruolo = opObj ? getOperatorQualificationLabel(opObj) : 'Responsabile Tecnico';
    const targetId = accettazione.id;
    onApproveOriginalRdp(targetId, selectedApprover, ruolo, emissionDateIso);
    setApproverPin('');
    onClose();
    if (openPrintAfterApprove && onOpenPrintRdp) {
      setTimeout(() => onOpenPrintRdp(targetId), 120);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-4xl w-full flex flex-col max-h-[94vh] overflow-hidden">
        {/* HEADER */}
        <div className="p-5 sm:p-6 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-black uppercase tracking-widest rounded-md">
                ACCREDIA DT-09-DL · ISO/IEC 17025 §7.8.1
              </span>
              <span className="text-xs text-slate-300 font-mono font-bold">
                {accettazione.codiceAccettazione} · Rev. {String(accettazione.revisioneCorrente || 0).padStart(2, '0')}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white tracking-tight flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              Riesame Tecnico &amp; Autorizzazione Emissione RdP
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer"
            title="Chiudi"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 bg-slate-50/70">
          {/* STEPPER 3 FASI DT-09-DL */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div
              className={`p-3 rounded-2xl border text-left ${
                isCompleted
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <div className="text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                1. Risultati Completati
              </div>
              <p className="text-[11px] mt-1 font-medium">
                {isCompleted
                  ? `Stato "${accettazione.analisiStato}" confermato (${(accettazione.risultatiAnalisi || []).length} prove).`
                  : `Stato attuale "${accettazione.analisiStato}": completa le prove prima di procedere.`}
              </p>
            </div>

            <div
              className={`p-3 rounded-2xl border text-left ${
                isReviewed
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-white border-indigo-200 text-slate-800'
              }`}
            >
              <div className="text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5">
                <ClipboardCheck className="h-3.5 w-3.5 text-indigo-600" />
                2. Riesame Tecnico (PIN)
              </div>
              <p className="text-[11px] mt-1 font-medium">
                {isReviewed
                  ? `${accettazione.riesaminatoDa} · ${accettazione.dataOraRiesame || 'Completato'}`
                  : 'Verifica tecnica di calcoli, incertezze e tarature.'}
              </p>
            </div>

            <div
              className={`p-3 rounded-2xl border text-left ${
                isApproved
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : isReviewed
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-slate-100 border-slate-200 text-slate-500'
              }`}
            >
              <div className="text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" />
                3. Approvazione &amp; Blocco
              </div>
              <p className="text-[11px] mt-1 font-medium">
                {isApproved
                  ? `Autorizzato da ${accettazione.approvatoDa || accettazione.firmatarioTecnico} · ${accettazione.hashIntegritaRdp || ''}`
                  : 'Firma con PIN, congelamento data e blocco RdP.'}
              </p>
            </div>
          </div>

          {/* CHECKLIST PRE-EMISSIONE PREREQUISITI */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <FileCheck2 className="h-4 w-4 text-indigo-600" />
                Verifiche Automatiche Pre-Emissione (ISO/IEC 17025 §7.8)
              </span>
              {blockingTechnicalErrors.length > 0 ? (
                <span className="text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300 px-2 py-0.5 rounded-full">
                  🔴 {blockingTechnicalErrors.length} Criticità bloccanti
                </span>
              ) : (
                <span className="text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded-full">
                  ✅ Prerequisiti tecnici soddisfatti
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {technicalChecks.map(item => (
                <div
                  key={item.id}
                  className={`p-2.5 rounded-xl border text-left text-[11px] ${
                    item.severity === 'error'
                      ? 'bg-rose-50/80 border-rose-300 text-rose-900'
                      : item.severity === 'warning'
                        ? 'bg-amber-50/70 border-amber-300 text-amber-900'
                        : 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 font-extrabold">
                    <span>
                      {item.severity === 'error' ? '🔴 ' : item.severity === 'warning' ? '⚠️ ' : '✅ '}
                      {item.label}
                    </span>
                    <span className="text-[9px] font-mono opacity-70">{item.isoRef}</span>
                  </div>
                  <p className="text-[10.5px] opacity-90 mt-0.5 leading-snug">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {/* FASE 1: RIESAME TECNICO */}
          <div className="bg-white rounded-2xl border border-indigo-200 p-4 sm:p-5 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <span className="h-6 w-6 rounded-full bg-indigo-600 text-white text-xs font-black flex items-center justify-center">
                    1
                  </span>
                  Riesame Tecnico dei Risultati (ISO 17025 §7.8.1.1)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Verifica indipendente di calcoli, incertezze, limiti e conformità prima dell’autorizzazione finale.
                </p>
              </div>
              {isReviewed && (
                <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-[10px] font-black uppercase">
                  ✅ Riesame Registrato
                </span>
              )}
            </div>

            {isReviewed && (
              <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 space-y-0.5">
                <div>
                  <strong>Riesaminato da:</strong> {accettazione.riesaminatoDa}
                  {accettazione.ruoloRiesaminatore ? ` (${accettazione.ruoloRiesaminatore})` : ''} ·{' '}
                  <span className="font-mono font-bold">{accettazione.dataOraRiesame}</span>
                </div>
                {accettazione.noteRiesameTecnico && (
                  <div className="text-[11px] italic text-emerald-800">
                    Note riesame: &ldquo;{accettazione.noteRiesameTecnico}&rdquo;
                  </div>
                )}
              </div>
            )}

            {!isApproved && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
                <div className="md:col-span-5">
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1">
                    Revisore Tecnico (Reparto / Qualità)
                  </label>
                  <select
                    value={selectedReviewer}
                    onChange={e => setSelectedReviewer(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">-- Seleziona operatore --</option>
                    {reviewerCandidates.map(op => (
                      <option key={op.nome} value={op.nome}>
                        {op.nome} ({getOperatorQualificationLabel(op)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-4">
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1">
                    Note Riesame (Opzionale)
                  </label>
                  <input
                    type="text"
                    value={noteRiesame}
                    onChange={e => setNoteRiesame(e.target.value)}
                    placeholder="Es. Verificati calcoli, tarature e limiti"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1">
                    Password / PIN Revisore *
                  </label>
                  <input
                    type="password"
                    value={reviewerPin}
                    onChange={e => {
                      setReviewerPin(e.target.value);
                      if (reviewError) setReviewError(null);
                    }}
                    placeholder="PIN personale"
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-2">
                  {reviewError ? (
                    <span className="text-xs font-bold text-rose-700 flex items-center gap-1">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {reviewError}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-500">
                      Il riesame viene tracciato separatamente nell’Audit Log prima della firma di approvazione.
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleConfirmTechnicalReview}
                    disabled={!isCompleted}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-black rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    {isReviewed ? 'Aggiorna Riesame Tecnico (PIN)' : 'Convalida Riesame Tecnico (PIN)'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* FASE 2: APPROVAZIONE & AUTORIZZAZIONE EMISSIONE */}
          <div
            className={`rounded-2xl border p-4 sm:p-5 space-y-3 shadow-2xs transition ${
              isApproved
                ? 'bg-emerald-50/70 border-emerald-300'
                : isReviewed
                  ? 'bg-white border-emerald-300'
                  : 'bg-slate-100/80 border-slate-200 opacity-75'
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <span className="h-6 w-6 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center">
                    2
                  </span>
                  Approvazione Finale &amp; Autorizzazione all’Emissione (DT-09-DL)
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Identifica univocamente il firmatario autorizzato, congela la Data di Emissione, calcola il codice di integrità e blocca l’RdP contro modifiche non controllate.
                </p>
              </div>
              {isApproved && (
                <span className="px-2.5 py-1 bg-emerald-600 text-white rounded-xl text-[10px] font-black uppercase flex items-center gap-1">
                  <Lock className="h-3 w-3" /> RdP Approvato &amp; Bloccato
                </span>
              )}
            </div>

            {isApproved ? (
              <div className="bg-white border border-emerald-200 rounded-xl p-3.5 text-xs text-slate-800 space-y-1">
                <div>
                  <strong>Autorizzato da:</strong>{' '}
                  <span className="font-mono font-bold text-emerald-800">
                    {accettazione.approvatoDa || accettazione.firmatarioTecnico}
                  </span>
                  {accettazione.ruoloApprovatore ? ` (${accettazione.ruoloApprovatore})` : ''}
                </div>
                <div>
                  <strong>Data/Ora Approvazione:</strong>{' '}
                  <span className="font-mono">{accettazione.dataOraApprovazione || accettazione.dataRevisione}</span> ·{' '}
                  <strong>Data Emissione Congelata:</strong>{' '}
                  <span className="font-mono font-bold">
                    {(accettazione.dataEmissioneRdp || '').split('-').reverse().join('/') || 'N/D'}
                  </span>
                </div>
                {accettazione.hashIntegritaRdp && (
                  <div className="font-mono text-[11px] text-slate-600">
                    <strong>Codice Integrità Documentale:</strong> {accettazione.hashIntegritaRdp}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                {technicalSigners.length === 0 && (
                  <div className="bg-rose-50 border border-rose-300 rounded-xl p-3 text-xs font-bold text-rose-800">
                    ⚠️ Nessun Responsabile Tecnico abilitato alla firma trovato in Anagrafica Operatori. Abilita prima un Responsabile Tecnico nella sezione Operatori &amp; Firme.
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-5">
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1">
                      Responsabile Tecnico Autorizzante *
                    </label>
                    <select
                      value={selectedApprover}
                      onChange={e => setSelectedApprover(e.target.value)}
                      disabled={!isReviewed}
                      className="w-full px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
                    >
                      <option value="">-- Seleziona firmatario autorizzato --</option>
                      {technicalSigners.map(op => (
                        <option key={op.nome} value={op.nome}>
                          {op.nome} ({getOperatorQualificationLabel(op)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1 flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-emerald-600" />
                      Data Emissione (Congelata) *
                    </label>
                    <input
                      type="date"
                      value={emissionDateIso}
                      onChange={e => setEmissionDateIso(e.target.value)}
                      disabled={!isReviewed}
                      className="w-full px-3 py-2 text-xs font-mono font-bold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
                    />
                  </div>

                  <div className="md:col-span-4">
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1">
                      Password / PIN Firmatario *
                    </label>
                    <input
                      type="password"
                      value={approverPin}
                      onChange={e => {
                        setApproverPin(e.target.value);
                        if (approvalError) setApprovalError(null);
                      }}
                      disabled={!isReviewed}
                      placeholder="PIN personale firmatario"
                      className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={openPrintAfterApprove}
                    onChange={e => setOpenPrintAfterApprove(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-emerald-600 cursor-pointer"
                  />
                  <span>Apri subito l’RdP ufficiale approvato pronto per stampa / firma digitale PAdES</span>
                </label>

                {approvalError && (
                  <div className="bg-rose-50 border border-rose-300 rounded-xl px-3 py-2 text-xs font-bold text-rose-800 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{approvalError}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* FOOTER */}
        <div className="p-4 sm:px-6 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold rounded-xl transition cursor-pointer"
          >
            Chiudi
          </button>

          <div className="flex items-center gap-2.5">
            {isApproved && onOpenPrintRdp ? (
              <button
                type="button"
                onClick={() => {
                  const id = accettazione.id;
                  onClose();
                  setTimeout(() => onOpenPrintRdp(id), 80);
                }}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wide rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Printer className="h-4 w-4" />
                Apri RdP Ufficiale Approvato
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConfirmFinalApproval}
                disabled={!isReviewed || !isCompleted || blockingTechnicalErrors.length > 0 || technicalSigners.length === 0}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-black uppercase tracking-wide rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <ShieldCheck className="h-4 w-4" />
                Approva, Congela Data &amp; Autorizza Emissione
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
