# Autenticação, sessões e início de sessão com Microsoft e Google

Revisão de 2026-11-25. Substitui os refresh tokens JWT sem estado por sessões guardadas
na base de dados, com revogação, e acrescenta «Continuar com Microsoft» e «Continuar com Google».

## 1. Sessões

| Elemento | Comportamento |
|---|---|
| Sessão (`user_sessions`) | Uma por início de sessão / dispositivo. Guarda fornecedor (`password`, `microsoft`, `google`), navegador e IP. Termina após `JWT_REFRESH_EXPIRES_IN` (30 dias) **sem uso**; cada renovação estende o prazo. |
| Refresh token | Valor aleatório opaco; na base só fica o hash SHA-256 (`refresh_tokens.tokenHash`). **Uso único**: cada renovação gasta-o e emite outro (rotação). |
| Reutilização | Usar outra vez um refresh token já gasto, mais de 30 s depois, é tratado como roubo: **a sessão inteira é revogada** e registada (`auth.sessao.revogar.reutilizacao`). |
| Renovações simultâneas | Dentro de 30 s (dois separadores, pedidos em paralelo) não há revogação: o segundo pedido recebe só um access token novo e `refreshToken: null`; o navegador mantém o refresh token que o outro separador guardou. |
| Access token | JWT de 15 min com o id da sessão (`sid`). Em **cada pedido** a API confirma que a sessão existe, não foi revogada nem expirou, e que a conta está activa. O perfil (role) vem da base, não do token. |

### Revogação

| Situação | Efeito | Onde |
|---|---|---|
| Terminar sessão neste dispositivo | Revoga a sessão actual. Aceita o refresh token (mesmo já rodado) ou o access token (mesmo expirado). Idempotente. | `POST /auth/logout`; botões «Sair» e «Terminar sessão» |
| Dispositivo perdido | Revoga uma sessão concreta da própria conta. | `DELETE /auth/sessoes/:id`; Definições > Sessões activas |
| Terminar todas as outras (ou todas) | Revoga todas as sessões da conta, excepto a actual (ou todas com `incluirEsta`). | `POST /auth/sessoes/terminar-todas` |
| Palavra-passe alterada | Revoga as sessões dos outros dispositivos. | `PATCH /utilizadores/perfil/senha` |
| Conta desactivada | Revoga todas as sessões; login (senha, Microsoft, Google) e renovação recusados. Reactivar não ressuscita sessões antigas. | `PATCH /utilizadores/:id/desativar` / `reativar` (administrador) |
| Suporte / administrador | Termina todas as sessões de um utilizador. | `POST /utilizadores/:id/terminar-sessoes` (administrador) |

**Access tokens já emitidos**: deixam de ser aceites **de imediato** após qualquer revogação,
porque cada pedido valida a sessão. Custo: uma leitura indexada à base por pedido autenticado.

### No navegador (`apps/web/lib/api.ts`, `apps/web/lib/sessao.ts`)

- Ao receber 401, renova uma vez e repete o pedido; pedidos simultâneos partilham a mesma renovação.
- Se outro separador já renovou, usa o token novo sem chamar a API.
- **Terminar sessão a meio de uma renovação**: o logout muda primeiro uma "geração" guardada em
  `localStorage`; a resposta da renovação que chegar depois é descartada. Do lado do servidor, o
  logout revoga a sessão a partir do refresh token antigo, por isso os tokens dessa resposta
  tardia também já não funcionam (testado nos dois lados).
- Ao sair, o progresso de leitura da conta é retirado do dispositivo (fica guardado na conta).

### Impacto da migração nas sessões existentes

Os refresh tokens emitidos antes desta versão eram JWT sem registo na base e não podem ser
convertidos. Depois do deploy da nova API **todos os utilizadores terão de entrar uma vez de novo**
(o site mostra a página «Entrar» na primeira acção autenticada). Nenhum dado é apagado.

## 1.1 Conta de administração principal (admin master)

