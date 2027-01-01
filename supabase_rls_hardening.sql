-- =========================================================================
-- HARDENING SICUREZZA & ROW LEVEL SECURITY (RLS) — LUPO 2.0 (SUPABASE)
-- MODALITÀ OPZIONE A: CONTROLLO AMMINISTRATIVO ESCLUSIVO DI 'ADMIN'
-- (Dott. Esposito Marroccella Carmine) + OPERATIVITÀ NORMALE PER GLI ATTIVI
-- =========================================================================
-- Script 100% gratuito (PostgreSQL nativo, piano Supabase Free) e idempotente.
-- Istruzioni:
-- 1. Apri Supabase -> SQL Editor -> New query
-- 2. Incolla tutto questo script e clicca "Run"
-- 3. Conferma l'eventuale avviso di Supabase sui "DROP POLICY" (non cancella alcun dato)
-- =========================================================================

-- -------------------------------------------------------------------------
-- 1. ASSICURA COLONNE SU profili, BACKFILL auth.users E TRIGGER AUTO
-- -------------------------------------------------------------------------
ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS nome TEXT;
ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS ruolo TEXT DEFAULT 'UTENTE';
ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS attivo BOOLEAN DEFAULT true;
ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS autorizzato_firma BOOLEAN DEFAULT false;
ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS ruolo_firma TEXT;
ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS is_responsabile_tecnico BOOLEAN DEFAULT false;

-- Popola/sincronizza tutti gli utenti già esistenti in auth.users dentro public.profili
-- garantendo che l'account di Carmine Esposito Marroccella abbia ruolo 'ADMIN' e attivo = true.
INSERT INTO public.profili (id, email, nome, ruolo, attivo)
SELECT
    u.id,
    u.email,
    COALESCE(NULLIF(split_part(u.email, '@', 1), ''), 'Operatore'),
    CASE
        WHEN u.email ILIKE '%carmine%marroc%lla%' THEN 'ADMIN'
        WHEN u.email ILIKE '%amministrazione%' THEN 'AM'
        ELSE 'UTENTE'
    END,
    true
FROM auth.users u
ON CONFLICT (id) DO UPDATE
    SET email = COALESCE(public.profili.email, EXCLUDED.email),
        attivo = COALESCE(public.profili.attivo, true),
        ruolo = CASE
            WHEN EXCLUDED.email ILIKE '%carmine%marroc%lla%' THEN 'ADMIN'
            ELSE COALESCE(public.profili.ruolo, EXCLUDED.ruolo)
        END;

-- Trigger automatico: ogni futuro utente creato in Supabase Auth riceve subito una riga in profili
CREATE OR REPLACE FUNCTION public.lims_handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profili (id, email, nome, ruolo, attivo)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NULLIF(split_part(NEW.email, '@', 1), ''), 'Operatore'),
        CASE
            WHEN NEW.email ILIKE '%carmine%marroc%lla%' THEN 'ADMIN'
            WHEN NEW.email ILIKE '%amministrazione%' THEN 'AM'
            ELSE 'UTENTE'
        END,
        true
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_lims ON auth.users;
CREATE TRIGGER on_auth_user_created_lims
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.lims_handle_new_auth_user();

-- -------------------------------------------------------------------------
-- 2. FUNZIONI HELPER RLS (SECURITY DEFINER -> ZERO RICORSIONE SU profili)
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.lims_is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT auth.uid() IS NOT NULL AND EXISTS (
        SELECT 1
        FROM public.profili p
        WHERE p.id = auth.uid()
          AND COALESCE(p.attivo, true) = true
    );
$$;

