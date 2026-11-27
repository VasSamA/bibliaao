# Lição 9 «Testando os profetas»: preparação para revisão

Fonte: `licao9.pdf` (14 páginas).

**Estado em produção: PUBLICADA a 27/11/2026** (colecção, estudo, Lição 9 e as 7 leituras), por decisão do responsável, que confirmou a autorização e aceitou publicar os pontos incompletos assinalados na secção 4. Os materiais complementares continuam fora da base (secção 3).

O PDF não vai para o repositório. Ficheiros gerados:
- `infra/biblioteca/licao9/licao9.json`: os dados a importar.
- `infra/biblioteca/licao9/licao9.py`: o gerador. Cada bloco é recortado do texto do PDF entre duas âncoras exactas e não há texto escrito à mão, excepto o que está assinalado abaixo.
- Importação: `infra/biblioteca/importar-estudo.mjs`. Só cria em rascunho, nunca publica e não altera o que já existe.

## 1. Estrutura (a criar ou reutilizar)

| Nível | Título | Endereço | Dados |
|---|---|---|---|
| Colecção | Escola Sabatina | `escola-sabatina` | - |
| Estudo | Escola Sabatina Adultos, 4.º trimestre de 2026 | `adultos-2026-4-trimestre` | Ano 2026, trimestre 4. A unidade chama-se «Lição» e cada leitura «Dia». Créditos: ver secção 5 |
| Unidade | Lição 9: Testando os profetas | `licao-9-testando-os-profetas` | Número 9, ordem 9, de 21/11/2026 a 27/11/2026, verso para memorizar 1 João 4:1 |

**Ano confirmado: 2026.**
- 21/11/2026 é um sábado e 27/11/2026 é uma sexta-feira.
- O 4.º trimestre de 2026 começa a 26/09/2026 (sábado), e a Lição 9 cai exactamente 8 semanas depois.
- O PDF foi criado a 29/09/2026.

**Início e fim do trimestre:** ficam vazios. O PDF não os indica, e não os inventei.

**Título do estudo:** não usei «Escola Sabatina — Adultos · …», para evitar travessão e ponto médio no título. O tema do trimestre não aparece no PDF, por isso não o incluí.

## 2. As sete leituras

Ordem, data, rótulo, título, endereço e número de blocos:

| # | Data | Rótulo | Título | Endereço | Blocos | Página |
|---:|---|---|---|---|---:|---:|
| 1 | 21/11 | Sábado | Introdução: Testando os profetas | `sabado` | 4 | 1 |
| 2 | 22/11 | Domingo | O papel do sobrenatural | `domingo` | 7 | 2 |
| 3 | 23/11 | Segunda-feira | Harmonia com a Bíblia | `segunda-feira` | 7 | 3 |
| 4 | 24/11 | Terça-feira | A encarnação de Cristo | `terca-feira` | 7 | 4 |
| 5 | 25/11 | Quarta-feira | Frutos positivos | `quarta-feira` | 7 | 5 |
| 6 | 26/11 | Quinta-feira | Profecias cumpridas | `quinta-feira` | 7 | 6 |
| 7 | 27/11 | Sexta-feira | “Provem e vejam” | `sexta-feira` | 6 | 7 |

**Tipos de bloco usados:**
- Parágrafos do PDF: blocos «Parágrafo», pela mesma ordem.
- Perguntas numeradas (1 a 8): blocos «Pergunta», que aparecem como «Para reflectir».
- Perguntas finais em caixa sombreada: blocos «Destaque».
- As linhas de resposta (`____`) não são texto e foram retiradas.

**Sábado:**
- O verso para memorizar e as «Leituras da semana» ficam nos campos próprios da leitura e não se repetem no texto.
- O verso também fica na unidade, porque a página da lição o mostra.
- As referências mantêm a grafia do PDF («Deuteronômio», «Atos»). Ligam ao leitor bíblico quando o nome do livro é reconhecido; a comparação ignora acentos.

**Cobertura verificada:** todo o texto das páginas 1 a 14 está nos blocos ou nos campos. Ficaram de fora só os cabeçalhos (que passam para campos), as linhas de resposta, o rodapé «www.Licao.org», o apelo a donativos da p. 9 e os pontos 3 a 5 abaixo.

## 3. Materiais complementares (pp. 8 a 14)

**O modelo actual não permite associá-los à lição fora da sequência de sábado a sexta.** A lição só tem leituras, e todas as leituras publicadas entram na navegação («Próxima leitura», «Ler a lição de hoje», progresso).

