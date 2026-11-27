# Publicação em produção

Workflow: `.github/workflows/deploy-azure.yml` (Actions > Deploy Azure - Biblia.ao).
Produção: API em Azure Container Apps (`biblia-production-api`, `rg-bibliaao`, subscrição
Religioso), site em Azure Static Web Apps (plano Free), base no Neon.

## 1. O que o workflow faz

| Passo | Job | Faz | Se falhar |
|---|---|---|---|
| 1 | `build-api` | Constrói a imagem e publica `ghcr.io/vassama/biblia-ao-api:<sha>` | Nada muda em produção |
| 2 | `verificar-base` | Compara a base (Neon) com `apps/api/prisma/schema.prisma` (`infra/deploy/verificar-esquema.sh`). Não altera a base | Nada muda em produção. O resumo do job mostra o SQL em falta |
| 3 | `deploy-api` | Troca a imagem (fixa no sha, com `VERSAO_APP=<sha>`), espera pela revisão com 100% do tráfego, verifica `/saude` e os endpoints do site. No fim move `:latest` | Recolhe os registos e **repõe automaticamente a imagem anterior**. O site não é publicado |
| 4 | `deploy-web` | Verifica que a API em produção serve este site, publica o site e verifica as páginas principais | Antes da publicação: o site antigo fica. Depois: ver secção 5 |

- Alvos: `tudo` (1 a 4), `api` (1 a 3), `web` (4), `imagem-api` (só 1).
- Um push para `main` equivale a `tudo`.
- Nunca correm dois deploys ao mesmo tempo (`concurrency: deploy-producao`).
- O passo 4 só corre se nenhum passo anterior falhou.
- A primeira execução com este workflow tem de ser `tudo` ou `api`, porque o passo 4 exige o endpoint `/saude`, que só existe a partir desta versão da API.

### Acesso ao Azure (login OIDC)

- O passo 3 corre no ambiente GitHub `producao` (Settings > Environments).
- A App Registration do GitHub (`86e831fd-9cd7-4466-9855-850db07cc12f`, Contributor em
  `rg-bibliaao`) tem uma credencial federada com o subject `repo:VasSamA/bibliaao:environment:producao`.
  O login funciona assim a partir de qualquer branch.
- Sem ela, o login falha com `AADSTS700213` (aconteceu em 27/11, a partir de um branch).
- As regras do ambiente (aprovação antes do deploy, branches permitidos) controlam quem
  pode publicar.

## 2. Migrações da base de dados

O projecto não usa `prisma migrate`. As migrações são SQL revisto em `apps/api/prisma/sql`, aplicado à mão e **antes** do deploy. O workflow só verifica. Nunca aplica.

### Regra: expandir primeiro, contrair depois

- **Expandir** (tabelas, colunas ou índices novos) é aplicado antes de publicar a API que os usa.
  - Colunas novas têm de aceitar `NULL` ou ter `DEFAULT`, para a API anterior continuar a inserir linhas.
  - A API anterior continua a funcionar com a base expandida. Foi o que aconteceu em 26/11.
- **Contrair** (`DROP` de colunas ou tabelas) nunca vai no mesmo deploy que deixa de as usar.
  - Primeiro publica-se a API que já não as usa. O passo 2 aceita uma base com objectos a mais.
  - Só depois, noutra janela, se aplica o `DROP`.
- O passo 2 falha se faltar à base alguma coisa que o schema exige, ou se houver mudanças de tipo, nulidade ou enum. Estas têm de ser desenhadas em fases compatíveis.

### Procedimento (PowerShell, em `apps/api`, com `DIRECT_URL` definido)

```powershell
# 1. Ver o SQL que falta (rever com atenção)
npx prisma migrate diff --from-url $env:DIRECT_URL --to-schema-datamodel prisma/schema.prisma --script
# 2. Cópia de segurança: Neon > Branches > Create branch (ex.: pre-deploy-AAAAMMDD)
# 3. Aplicar o ficheiro revisto
npx prisma db execute --url $env:DIRECT_URL --file prisma/sql/<AAAAMMDD_nome>.sql
# 4. Confirmar: deve dar "No difference detected"
npx prisma migrate diff --from-url $env:DIRECT_URL --to-schema-datamodel prisma/schema.prisma --exit-code
```

Só depois disto se corre o workflow. Os ficheiros `.down.sql` apagam dados (sessões, propostas, progresso). Não fazem parte da recuperação normal (secção 5).

## 3. Sequência de publicação

1. Migrações aplicadas e verificadas (secção 2), com o branch Neon de segurança criado.
2. Run workflow com o alvo `tudo` no branch ou commit a publicar. Pela linha de comandos:
   ```powershell
   gh workflow run deploy-azure.yml -R VasSamA/bibliaao --ref <branch> -f alvo=tudo
   gh run watch -R VasSamA/bibliaao --exit-status (gh run list -R VasSamA/bibliaao --workflow deploy-azure.yml --limit 1 --json databaseId --jq '.[0].databaseId')
   ```
