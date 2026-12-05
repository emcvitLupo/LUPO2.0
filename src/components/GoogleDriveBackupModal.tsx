import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Database,
  UploadCloud,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Key,
  Lock,
  FolderOpen,
  FileJson,
  Eye,
  EyeOff,
  Clock,
  HardDrive,
  Check,
  ClipboardList,
  Printer,
  FileSpreadsheet,
  Plus,
  Trash2,
  Calendar
} from 'lucide-react';
import {
  Client,
  Prova,
  Pacchetto,
  Preventivo,
  AccettazioneCampione,
  PraticaFatturazione,
  Reagente,
  ReagenteRitirato,
  Strumento,
  Operator,
  AuditLog
} from '../types';
import { SYNCED_LIMS_SETTINGS_KEYS } from '../utils/supabaseClient';
import { verifyOperatorPassword } from '../utils/limsHelpers';
import { getOperatorQualificationLabel } from '../utils/operatorSanitizer';
import {
  BackupRegistryEntry,
  loadBackupRegistry,
  appendBackupRegistryEntry,
  deleteBackupRegistryEntry,
  evaluateWeekendBackupReminder
} from '../utils/backupRegistry';

export interface LimsDatabaseBackupPayload {
  meta: {
    app: string;
    version: string;
    exportedAt: string;
    exportedBy: string;
    counts: {
      clients: number;
      prove: number;
      pacchetti: number;
      preventivi: number;
      accettazioni: number;
      praticheFatturazione: number;
      reagenti: number;
      reagentiRitirati: number;
      strumenti: number;
      operators: number;
      auditLogs: number;
      settingsCount: number;
    };
  };
  data: {
    clients: Client[];
    prove: Prova[];
    pacchetti: Pacchetto[];
    preventivi: Preventivo[];
    accettazioni: AccettazioneCampione[];
    praticheFatturazione: PraticaFatturazione[];
    reagenti: Reagente[];
    reagentiRitirati: ReagenteRitirato[];
    strumenti: Strumento[];
    operators: Operator[];
    auditLogs: AuditLog[];
    limsSettings: Record<string, string>;
  };
}

interface DriveBackupFileItem {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
}

interface GoogleDriveBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'backup' | 'restore' | 'settings' | 'registry';
  clients: Client[];
  prove: Prova[];
  pacchetti: Pacchetto[];
  preventivi: Preventivo[];
  accettazioni: AccettazioneCampione[];
  praticheFatturazione: PraticaFatturazione[];
  reagenti: Reagente[];
  reagentiRitirati: ReagenteRitirato[];
  strumenti: Strumento[];
  operators: Operator[];
  auditLogs: AuditLog[];
  currentUserProfileName?: string | null;
  isSupabaseConnected: boolean;
  onRestoreFullBackup: (
    payload: LimsDatabaseBackupPayload,
    syncToSupabase: boolean,
    operatorName: string,
    sourceLabel: string
  ) => Promise<void>;
  addAuditLogEntry: (utente: string, sezione: string, campo: string, vOld: string, vNew: string) => void;
}

const BACKUP_FOLDER_NAME = 'LIMS_LUPO_2.0_Backups';
const EXTRA_LOCAL_ARCHIVE_KEYS = [
  'archivio_imballaggi',
  'archivio_etichette_campione',
  'archivio_campionato_da',
  'archivio_procedure_campionamento',
  'archivio_qualita_consegnante'
];

