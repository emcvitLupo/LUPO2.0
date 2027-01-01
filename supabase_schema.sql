-- =========================================================================
-- SCHEMA GENERALE IDEMPOTENTE DEL DATABASE PER LUPO 2.0 (MODULO SUPABASE CLOUD)
-- =========================================================================
-- Istruzioni per l'uso:
-- 1. Accedi alla console del tuo progetto Supabase (https://supabase.com).
-- 2. Seleziona la voce "SQL Editor" dal menu laterale sinistro.
-- 3. Clicca su "New query" per creare una nuova scheda vuota.
-- 4. Copia tutto questo codice e incollalo all'interno dell'editor SQL.
-- 5. Clicca sul pulsante "Run" in basso a destra per eseguire le query di creazione/aggiornamento.
-- =========================================================================

-- 1. TABELLA: clienti
CREATE TABLE IF NOT EXISTS clienti (
    id TEXT PRIMARY KEY,
    denominazione TEXT NOT NULL,
    nome TEXT,
    cognome TEXT,
    partita_iva TEXT,
    codice_fiscale TEXT,
    email TEXT,
    pec TEXT,
    codice_destinatario TEXT,
    telefono TEXT,
    indirizzo TEXT,
    comune TEXT,
    note TEXT,
    fatturato_annuo JSONB DEFAULT '{}'::jsonb,
    categorie_fatturato JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. TABELLA: prove
CREATE TABLE IF NOT EXISTS prove (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    categoria_merceologica TEXT NOT NULL,
    metodo_analitico TEXT NOT NULL,
    prezzo_listino NUMERIC NOT NULL DEFAULT 0,
    tempo_esecuzione_giorni INTEGER NOT NULL DEFAULT 0,
    descrizione TEXT,
    accreditata_accredia BOOLEAN DEFAULT false NOT NULL,
    punti_incertezza JSONB DEFAULT '[]'::jsonb,
    punti_ripetibilita JSONB DEFAULT '[]'::jsonb,
    limite_quantificazione TEXT,
    unita_misura TEXT,
    limiti_riferimento JSONB DEFAULT '[]'::jsonb,
    formula_calcolo TEXT,
    variabili_calcolo JSONB DEFAULT '[]'::jsonb,
    tecnico_esecutore TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE prove ADD COLUMN IF NOT EXISTS limite_quantificazione TEXT;
ALTER TABLE prove ADD COLUMN IF NOT EXISTS unita_misura TEXT;
ALTER TABLE prove ADD COLUMN IF NOT EXISTS limiti_riferimento JSONB DEFAULT '[]'::jsonb;
ALTER TABLE prove ADD COLUMN IF NOT EXISTS formula_calcolo TEXT;
ALTER TABLE prove ADD COLUMN IF NOT EXISTS variabili_calcolo JSONB DEFAULT '[]'::jsonb;
ALTER TABLE prove ADD COLUMN IF NOT EXISTS tecnico_esecutore TEXT;

-- 3. TABELLA: pacchetti
CREATE TABLE IF NOT EXISTS pacchetti (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    descrizione TEXT,
    categoria_merceologica TEXT NOT NULL,
    prove_ids JSONB DEFAULT '[]'::jsonb,
    prezzo_scontato NUMERIC NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. TABELLA: preventivi
CREATE TABLE IF NOT EXISTS preventivi (
    id TEXT PRIMARY KEY,
    codice TEXT NOT NULL UNIQUE,
    cliente_id TEXT,
    data_creazione TEXT NOT NULL,
    stato TEXT DEFAULT 'In Approvazione' NOT NULL,
    prove_selezionate JSONB DEFAULT '[]'::jsonb,
    pacchetti_selezionati JSONB DEFAULT '[]'::jsonb,
    totale NUMERIC NOT NULL DEFAULT 0,
    sconto_percentuale NUMERIC,
    nascondi_prezzi_singoli BOOLEAN DEFAULT false NOT NULL,
    is_totale_manuale_forfait BOOLEAN DEFAULT false,
    totale_manuale_forfait NUMERIC,
    note TEXT,
    nota_qualita_personalizzata TEXT,
    stato_history JSONB DEFAULT '[]'::jsonb,
    validita_offerta TEXT,
    oggetto_offerta TEXT,
    premessa_offerta TEXT,
    modalita_condizioni TEXT,
    metodo_campionamento TEXT,
    quantita_campione TEXT,
    tempo_consegna TEXT,
    modalita_invio_rapporto TEXT,
    prova_subappaltata TEXT,
    titolo_modulo TEXT,
    include_privacy BOOLEAN DEFAULT false NOT NULL,
    privacy_text TEXT,
    professionista_id TEXT,
    nome_professionista TEXT,
    cliente_finale_id TEXT,
    nome_cliente_finale TEXT,
    include_contract BOOLEAN DEFAULT false NOT NULL,
    contract_text TEXT,
    contract_model_name TEXT,
    contract_model_code TEXT,
    nome_modulo TEXT,
    note_qualita_accredia TEXT,
    materiali_campionamento TEXT,
    note_accettazione TEXT,
    altro_condizioni TEXT,
    destinatario_finale TEXT,
    numero_protocollo TEXT,
    data_protocollo TEXT,
    revisione INTEGER DEFAULT 0,
    is_revisione BOOLEAN DEFAULT false,
    codice_origine TEXT,
    preventivo_origine_id TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS is_totale_manuale_forfait BOOLEAN DEFAULT false;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS totale_manuale_forfait NUMERIC;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS validita_offerta TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS oggetto_offerta TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS premessa_offerta TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS modalita_condizioni TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS metodo_campionamento TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS quantita_campione TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS tempo_consegna TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS modalita_invio_rapporto TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS prova_subappaltata TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS titolo_modulo TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS include_privacy BOOLEAN DEFAULT false;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS privacy_text TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS professionista_id TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS nome_professionista TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS cliente_finale_id TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS nome_cliente_finale TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS include_contract BOOLEAN DEFAULT false;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS contract_text TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS contract_model_name TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS contract_model_code TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS nome_modulo TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS numero_protocollo TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS data_protocollo TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS revisione INTEGER DEFAULT 0;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS is_revisione BOOLEAN DEFAULT false;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS codice_origine TEXT;
ALTER TABLE preventivi ADD COLUMN IF NOT EXISTS preventivo_origine_id TEXT;

-- 5. TABELLA: reagenti
CREATE TABLE IF NOT EXISTS reagenti (
    id TEXT PRIMARY KEY,
    numero_progressivo INTEGER,
    nome TEXT NOT NULL,
    formula_chimica TEXT,
    marca_produttore TEXT,
    fornitore TEXT,
    codice_prodotto TEXT,
    tipologia TEXT,
    lotto TEXT,
    data_scadenza TEXT,
    data_scadenza_chiusa TEXT,
    data_scadenza_aperta TEXT,
    data_apertura TEXT,
    data_ultima_rivalidazione TEXT,
    data_nuova_scadenza TEXT,
    condizioni_conservazione TEXT,
    applicazione TEXT,
    certificato TEXT,
    codice_mr TEXT,
    quantita_disponibile NUMERIC DEFAULT 0,
    unita_misura TEXT,
    collocazione TEXT,
    livello_sotto_scorta NUMERIC DEFAULT 0,
    costo NUMERIC,
    anno_acquisto INTEGER,
    data_acquisto TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE reagenti ADD COLUMN IF NOT EXISTS fornitore TEXT;
ALTER TABLE reagenti ADD COLUMN IF NOT EXISTS numero_progressivo INTEGER;
ALTER TABLE reagenti ADD COLUMN IF NOT EXISTS data_acquisto TEXT;
ALTER TABLE reagenti ADD COLUMN IF NOT EXISTS data_apertura TEXT;
ALTER TABLE reagenti ADD COLUMN IF NOT EXISTS data_scadenza_chiusa TEXT;
ALTER TABLE reagenti ADD COLUMN IF NOT EXISTS data_scadenza_aperta TEXT;
ALTER TABLE reagenti ADD COLUMN IF NOT EXISTS data_ultima_rivalidazione TEXT;
ALTER TABLE reagenti ADD COLUMN IF NOT EXISTS data_nuova_scadenza TEXT;
ALTER TABLE reagenti ADD COLUMN IF NOT EXISTS condizioni_conservazione TEXT;
ALTER TABLE reagenti ADD COLUMN IF NOT EXISTS applicazione TEXT;
ALTER TABLE reagenti ADD COLUMN IF NOT EXISTS certificato TEXT;
ALTER TABLE reagenti ADD COLUMN IF NOT EXISTS codice_mr TEXT;

-- 6. TABELLA: reagenti_ritirati
CREATE TABLE IF NOT EXISTS reagenti_ritirati (
    id TEXT PRIMARY KEY,
    reagente_id TEXT,
    nome TEXT NOT NULL,
    formula_chimica TEXT,
    marca_produttore TEXT,
    fornitore TEXT,
    lotto TEXT,
    tipologia TEXT,
    quantita_ritirata NUMERIC NOT NULL,
    unita_misura TEXT NOT NULL,
    costo_ritirato NUMERIC NOT NULL DEFAULT 0,
    anno_ritiro INTEGER DEFAULT 2026 NOT NULL,
    data_ritiro TEXT NOT NULL,
    motivo TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE reagenti_ritirati ADD COLUMN IF NOT EXISTS fornitore TEXT;

-- 7. TABELLA: accettazioni (Rapporti Di Prova / Campioni)
CREATE TABLE IF NOT EXISTS accettazioni (
    id TEXT PRIMARY KEY,
    codice_accettazione TEXT NOT NULL UNIQUE,
    data_accettazione TEXT NOT NULL,
    descrizione_campione TEXT NOT NULL,
    matrice TEXT NOT NULL,
    quantita_campione TEXT NOT NULL,
    temperatura_arrivo TEXT,
    stato_in_arrivo TEXT DEFAULT 'Idoneo' NOT NULL,
    intestatario_rapporto_cliente_id TEXT,
    destinatario_fattura_cliente_id TEXT,
    preventivo_associato_id TEXT,
    prove_selezionate_da_preventivo JSONB DEFAULT '[]'::jsonb,
    consegna_prevista TEXT,
    note_lab TEXT,
    analisi_stato TEXT DEFAULT 'In Attesa' NOT NULL,
    operator_registrazione TEXT,
    operator_registrazione_ruolo TEXT,
    risultati_analisi JSONB DEFAULT '[]'::jsonb,
    categoria_merceologica TEXT,
    informazioni_cliente TEXT,
    destinatario_finale TEXT,
    etichetta_campione TEXT,
    imballaggio TEXT,
    campionato_da TEXT,
    procedura_campionamento TEXT,
    ora_ricevimento TEXT,
    data_inizio_prova TEXT,
    data_termine_prova TEXT,
    nota1 TEXT,
    nota2 TEXT,
    dichiarazione_conformita TEXT,
    opinioni_interpretazioni TEXT,
    stato_history JSONB DEFAULT '[]'::jsonb,
    firmatario_reparto1 TEXT,
    firmatario_reparto2 TEXT,
    firmatario_tecnico TEXT,
    ruolo_firmatario_tecnico TEXT,
    giustificazione_non_idoneita TEXT,
    data_prelievo TEXT,
    ora_prelievo TEXT,
    consegnante_relazione TEXT,
    punto_prelievo TEXT,
    temperatura_trasporto TEXT,
    temperatura_conservazione_lab TEXT,
    comune_prelievo TEXT,
    qualita_consegnante TEXT,
    autorizzazione_cliente TEXT,
    riferimento_autorizzazione_email TEXT,
    temp_accettazione_conforme TEXT,
    temp_trasporto_conforme TEXT,
    temp_conservazione_conforme TEXT,
    ricezione_condizioni_mpg069 TEXT,
    revisione_corrente INTEGER DEFAULT 0 NOT NULL,
    revisione_motivo TEXT,
    tipologia_revisione TEXT,
    stato_revisione TEXT DEFAULT 'Vigente',
    is_locked BOOLEAN DEFAULT false,
    data_revisione TEXT,
    storico_revisioni JSONB DEFAULT '[]'::jsonb,
    dati_etichetta_nutrizionale JSONB,
    dati_classificazione_rifiuto JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS prove_selezionate_da_preventivo JSONB DEFAULT '[]'::jsonb;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS tipologia_revisione TEXT;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS stato_revisione TEXT DEFAULT 'Vigente';
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT false;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS dati_etichetta_nutrizionale JSONB;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS dati_classificazione_rifiuto JSONB;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS rdp_inviato_il TEXT;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS rdp_inviato_canale TEXT;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS rdp_inviato_destinatario TEXT;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS stato_emissione_rdp TEXT;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS riesaminato_da TEXT;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS ruolo_riesaminatore TEXT;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS data_ora_riesame TEXT;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS note_riesame_tecnico TEXT;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS approvato_da TEXT;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS ruolo_approvatore TEXT;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS data_ora_approvazione TEXT;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS data_emissione_rdp TEXT;
ALTER TABLE accettazioni ADD COLUMN IF NOT EXISTS hash_integrita_rdp TEXT;

-- 8. TABELLA: operatori
CREATE TABLE IF NOT EXISTS operatori (
    nome TEXT PRIMARY KEY,
    ruolo TEXT NOT NULL,
    password TEXT NOT NULL,
    email TEXT,
    attivo BOOLEAN DEFAULT true NOT NULL,
    autorizzato_firma BOOLEAN DEFAULT false NOT NULL,
    ruolo_firma TEXT,
    is_responsabile_reparto BOOLEAN DEFAULT false NOT NULL,
    is_responsabile_tecnico BOOLEAN DEFAULT false NOT NULL,
    aree_competenza JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE operatori ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE operatori ADD COLUMN IF NOT EXISTS aree_competenza JSONB DEFAULT '[]'::jsonb;

-- 9. TABELLA: pratiche_fatturazione
CREATE TABLE IF NOT EXISTS pratiche_fatturazione (
    id TEXT PRIMARY KEY,
    numero_campione TEXT NOT NULL,
    cliente_id TEXT,
    nome_cliente TEXT,
    partita_iva TEXT,
    codice_fiscale TEXT,
    numero_preventivo TEXT,
    data_accettazione TEXT NOT NULL,
    importo NUMERIC NOT NULL DEFAULT 0,
    stato_fatturazione TEXT DEFAULT 'Da fatturare' NOT NULL,
    numero_fattura TEXT,
    data_fattura TEXT,
    note TEXT,
    pagato BOOLEAN DEFAULT false NOT NULL,
    data_pagamento TEXT,
    numero_protocollo_rdp TEXT,
    data_invio_rdp TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE pratiche_fatturazione ADD COLUMN IF NOT EXISTS codice_fiscale TEXT;
ALTER TABLE pratiche_fatturazione ADD COLUMN IF NOT EXISTS numero_protocollo_rdp TEXT;
ALTER TABLE pratiche_fatturazione ADD COLUMN IF NOT EXISTS data_invio_rdp TEXT;

-- 10. TABELLA: audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    data_ora TEXT NOT NULL,
    utente TEXT NOT NULL,
    sezione TEXT NOT NULL,
    campo TEXT NOT NULL,
    valore_precedente TEXT,
    valore_nuovo TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 11. TABELLA: strumenti (Strumentazione & Tarature ISO 17025)
CREATE TABLE IF NOT EXISTS strumenti (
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

-- 12. TABELLA: impostazioni_lims (Sincronizzazione Cloud multi-PC di dizionari, modelli e configurazioni)
CREATE TABLE IF NOT EXISTS impostazioni_lims (
    chiave TEXT PRIMARY KEY,
    valore JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 13. TABELLA: profili (Collegata a Supabase Auth)
CREATE TABLE IF NOT EXISTS profili (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT,
    nome TEXT,
    ruolo TEXT DEFAULT 'UTENTE' CHECK (ruolo IN ('RT', 'AM', 'VRT', 'ADMIN', 'UTENTE')),
    attivo BOOLEAN DEFAULT true,
    autorizzato_firma BOOLEAN DEFAULT false,
    ruolo_firma TEXT,
    is_responsabile_tecnico BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS nome TEXT;
ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS ruolo TEXT DEFAULT 'UTENTE';
ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS attivo BOOLEAN DEFAULT true;
ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS autorizzato_firma BOOLEAN DEFAULT false;
ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS ruolo_firma TEXT;
ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS is_responsabile_tecnico BOOLEAN DEFAULT false;

-- =========================================================================
-- CONFIGURAZIONE ROW LEVEL SECURITY (RLS), FUNZIONI DI RUOLO E TRIGGER ISO 17025
-- =========================================================================
-- Backfill automatico degli utenti già presenti in auth.users dentro public.profili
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

-- Trigger automatico creazione profilo per nuovi utenti auth.users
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

-- Funzioni helper RLS (SECURITY DEFINER per evitare ricorsione su profili)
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

-- profili (anti auto-promozione ruoli: gestione esclusiva ADMIN)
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

-- operatori (gestione anagrafe e permessi solo ADMIN)
DROP POLICY IF EXISTS "Operatori: tutto per autenticati" ON public.operatori;
DROP POLICY IF EXISTS "Operatori: lettura per attivi" ON public.operatori;
DROP POLICY IF EXISTS "Operatori: inserimento solo ADMIN/RT" ON public.operatori;
DROP POLICY IF EXISTS "Operatori: modifica solo ADMIN/RT" ON public.operatori;
DROP POLICY IF EXISTS "Operatori: eliminazione solo ADMIN/RT" ON public.operatori;
DROP POLICY IF EXISTS "Operatori: inserimento solo ADMIN" ON public.operatori;
DROP POLICY IF EXISTS "Operatori: modifica solo ADMIN" ON public.operatori;
DROP POLICY IF EXISTS "Operatori: eliminazione solo ADMIN" ON public.operatori;

CREATE POLICY "Operatori: lettura per attivi" ON public.operatori
    FOR SELECT TO authenticated USING (public.lims_is_active_user());
CREATE POLICY "Operatori: inserimento solo ADMIN" ON public.operatori
    FOR INSERT TO authenticated WITH CHECK (public.lims_has_role(ARRAY['ADMIN']));
CREATE POLICY "Operatori: modifica solo ADMIN" ON public.operatori
    FOR UPDATE TO authenticated
    USING (public.lims_has_role(ARRAY['ADMIN']))
    WITH CHECK (public.lims_has_role(ARRAY['ADMIN']));
CREATE POLICY "Operatori: eliminazione solo ADMIN" ON public.operatori
    FOR DELETE TO authenticated USING (public.lims_has_role(ARRAY['ADMIN']));

-- audit_logs (ISO/IEC 17025 append-only; DELETE archivio solo ADMIN)
DROP POLICY IF EXISTS "Audit Logs: tutto per autenticati" ON public.audit_logs;
DROP POLICY IF EXISTS "Audit Logs: lettura per autenticati" ON public.audit_logs;
DROP POLICY IF EXISTS "Audit Logs: inserimento per autenticati" ON public.audit_logs;
DROP POLICY IF EXISTS "Audit Logs: lettura per attivi" ON public.audit_logs;
DROP POLICY IF EXISTS "Audit Logs: inserimento per attivi" ON public.audit_logs;
DROP POLICY IF EXISTS "Audit Logs: eliminazione archivio solo ADMIN/RT" ON public.audit_logs;
DROP POLICY IF EXISTS "Audit Logs: eliminazione archivio solo ADMIN" ON public.audit_logs;

CREATE POLICY "Audit Logs: lettura per attivi" ON public.audit_logs
    FOR SELECT TO authenticated USING (public.lims_is_active_user());
CREATE POLICY "Audit Logs: inserimento per attivi" ON public.audit_logs
    FOR INSERT TO authenticated WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Audit Logs: eliminazione archivio solo ADMIN" ON public.audit_logs
    FOR DELETE TO authenticated USING (public.lims_has_role(ARRAY['ADMIN']));

-- accettazioni (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Accettazioni: tutto per autenticati" ON public.accettazioni;
DROP POLICY IF EXISTS "Accettazioni: lettura per attivi" ON public.accettazioni;
DROP POLICY IF EXISTS "Accettazioni: inserimento per attivi" ON public.accettazioni;
DROP POLICY IF EXISTS "Accettazioni: modifica per attivi" ON public.accettazioni;
DROP POLICY IF EXISTS "Accettazioni: eliminazione solo ADMIN/RT" ON public.accettazioni;
DROP POLICY IF EXISTS "Accettazioni: eliminazione solo ADMIN" ON public.accettazioni;

CREATE POLICY "Accettazioni: lettura per attivi" ON public.accettazioni
    FOR SELECT TO authenticated USING (public.lims_is_active_user());
CREATE POLICY "Accettazioni: inserimento per attivi" ON public.accettazioni
    FOR INSERT TO authenticated WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Accettazioni: modifica per attivi" ON public.accettazioni
    FOR UPDATE TO authenticated USING (public.lims_is_active_user()) WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Accettazioni: eliminazione solo ADMIN" ON public.accettazioni
    FOR DELETE TO authenticated USING (public.lims_has_role(ARRAY['ADMIN']));

-- preventivi (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Preventivi: tutto per autenticati" ON public.preventivi;
DROP POLICY IF EXISTS "Preventivi: lettura per attivi" ON public.preventivi;
DROP POLICY IF EXISTS "Preventivi: inserimento per attivi" ON public.preventivi;
DROP POLICY IF EXISTS "Preventivi: modifica per attivi" ON public.preventivi;
DROP POLICY IF EXISTS "Preventivi: eliminazione solo ADMIN/RT/AM" ON public.preventivi;
DROP POLICY IF EXISTS "Preventivi: eliminazione solo ADMIN" ON public.preventivi;

CREATE POLICY "Preventivi: lettura per attivi" ON public.preventivi
    FOR SELECT TO authenticated USING (public.lims_is_active_user());
CREATE POLICY "Preventivi: inserimento per attivi" ON public.preventivi
    FOR INSERT TO authenticated WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Preventivi: modifica per attivi" ON public.preventivi
    FOR UPDATE TO authenticated USING (public.lims_is_active_user()) WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Preventivi: eliminazione solo ADMIN" ON public.preventivi
    FOR DELETE TO authenticated USING (public.lims_has_role(ARRAY['ADMIN']));

-- pratiche_fatturazione (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Fatturazione: tutto per autenticati" ON public.pratiche_fatturazione;
DROP POLICY IF EXISTS "Fatturazione: lettura per attivi" ON public.pratiche_fatturazione;
DROP POLICY IF EXISTS "Fatturazione: inserimento per attivi" ON public.pratiche_fatturazione;
DROP POLICY IF EXISTS "Fatturazione: modifica per attivi" ON public.pratiche_fatturazione;
DROP POLICY IF EXISTS "Fatturazione: eliminazione solo ADMIN/RT/AM" ON public.pratiche_fatturazione;
DROP POLICY IF EXISTS "Fatturazione: eliminazione solo ADMIN" ON public.pratiche_fatturazione;

CREATE POLICY "Fatturazione: lettura per attivi" ON public.pratiche_fatturazione
    FOR SELECT TO authenticated USING (public.lims_is_active_user());
CREATE POLICY "Fatturazione: inserimento per attivi" ON public.pratiche_fatturazione
    FOR INSERT TO authenticated WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Fatturazione: modifica per attivi" ON public.pratiche_fatturazione
    FOR UPDATE TO authenticated USING (public.lims_is_active_user()) WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Fatturazione: eliminazione solo ADMIN" ON public.pratiche_fatturazione
    FOR DELETE TO authenticated USING (public.lims_has_role(ARRAY['ADMIN']));

-- clienti (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Clienti: tutto per autenticati" ON public.clienti;
DROP POLICY IF EXISTS "Clienti: lettura per attivi" ON public.clienti;
DROP POLICY IF EXISTS "Clienti: inserimento per attivi" ON public.clienti;
DROP POLICY IF EXISTS "Clienti: modifica per attivi" ON public.clienti;
DROP POLICY IF EXISTS "Clienti: eliminazione solo ADMIN/RT/AM" ON public.clienti;
DROP POLICY IF EXISTS "Clienti: eliminazione solo ADMIN" ON public.clienti;

CREATE POLICY "Clienti: lettura per attivi" ON public.clienti
    FOR SELECT TO authenticated USING (public.lims_is_active_user());
CREATE POLICY "Clienti: inserimento per attivi" ON public.clienti
    FOR INSERT TO authenticated WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Clienti: modifica per attivi" ON public.clienti
    FOR UPDATE TO authenticated USING (public.lims_is_active_user()) WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Clienti: eliminazione solo ADMIN" ON public.clienti
    FOR DELETE TO authenticated USING (public.lims_has_role(ARRAY['ADMIN']));

-- pacchetti (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Pacchetti: tutto per autenticati" ON public.pacchetti;
DROP POLICY IF EXISTS "Pacchetti: lettura per attivi" ON public.pacchetti;
DROP POLICY IF EXISTS "Pacchetti: inserimento per attivi" ON public.pacchetti;
DROP POLICY IF EXISTS "Pacchetti: modifica per attivi" ON public.pacchetti;
DROP POLICY IF EXISTS "Pacchetti: eliminazione solo ADMIN/RT/AM" ON public.pacchetti;
DROP POLICY IF EXISTS "Pacchetti: eliminazione solo ADMIN" ON public.pacchetti;

CREATE POLICY "Pacchetti: lettura per attivi" ON public.pacchetti
    FOR SELECT TO authenticated USING (public.lims_is_active_user());
CREATE POLICY "Pacchetti: inserimento per attivi" ON public.pacchetti
    FOR INSERT TO authenticated WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Pacchetti: modifica per attivi" ON public.pacchetti
    FOR UPDATE TO authenticated USING (public.lims_is_active_user()) WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Pacchetti: eliminazione solo ADMIN" ON public.pacchetti
    FOR DELETE TO authenticated USING (public.lims_has_role(ARRAY['ADMIN']));

-- prove (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Prove: tutto per autenticati" ON public.prove;
DROP POLICY IF EXISTS "Prove: lettura per attivi" ON public.prove;
DROP POLICY IF EXISTS "Prove: inserimento per attivi" ON public.prove;
DROP POLICY IF EXISTS "Prove: modifica per attivi" ON public.prove;
DROP POLICY IF EXISTS "Prove: eliminazione solo ADMIN/RT/VRT" ON public.prove;
DROP POLICY IF EXISTS "Prove: eliminazione solo ADMIN" ON public.prove;

CREATE POLICY "Prove: lettura per attivi" ON public.prove
    FOR SELECT TO authenticated USING (public.lims_is_active_user());
CREATE POLICY "Prove: inserimento per attivi" ON public.prove
    FOR INSERT TO authenticated WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Prove: modifica per attivi" ON public.prove
    FOR UPDATE TO authenticated USING (public.lims_is_active_user()) WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Prove: eliminazione solo ADMIN" ON public.prove
    FOR DELETE TO authenticated USING (public.lims_has_role(ARRAY['ADMIN']));

-- strumenti (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Strumenti: tutto per autenticati" ON public.strumenti;
DROP POLICY IF EXISTS "Strumenti: lettura per attivi" ON public.strumenti;
DROP POLICY IF EXISTS "Strumenti: inserimento per attivi" ON public.strumenti;
DROP POLICY IF EXISTS "Strumenti: modifica per attivi" ON public.strumenti;
DROP POLICY IF EXISTS "Strumenti: eliminazione solo ADMIN/RT/VRT" ON public.strumenti;
DROP POLICY IF EXISTS "Strumenti: eliminazione solo ADMIN" ON public.strumenti;

CREATE POLICY "Strumenti: lettura per attivi" ON public.strumenti
    FOR SELECT TO authenticated USING (public.lims_is_active_user());
CREATE POLICY "Strumenti: inserimento per attivi" ON public.strumenti
    FOR INSERT TO authenticated WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Strumenti: modifica per attivi" ON public.strumenti
    FOR UPDATE TO authenticated USING (public.lims_is_active_user()) WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Strumenti: eliminazione solo ADMIN" ON public.strumenti
    FOR DELETE TO authenticated USING (public.lims_has_role(ARRAY['ADMIN']));

-- reagenti_ritirati (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Reagenti ritirati: tutto per autenticati" ON public.reagenti_ritirati;
DROP POLICY IF EXISTS "Reagenti ritirati: lettura per attivi" ON public.reagenti_ritirati;
DROP POLICY IF EXISTS "Reagenti ritirati: inserimento per attivi" ON public.reagenti_ritirati;
DROP POLICY IF EXISTS "Reagenti ritirati: modifica per attivi" ON public.reagenti_ritirati;
DROP POLICY IF EXISTS "Reagenti ritirati: eliminazione solo ADMIN/RT/VRT" ON public.reagenti_ritirati;
DROP POLICY IF EXISTS "Reagenti ritirati: eliminazione solo ADMIN" ON public.reagenti_ritirati;

CREATE POLICY "Reagenti ritirati: lettura per attivi" ON public.reagenti_ritirati
    FOR SELECT TO authenticated USING (public.lims_is_active_user());
CREATE POLICY "Reagenti ritirati: inserimento per attivi" ON public.reagenti_ritirati
    FOR INSERT TO authenticated WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Reagenti ritirati: modifica per attivi" ON public.reagenti_ritirati
    FOR UPDATE TO authenticated USING (public.lims_is_active_user()) WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Reagenti ritirati: eliminazione solo ADMIN" ON public.reagenti_ritirati
    FOR DELETE TO authenticated USING (public.lims_has_role(ARRAY['ADMIN']));

-- reagenti (tutti gli utenti attivi possono scaricare/ritirare un flacone esaurito)
DROP POLICY IF EXISTS "Reagenti: tutto per autenticati" ON public.reagenti;
DROP POLICY IF EXISTS "Reagenti: lettura per attivi" ON public.reagenti;
DROP POLICY IF EXISTS "Reagenti: inserimento per attivi" ON public.reagenti;
DROP POLICY IF EXISTS "Reagenti: modifica per attivi" ON public.reagenti;
DROP POLICY IF EXISTS "Reagenti: eliminazione per attivi" ON public.reagenti;

CREATE POLICY "Reagenti: lettura per attivi" ON public.reagenti
    FOR SELECT TO authenticated USING (public.lims_is_active_user());
CREATE POLICY "Reagenti: inserimento per attivi" ON public.reagenti
    FOR INSERT TO authenticated WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Reagenti: modifica per attivi" ON public.reagenti
    FOR UPDATE TO authenticated USING (public.lims_is_active_user()) WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Reagenti: eliminazione per attivi" ON public.reagenti
    FOR DELETE TO authenticated USING (public.lims_is_active_user());

-- impostazioni_lims (DELETE solo ADMIN)
DROP POLICY IF EXISTS "Impostazioni LIMS: tutto per autenticati" ON public.impostazioni_lims;
DROP POLICY IF EXISTS "Impostazioni LIMS: lettura per attivi" ON public.impostazioni_lims;
DROP POLICY IF EXISTS "Impostazioni LIMS: inserimento per attivi" ON public.impostazioni_lims;
DROP POLICY IF EXISTS "Impostazioni LIMS: modifica per attivi" ON public.impostazioni_lims;
DROP POLICY IF EXISTS "Impostazioni LIMS: eliminazione solo ADMIN/RT" ON public.impostazioni_lims;
DROP POLICY IF EXISTS "Impostazioni LIMS: eliminazione solo ADMIN" ON public.impostazioni_lims;

CREATE POLICY "Impostazioni LIMS: lettura per attivi" ON public.impostazioni_lims
    FOR SELECT TO authenticated USING (public.lims_is_active_user());
CREATE POLICY "Impostazioni LIMS: inserimento per attivi" ON public.impostazioni_lims
    FOR INSERT TO authenticated WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Impostazioni LIMS: modifica per attivi" ON public.impostazioni_lims
    FOR UPDATE TO authenticated USING (public.lims_is_active_user()) WITH CHECK (public.lims_is_active_user());
CREATE POLICY "Impostazioni LIMS: eliminazione solo ADMIN" ON public.impostazioni_lims
    FOR DELETE TO authenticated USING (public.lims_has_role(ARRAY['ADMIN']));

-- Trigger ISO/IEC 17025: protezione RdP approvati e bloccati (modifica diretta riservata ad ADMIN)
CREATE OR REPLACE FUNCTION public.lims_guard_locked_accettazione()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN NEW;
    END IF;
    IF public.lims_has_role(ARRAY['ADMIN']) THEN
        RETURN NEW;
    END IF;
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

-- =========================================================================
-- INDICI PER PRESTAZIONI E CARICAMENTO FILTRATO PER ANNO
-- =========================================================================
CREATE INDEX IF NOT EXISTS idx_accettazioni_data_accettazione ON accettazioni (data_accettazione DESC);
CREATE INDEX IF NOT EXISTS idx_preventivi_data_creazione ON preventivi (data_creazione DESC);
CREATE INDEX IF NOT EXISTS idx_pratiche_fatturazione_data_accettazione ON pratiche_fatturazione (data_accettazione DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);
