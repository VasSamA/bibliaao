# Biblioteca de Estudos e Leitor Diário

Implementada em 2026-11-24. Vive dentro de **Estudos e Reflexões**, em `/estudos/biblioteca`,
ao lado dos estudos (artigos) já existentes, sem os alterar.

## Modelo

```
Colecção  ->  Estudo ou edição  ->  Unidade  ->  Leitura
(Escola Sabatina) (4.º trim. 2026) (Lição 9)    (Domingo)
(Estudos Bíblicos)(Apocalipse)     (Lição 6)    (Leitura 1)
(Leitura em Grupo)(Destruição de Jerusalém) (Tema)  (Leitura)
```

| Tabela | Modelo Prisma | Notas |
|---|---|---|
| `library_collections` | `LibraryCollection` | Agrupa estudos na página da biblioteca. |
| `library_studies` | `LibraryStudy` | `unitLabel` / `readingLabel` definem como a unidade e a leitura aparecem ao público ("Lição"/"Dia", "Capítulo"/"Leitura"...). Ano, trimestre e datas são opcionais. |
| `library_units` | `LibraryUnit` | Lição, semana, capítulo ou tema. Número, datas, resumo e verso para memorizar opcionais. |
| `library_readings` | `LibraryReading` | Uma leitura diária. `content` é uma lista de blocos JSON (ver abaixo). Data opcional. |
| `library_reading_progress` | `LibraryReadingProgress` | Última leitura aberta e leituras concluídas, por utilizador e estudo («Continuar a ler»). |

- **Ordem**: campo `order` em todos os níveis (configurável na administração).
- **Estado**: reutiliza `ContentStatus`. Visibilidade em cascata: uma leitura só é pública se
  ela, a unidade, o estudo e a colecção estiverem `PUBLICADO`. Tudo o resto responde 404,
  incluindo por endereço directo.
- **Novos estudos não precisam de tabelas nem de código novo**: criam-se na administração.

### Blocos de conteúdo (`library_readings.content`)

```json
[
  { "tipo": "paragrafo", "texto": "Texto com **negrito** e *itálico*." },
  { "tipo": "titulo", "texto": "Subtítulo" },
  { "tipo": "biblico", "referencia": "Lucas 19:41", "texto": "..." },
  { "tipo": "pergunta", "texto": "Pergunta para reflectir" },
  { "tipo": "citacao", "texto": "...", "fonte": "Autor, obra" },
  { "tipo": "destaque", "texto": "..." },
  { "tipo": "lista", "itens": ["um", "dois"] },
  { "tipo": "imagem", "url": "https://...", "alt": "obrigatório", "legenda": "opcional" }
]
```

Validado na API (`apps/api/src/modules/library/content-blocks.ts`). Não guarda HTML nem
paginação: o leitor decide a apresentação.

## Páginas públicas

| Endereço | Conteúdo |
|---|---|
| `/estudos/biblioteca` | Colecções e estudos publicados; «Continuar a ler»; pesquisa a partir de 6 estudos e filtro por colecção a partir de 2 colecções. |
| `/estudos/biblioteca/<estudo>` | Capa, descrição, período, «Começar/Continuar a ler», «Ler a lição de hoje» quando há leitura com a data de hoje, lista de unidades. |
| `/estudos/biblioteca/<estudo>/<unidade>` | Resumo, verso para memorizar, «Ler a lição de hoje», índice das leituras, unidade anterior/seguinte. |
| `/estudos/biblioteca/<estudo>/<unidade>/<leitura>` | Leitor diário: uma leitura de cada vez, com scroll dentro do dia (decisão do responsável, 2026-11-24). Índice da lição, posição ("Dia 4 de 7"), tamanho de letra, marcar como lida, anterior/próxima (incluindo passar para a lição seguinte publicada), setas do teclado e barra fixa no telemóvel. |

"Hoje" é calculado no fuso de Angola (`Africa/Luanda`).

## API

