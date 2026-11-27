#!/usr/bin/env node
/**
 * Bíblia.ao - importa um estudo da Biblioteca a partir de um ficheiro JSON,
 * SEMPRE EM RASCUNHO. Nunca publica nada nem altera registos que já existam.
 *
 * Estrutura do ficheiro: { colecao, estudo, unidade, leituras[], complementares[] }
 * (ver infra/biblioteca/licao9/licao9.json).
 *
 * - Reutiliza a colecção, o estudo e a unidade se já existirem com o mesmo
 *   endereço (slug); só cria o que falta.
 * - Leituras que já existam com o mesmo slug ficam como estão (não são
 *   sobrescritas, para não apagar revisões feitas no painel).
 * - "complementares" NÃO são importados: o modelo ainda não tem materiais
 *   complementares por lição (ver docs/biblioteca/LICAO9_REVISAO.md).
 *
 * Uso (PowerShell, na raiz do repositório):
 *   $env:API_URL = "https://<api>/api/v1"
 *   node infra/biblioteca/importar-estudo.mjs infra/biblioteca/licao9/licao9.json --simular
 *   node infra/biblioteca/importar-estudo.mjs infra/biblioteca/licao9/licao9.json
 *
 * Pede o e-mail e a palavra-passe (não mostrada). Para testes automáticos:
 * ADMIN_EMAIL e ADMIN_PASSWORD. No fim termina a sessão criada.
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';

const args = process.argv.slice(2);
const ficheiro = args.find((a) => !a.startsWith('--'));
const SIMULAR = args.includes('--simular');
const API = (process.env.API_URL ?? '').replace(/\/$/, '');

if (!ficheiro || !API) {
  console.error('Uso: API_URL=https://<api>/api/v1 node infra/biblioteca/importar-estudo.mjs <ficheiro.json> [--simular]');
  process.exit(1);
}

const bruto = readFileSync(ficheiro, 'utf8');
const dados = JSON.parse(bruto);
const impressao = createHash('sha256').update(bruto).digest('hex').slice(0, 16);
for (const chave of ['colecao', 'estudo', 'unidade', 'leituras']) {
  if (!dados[chave]) throw new Error(`O ficheiro não tem "${chave}".`);
}

/** Só estes campos seguem para a API; o estado é sempre RASCUNHO. */
const so = (obj, campos) => Object.fromEntries(campos.filter((c) => obj[c] !== undefined).map((c) => [c, obj[c]]));
const CAMPOS = {
  colecao: ['title', 'slug', 'description', 'coverImageUrl', 'order'],
  estudo: ['title', 'slug', 'subtitle', 'description', 'coverImageUrl', 'coverImageAlt', 'unitLabel', 'readingLabel', 'year', 'quarter', 'startsOn', 'endsOn', 'credits', 'order'],
  unidade: ['title', 'slug', 'number', 'summary', 'coverImageUrl', 'coverImageAlt', 'memoryVerseText', 'memoryVerseReference', 'startsOn', 'endsOn', 'order'],
  leitura: ['title', 'slug', 'label', 'date', 'coverImageUrl', 'coverImageAlt', 'memoryVerseText', 'memoryVerseReference', 'references', 'content', 'order'],
};

function perguntar(texto, oculto = false) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (oculto) {
      rl._writeToOutput = (s) => {
        if (s.includes(texto)) rl.output.write(s);
      };
    }
    rl.question(texto, (r) => {
      rl.close();
      if (oculto) process.stdout.write('\n');
      resolve(r.trim());
    });
  });
}

let token = null;
let refresh = null;
async function pedido(metodo, caminho, corpo) {
  const r = await fetch(`${API}${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await r.text();
  const json = texto ? JSON.parse(texto) : null;
  if (!r.ok) {
    const msg = Array.isArray(json?.message) ? json.message.join('; ') : json?.message ?? texto;
    throw new Error(`${metodo} ${caminho}: ${r.status} ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
  }
  return json;
}

const plano = [];
const passo = (accao, nivel, titulo, extra = '') => {
  plano.push({ accao, nivel, titulo });
  console.log(`  ${accao.padEnd(10)} ${nivel.padEnd(9)} ${titulo}${extra ? `  (${extra})` : ''}`);
};

