# Testes no navegador (Playwright para Python + Chrome) da Biblioteca de Estudos e das sessões.
# SÓ para ambiente local de teste: limpa progresso de leitura na base local com psql e usa as
# contas de teste admin@ / moderador@ / editor@ / leitor@teste.local (palavra-passe SenhaTeste123).
# Pré-requisitos: API em :4000 (com as variáveis do fornecedor simulado, ver docs/AUTENTICACAO.md),
# site em :3000, fornecedor simulado em :5555 (node infra/verificacao/oidc-simulado.mjs) e
# os dados de demonstração (infra/demo/biblioteca-demo.mjs).
#   pip install playwright && python3 infra/verificacao/navegador/<este ficheiro>
# As capturas ficam em $CAPTURAS (por omissão ./capturas).
import os
CAPTURAS=os.environ.get('CAPTURAS','capturas'); os.makedirs(CAPTURAS, exist_ok=True)
import asyncio, json, urllib.request
from playwright.async_api import async_playwright
W='http://localhost:3000'
import subprocess
subprocess.run(['psql','-h','localhost','-U','postgres','-d','biblia_test','-qc','DELETE FROM library_reading_progress; DELETE FROM library_reading_marks'],env={'PGPASSWORD':'postgres','PATH':'/usr/bin'})
def login(email):
    req=urllib.request.Request('http://localhost:4000/api/v1/auth/login',data=json.dumps({'email':email,'password':'SenhaTeste123'}).encode(),headers={'Content-Type':'application/json'})
    return json.load(urllib.request.urlopen(req))
res=[]
def ok(nome,cond,extra=''):
    res.append((nome,bool(cond))); print(('  ok  ' if cond else 'FALHA ')+nome+(' '+extra if extra else ''))
