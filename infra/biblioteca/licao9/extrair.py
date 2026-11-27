import re, json, os, subprocess
# PDF de origem: variável LICAO_PDF ou licao9.pdf nesta pasta (o PDF não vai para o repositório).
PDF = os.environ.get('LICAO_PDF', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'licao9.pdf'))
def pagina(n):
    t = subprocess.run(['pdftotext', '-f', str(n), '-l', str(n), PDF, '-'], capture_output=True, text=True, check=True).stdout.replace('\f', ' ')
    t = re.sub(r'www\.Licao\.org', ' ', t)
    return re.sub(r'\s+', ' ', t).strip()
P = {n: pagina(n) for n in range(1, 15)}
usados = {}
def trecho(n, ini, fim):
    t = P[n]
    a = t.find(ini); assert a >= 0, (n, 'ini', ini)
    b = t.find(fim, a); assert b >= 0, (n, 'fim', fim)
    r = t[a:b+len(fim)].strip()
    # quebra de linha depois de travessão entre números (ex.: «206–\n226»)
    return re.sub(r'(\d)– (\d)', r'\1–\2', r)
def par(n, ini, fim): return {'tipo': 'paragrafo', 'texto': trecho(n, ini, fim)}
def perg(n, ini, fim): return {'tipo': 'pergunta', 'texto': trecho(n, ini, fim)}
def dest(n, ini, fim): return {'tipo': 'destaque', 'texto': trecho(n, ini, fim)}
def tit(n, ini, fim): return {'tipo': 'titulo', 'texto': trecho(n, ini, fim)}