`vass_ama@hotmail.com` é **sempre** `SUPER_ADMINISTRADOR` (lista fixa em
`apps/api/src/common/utils/contas-protegidas.ts`; outras podem ser acrescentadas em `SUPER_ADMIN_EMAILS`).

- **Endereço reservado**: como o site ainda não verifica e-mails, ninguém o pode registar pelo site nem
  criar uma conta com ele por Microsoft/Google (quem o fizesse primeiro ficaria com o perfil).
- **Criada ou confirmada só pelo operador**, uma vez, contra a base certa (Neon), a partir de `apps/api`:
  `npm run admin:garantir` (pede nome e palavra-passe, mín. 12 caracteres; com a conta já existente
  pede confirmação; `--nova-senha` define nova palavra-passe). Fica registado em `audit_logs`
  (`admin.master.garantir`).
- **Protegida**: ninguém a pode despromover nem desactivar pela API (nem ela própria); outro
  administrador não lhe pode terminar as sessões. Ao arrancar, a API repõe `SUPER_ADMINISTRADOR` e
  conta activa se tiverem sido alterados na base (`admin.master.reposto`).
- **Entrar com a conta Microsoft** do mesmo endereço: entrar uma vez com a palavra-passe e associar em
  Definições > Contas associadas; daí em diante «Continuar com Microsoft» entra nesta conta, com o perfil completo.

## 2. Microsoft e Google

Fluxo OIDC oficial «authorization code» com **PKCE (S256)**, `state` e `nonce`, todo no backend:

1. O site pede `POST /auth/externo/:fornecedor/iniciar` (ou `.../associar`, com sessão) e é
   enviado para a página do fornecedor.
2. O fornecedor devolve o utilizador a `GET /auth/externo/:fornecedor/retorno` (na API).
3. A API troca o código (com o segredo e o `code_verifier`) e **valida o id_token**: assinatura
   pelas chaves públicas do fornecedor, emissor, audiência, `nonce` e validade.
4. A API redirecciona para `APP_URL/login/externo?codigo=...`, com um código de **uso único e 2 minutos**;
   o site troca-o por uma sessão (`POST /auth/externo/trocar`). Os tokens nunca aparecem no endereço.

| Caso | Resultado |
|---|---|
| 1.º acesso, e-mail sem conta | Cria a conta com nome e e-mail do fornecedor, perfil `UTILIZADOR_REGISTADO`, sem palavra-passe (`hasPassword=false`). Nunca atribui editor, moderador ou administrador, mesmo que o token traga "roles". |
| Conta externa já associada | Entra nessa conta (se activa). |
| E-mail igual a uma conta existente | **Não associa.** Mostra: entre com e-mail e palavra-passe e associe em Definições. |
| Associar | Só com sessão iniciada (Definições > Contas associadas): prova o controlo das duas contas. Uma conta externa já ligada a outro utilizador é recusada. |
| Conta desactivada | Recusada (`erro=conta-desactivada`). |
| Cancelamento / falha | `erro=cancelado` / `erro=falha`, com mensagem no site. |
| Google sem e-mail verificado | Não cria conta (`erro=sem-email`). |
| Microsoft | Identificador estável `tid:oid`. O e-mail da Microsoft não é tratado como verificado. |
| Remover associação | Permitido, excepto se for o único método de entrada (conta sem palavra-passe). |
| `voltarA` | Só caminhos do próprio site (impede redireccionamentos abertos). |

**Terminar sessão no Biblia.ao** revoga a sessão do Biblia.ao (como acima). **Não** termina a sessão
do utilizador na Microsoft ou na Google: essas ficam abertas no navegador. No próximo «Continuar com...»
o fornecedor pede para escolher a conta (`prompt=select_account`), mas pode não pedir a palavra-passe.
Em computadores partilhados, o utilizador deve terminar também a sessão no site do fornecedor (o aviso
está em Definições).

### 2.1 Microsoft Entra ID