CREATE OR REPLACE FUNCTION public.lims_has_role(allowed_roles TEXT[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT auth.uid() IS NOT NULL AND EXISTS (
        SELECT 1
        FROM public.profili p
        WHERE p.id = auth.uid()
          AND COALESCE(p.attivo, true) = true
          AND UPPER(TRIM(COALESCE(p.ruolo, 'UTENTE'))) = ANY(allowed_roles)
    );
$$;

REVOKE ALL ON FUNCTION public.lims_is_active_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lims_is_active_user() TO authenticated;

REVOKE ALL ON FUNCTION public.lims_has_role(TEXT[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lims_has_role(TEXT[]) TO authenticated;

-- -------------------------------------------------------------------------
-- 3. CREAZIONE EVENTUALI TABELLE MANCANTI E ABILITAZIONE RLS SU TUTTE LE 13 TABELLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.strumenti (
    id TEXT PRIMARY KEY,
    codice TEXT NOT NULL,
    nome TEXT NOT NULL,
    marca TEXT,
    modello TEXT,
    matricola TEXT,
    collocazione TEXT,
    ultima_taratura TEXT,
    prossima_taratura TEXT,
    periodicita_taratura_mesi INTEGER DEFAULT 12,
    certificato_taratura TEXT,
    ente_taratore TEXT,
    storico_tarature JSONB DEFAULT '[]'::jsonb,
    note TEXT,
    attivo BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.impostazioni_lims (
    chiave TEXT PRIMARY KEY,
    valore JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.profili ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clienti ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prove ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pacchetti ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preventivi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accettazioni ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reagenti ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reagenti_ritirati ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operatori ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pratiche_fatturazione ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.strumenti ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.impostazioni_lims ENABLE ROW LEVEL SECURITY;

-- -------------------------------------------------------------------------
-- 4. POLICY GRANULARI (OPZIONE A: GESTIONE E DELETE ESCLUSIVI DI ADMIN)
-- -------------------------------------------------------------------------

-- A) profili (Anti auto-promozione ruoli: solo ADMIN può modificare ruoli o stato attivo)
DROP POLICY IF EXISTS "Profili: tutto per autenticati" ON public.profili;
DROP POLICY IF EXISTS "Profili: lettura per attivi o proprio" ON public.profili;
DROP POLICY IF EXISTS "Profili: inserimento controllato" ON public.profili;
DROP POLICY IF EXISTS "Profili: modifica solo ADMIN/RT" ON public.profili;
DROP POLICY IF EXISTS "Profili: eliminazione solo ADMIN/RT" ON public.profili;
DROP POLICY IF EXISTS "Profili: modifica solo ADMIN" ON public.profili;
DROP POLICY IF EXISTS "Profili: eliminazione solo ADMIN" ON public.profili;

CREATE POLICY "Profili: lettura per attivi o proprio" ON public.profili
    FOR SELECT TO authenticated
    USING (id = auth.uid() OR public.lims_is_active_user());

CREATE POLICY "Profili: inserimento controllato" ON public.profili
    FOR INSERT TO authenticated
    WITH CHECK (
        public.lims_has_role(ARRAY['ADMIN'])
        OR (
            id = auth.uid()
            AND UPPER(TRIM(COALESCE(ruolo, 'UTENTE'))) = 'UTENTE'
            AND COALESCE(attivo, true) = true
        )
    );

CREATE POLICY "Profili: modifica solo ADMIN" ON public.profili
    FOR UPDATE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']))
    WITH CHECK (public.lims_has_role(ARRAY['ADMIN']));

CREATE POLICY "Profili: eliminazione solo ADMIN" ON public.profili
    FOR DELETE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']));

-- B) operatori (Lettura per attivi; gestione anagrafe firmatari e permessi solo ADMIN)
DROP POLICY IF EXISTS "Operatori: tutto per autenticati" ON public.operatori;
DROP POLICY IF EXISTS "Operatori: lettura per attivi" ON public.operatori;
DROP POLICY IF EXISTS "Operatori: inserimento solo ADMIN/RT" ON public.operatori;
DROP POLICY IF EXISTS "Operatori: modifica solo ADMIN/RT" ON public.operatori;
DROP POLICY IF EXISTS "Operatori: eliminazione solo ADMIN/RT" ON public.operatori;
DROP POLICY IF EXISTS "Operatori: inserimento solo ADMIN" ON public.operatori;
DROP POLICY IF EXISTS "Operatori: modifica solo ADMIN" ON public.operatori;
DROP POLICY IF EXISTS "Operatori: eliminazione solo ADMIN" ON public.operatori;

CREATE POLICY "Operatori: lettura per attivi" ON public.operatori
    FOR SELECT TO authenticated
    USING (public.lims_is_active_user());

CREATE POLICY "Operatori: inserimento solo ADMIN" ON public.operatori
    FOR INSERT TO authenticated
    WITH CHECK (public.lims_has_role(ARRAY['ADMIN']));

CREATE POLICY "Operatori: modifica solo ADMIN" ON public.operatori
    FOR UPDATE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']))
    WITH CHECK (public.lims_has_role(ARRAY['ADMIN']));

CREATE POLICY "Operatori: eliminazione solo ADMIN" ON public.operatori
    FOR DELETE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']));

-- C) audit_logs (ISO/IEC 17025 Append-Only: nessun UPDATE; DELETE archivio solo ADMIN)
DROP POLICY IF EXISTS "Audit Logs: tutto per autenticati" ON public.audit_logs;
DROP POLICY IF EXISTS "Audit Logs: lettura per autenticati" ON public.audit_logs;
DROP POLICY IF EXISTS "Audit Logs: inserimento per autenticati" ON public.audit_logs;
DROP POLICY IF EXISTS "Audit Logs: lettura per attivi" ON public.audit_logs;
DROP POLICY IF EXISTS "Audit Logs: inserimento per attivi" ON public.audit_logs;
DROP POLICY IF EXISTS "Audit Logs: eliminazione archivio solo ADMIN/RT" ON public.audit_logs;
DROP POLICY IF EXISTS "Audit Logs: eliminazione archivio solo ADMIN" ON public.audit_logs;

CREATE POLICY "Audit Logs: lettura per attivi" ON public.audit_logs
    FOR SELECT TO authenticated
    USING (public.lims_is_active_user());

CREATE POLICY "Audit Logs: inserimento per attivi" ON public.audit_logs
    FOR INSERT TO authenticated
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Audit Logs: eliminazione archivio solo ADMIN" ON public.audit_logs
    FOR DELETE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']));

-- D) accettazioni (Campioni & RdP: DELETE solo ADMIN; protezione RdP bloccati via trigger)
DROP POLICY IF EXISTS "Accettazioni: tutto per autenticati" ON public.accettazioni;
DROP POLICY IF EXISTS "Accettazioni: lettura per attivi" ON public.accettazioni;
DROP POLICY IF EXISTS "Accettazioni: inserimento per attivi" ON public.accettazioni;
DROP POLICY IF EXISTS "Accettazioni: modifica per attivi" ON public.accettazioni;
DROP POLICY IF EXISTS "Accettazioni: eliminazione solo ADMIN/RT" ON public.accettazioni;
DROP POLICY IF EXISTS "Accettazioni: eliminazione solo ADMIN" ON public.accettazioni;

CREATE POLICY "Accettazioni: lettura per attivi" ON public.accettazioni
    FOR SELECT TO authenticated
    USING (public.lims_is_active_user());

CREATE POLICY "Accettazioni: inserimento per attivi" ON public.accettazioni
    FOR INSERT TO authenticated
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Accettazioni: modifica per attivi" ON public.accettazioni
    FOR UPDATE TO authenticated
    USING (public.lims_is_active_user())
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Accettazioni: eliminazione solo ADMIN" ON public.accettazioni
    FOR DELETE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']));

-- E) preventivi (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Preventivi: tutto per autenticati" ON public.preventivi;
DROP POLICY IF EXISTS "Preventivi: lettura per attivi" ON public.preventivi;
DROP POLICY IF EXISTS "Preventivi: inserimento per attivi" ON public.preventivi;
DROP POLICY IF EXISTS "Preventivi: modifica per attivi" ON public.preventivi;
DROP POLICY IF EXISTS "Preventivi: eliminazione solo ADMIN/RT/AM" ON public.preventivi;
DROP POLICY IF EXISTS "Preventivi: eliminazione solo ADMIN" ON public.preventivi;

CREATE POLICY "Preventivi: lettura per attivi" ON public.preventivi
    FOR SELECT TO authenticated
    USING (public.lims_is_active_user());

CREATE POLICY "Preventivi: inserimento per attivi" ON public.preventivi
    FOR INSERT TO authenticated
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Preventivi: modifica per attivi" ON public.preventivi
    FOR UPDATE TO authenticated
    USING (public.lims_is_active_user())
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Preventivi: eliminazione solo ADMIN" ON public.preventivi
    FOR DELETE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']));

-- F) pratiche_fatturazione (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Fatturazione: tutto per autenticati" ON public.pratiche_fatturazione;
DROP POLICY IF EXISTS "Fatturazione: lettura per attivi" ON public.pratiche_fatturazione;
DROP POLICY IF EXISTS "Fatturazione: inserimento per attivi" ON public.pratiche_fatturazione;
DROP POLICY IF EXISTS "Fatturazione: modifica per attivi" ON public.pratiche_fatturazione;
DROP POLICY IF EXISTS "Fatturazione: eliminazione solo ADMIN/RT/AM" ON public.pratiche_fatturazione;
DROP POLICY IF EXISTS "Fatturazione: eliminazione solo ADMIN" ON public.pratiche_fatturazione;

CREATE POLICY "Fatturazione: lettura per attivi" ON public.pratiche_fatturazione
    FOR SELECT TO authenticated
    USING (public.lims_is_active_user());

CREATE POLICY "Fatturazione: inserimento per attivi" ON public.pratiche_fatturazione
    FOR INSERT TO authenticated
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Fatturazione: modifica per attivi" ON public.pratiche_fatturazione
    FOR UPDATE TO authenticated
    USING (public.lims_is_active_user())
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Fatturazione: eliminazione solo ADMIN" ON public.pratiche_fatturazione
    FOR DELETE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']));

-- G) clienti (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Clienti: tutto per autenticati" ON public.clienti;
DROP POLICY IF EXISTS "Clienti: lettura per attivi" ON public.clienti;
DROP POLICY IF EXISTS "Clienti: inserimento per attivi" ON public.clienti;
DROP POLICY IF EXISTS "Clienti: modifica per attivi" ON public.clienti;
DROP POLICY IF EXISTS "Clienti: eliminazione solo ADMIN/RT/AM" ON public.clienti;
DROP POLICY IF EXISTS "Clienti: eliminazione solo ADMIN" ON public.clienti;

CREATE POLICY "Clienti: lettura per attivi" ON public.clienti
    FOR SELECT TO authenticated
    USING (public.lims_is_active_user());

CREATE POLICY "Clienti: inserimento per attivi" ON public.clienti
    FOR INSERT TO authenticated
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Clienti: modifica per attivi" ON public.clienti
    FOR UPDATE TO authenticated
    USING (public.lims_is_active_user())
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Clienti: eliminazione solo ADMIN" ON public.clienti
    FOR DELETE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']));

-- H) pacchetti (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Pacchetti: tutto per autenticati" ON public.pacchetti;
DROP POLICY IF EXISTS "Pacchetti: lettura per attivi" ON public.pacchetti;
DROP POLICY IF EXISTS "Pacchetti: inserimento per attivi" ON public.pacchetti;
DROP POLICY IF EXISTS "Pacchetti: modifica per attivi" ON public.pacchetti;
DROP POLICY IF EXISTS "Pacchetti: eliminazione solo ADMIN/RT/AM" ON public.pacchetti;
DROP POLICY IF EXISTS "Pacchetti: eliminazione solo ADMIN" ON public.pacchetti;

CREATE POLICY "Pacchetti: lettura per attivi" ON public.pacchetti
    FOR SELECT TO authenticated
    USING (public.lims_is_active_user());

CREATE POLICY "Pacchetti: inserimento per attivi" ON public.pacchetti
    FOR INSERT TO authenticated
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Pacchetti: modifica per attivi" ON public.pacchetti
    FOR UPDATE TO authenticated
    USING (public.lims_is_active_user())
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Pacchetti: eliminazione solo ADMIN" ON public.pacchetti
    FOR DELETE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']));

-- I) prove (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Prove: tutto per autenticati" ON public.prove;
DROP POLICY IF EXISTS "Prove: lettura per attivi" ON public.prove;
DROP POLICY IF EXISTS "Prove: inserimento per attivi" ON public.prove;
DROP POLICY IF EXISTS "Prove: modifica per attivi" ON public.prove;
DROP POLICY IF EXISTS "Prove: eliminazione solo ADMIN/RT/VRT" ON public.prove;
DROP POLICY IF EXISTS "Prove: eliminazione solo ADMIN" ON public.prove;

CREATE POLICY "Prove: lettura per attivi" ON public.prove
    FOR SELECT TO authenticated
    USING (public.lims_is_active_user());

CREATE POLICY "Prove: inserimento per attivi" ON public.prove
    FOR INSERT TO authenticated
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Prove: modifica per attivi" ON public.prove
    FOR UPDATE TO authenticated
    USING (public.lims_is_active_user())
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Prove: eliminazione solo ADMIN" ON public.prove
    FOR DELETE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']));

-- J) strumenti (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Strumenti: tutto per autenticati" ON public.strumenti;
DROP POLICY IF EXISTS "Strumenti: lettura per attivi" ON public.strumenti;
DROP POLICY IF EXISTS "Strumenti: inserimento per attivi" ON public.strumenti;
DROP POLICY IF EXISTS "Strumenti: modifica per attivi" ON public.strumenti;
DROP POLICY IF EXISTS "Strumenti: eliminazione solo ADMIN/RT/VRT" ON public.strumenti;
DROP POLICY IF EXISTS "Strumenti: eliminazione solo ADMIN" ON public.strumenti;

CREATE POLICY "Strumenti: lettura per attivi" ON public.strumenti
    FOR SELECT TO authenticated
    USING (public.lims_is_active_user());

CREATE POLICY "Strumenti: inserimento per attivi" ON public.strumenti
    FOR INSERT TO authenticated
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Strumenti: modifica per attivi" ON public.strumenti
    FOR UPDATE TO authenticated
    USING (public.lims_is_active_user())
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Strumenti: eliminazione solo ADMIN" ON public.strumenti
    FOR DELETE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']));

-- K) reagenti_ritirati (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Reagenti ritirati: tutto per autenticati" ON public.reagenti_ritirati;
DROP POLICY IF EXISTS "Reagenti ritirati: lettura per attivi" ON public.reagenti_ritirati;
DROP POLICY IF EXISTS "Reagenti ritirati: inserimento per attivi" ON public.reagenti_ritirati;
DROP POLICY IF EXISTS "Reagenti ritirati: modifica per attivi" ON public.reagenti_ritirati;
DROP POLICY IF EXISTS "Reagenti ritirati: eliminazione solo ADMIN/RT/VRT" ON public.reagenti_ritirati;
DROP POLICY IF EXISTS "Reagenti ritirati: eliminazione solo ADMIN" ON public.reagenti_ritirati;

CREATE POLICY "Reagenti ritirati: lettura per attivi" ON public.reagenti_ritirati
    FOR SELECT TO authenticated
    USING (public.lims_is_active_user());

CREATE POLICY "Reagenti ritirati: inserimento per attivi" ON public.reagenti_ritirati
    FOR INSERT TO authenticated
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Reagenti ritirati: modifica per attivi" ON public.reagenti_ritirati
    FOR UPDATE TO authenticated
    USING (public.lims_is_active_user())
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Reagenti ritirati: eliminazione solo ADMIN" ON public.reagenti_ritirati
    FOR DELETE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']));

-- L) reagenti (Tutti gli utenti attivi possono scaricare/ritirare un flacone esaurito nel Reagentario)
DROP POLICY IF EXISTS "Reagenti: tutto per autenticati" ON public.reagenti;
DROP POLICY IF EXISTS "Reagenti: lettura per attivi" ON public.reagenti;
DROP POLICY IF EXISTS "Reagenti: inserimento per attivi" ON public.reagenti;
DROP POLICY IF EXISTS "Reagenti: modifica per attivi" ON public.reagenti;
DROP POLICY IF EXISTS "Reagenti: eliminazione per attivi" ON public.reagenti;

CREATE POLICY "Reagenti: lettura per attivi" ON public.reagenti
    FOR SELECT TO authenticated
    USING (public.lims_is_active_user());

CREATE POLICY "Reagenti: inserimento per attivi" ON public.reagenti
    FOR INSERT TO authenticated
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Reagenti: modifica per attivi" ON public.reagenti
    FOR UPDATE TO authenticated
    USING (public.lims_is_active_user())
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Reagenti: eliminazione per attivi" ON public.reagenti
    FOR DELETE TO authenticated
    USING (public.lims_is_active_user());

-- M) impostazioni_lims (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Impostazioni LIMS: tutto per autenticati" ON public.impostazioni_lims;
DROP POLICY IF EXISTS "Impostazioni LIMS: lettura per attivi" ON public.impostazioni_lims;
DROP POLICY IF EXISTS "Impostazioni LIMS: inserimento per attivi" ON public.impostazioni_lims;
DROP POLICY IF EXISTS "Impostazioni LIMS: modifica per attivi" ON public.impostazioni_lims;
DROP POLICY IF EXISTS "Impostazioni LIMS: eliminazione solo ADMIN/RT" ON public.impostazioni_lims;
DROP POLICY IF EXISTS "Impostazioni LIMS: eliminazione solo ADMIN" ON public.impostazioni_lims;

CREATE POLICY "Impostazioni LIMS: lettura per attivi" ON public.impostazioni_lims
    FOR SELECT TO authenticated
    USING (public.lims_is_active_user());

CREATE POLICY "Impostazioni LIMS: inserimento per attivi" ON public.impostazioni_lims
    FOR INSERT TO authenticated
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Impostazioni LIMS: modifica per attivi" ON public.impostazioni_lims
    FOR UPDATE TO authenticated
    USING (public.lims_is_active_user())
    WITH CHECK (public.lims_is_active_user());

CREATE POLICY "Impostazioni LIMS: eliminazione solo ADMIN" ON public.impostazioni_lims
    FOR DELETE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']));

-- -------------------------------------------------------------------------
-- 5. TRIGGER PROTEZIONE RdP APPROVATI E BLOCCATI (ISO/IEC 17025)
-- -------------------------------------------------------------------------
-- Impedisce alterazioni silenziose via API ai dati analitici/contrattuali di un RdP
-- con is_locked = true a chiunque non sia ADMIN (Dott. Esposito Marroccella Carmine),
-- lasciando comunque funzionare la registrazione dell'invio email/PEC e l'apertura di Revisioni in Bozza.
CREATE OR REPLACE FUNCTION public.lims_guard_locked_accettazione()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Permetti sempre operazioni da SQL Editor / service_role
    IF auth.uid() IS NULL THEN
        RETURN NEW;
    END IF;

    -- Permetti operazioni dirette esclusivamente all'Amministratore (ADMIN)
    IF public.lims_has_role(ARRAY['ADMIN']) THEN
        RETURN NEW;
    END IF;

    -- Se il RdP è già bloccato e rimane bloccato (non è l'apertura di una Revisione in Bozza),
    -- vieta qualsiasi modifica silenziosa a dati analitici, intestatario, firme o hash integrità.
    IF COALESCE(OLD.is_locked, false) = true
       AND COALESCE(NEW.is_locked, false) = true
       AND COALESCE(NEW.stato_revisione, 'Vigente') <> 'In Bozza' THEN
        IF OLD.codice_accettazione IS DISTINCT FROM NEW.codice_accettazione
           OR OLD.data_accettazione IS DISTINCT FROM NEW.data_accettazione
           OR OLD.descrizione_campione IS DISTINCT FROM NEW.descrizione_campione
           OR OLD.matrice IS DISTINCT FROM NEW.matrice
           OR OLD.intestatario_rapporto_cliente_id IS DISTINCT FROM NEW.intestatario_rapporto_cliente_id
           OR OLD.risultati_analisi IS DISTINCT FROM NEW.risultati_analisi
           OR OLD.dichiarazione_conformita IS DISTINCT FROM NEW.dichiarazione_conformita
           OR OLD.opinioni_interpretazioni IS DISTINCT FROM NEW.opinioni_interpretazioni
           OR OLD.nota1 IS DISTINCT FROM NEW.nota1
           OR OLD.nota2 IS DISTINCT FROM NEW.nota2
           OR OLD.firmatario_reparto1 IS DISTINCT FROM NEW.firmatario_reparto1
           OR OLD.firmatario_reparto2 IS DISTINCT FROM NEW.firmatario_reparto2
           OR OLD.firmatario_tecnico IS DISTINCT FROM NEW.firmatario_tecnico
           OR OLD.approvato_da IS DISTINCT FROM NEW.approvato_da
           OR OLD.data_emissione_rdp IS DISTINCT FROM NEW.data_emissione_rdp
           OR OLD.hash_integrita_rdp IS DISTINCT FROM NEW.hash_integrita_rdp
           OR OLD.revisione_corrente IS DISTINCT FROM NEW.revisione_corrente
           OR OLD.storico_revisioni IS DISTINCT FROM NEW.storico_revisioni THEN
            RAISE EXCEPTION 'Operazione bloccata (ISO/IEC 17025): solo l''Amministratore (ADMIN) può modificare direttamente un RdP bloccato senza aprire una Revisione formale.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_lims_guard_locked_accettazione ON public.accettazioni;
CREATE TRIGGER trg_lims_guard_locked_accettazione
    BEFORE UPDATE ON public.accettazioni
    FOR EACH ROW
    EXECUTE FUNCTION public.lims_guard_locked_accettazione();