3. Ler o resumo da execução: imagem anterior e nova, estado da base, versão da API e páginas.
4. Validação manual (secção 4).

## 4. Validações

### Automáticas (o workflow falha se alguma falhar)

| Onde | Verifica |
|---|---|
| Passo 2 | A base tem tudo o que o schema exige |
| Passo 3, revisão | A revisão nova fica `Provisioned` e `Running`/`RunningAtMaxScale` com 100% do tráfego, em menos de 7 min |
| Passo 3, `/saude` | 200, `versao` igual ao commit publicado e `base: ok`. Consulta `user_sessions` e `library_revisions` |
| Passo 3 e 4, endpoints | `/biblia/versoes` (200, não vazio), `/biblioteca` (200), `/auth/externo/fornecedores` (200), `/auth/refresh` com token inválido (401), `/auth/sessoes` sem token (401) |
| Passo 4, site | `/`, `/biblia`, `/estudos`, `/estudos/biblioteca`, `/login`, `/registo` respondem 200 |

### Manuais (depois de cada publicação)

1. Entrar com uma conta de administração. `/perfil/definicoes` deve mostrar a sessão actual.
2. Entrar numa janela anónima. Devem aparecer duas sessões. Terminar a outra: ela sai na acção seguinte.
3. Sair e voltar a entrar.
4. `/admin/biblioteca`: criar uma colecção de teste em rascunho. Não deve aparecer em `/estudos/biblioteca`. Apagá-la no fim.
5. Ler um capítulo da Bíblia, pesquisar e usar «Pergunte à Bíblia».

## 5. Recuperação

| Situação | Acção |
|---|---|
| Falha nos passos 1 ou 2 | Nada mudou. Corrigir e repetir |
| Falha no passo 3 | Automática: a imagem anterior é reposta e o site não é publicado. Confirmar no resumo e ler os registos no passo «Registos da revisão nova» |
| A API nova passou mas está com erros | Repor à mão (comando abaixo). A base fica como está: a API anterior é compatível com a base expandida |
| Falha no passo 4 antes de publicar | O site antigo continua. Normalmente significa que a API em produção não é a versão certa |
| O site publicado tem erros | Run workflow com o alvo `web` no commit anterior. A API pode ficar |
| Problema de dados | Corrigir pela administração. Em último caso, restaurar a partir do branch Neon de segurança |

Repor a API à mão:

```powershell
# imagem anterior: ver "Antes:" no resumo do workflow, ou:
az containerapp revision list -n biblia-production-api -g rg-bibliaao -o table `
  --query "[].{rev:name,activa:properties.active,imagem:properties.template.containers[0].image}"
az containerapp update -n biblia-production-api -g rg-bibliaao `
  --image ghcr.io/vassama/biblia-ao-api:<sha-anterior> --set-env-vars VERSAO_APP=<sha-anterior> -o none
```

Repor o site:

```powershell
gh workflow run deploy-azure.yml -R VasSamA/bibliaao --ref <commit-ou-branch-anterior> -f alvo=web
```

Nota: o workflow do commit anterior pode ser uma versão antiga deste ficheiro (sem verificações). Para o alvo `web`, isso não faz mal.

## 6. Sessões dos utilizadores

- Uma troca de imagem não termina sessões, desde que o formato dos tokens não mude.
- As sessões vivem na base (`user_sessions`), e o access token é validado contra a base em cada pedido.
- Quando o formato muda, como em 26/11 (tokens antigos sem `sid`), todos os utilizadores têm de voltar a entrar uma vez. Isto deve ser dito nas notas da publicação.

## 7. Registo de publicações

| Data | API | Site | Notas |
|---|---|---|---|
| 26/27-11-2026 | `fa21967` (revisão `0000005`) | `fa21967` | Biblioteca, sessões, propostas. Migrações aplicadas à mão em 26/11. Primeira tentativa (revisão `0000003`) falhou porque a imagem ainda não tinha sido construída; foi reposta `df67684`. Todas as sessões anteriores terminaram (tokens sem `sid`). Publicado à mão, antes desta versão do workflow |
| 27-11-2026 | `71fc6c5` | `71fc6c5` | Primeiro deploy pelo workflow novo (run 45999288278), alvo `tudo`: base igual ao schema, API e site verificados automaticamente. Sem migrações e sem impacto nas sessões. Antes: 1.ª tentativa (`b54d609`) parou no login OIDC (AADSTS700213, credencial só para `main`); corrigido com o ambiente `producao` |
