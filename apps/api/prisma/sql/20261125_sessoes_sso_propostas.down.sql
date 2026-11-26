-- Reversão de 20261125_sessoes_sso_propostas.sql.
-- ATENÇÃO: apaga sessões (todos ficam sem sessão), contas Microsoft/Google
-- associadas, propostas da biblioteca e as marcas "lida" criadas depois da
-- migração. As colunas antigas (completedReadingIds) não são tocadas.
BEGIN;
DROP TABLE IF EXISTS "library_revisions";
DROP TYPE IF EXISTS "LibraryRevisionStatus";
DROP TABLE IF EXISTS "library_reading_marks";
DROP TABLE IF EXISTS "auth_flows";
DROP TABLE IF EXISTS "user_identities";
ALTER TABLE "refresh_tokens" DROP CONSTRAINT IF EXISTS "refresh_tokens_sessionId_fkey";
DROP INDEX IF EXISTS "refresh_tokens_sessionId_idx";
DROP INDEX IF EXISTS "refresh_tokens_tokenHash_key";
ALTER TABLE "refresh_tokens" DROP COLUMN IF EXISTS "sessionId", DROP COLUMN IF EXISTS "usedAt";
DROP TABLE IF EXISTS "user_sessions";
ALTER TABLE "library_reading_progress" DROP COLUMN IF EXISTS "lastOpenedAt";
ALTER TABLE "library_collections" DROP COLUMN IF EXISTS "version";
ALTER TABLE "library_studies" DROP COLUMN IF EXISTS "version";
ALTER TABLE "library_units" DROP COLUMN IF EXISTS "version";
ALTER TABLE "library_readings" DROP COLUMN IF EXISTS "version";
ALTER TABLE "users" DROP COLUMN IF EXISTS "hasPassword";
COMMIT;