async function main() {
  console.log(`API: ${API}${SIMULAR ? '  [SIMULAÇÃO: nada será criado]' : ''}`);
  console.log(`Ficheiro: ${ficheiro}  (SHA-256 ${impressao})`);
  for (const c of dados.correccoes ?? []) console.log(`Correcção aplicada (${c.leitura}): «${c.de}» -> «${c.para}»`);
  const email = process.env.ADMIN_EMAIL || (await perguntar('E-mail: '));
  const senha = process.env.ADMIN_PASSWORD || (await perguntar('Palavra-passe: ', true));
  const sessao = await pedido('POST', '/auth/login', { email, password: senha });
  token = sessao.accessToken;
  refresh = sessao.refreshToken;

  try {
    const { colecoes } = await pedido('GET', '/biblioteca/admin/colecoes');
    // Tudo o que já existe, para se ver se há algo equivalente com outro endereço.
    console.log('\nJá existe no painel:');
    if (!colecoes.length) console.log('  (nada)');
    for (const c of colecoes) {
      console.log(`  colecção  ${c.title}  (${c.slug}, ${c.status})`);
      for (const s of c.studies) console.log(`    estudo  ${s.title}  (${s.slug}, ${s.status}, ${s._count?.units ?? 0} unidade(s))`);
    }
    console.log('\nPlano:');

    // Colecção
    let colecao = colecoes.find((c) => c.slug === dados.colecao.slug);
    if (colecao) passo('reutilizar', 'colecção', colecao.title, `${colecao.slug}, ${colecao.status}`);
    else passo('criar', 'colecção', dados.colecao.title, `${dados.colecao.slug}, RASCUNHO`);

    // Estudo (o slug é único em toda a biblioteca)
    const todosEstudos = colecoes.flatMap((c) => c.studies.map((s) => ({ ...s, colecao: c.slug })));
    let estudoResumo = todosEstudos.find((s) => s.slug === dados.estudo.slug);
    if (estudoResumo && colecao && estudoResumo.colecao !== colecao.slug) {
      throw new Error(`O estudo "${dados.estudo.slug}" já existe noutra colecção (${estudoResumo.colecao}). Nada foi criado.`);
    }
    if (estudoResumo) passo('reutilizar', 'estudo', estudoResumo.title, `${estudoResumo.slug}, ${estudoResumo.status}`);
    else passo('criar', 'estudo', dados.estudo.title, `${dados.estudo.slug}, RASCUNHO`);

    // Unidade e leituras existentes
    const estudoCompleto = estudoResumo ? await pedido('GET', `/biblioteca/admin/estudos/${estudoResumo.id}`) : null;
    let unidade = estudoCompleto?.units.find((u) => u.slug === dados.unidade.slug) ?? null;
    if (unidade) passo('reutilizar', 'unidade', unidade.title, `${unidade.slug}, ${unidade.status}`);
    else passo('criar', 'unidade', `${dados.unidade.number ?? ''} ${dados.unidade.title}`.trim(), `${dados.unidade.slug}, RASCUNHO`);

    const existentes = new Map((unidade?.readings ?? []).map((r) => [r.slug, r]));
    dados.leituras.forEach((l, i) => {
      const e = existentes.get(l.slug);
      if (e) passo('manter', 'leitura', `${i + 1}. ${e.label ?? ''} ${e.title}`, `${e.slug}, ${e.status}, não é alterada`);
      else passo('criar', 'leitura', `${i + 1}. ${l.label ?? ''} ${l.title}`, `${l.slug}, ${l.date ?? 'sem data'}, ${l.content?.length ?? 0} blocos, RASCUNHO`);
    });
    for (const c of dados.complementares ?? []) passo('ignorar', 'material', c.title, 'complementar: não importado');

    if (SIMULAR) {
      console.log('\nSimulação concluída. Nada foi criado.');
      return;
    }

    console.log('\nA criar...');
    if (!colecao) {
      colecao = await pedido('POST', '/biblioteca/admin/colecoes', { ...so(dados.colecao, CAMPOS.colecao), status: 'RASCUNHO' });
    }
    let estudoId = estudoResumo?.id;
    if (!estudoId) {
      const e = await pedido('POST', '/biblioteca/admin/estudos', { ...so(dados.estudo, CAMPOS.estudo), collectionId: colecao.id, status: 'RASCUNHO' });
      estudoId = e.id;
    }
    if (!unidade) {
      unidade = await pedido('POST', '/biblioteca/admin/unidades', { ...so(dados.unidade, CAMPOS.unidade), studyId: estudoId, status: 'RASCUNHO' });
    }
    let criadas = 0;
    for (const [i, l] of dados.leituras.entries()) {
      if (existentes.has(l.slug)) continue;
      await pedido('POST', '/biblioteca/admin/leituras', { order: i, ...so(l, CAMPOS.leitura), unitId: unidade.id, status: 'RASCUNHO' });
      criadas++;
    }

    // Confirmação: tudo o que foi criado ou reutilizado e o respectivo estado.
    const final = await pedido('GET', `/biblioteca/admin/estudos/${estudoId}`);
    const u = final.units.find((x) => x.slug === dados.unidade.slug);
    console.log(`\nFeito: ${criadas} leitura(s) criada(s).`);
    console.log(`Estudo: ${final.title} [${final.status}]  ->  /admin/biblioteca/estudos/${final.id}`);
    console.log(`Unidade: ${u.number ?? ''} ${u.title} [${u.status}]`);
    for (const r of u.readings) console.log(`  ${String(r.date ?? '').slice(0, 10).padEnd(10)} ${(r.label ?? '').padEnd(14)} ${r.title} [${r.status}]`);
    if (final.status === 'PUBLICADO') {
      console.log('Nota: o estudo já estava publicado. A unidade e as leituras novas ficam em RASCUNHO e não aparecem ao público até serem publicadas.');
    }
    const publicadas = [u.status, ...u.readings.map((r) => r.status)].filter((s) => s === 'PUBLICADO').length;
    if (publicadas) console.log(`Atenção: ${publicadas} elemento(s) desta unidade já estavam publicados antes desta importação (não foram alterados).`);
  } finally {
    await pedido('POST', '/auth/logout', { refreshToken: refresh }).catch(() => {});
  }
}

main().catch((e) => {
  console.error(`\nErro: ${e.message}`);
  process.exit(1);
});
