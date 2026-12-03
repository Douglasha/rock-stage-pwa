-- ==============================================================================
-- MIGRATION: MÓDULO ENSAIO & TREINO EM CASA (DELTA BROTHERS)
-- Execute este script no SQL Editor do Supabase para habilitar a sincronização
-- em nuvem da aba Ensaio, referências oficiais e progresso dos integrantes.
-- ==============================================================================

-- 1. Sessões de Ensaio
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

-- 2. Músicas na Pauta de um Ensaio
CREATE TABLE IF NOT EXISTS rehearsal_items (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    rehearsal_id TEXT NOT NULL REFERENCES rehearsals(id) ON DELETE CASCADE,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    focus_note TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT unique_rehearsal_position UNIQUE (rehearsal_id, position)
);

-- 3. Metadados Oficiais de Estudo / Arranjo da Música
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

-- 4. Progresso Individual de Cada Integrante por Música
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

-- Índices
CREATE INDEX IF NOT EXISTS idx_rehearsals_band_id ON rehearsals(band_id);
CREATE INDEX IF NOT EXISTS idx_rehearsal_items_pos ON rehearsal_items(rehearsal_id, position ASC);
CREATE INDEX IF NOT EXISTS idx_song_member_progress_song ON song_member_progress(song_id);
CREATE INDEX IF NOT EXISTS idx_song_member_progress_user ON song_member_progress(user_id);

-- Row Level Security (RLS)
ALTER TABLE rehearsals ENABLE ROW LEVEL SECURITY;
ALTER TABLE rehearsal_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE song_rehearsal_meta ENABLE ROW LEVEL SECURITY;
ALTER TABLE song_member_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated manage rehearsals" ON rehearsals;
CREATE POLICY "Allow authenticated manage rehearsals" ON rehearsals FOR ALL USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow authenticated manage rehearsal_items" ON rehearsal_items;
CREATE POLICY "Allow authenticated manage rehearsal_items" ON rehearsal_items FOR ALL USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow authenticated manage song_rehearsal_meta" ON song_rehearsal_meta;
CREATE POLICY "Allow authenticated manage song_rehearsal_meta" ON song_rehearsal_meta FOR ALL USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow authenticated manage song_member_progress" ON song_member_progress;
CREATE POLICY "Allow authenticated manage song_member_progress" ON song_member_progress FOR ALL USING (auth.role() = 'authenticated');
