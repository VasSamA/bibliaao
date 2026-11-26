-- Reversão da Biblioteca de Estudos (2026-11-24).
-- ATENÇÃO: apaga as tabelas library_* e TODO o conteúdo da biblioteca
-- (colecções, estudos, lições, leituras e progresso). Fazer backup antes.
-- Não toca em nenhuma outra tabela.
BEGIN;
DROP TABLE IF EXISTS "library_reading_progress";
DROP TABLE IF EXISTS "library_readings";
DROP TABLE IF EXISTS "library_units";
DROP TABLE IF EXISTS "library_studies";
DROP TABLE IF EXISTS "library_collections";
COMMIT;
