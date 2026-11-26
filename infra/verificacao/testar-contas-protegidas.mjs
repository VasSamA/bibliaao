#!/usr/bin/env node
/**
 * Conta de administração principal ("admin master", vass_ama@hotmail.com).
 * Corre contra uma API LOCAL de teste com o fornecedor simulado (ver docs/AUTENTICACAO.md).
 * CUIDADO: cria a conta na base de teste. NÃO correr contra produção.
 *
 *   API_URL=... ADMIN_EMAIL=... ADMIN_PASSWORD=... \
 *   CMD_GARANTIR="npm run admin:garantir --silent -- --sim" \
 *   node infra/verificacao/testar-contas-protegidas.mjs
 */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { iniciarSimulador, TENANT_MSA } from './oidc-simulado.mjs';

const API = process.env.API_URL ?? 'http://localhost:4000/api/v1';
if (/azurecontainerapps|biblia\.ao/.test(API)) process.exit(1);
const MASTER = 'vass_ama@hotmail.com';
const SENHA = `Teste-Master-${Date.now()}`;
const sim = await iniciarSimulador(5555);

async function pedido(m, c, b, t) {
  const r = await fetch(`${API}${c}`, { method: m, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) }, body: b ? JSON.stringify(b) : undefined });
  const x = await r.text();
  return { status: r.status, dados: x ? JSON.parse(x) : null };
}
const ok = async (...a) => {
  const r = await pedido(...a);
  assert.ok(r.status < 300, `${a[0]} ${a[1]} -> ${r.status} ${JSON.stringify(r.dados?.message)}`);
  return r.dados;
};
async function externo(identidade, token) {
  await fetch(`${sim.host}/_proximo`, { method: 'POST', body: JSON.stringify({ fornecedor: 'microsoft', ...identidade }) });
  const { url } = token ? await ok('POST', '/auth/externo/microsoft/associar', {}, token) : await ok('POST', '/auth/externo/microsoft/iniciar', {});
  const r1 = await fetch(url, { redirect: 'manual' });
  const r2 = await fetch(r1.headers.get('location'), { redirect: 'manual' });
  return new URL(r2.headers.get('location'));
}
let n = 0;
const falhas = [];
const teste = async (nome, fn) => {
  try {
    await fn();
    n++;
    console.log(`  ok  ${nome}`);
  } catch (e) {
    falhas.push(nome);
    console.log(`FALHA ${nome}\n      ${e.message}`);
  }
};
const admin = (await ok('POST', '/auth/login', { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })).accessToken;

try {
  console.log('Conta de administração principal');
  await teste('o endereço está reservado: registo público recusado (também com maiúsculas)', async () => {
    assert.equal((await pedido('POST', '/auth/registo', { name: 'Intruso', email: MASTER, password: 'Qualquer12345' })).status, 409);
    assert.equal((await pedido('POST', '/auth/registo', { name: 'Intruso', email: 'VASS_AMA@Hotmail.com', password: 'Qualquer12345' })).status, 409);
  });
  await teste('Microsoft com o mesmo e-mail não cria nem associa a conta', async () => {
    const s = await externo({ sub: `intruso-${Date.now()}`, email: MASTER, tid: TENANT_MSA });
    assert.equal(s.searchParams.get('erro'), 'conta-existente');
  });
  await teste('o operador cria/confirma a conta com o comando admin:garantir', async () => {
    execSync(process.env.CMD_GARANTIR ?? 'npm run admin:garantir --silent -- --sim --nova-senha', { env: { ...process.env, SENHA_ADMIN: SENHA, NOME_ADMIN: 'Osvaldo Santos Manuel' }, stdio: 'pipe' });
    execSync(process.env.CMD_GARANTIR ?? 'npm run admin:garantir --silent -- --sim --nova-senha', { env: { ...process.env, SENHA_ADMIN: SENHA }, stdio: 'pipe' }); // idempotente
  });
  let master;
  await teste('entra com a palavra-passe e tem SUPER_ADMINISTRADOR', async () => {
    master = await ok('POST', '/auth/login', { email: MASTER, password: SENHA });
    const p = await ok('GET', '/utilizadores/perfil', null, master.accessToken);
    assert.equal(p.role, 'SUPER_ADMINISTRADOR');
    assert.equal((await pedido('GET', '/auditoria', null, master.accessToken)).status, 200);
    assert.equal((await pedido('GET', '/biblioteca/admin/propostas', null, master.accessToken)).status, 200);
  });
  const id = (await ok('GET', '/utilizadores/perfil', null, master.accessToken)).id;
  await teste('não pode ser despromovida nem desactivada (nem por si própria)', async () => {
    assert.equal((await pedido('PATCH', `/utilizadores/${id}/perfil-acesso`, { role: 'EDITOR_CONTEUDO' }, master.accessToken)).status, 403);
    assert.equal((await pedido('PATCH', `/utilizadores/${id}/desativar`, null, master.accessToken)).status, 403);
    assert.equal((await pedido('PATCH', `/utilizadores/${id}/desativar`, null, admin)).status, 403);
    assert.equal((await ok('GET', '/utilizadores/perfil', null, master.accessToken)).role, 'SUPER_ADMINISTRADOR');
  });
  await teste('outro administrador não lhe termina as sessões; a própria pode', async () => {
    assert.equal((await pedido('POST', `/utilizadores/${id}/terminar-sessoes`, null, admin)).status, 403);
    assert.equal((await pedido('GET', '/utilizadores/perfil', null, master.accessToken)).status, 200);
  });
  await teste('associar a conta Microsoft (sessão iniciada) e passar a entrar com ela, mantendo o perfil', async () => {
    const sub = `master-${Date.now()}`;
    const s = await externo({ sub, email: MASTER, tid: TENANT_MSA }, master.accessToken);
    assert.equal(s.searchParams.get('associado'), 'microsoft');
    const s2 = await externo({ sub, email: MASTER, tid: TENANT_MSA });
    const t = await ok('POST', '/auth/externo/trocar', { codigo: s2.searchParams.get('codigo') });
    assert.equal((await ok('GET', '/utilizadores/perfil', null, t.accessToken)).role, 'SUPER_ADMINISTRADOR');
  });
  await teste('outros endereços não podem ser promovidos pelo comando', async () => {
    assert.throws(() => execSync((process.env.CMD_GARANTIR ?? 'npm run admin:garantir --silent --').replace('--sim', 'qualquer@outro.test --sim'), { env: { ...process.env, SENHA_ADMIN: SENHA }, stdio: 'pipe' }));
  });
} finally {
  await sim.fechar();
}
console.log(`\n${n} verificações passaram${falhas.length ? `, ${falhas.length} falharam` : '.'}`);
process.exit(falhas.length ? 1 : 0);
