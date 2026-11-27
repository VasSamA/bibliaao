"""Gera licao10.json a partir do PDF. Uso: LICAO_PDF=/caminho/licao10.pdf python3 licao10.py"""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from extrair_pdf import Pdf, aplicar_correccoes

PDF = os.environ.get('LICAO_PDF', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'licao10.pdf'))
p = Pdf(PDF, 14)
RECONSTRUIDO = []  # blocos não recortados automaticamente (assinalados no documento de revisão)

def rec(bloco, motivo):
    RECONSTRUIDO.append({'texto': bloco['texto'][:80], 'motivo': motivo}); return bloco

dias = []
sab = [
  rec({'tipo': 'paragrafo', 'texto': 'E' + p.trecho(1, 'm 9 de novembro de 1989', 'imprensa televisionada.')},
      'A letra capitular «E» de «Em» aparece no fim do texto extraído da p. 1; colocada no início, conforme a página.'),
  p.par(1, 'Em vez de anunciar que os alemães', 'conforme o governo havia anunciado.'),
  p.par(1, 'Muitas vezes, pessoas receberam autoridade', 'até mesmo Ellen G. White.'),
]
dias.append(dict(slug='sabado', label='Sábado', title='Introdução: Autoridade e relevância proféticas', date='2026-11-28', pagina=1,
  references=['Êxodo 4:10-16', 'Lucas 8:22-25', 'João 3:1-10', 'Atos 16:25-34', '1 Coríntios 5:1-5', 'Lucas 7:28'],
  memoryVerseText=p.trecho(1, 'Porque a palavra de Deus é viva', 'propósitos do coração'),
  memoryVerseReference='Hebreus 4:12', content=sab))

dias.append(dict(slug='domingo', label='Domingo', title='Porta-vozes da autoridade de Deus', date='2026-11-29', pagina=2, content=[
  p.par(2, 'Antes de dar a alguém permissão', 'o expressasse fielmente.'),
  p.perg(2, '1. Leia Êxodo 2:11-15;', 'para ser porta-voz de Deus?'),
  p.par(2, 'Moisés havia passado os primeiros 40 anos', 'em cujo nome falaria.'),
  p.perg(2, '2. Leia Êxodo 4:10-16.', 'e como atuam?'),
  p.par(2, 'Foi pedido a Moisés', 'a mensagem que Ele lhes dá.'),
  p.par(2, 'Moisés sabia que havia falhado', 'Moisés resistiu ao chamado.'),
  p.par(2, 'Seus temores haviam passado', '(Êxodo 4:14–17).'),
  p.dest(2, 'Você talvez não seja um profeta', 'se preparar para esse chamado?'),
]))

dias.append(dict(slug='segunda-feira', label='Segunda-feira', title='A autoridade de Cristo', date='2026-11-30', pagina=3, content=[
  p.perg(3, '3. Leia Mateus 21:23-27', 'confirmavam essa autoridade?'),
  p.par(3, 'Enquanto Jesus ensinava', 'enviado por Deus.'),
  p.perg(3, '4. Leia Mateus 7:28, 29;', 'sobre a autoridade de Jesus?'),
  p.par(3, 'Toda a autoridade pertence a Jesus', '(Mateus 7:29).'),
  p.par(3, 'Todos os Evangelhos registram', '(João 10:28).'),
  p.par(3, 'Enquanto estava na Terra como nosso Redentor', '19:10).'),
  p.dest(3, 'Apesar de todas as evidências', 'armadilha da incredulidade?'),
]))

dias.append(dict(slug='terca-feira', label='Terça-feira', title='Autoridade bíblica', date='2026-12-01', pagina=4, content=[
  p.par(4, 'A Bíblia é o produto da revelação', 'regra de fé e prática do cristão.'),
  p.par(4, 'Podemos aceitar ou rejeitar a Palavra', '(ver 2 Reis 22:10–13).'),
  p.par(4, 'Hoje, as pessoas frequentemente', '“científicas” ou culturais.'),
  p.par(4, 'No cristianismo, a Bíblia', 'sobre sua vida diária.'),
  p.par(4, 'Uma das maneiras mais fáceis', 'aplicá-las à nossa vida.'),
  p.perg(4, '5. Que efeito a Palavra falada', 'Atos 16:25-34.'),
  p.par(4, 'Nos tempos antigos', 'era essencial.'),
  p.par(4, 'Sob o poder do Espírito Santo', 'exigências que ela faz sobre sua vida.'),
]))

