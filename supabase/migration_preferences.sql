-- ==============================================================================
-- MIGRATION: PREFERÊNCIAS DO INTEGRANTE (2ª HABILIDADE / INSTRUMENTO SECUNDÁRIO)
-- Execute este script no SQL Editor do Supabase para sincronizar a 2ª habilidade
-- de cada integrante entre todos os dispositivos da banda.
-- ==============================================================================

ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS secondary_instrument VARCHAR(50) DEFAULT NULL;
