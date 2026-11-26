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
import asyncio, json, urllib.request, subprocess
from playwright.async_api import async_playwright
W='http://localhost:3000'; A='http://localhost:4000/api/v1'
subprocess.run(['psql','-h','localhost','-U','postgres','-d','biblia_test','-qc',"DELETE FROM library_reading_progress; DELETE FROM library_reading_marks; DELETE FROM user_identities WHERE \"userId\" IN (SELECT id FROM users WHERE email='leitor@teste.local');"],env={'PGPASSWORD':'postgres','PATH':'/usr/bin'})
def api(m,p,b=None,t=None):
    req=urllib.request.Request(A+p,method=m,data=json.dumps(b).encode() if b is not None else None,headers={'Content-Type':'application/json',**({'Authorization':'Bearer '+t} if t else {})})
    try:
        r=urllib.request.urlopen(req); x=r.read(); return json.loads(x) if x else None
    except urllib.error.HTTPError as e: return {'_status':e.code,'_body':e.read().decode()[:200]}
def login(e): return api('POST','/auth/login',{'email':e,'password':'SenhaTeste123'})
def proximo(f,**c):
    urllib.request.urlopen(urllib.request.Request('http://localhost:5555/_proximo',method='POST',data=json.dumps({'fornecedor':f,**c}).encode()))
res=[]
def ok(n,c,x=''):
    res.append((n,bool(c))); print(('  ok  ' if c else 'FALHA ')+n+(f'  [{x}]' if x and not c else ''))
