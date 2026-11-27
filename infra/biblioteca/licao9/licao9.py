"""Gera licao9.json a partir do PDF (requer pdftotext). Uso: LICAO_PDF=/caminho/licao9.pdf python3 licao9.py"""
from extrair import *
import json, os

FONTE = 'www.Licao.org'
dias = []

# 1. Sábado (p.1). Sem título de dia no PDF: o título da leitura vem do pedido.
sab = [
  par(1, 'O diamante é uma das joias', 'testando.'),
  par(1, 'Alguns testes podem ser feitos', 'diamante autêntico.'),
  par(1, 'O diamante é um dos materiais mais resistentes', 'provavelmente se estilhaçaria.'),
  par(1, 'O dom de profecia é muito mais valioso', 'autenticidade de um profeta.'),
]
dias.append(dict(slug='sabado', label='Sábado', title='Introdução: Testando os profetas', date='2026-11-21', pagina=1,
  references=['Daniel 10:7-19','Deuteronômio 13:1-5','Isaías 8:20','João 11:25','Atos 15:36-39','Jeremias 28:9, 15-17'],
  memoryVerseText=trecho(1, 'Amados, não deem crédito', 'mundo afora').strip(),
  memoryVerseReference='1 João 4:1', content=sab))

dom = [
  par(2, 'Durante o Êxodo, o Senhor falou', '(Números 12:6).'),
  par(2, 'Uma mensagem e um chamado proféticos', 'fenômenos físicos marcantes.'),
  perg(2, '1. Leia Daniel 10:7-19.', 'ao estar em visão.'),
  par(2, 'Daniel perdeu sua força', 'seja observada.'),
  perg(2, '2. O que Deuteronômio 13:1-5', 'dom profético?'),
  par(2, 'Embora os fenômenos visíveis', '(ver Mateus 7:15).'),
  dest(2, 'Em algumas culturas', 'de fato, de Deus?'),
]
dias.append(dict(slug='domingo', label='Domingo', title='O papel do sobrenatural', date='2026-11-22', pagina=2, content=dom))

seg = [
  par(3, 'Embora nós, seres humanos', 'mensagens proféticas que Ele dá.'),
  perg(3, '3. Leia Isaías 8:20.', 'esse texto apresenta?'),
  par(3, 'A Bíblia é sempre o padrão final', 'falsos mestres ou falsos profetas.'),
  par(3, 'No Antigo e no Novo Testamento', 'já dados por Deus.'),
  perg(3, '4. Leia 2 Pedro 1:19-21', 'ao longo dos séculos?'),
  par(3, 'O fundamento do Antigo Testamento', 'do que uma geração anterior teve.'),
  par(3, 'Há, no entanto, um ponto crucial', 'Deus havia dado anteriormente.'),
]
dias.append(dict(slug='segunda-feira', label='Segunda-feira', title='Harmonia com a Bíblia', date='2026-11-23', pagina=3, content=seg))

ter = [
  par(4, 'De acordo com 1 João 4:1–3', '(1 João 4:2, 3).'),
  par(4, 'Quando João escreveu esses versículos', 'também para as gerações posteriores.'),
  perg(4, '5. Leia João 3:16;', 'a respeito de Cristo?'),
  par(4, 'Os verdadeiros profetas devem crer', 'relacionamento salvador com Jesus.'),
  par(4, 'A palavra profética inspirada', 'nos aponte para Ele.'),
  par(4, 'Os profetas que exaltam Jesus', 'que precisavam do evangelho.'),
  dest(4, 'Por que é essencial para nossa fé', 'abrirmos mão dessa verdade?'),
]
dias.append(dict(slug='terca-feira', label='Terça-feira', title='A encarnação de Cristo', date='2026-11-24', pagina=4, content=ter))

