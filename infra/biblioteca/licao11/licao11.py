"""Gera licao11.json a partir do PDF. Uso: LICAO_PDF=/caminho/licao11.pdf python3 licao11.py"""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from extrair_pdf import Pdf, aplicar_correccoes

PDF = os.environ.get('LICAO_PDF', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'licao11.pdf'))
p = Pdf(PDF, 14)
RECONSTRUIDO = []
def rec(bloco, motivo):
    RECONSTRUIDO.append({'texto': bloco['texto'][:80], 'motivo': motivo}); return bloco

dias = []
dias.append(dict(slug='sabado', label='Sábado', title='Introdução: Manifestação profética em momentos decisivos', date='2026-12-05', pagina=1,
  references=['2 Pedro 2:5', 'Juízes 4:4-16', '1 Reis 18:21, 38, 39', 'Isaías 59:1-4', 'Neemias 9:30', 'Apocalipse 1:1-3'],
  memoryVerseText=p.trecho(1, 'Certamente o Senhor Deus não fará', 'aos Seus servos, os profetas'),
  memoryVerseReference='Amós 3:7', content=[
  rec({'tipo': 'paragrafo', 'texto': 'D' + p.trecho(1, 'esde a queda, os seres humanos', 'em favor de nossa salvação.')},
      'A letra capitular «D» aparece separada («D esde») no texto extraído da p. 1; junta conforme a página.'),
  p.par(1, 'Em momentos decisivos da história', 'Ele anuncia juízo.'),
  p.par(1, 'Por meio de Seus profetas, o Senhor', 'Ele Se mostra pronto a perdoar.'),
  p.par(1, 'Ainda hoje, Deus continua', 'ao longo dos séculos passados.'),
  p.par(1, 'O estudo desta semana relembrará', 'do movimento adventista.'),
]))

dias.append(dict(slug='domingo', label='Domingo', title='Advertência de desastre', date='2026-12-06', pagina=2, content=[
  p.par(2, 'Deus quer resgatar a humanidade', 'consequências de suas ações.'),
  p.par(2, 'No entanto, na época de Noé', 'e se arrependessem.'),
  p.perg(2, '1. De que maneiras Noé', '6:9.'),
  p.par(2, 'O dilúvio foi um momento decisivo', 'aceitam o plano da salvação.'),
  p.par(2, '“Por entre a corrupção prevalecente', 'p. 66).'),
  p.par(2, 'Deus não apenas revelou a Noé', 'a esperança da redenção.'),
  p.dest(2, 'Da próxima vez que você vir um arco-íris', 'coração?'),
]))

dias.append(dict(slug='segunda-feira', label='Segunda-feira', title='Uma mãe em Israel', date='2026-12-07', pagina=3, content=[
  p.par(3, 'Depois de libertar os israelitas', 'contra seus opressores.'),
  p.perg(3, '2. Leia Juízes 4:4-16', 'por Israel?'),
  p.par(3, 'Débora desempenhou um papel profético', '(Juízes 4:14).'),
  p.par(3, 'Como juíza em Israel', 'que venceu a batalha.'),
  p.par(3, 'Esta talvez seja a mensagem', 'verdadeira liderança espiritual.'),
  p.par(3, 'O ministério profético de Débora', 'na providência de Deus.'),
  p.dest(3, 'Como podemos aprender a confiar', 'tudo parece sem esperança?'),
]))

dias.append(dict(slug='terca-feira', label='Terça-feira', title='Chamado ao arrependimento', date='2026-12-08', pagina=4, content=[
  p.perg(4, '3. Leia Juízes 2:16-19.', 'nesses versos?'),
  p.par(4, 'Com a transição crucial para a monarquia', 'da nação e o povo.'),
  p.par(4, 'Durante o reinado de Acabe', '(1 Reis 18:17)!'),
  p.par(4, 'Então Elias convocou todo o Israel', '(1 Reis 18:19).'),
  p.perg(4, '3. Leia a proclamação de Elias', 'O que aconteceu?'),
  p.par(4, 'O ato divino de fazer cair fogo', 'como Israel havia feito.'),
  p.par(4, 'Deus adverte que seguir nossos próprios desejos', '(Isaías 58:11).'),
  p.dest(4, 'Nossa natureza carnal nos leva', 'levar por essa natureza?'),
]))