Pública (sem sessão): `GET /biblioteca`, `GET /biblioteca/estudos/:estudo`,
`GET /biblioteca/estudos/:estudo/unidades/:unidade`,
`GET /biblioteca/estudos/:estudo/unidades/:unidade/leituras/:leitura`.

Progresso (sessão iniciada): `GET /biblioteca/progresso`,
`GET /biblioteca/estudos/:estudo/progresso`, `PUT /biblioteca/progresso { readingId, concluida? }`.
Sem sessão, o progresso fica só no dispositivo (localStorage).

Administração (`/biblioteca/admin/...`), com os mesmos perfis dos Estudos e Reflexões e registo em `audit_logs`.

### Alterações a conteúdo publicado: propostas e aprovação (2026-11-25)

Regra editorial: **o que o público vê só muda depois de um moderador aprovar.**

- Editar uma colecção, estudo, unidade ou leitura **publicada** (`PATCH`) não a altera: cria uma
  **proposta** (`library_revisions`) com os campos alterados e a versão de base. O público continua a
  ver a versão aprovada. Abrange também a **mudança de nível** (mover uma leitura para outra unidade,
  uma unidade para outro estudo, um estudo para outra colecção) e a **ordem** (`PUT :tipo/ordem`
  quando algum dos irmãos está publicado).
- Conteúdo **não publicado** (rascunho, em revisão, arquivado) continua a ser editado directamente:
  é invisível ao público.
- Cada conteúdo tem `version`. Guardar com uma versão antiga devolve **409** (dois editores no mesmo
  rascunho nunca se sobrepõem em silêncio).
- Duas propostas sobre a mesma versão: aprovar uma marca as outras como **DESACTUALIZADA** (com motivo);
  o autor revê a versão nova e propõe de novo. Uma proposta cuja versão de base já mudou não pode ser aprovada.
- O mesmo autor a guardar de novo actualiza a sua proposta pendente (não cria duplicados).
- Estados: PENDENTE, APROVADA, REJEITADA (com motivo opcional, visível ao autor no editor), DESACTUALIZADA, RETIRADA (pelo autor).
- Auditoria: `biblioteca.editar`, `biblioteca.ordenar`, `biblioteca.proposta.guardar | aprovar | rejeitar | retirar | desactualizada` (com `autoAprovacao` quando quem aprova é o autor).

| Acção | Editor (PASTOR, EDITOR_CONTEUDO) | Moderador | Administrador |
|---|---|---|---|
| Ver tudo na administração, criar | sim | sim | sim |
| Editar conteúdo não publicado | sim (directo) | sim | sim |
| Editar conteúdo publicado / ordem / mudar de nível | proposta | proposta | proposta |
| Aprovar ou rejeitar propostas | **não** (403, também por pedido directo) | sim | sim |
| Aprovar a própria proposta | não | **sim** (regra explícita, registada como auto-aprovação) | **sim** |
| Retirar a própria proposta pendente | sim | sim | sim |
| Publicar e despublicar | não | sim | sim |
| Apagar (só níveis vazios) | não | não | sim |

Moderadores e administradores **não** alteram conteúdo publicado directamente: também passam por
proposta, mas podem aprová-la logo (dois cliques no painel). Se preferirem a regra dos "quatro olhos"
(ninguém aprova o que propôs), é uma alteração de uma linha em `LibraryAdminService.aprovar`.

Endpoints: `GET /biblioteca/admin/propostas?estado=&minhas=1&conteudo=`, `GET .../propostas/:id`
(com valores de base, propostos e actuais), `PATCH .../propostas/:id/aprovar | rejeitar {motivo} | retirar`,
`GET /biblioteca/admin/:tipo/:id/propostas`. Painel: `/admin/biblioteca/propostas`.

### Progresso com vários dispositivos (2026-11-25)

- "Lida" guarda-se **por leitura** (`library_reading_marks`), com a hora da alteração. Dois dispositivos
  a marcar leituras diferentes nunca se sobrepõem (cada leitura é uma linha, actualizada com um único
  `INSERT ... ON CONFLICT` atómico).