qua = [
  par(5, 'No Sermão da Montanha', '(Mateus 7:20).'),
  par(5, 'A qualidade de um fruto', 'ou afastando-os Dele.'),
  perg(5, '6. Leia Jonas 1:1-3;', 'respeito dos profetas?'),
  par(5, 'Ser um profeta, no entanto', 'mensagem que compartilham.'),
  par(5, 'Nenhum profeta reproduz completamente', 'deve ser vista com suspeita.'),
  par(5, 'Embora o chamado profético seja difícil', 'os profetas de Deus'),
  # Texto visível na p. 5 (o texto extraído intercala «22 de setembro», que não aparece na página).
  {'tipo': 'destaque', 'texto': 'Quantas vezes homens ou mulheres de Deus já o decepcionaram por causa de suas ações ou falhas de caráter? Que lição importante você pode tirar dessas experiências?'},
]
dias.append(dict(slug='quarta-feira', label='Quarta-feira', title='Frutos positivos', date='2026-11-25', pagina=5, content=qua))

qui = [
  par(6, 'Muitas vezes, as pessoas pensam', 'advertência e encorajamento.'),
  perg(6, '7. Além de ajudar as pessoas', 'Jeremias 28:9, 15-17'),
  par(6, 'As profecias cumpridas são outra maneira', 'se as condições forem cumpridas.'),
  par(6, 'Vemos esse princípio com Jonas', 'Por quê?'),
  perg(6, '8. Leia Jeremias 18:7-10.', 'de certas profecias?'),
  par(6, 'Profecias condicionais são profecias', 'nossas realidades futuras.'),
  dest(6, 'Por que é importante entender', 'melhor as verdades bíblicas?'),
]
dias.append(dict(slug='quinta-feira', label='Quinta-feira', title='Profecias cumpridas', date='2026-11-26', pagina=6, content=qui))

sex = [
  par(7, 'AA aceitação, por parte', 'dom profético de Ellen White.'),
  par(7, '(1) Apresentaram uma fundamentação', 'no tempo do fim.'),
  par(7, '(2) Destacaram que o dom', 'exercem influência positiva.'),
  par(7, '(3) Enfatizaram os elementos sobrenaturais', 'visões, etc.'),
  par(7, 'Os adventistas continuam a realçar', 'suas reivindicações proféticas.'),
  par(7, 'Um bom ponto de partida', '(EGWWritings.org).'),
]
dias.append(dict(slug='sexta-feira', label='Sexta-feira', title='“Provem e vejam”', date='2026-11-27', pagina=7, content=sex))

# Materiais complementares (NÃO vão para a sequência de leituras).
mis = [
  par(8, 'Comecei a procurar oportunidades', 'tinha apenas dezesseis anos.'),
  par(8, 'Fiquei muito animado', 'como missionário.'),
  par(8, 'Quando comecei a universidade', 'não fazia parte dos planos.'),
  par(8, 'Aos 22 anos, enquanto procurava', 'oportunidade do AVS!'),
  par(8, 'Procurei oportunidades no site do AVS', 'que já dei a mim mesmo!'),
  par(8, 'Minha experiência na Indonésia', 'o melhor ano da minha vida.'),
  par(9, 'A escola recebe alunos', 'incentivando-os a orar.'),
  par(9, 'Por meio de tudo isso', 'segundo lar para mim.'),
  par(9, 'Se o trabalho missionário', 'o que os espera.'),
  {'tipo':'citacao','texto': trecho(9, 'Fornecido pelo Escritório', 'www.AdventistMission.org.'), 'fonte':'Informativo Mundial da Missão'},
]
vg = [
  par(10, 'Texto-chave: 1 João 4:1', 'Texto-chave: 1 João 4:1'),
  par(10, 'Foco do estudo:', 'Jeremias 28:9, 15–17.'),
  tit(10, 'Introdução', 'Introdução'),
  par(10, 'Testar os profetas é um mandamento', 'evidências de seu chamado divino.'),
  par(10, 'Esse padrão se aplica aos profetas', 'para verificar o dom profético.'),
]
com = [
  tit(11, '1. Os profetas precisam ser avaliados', 'das Escrituras.'),
  par(11, 'Ao longo das Escrituras, surgiram', '(ver Michael Campbell, “'),
  tit(11, '2. Dentro da estrutura dos quatro testes', 'validar o dom profético.'),
  par(11, 'Os quatro testes básicos para avaliar', 'avaliação de uma alegação profética.'),
  par(11, 'O Teste do Chamado e da Comissão Profética:', 'a mensagem de Deus.'),
  par(11, 'Esse teste difere da fidelidade', 'pp. 206– 226).'),
  par(12, 'O Teste da Coragem Profética', 'sinal de comissão divina.'),
  par(12, 'O Teste dos Sinais e das Evidências', 'a legitimidade profética.'),
  par(12, 'O Teste da Edificação', 'desespero ou exaltação própria.'),
  tit(12, '3. Os testes bíblicos devem ser aplicados', 'Ellen G. White.'),
  par(12, 'Quando aplicados a Ellen G. White, os quatro', 'em apoio ao seu ministério profético.'),
  par(12, 'Para Estudo Adicional:', 'aplicados a Ellen G. White.'),
  par(13, 'Chamado e Comissão Profética:', 'o profundo impacto de suas mensagens sobre o movimento.'),
  par(13, 'Coragem Profética e Verdade Intransigente:', 'em seus primeiros anos.)'),
  par(13, 'Sinais e Evidências Sobrenaturais:', 'quando estavam em visão.'),
  par(13, 'Edificação e Benefício Espiritual:', 'confirmando sua autenticidade profética.'),
]
ap_intro = par(14, 'As seguintes perguntas de aplicação prática', 'reflexão significativa.')
import re
t14 = P[14]
itens = []
for k in range(1, 10):
    a = t14.find(f'{k}. ', t14.find('reflexão significativa.'))
    b = t14.find(f'{k+1}. ', a+3) if k < 9 else len(t14)
    itens.append(t14[a+len(f'{k}. '):b].strip())
