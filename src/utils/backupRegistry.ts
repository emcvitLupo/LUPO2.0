export const BACKUP_REGISTRY_STORAGE_KEY = 'lims_backup_registry';

export interface BackupRegistryEntry {
  id: string;
  dataIso: string;            // YYYY-MM-DD
  dataFormattata: string;     // GG/MM/AAAA
  ora: string;                // HH:MM
  giornoSettimana: string;    // Lunedì..Domenica
  destinazione: string;       // Google Drive, PC Locale (File .JSON), Cartella PC / Google Drive Desktop, Manuale
  fileName: string;
  operatore: string;
  dimensioneKb?: number;
  campioniCount?: number;
  preventiviCount?: number;
  clientiCount?: number;
  esito: 'Completato' | 'Manuale';
  note?: string;
  timestampMs: number;
}

export interface WeekendBackupReminderStatus {
  isWeekendWindow: boolean;        // Venerdì (5), Sabato (6) o Domenica (0)
  dayNameIt: string;
  doneInCurrentWeekend: boolean;   // Backup già eseguito da Venerdì 00:00 della settimana corrente
  shouldShowAlert: boolean;        // Mostra l'avviso solo nel fine settimana se non ancora eseguito
  lastBackupEntry: BackupRegistryEntry | null;
  daysSinceLastBackup: number | null;
  message: string;
}

const ITALIAN_DAYS = [
  'Domenica',
  'Lunedì',
  'Martedì',
  'Mercoledì',
  'Giovedì',
  'Venerdì',
  'Sabato'
] as const;

export function getItalianWeekdayName(date: Date): string {
  return ITALIAN_DAYS[date.getDay()] || '';
}

export function formatLocalDateParts(date: Date = new Date()): {
  dataIso: string;
  dataFormattata: string;
  ora: string;
  giornoSettimana: string;
} {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return {
    dataIso: `${yyyy}-${mm}-${dd}`,
    dataFormattata: `${dd}/${mm}/${yyyy}`,
    ora: `${hh}:${min}`,
    giornoSettimana: getItalianWeekdayName(date)
  };
}

/**
 * Valuta se siamo nella finestra del fine settimana (Venerdì, Sabato o Domenica)
 * e se il backup settimanale è già stato eseguito in tale finestra.
 */
export function evaluateWeekendBackupReminder(
  registry: BackupRegistryEntry[],
  lastBackupTimestampMs?: number | null,
  now: Date = new Date()
): WeekendBackupReminderStatus {
  const day = now.getDay(); // 0 = Dom, 5 = Ven, 6 = Sab
  const dayNameIt = getItalianWeekdayName(now);
  const isWeekendWindow = day === 5 || day === 6 || day === 0;

  const sorted = [...(registry || [])].sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
  const lastBackupEntry = sorted.length > 0 ? sorted[0] : null;
  const latestTimestampMs = Math.max(
    lastBackupEntry?.timestampMs || 0,
    lastBackupTimestampMs || 0
  );

  const daysSinceLastBackup =
    latestTimestampMs > 0
      ? Math.max(0, Math.floor((now.getTime() - latestTimestampMs) / (1000 * 60 * 60 * 24)))
      : null;

  // Calcola l'inizio del fine settimana corrente (Venerdì alle 00:00:00 ora locale)
  let doneInCurrentWeekend = false;
  if (isWeekendWindow && latestTimestampMs > 0) {
    const daysBackToFriday = day === 5 ? 0 : day === 6 ? 1 : 2; // Ven->0, Sab->1, Dom->2
    const fridayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - daysBackToFriday,
      0,
      0,
      0,
      0
    );
    doneInCurrentWeekend = latestTimestampMs >= fridayStart.getTime();
  }

  const shouldShowAlert = isWeekendWindow && !doneInCurrentWeekend;

  let message = '';
  if (shouldShowAlert) {
    if (lastBackupEntry) {
      message = `Promemoria backup del fine settimana (${dayNameIt}): ultimo backup registrato il ${lastBackupEntry.dataFormattata} alle ${lastBackupEntry.ora}. Esegui il salvataggio settimanale su Google Drive o PC.`;
    } else if (daysSinceLastBackup !== null) {
      message = `Promemoria backup del fine settimana (${dayNameIt}): ultimo backup effettuato ${daysSinceLastBackup} giorni fa. Esegui il salvataggio settimanale del database.`;
    } else {
      message = `Promemoria backup del fine settimana (${dayNameIt}): non risulta ancora alcun backup nel registro. Esegui subito il salvataggio completo su Google Drive o PC.`;
    }
  } else if (isWeekendWindow && doneInCurrentWeekend && lastBackupEntry) {
    message = `Backup del fine settimana già eseguito (${lastBackupEntry.giornoSettimana} ${lastBackupEntry.dataFormattata} alle ${lastBackupEntry.ora}).`;
  } else if (lastBackupEntry) {
    message = `Ultimo backup registrato: ${lastBackupEntry.dataFormattata} alle ${lastBackupEntry.ora} (${lastBackupEntry.destinazione}).`;
  } else {
    message = 'Nessun backup ancora registrato nello storico.';
  }

  return {
    isWeekendWindow,
    dayNameIt,
    doneInCurrentWeekend,
    shouldShowAlert,
    lastBackupEntry,
    daysSinceLastBackup,
    message
  };
}