dias.append(dict(slug='quarta-feira', label='Quarta-feira', title='Autoridade organizacional', date='2026-12-02', pagina=5, content=[
  p.par(5, 'Oseias 12:13 deixa claro', 'trabalho dos profetas bíblicos.'),
  p.par(5, 'Se lermos textos como', 'por meio de Jaaziel e Débora.'),
  p.par(5, 'Os profetas também davam orientação', 'Seus mensageiros escolhidos.'),
  p.perg(5, '6. Em quais áreas específicas', 'Tito 1:5.'),
  p.par(5, 'Imagine começar uma nova organização', 'para ajudá-los a começar.'),
  p.par(5, 'A igreja primitiva enfrentou muitos desafios', 'adiante na missão.'),
  rec({'tipo': 'destaque', 'texto': 'Algumas pessoas demonstram ' + p.trecho(5, 'ceticismo em relação à “religião organizada”. Quais', 'Quais')
       + ' ' + p.trecho(5, 'são as vantagens de fazer parte', 'do que você mesmo?')},
      'O texto extraído intercala «22 de setembro» (escondido, não visível na p. 5) e desordena «Algumas pessoas demonstram»; ordem conforme a página.'),
]))

dias.append(dict(slug='quinta-feira', label='Quinta-feira', title='Profetas canônicos e não canônicos', date='2026-12-03', pagina=6, content=[
  p.perg(6, '7. Leia 1 Crônicas 29:29', 'mencionados nessas duas passagens?'),
  p.par(6, 'Havia muitos profetas', 'não se tornaram parte da Bíblia.'),
  p.perg(6, '8. Leia 1 Reis 11:29-39', 'dos profetas não canônicos?'),
  p.par(6, 'Embora não saibamos por que Deus', '(Joel 2:31).'),
  p.par(6, 'Depois que Davi cometeu adultério', 'incluídos no cânon bíblico.'),
  p.par(6, 'Ainda assim, todos os verdadeiros profetas', 'como fonte de fé e doutrina.'),
  p.par(6, 'Ellen White escreveu:', 'atendido a essas palavras?'),
]))

dias.append(dict(slug='sexta-feira', label='Sexta-feira', title='Falando com autoridade', date='2026-12-04', pagina=7, content=[
  p.par(7, 'Os profetas falam com autoridade', 'o selo da autoridade divina.'),
  p.par(7, 'Ellen White pertence ao grupo', 'v. 1, p. 23).'),
  p.par(7, 'Em harmonia com a Bíblia, Ellen White', 'marcante em suas mensagens.'),
  p.par(7, 'Por meio de seus escritos, vemos', 'sobre os eventos finais.'),
  p.par(7, 'Suas orientações sobre espiritualidade', 'experimentar uma vida melhor.'),
  p.par(7, 'Deus tem usado Ellen White', 'grande relevância.'),
]))

