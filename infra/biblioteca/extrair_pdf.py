"""Extracção fiel de texto dos PDFs das lições (requer pdftotext).

Cada bloco é recortado do texto da página entre duas âncoras exactas; se uma âncora
não existir, o gerador pára (nada é escrito à mão sem ficar assinalado).
Usado pelas Lições 10 e seguintes (a Lição 9 tem a sua própria cópia, já publicada).
"""
import re, subprocess

FOOTER = re.compile(r'www\.Licao\.org')

class Pdf:
    def __init__(self, caminho, paginas):
        self.P = {}
        for n in range(1, paginas + 1):
            t = subprocess.run(['pdftotext', '-f', str(n), '-l', str(n), caminho, '-'],
                               capture_output=True, text=True, check=True).stdout.replace('\f', ' ')
            t = FOOTER.sub(' ', t)
            # quebra de linha logo a seguir a hífen ou travessão (ex.: «ouvi-\nla», «38:1-\n4», «206–\n226»)
            t = re.sub(r'(\S)([-–])[ \t]*\n[ \t]*(\S)', r'\1\2\3', t)
            self.P[n] = re.sub(r'\s+', ' ', t).strip()

    def trecho(self, n, ini, fim):
        t = self.P[n]
        a = t.find(ini); assert a >= 0, (n, 'ini', ini)
        b = t.find(fim, a); assert b >= 0, (n, 'fim', fim)
        r = t[a:b + len(fim)].strip()
        return re.sub(r'\s*\b765259\b\s*', ' ', r)  # texto escondido no PDF (não visível na página)

    def par(self, n, ini, fim): return {'tipo': 'paragrafo', 'texto': self.trecho(n, ini, fim)}
    def perg(self, n, ini, fim): return {'tipo': 'pergunta', 'texto': self.trecho(n, ini, fim)}
    def dest(self, n, ini, fim): return {'tipo': 'destaque', 'texto': self.trecho(n, ini, fim)}
    def tit(self, n, ini, fim): return {'tipo': 'titulo', 'texto': self.trecho(n, ini, fim)}
    def cit(self, n, ini, fim, fonte=None):
        b = {'tipo': 'citacao', 'texto': self.trecho(n, ini, fim)}
        if fonte: b['fonte'] = fonte
        return b

    def lista_numerada(self, texto, depois_de, ate):
        """Itens «1. … 2. …» de um texto, a partir de uma âncora."""
        a = texto.find(depois_de) + len(depois_de)
        itens = []
        for k in range(1, ate + 1):
            i = texto.find(f'{k}. ', a)
            j = texto.find(f'{k + 1}. ', i + 3) if k < ate else len(texto)
            assert i >= 0, k
            itens.append(texto[i + len(f'{k}. '):j].strip()); a = i
        return itens


def aplicar_correccoes(dias, correccoes):
    for c in correccoes:
        d = next(x for x in dias if x['slug'] == c['leitura'])
        n = sum(b.get('texto', '').count(c['de']) for b in d['content'])
        assert n == 1, (c, n)
        for b in d['content']:
            if 'texto' in b: b['texto'] = b['texto'].replace(c['de'], c['para'])