dias.append(dict(slug='quarta-feira', label='Quarta-feira', title='Esperança no exílio', date='2026-12-09', pagina=5, content=[
  p.par(5, '“E o Senhor Deus de seus pais', '(2 Crônicas 36:15).'),
  p.par(5, 'Deus enviou numerosos profetas', '(2 Reis 24, 25).'),
  p.par(5, 'Embora Deus tenha castigado Seu povo', 'quanto ao futuro.'),
  p.perg(5, '4. Que verdades bíblicas', 'Neemias 9:30.'),
  p.par(5, 'Ao longo de sua história', 'procurou alcançá-los.'),
  p.par(5, 'O próprio Jesus expressou isso', '(Mateus 23:37).'),
  p.par(5, 'Entretanto, mesmo enquanto estavam no exílio', '(Isaías 59:20).'),
  p.dest(5, 'Pense na fidelidade de Deus', 'cheio de amor?'),
]))

dias.append(dict(slug='quinta-feira', label='Quinta-feira', title='Um profeta para o tempo de espera', date='2026-12-10', pagina=6, content=[
  p.perg(6, '5. Leia Apocalipse 1:1-3.', 'João foi chamado?'),
  p.par(6, 'Os primeiros cristãos viviam', 'Mas quando?'),
  p.par(6, 'Enquanto estava exilado na ilha de Patmos', '(Apocalipse 21, 22).'),
  p.par(6, 'João identificou-se como', 'testemunho de Jesus Cristo.'),
  p.par(6, 'Ao longo do livro de Apocalipse', 'momento crucial da história da Terra.'),
  p.par(6, 'Nós também somos chamados', 'sinais de nossa libertação.'),
  p.dest(6, 'Pense em toda a luz que já recebemos', 'tanto entendimento?'),
]))

dias.append(dict(slug='sexta-feira', label='Sexta-feira', title='A voz profética', date='2026-12-11', pagina=7, content=[
  p.par(7, 'Deus sempre Se comunicou com as pessoas', 'no fim dos tempos?'),
  p.par(7, 'Quando os adventistas mileritas', 'em seu desespero.'),
  p.par(7, 'Outro momento crítico foi o início', 'nasceu oficialmente.'),
  p.par(7, 'Nesse mesmo ano, Deus usou o dom', 'estilo de vida saudável.'),
  p.par(7, 'Das décadas de 1870 a 1890', 'Educação, p. 13.'),
  p.par(7, 'Na década de 1880, ela desempenhou', 'de maneira mais eficaz.'),
  p.par(7, 'Em resumo, não haveria uma denominação', 'em momentos críticos.'),
]))