Por isso **não foram importados**. Estão preparados em `licao9.json` (chave `complementares`) e só entram na base de dados depois de a adaptação abaixo ser aprovada:

| Material | Páginas | Blocos | Notas |
|---|---|---:|---|
| Informativo Mundial da Missão: Finalmente, um missionário! | 8-9 | 10 | Mantida a nota «Fornecido pelo Escritório da Conferência Geral da Missão Adventista…». Retirado o apelo a donativos do site de origem |
| Comentários do Professor: Visão Geral | 10 | 5 | - |
| Comentários do Professor: Comentários | 11-13 | 16 | Contém os pontos 6 e 7 abaixo |
| Comentários do Professor: Aplicação Prática | 14 | 2 | Introdução e lista das 9 perguntas |

**Adaptação proposta: materiais complementares da lição**

*Princípio:* um material complementar é uma leitura da mesma lição, marcada como «complementar». Usa o mesmo editor de blocos, o mesmo leitor e as mesmas regras de rascunho, proposta e publicação. Fica fora da sequência dos dias.

*Base de dados (migração aditiva):*

```sql
ALTER TABLE "library_readings" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'leitura';
-- valores: 'leitura' (dias) | 'complementar'
```

Todas as leituras existentes ficam `leitura`, por isso nada muda no que já está publicado. A API anterior continua a funcionar com a coluna nova, porque esta tem valor por omissão.

*O que o visitante vê:*

| Onde | Dias (`leitura`) | Materiais (`complementar`) |
|---|---|---|
| Página da lição | Índice dos 7 dias, como hoje | Secção própria **«Materiais complementares»** depois do índice, com título e tipo (ex.: «Informativo da Missão», «Comentários do Professor») |
| «Próxima leitura» / «Leitura anterior» | De sábado a sexta-feira; depois, a lição seguinte | Nunca entram na sequência |
| «Ler a lição de hoje», «Começar/Continuar a ler», progresso | Só dias | Não contam |
| Página do material | - | Mesmo leitor, sem «Dia X de 7» e sem setas entre dias. Tem «← Voltar à Lição 9» e, se houver vários, «Material anterior / seguinte» entre materiais |
| Publicação | Como hoje | Independente: a lição pode ser publicada sem os materiais, e vice-versa |

*Painel:* na página do estudo, cada lição passa a ter duas listas, «Leituras (dias)» e «Materiais complementares», com «+ Novo material». A ordem de cada lista é independente.

*Importação:* o script passa a criar os 4 materiais de `complementares` como `complementar`, também em rascunho.

*Publicação técnica:*
1. Aplicar a migração (expandir).
2. Publicar a API e o site pelo workflow.
3. Importar os materiais em rascunho.

Não afecta as sete leituras já importadas.

*Alternativas consideradas e postas de parte:*
- **Materiais como leituras normais, sem data e no fim:** quando publicados, entravam na sequência como 8.º a 11.º dia. Foi isto que pediu para evitar.
- **Materiais na introdução da lição (campo «resumo»):** é texto simples sem blocos, mistura quatro documentos numa só página e torna a página da lição muito longa.

## 4. Pontos do PDF que precisam de decisão

