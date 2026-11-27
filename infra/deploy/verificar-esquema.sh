#!/usr/bin/env bash
# Compara a base de dados de produção (DIRECT_URL) com apps/api/prisma/schema.prisma.
#
# Passa se forem iguais, ou se a base só tiver objectos A MAIS do que o schema
# (tabelas, colunas, índices ou restrições que esta versão já não usa: contracção
# ainda por fazer). Falha se faltar à base alguma coisa que o schema exige
# (migração por aplicar) ou se houver alterações de tipo/nulidade/enum.
#
# NÃO altera a base. As migrações deste projecto são SQL revisto em
# apps/api/prisma/sql e aplicado à mão (ver docs/PUBLICACAO.md).
#
# Uso: DIRECT_URL=... bash infra/deploy/verificar-esquema.sh [caminho/schema.prisma]
# PRISMA_CLI permite substituir o comando do Prisma (testes).
set -euo pipefail

SCHEMA="${1:-apps/api/prisma/schema.prisma}"
PRISMA_CLI="${PRISMA_CLI:-npx --yes prisma@5.22.0}"
: "${DIRECT_URL:?DIRECT_URL não está definido}"
# O schema declara DATABASE_URL; o diff não a usa, mas o Prisma exige que exista.
export DATABASE_URL="${DATABASE_URL:-$DIRECT_URL}"

script="$($PRISMA_CLI migrate diff --from-url "$DIRECT_URL" --to-schema-datamodel "$SCHEMA" --script)"

# O que sobra depois de tirar comentários, linhas vazias e remoções de objectos.
restante="$(printf '%s\n' "$script" \
  | grep -vE '^[[:space:]]*(--.*)?$' \
  | grep -vE '^(DROP TABLE|DROP INDEX|DROP TYPE) ' \
  | grep -vE '^ALTER TABLE "[^"]+" DROP (COLUMN|CONSTRAINT) "[^"]+"[,;]$' \
  | grep -vE '^DROP (COLUMN|CONSTRAINT) "[^"]+"[,;]$' \
  || true)"

resumo() { [ -n "${GITHUB_STEP_SUMMARY:-}" ] && printf '%s\n' "$@" >> "$GITHUB_STEP_SUMMARY" || true; }

if [ -n "$restante" ]; then
  echo "::error::A base de dados não tem o que o schema desta versão exige. Aplique e reveja a migração antes de publicar a API (docs/PUBLICACAO.md)."
  echo "SQL que tornaria a base igual ao schema:"
  printf '%s\n' "$script"
  resumo "### Base de dados: INCOMPATÍVEL" "Falta aplicar uma migração. Nada foi publicado." '```sql' "$script" '```'
  exit 1
fi

if printf '%s\n' "$script" | grep -qE '^(DROP|ALTER TABLE)'; then
  echo "Base compatível: tem objectos que esta versão já não usa (contracção por fazer):"
  printf '%s\n' "$script"
  resumo "### Base de dados: compatível (com objectos a mais)" '```sql' "$script" '```'
else
  echo "Base de dados igual ao schema."
  resumo "### Base de dados: igual ao schema"
fi
