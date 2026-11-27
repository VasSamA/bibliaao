# Lições 10 e 11: preparação para revisão

Fontes: `licao10.pdf` e `licao11.pdf` (14 páginas cada). Os PDF não vão para o repositório.

**Estado pretendido em produção: RASCUNHO.** A colecção e o estudo já existem e estão publicados (Lição 9). As unidades e leituras novas ficam em rascunho e não aparecem ao público até serem publicadas.

O processo é o mesmo da Lição 9:
- Os geradores são `infra/biblioteca/licao10/licao10.py` e `licao11/licao11.py`, com o extractor comum `infra/biblioteca/extrair_pdf.py`. Cada bloco é recortado do PDF entre âncoras exactas.
- A verificação de cobertura faz-se com `infra/biblioteca/cobertura.py`.
- A importação usa `infra/biblioteca/importar-estudo.mjs`, que só cria em rascunho e nunca publica.

| Ficheiro | SHA-256 (16 primeiros) |
|---|---|
| `infra/biblioteca/licao10/licao10.json` | `d53e0a421b228375` |
| `infra/biblioteca/licao11/licao11.json` | `5ae4876c33a4c6f8` |

## 1. Estrutura

| Unidade | Endereço | Período | Verso para memorizar |
|---|---|---|---|
| Lição 10: Autoridade e relevância proféticas | `licao-10-autoridade-e-relevancia-profeticas` | 28/11 a 04/12/2026 | Hebreus 4:12 |
| Lição 11: Manifestação profética em momentos decisivos | `licao-11-manifestacao-profetica-em-momentos-decisivos` | 05/12 a 11/12/2026 | Amós 3:7 |

As datas estão confirmadas: 28/11/2026 e 05/12/2026 são sábados, e as lições seguem-se à 9 semana a semana. A ordem no estudo é 10 e 11.

## 2. Leituras

**Lição 10**

| # | Data | Dia | Título | Blocos |
|---:|---|---|---|---:|
| 1 | 28/11 | Sábado | Introdução: Autoridade e relevância proféticas | 3 |
| 2 | 29/11 | Domingo | Porta-vozes da autoridade de Deus | 8 |
| 3 | 30/11 | Segunda-feira | A autoridade de Cristo | 7 |
| 4 | 01/12 | Terça-feira | Autoridade bíblica | 8 |
| 5 | 02/12 | Quarta-feira | Autoridade organizacional | 7 |
| 6 | 03/12 | Quinta-feira | Profetas canônicos e não canônicos | 7 |
| 7 | 04/12 | Sexta-feira | Falando com autoridade | 6 |

**Lição 11**

| # | Data | Dia | Título | Blocos |
|---:|---|---|---|---:|
| 1 | 05/12 | Sábado | Introdução: Manifestação profética em momentos decisivos | 5 |
| 2 | 06/12 | Domingo | Advertência de desastre | 7 |
| 3 | 07/12 | Segunda-feira | Uma mãe em Israel | 7 |
| 4 | 08/12 | Terça-feira | Chamado ao arrependimento | 8 |
| 5 | 09/12 | Quarta-feira | Esperança no exílio | 8 |
| 6 | 10/12 | Quinta-feira | Um profeta para o tempo de espera | 7 |
| 7 | 11/12 | Sexta-feira | A voz profética | 7 |

**Convenções, iguais às da Lição 9:**
- As perguntas numeradas ficam como «Pergunta», e as perguntas finais em caixa como «Destaque».
- No sábado, o verso e as «Leituras da semana» ficam nos campos próprios da leitura.

**Cobertura verificada:** todo o texto das páginas 1 a 14 de cada PDF está em blocos ou campos. Ficaram de fora só os cabeçalhos, as linhas de resposta, o rodapé, o apelo a donativos e o texto escondido (pontos abaixo).

## 3. Materiais complementares (não importados)

Estão preparados em cada `licaoN.json`, na chave `complementares`, e aguardam a decisão sobre a proposta da secção 3 de `LICAO9_REVISAO.md`.

| Lição | Material | Págs. | Blocos | Nota |
|---|---|---|---:|---|
| 10 | Informativo Mundial da Missão: Com amor, para a Finlândia: A missão de Elsa Luukkanen | 8-9 | 9 | Retirado o apelo a donativos |
| 10 | Comentários do Professor: Visão Geral | 10 | 6 | - |
| 10 | Comentários do Professor: Comentários | 11-13 | 21 | Pontos 10.4 e 10.5 |
| 10 | Comentários do Professor: Aplicação Prática | 14 | 2 | 10 perguntas |
| 11 | Informativo Mundial da Missão: Demônios e Morte: Parte 1 | 8-9 | 17 | Retirado o apelo a donativos. **O relato menciona uma morte por suicídio**: rever com cuidado editorial antes de publicar |
| 11 | Comentários do Professor: Visão Geral | 10 | 6 | - |
| 11 | Comentários do Professor: Comentários | 11-13 | 17 | - |
| 11 | Comentários do Professor: Aplicação Prática | 14 | 2 | 11 perguntas |

