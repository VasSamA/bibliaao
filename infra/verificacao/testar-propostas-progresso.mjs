#!/usr/bin/env node
/**
 * Testes da revisão de 2026-11-25:
 *  A) Alterações a conteúdo publicado passam por proposta e aprovação.
 *  B) Progresso de leitura com dois dispositivos em simultâneo.
 * Cria e apaga conteúdo temporário ("teste-p-..."). NÃO correr contra produção.
 *
 *   API_URL=http://localhost:4000/api/v1 \
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... MODERADOR_EMAIL=... MODERADOR_PASSWORD=... \
 *   EDITOR_EMAIL=... EDITOR_PASSWORD=... EDITOR2_EMAIL=... EDITOR2_PASSWORD=... \
 *   LEITOR_EMAIL=... LEITOR_PASSWORD=... \
 *   node infra/verificacao/testar-propostas-progresso.mjs
 */
import assert from 'node:assert/strict';

const API = process.env.API_URL ?? 'http://localhost:4000/api/v1';
if (/azurecontainerapps|biblia\.ao/.test(API)) {
  console.error('Recusado: parece um endereço de produção.');
  process.exit(1);
}
async function pedido(metodo, caminho, corpo, token) {
  const res = await fetch(`${API}${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const t = await res.text();
  return { status: res.status, dados: t ? JSON.parse(t) : null };
}
async function ok(...a) {
  const r = await pedido(...a);
  assert.ok(r.status < 300, `${a[0]} ${a[1]} -> ${r.status} ${JSON.stringify(r.dados?.message)}`);
  return r.dados;
}
const entrar = async (p) => (await ok('POST', '/auth/login', { email: process.env[`${p}_EMAIL`], password: process.env[`${p}_PASSWORD`] })).accessToken;
const [admin, moder, editor, editor2] = await Promise.all(['ADMIN', 'MODERADOR', 'EDITOR', 'EDITOR2'].map(entrar));
const sx = Date.now().toString(36);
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
const ids = {};
const pub = (c) => `/biblioteca/estudos/teste-p-${sx}${c}`;

try {
  // Estrutura publicada: colecção > estudo > unidades u1,u2 > leituras r1,r2 (em u1), r3 (em u2)
  ids.c = (await ok('POST', '/biblioteca/admin/colecoes', { slug: `teste-p-${sx}`, title: 'Colecção P' }, admin)).id;
  ids.e = (await ok('POST', '/biblioteca/admin/estudos', { collectionId: ids.c, slug: `teste-p-${sx}`, title: 'Estudo P' }, admin)).id;
  ids.u1 = (await ok('POST', '/biblioteca/admin/unidades', { studyId: ids.e, slug: 'u1', title: 'U1' }, admin)).id;
  ids.u2 = (await ok('POST', '/biblioteca/admin/unidades', { studyId: ids.e, slug: 'u2', title: 'U2' }, admin)).id;
  const bloco = (t) => [{ tipo: 'paragrafo', texto: t }];
  ids.r1 = (await ok('POST', '/biblioteca/admin/leituras', { unitId: ids.u1, slug: 'r1', title: 'R1', content: bloco('Texto aprovado') }, admin)).id;
  ids.r2 = (await ok('POST', '/biblioteca/admin/leituras', { unitId: ids.u1, slug: 'r2', title: 'R2', content: bloco('b') }, admin)).id;
  ids.r3 = (await ok('POST', '/biblioteca/admin/leituras', { unitId: ids.u2, slug: 'r3', title: 'R3', content: bloco('c') }, admin)).id;
  ids.r4 = (await ok('POST', '/biblioteca/admin/leituras', { unitId: ids.u2, slug: 'r4', title: 'R4', content: bloco('d') }, admin)).id;
  await ok('PATCH', `/biblioteca/admin/colecoes/${ids.c}/publicar`, { emCascata: true }, admin);
  // Estudo em rascunho, criado depois da publicação.
  ids.e2 = (await ok('POST', '/biblioteca/admin/estudos', { collectionId: ids.c, slug: `teste-p2-${sx}`, title: 'Estudo P2' }, admin)).id;
  const leituraPublica = () => ok('GET', `${pub('')}/unidades/u1/leituras/r1`);

  console.log('A) Propostas de alteração a conteúdo publicado');

  let p1;
  await teste('editor altera uma leitura publicada: fica proposta e o público continua a ver a versão anterior', async () => {
    const v = (await ok('GET', `/biblioteca/admin/leituras/${ids.r1}`, null, editor)).version;
    const r = await ok('PATCH', `/biblioteca/admin/leituras/${ids.r1}`, { version: v, title: 'R1 revisto', content: bloco('Texto novo') }, editor);
    assert.equal(r.resultado, 'proposta');
    p1 = r.proposta;
    assert.deepEqual(Object.keys(p1.changes).sort(), ['content', 'title']);
    const l = await leituraPublica();
    assert.equal(l.leitura.title, 'R1');
    assert.equal(l.leitura.content[0].texto, 'Texto aprovado');
  });

  await teste('o editor não consegue aprovar (nem a sua própria proposta) por pedido directo à API', async () => {
    assert.equal((await pedido('PATCH', `/biblioteca/admin/propostas/${p1.id}/aprovar`, null, editor)).status, 403);
    assert.equal((await pedido('PATCH', `/biblioteca/admin/propostas/${p1.id}/rejeitar`, {}, editor)).status, 403);
    assert.equal((await pedido('PATCH', `/biblioteca/admin/leituras/${ids.r1}/publicar`, {}, editor)).status, 403);
    assert.equal((await pedido('PATCH', `/biblioteca/admin/leituras/${ids.r1}`, { status: 'RASCUNHO' }, editor)).status, 400);
    assert.equal((await leituraPublica()).leitura.title, 'R1');
  });

  await teste('guardar de novo actualiza a mesma proposta do autor (não cria duplicados)', async () => {
    const r = await ok('PATCH', `/biblioteca/admin/leituras/${ids.r1}`, { title: 'R1 revisto 2', content: bloco('Texto novo') }, editor);
    assert.equal(r.proposta.id, p1.id);
    const minhas = await ok('GET', `/biblioteca/admin/propostas?minhas=1&conteudo=${ids.r1}&estado=PENDENTE`, null, editor);
    assert.equal(minhas.length, 1);
  });

  let p2;
  await teste('dois editores sobre a mesma versão: aprovar uma torna a outra desactualizada (sem sobreposição silenciosa)', async () => {
    p2 = (await ok('PATCH', `/biblioteca/admin/leituras/${ids.r1}`, { title: 'R1 versão do editor 2' }, editor2)).proposta;
    assert.notEqual(p2.id, p1.id);
    await ok('PATCH', `/biblioteca/admin/propostas/${p1.id}/aprovar`, null, moder);
    const l = await leituraPublica();
    assert.equal(l.leitura.title, 'R1 revisto 2', 'depois da aprovação o público vê a nova versão');
    assert.equal(l.leitura.content[0].texto, 'Texto novo');
    const d = await ok('GET', `/biblioteca/admin/propostas/${p2.id}`, null, editor2);
    assert.equal(d.status, 'DESACTUALIZADA');
    assert.ok(d.reason);
    assert.equal((await pedido('PATCH', `/biblioteca/admin/propostas/${p2.id}/aprovar`, null, moder)).status, 409);
    assert.equal((await leituraPublica()).leitura.title, 'R1 revisto 2');
  });

  await teste('guardar com uma versão antiga devolve 409 (conteúdo publicado e rascunho)', async () => {
    assert.equal((await pedido('PATCH', `/biblioteca/admin/leituras/${ids.r1}`, { version: 1, title: 'x' }, editor2)).status, 409);
    const rasc = (await ok('POST', '/biblioteca/admin/leituras', { unitId: ids.u2, slug: 'rasc', title: 'Rascunho' }, editor)).id;
    ids.rasc = rasc;
    const a = await ok('PATCH', `/biblioteca/admin/leituras/${rasc}`, { version: 1, title: 'Editor 1' }, editor);
    assert.equal(a.resultado, 'aplicada', 'rascunho aplica-se logo');
    assert.equal((await pedido('PATCH', `/biblioteca/admin/leituras/${rasc}`, { version: 1, title: 'Editor 2' }, editor2)).status, 409);
  });

  await teste('rejeição com motivo: o público mantém a versão; o editor vê estado e motivo', async () => {
    const p = (await ok('PATCH', `/biblioteca/admin/leituras/${ids.r2}`, { title: 'Título rejeitável' }, editor)).proposta;
    await ok('PATCH', `/biblioteca/admin/propostas/${p.id}/rejeitar`, { motivo: 'Falta a referência bíblica.' }, moder);
    assert.equal((await ok('GET', `${pub('')}/unidades/u1/leituras/r2`)).leitura.title, 'R2');
    const vista = (await ok('GET', `/biblioteca/admin/leituras/${ids.r2}`, null, editor)).propostas[0];
    assert.equal(vista.status, 'REJEITADA');
    assert.equal(vista.reason, 'Falta a referência bíblica.');
  });

  await teste('o autor pode retirar a sua proposta; outro editor não', async () => {
    const p = (await ok('PATCH', `/biblioteca/admin/leituras/${ids.r2}`, { title: 'Para retirar' }, editor)).proposta;
    assert.equal((await pedido('PATCH', `/biblioteca/admin/propostas/${p.id}/retirar`, null, editor2)).status, 409);
    assert.equal((await ok('PATCH', `/biblioteca/admin/propostas/${p.id}/retirar`, null, editor)).status, 'RETIRADA');
  });

  await teste('as mesmas regras na colecção, no estudo e na unidade', async () => {
    for (const [tipo, id, caminhoPublico, campo] of [
      ['colecoes', ids.c, '/biblioteca', (d) => JSON.stringify(d).includes('Colecção P renomeada')],
      ['estudos', ids.e, pub(''), (d) => d.title === 'Estudo P renomeado'],
      ['unidades', ids.u1, `${pub('')}/unidades/u1`, (d) => d.unidade.title === 'U1 renomeada'],
    ]) {
      const novo = { colecoes: 'Colecção P renomeada', estudos: 'Estudo P renomeado', unidades: 'U1 renomeada' }[tipo];
      const r = await ok('PATCH', `/biblioteca/admin/${tipo}/${id}`, { title: novo }, editor);
      assert.equal(r.resultado, 'proposta', tipo);
      assert.equal(campo(await ok('GET', caminhoPublico)), false, `${tipo}: invisível antes`);
      await ok('PATCH', `/biblioteca/admin/propostas/${r.proposta.id}/aprovar`, null, moder);
      assert.equal(campo(await ok('GET', caminhoPublico)), true, `${tipo}: visível depois`);
    }
  });

  await teste('mudar uma leitura publicada para outra unidade (associação) também precisa de aprovação', async () => {
    const r = await ok('PATCH', `/biblioteca/admin/leituras/${ids.r3}`, { unitId: ids.u1 }, editor);
    assert.equal(r.resultado, 'proposta');
    assert.equal((await pedido('GET', `${pub('')}/unidades/u2/leituras/r3`)).status, 200, 'continua no sítio');
    await ok('PATCH', `/biblioteca/admin/propostas/${r.proposta.id}/aprovar`, null, moder);
    assert.equal((await pedido('GET', `${pub('')}/unidades/u2/leituras/r3`)).status, 404);
    assert.equal((await pedido('GET', `${pub('')}/unidades/u1/leituras/r3`)).status, 200);
  });

  await teste('mover um estudo publicado de colecção e mudar a ordem de irmãos publicados: proposta', async () => {
    const r = await ok('PUT', '/biblioteca/admin/leituras/ordem', { ids: [ids.r3, ids.r2, ids.r1] }, editor);
    assert.equal(r.resultado, 'proposta');
    const antes = (await ok('GET', `${pub('')}/unidades/u1`)).leituras.map((l) => l.slug);
    assert.notDeepEqual(antes, ['r3', 'r2', 'r1'], 'ordem pública inalterada antes da aprovação');
    await ok('PATCH', `/biblioteca/admin/propostas/${r.proposta.id}/aprovar`, null, moder);
    assert.deepEqual((await ok('GET', `${pub('')}/unidades/u1`)).leituras.map((l) => l.slug), ['r3', 'r2', 'r1']);
    // ordem desactualizada: alguém mudou a ordem entretanto
    const a = await ok('PUT', '/biblioteca/admin/leituras/ordem', { ids: [ids.r1, ids.r2, ids.r3] }, editor);
    const b = await ok('PUT', '/biblioteca/admin/leituras/ordem', { ids: [ids.r2, ids.r3, ids.r1] }, editor2);
    await ok('PATCH', `/biblioteca/admin/propostas/${b.proposta.id}/aprovar`, null, moder);
    assert.equal((await pedido('PATCH', `/biblioteca/admin/propostas/${a.proposta.id}/aprovar`, null, moder)).status, 409);
  });

  await teste('regra explícita: moderador e administrador também propõem, mas podem aprovar de imediato (fica registado)', async () => {
    const r = await ok('PATCH', `/biblioteca/admin/unidades/${ids.u2}`, { summary: 'Resumo do moderador' }, moder);
    assert.equal(r.resultado, 'proposta');
    await ok('PATCH', `/biblioteca/admin/propostas/${r.proposta.id}/aprovar`, null, moder);
    assert.equal((await ok('GET', `${pub('')}/unidades/u2`)).unidade.summary, 'Resumo do moderador');
  });

  await teste('edições a conteúdo não publicado continuam directas (sem proposta)', async () => {
    const r = await ok('PATCH', `/biblioteca/admin/estudos/${ids.e2}`, { title: 'Estudo P2 editado' }, editor);
    assert.equal(r.resultado, 'aplicada');
  });

  await teste('propostas e decisões ficam na auditoria', async () => {
    let a = '';
    for (let pg = 1; pg <= 10; pg++) a += JSON.stringify(await ok('GET', `/auditoria?page=${pg}`, null, admin));
    for (const x of ['biblioteca.proposta.guardar', 'biblioteca.proposta.aprovar', 'biblioteca.proposta.rejeitar', 'biblioteca.proposta.retirar', 'biblioteca.proposta.desactualizada', '"autoAprovacao":true']) {
      assert.ok(a.includes(x), `falta ${x}`);
    }
  });

  console.log('B) Progresso com dois dispositivos');
  const email = process.env.LEITOR_EMAIL;
  const dev1 = await ok('POST', '/auth/login', { email, password: process.env.LEITOR_PASSWORD });
  const dev2 = await ok('POST', '/auth/login', { email, password: process.env.LEITOR_PASSWORD });
  const prog = (t) => ok('GET', `/biblioteca/estudos/teste-p-${sx}/progresso`, null, t);
  const marca = (t, readingId, concluida, alteradoEm) => ok('PUT', '/biblioteca/progresso', { readingId, concluida, alteradoEm, apenasMarca: true }, t);
  const lidas = (p) => new Set(p.marcas.filter((m) => m.completed).map((m) => m.readingId));

  await teste('dois dispositivos marcam leituras diferentes ao mesmo tempo: ambas ficam concluídas', async () => {
    await Promise.all([marca(dev1.accessToken, ids.r1, true), marca(dev2.accessToken, ids.r2, true)]);
    const p = await prog(dev1.accessToken);
    assert.ok(lidas(p).has(ids.r1) && lidas(p).has(ids.r2));
  });

  await teste('20 marcações simultâneas alternando dispositivos: nenhuma se perde', async () => {
    const r = [ids.r1, ids.r2, ids.r3];
    await Promise.all(Array.from({ length: 20 }, (_, i) => marca(i % 2 ? dev1.accessToken : dev2.accessToken, r[i % 3], true)));
    assert.equal(lidas(await prog(dev2.accessToken)).size, 3);
  });

  await teste('um dispositivo marca uma leitura enquanto o outro desmarca outra: as duas alterações ficam', async () => {
    await Promise.all([marca(dev1.accessToken, ids.r3, false), marca(dev2.accessToken, ids.r1, true)]);
    const l = lidas(await prog(dev1.accessToken));
    assert.ok(!l.has(ids.r3) && l.has(ids.r1) && l.has(ids.r2));
  });

  await teste('mesma leitura em simultâneo: ganha a alteração mais recente, mesmo que chegue primeiro', async () => {
    const t0 = Date.now() - 10_000;
    // A mais recente (desmarcar, t0+5s) chega antes; a mais antiga (marcar, t0) chega depois e é ignorada.
    await marca(dev2.accessToken, ids.r4, false, new Date(t0 + 5000).toISOString());
    await marca(dev1.accessToken, ids.r4, true, new Date(t0).toISOString());
    assert.ok(!lidas(await prog(dev1.accessToken)).has(ids.r4));
    // Em simultâneo real, com horas iguais: "lida" ganha (regra de empate).
    const t1 = new Date(t0 + 6000).toISOString();
    await Promise.all([marca(dev1.accessToken, ids.r4, false, t1), marca(dev2.accessToken, ids.r4, true, t1)]);
    assert.ok(lidas(await prog(dev2.accessToken)).has(ids.r4));
  });

  await teste('relógio adiantado num dispositivo não ganha a alterações futuras', async () => {
    await marca(dev1.accessToken, ids.r3, true, new Date(Date.now() + 86_400_000).toISOString());
    await new Promise((r) => setTimeout(r, 30));
    await marca(dev2.accessToken, ids.r3, false);
    assert.ok(!lidas(await prog(dev1.accessToken)).has(ids.r3));
  });

  await teste('«Continuar a ler»: um pedido atrasado não substitui uma leitura aberta depois', async () => {
    const agora = Date.now();
    await ok('PUT', '/biblioteca/progresso', { readingId: ids.r2, abertaEm: new Date(agora - 1000).toISOString() }, dev1.accessToken);
    await ok('PUT', '/biblioteca/progresso', { readingId: ids.r1, abertaEm: new Date(agora - 60_000).toISOString() }, dev2.accessToken);
    assert.equal((await prog(dev2.accessToken)).leitura.slug, 'r2');
    // apenasMarca não mexe na última leitura aberta
    await marca(dev2.accessToken, ids.r1, true);
    assert.equal((await prog(dev1.accessToken)).leitura.slug, 'r2');
  });

  await teste('o progresso continua disponível depois de terminar e voltar a iniciar sessão', async () => {
    const antes = await prog(dev1.accessToken);
    await ok('POST', '/auth/logout', { refreshToken: dev1.refreshToken });
    await ok('POST', '/auth/logout', { refreshToken: dev2.refreshToken });
    const novo = await ok('POST', '/auth/login', { email, password: process.env.LEITOR_PASSWORD });
    const depois = await prog(novo.accessToken);
    assert.equal(depois.leitura.slug, antes.leitura.slug);
    assert.deepEqual([...lidas(depois)].sort(), [...lidas(antes)].sort());
    await ok('POST', '/auth/logout', { refreshToken: novo.refreshToken });
  });
} finally {
  const apagar = (t, id) => id && pedido('DELETE', `/biblioteca/admin/${t}/${id}`, null, admin);
  for (const k of ['r1', 'r2', 'r3', 'r4', 'rasc']) await apagar('leituras', ids[k]);
  for (const k of ['u1', 'u2']) await apagar('unidades', ids[k]);
  for (const k of ['e', 'e2']) await apagar('estudos', ids[k]);
  await apagar('colecoes', ids.c);
}
console.log(`\n${n} verificações passaram${falhas.length ? `, ${falhas.length} falharam: ${falhas.join('; ')}` : '.'}`);
process.exit(falhas.length ? 1 : 0);