export function GoogleDriveBackupModal({
  isOpen,
  onClose,
  initialTab = 'backup',
  clients,
  prove,
  pacchetti,
  preventivi,
  accettazioni,
  praticheFatturazione,
  reagenti,
  reagentiRitirati,
  strumenti,
  operators,
  auditLogs,
  currentUserProfileName,
  isSupabaseConnected,
  onRestoreFullBackup,
  addAuditLogEntry
}: GoogleDriveBackupModalProps) {
  const [activeTab, setActiveTab] = useState<'backup' | 'restore' | 'settings' | 'registry'>(initialTab);
  const [backupRegistry, setBackupRegistry] = useState<BackupRegistryEntry[]>(() => loadBackupRegistry());
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualDateIso, setManualDateIso] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [manualDestination, setManualDestination] = useState<string>('Supporto Esterno (USB / NAS)');
  const [manualNote, setManualNote] = useState<string>('');

  // Credenziali Google OAuth (condivise con il modulo Riconciliazione XML)
  const [clientId, setClientId] = useState<string>(() => {
    return localStorage.getItem('lims_google_client_id') || (import.meta.env.VITE_GOOGLE_CLIENT_ID as string) || '';
  });
  const [apiKey, setApiKey] = useState<string>(() => {
    return localStorage.getItem('lims_google_api_key') || (import.meta.env.VITE_GOOGLE_API_KEY as string) || '';
  });
  const [showClientId, setShowClientId] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [credentialsSavedMsg, setCredentialsSavedMsg] = useState(false);

  // Stato ultimo backup registrato
  const [lastBackupInfo, setLastBackupInfo] = useState<{
    dateStr: string;
    destination: string;
    fileName: string;
    timestampMs?: number;
  } | null>(() => {
    try {
      const raw = localStorage.getItem('lims_last_backup_info');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  // Stati operativi Google Drive
  const [isBusy, setIsBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Stati scheda Ripristino
  const [driveBackupFiles, setDriveBackupFiles] = useState<DriveBackupFileItem[]>([]);
  const [pendingRestorePayload, setPendingRestorePayload] = useState<LimsDatabaseBackupPayload | null>(null);
  const [pendingRestoreSourceLabel, setPendingRestoreSourceLabel] = useState<string>('');
  const [selectedOperator, setSelectedOperator] = useState<string>('');
  const [operatorPassword, setOperatorPassword] = useState<string>('');
  const [syncSupabaseOnRestore, setSyncSupabaseOnRestore] = useState<boolean>(true);

  const accessTokenRef = useRef<string | null>(null);

  useEffect(() => {
    const activeOps = operators.filter(o => o.attivo !== false);
    if (activeOps.length > 0 && !selectedOperator) {
      setSelectedOperator(activeOps[0].nome);
    }
  }, [operators, selectedOperator]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setBackupRegistry(loadBackupRegistry());
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    setSyncSupabaseOnRestore(isSupabaseConnected);
  }, [isSupabaseConnected]);

  if (!isOpen) return null;

  // Costruisce il pacchetto JSON completo del database LIMS in modo isolato e sicuro
  const buildFullBackupPayload = (): LimsDatabaseBackupPayload => {
    const limsSettings: Record<string, string> = {};
    const allKeys = Array.from(new Set([...SYNCED_LIMS_SETTINGS_KEYS, ...EXTRA_LOCAL_ARCHIVE_KEYS]));
    allKeys.forEach(k => {
      try {
        const val = localStorage.getItem(k);
        if (val !== null) {
          limsSettings[k] = val;
        }
      } catch {
        // Ignora errori di accesso localStorage
      }
    });

    const exportedBy = currentUserProfileName || selectedOperator || operators[0]?.nome || 'Amministratore LIMS';

    return {
      meta: {
        app: 'LUPO 2.0 - LIMS Laboratorio Chimico Merceologico',
        version: '2.0',
        exportedAt: new Date().toISOString(),
        exportedBy,
        counts: {
          clients: clients.length,
          prove: prove.length,
          pacchetti: pacchetti.length,
          preventivi: preventivi.length,
          accettazioni: accettazioni.length,
          praticheFatturazione: praticheFatturazione.length,
          reagenti: reagenti.length,
          reagentiRitirati: reagentiRitirati.length,
          strumenti: strumenti.length,
          operators: operators.length,
          auditLogs: auditLogs.length,
          settingsCount: Object.keys(limsSettings).length
        }
      },
      data: {
        clients,
        prove,
        pacchetti,
        preventivi,
        accettazioni,
        praticheFatturazione,
        reagenti,
        reagentiRitirati,
        strumenti,
        operators,
        auditLogs,
        limsSettings
      }
    };
  };

  const getTimestampSuffix = () => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}_${hh}-${min}`;
  };

  const recordBackupSuccess = (destination: string, fileName: string, sizeBytes?: number) => {
    const now = new Date();
    const info = {
      dateStr: now.toLocaleString('it-IT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }),
      destination,
      fileName,
      timestampMs: now.getTime()
    };
    setLastBackupInfo(info);
    try {
      localStorage.setItem('lims_last_backup_info', JSON.stringify(info));
    } catch {}

    const operatore = currentUserProfileName || selectedOperator || operators[0]?.nome || 'Amministratore';
    const updatedReg = appendBackupRegistryEntry({
      destinazione: destination,
      fileName,
      operatore,
      dimensioneKb: sizeBytes ? Math.max(1, Math.round(sizeBytes / 1024)) : undefined,
      campioniCount: accettazioni.length,
      preventiviCount: preventivi.length,
      clientiCount: clients.length,
      esito: 'Completato',
      customDate: now
    });
    setBackupRegistry(updatedReg);
  };

  const handleAddManualRegistryEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDate = (manualDateIso || '').trim();
    const dt = /^\d{4}-\d{2}-\d{2}$/.test(cleanDate)
      ? new Date(
          Number(cleanDate.split('-')[0]),
          Number(cleanDate.split('-')[1]) - 1,
          Number(cleanDate.split('-')[2]),
          new Date().getHours(),
          new Date().getMinutes()
        )
      : new Date();
    const operatore = currentUserProfileName || selectedOperator || operators[0]?.nome || 'Amministratore';
    const dest = manualDestination.trim() || 'Backup Manuale';
    const updatedReg = appendBackupRegistryEntry({
      destinazione: dest,
      fileName: 'Registrazione manuale',
      operatore,
      campioniCount: accettazioni.length,
      preventiviCount: preventivi.length,
      clientiCount: clients.length,
      esito: 'Manuale',
      note: manualNote.trim() || undefined,
      customDate: dt
    });
    setBackupRegistry(updatedReg);

    // Aggiorna lims_last_backup_info se questa voce è la più recente
    if (!lastBackupInfo?.timestampMs || dt.getTime() >= lastBackupInfo.timestampMs) {
      const info = {
        dateStr: dt.toLocaleString('it-IT', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        }),
        destination: dest,
        fileName: 'Registrazione manuale',
        timestampMs: dt.getTime()
      };
      setLastBackupInfo(info);
      try {
        localStorage.setItem('lims_last_backup_info', JSON.stringify(info));
        window.dispatchEvent(new CustomEvent('lims-backup-updated', { detail: info }));
      } catch {}
    }

    addAuditLogEntry(
      operatore,
      'Sistema / Database',
      'Registrazione Manuale Backup nel Registro',
      '-',
      `Data: ${dt.toLocaleDateString('it-IT')} · Destinazione: ${dest}${manualNote.trim() ? ` · Note: ${manualNote.trim()}` : ''}`
    );

    setManualNote('');
    setShowManualForm(false);
    setSuccessMessage('Voce registrata con successo nel Registro Storico Backup.');
  };

  const handleDeleteRegistryEntry = (id: string) => {
    const updated = deleteBackupRegistryEntry(id);
    setBackupRegistry(updated);
  };

  const handleExportBackupRegistryExcel = async () => {
    try {
      const XLSX = await import('xlsx');
      const rows = backupRegistry.map((entry, idx) => ({
        'N°': backupRegistry.length - idx,
        'Data': entry.dataFormattata,
        'Giorno': entry.giornoSettimana,
        'Ora': entry.ora,
        'Destinazione': entry.destinazione,
        'File / Riferimento': entry.fileName,
        'Operatore': entry.operatore,
        'Dimensione (KB)': entry.dimensioneKb ?? '',
        'Campioni': entry.campioniCount ?? '',
        'Preventivi': entry.preventiviCount ?? '',
        'Clienti': entry.clientiCount ?? '',
        'Esito': entry.esito,
        'Note': entry.note || ''
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [
        { wch: 6 },
        { wch: 12 },
        { wch: 12 },
        { wch: 8 },
        { wch: 28 },
        { wch: 34 },
        { wch: 22 },
        { wch: 14 },
        { wch: 10 },
        { wch: 10 },
        { wch: 10 },
        { wch: 12 },
        { wch: 30 }
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Registro Backup');
      const todayIso = new Date().toISOString().split('T')[0];
      XLSX.writeFile(wb, `Registro_Backup_LUPO_2.0_${todayIso}.xlsx`);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Errore durante l’esportazione Excel del registro backup.');
    }
  };

  const handlePrintBackupRegistrySheet = () => {
    const esc = (s: any) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const rowsHtml =
      backupRegistry.length > 0
        ? backupRegistry
            .map(
              (entry, idx) => `
          <tr>
            <td style="text-align:center;font-family:monospace;font-weight:700;">${backupRegistry.length - idx}</td>
            <td style="font-family:monospace;font-weight:700;">${esc(entry.dataFormattata)}</td>
            <td>${esc(entry.giornoSettimana)}</td>
            <td style="text-align:center;font-family:monospace;">${esc(entry.ora)}</td>
            <td><strong>${esc(entry.destinazione)}</strong><div style="font-size:9px;color:#475569;font-family:monospace;">${esc(entry.fileName)}</div></td>
            <td>${esc(entry.operatore)}</td>
            <td style="font-size:9.5px;color:#334155;">
              ${entry.campioniCount !== undefined ? `${entry.campioniCount} camp. · ${entry.preventiviCount ?? 0} prev. · ${entry.clientiCount ?? 0} cl.` : '—'}
              ${entry.dimensioneKb ? `<div style="font-family:monospace;color:#64748b;">${entry.dimensioneKb} KB</div>` : ''}
            </td>
            <td style="font-size:9.5px;">${esc(entry.note || entry.esito)}</td>
          </tr>`
            )
            .join('')
        : `<tr><td colspan="8" style="text-align:center;padding:18px;color:#64748b;">Nessun backup registrato nel foglio storico.</td></tr>`;

    const win = window.open('', '_blank', 'width=1024,height=900,scrollbars=yes');
    if (!win) return;
    win.document.open();
    win.document.write(`<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>Registro_Backup_Database_LUPO_2.0</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: Inter, system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; font-size: 10.5px; line-height: 1.35; }
    .hdr { border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
    .badge { display: inline-block; background: #eef2ff; border: 1px solid #c7d2fe; color: #3730a3; padding: 2px 8px; border-radius: 6px; font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 7px 8px; text-align: left; text-transform: uppercase; font-size: 9px; letter-spacing: 0.04em; color: #334155; }
    td { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: top; }
    tr:nth-child(even) td { background: #f8fafc; }
    .foot { margin-top: 14px; border-top: 1px dashed #cbd5e1; padding-top: 8px; font-size: 9px; color: #475569; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <span class="badge">UNI CEI EN ISO/IEC 17025 §7.11 · Controllo Dati &amp; Salvaguardia</span>
      <h1 style="margin:5px 0 0;font-size:16px;">Registro Storico dei Backup del Database LIMS (LUPO 2.0)</h1>
      <div style="font-size:10px;color:#475569;margin-top:2px;">Laboratorio Chimico Merceologico — Agenzia per lo Sviluppo · CCIAA Gran Sasso d'Italia</div>
    </div>
    <div style="text-align:right;font-family:monospace;font-size:10px;">
      <div><strong>Totale backup registrati:</strong> ${backupRegistry.length}</div>
      <div><strong>Stampato il:</strong> ${new Date().toLocaleString('it-IT')}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:4%;text-align:center;">N°</th>
        <th style="width:10%;">Data</th>
        <th style="width:10%;">Giorno</th>
        <th style="width:6%;text-align:center;">Ora</th>
        <th style="width:26%;">Destinazione &amp; File</th>
        <th style="width:15%;">Operatore</th>
        <th style="width:15%;">Consistenza</th>
        <th style="width:14%;">Esito / Note</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="foot">
    <span>Frequenza prevista: backup settimanale del fine settimana (Venerdì–Domenica)</span>
    <span>Verifica Responsabile Qualità / Laboratorio: _____________________________</span>
  </div>
  <script>
    var closed = false;
    function closeMe() { if (closed) return; closed = true; try { window.close(); } catch (e) {} }
    window.addEventListener('afterprint', function() { setTimeout(closeMe, 150); });
    window.onload = function() { setTimeout(function() { window.focus(); window.print(); setTimeout(closeMe, 400); }, 200); };
  </script>
</body>
</html>`);
    win.document.close();
  };

  // 1. DOWNLOAD BACKUP SU PC LOCALE (.JSON)
  const handleDownloadLocalBackup = () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const payload = buildFullBackupPayload();
      const jsonString = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const fileName = `LIMS_Backup_${getTimestampSuffix()}.json`;

      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      recordBackupSuccess('PC Locale (File .JSON)', fileName, blob.size);
      setSuccessMessage(`Backup completo scaricato con successo sul tuo PC: "${fileName}".`);
      addAuditLogEntry(
        currentUserProfileName || selectedOperator || 'Amministratore',
        'Sistema / Database',
        'Esportazione Backup Completo su PC',
        '-',
        `File: ${fileName} (${accettazioni.length} campioni, ${preventivi.length} preventivi, ${clients.length} clienti)`
      );
    } catch (err: any) {
      setErrorMessage(err?.message || 'Errore durante la generazione del file di backup locale.');
    }
  };

  // 1B. SALVA DIRETTAMENTE SCEGLIENDO LA CARTELLA (es. Google Drive per Desktop su Windows) SENZA OAUTH ID
  const handleSaveToChosenFolder = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    const fileName = `LIMS_Backup_${getTimestampSuffix()}.json`;
    try {
      const payload = buildFullBackupPayload();
      const jsonString = JSON.stringify(payload, null, 2);

      const picker = (window as any).showSaveFilePicker;
      if (typeof picker === 'function') {
        const handle = await picker({
          suggestedName: fileName,
          types: [
            {
              description: 'Backup Database LIMS (.json)',
              accept: { 'application/json': ['.json'] }
            }
          ]
        });
        const writable = await handle.createWritable();
        await writable.write(jsonString);
        await writable.close();

        recordBackupSuccess('Cartella PC / Google Drive Desktop', handle.name || fileName, new Blob([jsonString]).size);
        setSuccessMessage(`Backup salvato direttamente nella cartella scelta come "${handle.name || fileName}"!`);
        addAuditLogEntry(
          currentUserProfileName || selectedOperator || 'Amministratore',
          'Sistema / Database',
          'Salvataggio Backup in Cartella Scelta (Drive Desktop / PC)',
          '-',
          `File: ${handle.name || fileName} (${accettazioni.length} campioni, ${preventivi.length} preventivi, ${clients.length} clienti)`
        );
      } else {
        handleDownloadLocalBackup();
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setErrorMessage(err?.message || 'Errore durante il salvataggio del file nella cartella selezionata.');
    }
  };

  // OTTIENE TOKEN OAUTH2 GOOGLE CON PERMESSO SCRITTURA FILE DELL'APP (drive.file + drive.readonly)
  const obtainDriveWriteToken = async (): Promise<string> => {
    if (accessTokenRef.current) {
      return accessTokenRef.current;
    }

    if (!clientId.trim()) {
      setActiveTab('settings');
      throw new Error('Inserisci il tuo Google OAuth Client ID nella scheda "Impostazioni Google Drive" (oppure usa il pulsante "Scarica Backup su PC").');
    }

    if (!window.google?.accounts?.oauth2) {
      throw new Error('Il servizio Google Identity Services non è ancora pronto. Verifica la connessione internet o ricarica la pagina.');
    }

    return new Promise((resolve, reject) => {
      try {
        const tokenClient = window.google.accounts.oauth2.initTokenClient({
          client_id: clientId.trim(),
          scope: 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly',
          callback: (response: any) => {
            if (response.error) {
              reject(new Error(`Autorizzazione Google negata: ${response.error} (${response.error_description || ''})`));
              return;
            }
            accessTokenRef.current = response.access_token;
            resolve(response.access_token);
          },
          error_callback: (err: any) => {
            reject(new Error(err?.message || 'Finestra di autenticazione Google chiusa o bloccata dal browser.'));
          }
        });
        tokenClient.requestAccessToken({ prompt: '' });
      } catch (err: any) {
        reject(err);
      }
    });
  };

  // Trova o crea la cartella dedicata LIMS_LUPO_2.0_Backups su Google Drive
  const ensureBackupFolderOnDrive = async (token: string): Promise<string> => {
    const q = `mimeType = 'application/vnd.google-apps.folder' and name = '${BACKUP_FOLDER_NAME}' and trashed = false`;
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=5&supportsAllDrives=true&includeItemsFromAllDrives=true`;

    const res = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) {
      if (res.status === 401) accessTokenRef.current = null;
      throw new Error(`Impossibile accedere a Google Drive (HTTP ${res.status}).`);
    }

    const data = await res.json();
    if (data.files && data.files.length > 0) {
      return data.files[0].id;
    }

    // Crea la cartella se non esiste
    const createRes = await fetch('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: BACKUP_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder'
      })
    });

    if (!createRes.ok) {
      const errJson = await createRes.json().catch(() => ({}));
      throw new Error(errJson.error?.message || `Impossibile creare la cartella "${BACKUP_FOLDER_NAME}" su Google Drive.`);
    }

    const folderData = await createRes.json();
    return folderData.id;
  };

  // Carica o aggiorna un file JSON su Google Drive (Multipart Upload)
  const uploadJsonFileToDrive = async (
    token: string,
    folderId: string,
    fileName: string,
    jsonString: string,
    existingFileId?: string
  ): Promise<string> => {
    const boundary = '-------lims_backup_boundary_' + Date.now();
    const metadata: any = existingFileId
      ? { name: fileName, mimeType: 'application/json' }
      : { name: fileName, mimeType: 'application/json', parents: [folderId] };

    const multipartBody =
      `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${jsonString}\r\n` +
      `--${boundary}--`;

    const uploadUrl = existingFileId
      ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart&supportsAllDrives=true`
      : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true`;

    const res = await fetch(uploadUrl, {
      method: existingFileId ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body: multipartBody
    });

    if (!res.ok) {
      if (res.status === 401) accessTokenRef.current = null;
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error?.message || `Errore HTTP ${res.status} durante il salvataggio di "${fileName}" su Google Drive.`);
    }

    const result = await res.json();
    return result.id;
  };

  // 2. SALVA BACKUP COMPLETO SU GOOGLE DRIVE (Snapshot Datato + LIMS_Database_Latest.json)
  const handleSaveBackupToGoogleDrive = async () => {
    setIsBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setStatusMessage('Autenticazione con Google Drive in corso...');

    try {
      const token = await obtainDriveWriteToken();

      setStatusMessage(`Verifica cartella "${BACKUP_FOLDER_NAME}" su Google Drive...`);
      const folderId = await ensureBackupFolderOnDrive(token);

      const payload = buildFullBackupPayload();
      const jsonString = JSON.stringify(payload, null, 2);
      const snapshotFileName = `LIMS_Backup_${getTimestampSuffix()}.json`;
      const latestFileName = 'LIMS_Database_Latest.json';

      // 1. Crea lo snapshot storico datato
      setStatusMessage(`Salvataggio snapshot storico "${snapshotFileName}" su Google Drive...`);
      await uploadJsonFileToDrive(token, folderId, snapshotFileName, jsonString);

      // 2. Cerca se esiste già LIMS_Database_Latest.json nella cartella e aggiornalo
      setStatusMessage(`Aggiornamento copia master "${latestFileName}" su Google Drive...`);
      const qLatest = `'${folderId}' in parents and name = '${latestFileName}' and trashed = false`;
      const latestSearchRes = await fetch(
        `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(qLatest)}&fields=files(id,name)&pageSize=1&supportsAllDrives=true&includeItemsFromAllDrives=true`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      let existingLatestId: string | undefined;
      if (latestSearchRes.ok) {
        const latestData = await latestSearchRes.json();
        if (latestData.files && latestData.files.length > 0) {
          existingLatestId = latestData.files[0].id;
        }
      }
      await uploadJsonFileToDrive(token, folderId, latestFileName, jsonString, existingLatestId);

      recordBackupSuccess(`Google Drive (/${BACKUP_FOLDER_NAME})`, snapshotFileName, new Blob([jsonString]).size);
      setSuccessMessage(
        `Backup completato su Google Drive nella cartella "${BACKUP_FOLDER_NAME}"! Salvati sia lo snapshot "${snapshotFileName}" sia la copia aggiornata "${latestFileName}".`
      );

      addAuditLogEntry(
        currentUserProfileName || selectedOperator || 'Amministratore',
        'Sistema / Database',
        'Backup Cloud su Google Drive',
        '-',
        `Cartella: ${BACKUP_FOLDER_NAME} — File: ${snapshotFileName} + ${latestFileName}`
      );
    } catch (err: any) {
      setErrorMessage(err?.message || 'Errore durante il salvataggio del backup su Google Drive.');
    } finally {
      setIsBusy(false);
      setStatusMessage('');
    }
  };

  // 3. ELENCA I FILE DI BACKUP DISPONIBILI SU GOOGLE DRIVE
  const handleListDriveBackups = async () => {
    setIsBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setStatusMessage('Ricerca dei backup LIMS presenti sul tuo Google Drive...');

    try {
      const token = await obtainDriveWriteToken();
      const q = `(name contains 'LIMS_Backup_' or name = 'LIMS_Database_Latest.json') and trashed = false`;
      const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime,size)&orderBy=modifiedTime desc&pageSize=30&supportsAllDrives=true&includeItemsFromAllDrives=true`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!res.ok) {
        if (res.status === 401) accessTokenRef.current = null;
        throw new Error(`Errore durante la lettura dei backup da Google Drive (HTTP ${res.status}).`);
      }

      const data = await res.json();
      const files: DriveBackupFileItem[] = data.files || [];
      setDriveBackupFiles(files);
      if (files.length === 0) {
        setErrorMessage('Nessun file di backup LIMS trovato sul tuo Google Drive.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Errore nella ricerca dei backup su Google Drive.');
    } finally {
      setIsBusy(false);
      setStatusMessage('');
    }
  };

  // 4. SCARICA E VERIFICA UN FILE DI BACKUP SELEZIONATO DA GOOGLE DRIVE
  const handleSelectDriveBackupForRestore = async (file: DriveBackupFileItem) => {
    setIsBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setStatusMessage(`Lettura e verifica di "${file.name}" da Google Drive...`);

    try {
      const token = await obtainDriveWriteToken();
      const res = await fetch(`https://www.googleapis.com/drive/v3/files/${file.id}?alt=media&supportsAllDrives=true`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!res.ok) {
        throw new Error(`Impossibile scaricare il file "${file.name}" da Google Drive (HTTP ${res.status}).`);
      }

      const parsed = await res.json();
      validateAndSetPendingRestore(parsed, `Google Drive: ${file.name}`);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Il file selezionato su Google Drive non è un backup LIMS valido.');
    } finally {
      setIsBusy(false);
      setStatusMessage('');
    }
  };

  // 5. CARICA UN FILE DI BACKUP (.JSON) DAL PC LOCALE
  const handleLocalFileUploadForRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    const reader = new FileReader();
    reader.onload = event => {
      try {
        const parsed = JSON.parse(String(event.target?.result || ''));
        validateAndSetPendingRestore(parsed, `File PC: ${file.name}`);
      } catch (err: any) {
        setErrorMessage(err?.message || 'Il file selezionato non è un JSON di backup LIMS valido.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const validateAndSetPendingRestore = (raw: any, sourceLabel: string) => {
    const dataBlock = raw?.data || raw;
    if (
      !dataBlock ||
      !Array.isArray(dataBlock.clients) ||
      !Array.isArray(dataBlock.prove) ||
      !Array.isArray(dataBlock.preventivi) ||
      !Array.isArray(dataBlock.accettazioni)
    ) {
      throw new Error('Struttura del file non valida: mancano le tabelle fondamentali del database LIMS (clienti, prove, preventivi, accettazioni).');
    }

    const normalizedPayload: LimsDatabaseBackupPayload = {
      meta: raw.meta || {
        app: 'LUPO 2.0 - LIMS',
        version: '2.0',
        exportedAt: new Date().toISOString(),
        exportedBy: 'Backup Esterno',
        counts: {
          clients: dataBlock.clients.length,
          prove: dataBlock.prove.length,
          pacchetti: Array.isArray(dataBlock.pacchetti) ? dataBlock.pacchetti.length : 0,
          preventivi: dataBlock.preventivi.length,
          accettazioni: dataBlock.accettazioni.length,
          praticheFatturazione: Array.isArray(dataBlock.praticheFatturazione) ? dataBlock.praticheFatturazione.length : 0,
          reagenti: Array.isArray(dataBlock.reagenti) ? dataBlock.reagenti.length : 0,
          reagentiRitirati: Array.isArray(dataBlock.reagentiRitirati) ? dataBlock.reagentiRitirati.length : 0,
          strumenti: Array.isArray(dataBlock.strumenti) ? dataBlock.strumenti.length : 0,
          operators: Array.isArray(dataBlock.operators) ? dataBlock.operators.length : 0,
          auditLogs: Array.isArray(dataBlock.auditLogs) ? dataBlock.auditLogs.length : 0,
          settingsCount: dataBlock.limsSettings ? Object.keys(dataBlock.limsSettings).length : 0
        }
      },
      data: {
        clients: dataBlock.clients,
        prove: dataBlock.prove,
        pacchetti: Array.isArray(dataBlock.pacchetti) ? dataBlock.pacchetti : [],
        preventivi: dataBlock.preventivi,
        accettazioni: dataBlock.accettazioni,
        praticheFatturazione: Array.isArray(dataBlock.praticheFatturazione) ? dataBlock.praticheFatturazione : [],
        reagenti: Array.isArray(dataBlock.reagenti) ? dataBlock.reagenti : [],
        reagentiRitirati: Array.isArray(dataBlock.reagentiRitirati) ? dataBlock.reagentiRitirati : [],
        strumenti: Array.isArray(dataBlock.strumenti) ? dataBlock.strumenti : [],
        operators: Array.isArray(dataBlock.operators) ? dataBlock.operators : operators,
        auditLogs: Array.isArray(dataBlock.auditLogs) ? dataBlock.auditLogs : auditLogs,
        limsSettings: dataBlock.limsSettings && typeof dataBlock.limsSettings === 'object' ? dataBlock.limsSettings : {}
      }
    };

    setPendingRestorePayload(normalizedPayload);
    setPendingRestoreSourceLabel(sourceLabel);
    setOperatorPassword('');
  };

  // 6. ESECUZIONE RIPRISTINO PROTETTO DA PASSWORD OPERATORE (ISO/IEC 17025)
  const handleConfirmRestore = async () => {
    if (!pendingRestorePayload) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!verifyOperatorPassword(selectedOperator, operatorPassword, operators)) {
      setErrorMessage(`La password di firma inserita per l'operatore ${selectedOperator} non è corretta.`);
      return;
    }

    setIsBusy(true);
    setStatusMessage('Ripristino completo del database LIMS in corso...');
    try {
      await onRestoreFullBackup(
        pendingRestorePayload,
        syncSupabaseOnRestore && isSupabaseConnected,
        selectedOperator,
        pendingRestoreSourceLabel
      );
      setSuccessMessage(
        `Database ripristinato con successo da "${pendingRestoreSourceLabel}"${
          syncSupabaseOnRestore && isSupabaseConnected ? ' e sincronizzato con Supabase Cloud!' : '!'
        }`
      );
      setPendingRestorePayload(null);
      setOperatorPassword('');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Errore durante il ripristino del database.');
    } finally {
      setIsBusy(false);
      setStatusMessage('');
    }
  };

  const handleSaveGoogleSettings = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('lims_google_client_id', clientId.trim());
    localStorage.setItem('lims_google_api_key', apiKey.trim());
    accessTokenRef.current = null;
    setCredentialsSavedMsg(true);
    setTimeout(() => setCredentialsSavedMsg(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden text-left">
        {/* Header Modale */}
        <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-950 text-white px-6 py-4 flex items-center justify-between border-b border-indigo-900/50 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 bg-gradient-to-br from-indigo-500 via-blue-500 to-emerald-400 rounded-xl text-white shadow-sm">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
                <path d="M12 12v9" />
                <path d="m16 16-4-4-4 4" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-sm sm:text-base uppercase tracking-wider">
                  Cassaforte Backup &amp; Ripristino Database (Google Drive / PC)
                </h3>
                <span className="text-[9px] font-mono font-black uppercase px-2 py-0.5 rounded bg-emerald-900/80 text-emerald-300 border border-emerald-500/40">
                  ISO/IEC 17025 §7.11 &amp; §8.4
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Modulo autonomo di salvataggio integrale su Google Drive e PC locale (non interferisce con il lavoro in tempo reale su Supabase)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
            title="Chiudi finestra"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Barra Navigazione Schede */}
        <div className="bg-slate-100 px-6 pt-3 border-b border-slate-200 flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('backup');
              setErrorMessage(null);
            }}
            className={`px-4 py-2.5 rounded-t-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer border-t border-x ${
              activeTab === 'backup'
                ? 'bg-white text-indigo-700 border-slate-200 shadow-2xs'
                : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900'
            }`}
          >
            <UploadCloud className="h-4 w-4" />
            <span>1. Salva Backup (Google Drive / PC)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('restore');
              setErrorMessage(null);
            }}
            className={`px-4 py-2.5 rounded-t-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer border-t border-x ${
              activeTab === 'restore'
                ? 'bg-white text-amber-700 border-slate-200 shadow-2xs'
                : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900'
            }`}
          >
            <RefreshCw className="h-4 w-4" />
            <span>2. Ripristina Database (Da Drive / PC)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('registry');
              setErrorMessage(null);
            }}
            className={`px-4 py-2.5 rounded-t-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer border-t border-x ${
              activeTab === 'registry'
                ? 'bg-white text-emerald-700 border-slate-200 shadow-2xs'
                : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            <span>3. Registro Backup</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-emerald-100 text-emerald-800">
              {backupRegistry.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('settings');
              setErrorMessage(null);
            }}
            className={`px-4 py-2.5 rounded-t-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer border-t border-x ${
              activeTab === 'settings'
                ? 'bg-white text-slate-900 border-slate-200 shadow-2xs'
                : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900'
            }`}
          >
            <Key className="h-4 w-4" />
            <span>4. Impostazioni Google Drive</span>
          </button>
        </div>

        {/* Corpo Modale */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5 text-xs text-slate-700">
          {/* Messaggi di stato / errore / successo */}
          {isBusy && (
            <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-xl flex items-center gap-3 text-indigo-900 font-bold animate-pulse">
              <RefreshCw className="h-5 w-5 text-indigo-600 animate-spin shrink-0" />
              <span>{statusMessage || 'Operazione in corso...'}</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 text-rose-800 font-semibold">
              <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{errorMessage}</div>
            </div>
          )}

          {successMessage && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3 text-emerald-900 font-bold">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{successMessage}</div>
            </div>
          )}

          {/* SCHEDA 1: SALVA BACKUP */}
          {activeTab === 'backup' && (
            <div className="space-y-5">
              {/* Stato Ultimo Backup & Conteggi Database Attuale */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    <span className="font-black text-slate-800 uppercase tracking-wider text-[11px]">
                      Fotografia Attuale del Database LIMS Pronto per il Salvataggio
                    </span>
                  </div>
                  {lastBackupInfo ? (
                    <span className="text-[10.5px] font-mono bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1">
                      <Clock className="h-3 w-3 text-emerald-600" />
                      Ultimo backup: {lastBackupInfo.dateStr} ({lastBackupInfo.destination})
                    </span>
                  ) : (
                    <span className="text-[10.5px] font-mono bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 rounded-full font-bold">
                      Nessun backup manuale ancora registrato su questo browser
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                  {[
                    { label: 'Clienti', count: clients.length },
                    { label: 'Prove & Metodi', count: prove.length },
                    { label: 'Pacchetti', count: pacchetti.length },
                    { label: 'Preventivi', count: preventivi.length },
                    { label: 'Campioni / RdP', count: accettazioni.length },
                    { label: 'Pratiche Fatt.', count: praticheFatturazione.length },
                    { label: 'Reagenti Attivi', count: reagenti.length },
                    { label: 'Storico Ritirati', count: reagentiRitirati.length },
                    { label: 'Strumentazione', count: strumenti.length },
                    { label: 'Operatori & Log', count: `${operators.length} / ${auditLogs.length}` }
                  ].map(item => (
                    <div key={item.label} className="bg-white border border-slate-200/80 rounded-xl p-2.5">
                      <span className="text-[9px] font-bold uppercase text-slate-400 block">{item.label}</span>
                      <span className="text-sm font-black font-mono text-slate-900">{item.count}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Due Opzioni di Salvataggio Manuale (Google Drive & PC) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Card 1: Google Drive Cloud */}
                <div className="p-5 bg-indigo-50/40 border-2 border-indigo-200 rounded-2xl flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-1 bg-indigo-600 text-white rounded-lg text-[10px] font-black uppercase tracking-wider">
                        Opzione A • Cloud Google Drive
                      </span>
                      <UploadCloud className="h-5 w-5 text-indigo-600" />
                    </div>
                    <h4 className="text-sm font-black text-slate-900 pt-1">
                      Salva Direttamente sul tuo Google Drive
                    </h4>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Crea automaticamente sul tuo Google Drive la cartella{' '}
                      <code className="font-mono font-bold text-indigo-900 bg-indigo-100/80 px-1.5 py-0.5 rounded">
                        {BACKUP_FOLDER_NAME}
                      </code>{' '}
                      e salva sia una copia datata (storico versioni) sia il file sempre aggiornato{' '}
                      <code className="font-mono font-bold text-slate-800">LIMS_Database_Latest.json</code>.
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-indigo-100">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={handleSaveBackupToGoogleDrive}
                      className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-black text-xs uppercase tracking-wide flex items-center justify-center gap-2 transition cursor-pointer shadow-sm"
                    >
                      <UploadCloud className="h-4 w-4" />
                      <span>Salva Backup su Google Drive Ora</span>
                    </button>
                    {!clientId.trim() && (
                      <p className="text-[10px] text-amber-800 font-semibold text-center">
                        ⚠️ Richiede Google OAuth Client ID nella scheda &ldquo;3. Impostazioni Google Drive&rdquo;.
                      </p>
                    )}
                  </div>
                </div>

                {/* Card 2: PC Locale / Google Drive Desktop */}
                <div className="p-5 bg-emerald-50/40 border-2 border-emerald-200 rounded-2xl flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-[10px] font-black uppercase tracking-wider">
                        Opzione B • File Locale / Drive Desktop
                      </span>
                      <HardDrive className="h-5 w-5 text-emerald-600" />
                    </div>
                    <h4 className="text-sm font-black text-slate-900 pt-1">
                      Scarica File Completo sul PC (.JSON)
                    </h4>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Genera istantaneamente un singolo file{' '}
                      <code className="font-mono font-bold text-emerald-900 bg-emerald-100/80 px-1.5 py-0.5 rounded">
                        LIMS_Backup_DATA_ORA.json
                      </code>{' '}
                      con l&apos;intero database. Funziona sempre (anche senza configurare chiavi OAuth) e puoi salvarlo direttamente nella tua cartella <strong>Google Drive per Desktop</strong> o chiavetta USB.
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-emerald-100">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={handleSaveToChosenFolder}
                      className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl font-black text-xs uppercase tracking-wide flex items-center justify-center gap-2 transition cursor-pointer shadow-sm"
                    >
                      <FolderOpen className="h-4 w-4" />
                      <span>Scegli Cartella (Google Drive Desktop / PC)</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={handleDownloadLocalBackup}
                      className="w-full py-2 px-4 bg-white hover:bg-emerald-50 disabled:opacity-50 text-emerald-800 border border-emerald-300 rounded-xl font-extrabold text-[11px] uppercase tracking-wide flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download Rapido nella Cartella Download (.JSON)</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SCHEDA 2: RIPRISTINA DATABASE */}
          {activeTab === 'restore' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Sorgente 1: Da Google Drive */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-slate-800 uppercase text-[11px] flex items-center gap-1.5">
                      <FolderOpen className="h-4 w-4 text-indigo-600" />
                      A. Carica Backup dal tuo Google Drive
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={handleListDriveBackups}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Cerca Backup su Drive</span>
                    </button>
                  </div>

                  {driveBackupFiles.length > 0 ? (
                    <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 bg-white border border-slate-200 rounded-xl">
                      {driveBackupFiles.map(f => (
                        <div key={f.id} className="p-2.5 flex items-center justify-between gap-2 hover:bg-indigo-50/40">
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-slate-900 truncate text-[11px]">{f.name}</div>
                            {f.modifiedTime && (
                              <div className="text-[10px] text-slate-500">
                                Modificato: {new Date(f.modifiedTime).toLocaleString('it-IT')}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSelectDriveBackupForRestore(f)}
                            className="px-2.5 py-1 bg-indigo-100 hover:bg-indigo-200 text-indigo-900 rounded-lg text-[10.5px] font-extrabold shrink-0 cursor-pointer transition"
                          >
                            Seleziona
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 italic">
                      Clicca su &ldquo;Cerca Backup su Drive&rdquo; per elencare gli snapshot salvati nel tuo account Google Drive.
                    </p>
                  )}
                </div>

                {/* Sorgente 2: Da File Locale */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <span className="font-black text-slate-800 uppercase text-[11px] flex items-center gap-1.5">
                      <FileJson className="h-4 w-4 text-emerald-600" />
                      B. Carica File di Backup dal PC (.JSON)
                    </span>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Seleziona un file <code className="font-mono font-bold">.json</code> di backup scaricato in precedenza sul computer o dalla cartella Google Drive Desktop.
                    </p>
                  </div>
                  <label className="w-full py-2.5 px-4 bg-white hover:bg-emerald-50 text-emerald-800 border-2 border-dashed border-emerald-300 rounded-xl font-extrabold text-xs text-center cursor-pointer transition block">
                    <span>📂 Sfoglia e Carica File .JSON dal PC</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={handleLocalFileUploadForRestore}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Anteprima di Sicurezza e Convalida con Password prima del Ripristino */}
              {pendingRestorePayload && (
                <div className="p-5 bg-amber-50/70 border-2 border-amber-300 rounded-2xl space-y-4 animate-fadeIn">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 pb-3">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 block">
                        Verifica Pre-Ripristino Database (ISO/IEC 17025 §7.11)
                      </span>
                      <h4 className="text-sm font-black text-slate-900">
                        Sorgente selezionata: <span className="font-mono text-indigo-800">{pendingRestoreSourceLabel}</span>
                      </h4>
                    </div>
                    <div className="text-right text-[10.5px] font-mono text-slate-600">
                      <div>Data Backup: <strong>{new Date(pendingRestorePayload.meta.exportedAt).toLocaleString('it-IT')}</strong></div>
                      <div>Esportato da: <strong>{pendingRestorePayload.meta.exportedBy}</strong></div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {[
                      { label: 'Clienti', val: pendingRestorePayload.data.clients.length },
                      { label: 'Prove', val: pendingRestorePayload.data.prove.length },
                      { label: 'Preventivi', val: pendingRestorePayload.data.preventivi.length },
                      { label: 'Campioni / RdP', val: pendingRestorePayload.data.accettazioni.length },
                      { label: 'Pratiche Fatt.', val: pendingRestorePayload.data.praticheFatturazione.length }
                    ].map(c => (
                      <div key={c.label} className="bg-white p-2 rounded-lg border border-amber-200 text-center">
                        <span className="text-[9px] font-bold uppercase text-slate-400 block">{c.label}</span>
                        <span className="text-sm font-black font-mono text-slate-900">{c.val}</span>
                      </div>
                    ))}
                  </div>

                  {isSupabaseConnected && (
                    <label className="flex items-center gap-2.5 p-3 bg-white border border-amber-200 rounded-xl cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={syncSupabaseOnRestore}
                        onChange={e => setSyncSupabaseOnRestore(e.target.checked)}
                        className="h-4 w-4 rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="text-xs font-bold text-slate-800">
                        Riallinea automaticamente anche il database Cloud Supabase con i dati di questo backup
                      </span>
                    </label>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                        Operatore Autorizzato al Ripristino (*):
                      </label>
                      <select
                        value={selectedOperator}
                        onChange={e => setSelectedOperator(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-800"
                      >
                        {operators.filter(o => o.attivo !== false).map(op => (
                          <option key={op.nome} value={op.nome}>
                            {op.nome} ({getOperatorQualificationLabel(op)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                        Password Personale Operatore (*):
                      </label>
                      <input
                        type="password"
                        value={operatorPassword}
                        onChange={e => {
                          setOperatorPassword(e.target.value);
                          setErrorMessage(null);
                        }}
                        placeholder="Digita la password dell'operatore..."
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-800"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setPendingRestorePayload(null)}
                      className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-100 cursor-pointer"
                    >
                      Annulla Selezione
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={handleConfirmRestore}
                      className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black uppercase tracking-wide flex items-center gap-1.5 cursor-pointer shadow-sm"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>Firma e Ripristina Database</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SCHEDA 3: REGISTRO STORICO BACKUP (FOGLIO REGISTRO ISO 17025) */}
          {activeTab === 'registry' && (() => {
            const weekendStatus = evaluateWeekendBackupReminder(backupRegistry, lastBackupInfo?.timestampMs);
            return (
              <div className="space-y-4">
                {/* Barra Stato Promemoria Fine Settimana + Azioni Foglio Registro */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-black text-slate-900 text-sm flex items-center gap-1.5">
                        <ClipboardList className="h-4 w-4 text-emerald-600" />
                        Foglio Registro dei Backup del Database
                      </h4>
                      {weekendStatus.shouldShowAlert ? (
                        <span className="px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 rounded-full text-[10px] font-bold">
                          Backup del fine settimana ({weekendStatus.dayNameIt}) da eseguire
                        </span>
                      ) : weekendStatus.isWeekendWindow && weekendStatus.doneInCurrentWeekend ? (
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-full text-[10px] font-bold">
                          Backup del fine settimana completato
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Ogni backup su Google Drive o PC viene registrato automaticamente con data, giorno, ora, operatore e consistenza dati. Il registro è sincronizzato anche su Supabase.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowManualForm(v => !v)}
                      className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5 text-indigo-600" />
                      <span>Registra Manuale</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportBackupRegistryExcel}
                      disabled={backupRegistry.length === 0}
                      className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                      title="Esporta l'intero registro dei backup in formato Excel (.xlsx)"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      <span>Esporta Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintBackupRegistrySheet}
                      className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                      title="Stampa il foglio registro ufficiale in formato A4 orizzontale"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Stampa Registro A4</span>
                    </button>
                  </div>
                </div>

                {/* Form Opzionale Registrazione Backup Manuale */}
                {showManualForm && (
                  <form
                    onSubmit={handleAddManualRegistryEntry}
                    className="bg-indigo-50/60 border border-indigo-200 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                  >
                    <div className="md:col-span-3">
                      <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1 flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-indigo-600" />
                        Data Backup
                      </label>
                      <input
                        type="date"
                        value={manualDateIso}
                        onChange={e => setManualDateIso(e.target.value)}
                        required
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900"
                      />
                    </div>
                    <div className="md:col-span-4">
                      <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                        Destinazione / Supporto
                      </label>
                      <input
                        type="text"
                        value={manualDestination}
                        onChange={e => setManualDestination(e.target.value)}
                        placeholder="Es. Chiavetta USB, Hard Disk Esterno, NAS..."
                        required
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                        Note (Opzionale)
                      </label>
                      <input
                        type="text"
                        value={manualNote}
                        onChange={e => setManualNote(e.target.value)}
                        placeholder="Es. Copia archivio fine settimana"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900"
                      />
                    </div>
                    <div className="md:col-span-2 flex gap-1.5">
                      <button
                        type="submit"
                        className="flex-1 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer transition"
                      >
                        Salva
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowManualForm(false)}
                        className="px-2.5 py-2 bg-white border border-slate-300 text-slate-600 rounded-xl text-xs font-bold cursor-pointer hover:bg-slate-50"
                      >
                        ×
                      </button>
                    </div>
                  </form>
                )}

                {/* Tabella Foglio Registro */}
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-100 text-slate-600 uppercase text-[10px] font-black tracking-wider sticky top-0 z-10 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3 text-center w-10">N°</th>
                          <th className="py-2.5 px-3">Data &amp; Giorno</th>
                          <th className="py-2.5 px-3 text-center">Ora</th>
                          <th className="py-2.5 px-3">Destinazione &amp; File</th>
                          <th className="py-2.5 px-3">Operatore</th>
                          <th className="py-2.5 px-3">Consistenza</th>
                          <th className="py-2.5 px-3">Esito / Note</th>
                          <th className="py-2.5 px-2 text-center w-10"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {backupRegistry.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-10 text-center text-slate-400">
                              <ClipboardList className="h-7 w-7 mx-auto mb-2 text-slate-300" />
                              <p className="font-bold text-slate-600">Nessun backup ancora registrato</p>
                              <p className="text-[11px] mt-0.5">
                                Esegui un backup dalla scheda &ldquo;1. Salva Backup&rdquo; oppure clicca &ldquo;Registra Manuale&rdquo; per iniziare il registro.
                              </p>
                            </td>
                          </tr>
                        ) : (
                          backupRegistry.map((entry, idx) => (
                            <tr key={entry.id} className="hover:bg-slate-50/80 transition">
                              <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-400">
                                {backupRegistry.length - idx}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span className="font-mono font-bold text-slate-900 block">
                                  {entry.dataFormattata}
                                </span>
                                <span className="text-[10px] text-slate-500 font-semibold">
                                  {entry.giornoSettimana}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono text-slate-700 font-semibold whitespace-nowrap">
                                {entry.ora}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className="font-bold text-slate-800 block">{entry.destinazione}</span>
                                <span className="text-[10px] font-mono text-slate-500 block truncate max-w-[230px]" title={entry.fileName}>
                                  {entry.fileName}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                                {entry.operatore}
                              </td>
                              <td className="py-2.5 px-3 text-[11px] text-slate-600 whitespace-nowrap">
                                {entry.campioniCount !== undefined ? (
                                  <div>
                                    <span>{entry.campioniCount} camp. · {entry.preventiviCount ?? 0} prev. · {entry.clientiCount ?? 0} cl.</span>
                                    {entry.dimensioneKb && (
                                      <span className="block font-mono text-[10px] text-slate-400">{entry.dimensioneKb} KB</span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                    entry.esito === 'Manuale'
                                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}
                                >
                                  {entry.esito}
                                </span>
                                {entry.note && (
                                  <span className="block text-[10.5px] text-slate-500 mt-0.5 max-w-[180px] truncate" title={entry.note}>
                                    {entry.note}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRegistryEntry(entry.id)}
                                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                                  title="Elimina questa riga dal registro"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* SCHEDA 4: IMPOSTAZIONI GOOGLE DRIVE */}
          {activeTab === 'settings' && (
            <div className="space-y-4">
              <form onSubmit={handleSaveGoogleSettings} className="space-y-4">
                <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-2xl space-y-2">
                  <h4 className="font-black text-indigo-950 text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <Key className="h-4 w-4 text-indigo-600" />
                    Credenziali OAuth 2.0 Google Drive (Sincronizzate su Supabase)
                  </h4>
                  <p className="text-[11px] text-slate-700 leading-relaxed">
                    Per permettere al browser di caricare file direttamente sul tuo Google Drive tramite API (<strong>Opzione A</strong>), Google richiede un <strong>OAuth 2.0 Client ID</strong> associato al tuo account. Una volta incollato qui sotto e premuto <em>Salva</em>, rimarrà memorizzato anche su Supabase.
                  </p>
                  <p className="text-[11px] text-emerald-800 font-bold bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                    💡 Nota: Se non hai ancora creato un OAuth Client ID su Google Cloud, puoi usare subito l&apos;<strong>Opzione B (Scarica Backup Completo su PC .JSON)</strong> nella Scheda 1, che funziona istantaneamente senza alcuna chiave!
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                      Google OAuth 2.0 Client ID (*):
                    </label>
                    <div className="relative">
                      <input
                        type={showClientId ? 'text' : 'password'}
                        value={clientId}
                        onChange={e => setClientId(e.target.value)}
                        placeholder="es. 1234567890-abcdefg.apps.googleusercontent.com"
                        className="w-full bg-white border border-slate-300 rounded-xl py-2.5 pl-3 pr-10 text-xs font-mono text-slate-800"
                      />
                      <button
                        type="button"
                        onClick={() => setShowClientId(!showClientId)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showClientId ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                      Google API Key (Opzionale):
                    </label>
                    <div className="relative">
                      <input
                        type={showApiKey ? 'text' : 'password'}
                        value={apiKey}
                        onChange={e => setApiKey(e.target.value)}
                        placeholder="es. AIzaSy..."
                        className="w-full bg-white border border-slate-300 rounded-xl py-2.5 pl-3 pr-10 text-xs font-mono text-slate-800"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey(!showApiKey)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  {credentialsSavedMsg && (
                    <span className="text-emerald-700 font-bold text-xs flex items-center gap-1">
                      <Check className="h-4 w-4" /> Credenziali salvate e sincronizzate!
                    </span>
                  )}
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black uppercase tracking-wide cursor-pointer transition shadow-xs"
                  >
                    Salva Credenziali Google
                  </button>
                </div>
              </form>

              {/* Guida Rapida Passo-Passo per ottenere o recuperare il Google OAuth Client ID */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                <h5 className="font-black text-slate-800 text-[11px] uppercase tracking-wider">
                  📖 Come recuperare o creare il tuo Google OAuth Client ID (in 2 minuti)
                </h5>
                <ol className="list-decimal pl-5 space-y-1.5 text-[11px] text-slate-600 leading-relaxed">
                  <li>
                    Se lo avevi già inserito nel modulo <strong>Fatturazione → Riconciliazione Fatture XML da Drive</strong> su un altro browser o link online, aprilo lì nella scheda <em>Configurazione Chiavi</em>, clicca sull&apos;icona dell&apos;occhio per mostrarlo e copialo qui.
                  </li>
                  <li>
                    Se invece devi crearlo da zero, apri la{' '}
                    <a
                      href="https://console.cloud.google.com/apis/credentials"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-indigo-600 font-bold underline hover:text-indigo-800"
                    >
                      Google Cloud Console (Credenziali)
                    </a>{' '}
                    con il tuo account Google.
                  </li>
                  <li>
                    Abilita la <strong>Google Drive API</strong> (menu <em>Libreria</em> → cerca &ldquo;Google Drive API&rdquo; → <em>Abilita</em>).
                  </li>
                  <li>
                    Vai su <strong>Credenziali → + Crea credenziali → ID client OAuth</strong>, scegli tipo applicazione <strong>Applicazione web</strong> e in <strong>Origini JavaScript autorizzate</strong> aggiungi l&apos;indirizzo attuale del software:{' '}
                    <code className="font-mono font-bold bg-white border border-slate-300 px-1.5 py-0.5 rounded text-slate-900">
                      {typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'}
                    </code>
                  </li>
                  <li>
                    Copia l&apos;<strong>ID client</strong> generato (termina con <code className="font-mono">.apps.googleusercontent.com</code>) e incollalo nel campo qui sopra.
                  </li>
                </ol>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-3.5 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500 shrink-0">
          <span>
            🔒 Nessun processo in background: il modulo esegue operazioni solo quando premi i pulsanti in questa finestra.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-lg transition cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
}
