import React, { useState, useEffect } from 'react';
import { X, Mail, Copy, Check, ExternalLink } from 'lucide-react';

interface EmailComposerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  initialTo: string;
  initialSubject: string;
  initialBody: string;
  accentColor?: 'indigo' | 'amber' | 'emerald';
  onMarkSent?: (info: { to: string; channel: 'Email' | 'PEC' }) => void;
  alreadySentLabel?: string | null;
}

export function EmailComposerModal({
  isOpen,
  onClose,
  title,
  subtitle,
  initialTo,
  initialSubject,
  initialBody,
  accentColor = 'indigo',
  onMarkSent,
  alreadySentLabel
}: EmailComposerModalProps) {
  const [to, setTo] = useState(initialTo);
  const [subject, setSubject] = useState(initialSubject);
  const [body, setBody] = useState(initialBody);
  const [copiedMode, setCopiedMode] = useState<'none' | 'all' | 'body'>('none');

  useEffect(() => {
    if (isOpen) {
      setTo(initialTo);
      setSubject(initialSubject);
      setBody(initialBody);
      setCopiedMode('none');
    }
  }, [isOpen, initialTo, initialSubject, initialBody]);

  if (!isOpen) return null;

  const handleCopy = async (mode: 'all' | 'body') => {
    const text =
      mode === 'all'
        ? `A: ${to || '(inserire email cliente)'}\nOggetto: ${subject}\n\n${body}`
        : body;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(mode);
      setTimeout(() => setCopiedMode('none'), 2500);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedMode(mode);
      setTimeout(() => setCopiedMode('none'), 2500);
    }
  };

  const detectChannel = (addr: string): 'Email' | 'PEC' =>
    addr.toLowerCase().includes('pec') || addr.toLowerCase().includes('legalmail') || addr.toLowerCase().includes('cert.')
      ? 'PEC'
      : 'Email';

  const handleOpenMailClient = () => {
    const mailtoUrl = `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.open(mailtoUrl, '_blank', 'noopener,noreferrer');
    if (onMarkSent) {
      onMarkSent({ to: to.trim(), channel: detectChannel(to.trim()) });
    }
  };

  const badgeBg =
    accentColor === 'amber'
      ? 'bg-amber-600'
      : accentColor === 'emerald'
        ? 'bg-emerald-600'
        : 'bg-indigo-600';

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn print:hidden"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] text-left"
        onClick={e => e.stopPropagation()}
      >
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl text-white ${badgeBg}`}>
              <Mail className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider">{title}</h3>
              {subtitle && <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
              Destinatario (Email / PEC):
            </label>
            <input
              type="text"
              value={to}
              onChange={e => setTo(e.target.value)}
              placeholder="cliente@esempio.it"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
              Oggetto Email:
            </label>
            <input
              type="text"
              value={subject}
              onChange={e => setSubject(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
              Testo Messaggio (Modificabile prima dell&apos;invio):
            </label>
            <textarea
              rows={11}
              value={body}
              onChange={e => setBody(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs font-medium text-slate-800 leading-relaxed focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="bg-slate-50 px-5 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy('body')}
              className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              {copiedMode === 'body' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedMode === 'body' ? 'Testo Copiato!' : 'Copia Solo Testo'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopy('all')}
              className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
            >
              {copiedMode === 'all' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedMode === 'all' ? 'Tutto Copiato!' : 'Copia Oggetto + Testo'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onMarkSent && (
              <button
                type="button"
                onClick={() => {
                  onMarkSent({ to: to.trim(), channel: detectChannel(to.trim()) });
                  onClose();
                }}
                className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
                title={alreadySentLabel ? `Già segnato: ${alreadySentLabel}. Clicca per aggiornare la data di invio ad oggi.` : 'Registra nel Registro Accettazione che il documento è stato trasmesso oggi'}
              >
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span>{alreadySentLabel ? 'Aggiorna Data Invio' : 'Segna come Inviato'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenMailClient}
              className={`px-4 py-2 ${badgeBg} hover:opacity-90 text-white rounded-xl text-xs font-black uppercase tracking-wide flex items-center gap-1.5 transition cursor-pointer shadow-xs`}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Apri nel Client Email</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Chiudi
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