| # | Onde | O que o PDF tem | Proposta | Estado no rascunho |
|---:|---|---|---|---|
| 1 | Quarta-feira, título (p. 5) | «A Frutos positivos». O «A» está mesmo impresso no PDF, não é só da extracção | «Frutos positivos» | Já com a proposta, que é o título do seu pedido. Confirmar |
| 2 | Sexta-feira, 1.º parágrafo (p. 7) | «AA aceitação». A letra capitular está duplicada no próprio PDF | «A aceitação» | **Corrigido** (aprovado a 27/11/2026; ver «Correcções aplicadas») |
| 3 | Quarta-feira, pergunta final (p. 5) | O texto extraído intercala «22 de setembro», que **não aparece** na página. É texto escondido no ficheiro | Ignorar | Pergunta reconstruída a partir do que é visível na página. Único bloco não recortado automaticamente. Confirmar |
| 4 | Quarta-feira, último parágrafo (p. 5) | Termina em «…os profetas de Deus», sem verbo nem ponto final, já no PDF | Obter o texto completo de outra fonte, ou terminar com «[…]» | **Assinalado.** Mantido como está, sem reconstrução. Publicado assim a 27/11. Verificação de 27/11: o original inglês (*Adult Bible Study Guide*, Conferência Geral, via ssnet.org) confirma que a frase continua: os profetas de Deus mostraram sempre amor genuíno por Ele e pelo Seu povo. Falta o texto oficial em português (CPB) para corrigir. Não se usa tradução própria |
| 5 | Sábado (p. 1) | O texto extraído tem «765259» entre parágrafos, invisível na página | Ignorar | Retirado |
| 6 | Comentários, p. 11 | «(ver Michael Campbell, “». A referência está cortada no PDF | Obter a referência completa, ou retirar o parêntese | **Assinalado.** Mantido como está, sem inventar o título |
| 7 | Comentários, p. 12 | «Para Estudo Adicional: Para uma discussão sobre como os quatro testes bíblicos básicos são aplicados a Ellen G. White.» Falta a obra indicada | Obter a referência, ou retirar a frase | **Assinalado.** Mantido como está |
| 8 | Sábado, verso (p. 1) | «(1João 4:1)» | «1 João 4:1» | Normalizado no campo da referência |
| 9 | Sábado, título | No PDF o sábado não tem título próprio | «Introdução: Testando os profetas». Pedia «Introdução — …»; troquei o travessão por dois pontos, como no gerador de semanas do painel | Confirmar |
| 10 | Sexta-feira, título | “Provem e vejam”, com aspas curvas inglesas, como no PDF | Manter, ou usar «Provem e vejam» | Mantido como no PDF |
| 11 | Ortografia | O texto segue a grafia brasileira (ex.: «direta», «fenômenos», «Deuteronômio», «Atos») | Manter a fonte, ou adaptar | Mantido. **Nenhuma adaptação feita** |

### Correcções aplicadas

| Data | Leitura | Original no PDF | Corrigido para | Motivo |
|---|---|---|---|---|
| 27/11/2026 | Sexta-feira, 1.º parágrafo | «AA aceitação» | «A aceitação» | Letra capitular duplicada no PDF (p. 7). Aprovada pelo responsável |

As correcções estão em `CORRECCOES`, em `infra/biblioteca/licao9/licao9.py`. O gerador pára se o texto original não for encontrado exactamente uma vez. O script de importação mostra-as antes de criar.

## 5. Créditos e direitos

**«Créditos e fontes» do estudo, só com o que o PDF confirma:**

> Lição da Escola Sabatina de Adultos, conforme o PDF distribuído por www.Licao.org. O Informativo Mundial da Missão é fornecido pelo Escritório da Conferência Geral da Missão Adventista (www.AdventistMission.org).

**O PDF não identifica:** a editora original, a tradução bíblica usada nas citações, nem os autores da lição ou dos comentários. O campo «Autor» dos metadados («Edsonnismo») é de quem criou o ficheiro e não foi usado. **A autorização para publicar está por confirmar.**

## 6. Verificação no ambiente de testes

Este ambiente usa uma base local e não produção. A lição foi importada pelo mesmo script e só aqui publicada, para as capturas:
- **Rascunho:** em rascunho, a lição, o estudo e a leitura dão 404 na API pública e não aparecem na biblioteca.
- **Repetir a importação:** reutiliza tudo e não cria duplicados («manter … não é alterada»).
- **Navegação (33/33 verificações OK, em telemóvel 390 × 844):**
  - A biblioteca mostra o estudo.
  - O estudo mostra «Ler a lição de hoje», que hoje (27/11, Luanda) abre a sexta-feira.
  - A lição lista os 7 dias e o verso.
  - «Próxima leitura» vai de sábado a sexta-feira, um dia de cada vez; «Leitura anterior» faz o caminho inverso.
  - A sexta-feira não tem seguinte.
  - A quarta-feira mostra só o seu texto e inclui a pergunta final.
- **Capturas:** `tel-1` a `tel-6`. Os tipos de letra são de recurso, porque o Google Fonts está bloqueado no ambiente de testes.

## 7. Falta para uma eventual publicação

1. Resolver os pontos 1 a 11 da secção 4.
2. Confirmar a autorização de publicação e completar «Créditos e fontes».
3. Decidir os materiais complementares (secção 3), aprovar e publicar a adaptação, e importá-los.
4. Rever cada dia no painel («Pré-visualizar»).
5. Imagens: a API não tem as variáveis de armazenamento (`AZURE_STORAGE_*` / `STORAGE_*`), por isso «Carregar imagem» não funciona. Esta lição não usa imagens.
6. Publicar: «Publicar com tudo» no estudo, depois de publicada a colecção.