async def continuar(pg):
    await pg.wait_for_timeout(1200)
    l=pg.get_by_role('link',name='Continuar a ler')
    return (await l.get_attribute('href')) if await l.count() else None
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        mob=dict(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
        print('Ponto 6 - Continuar a ler')
        # Dispositivo 1: sem sessão
        d1=await b.new_context(**mob); p1=await d1.new_page()
        await p1.goto(W+'/estudos/biblioteca/demo-apocalipse',wait_until='networkidle')
        ok('sem progresso mostra «Começar a ler»', await p1.get_by_role('link',name='Começar a ler').count()==1)
        await p1.goto(W+'/estudos/biblioteca/demo-apocalipse/licao-1/leitura-2',wait_until='networkidle'); await p1.wait_for_timeout(800)
        await p1.goto(W+'/estudos/biblioteca/demo-apocalipse',wait_until='networkidle')
        h=await continuar(p1); ok('mesmo dispositivo, sem conta: continua na última leitura aberta', h and h.endswith('/licao-1/leitura-2'), str(h))
        await p1.reload(wait_until='networkidle'); h=await continuar(p1); ok('mantém-se depois de recarregar', h and h.endswith('leitura-2'))
        # Dispositivo 2: com conta
        tk=login('leitor@teste.local')
        d2=await b.new_context(viewport={'width':1280,'height':900}); p2=await d2.new_page()
        await p2.goto(W+'/login'); await p2.evaluate(f"localStorage.setItem('biblia_access_token','{tk['accessToken']}');localStorage.setItem('biblia_refresh_token','{tk['refreshToken']}')")
        await p2.goto(W+'/estudos/biblioteca/demo-es-2026-t4/licao-9/terca',wait_until='networkidle'); await p2.wait_for_timeout(800)
        await p2.goto(W+'/estudos/biblioteca/demo-es-2026-t4/licao-9/quarta',wait_until='networkidle'); await p2.wait_for_timeout(800)
        await p2.get_by_role('button',name='Marcar como lida').click(); await p2.wait_for_timeout(800)
        # Dispositivo 3: mesma conta, armazenamento vazio, com token de acesso já expirado (30 s neste ambiente)
        # Outro dispositivo = outra sessão (partilhar o mesmo refresh token entre dispositivos é tratado como roubo).
        tk=login('leitor@teste.local')
        d3=await b.new_context(**mob); p3=await d3.new_page()
        await p3.goto(W+'/login'); await p3.evaluate(f"localStorage.setItem('biblia_access_token','{tk['accessToken']}');localStorage.setItem('biblia_refresh_token','{tk['refreshToken']}')")
        print('  (a aguardar 35 s para o token de acesso expirar)'); await p3.wait_for_timeout(35000)
        await p3.goto(W+'/estudos/biblioteca/demo-es-2026-t4',wait_until='networkidle')
        h=await continuar(p3); ok('outro dispositivo, mesma conta: continua na leitura aberta no 1.º', h and h.endswith('/licao-9/quarta'), str(h))
        novo=await p3.evaluate("localStorage.getItem('biblia_access_token')"); ok('token expirado renovado automaticamente', novo and novo!=tk['accessToken'])
        await p3.goto(W+'/estudos/biblioteca',wait_until='networkidle'); await p3.wait_for_timeout(1200)
        ok('biblioteca mostra a faixa «Continuar a ler» com o estudo da conta', await p3.locator('#em-curso').count()==1 and await p3.locator('section[aria-labelledby=em-curso]').get_by_text('4.º trimestre').count()>0)
        await p3.goto(W+'/estudos/biblioteca/demo-es-2026-t4/licao-9/quarta',wait_until='networkidle'); await p3.wait_for_timeout(1500)
        ok('leitura marcada como lida noutro dispositivo aparece como concluída', await p3.get_by_role('button',name='Leitura concluída').count()==1)
        await p3.screenshot(path=CAPTURAS+'/f_reader_mob_lida.png')
        # o último lido no dispositivo 3 passa a ser a referência no dispositivo 2
        await p3.goto(W+'/estudos/biblioteca/demo-es-2026-t4/licao-8/domingo',wait_until='networkidle'); await p3.wait_for_timeout(800)
        await p2.goto(W+'/estudos/biblioteca/demo-es-2026-t4',wait_until='networkidle')
        h=await continuar(p2); ok('e volta ao 1.º dispositivo com a leitura mais recente', h and h.endswith('/licao-8/domingo'), str(h))

        print('Ponto 3 - espaço do cabeçalho e da barra inferior no leitor (telemóvel)')
        pg=p1
        await pg.goto(W+'/estudos/biblioteca/demo-es-2026-t4/licao-9/terca',wait_until='networkidle')
        hdr=await pg.locator('header.cabecalho-site').bounding_box(); h1=await pg.locator('article h1').bounding_box()
        ok('título não fica sob o cabeçalho', h1['y']>=hdr['y']+hdr['height'])
        await pg.screenshot(path=CAPTURAS+'/f_reader_mob_topo.png')
        await pg.evaluate("window.scrollTo(0, 1100)"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=CAPTURAS+'/f_reader_mob_meio.png')
        # foco por teclado no botão "Marcar como lida": não fica escondido pela barra inferior
        await pg.evaluate("window.scrollTo(0,0)"); await pg.locator('button:has-text("Marcar como lida")').focus(); await pg.wait_for_timeout(400)
        bt=await pg.locator('button:has-text("Marcar como lida")').bounding_box(); bar=await pg.locator('nav[aria-label="Navegação rápida"]').bounding_box()
        ok('botão focado fica visível acima da barra inferior', bt['y']+bt['height']<=bar['y'], f"botão até {bt['y']+bt['height']:.0f}px, barra desde {bar['y']:.0f}px")
        await pg.evaluate("window.scrollTo(0, document.body.scrollHeight)"); await pg.wait_for_timeout(400)
        nav=await pg.locator('nav[aria-label="Navegação entre leituras"]').bounding_box(); bar=await pg.locator('nav[aria-label="Navegação rápida"]').bounding_box()
        ok('no fim do dia, a barra fica depois dos botões e não os tapa', bar['y']>=nav['y']+nav['height'])
        foot=await pg.locator('footer').bounding_box()
        ok('a barra não tapa o rodapé', bar['y']+bar['height']<=foot['y']+1)
        await pg.evaluate("window.scrollTo(0, document.body.scrollHeight - 1400)"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=CAPTURAS+'/f_reader_mob_fim.png')

        print('Ponto 2 - capas e títulos longos')
        for url,nome in [('/estudos/biblioteca','f_biblioteca'),('/estudos/biblioteca/demo-titulo-longo','f_estudo_longo'),('/estudos/biblioteca/demo-titulo-longo/capitulo-1/leitura-1','f_leitura_longa')]:
            for ctx,suf in [(d1,'mob'),(d2,'desk')]:
                q=await ctx.new_page(); await q.goto(W+url,wait_until='networkidle'); await q.wait_for_timeout(500)
                larg=await q.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                ok(f'{url} ({suf}): sem scroll horizontal', larg<=0, f'{larg}px')
                imgs=await q.evaluate("[...document.querySelectorAll('img')].filter(i=>i.src.includes('_teste')).map(i=>getComputedStyle(i).objectFit)")
                if imgs: ok(f'{url} ({suf}): capa inteira, sem corte (object-fit)', all(x=='contain' for x in imgs), str(set(imgs)))
                await q.screenshot(path=f'{CAPTURAS}/{nome}_{suf}.png',full_page=True); await q.close()

        print('Ponto 1 - painel administrativo')
        ta=login('admin@teste.local')
        for ctx,suf in [(await b.new_context(viewport={'width':1280,'height':900}),'desk'),(await b.new_context(**mob),'mob')]:
            q=await ctx.new_page(); await q.goto(W+'/login'); await q.evaluate(f"localStorage.setItem('biblia_access_token','{ta['accessToken']}');localStorage.setItem('biblia_refresh_token','{ta['refreshToken']}')")
            await q.goto(W+'/admin/biblioteca',wait_until='networkidle'); await q.wait_for_timeout(800)
            await q.get_by_role('link',name='[Demonstração] 4.º trimestre de 2026').click(); await q.wait_for_url('**/estudos/**'); await q.wait_for_load_state('networkidle'); await q.wait_for_timeout(800)
            pos=await q.evaluate("getComputedStyle(document.querySelector('header.cabecalho-site')).position")
            ok(f'admin ({suf}): cabeçalho público não flutua (position={pos})', pos=='static')
            await q.evaluate("window.scrollTo(0, 700)"); await q.wait_for_timeout(300)
            hb=await q.locator('header.cabecalho-site').bounding_box()
            ok(f'admin ({suf}): depois de deslizar, o cabeçalho já não está sobre o formulário', hb['y']+hb['height']<=0)
            await q.screenshot(path=f'{CAPTURAS}/f_admin_estudo_{suf}_deslizado.png')
            larg=await q.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            ok(f'admin ({suf}): sem scroll horizontal', larg<=0, f'{larg}px')
            await q.screenshot(path=f'{CAPTURAS}/f_admin_estudo_{suf}.png',full_page=True)
            await q.locator('a[href*="/admin/biblioteca/leituras/"]').nth(10).click(); await q.wait_for_url('**/leituras/**'); await q.wait_for_load_state('networkidle'); await q.wait_for_timeout(800)
            await q.screenshot(path=f'{CAPTURAS}/f_admin_leitura_{suf}.png',full_page=True)
        await b.close()
    f=[n for n,c in res if not c]
    print(f"\n{len(res)-len(f)} de {len(res)} verificações no navegador passaram." + (f" Falhas: {f}" if f else ''))
asyncio.run(main())
