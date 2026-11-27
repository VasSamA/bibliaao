"""Mostra o texto de cada página que NÃO ficou em nenhum bloco/campo. Uso: python3 cobertura.py licaoN.json pdf paginas"""
import json, re, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extrair_pdf import Pdf
L = json.load(open(sys.argv[1])); p = Pdf(sys.argv[2], int(sys.argv[3]))
todos = []
for d in L['leituras'] + L['complementares']:
    for b in d['content']: todos += [b['texto']] if 'texto' in b else b['itens']
todos.append(L['leituras'][0]['memoryVerseText'])
for n in sorted(p.P):
    t = p.P[n]
    for s in sorted(todos, key=len, reverse=True):
        t = t.replace(s, ' ')
        for parte in re.split(r'(?<=[.?!”)])\s', s):   # blocos reconstruídos: retirar as frases que existem
            if len(parte) > 25: t = t.replace(parte, ' ')
    t = re.sub(r'_+', ' ', t); t = re.sub(r'\s+', ' ', t).strip()
    print(f'p{n}: {t}')
