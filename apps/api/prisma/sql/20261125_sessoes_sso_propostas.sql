-- ==========================================================
-- Biblia.ao - Sessões, contas externas, propostas da biblioteca
-- e progresso concorrente (2026-11-25)
-- ==========================================================
-- Aplicar DEPOIS de 20261124_biblioteca_estudos.sql.
-- Só aditivo: novas tabelas, novas colunas com valor por omissão e índices.
-- Não apaga nem altera dados existentes, com duas notas:
--  * refresh_tokens passa a ter índice ÚNICO em "tokenHash". A tabela nunca
--    foi usada pelo código até agora (deve estar vazia); se não estiver, o
--    índice falha e nada é aplicado (transacção). Verificar antes:
--      SELECT count(*), count(DISTINCT "tokenHash") FROM refresh_tokens;
--  * As leituras já marcadas como concluídas (completedReadingIds) são
--    copiadas para library_reading_marks. A coluna antiga fica intacta.
-- Impacto nas sessões: os refresh tokens actuais (JWT sem registo na base)
-- deixam de ser aceites pela nova API; cada utilizador entra uma vez de novo.
-- Reversão: 20261125_sessoes_sso_propostas.down.sql
-- ==========================================================

BEGIN;

-- CreateEnum
CREATE TYPE "LibraryRevisionStatus" AS ENUM ('PENDENTE', 'APROVADA', 'REJEITADA', 'DESACTUALIZADA', 'RETIRADA');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "hasPassword" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "refresh_tokens" ADD COLUMN     "sessionId" TEXT,
ADD COLUMN     "usedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "library_collections" ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "library_studies" ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "library_units" ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "library_readings" ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "library_reading_progress" ADD COLUMN     "lastOpenedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "user_sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'password',
    "userAgent" TEXT,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "revokedReason" TEXT,

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_identities" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "tenantId" TEXT,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMP(3),

    CONSTRAINT "user_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_flows" (
    "id" TEXT NOT NULL,
    "stateHash" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "userId" TEXT,
    "codeVerifier" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "redirectTo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "exchangeCodeHash" TEXT,
    "resultUserId" TEXT,
    "consumedAt" TIMESTAMP(3),

    CONSTRAINT "auth_flows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_reading_marks" (
    "userId" TEXT NOT NULL,
    "readingId" TEXT NOT NULL,
    "completed" BOOLEAN NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_reading_marks_pkey" PRIMARY KEY ("userId","readingId")
);

-- CreateTable
CREATE TABLE "library_revisions" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'campos',
    "baseVersion" INTEGER NOT NULL,
    "changes" JSONB NOT NULL,
    "previous" JSONB NOT NULL,
    "status" "LibraryRevisionStatus" NOT NULL DEFAULT 'PENDENTE',
    "authorId" TEXT NOT NULL,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "user_sessions_userId_revokedAt_idx" ON "user_sessions"("userId", "revokedAt");

-- CreateIndex
CREATE INDEX "user_identities_userId_idx" ON "user_identities"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "user_identities_provider_subject_key" ON "user_identities"("provider", "subject");

-- CreateIndex
CREATE UNIQUE INDEX "auth_flows_stateHash_key" ON "auth_flows"("stateHash");

-- CreateIndex
CREATE UNIQUE INDEX "auth_flows_exchangeCodeHash_key" ON "auth_flows"("exchangeCodeHash");

-- CreateIndex
CREATE INDEX "auth_flows_expiresAt_idx" ON "auth_flows"("expiresAt");

-- CreateIndex
CREATE INDEX "library_revisions_entityType_entityId_status_idx" ON "library_revisions"("entityType", "entityId", "status");

-- CreateIndex
CREATE INDEX "library_revisions_authorId_status_idx" ON "library_revisions"("authorId", "status");

-- CreateIndex
CREATE INDEX "library_revisions_status_createdAt_idx" ON "library_revisions"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_tokenHash_key" ON "refresh_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "refresh_tokens_sessionId_idx" ON "refresh_tokens"("sessionId");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "user_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_identities" ADD CONSTRAINT "user_identities_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_marks" ADD CONSTRAINT "library_reading_marks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_marks" ADD CONSTRAINT "library_reading_marks_readingId_fkey" FOREIGN KEY ("readingId") REFERENCES "library_readings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_revisions" ADD CONSTRAINT "library_revisions_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_revisions" ADD CONSTRAINT "library_revisions_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Dados: copiar o estado "lida" existente para a nova tabela (uma linha por leitura).
INSERT INTO "library_reading_marks" ("userId", "readingId", "completed", "changedAt", "updatedAt")
SELECT p."userId", r.id, true, p."updatedAt", CURRENT_TIMESTAMP
FROM "library_reading_progress" p
CROSS JOIN LATERAL unnest(p."completedReadingIds") AS c(reading_id)
JOIN "library_readings" r ON r.id = c.reading_id
ON CONFLICT ("userId", "readingId") DO NOTHING;

UPDATE "library_reading_progress" SET "lastOpenedAt" = "updatedAt";

COMMIT;