# Materiais complementares (NÃO entram na sequência de leituras).
mis = [
  p.par(8, 'Nascida em 20 de maio de 1916', 'como ganhadora de almas começou.'),
  p.par(8, 'Aos 17 anos, Elsa conduziu', 'oradora da Sexta-feira Santa.'),
  p.par(8, 'Com o apoio de um membro da igreja', 'Pieksämäki e Varkaus.'),
  p.par(8, 'Apesar da escassez e da oposição', 'mentes para Deus”.'),
  p.par(8, 'Depois da guerra, seu impacto', 'que ela tirasse férias.'),
  p.par(9, 'Mas, para Elsa, descanso', '“evangelismo de férias”.'),
  p.par(9, 'Elsa voltou para a Finlândia', 'incansável zelo evangelístico.'),
  p.par(9, 'Quando morreu, em 1996', 'pela guerra ou pela pobreza.'),
  p.cit(9, 'Fornecido pelo Escritório', 'www.AdventistMission.org.', 'Informativo Mundial da Missão'),
]
vg = [
  p.par(10, 'Texto-chave: Hebreus 4:12', 'Texto-chave: Hebreus 4:12'),
  p.par(10, 'Foco do estudo:', 'Lucas 7:28.'),
  p.tit(10, 'Introdução', 'Introdução'),
  p.par(10, 'A autoridade profética nas Escrituras', 'para todas as gerações.'),
  p.par(10, 'O papel profético de Ellen G. White deve', 'aplicar seus princípios.'),
  p.par(10, 'Assim como outros profetas não canônicos ao longo', 'autoridade final das Escrituras.'),
]
com = [
  p.tit(11, '1. O cânon bíblico é a coleção', 'normativos para a fé cristã.'),
  p.par(11, 'O cânon bíblico compreende 66 livros', '(2 Timóteo 3:16, 17).'),
  p.tit(11, '2. Os profetas da Bíblia eram', 'canônicos e não canônicos.'),
  p.par(11, 'Os escritores dos livros canônicos', 'não foram incluídos no cânon bíblico.'),
  p.par(11, 'Os profetas canônicos e não canônicos são melhor', 'ao longo da história.'),
  p.par(11, 'A função refere-se ao papel', '(2 Crônicas 34:26–28).'),
  p.par(12, 'Diferentemente dos profetas não canônicos', 'segundo seu padrão divino.'),
  p.tit(12, '3. Ellen G. White funcionou', 'subordinada à Bíblia.'),
  p.par(12, 'Um verdadeiro dom profético pós-canônico', 'reforça a revelação já existente.'),
  p.par(12, 'O teólogo adventista do sétimo dia Frank Holbrook', 'pós-canônico e as Escrituras:'),
  p.cit(12, '“A partir de Moisés', 'sobre Ele é irrepetível. . ..'),
  p.cit(12, '“Visto que a vida de Cristo', 'Mateus 7:15–20).”', 'Frank Holbrook, “The Biblical Basis for a Modern Prophet”'),
  p.par(12, 'Os adventistas do sétimo dia compreendem', 'Deus como o padrão supremo.'),
  p.par(13, 'Assim como os profetas não canônicos mencionados acima', 'que reconheciam sua luz.'),
  p.par(13, 'Entretanto, alguns de seus escritos', 'específico para aquele período.'),
  p.par(13, 'O dom profético de Ellen G. White também era limitado', 'após o encerramento do cânon.'),
  p.par(13, 'Assim, sua função não era', 'p. 609–614.)'),
  p.par(13, 'A declaração a seguir expressa', 'em relação à Bíblia:'),
  p.cit(13, '“Se a Palavra de Deus fosse ingerida', 'mas também é falada.'),
  p.cit(13, 'A Bíblia é a voz de Deus falando conosco', 'audiência com o Ser Infinito.”', 'Ellen G. White, Testemunhos para a Igreja, vol. 6, p. 393'),
  p.par(13, 'Para Estudo Adicional: Veja Jud Lake', '(p. 151–162).'),
]
ap = [p.par(14, 'As seguintes perguntas de aplicação prática', 'reflexão significativa.'),
      {'tipo': 'lista', 'itens': p.lista_numerada(p.P[14], 'reflexão significativa.', 10)}]

comp = [
  dict(slug='informativo-missao', title='Informativo Mundial da Missão: Com amor, para a Finlândia: A missão de Elsa Luukkanen', paginas='8-9', content=mis,
       nota='Excluído: o apelo a donativos do site de origem (p. 9).'),
  dict(slug='comentarios-visao-geral', title='Comentários do Professor: Visão Geral', paginas='10', content=vg),
  dict(slug='comentarios-do-professor', title='Comentários do Professor: Comentários', paginas='11-13', content=com),
  dict(slug='aplicacao-pratica', title='Comentários do Professor: Aplicação Prática', paginas='14', content=ap),
]

CORRECCOES = []  # nenhuma aprovada ainda
aplicar_correccoes(dias, CORRECCOES)

licao = {
  'colecao': {'slug': 'escola-sabatina', 'title': 'Escola Sabatina'},
  'estudo': {'slug': 'adultos-2026-4-trimestre', 'title': 'Escola Sabatina Adultos, 4.º trimestre de 2026'},
  'unidade': {'slug': 'licao-10-autoridade-e-relevancia-profeticas', 'number': 10, 'title': 'Autoridade e relevância proféticas',
              'memoryVerseText': dias[0]['memoryVerseText'], 'memoryVerseReference': 'Hebreus 4:12',
              'startsOn': '2026-11-28', 'endsOn': '2026-12-04', 'order': 10},
  'leituras': dias,
  'complementares': comp,
  'correccoes': CORRECCOES,
  'reconstruidos': RECONSTRUIDO,
}
json.dump(licao, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'licao10.json'), 'w'), ensure_ascii=False, indent=1)
for d in dias: print(d['label'], d['title'], len(d['content']), 'blocos')
for c in comp: print('[compl]', c['title'], len(c['content']), 'blocos')
