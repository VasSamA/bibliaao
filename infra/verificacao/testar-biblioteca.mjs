#!/usr/bin/env node
/**
 * Testes de ponta a ponta da Biblioteca de Estudos, contra uma API a correr.
 * Cria conteúdo temporário (endereços "teste-..."), verifica publicação,
 * visibilidade em cascata, navegação, progresso, permissões e validação, e
 * apaga tudo no fim. NÃO correr contra produção.
 *
 *   API_URL=http://localhost:4000/api/v1 \
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... \
 *   EDITOR_EMAIL=... EDITOR_PASSWORD=... \      (opcional: perfil EDITOR_CONTEUDO)
 *   LEITOR_EMAIL=... LEITOR_PASSWORD=... \      (opcional: perfil UTILIZADOR_REGISTADO)
 *   WEB_URL=http://localhost:3000 \            (opcional: verifica também as páginas do site)
 *   node infra/verificacao/testar-biblioteca.mjs
 */
import assert from 'node:assert/strict';

const API = process.env.API_URL ?? 'http://localhost:4000/api/v1';
const WEB = process.env.WEB_URL ?? null;
if (/azurecontainerapps|biblia\.ao/.test(API) && !process.env.PERMITIR_REMOTO) {
  console.error('Recusado: parece um endereço de produção. Defina PERMITIR_REMOTO=1 se tiver a certeza.');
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
const ok = async (...a) => {
  const r = await pedido(...a);
  assert.ok(r.status < 300, `${a[0]} ${a[1]} devolveu ${r.status}: ${JSON.stringify(r.dados?.message)}`);
  return r.dados;
};
async function entrar(email, senha) {
  if (!email) return null;
  return (await ok('POST', '/auth/login', { email, password: senha })).accessToken;
}

let passos = 0;
async function teste(nome, fn) {
  await fn();
  passos++;
  console.log(`  ok  ${nome}`);
}

const admin = await entrar(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
assert.ok(admin, 'Defina ADMIN_EMAIL e ADMIN_PASSWORD.');
const editor = await entrar(process.env.EDITOR_EMAIL, process.env.EDITOR_PASSWORD);
const leitor = await entrar(process.env.LEITOR_EMAIL, process.env.LEITOR_PASSWORD);
const sufixo = Date.now().toString(36);
const ids = {};

try {
  console.log('Biblioteca de Estudos - testes');

  await teste('criar colecção, estudo sem datas, 2 unidades e leituras (rascunho)', async () => {
    ids.c = (await ok('POST', '/biblioteca/admin/colecoes', { slug: `teste-${sufixo}`, title: 'Teste' }, admin)).id;
    ids.e = (await ok('POST', '/biblioteca/admin/estudos', { collectionId: ids.c, slug: `teste-${sufixo}`, title: 'Estudo teste', unitLabel: 'Capítulo' }, admin)).id;
    ids.u1 = (await ok('POST', '/biblioteca/admin/unidades', { studyId: ids.e, slug: 'u1', title: 'U1' }, admin)).id;
    ids.u2 = (await ok('POST', '/biblioteca/admin/unidades', { studyId: ids.e, slug: 'u2', title: 'U2' }, admin)).id;
    const bloco = [{ tipo: 'paragrafo', texto: 'Olá' }];
    ids.r1 = (await ok('POST', '/biblioteca/admin/leituras', { unitId: ids.u1, slug: 'a', title: 'A', content: bloco }, admin)).id;
    ids.r2 = (await ok('POST', '/biblioteca/admin/leituras', { unitId: ids.u1, slug: 'b', title: 'B', content: bloco }, admin)).id;
    ids.r3 = (await ok('POST', '/biblioteca/admin/leituras', { unitId: ids.u2, slug: 'c', title: 'C', content: bloco }, admin)).id;
  });

  const slug = `teste-${sufixo}`;
  await teste('rascunhos não são públicos (lista, estudo, unidade e leitura por endereço directo)', async () => {
    const lista = await ok('GET', '/biblioteca');
    assert.ok(!JSON.stringify(lista).includes(slug));
    assert.equal((await pedido('GET', `/biblioteca/estudos/${slug}`)).status, 404);
    assert.equal((await pedido('GET', `/biblioteca/estudos/${slug}/unidades/u1`)).status, 404);
    assert.equal((await pedido('GET', `/biblioteca/estudos/${slug}/unidades/u1/leituras/a`)).status, 404);
  });

  await teste('administração exige sessão e perfil', async () => {
    assert.equal((await pedido('GET', '/biblioteca/admin/colecoes')).status, 401);
    if (leitor) assert.equal((await pedido('GET', '/biblioteca/admin/colecoes', null, leitor)).status, 403);
  });

  if (editor) {
    await teste('editor cria e edita, mas não publica nem apaga', async () => {
      await ok('PATCH', `/biblioteca/admin/unidades/${ids.u1}`, { summary: 'editado' }, editor);
      assert.equal((await pedido('PATCH', `/biblioteca/admin/estudos/${ids.e}/publicar`, {}, editor)).status, 403);
      assert.equal((await pedido('DELETE', `/biblioteca/admin/leituras/${ids.r1}`, null, editor)).status, 403);
    });
  }

  await teste('publicar o estudo em cascata ainda não basta sem a colecção publicada', async () => {
    const r = await ok('PATCH', `/biblioteca/admin/estudos/${ids.e}/publicar`, { emCascata: true }, admin);
    assert.equal(r.descendentesPublicados, 5);
    assert.equal((await pedido('GET', `/biblioteca/estudos/${slug}`)).status, 404);
  });

  await teste('com a colecção publicada, o estudo aparece e a navegação segue a ordem', async () => {
    await ok('PATCH', `/biblioteca/admin/colecoes/${ids.c}/publicar`, {}, admin);
    const e = await ok('GET', `/biblioteca/estudos/${slug}`);
    assert.deepEqual(e.unidades.map((u) => u.slug), ['u1', 'u2']);
    assert.equal(e.startsOn, null);
    const b = await ok('GET', `/biblioteca/estudos/${slug}/unidades/u1/leituras/b`);
    assert.equal(b.anterior.slug, 'a');
    assert.equal(b.seguinte.slug, 'c');
    assert.equal(b.seguinte.mudaDeUnidade, true, 'passa para a primeira leitura da unidade seguinte');
    const c = await ok('GET', `/biblioteca/estudos/${slug}/unidades/u2/leituras/c`);
    assert.equal(c.seguinte, null, 'última leitura: sem leitura seguinte');
    assert.equal(c.posicao.indice, 1);
  });

  await teste('reordenar unidades publicadas fica em proposta; aprovada, muda a navegação', async () => {
    const r = await ok('PUT', '/biblioteca/admin/unidades/ordem', { ids: [ids.u2, ids.u1] }, admin);
    assert.equal(r.resultado, 'proposta');
    assert.deepEqual((await ok('GET', `/biblioteca/estudos/${slug}`)).unidades.map((u) => u.slug), ['u1', 'u2'], 'antes de aprovar');
    await ok('PATCH', `/biblioteca/admin/propostas/${r.proposta.id}/aprovar`, null, admin);
    const e = await ok('GET', `/biblioteca/estudos/${slug}`);
    assert.deepEqual(e.unidades.map((u) => u.slug), ['u2', 'u1']);
    const c = await ok('GET', `/biblioteca/estudos/${slug}/unidades/u2/leituras/c`);
    assert.equal(c.anterior, null);
    assert.equal(c.seguinte.slug, 'a');
    const misturado = await pedido('PUT', '/biblioteca/admin/leituras/ordem', { ids: [ids.r1, ids.r3] }, admin);
    assert.equal((await pedido('PUT', '/biblioteca/admin/leituras/ordem', { ids: [ids.r1] }, admin)).status, 400, 'tem de enviar todos os irmãos');
    assert.equal(misturado.status, 400, 'não se ordenam elementos de níveis diferentes');
  });

  await teste('despublicar uma unidade esconde-a e salta-a na navegação', async () => {
    await ok('PATCH', `/biblioteca/admin/unidades/${ids.u2}/despublicar`, {}, admin);
    assert.equal((await pedido('GET', `/biblioteca/estudos/${slug}/unidades/u2/leituras/c`)).status, 404);
    const a = await ok('GET', `/biblioteca/estudos/${slug}/unidades/u1/leituras/a`);
    assert.equal(a.anterior, null);
  });

  await teste('um conteúdo publicado não muda de estado por PATCH (só por despublicar)', async () => {
    const r = await pedido('PATCH', `/biblioteca/admin/leituras/${ids.r1}`, { status: 'RASCUNHO' }, admin);
    assert.equal(r.status, 400);
    const p = await pedido('POST', '/biblioteca/admin/leituras', { unitId: ids.u1, slug: 'x', title: 'X', status: 'PUBLICADO' }, admin);
    assert.equal(p.status, 400, 'PUBLICADO não é aceite na criação');
  });

  await teste('validação do conteúdo em blocos e dos endereços', async () => {
    const mau = await pedido('PATCH', `/biblioteca/admin/leituras/${ids.r1}`, { content: [{ tipo: 'html', texto: '<b>x</b>' }] }, admin);
    assert.equal(mau.status, 400);
    const img = await pedido('PATCH', `/biblioteca/admin/leituras/${ids.r1}`, { content: [{ tipo: 'imagem', url: 'javascript:alert(1)', alt: 'x' }] }, admin);
    assert.equal(img.status, 400);
    const semAlt = await pedido('PATCH', `/biblioteca/admin/leituras/${ids.r1}`, { content: [{ tipo: 'imagem', url: 'https://exemplo.ao/a.jpg' }] }, admin);
    assert.equal(semAlt.status, 400, 'imagem sem texto alternativo');
    const dup = await pedido('POST', '/biblioteca/admin/leituras', { unitId: ids.u1, slug: 'a', title: 'Dup' }, admin);
    assert.equal(dup.status, 409);
    const slugMau = await pedido('POST', '/biblioteca/admin/leituras', { unitId: ids.u1, slug: 'Com Espaços', title: 'X' }, admin);
    assert.equal(slugMau.status, 400);
    const extra = await pedido('PATCH', `/biblioteca/admin/leituras/${ids.r1}`, { campoInventado: 1 }, admin);
    assert.equal(extra.status, 400);
  });

  if (leitor) {
    await teste('progresso: guardar, continuar e marcar como concluída', async () => {
      assert.equal((await pedido('GET', '/biblioteca/progresso')).status, 401);
      await ok('PUT', '/biblioteca/progresso', { readingId: ids.r2, concluida: true }, leitor);
      const p = await ok('GET', `/biblioteca/estudos/${slug}/progresso`, null, leitor);
      assert.equal(p.leitura.slug, 'b');
      assert.equal(p.leitura.unidade.slug, 'u1');
      assert.ok(p.completedReadingIds.includes(ids.r2));
      const escondida = await pedido('PUT', '/biblioteca/progresso', { readingId: ids.r3 }, leitor);
      assert.equal(escondida.status, 400, 'não guarda progresso numa leitura não publicada');
    });
  }


  // ---------- Acesso directo com níveis em rascunho (ponto 4) ----------
  await teste('leitura publicada fica inacessível se a colecção, o estudo ou a lição estiverem em rascunho', async () => {
    const s4 = `teste-${sufixo}-r`;
    ids.c4 = (await ok('POST', '/biblioteca/admin/colecoes', { slug: s4, title: 'Teste rascunhos' }, admin)).id;
    ids.e4 = (await ok('POST', '/biblioteca/admin/estudos', { collectionId: ids.c4, slug: s4, title: 'Estudo rascunhos' }, admin)).id;
    ids.u4 = (await ok('POST', '/biblioteca/admin/unidades', { studyId: ids.e4, slug: 'licao-1', title: 'L1' }, admin)).id;
    ids.r4 = (await ok('POST', '/biblioteca/admin/leituras', { unitId: ids.u4, slug: 'domingo', title: 'Título secreto de rascunho', content: [{ tipo: 'paragrafo', texto: 'segredo' }] }, admin)).id;
    await ok('PATCH', `/biblioteca/admin/colecoes/${ids.c4}/publicar`, { emCascata: true }, admin);
    const caminho = `/biblioteca/estudos/${s4}/unidades/licao-1/leituras/domingo`;
    const pagina = `/estudos/biblioteca/${s4}/licao-1/domingo`;
    assert.equal((await pedido('GET', caminho)).status, 200, 'tudo publicado: visível');

    for (const [tipo, id] of [['colecoes', ids.c4], ['estudos', ids.e4], ['unidades', ids.u4], ['leituras', ids.r4]]) {
      await ok('PATCH', `/biblioteca/admin/${tipo}/${id}/despublicar`, {}, admin);
      assert.equal((await pedido('GET', caminho)).status, 404, `${tipo} em rascunho: leitura tem de dar 404`);
      assert.equal((await pedido('GET', `/biblioteca/estudos/${s4}`)).status, tipo === 'unidades' || tipo === 'leituras' ? 200 : 404);
      const lista = await ok('GET', '/biblioteca');
      if (tipo !== 'unidades' && tipo !== 'leituras') assert.ok(!JSON.stringify(lista).includes(s4), `${tipo}: fora da lista`);
      assert.ok(!JSON.stringify(await ok('GET', `/biblioteca?q=${encodeURIComponent('secreto')}`)).includes('secreto'));
      if (leitor) {
        assert.equal((await pedido('PUT', '/biblioteca/progresso', { readingId: ids.r4 }, leitor)).status, 400, `${tipo}: sem progresso em rascunho`);
      }
      if (WEB) {
        const res = await fetch(`${WEB}${pagina}`);
        const html = await res.text();
        assert.equal(res.status, 404, `${tipo} em rascunho: a página do site tem de dar 404`);
        assert.ok(!html.includes('Título secreto'), `${tipo}: o título não pode ir no HTML`);
      }
      await ok('PATCH', `/biblioteca/admin/${tipo}/${id}/publicar`, {}, admin);
      assert.equal((await pedido('GET', caminho)).status, 200, `${tipo} republicado: volta a estar visível`);
    }
    // Arquivado e em revisão também não são públicos.
    await ok('PATCH', `/biblioteca/admin/unidades/${ids.u4}/despublicar`, {}, admin);
    for (const estado of ['PENDENTE_APROVACAO', 'ARQUIVADO', 'REJEITADO']) {
      await ok('PATCH', `/biblioteca/admin/unidades/${ids.u4}`, { status: estado }, admin);
      assert.equal((await pedido('GET', caminho)).status, 404, `unidade ${estado}: 404`);
    }
  });

  // ---------- Passagem entre lições (ponto 5) ----------
  await teste('da última leitura de uma lição passa para a primeira leitura PUBLICADA da lição seguinte publicada', async () => {
    const s5 = `teste-${sufixo}-n`;
    ids.c5 = (await ok('POST', '/biblioteca/admin/colecoes', { slug: s5, title: 'Teste navegação' }, admin)).id;
    ids.e5 = (await ok('POST', '/biblioteca/admin/estudos', { collectionId: ids.c5, slug: s5, title: 'Estudo navegação' }, admin)).id;
    const u = async (slug) => (await ok('POST', '/biblioteca/admin/unidades', { studyId: ids.e5, slug, title: slug }, admin)).id;
    const r = async (unitId, slug) => (await ok('POST', '/biblioteca/admin/leituras', { unitId, slug, title: slug }, admin)).id;
    // A: a1, a2 | B: b1 (rascunho), b2 | E: unidade publicada sem leituras publicadas | C: unidade em rascunho | D: d1
    ids.uA = await u('a'); ids.uB = await u('b'); ids.uE = await u('e'); ids.uC = await u('c'); ids.uD = await u('d');
    const a1 = await r(ids.uA, 'a1'), a2 = await r(ids.uA, 'a2'), b1 = await r(ids.uB, 'b1'), b2 = await r(ids.uB, 'b2');
    const e1 = await r(ids.uE, 'e1'), c1 = await r(ids.uC, 'c1'), d1 = await r(ids.uD, 'd1');
    ids.leituras5 = [a1, a2, b1, b2, e1, c1, d1];
    await ok('PATCH', `/biblioteca/admin/colecoes/${ids.c5}/publicar`, { emCascata: true }, admin);
    await ok('PATCH', `/biblioteca/admin/leituras/${b1}/despublicar`, {}, admin);
    await ok('PATCH', `/biblioteca/admin/leituras/${e1}/despublicar`, {}, admin);
    await ok('PATCH', `/biblioteca/admin/unidades/${ids.uC}/despublicar`, {}, admin);
    const L = (un, le) => ok('GET', `/biblioteca/estudos/${s5}/unidades/${un}/leituras/${le}`);

    const ra2 = await L('a', 'a2');
    assert.equal(ra2.seguinte.unidade.slug, 'b');
    assert.equal(ra2.seguinte.slug, 'b2', 'salta b1 (rascunho)');
    assert.equal(ra2.seguinte.mudaDeUnidade, true);
    const rb2 = await L('b', 'b2');
    assert.equal(rb2.posicao.indice, 1, 'b2 é a 1.ª leitura publicada da lição');
    assert.equal(rb2.anterior.slug, 'a2');
    assert.equal(rb2.seguinte.unidade.slug, 'd', 'salta a lição sem leituras publicadas e a lição em rascunho');
    assert.equal(rb2.seguinte.slug, 'd1');
    const rd1 = await L('d', 'd1');
    assert.equal(rd1.anterior.slug, 'b2');
    assert.equal(rd1.seguinte, null);
    // Republicar a lição C faz a navegação passar por ela.
    await ok('PATCH', `/biblioteca/admin/unidades/${ids.uC}/publicar`, {}, admin);
    assert.equal((await L('b', 'b2')).seguinte.unidade.slug, 'c');
  });

  await teste('apagar só níveis vazios', async () => {
    assert.equal((await pedido('DELETE', `/biblioteca/admin/unidades/${ids.u1}`, null, admin)).status, 409);
  });
} finally {
  // Limpeza (de baixo para cima).
  for (const id of ids.leituras5 ?? []) await pedido('DELETE', `/biblioteca/admin/leituras/${id}`, null, admin);
  for (const k of ['uA', 'uB', 'uE', 'uC', 'uD']) if (ids[k]) await pedido('DELETE', `/biblioteca/admin/unidades/${ids[k]}`, null, admin);
  for (const [t, k] of [['leituras', 'r4'], ['unidades', 'u4'], ['estudos', 'e4'], ['estudos', 'e5'], ['colecoes', 'c4'], ['colecoes', 'c5']]) {
    if (ids[k]) await pedido('DELETE', `/biblioteca/admin/${t}/${ids[k]}`, null, admin);
  }
  for (const [t, k] of [['leituras', 'r1'], ['leituras', 'r2'], ['leituras', 'r3'], ['unidades', 'u1'], ['unidades', 'u2'], ['estudos', 'e'], ['colecoes', 'c']]) {
    if (ids[k]) await pedido('DELETE', `/biblioteca/admin/${t}/${ids[k]}`, null, admin);
  }
}
console.log(`\n${passos} verificações passaram. Conteúdo temporário apagado.`);
