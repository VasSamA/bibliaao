#!/usr/bin/env node
/**
 * Testes de sessões (renovação, revogação, concorrência) e de início de sessão
 * com Microsoft/Google contra um fornecedor OIDC SIMULADO. Corre contra uma API
 * local arrancada com as variáveis indicadas em docs/AUTENTICACAO.md (Testes).
 * NÃO correr contra produção.
 *
 *   API_URL=http://localhost:4000/api/v1 ADMIN_EMAIL=... ADMIN_PASSWORD=... \
 *   node infra/verificacao/testar-sessoes-sso.mjs
 */
import assert from 'node:assert/strict';
import { iniciarSimulador, TENANT_MSA } from './oidc-simulado.mjs';

const API = process.env.API_URL ?? 'http://localhost:4000/api/v1';
if (/azurecontainerapps|biblia\.ao/.test(API)) {
  console.error('Recusado: parece um endereço de produção.');
  process.exit(1);
}
const GRACA_S = Number(process.env.AUTH_REFRESH_GRACE_SECONDS ?? 2);
const sim = await iniciarSimulador(Number(process.env.PORTA_OIDC ?? 5555));
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const sufixo = Date.now().toString(36);

async function pedido(metodo, caminho, corpo, token) {
  const res = await fetch(`${API}${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const t = await res.text();
  let dados = null;
  try {
    dados = t ? JSON.parse(t) : null;
  } catch {
    dados = t;
  }
  return { status: res.status, dados };
}
async function ok(...a) {
  const r = await pedido(...a);
  assert.ok(r.status < 300, `${a[0]} ${a[1]} -> ${r.status} ${JSON.stringify(r.dados?.message ?? r.dados)}`);
  return r.dados;
}
const perfil = (t) => pedido('GET', '/utilizadores/perfil', null, t);
const registar = (nome) =>
  ok('POST', '/auth/registo', { name: `Teste ${nome}`, email: `${nome}-${sufixo}@teste.local`, password: 'SenhaTeste123' }).then((t) => ({
    ...t,
    email: `${nome}-${sufixo}@teste.local`,
  }));
const entrar = (email, password = 'SenhaTeste123') => ok('POST', '/auth/login', { email, password });

let n = 0;
const falhas = [];
async function teste(nome, fn) {
  try {
    await fn();
    n++;
    console.log(`  ok  ${nome}`);
  } catch (e) {
    falhas.push(nome);
    console.log(`FALHA ${nome}\n      ${e.message}`);
  }
}

/** Percorre o fluxo externo como o navegador: iniciar -> fornecedor -> retorno da API -> site. */
async function fluxoExterno(fornecedor, identidade, { voltarA, tokenAssociar } = {}) {
  await fetch(`${sim.host}/_proximo`, { method: 'POST', body: JSON.stringify({ fornecedor, ...identidade }) });
  const ini = tokenAssociar
    ? await ok('POST', `/auth/externo/${fornecedor}/associar`, { voltarA }, tokenAssociar)
    : await ok('POST', `/auth/externo/${fornecedor}/iniciar`, { voltarA });
  const r1 = await fetch(ini.url, { redirect: 'manual' });
  const retorno = r1.headers.get('location');
  const r2 = await fetch(retorno, { redirect: 'manual' });
  assert.equal(r2.status, 302);
  const site = new URL(r2.headers.get('location'));
  return { site, retorno, iniUrl: new URL(ini.url) };
}
async function trocar(site) {
  const codigo = site.searchParams.get('codigo');
  assert.ok(codigo, `esperava ?codigo, veio ${site}`);
  return ok('POST', '/auth/externo/trocar', { codigo });
}

const admin = await entrar(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);

try {
  console.log('Sessões');

  await teste('entrar cria sessão; access token funciona nas áreas autenticadas', async () => {
    const u = await registar('a');
    assert.equal((await perfil(u.accessToken)).status, 200);
    assert.equal((await pedido('GET', '/planos-leitura/meu-progresso', null, u.accessToken)).status, 200);
    assert.equal((await pedido('GET', '/biblioteca/progresso', null, u.accessToken)).status, 200);
    assert.equal((await pedido('GET', '/biblioteca/admin/colecoes', null, u.accessToken)).status, 403, 'perfil sem privilégios');
    assert.equal((await pedido('GET', '/biblioteca/admin/colecoes', null, admin.accessToken)).status, 200);
    const s = await ok('GET', '/auth/sessoes', null, u.accessToken);
    assert.equal(s.length, 1);
    assert.equal(s[0].actual, true);
  });

  await teste('renovação roda o refresh token; o antigo não volta a dar refresh token', async () => {
    const u = await registar('b');
    const r = await ok('POST', '/auth/refresh', { refreshToken: u.refreshToken });
    assert.ok(r.refreshToken && r.refreshToken !== u.refreshToken);
    assert.equal((await perfil(r.accessToken)).status, 200);
    // Dentro da margem: pedido simultâneo de outro separador recebe só access token.
    const r2 = await ok('POST', '/auth/refresh', { refreshToken: u.refreshToken });
    assert.equal(r2.refreshToken, null);
    assert.equal((await perfil(r2.accessToken)).status, 200);
  });

  await teste('10 renovações simultâneas com o mesmo token: uma roda, as outras não falham, a sessão continua', async () => {
    const u = await registar('c');
    const rs = await Promise.all(Array.from({ length: 10 }, () => pedido('POST', '/auth/refresh', { refreshToken: u.refreshToken })));
    assert.ok(rs.every((r) => r.status === 200), JSON.stringify(rs.map((r) => r.status)));
    const novos = rs.filter((r) => r.dados.refreshToken);
    assert.equal(novos.length, 1, 'exactamente um refresh token novo');
    assert.equal((await perfil(rs[3].dados.accessToken)).status, 200);
    assert.equal((await ok('POST', '/auth/refresh', { refreshToken: novos[0].dados.refreshToken })).refreshToken.length > 10, true);
  });

  await teste(`reutilizar um refresh token gasto (depois de ${GRACA_S}s) revoga a sessão inteira`, async () => {
    const u = await registar('d');
    const r = await ok('POST', '/auth/refresh', { refreshToken: u.refreshToken });
    await espera(GRACA_S * 1000 + 800);
    assert.equal((await pedido('POST', '/auth/refresh', { refreshToken: u.refreshToken })).status, 401, 'reutilização recusada');
    assert.equal((await pedido('POST', '/auth/refresh', { refreshToken: r.refreshToken })).status, 401, 'o token legítimo também morre');
    assert.equal((await perfil(r.accessToken)).status, 401, 'access token já emitido deixa de valer');
  });

  await teste('terminar sessão: access e refresh deixam de valer logo; repetir é inofensivo', async () => {
    const u = await registar('e');
    await ok('POST', '/auth/logout', { refreshToken: u.refreshToken }, u.accessToken);
    assert.equal((await perfil(u.accessToken)).status, 401);
    assert.equal((await pedido('POST', '/auth/refresh', { refreshToken: u.refreshToken })).status, 401);
    assert.equal((await pedido('POST', '/auth/logout', { refreshToken: u.refreshToken })).status, 200);
  });

  await teste('terminar sessão enquanto uma renovação está em curso: a renovação não a ressuscita', async () => {
    const u = await registar('f');
    // Renovação feita "antes" (resposta ainda por chegar ao navegador) e logout com o token antigo.
    const emCurso = pedido('POST', '/auth/refresh', { refreshToken: u.refreshToken });
    await ok('POST', '/auth/logout', { refreshToken: u.refreshToken });
    const r = await emCurso;
    if (r.status === 200) {
      assert.equal((await perfil(r.dados.accessToken)).status, 401, 'access token da resposta tardia é inválido');
      if (r.dados.refreshToken) assert.equal((await pedido('POST', '/auth/refresh', { refreshToken: r.dados.refreshToken })).status, 401);
    }
  });

  await teste('dispositivo perdido: terminar uma sessão concreta não afecta as outras', async () => {
    const u = await registar('g');
    const outro = await entrar(u.email);
    const sessoes = await ok('GET', '/auth/sessoes', null, u.accessToken);
    assert.equal(sessoes.length, 2);
    const perdida = sessoes.find((s) => !s.actual);
    await ok('DELETE', `/auth/sessoes/${perdida.id}`, null, u.accessToken);
    assert.equal((await perfil(outro.accessToken)).status, 401);
    assert.equal((await pedido('POST', '/auth/refresh', { refreshToken: outro.refreshToken })).status, 401);
    assert.equal((await perfil(u.accessToken)).status, 200);
    const alheio = await registar('h');
    assert.equal((await pedido('DELETE', `/auth/sessoes/${(await ok('GET', '/auth/sessoes', null, alheio.accessToken))[0].id}`, null, u.accessToken)).status, 404, 'não termina sessões de outra conta');
  });

  await teste('terminar todas as outras sessões mantém a actual; com incluirEsta termina também a actual', async () => {
    const u = await registar('i');
    const s2 = await entrar(u.email);
    const s3 = await entrar(u.email);
    const r = await ok('POST', '/auth/sessoes/terminar-todas', {}, u.accessToken);
    assert.equal(r.terminadas, 2);
    assert.equal((await perfil(s2.accessToken)).status, 401);
    assert.equal((await perfil(s3.accessToken)).status, 401);
    assert.equal((await perfil(u.accessToken)).status, 200);
    await ok('POST', '/auth/sessoes/terminar-todas', { incluirEsta: true }, u.accessToken);
    assert.equal((await perfil(u.accessToken)).status, 401);
  });

  await teste('conta desactivada: sessões revogadas, login e renovação recusados; reactivar exige novo login', async () => {
    const u = await registar('j');
    const me = await ok('GET', '/utilizadores/perfil', null, u.accessToken);
    const r = await ok('PATCH', `/utilizadores/${me.id}/desativar`, null, admin.accessToken);
    assert.equal(r.sessoesTerminadas, 1);
    assert.equal(r.passwordHash, undefined, 'não devolve o hash da senha');
    assert.equal((await perfil(u.accessToken)).status, 401);
    assert.equal((await pedido('POST', '/auth/refresh', { refreshToken: u.refreshToken })).status, 401);
    assert.equal((await pedido('POST', '/auth/login', { email: u.email, password: 'SenhaTeste123' })).status, 401);
    await ok('PATCH', `/utilizadores/${me.id}/reativar`, null, admin.accessToken);
    assert.equal((await perfil(u.accessToken)).status, 401, 'sessões antigas continuam revogadas');
    assert.equal((await perfil((await entrar(u.email)).accessToken)).status, 200);
  });

  await teste('administrador termina todas as sessões de um utilizador; um utilizador comum não pode', async () => {
    const u = await registar('k');
    const me = await ok('GET', '/utilizadores/perfil', null, u.accessToken);
    assert.equal((await pedido('POST', `/utilizadores/${me.id}/terminar-sessoes`, null, u.accessToken)).status, 403);
    await ok('POST', `/utilizadores/${me.id}/terminar-sessoes`, null, admin.accessToken);
    assert.equal((await perfil(u.accessToken)).status, 401);
  });

  await teste('alterar a palavra-passe termina as sessões dos outros dispositivos', async () => {
    const u = await registar('l');
    const outro = await entrar(u.email);
    const r = await ok('PATCH', '/utilizadores/perfil/senha', { currentPassword: 'SenhaTeste123', newPassword: 'OutraSenha456' }, u.accessToken);
    assert.equal(r.sessoesTerminadas, 1);
    assert.equal((await perfil(outro.accessToken)).status, 401);
    assert.equal((await perfil(u.accessToken)).status, 200);
  });

  await teste('tokens antigos (sem sessão) e tokens forjados são recusados', async () => {
    assert.equal((await pedido('POST', '/auth/refresh', { refreshToken: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.x' })).status, 401);
    assert.equal((await perfil('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.x')).status, 401);
    if (process.env.JWT_ACCESS_SECRET) {
      const { SignJWT } = await import('jose');
      const u = await registar('m');
      const me = await ok('GET', '/utilizadores/perfil', null, u.accessToken);
      const legado = await new SignJWT({ sub: me.id, role: 'ADMINISTRADOR' })
        .setProtectedHeader({ alg: 'HS256' })
        .setExpirationTime('10m')
        .sign(new TextEncoder().encode(process.env.JWT_ACCESS_SECRET));
      assert.equal((await perfil(legado)).status, 401, 'token do formato antigo (sem sid) recusado');
    }
  });

  console.log('Microsoft e Google (fornecedor simulado)');

  const forn = await ok('GET', '/auth/externo/fornecedores');
  await teste('ambos os fornecedores aparecem como activos', async () => {
    assert.deepEqual(forn.map((f) => [f.id, f.activo]), [['microsoft', true], ['google', true]]);
  });

  let msUser;
  await teste('1.º acesso com Microsoft (conta pessoal): cria conta sem privilégios e regressa à página pedida', async () => {
    const { site, iniUrl } = await fluxoExterno(
      'microsoft',
      { sub: `ms-${sufixo}`, email: `novo-ms-${sufixo}@outlook.test`, name: 'Pessoa Microsoft', tid: TENANT_MSA, roles: ['Admin'] },
      { voltarA: '/estudos/biblioteca' },
    );
    assert.equal(iniUrl.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(iniUrl.searchParams.get('nonce') && iniUrl.searchParams.get('state'));
    assert.equal(site.pathname, '/login/externo');
    const t = await trocar(site);
    assert.equal(t.voltarA, '/estudos/biblioteca');
    msUser = await ok('GET', '/utilizadores/perfil', null, t.accessToken);
    assert.equal(msUser.role, 'UTILIZADOR_REGISTADO', 'nunca herda papéis do fornecedor');
    assert.equal(msUser.hasPassword, false);
    const s = await ok('GET', '/auth/sessoes', null, t.accessToken);
    assert.equal(s[0].provider, 'microsoft');
  });

  await teste('2.º acesso com a mesma conta Microsoft entra na mesma conta Biblia.ao', async () => {
    const { site } = await fluxoExterno('microsoft', { sub: `ms-${sufixo}`, email: `novo-ms-${sufixo}@outlook.test`, tid: TENANT_MSA });
    const t = await trocar(site);
    assert.equal((await ok('GET', '/utilizadores/perfil', null, t.accessToken)).id, msUser.id);
  });

  await teste('conta criada por Microsoft não entra por palavra-passe nem a pode remover como único método', async () => {
    const { site } = await fluxoExterno('microsoft', { sub: `ms-${sufixo}`, tid: TENANT_MSA, email: `novo-ms-${sufixo}@outlook.test` });
    const t = await trocar(site);
    assert.equal((await pedido('POST', '/auth/login', { email: `novo-ms-${sufixo}@outlook.test`, password: 'qualquer-coisa' })).status, 401);
    assert.equal((await pedido('DELETE', '/auth/externo/microsoft', null, t.accessToken)).status, 400);
  });

  await teste('o código de troca é de uso único', async () => {
    const { site } = await fluxoExterno('microsoft', { sub: `ms-${sufixo}`, tid: TENANT_MSA, email: `novo-ms-${sufixo}@outlook.test` });
    await trocar(site);
    assert.equal((await pedido('POST', '/auth/externo/trocar', { codigo: site.searchParams.get('codigo') })).status, 400);
  });

  await teste('o state é de uso único (repetir o retorno do fornecedor é recusado)', async () => {
    const { retorno } = await fluxoExterno('microsoft', { sub: `ms-${sufixo}`, tid: TENANT_MSA, email: `novo-ms-${sufixo}@outlook.test` });
    const r = await fetch(retorno, { redirect: 'manual' });
    assert.equal(new URL(r.headers.get('location')).searchParams.get('erro'), 'estado-invalido');
  });

  await teste('e-mail igual a uma conta existente NÃO associa automaticamente', async () => {
    const u = await registar('existente');
    const { site } = await fluxoExterno('google', { sub: `g-col-${sufixo}`, email: u.email, email_verified: true });
    assert.equal(site.pathname, '/login');
    assert.equal(site.searchParams.get('erro'), 'conta-existente');
    assert.equal(site.searchParams.get('codigo'), null);
  });

  await teste('associar Google com sessão iniciada (prova de controlo das duas contas) e entrar com ela', async () => {
    const u = await registar('assoc');
    const { site } = await fluxoExterno('google', { sub: `g-assoc-${sufixo}`, email: u.email, email_verified: true }, { tokenAssociar: u.accessToken });
    assert.equal(site.pathname, '/perfil/definicoes');
    assert.equal(site.searchParams.get('associado'), 'google');
    const a = await ok('GET', '/auth/externo/associacoes', null, u.accessToken);
    assert.deepEqual(a.contas.map((c) => c.provider), ['google']);
    const { site: s2 } = await fluxoExterno('google', { sub: `g-assoc-${sufixo}`, email: u.email, email_verified: true });
    const t = await trocar(s2);
    assert.equal((await ok('GET', '/utilizadores/perfil', null, t.accessToken)).email, u.email);
    // Com palavra-passe, pode desassociar.
    await ok('DELETE', '/auth/externo/google', null, u.accessToken);
  });

  await teste('associar uma conta externa que já pertence a outro utilizador é recusado', async () => {
    const u = await registar('outro');
    const { site } = await fluxoExterno('microsoft', { sub: `ms-${sufixo}`, tid: TENANT_MSA, email: 'x@y.test' }, { tokenAssociar: u.accessToken });
    assert.equal(site.searchParams.get('erro'), 'ja-associada');
  });

  await teste('associar exige sessão iniciada', async () => {
    assert.equal((await pedido('POST', '/auth/externo/google/associar', {})).status, 401);
  });

  await teste('conta desactivada não entra por Microsoft/Google', async () => {
    await ok('PATCH', `/utilizadores/${msUser.id}/desativar`, null, admin.accessToken);
    const { site } = await fluxoExterno('microsoft', { sub: `ms-${sufixo}`, tid: TENANT_MSA, email: 'x@y.test' });
    assert.equal(site.searchParams.get('erro'), 'conta-desactivada');
    await ok('PATCH', `/utilizadores/${msUser.id}/reativar`, null, admin.accessToken);
  });

  await teste('cancelamento no fornecedor -> erro=cancelado; outro erro -> erro=falha', async () => {
    assert.equal((await fluxoExterno('google', { erro: 'access_denied' })).site.searchParams.get('erro'), 'cancelado');
    assert.equal((await fluxoExterno('microsoft', { erro: 'server_error' })).site.searchParams.get('erro'), 'falha');
  });

  await teste('id_token com nonce, audiência, emissor errados ou expirado é recusado', async () => {
    const base = { sub: `g-mau-${sufixo}`, email: `mau-${sufixo}@gmail.test`, email_verified: true };
    for (const mau of [{ nonceErrado: 'x' }, { audErrada: 'outra-app' }, { issErrado: 'https://falso.test' }, { expirado: true }]) {
      const { site } = await fluxoExterno('google', { ...base, ...mau });
      assert.equal(site.searchParams.get('erro'), 'falha', JSON.stringify(mau));
    }
  });

  await teste('Google sem e-mail verificado não cria conta (erro=sem-email)', async () => {
    const { site } = await fluxoExterno('google', { sub: `g-nv-${sufixo}`, email: `nv-${sufixo}@gmail.test`, email_verified: false });
    assert.equal(site.searchParams.get('erro'), 'sem-email');
  });

  if (process.env.MICROSOFT_ALLOWED_TENANTS) {
    await teste('tenant Entra ID fora da lista permitida é recusado', async () => {
      const { site } = await fluxoExterno('microsoft', { sub: `w-${sufixo}`, email: `w-${sufixo}@empresa.test`, tid: '22222222-2222-2222-2222-222222222222' });
      assert.equal(site.searchParams.get('erro'), 'tenant-nao-permitido');
    });
    await teste('conta profissional de um tenant permitido entra', async () => {
      const { site } = await fluxoExterno('microsoft', { sub: `w2-${sufixo}`, email: `w2-${sufixo}@empresa.test`, tid: '11111111-1111-1111-1111-111111111111' });
      await trocar(site);
    });
  }

  await teste('voltarA externo (redireccionamento aberto) é ignorado', async () => {
    const { site } = await fluxoExterno('microsoft', { sub: `ms-${sufixo}`, tid: TENANT_MSA, email: 'x@y.test' }, { voltarA: 'https://malicioso.test/roubar' });
    assert.equal((await trocar(site)).voltarA, '/perfil');
  });

  await teste('terminar sessão no Biblia.ao revoga só a sessão local criada pelo fornecedor', async () => {
    const { site } = await fluxoExterno('microsoft', { sub: `ms-${sufixo}`, tid: TENANT_MSA, email: 'x@y.test' });
    const t = await trocar(site);
    await ok('POST', '/auth/logout', { refreshToken: t.refreshToken });
    assert.equal((await perfil(t.accessToken)).status, 401);
  });

  await teste('decisões e eventos de sessão ficam na auditoria', async () => {
    let accoes = '';
    for (let pg = 1; pg <= 20; pg++) accoes += JSON.stringify(await ok('GET', `/auditoria?page=${pg}`, null, admin.accessToken));
    for (const x of ['auth.sessao.criar', 'auth.sessao.revogar.reutilizacao', 'auth.sessao.revogar.logout', 'auth.externo.registo', 'auth.externo.associar', 'auth.externo.erro.conta-existente']) {
      assert.ok(accoes.includes(x), `falta ${x}`);
    }
  });
} finally {
  await sim.fechar();
}
console.log(`\n${n} verificações passaram${falhas.length ? `, ${falhas.length} falharam: ${falhas.join('; ')}` : '.'}`);
process.exit(falhas.length ? 1 : 0);