## 4. Pontos do PDF que precisam de decisão

**Lição 10**

| # | Onde | O que o PDF tem | Proposta | Estado no rascunho |
|---|---|---|---|---|
| 10.1 | Sábado, 1.º parágrafo (p. 1) | A letra capitular «E» de «Em 9 de novembro» aparece no fim do texto extraído | Juntar | **Reconstruído**: «Em 9 de novembro…», conforme a página. Confirmar |
| 10.2 | Sábado (p. 1) | Texto escondido «765259» | Ignorar | Retirado |
| 10.3 | Quarta-feira, pergunta final (p. 5) | O texto extraído intercala «22 de setembro» (escondido) e desordena «Algumas pessoas demonstram» | Ordem da página | **Reconstruído** conforme a página. Confirmar |
| 10.4 | Comentários (p. 11) | «hebraica \*qaneh\*». Os asteriscos estão impressos no PDF | Itálico. No editor, `*texto*` já aparece em itálico | Só relevante se os materiais forem publicados |
| 10.5 | Comentários, citação de Holbrook (p. 12) | Termina em «irrepetível. . ..» | Manter, ou «irrepetível. […]» | Mantido como no PDF |
| 10.6 | Sábado, leituras da semana | «1Coríntios 5:1-5» | «1 Coríntios 5:1-5» | Normalizado no campo das referências |

**Lição 11**

| # | Onde | O que o PDF tem | Proposta | Estado no rascunho |
|---|---|---|---|---|
| 11.1 | Sábado, 1.º parágrafo (p. 1) | A capitular aparece separada: «D esde a queda» | «Desde a queda» | **Reconstruído** conforme a página. Confirmar |
| 11.2 | Sábado (p. 1) | Texto escondido «765259» | Ignorar | Retirado |
| 11.3 | Terça-feira (p. 4) | **Duas perguntas numeradas «3.»**: «3. Leia Juízes 2:16-19…» e «3. Leia a proclamação de Elias…». As seguintes são 4 (quarta-feira) e 5 (quinta-feira) | Manter como no PDF, ou renumerar a segunda para 4 e as seguintes para 5 e 6. Confirmar na edição oficial | Mantido como no PDF |
| 11.4 | Quinta-feira (p. 6) | «(Apocalipse 1:9.», sem fechar o parêntese | «(Apocalipse 1:9).» | Mantido como no PDF. Confirmar a correcção |
| 11.5 | Quarta-feira (p. 5) | Texto escondido «22 de setembro» numa linha à parte | Ignorar | Retirado |
| 11.6 | Sábado, leituras da semana | «2Pedro 2:5», «1Reis 18:21, 38, 39» | «2 Pedro …», «1 Reis …» | Normalizado no campo das referências |

**Comum às duas lições:**
- **Títulos de sábado:** «Introdução: …», como na Lição 9.
- **Ortografia:** mantém-se a grafia brasileira da fonte.
- **Créditos:** são os do estudo, já publicados com a Lição 9.
- **Autorização:** a autorização confirmada para a Lição 9 deve ser confirmada também para estas.

## 5. Verificação no ambiente de testes

Este ambiente usa uma base local, não a de produção. As lições foram importadas pelo mesmo script, com a colecção e o estudo já publicados, como em produção:
- **Rascunho:** em rascunho, as Lições 10 e 11 dão 404 na API pública. A página do estudo só lista a Lição 9, e a sexta-feira da Lição 9 continua sem leitura seguinte.
- **Navegação**, depois de publicadas só no ambiente de testes (8/8 verificações OK, em telemóvel):
  - O estudo lista as Lições 9, 10 e 11.
  - «Próxima leitura» percorre os 21 dias pela ordem, do sábado da Lição 9 à sexta-feira da Lição 11.
  - Na sexta-feira da Lição 9 aparece «Continuar: Lição 10», e o sábado da Lição 10 volta atrás com «Leitura anterior».
  - A pergunta final de quarta-feira da Lição 10 está limpa.
  - As duas perguntas «3.» da Lição 11 estão mantidas.
- **Capturas:** `tel-l10-*`, `tel-l11-*`.

## 6. Falta para publicar

1. Decidir os pontos 10.1 a 10.6 e 11.1 a 11.6.
2. Confirmar a autorização para estas lições.
3. Rever cada dia no painel.
4. Publicar cada lição no painel do estudo, com «Publicar com leituras» na unidade. O estudo e a colecção já estão publicados.