No portal Azure (Entra ID > Registos de aplicações > Novo registo), num tenant da organização (p. ex. VASSAMA):

1. **Tipos de conta suportados**: «Contas em qualquer diretório organizacional e contas Microsoft pessoais»
   (para `MICROSOFT_TENANT=common`). Só pessoais: «Apenas contas Microsoft pessoais» + `consumers`.
   Só profissionais: «Qualquer diretório organizacional» + `organizations`, ou um tenant concreto.
2. **URI de redireccionamento**, plataforma **Web**:
   - Desenvolvimento: `http://localhost:4000/api/v1/auth/externo/microsoft/retorno`
   - Produção: `https://<endereço público da API>/api/v1/auth/externo/microsoft/retorno`
     (hoje o FQDN da Container App na subscrição Religioso; se a API passar a `api.biblia.ao`, actualizar aqui e em `AUTH_REDIRECT_BASE_URL`).
3. **Certificados e segredos** > novo segredo do cliente. Guardar o **valor** (só aparece uma vez) e a
   data de expiração (renovar antes de expirar).
4. **Permissões de API**: `openid`, `profile`, `email` (Microsoft Graph, delegadas). Não é preciso `User.Read`.
5. **Configuração de tokens** > adicionar a declaração opcional `email` ao token de ID.
6. Recomendado: **verificação do editor** (publisher verification), para o ecrã de consentimento não
   mostrar «não verificado» a utilizadores de outras organizações.
7. Copiar o **ID da aplicação (cliente)** para `MICROSOFT_CLIENT_ID`.

Contas profissionais: algumas organizações exigem consentimento de um administrador para aplicações
externas; nesses casos o utilizador vê essa mensagem na Microsoft. Para limitar a organizações
concretas, use `MICROSOFT_ALLOWED_TENANTS` (IDs de tenant; `consumers` = contas pessoais).

### 2.2 Google Cloud

Na consola Google Cloud (APIs e serviços):

1. **Ecrã de consentimento OAuth**: tipo **Externo**; nome «Biblia.ao»; domínio autorizado `biblia.ao`;
   ligações para a política de privacidade e termos; âmbitos `openid`, `email`, `profile` (não sensíveis).
   Publicar a aplicação («Em produção»); em modo de teste só entram os utilizadores de teste.
2. **Credenciais** > Criar ID de cliente OAuth > **Aplicação Web**. URIs de redireccionamento autorizados:
   - Desenvolvimento: `http://localhost:4000/api/v1/auth/externo/google/retorno`
   - Produção: `https://<endereço público da API>/api/v1/auth/externo/google/retorno`
3. Copiar o ID e o segredo do cliente para `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

### 2.3 Variáveis de ambiente da API (sem valores)

| Variável | Segredo | Notas |
|---|---|---|
| `APP_URL` | não | Endereço público do site (`https://biblia.ao`). |
| `AUTH_REDIRECT_BASE_URL` | não | Base pública da API, com `/api/v1`. |
| `MICROSOFT_CLIENT_ID` | não | |
| `MICROSOFT_CLIENT_SECRET` | **sim** | Container App secret + `secretref`. |
| `MICROSOFT_TENANT` | não | `common` (omissão), `consumers`, `organizations` ou ID do tenant. |
| `MICROSOFT_ALLOWED_TENANTS` | não | Opcional. |
| `GOOGLE_CLIENT_ID` | não | |
| `GOOGLE_CLIENT_SECRET` | **sim** | Container App secret + `secretref`. |
| `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | não | Já existiam; agora o segundo é o prazo de inactividade da sessão. |

Sem ID e segredo de um fornecedor, o respectivo botão simplesmente não aparece (`GET /auth/externo/fornecedores`).

Na Container App (PowerShell, sem mostrar valores; lembrar que voltar a correr o Bicep apaga variáveis
copiadas à mão, ver `infra/azure/README.md`):

```powershell
$ms = Read-Host 'Segredo Microsoft' -MaskInput
$g  = Read-Host 'Segredo Google' -MaskInput
az containerapp secret set -n biblia-production-api -g rg-bibliaao --secrets "microsoft-client-secret=$ms" "google-client-secret=$g"
az containerapp update -n biblia-production-api -g rg-bibliaao --set-env-vars `
  "APP_URL=https://biblia.ao" "AUTH_REDIRECT_BASE_URL=https://<api>/api/v1" `
  "MICROSOFT_CLIENT_ID=<id>" "MICROSOFT_CLIENT_SECRET=secretref:microsoft-client-secret" "MICROSOFT_TENANT=common" `
  "GOOGLE_CLIENT_ID=<id>" "GOOGLE_CLIENT_SECRET=secretref:google-client-secret"
```