ap = [ap_intro, {'tipo':'lista','itens': itens}]

comp = [
  dict(slug='informativo-missao', title='Informativo Mundial da Missão: Finalmente, um missionário!', paginas='8-9', content=mis,
       nota='Excluído: o apelo a donativos do site de origem (p. 9).'),
  dict(slug='comentarios-visao-geral', title='Comentários do Professor: Visão Geral', paginas='10', content=vg),
  dict(slug='comentarios-do-professor', title='Comentários do Professor: Comentários', paginas='11-13', content=com),
  dict(slug='aplicacao-pratica', title='Comentários do Professor: Aplicação Prática', paginas='14', content=ap),
]

# Correcções aprovadas pelo responsável (registadas também em docs/biblioteca/LICAO9_REVISAO.md).
# Cada uma tem de encontrar exactamente o texto original, senão o gerador pára.
CORRECCOES = [
    {'leitura': 'sexta-feira', 'de': 'AA aceitação', 'para': 'A aceitação',
     'motivo': 'Letra capitular duplicada no próprio PDF (p. 7). Aprovada a 27/11/2026.'},
]
for c in CORRECCOES:
    d = next(x for x in dias if x['slug'] == c['leitura'])
    n = sum(b.get('texto', '').count(c['de']) for b in d['content'])
    assert n == 1, (c, n)
    for b in d['content']:
        if 'texto' in b: b['texto'] = b['texto'].replace(c['de'], c['para'])

licao = {
  'colecao': {'slug':'escola-sabatina','title':'Escola Sabatina'},
  'estudo': {'slug':'adultos-2026-4-trimestre','title':'Escola Sabatina Adultos, 4.º trimestre de 2026',
             'unitLabel':'Lição','readingLabel':'Dia','year':2026,'quarter':4,
             'credits':'Lição da Escola Sabatina de Adultos, conforme o PDF distribuído por www.Licao.org. '
                       'O Informativo Mundial da Missão é fornecido pelo Escritório da Conferência Geral da Missão Adventista (www.AdventistMission.org).'},
  'unidade': {'slug':'licao-9-testando-os-profetas','number':9,'title':'Testando os profetas',
              'memoryVerseText': dias[0]['memoryVerseText'],'memoryVerseReference':'1 João 4:1',
              'startsOn':'2026-11-21','endsOn':'2026-11-27','order':9},
  'leituras': dias,
  'complementares': comp,
  'correccoes': CORRECCOES,
}
json.dump(licao, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'licao9.json'),'w'), ensure_ascii=False, indent=1)
for d in dias:
    print(d['label'], d['title'], len(d['content']), 'blocos')
for c in comp: print('[compl]', c['title'], len(c['content']), 'blocos')