mis = [
  p.par(8, 'Leena virou-se abruptamente', 'capital, Helsinque.'),
  p.par(8, '“Estou com um mau pressentimento”', '“Vamos orar.”'),
  p.par(8, 'Os três estudantes universitários', 'tentava agarrá-la.'),
  p.par(8, 'Timo e Leena oraram', 'ainda mais fervor.'),
  p.par(8, 'Então uma figura luminosa entrou', 'desistiu e foi embora.'),
  p.par(8, 'Quando a calma voltou à sala', 'sobre o que havia visto.'),
  p.par(8, 'Mais tarde, os estudantes descobriram', 'em uma casa próxima.'),
  p.par(8, '“É por isso que eu tive', 'declarou Leena.'),
  {'tipo': 'paragrafo', 'texto': p.trecho(8, 'Quebrando o silêncio, Anneli', 'era mais poderoso,') + ' ' + p.trecho(9, 'disse ela. Sozinha na cama', 'até o amanhecer.')},
  p.par(9, 'Os ataques demoníacos cessaram', 'Adventista do Sétimo Dia.'),
  p.par(9, 'Foi a primeira vez que Timo', 'ouviu uma voz.'),
  p.par(9, '“Não seja batizado”', 'disse a voz.'),
  p.par(9, 'Timo, estudante de engenharia', 'a presença foi embora.'),
  p.par(9, 'No dia seguinte, Leena contou', 'na noite anterior.'),
  p.par(9, '“Você sabe a que horas?”', 'perguntou Timo.'),
  p.par(9, 'Ela sabia. Era exatamente', 'havia acordado.'),
  p.cit(9, 'Fornecido pelo Escritório', 'www.AdventistMission.org.', 'Informativo Mundial da Missão'),
]
vg = [
  p.par(10, 'Texto-chave: Amós 3:7', 'Texto-chave: Amós 3:7'),
  p.par(10, 'Foco do estudo:', 'Apocalipse 1:1–3.'),
  p.tit(10, 'Introdução', 'Introdução'),
  p.par(10, 'Ao longo da história, Deus levantou', 'quando Seu povo mais precisava deles.'),
  p.par(10, 'Esta lição examina como as vozes proféticas', 'encorajamento ao povo adventista de Deus.'),
  p.par(10, 'Compreender o papel da manifestação profética', 'nosso padrão supremo de verdade.'),
]
com = [
  p.tit(11, '1. Deus interveio em momentos cruciais', 'de Seus profetas.'),
  p.par(11, 'O Dilúvio: A humanidade havia se corrompido', '(Gênesis 9:8–17).'),
  p.par(11, 'Juízes: Durante o período dos juízes', '(1 Samuel 3:19–21; 1 Samuel 8:4–7).'),
  p.par(11, 'A Crise de Israel: Sob o rei Acabe', '(2 Reis 2:9–14).'),
  p.par(11, 'Período Pré-Exílio: À medida que Israel', '(Jeremias 31:31–34).'),
  p.par(11, 'Miqueias denunciou a corrupção', '(2 Reis 25:8–11).'),
  p.par(12, 'Período do Exílio: Durante o cativeiro', '(Salmos 137:1–6; Jeremias 29:10–14).'),
  p.par(12, 'Período Pós-Exílio: Depois que a Pérsia', 'para a vinda de Cristo.'),
  p.par(12, 'A Chegada do Messias: João Batista', '(Apocalipse 12:10, 11).'),
  p.par(12, 'Para Estudo Adicional: Veja Willem VanGemeren', '1988).'),
  p.tit(12, '2. Deus usou Ellen G. White', 'durante seus momentos cruciais.'),
  p.par(12, 'Os períodos significativos da história adventista', 'possíveis áreas para discussão.'),
  p.par(12, 'O Grande Desapontamento e as Conferências', 'pp. 38–42).'),
  p.par(13, 'Guerra Civil Americana:', 'Pacific Press Publishing Association, 2017]).'),
  p.par(13, 'Minneapolis, 1888:', 'Review and Herald Publishing Association, 1998]).'),
  p.par(13, 'Livros Centrados em Cristo Durante a Década de 1890:', 'igreja em sua cristologia.'),
  p.par(13, 'Crise da Trindade:', '/2009/02/the-trinity.html).'),
]
t14 = p.P[14]
ap = [p.par(14, 'As seguintes perguntas de aplicação prática', 'reflexão significativa.'),
      {'tipo': 'lista', 'itens': p.lista_numerada(t14, 'reflexão significativa.', 11)}]

comp = [
  dict(slug='informativo-missao', title='Informativo Mundial da Missão: Demônios e Morte: Parte 1', paginas='8-9', content=mis,
       nota='Excluído: o apelo a donativos do site de origem (p. 9). O relato menciona uma morte por suicídio.'),
  dict(slug='comentarios-visao-geral', title='Comentários do Professor: Visão Geral', paginas='10', content=vg),
  dict(slug='comentarios-do-professor', title='Comentários do Professor: Comentários', paginas='11-13', content=com),
  dict(slug='aplicacao-pratica', title='Comentários do Professor: Aplicação Prática', paginas='14', content=ap),
]

CORRECCOES = []
aplicar_correccoes(dias, CORRECCOES)

licao = {
  'colecao': {'slug': 'escola-sabatina', 'title': 'Escola Sabatina'},
  'estudo': {'slug': 'adultos-2026-4-trimestre', 'title': 'Escola Sabatina Adultos, 4.º trimestre de 2026'},
  'unidade': {'slug': 'licao-11-manifestacao-profetica-em-momentos-decisivos', 'number': 11, 'title': 'Manifestação profética em momentos decisivos',
              'memoryVerseText': dias[0]['memoryVerseText'], 'memoryVerseReference': 'Amós 3:7',
              'startsOn': '2026-12-05', 'endsOn': '2026-12-11', 'order': 11},
  'leituras': dias,
  'complementares': comp,
  'correccoes': CORRECCOES,
  'reconstruidos': RECONSTRUIDO,
}
json.dump(licao, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'licao11.json'), 'w'), ensure_ascii=False, indent=1)
for d in dias: print(d['label'], d['title'], len(d['content']), 'blocos')
for c in comp: print('[compl]', c['title'], len(c['content']), 'blocos')