async def tokens(pg): return await pg.evaluate("[localStorage.getItem('biblia_access_token'), localStorage.getItem('biblia_refresh_token')]")
async def entrar_pg(pg,email):
    t=login(email); await pg.goto(W+'/login'); await pg.evaluate(f"localStorage.setItem('biblia_access_token','{t['accessToken']}');localStorage.setItem('biblia_refresh_token','{t['refreshToken']}')"); return t
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        desk=dict(viewport={'width':1280,'height':900}); mob=dict(viewport={'width':390,'height':844},is_mobile=True)
        S=CAPTURAS+'/g_'
        print('Início de sessão (Microsoft e Google, via site)')
        c=await b.new_context(**desk); pg=await c.new_page()
        await pg.goto(W+'/login?voltarA=/estudos/biblioteca',wait_until='networkidle'); await pg.wait_for_timeout(800)
        ok('página «Entrar» mostra Continuar com Microsoft e com Google', await pg.get_by_role('button',name='Continuar com Microsoft').count()==1 and await pg.get_by_role('button',name='Continuar com Google').count()==1)
        await pg.screenshot(path=S+'login_desk.png')
        import time; suf=str(int(time.time()))
        proximo('microsoft',sub='web-'+suf,email=f'web-{suf}@outlook.test',name='Visitante Web',tid='9188040d-6c67-4c5b-b112-36a304b66dad')
        await pg.get_by_role('button',name='Continuar com Microsoft').click()
        await pg.wait_for_url(lambda u: u.split('?')[0].endswith('/estudos/biblioteca') and '/login' not in u, timeout=90000); await pg.wait_for_timeout(1000)  # 1.ª compilação em modo dev pode demorar
        ok('1.º acesso com Microsoft cria conta e regressa à página pedida', pg.url.endswith('/estudos/biblioteca'), pg.url)
        ok('o código de troca não fica no histórico/endereço', 'codigo=' not in pg.url)
        await pg.wait_for_timeout(800); ok('cabeçalho mostra «A minha conta»', await pg.locator('header.cabecalho-site').get_by_role('link',name='A minha conta').count()==1, await pg.locator('header.cabecalho-site').inner_text())
        await pg.get_by_role('button',name='Sair').click(); await pg.wait_for_timeout(1200)
        t=await tokens(pg); ok('«Sair» limpa a sessão do navegador', t==[None,None])
        proximo('google',erro='access_denied')
        await pg.goto(W+'/login',wait_until='networkidle'); await pg.get_by_role('button',name='Continuar com Google').click()
        await pg.wait_for_url('**/login?erro=cancelado**'); await pg.wait_for_timeout(500)
        ok('cancelar no fornecedor mostra mensagem clara', await pg.get_by_text('foi cancelado').count()==1)
        proximo('google',sub='g-ex-'+suf,email='leitor@teste.local',email_verified=True)
        await pg.get_by_role('button',name='Continuar com Google').click(); await pg.wait_for_url('**erro=conta-existente**'); await pg.wait_for_timeout(500)
        ok('e-mail de conta existente: explica como associar (sem associar)', await pg.get_by_text('não associamos contas automaticamente').count()==1)
        await pg.screenshot(path=S+'login_conta_existente.png')
        cm=await b.new_context(**mob); pm=await cm.new_page(); await pm.goto(W+'/login',wait_until='networkidle'); await pm.wait_for_timeout(600); await pm.screenshot(path=S+'login_mob.png')

        print('Definições: associar, sessões, terminar sessão')
        await entrar_pg(pg,'leitor@teste.local')
        outra=login('leitor@teste.local')
        await pg.goto(W+'/perfil/definicoes',wait_until='networkidle'); await pg.wait_for_timeout(800)
        ok('lista sessões activas com «Este dispositivo»', await pg.get_by_text('Este dispositivo',exact=True).count()==1)
        proximo('google',sub='g-assoc-web-'+suf,email='leitor@teste.local',email_verified=True)
        await pg.get_by_role('button',name='Associar Google').click(); await pg.wait_for_url('**associado=google**'); await pg.wait_for_timeout(1000)
        ok('associar Google a partir das definições', await pg.get_by_text('Conta Google associada').count()==1)
        await pg.screenshot(path=S+'definicoes_desk.png',full_page=True)
        await pg.get_by_role('button',name='Terminar todas as outras sessões').click(); await pg.wait_for_timeout(800)
        ok('terminar as outras sessões revoga a do outro dispositivo', api('GET','/auth/sessoes',t=outra['accessToken']).get('_status')==401)
        await pg.get_by_role('button',name='Terminar sessão neste dispositivo').click(); await pg.wait_for_url('**/login'); 
        ok('terminar sessão neste dispositivo', (await tokens(pg))==[None,None])
        proximo('google',sub='g-assoc-web-'+suf,email='leitor@teste.local',email_verified=True)
        await pg.goto(W+'/login?voltarA=/perfil/definicoes',wait_until='networkidle'); await pg.get_by_role('button',name='Continuar com Google').click()
        await pg.wait_for_url('**/perfil/definicoes'); ok('entrar com a conta Google associada', True)
        await pg.get_by_role('button',name='Terminar sessão neste dispositivo').click(); await pg.wait_for_url('**/login')

        print('Renovação de sessão: concorrência e fim de sessão a meio')
        t0=await entrar_pg(pg,'leitor@teste.local')
        # access token inválido força a renovação; a resposta da renovação é atrasada 3 s
        await pg.evaluate("localStorage.setItem('biblia_access_token','eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4Iiwic2lkIjoieCJ9.x')")
        async def atrasar(route):
            await asyncio.sleep(3); await route.continue_()
        await pg.route('**/auth/refresh',atrasar)
        await pg.goto(W+'/perfil/definicoes'); await pg.wait_for_timeout(1200)  # pedido -> 401 -> renovação pendente
        await pg.evaluate("import('/_next/static/chunks/app/layout.js').catch(()=>null)")
        # Sair enquanto a renovação está pendente (usa o cabeçalho)
        await pg.get_by_role('button',name='Sair').click()
        await pg.wait_for_timeout(4500)
        await pg.unroute('**/auth/refresh')
        t=await tokens(pg); ok('resposta tardia da renovação não repõe a sessão no navegador', t==[None,None], str(t))
        ok('a sessão no servidor ficou revogada', api('POST','/auth/refresh',{'refreshToken':t0['refreshToken']}).get('_status')==401)
        await pg.goto(W+'/'); await pg.wait_for_timeout(800); ok('cabeçalho mostra «Entrar» depois de sair', await pg.locator('header.cabecalho-site').get_by_role('link',name='Entrar',exact=True).count()==1)

        t1=await entrar_pg(pg,'leitor@teste.local')
        p2=await c.new_page(); await p2.goto(W+'/login')
        expirado="eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4Iiwic2lkIjoieCJ9.x"
        await pg.evaluate(f"localStorage.setItem('biblia_access_token','{expirado}')")
        await asyncio.gather(pg.goto(W+'/perfil/definicoes'), p2.goto(W+'/perfil/definicoes')); await pg.wait_for_timeout(2500)
        ok('dois separadores renovam ao mesmo tempo sem perder a sessão', await pg.get_by_text('Este dispositivo',exact=True).count()==1 and await p2.get_by_text('Este dispositivo',exact=True).count()==1)
        t=await tokens(pg); ok('sessão continua válida no servidor após renovação simultânea', api('GET','/auth/sessoes',t=t[0]) and isinstance(api('GET','/auth/sessoes',t=t[0]),list))
        await p2.close()

        print('Áreas autenticadas')
        for path,txt in [('/perfil','O Meu Perfil'),('/perfil/definicoes','Sessões activas')]:
            await pg.goto(W+path,wait_until='networkidle'); await pg.wait_for_timeout(600); ok(f'{path} com sessão', await pg.get_by_text(txt).count()>0)
        ca=await b.new_context(**desk); pa=await ca.new_page(); await entrar_pg(pa,'admin@teste.local')
        await pa.goto(W+'/admin/biblioteca',wait_until='networkidle'); await pa.wait_for_timeout(800)
        ok('/admin/biblioteca com administrador', await pa.get_by_text('Propostas de alteração').count()>0)

        print('Propostas no painel')
        adm=login('admin@teste.local')['accessToken']
        cols=api('GET','/biblioteca/admin/colecoes',t=adm)['colecoes']
        est=[s for c0 in cols for s in c0['studies'] if s['slug']=='demo-apocalipse'][0]
        arv=api('GET',f"/biblioteca/admin/estudos/{est['id']}",t=adm)
        leit=arv['units'][0]['readings'][0]; titulo0=leit['title']
        ce=await b.new_context(**desk); pe=await ce.new_page(); await entrar_pg(pe,'editor@teste.local')
        await pe.goto(W+f"/admin/biblioteca/leituras/{leit['id']}",wait_until='networkidle'); await pe.wait_for_timeout(1000)
        ok('editor vê o aviso de conteúdo publicado', await pe.get_by_text('As alterações que guardar ficam numa').count()==1)
        await pe.locator('input').nth(1).fill(titulo0+' (revisto)')
        await pe.get_by_role('button',name='Guardar proposta').click(); await pe.wait_for_timeout(1200)
        ok('editor guarda proposta pelo painel', await pe.get_by_text('Proposta guardada').count()==1)
        pub=api('GET',f"/biblioteca/estudos/demo-apocalipse/unidades/{arv['units'][0]['slug']}/leituras/{leit['slug']}")
        ok('público continua a ver a versão aprovada', pub['leitura']['title']==titulo0)
        await pe.reload(wait_until='networkidle'); await pe.wait_for_timeout(1000)
        ok('ao reabrir, o formulário mostra a proposta pendente do editor', await pe.locator('input').nth(1).input_value()==titulo0+' (revisto)')
        await pe.screenshot(path=S+'admin_leitura_proposta.png',full_page=True)
        await pe.goto(W+'/admin/biblioteca/propostas',wait_until='networkidle'); await pe.wait_for_timeout(800)
        ok('editor não vê botões de aprovar', await pe.get_by_role('button',name='Aprovar').count()==0)
        cm2=await b.new_context(**desk); pmod=await cm2.new_page(); await entrar_pg(pmod,'moderador@teste.local')
        await pmod.goto(W+'/admin/biblioteca/propostas',wait_until='networkidle'); await pmod.wait_for_timeout(1000)
        card=pmod.locator('li',has_text=titulo0).first
        await card.get_by_role('button',name='Ver diferenças').click(); await pmod.wait_for_timeout(800)
        await pmod.screenshot(path=S+'admin_propostas_diff.png',full_page=True)
        await card.get_by_role('button',name='Aprovar').click(); await pmod.wait_for_timeout(1200)
        pub=api('GET',f"/biblioteca/estudos/demo-apocalipse/unidades/{arv['units'][0]['slug']}/leituras/{leit['slug']}")
        ok('moderador aprova pelo painel e o público vê a nova versão', pub['leitura']['title']==titulo0+' (revisto)')
        # rejeição com motivo
        await pe.goto(W+f"/admin/biblioteca/leituras/{leit['id']}",wait_until='networkidle'); await pe.wait_for_timeout(800)
        await pe.locator('input').nth(1).fill('Título a rejeitar'); await pe.get_by_role('button',name='Guardar proposta').click(); await pe.wait_for_timeout(1000)
        await pmod.reload(wait_until='networkidle'); await pmod.wait_for_timeout(800)
        card=pmod.locator('li',has_text=titulo0+' (revisto)').first
        await card.get_by_role('button',name='Rejeitar').click(); await card.locator('textarea').fill('Mantenha o título aprovado pela equipa.')
        await card.get_by_role('button',name='Confirmar rejeição').click(); await pmod.wait_for_timeout(1000)
        await pe.reload(wait_until='networkidle'); await pe.wait_for_timeout(1000)
        ok('editor vê a rejeição e o motivo no editor', await pe.get_by_text('Mantenha o título aprovado pela equipa.').count()==1)
        await pe.screenshot(path=S+'admin_leitura_rejeitada.png')
        # repor título original (proposta + aprovação) para não deixar a demo alterada
        r=api('PATCH',f"/biblioteca/admin/leituras/{leit['id']}",{'title':titulo0},t=adm); api('PATCH',f"/biblioteca/admin/propostas/{r['proposta']['id']}/aprovar",t=adm)

        print('Progresso: dois dispositivos, sair e voltar')
        d1=await b.new_context(**mob); q1=await d1.new_page(); await entrar_pg(q1,'leitor@teste.local')
        d2=await b.new_context(**desk); q2=await d2.new_page(); await entrar_pg(q2,'leitor@teste.local')
        L='/estudos/biblioteca/demo-es-2026-t4/licao-9/'
        await q1.goto(W+L+'segunda',wait_until='networkidle'); await q1.wait_for_timeout(800)
        await q2.goto(W+L+'terca',wait_until='networkidle'); await q2.wait_for_timeout(800)
        await asyncio.gather(q1.get_by_role('button',name='Marcar como lida').click(), q2.get_by_role('button',name='Marcar como lida').click()); await q1.wait_for_timeout(1200)
        await q1.goto(W+L+'terca',wait_until='networkidle'); await q1.wait_for_timeout(1500)
        ok('leitura marcada no outro dispositivo aparece como lida', await q1.get_by_role('button',name='Leitura concluída').count()==1)
        await q2.goto(W+L+'segunda',wait_until='networkidle'); await q2.wait_for_timeout(1500)
        ok('e vice-versa (marcações simultâneas não se perdem)', await q2.get_by_role('button',name='Leitura concluída').count()==1)
        await q1.goto(W+'/perfil'); await q1.get_by_role('button',name='Terminar sessão').click(); await q1.wait_for_url('**/login'); await q1.wait_for_timeout(500)
        loc=await q1.evaluate("localStorage.getItem('biblia_biblioteca_progresso')")
        ok('ao sair, o progresso da conta é retirado deste dispositivo', 'demo-es-2026-t4' not in (loc or ''))
        await entrar_pg(q1,'leitor@teste.local'); await q1.goto(W+'/estudos/biblioteca/demo-es-2026-t4',wait_until='networkidle'); await q1.wait_for_timeout(1500)
        h=await q1.get_by_role('link',name='Continuar a ler').get_attribute('href') if await q1.get_by_role('link',name='Continuar a ler').count() else None
        ok('voltar a entrar recupera «Continuar a ler» da conta', h and h.endswith('licao-9/segunda'), str(h))
        await q1.goto(W+L+'terca',wait_until='networkidle'); await q1.wait_for_timeout(1500)
        ok('e o estado «lida»', await q1.get_by_role('button',name='Leitura concluída').count()==1)
        await q1.screenshot(path=S+'leitor_mob_lida.png')
        await b.close()
    f=[n for n,c in res if not c]
    print(f"\n{len(res)-len(f)} de {len(res)} verificações no navegador passaram."+(f" Falhas: {f}" if f else ''))
asyncio.run(main())