- **Mesma leitura alterada em dois dispositivos: ganha a alteração mais recente** (hora em que a pessoa
  carregou no botão, enviada pelo dispositivo, nunca no futuro em relação ao servidor). Em empate, "lida" ganha.
  Um pedido atrasado com uma hora antiga é ignorado.
- «Continuar a ler» segue a mesma regra com a hora de abertura (`lastOpenedAt`).
- **Dispositivo vs. conta**: ao abrir uma leitura com sessão, o site junta os dois lados com a mesma
  regra (mais recente ganha) e envia para a conta as marcas do dispositivo mais recentes. Sem sessão,
  fica tudo no dispositivo. Ao terminar sessão, o progresso da conta sai do dispositivo; ao voltar a
  entrar, vem da conta.
- A coluna antiga `completedReadingIds` foi copiada para a nova tabela na migração e deixou de ser usada.

`:tipo` = `colecoes | estudos | unidades | leituras`. `publicar` aceita `{ "emCascata": true }`
para publicar também os rascunhos e revisões abaixo (ex.: um trimestre inteiro).

## Como adicionar um novo estudo

1. Entrar com uma conta de editor e abrir **/admin/biblioteca**.
2. Criar a colecção, se ainda não existir (ex.: "Escola Sabatina").
3. Na colecção, **+ Novo estudo ou edição**: título, endereço, como se chama a unidade
   ("Lição", "Capítulo"...) e cada leitura ("Dia", "Leitura"...); ano e trimestre se aplicável.
4. No editor do estudo: descrição, capa, datas e créditos/fontes (obrigatório identificar
   obra, autoria e direitos quando o conteúdo vem de terceiros).
5. **+ Nova unidade** para cada lição/capítulo/tema. Para lições semanais, indicar a data de
   início (sábado) e usar **+ Gerar semana (sábado a sexta)**, que cria as 7 leituras com datas.
6. Abrir cada leitura e escrever o conteúdo (blocos, ou **Importar de texto**). Usar
   **Pré-visualizar** antes de guardar.
7. Um moderador revê e publica: **Publicar com tudo** no estudo, e **Publicar** na colecção.
   Ordenar com ↑ ↓ em qualquer nível.

Conteúdos de terceiros (p. ex. lições oficiais da Escola Sabatina) só devem ser publicados
com autorização de quem detém os direitos.

## Dados de demonstração e testes

- `infra/demo/biblioteca-demo.mjs`: cria 3 colecções de exemplo (endereços `demo-...`,
  títulos "[Demonstração]") pela API; `--apagar` remove-as. Só para ambientes de teste.
- `infra/verificacao/testar-biblioteca.mjs`: 14 verificações de ponta a ponta (publicação em
  cascata, rascunhos invisíveis em qualquer nível também por endereço directo e no HTML do
  site, passagem para a primeira leitura publicada da lição seguinte, ordem, permissões,
  validação, progresso). Cria e apaga o seu próprio conteúdo temporário. Recusa endereços de
  produção. Com `WEB_URL` verifica também as páginas do site.
- `infra/verificacao/testar-propostas-progresso.mjs`: 20 verificações (propostas, aprovação, rejeição,
  concorrência de editores, ordem, mudança de nível, todos os níveis, auditoria; progresso com dois
  dispositivos em simultâneo, conflitos, relógio adiantado, sair e voltar a entrar).
- `infra/verificacao/testar-datas-luanda.mjs`: "leitura de hoje" no fuso de Luanda, incluindo
  a meia-noite, mudança de mês e de ano, com qualquer fuso no servidor
  (`node --experimental-strip-types infra/verificacao/testar-datas-luanda.mjs`).

## Notas de comportamento

- «Continuar a ler» guarda sempre no dispositivo e, com sessão, na conta; usa o registo mais
  recente dos dois. O cliente da API (`apps/web/lib/api.ts`) renova automaticamente o token de
  acesso (15 min) com o refresh token quando recebe 401, para a conta continuar a ser usada.
- No painel `/admin` o cabeçalho público deixa de ser fixo (não flutua sobre os formulários).
- As capas com imagem nunca são cortadas (`object-contain`), para não esconder texto da capa.
