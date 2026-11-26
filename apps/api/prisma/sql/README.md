# Alterações SQL para rever antes de aplicar

O projecto aplica o esquema com `prisma db push` (não há histórico `prisma/migrations`).
Para alterações em produção, cada mudança fica aqui como SQL revisível, gerado com
`prisma migrate diff` entre o `schema.prisma` anterior e o novo.

| Ficheiro | O que faz | Reversão |
|---|---|---|
| `20261124_biblioteca_estudos.sql` | Cria as 5 tabelas `library_*` da Biblioteca de Estudos. Só aditivo. | `20261124_biblioteca_estudos.down.sql` |
| `20261125_sessoes_sso_propostas.sql` | Sessões (`user_sessions`), contas externas (`user_identities`), fluxos OIDC (`auth_flows`), propostas (`library_revisions`), marcas "lida" (`library_reading_marks`); colunas novas com valor por omissão (`version`, `hasPassword`, `lastOpenedAt`, `refresh_tokens.sessionId/usedAt`); copia as leituras concluídas para a nova tabela. Aplicar **depois** da anterior. | `20261125_sessoes_sso_propostas.down.sql` |

Impacto da segunda: nenhum dado apagado; os utilizadores têm de entrar uma vez de novo (ver
`docs/AUTENTICACAO.md`). Antes de aplicar, confirmar que `refresh_tokens` não tem hashes repetidos:
`SELECT count(*), count(DISTINCT "tokenHash") FROM refresh_tokens;` (a tabela nunca foi usada).

## Como verificar e aplicar (Neon)

Correr a partir de `apps/api`, em PowerShell, com a ligação **directa** do Neon (sem `-pooler`).
Recomenda-se testar primeiro num **branch** do Neon (cópia instantânea da base de produção).

```powershell
$env:DIRECT_URL = Read-Host 'Neon - ligação directa' -MaskInput
$env:DATABASE_URL = $env:DIRECT_URL

# 1. Ver a diferença real entre a base e o schema.prisma (não altera nada).
#    O resultado deve ser igual à soma dos ficheiros por aplicar (sem a parte de dados).
npx prisma migrate diff --from-url $env:DIRECT_URL --to-schema-datamodel prisma/schema.prisma --script

# 2. Aplicar (só depois de rever o passo 1).
npx prisma db execute --file prisma/sql/20261124_biblioteca_estudos.sql --schema prisma/schema.prisma
npx prisma db execute --file prisma/sql/20261125_sessoes_sso_propostas.sql --schema prisma/schema.prisma

# 3. Confirmar que já não há diferenças.
npx prisma migrate diff --from-url $env:DIRECT_URL --to-schema-datamodel prisma/schema.prisma --exit-code
```

Se o passo 1 mostrar **qualquer** `DROP` ou `ALTER` de tabelas existentes, parar: a base
de produção não corresponde ao `schema.prisma` do repositório e é preciso perceber porquê antes.

Equivalente com a convenção actual: `npx prisma db push` (aplica exactamente as mesmas
tabelas, mas sem o passo de revisão do SQL).