export function loadBackupRegistry(): BackupRegistryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BACKUP_REGISTRY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
      }
    }
    // Retrocompatibilità: se esiste già lims_last_backup_info ma il registro è vuoto, inizializza con quell'ultima voce
    const legacyRaw = window.localStorage.getItem('lims_last_backup_info');
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (legacy && legacy.timestampMs) {
        const dt = new Date(legacy.timestampMs);
        const parts = formatLocalDateParts(dt);
        const seeded: BackupRegistryEntry[] = [
          {
            id: `bkp_${legacy.timestampMs}`,
            dataIso: parts.dataIso,
            dataFormattata: parts.dataFormattata,
            ora: parts.ora,
            giornoSettimana: parts.giornoSettimana,
            destinazione: legacy.destination || 'Backup LIMS',
            fileName: legacy.fileName || 'LIMS_Backup.json',
            operatore: 'Amministratore',
            esito: 'Completato',
            timestampMs: legacy.timestampMs
          }
        ];
        window.localStorage.setItem(BACKUP_REGISTRY_STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      }
    }
  } catch {
    // ignora errori di parsing
  }
  return [];
}

export function saveBackupRegistry(entries: BackupRegistryEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    const sorted = [...entries].sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
    window.localStorage.setItem(BACKUP_REGISTRY_STORAGE_KEY, JSON.stringify(sorted));
    window.dispatchEvent(new CustomEvent('lims-backup-updated'));
  } catch {
    // ignora errori quota
  }
}

export function appendBackupRegistryEntry(input: {
  destinazione: string;
  fileName: string;
  operatore: string;
  dimensioneKb?: number;
  campioniCount?: number;
  preventiviCount?: number;
  clientiCount?: number;
  esito?: 'Completato' | 'Manuale';
  note?: string;
  customDate?: Date;
}): BackupRegistryEntry[] {
  const dt = input.customDate || new Date();
  const parts = formatLocalDateParts(dt);
  const entry: BackupRegistryEntry = {
    id: `bkp_${dt.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
    dataIso: parts.dataIso,
    dataFormattata: parts.dataFormattata,
    ora: parts.ora,
    giornoSettimana: parts.giornoSettimana,
    destinazione: input.destinazione,
    fileName: input.fileName,
    operatore: input.operatore || 'Amministratore',
    dimensioneKb: input.dimensioneKb,
    campioniCount: input.campioniCount,
    preventiviCount: input.preventiviCount,
    clientiCount: input.clientiCount,
    esito: input.esito || 'Completato',
    note: input.note?.trim() || undefined,
    timestampMs: dt.getTime()
  };

  const current = loadBackupRegistry();
  const updated = [entry, ...current].slice(0, 500);
  saveBackupRegistry(updated);
  return updated;
}

export function deleteBackupRegistryEntry(id: string): BackupRegistryEntry[] {
  const updated = loadBackupRegistry().filter(e => e.id !== id);
  saveBackupRegistry(updated);
  return updated;
}

export function updateBackupRegistryEntryNote(id: string, note: string): BackupRegistryEntry[] {
  const updated = loadBackupRegistry().map(e =>
    e.id === id ? { ...e, note: note.trim() || undefined } : e
  );
  saveBackupRegistry(updated);
  return updated;
}
