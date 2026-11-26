-- ==========================================================
-- Biblia.ao - Biblioteca de Estudos (2026-11-24)
-- ==========================================================
-- Alteração só ADITIVA: cria 5 tabelas novas (library_*) e respectivos
-- índices e chaves estrangeiras. Não altera, renomeia nem apaga nenhuma
-- tabela, coluna ou dado existente. Usa o enum "ContentStatus" já existente.
--
-- Gerado com `prisma migrate diff` entre o schema.prisma anterior e o actual.
-- Rever antes de aplicar. Ver prisma/sql/README.md (como verificar e aplicar).
-- Reversão: 20261124_biblioteca_estudos.down.sql
-- ==========================================================

BEGIN;

-- CreateTable
CREATE TABLE "library_collections" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "coverImageUrl" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "status" "ContentStatus" NOT NULL DEFAULT 'RASCUNHO',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_studies" (
    "id" TEXT NOT NULL,
    "collectionId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "description" TEXT,
    "coverImageUrl" TEXT,
    "coverImageAlt" TEXT,
    "unitLabel" TEXT NOT NULL DEFAULT 'Lição',
    "readingLabel" TEXT NOT NULL DEFAULT 'Leitura',
    "year" INTEGER,
    "quarter" INTEGER,
    "startsOn" DATE,
    "endsOn" DATE,
    "credits" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "status" "ContentStatus" NOT NULL DEFAULT 'RASCUNHO',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_studies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_units" (
    "id" TEXT NOT NULL,
    "studyId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "number" INTEGER,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "coverImageUrl" TEXT,
    "coverImageAlt" TEXT,
    "memoryVerseText" TEXT,
    "memoryVerseReference" TEXT,
    "startsOn" DATE,
    "endsOn" DATE,
    "order" INTEGER NOT NULL DEFAULT 0,
    "status" "ContentStatus" NOT NULL DEFAULT 'RASCUNHO',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_readings" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "label" TEXT,
    "title" TEXT NOT NULL,
    "date" DATE,
    "coverImageUrl" TEXT,
    "coverImageAlt" TEXT,
    "memoryVerseText" TEXT,
    "memoryVerseReference" TEXT,
    "references" TEXT[],
    "content" JSONB NOT NULL DEFAULT '[]',
    "order" INTEGER NOT NULL DEFAULT 0,
    "status" "ContentStatus" NOT NULL DEFAULT 'RASCUNHO',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_readings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_reading_progress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "studyId" TEXT NOT NULL,
    "readingId" TEXT NOT NULL,
    "completedReadingIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_reading_progress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "library_collections_slug_key" ON "library_collections"("slug");

-- CreateIndex
CREATE INDEX "library_collections_status_order_idx" ON "library_collections"("status", "order");

-- CreateIndex
CREATE UNIQUE INDEX "library_studies_slug_key" ON "library_studies"("slug");

-- CreateIndex
CREATE INDEX "library_studies_collectionId_status_order_idx" ON "library_studies"("collectionId", "status", "order");

-- CreateIndex
CREATE INDEX "library_units_studyId_status_order_idx" ON "library_units"("studyId", "status", "order");

-- CreateIndex
CREATE UNIQUE INDEX "library_units_studyId_slug_key" ON "library_units"("studyId", "slug");

-- CreateIndex
CREATE INDEX "library_readings_unitId_status_order_idx" ON "library_readings"("unitId", "status", "order");

-- CreateIndex
CREATE INDEX "library_readings_date_idx" ON "library_readings"("date");

-- CreateIndex
CREATE UNIQUE INDEX "library_readings_unitId_slug_key" ON "library_readings"("unitId", "slug");

-- CreateIndex
CREATE INDEX "library_reading_progress_userId_updatedAt_idx" ON "library_reading_progress"("userId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "library_reading_progress_userId_studyId_key" ON "library_reading_progress"("userId", "studyId");

-- AddForeignKey
ALTER TABLE "library_studies" ADD CONSTRAINT "library_studies_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "library_collections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_units" ADD CONSTRAINT "library_units_studyId_fkey" FOREIGN KEY ("studyId") REFERENCES "library_studies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_readings" ADD CONSTRAINT "library_readings_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "library_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_progress" ADD CONSTRAINT "library_reading_progress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_progress" ADD CONSTRAINT "library_reading_progress_studyId_fkey" FOREIGN KEY ("studyId") REFERENCES "library_studies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_progress" ADD CONSTRAINT "library_reading_progress_readingId_fkey" FOREIGN KEY ("readingId") REFERENCES "library_readings"("id") ON DELETE CASCADE ON UPDATE CASCADE;


COMMIT;
