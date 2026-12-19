-- ==============================================================================
-- DELTA BROTHERS - MODO PALCO - SUPABASE / POSTGRESQL SCHEMA
-- ==============================================================================

-- 1. BANDS
CREATE TABLE IF NOT EXISTS bands (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    name VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Insere a banda Delta Brothers padrão
INSERT INTO bands (id, name)
VALUES ('b001-rock-band', 'Delta Brothers')
ON CONFLICT (id) DO UPDATE SET name = 'Delta Brothers';

-- 2. PROFILES (Integrantes da Banda & Permissões)
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    band_id TEXT REFERENCES bands(id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    instrument VARCHAR(50) DEFAULT 'guitar_1', -- 'guitar_1', 'guitar_2', 'acoustic_guitar', 'bass', 'drums', 'keys', 'vocals', 'backing_vocals', 'general'
    secondary_instrument VARCHAR(50) DEFAULT NULL,
    role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('admin', 'member')),
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'blocked')),
    approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 3. SONGS (Músicas, Cifras e Letras)
CREATE TABLE IF NOT EXISTS songs (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    band_id TEXT NOT NULL REFERENCES bands(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    artist VARCHAR(255) NOT NULL,
    key VARCHAR(10) NOT NULL,
    bpm INTEGER CHECK (bpm > 0 AND bpm < 350),
    duration_sec INTEGER DEFAULT 0,
    lyrics TEXT DEFAULT '',
    structure VARCHAR(255) DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 4. SETLISTS (Repertórios para Apresentações)
CREATE TABLE IF NOT EXISTS setlists (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    band_id TEXT NOT NULL REFERENCES bands(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    event_date DATE,
    venue VARCHAR(255) DEFAULT '',
    is_active BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 5. SETLIST_ITEMS (Ordem das Músicas no Show)
CREATE TABLE IF NOT EXISTS setlist_items (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    setlist_id TEXT NOT NULL REFERENCES setlists(id) ON DELETE CASCADE,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    set_block VARCHAR(50) DEFAULT 'Set 1',
    override_key VARCHAR(10),
    specific_note TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT unique_setlist_position UNIQUE (setlist_id, position)
);

-- 6. SONG_NOTES (Anotações Pessoais por Instrumento)
CREATE TABLE IF NOT EXISTS song_notes (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    instrument VARCHAR(50) NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ==============================================================================
-- TRIGGER AUTOMÁTICO: O Primeiro Usuário Cadastrado Torna-se o ADMIN Oficial
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    is_first BOOLEAN;
BEGIN
    SELECT count(*) = 0 INTO is_first FROM public.profiles;

    INSERT INTO public.profiles (id, band_id, name, email, instrument, role, status, approved_at)
    VALUES (
        NEW.id,
        'b001-rock-band',
        COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'instrument', 'guitar_1'),
        CASE WHEN is_first THEN 'admin' ELSE COALESCE(NEW.raw_user_meta_data->>'role', 'member') END,
        CASE WHEN is_first THEN 'approved' ELSE COALESCE(NEW.raw_user_meta_data->>'status', 'pending') END,
        CASE WHEN is_first THEN NOW() ELSE NULL END
    )
    ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        email = EXCLUDED.email;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Função auxiliar de verificação de Administrador
CREATE OR REPLACE FUNCTION is_admin() RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM profiles
        WHERE id = auth.uid() AND role = 'admin' AND status = 'approved'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ==============================================================================
-- ÍNDICES DE VELOCIDADE
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_songs_band_id ON songs(band_id);
CREATE INDEX IF NOT EXISTS idx_setlists_band_id_active ON setlists(band_id, is_active);
CREATE INDEX IF NOT EXISTS idx_setlist_items_setlist_pos ON setlist_items(setlist_id, position ASC);
CREATE INDEX IF NOT EXISTS idx_song_notes_song_instrument ON song_notes(song_id, instrument);
CREATE INDEX IF NOT EXISTS idx_profiles_band_id ON profiles(band_id);
CREATE INDEX IF NOT EXISTS idx_profiles_status ON profiles(status);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==============================================================================
ALTER TABLE bands ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE songs ENABLE ROW LEVEL SECURITY;
ALTER TABLE setlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE setlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE song_notes ENABLE ROW LEVEL SECURITY;

-- BANDAS
CREATE POLICY "Allow read bands" ON bands FOR SELECT USING (true);
CREATE POLICY "Allow update bands" ON bands FOR ALL USING (auth.role() = 'authenticated');

-- PERFIS (Membros)
CREATE POLICY "Allow read profiles" ON profiles FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Allow update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Allow admin manage profiles" ON profiles FOR ALL USING (is_admin());

-- MÚSICAS (Acesso para todos os integrantes autenticados da banda)
CREATE POLICY "Allow authenticated read songs" ON songs FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Allow authenticated insert songs" ON songs FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Allow authenticated update songs" ON songs FOR UPDATE USING (auth.role() = 'authenticated');
CREATE POLICY "Allow authenticated delete songs" ON songs FOR DELETE USING (auth.role() = 'authenticated');

-- SETLISTS (Acesso para todos os integrantes autenticados da banda)
CREATE POLICY "Allow authenticated read setlists" ON setlists FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Allow authenticated insert setlists" ON setlists FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Allow authenticated update setlists" ON setlists FOR UPDATE USING (auth.role() = 'authenticated');
CREATE POLICY "Allow authenticated delete setlists" ON setlists FOR DELETE USING (auth.role() = 'authenticated');

-- SETLIST_ITEMS (Ordem das músicas nos repertórios)
CREATE POLICY "Allow authenticated manage setlist_items" ON setlist_items FOR ALL USING (auth.role() = 'authenticated');

-- SONG_NOTES (Anotações dos integrantes)
CREATE POLICY "Allow authenticated manage song_notes" ON song_notes FOR ALL USING (auth.role() = 'authenticated');

-- ==============================================================================
-- 7. REDEFINIÇÃO DE SENHA PELO ADMINISTRADOR
-- ==============================================================================
-- Permite que um administrador aprovado redefina a senha de qualquer integrante.
-- A senha é criptografada com bcrypt e atualizada diretamente no auth.users do Supabase.
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.admin_reset_password(target_user_id UUID, new_password TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, auth
AS $$
BEGIN
    -- 1. Verifica se o chamador atual é um administrador aprovado
    IF NOT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin' AND status = 'approved'
    ) THEN
        RAISE EXCEPTION 'Acesso negado: apenas administradores aprovados podem redefinir senhas.';
    END IF;

    -- 2. Validação do tamanho mínimo da nova senha
    IF length(new_password) < 6 THEN
        RAISE EXCEPTION 'A nova senha deve ter no mínimo 6 caracteres.';
    END IF;

    -- 3. Atualiza a senha encriptada do usuário na tabela auth.users
    UPDATE auth.users
    SET encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')),
        updated_at = NOW()
    WHERE id = target_user_id;

    RETURN TRUE;
END;
$$;

-- Apenas usuários autenticados podem invocar a função (a verificação de admin ocorre internamente)
REVOKE EXECUTE ON FUNCTION public.admin_reset_password(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_reset_password(UUID, TEXT) TO authenticated;

-- ==============================================================================
-- 8. MÓDULO ENSAIO & TREINO EM CASA
-- ==============================================================================

-- Sessões de Ensaio
CREATE TABLE IF NOT EXISTS rehearsals (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    band_id TEXT NOT NULL REFERENCES bands(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    rehearsal_date DATE,
    location VARCHAR(255) DEFAULT '',
    notes TEXT DEFAULT '',
    is_active BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Músicas na Pauta de um Ensaio
CREATE TABLE IF NOT EXISTS rehearsal_items (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    rehearsal_id TEXT NOT NULL REFERENCES rehearsals(id) ON DELETE CASCADE,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    focus_note TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT unique_rehearsal_position UNIQUE (rehearsal_id, position)
);

-- Metadados Oficiais de Estudo / Arranjo da Música
CREATE TABLE IF NOT EXISTS song_rehearsal_meta (
    song_id TEXT PRIMARY KEY REFERENCES songs(id) ON DELETE CASCADE,
    reference_url TEXT DEFAULT '',
    tab_url TEXT DEFAULT '',
    tuning VARCHAR(100) DEFAULT 'Padrão (E)',
    guitar_1_role VARCHAR(255) DEFAULT '',
    guitar_2_role VARCHAR(255) DEFAULT '',
    arrangement_notes TEXT DEFAULT '',
    rehearsal_status VARCHAR(20) DEFAULT 'studying' CHECK (rehearsal_status IN ('studying', 'ready', 'show_ready')),
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Progresso Individual de Cada Integrante por Música
CREATE TABLE IF NOT EXISTS song_member_progress (
    id TEXT PRIMARY KEY,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    member_name VARCHAR(255) NOT NULL,
    instrument VARCHAR(50) DEFAULT 'general',
    progress INTEGER DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
    blocker_note TEXT DEFAULT '',
    not_applicable BOOLEAN DEFAULT false,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rehearsals_band_id ON rehearsals(band_id);
CREATE INDEX IF NOT EXISTS idx_rehearsal_items_pos ON rehearsal_items(rehearsal_id, position ASC);
CREATE INDEX IF NOT EXISTS idx_song_member_progress_song ON song_member_progress(song_id);
CREATE INDEX IF NOT EXISTS idx_song_member_progress_user ON song_member_progress(user_id);

ALTER TABLE rehearsals ENABLE ROW LEVEL SECURITY;
ALTER TABLE rehearsal_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE song_rehearsal_meta ENABLE ROW LEVEL SECURITY;
ALTER TABLE song_member_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow authenticated manage rehearsals" ON rehearsals FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Allow authenticated manage rehearsal_items" ON rehearsal_items FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Allow authenticated manage song_rehearsal_meta" ON song_rehearsal_meta FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Allow authenticated manage song_member_progress" ON song_member_progress FOR ALL USING (auth.role() = 'authenticated');