### 2.4 Activar e validar cada fornecedor

1. Configurar o fornecedor (2.1 ou 2.2) e as variáveis (2.3) num ambiente de teste.
2. `GET <api>/auth/externo/fornecedores` deve mostrar `"activo": true`.
3. Em `/login`: «Continuar com ...» com uma conta nova → cria conta e volta ao site; confirmar em
   `/perfil/definicoes` que a sessão aparece com o fornecedor certo.
4. Com uma conta existente (palavra-passe): tentar «Continuar com ...» com o mesmo e-mail → deve
   mostrar a mensagem de conta existente; depois associar em Definições e voltar a entrar com o fornecedor.
5. Cancelar no ecrã do fornecedor → mensagem de cancelamento.
6. Desactivar a conta de teste no painel → «Continuar com ...» tem de ser recusado.
7. Microsoft: repetir com uma conta pessoal e com uma conta profissional (se `common`).

**Estado**: implementado e testado com um fornecedor OIDC simulado que imita os endereços,
o emissor e a assinatura reais. **Ainda não validado de ponta a ponta com a Microsoft e a Google**,
por faltarem os registos de aplicação e os segredos.

## 3. Testes

```bash
# API local com as variáveis do fornecedor simulado (ver infra/verificacao/oidc-simulado.mjs):
MICROSOFT_AUTHORITY_HOST=http://localhost:5555 MICROSOFT_CLIENT_ID=ms-teste MICROSOFT_CLIENT_SECRET=ms-segredo \
MICROSOFT_ALLOWED_TENANTS=consumers,11111111-1111-1111-1111-111111111111 \
GOOGLE_AUTH_URL=http://localhost:5555/google/auth GOOGLE_TOKEN_URL=http://localhost:5555/google/token \
GOOGLE_JWKS_URL=http://localhost:5555/google/certs GOOGLE_ISSUER=http://localhost:5555/google \
GOOGLE_CLIENT_ID=g-teste GOOGLE_CLIENT_SECRET=g-segredo AUTH_REFRESH_GRACE_SECONDS=2 \
APP_URL=http://localhost:3000 AUTH_REDIRECT_BASE_URL=http://localhost:4000/api/v1 npm run dev:api

# Noutro terminal (o script arranca o seu próprio fornecedor simulado na porta 5555;
# não ter outro simulador a correr ao mesmo tempo):
API_URL=http://localhost:4000/api/v1 ADMIN_EMAIL=... ADMIN_PASSWORD=... JWT_ACCESS_SECRET=<o da API local> \
MICROSOFT_ALLOWED_TENANTS=1 node infra/verificacao/testar-sessoes-sso.mjs
```

`testar-sessoes-sso.mjs` (31 verificações): sessões, rotação, reutilização, 10 renovações simultâneas,
logout durante renovação, dispositivo perdido, terminar todas, conta desactivada e reactivada,
administrador, mudança de palavra-passe, tokens antigos e forjados; registo e entrada com Microsoft,
2.º acesso, uso único do código e do state, e-mail coincidente sem associação, associação, conta já
associada, conta desactivada, cancelamento, erros do fornecedor, id_token inválido (nonce, audiência,
emissor, expirado), e-mail não verificado, tenants, redireccionamento aberto, auditoria.
