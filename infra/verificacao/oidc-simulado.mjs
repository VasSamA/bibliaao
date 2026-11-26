#!/usr/bin/env node
/**
 * Fornecedor OIDC SIMULADO (Microsoft e Google) para testes locais do início de
 * sessão externo, sem credenciais reais. NÃO usar em produção.
 *
 * Imita os endereços reais:
 *   Microsoft: /{tenant}/oauth2/v2.0/authorize | /token | /{tenant}/discovery/v2.0/keys
 *              emissor = <host>/{tid}/v2.0
 *   Google:    /google/auth | /google/token | /google/certs, emissor = <host>/google
 * Verifica client_id, client_secret, redirect_uri e PKCE (S256), e assina o
 * id_token com RS256. O teste escolhe a identidade seguinte com POST /_proximo.
 *
 * Arranque isolado:  node infra/verificacao/oidc-simulado.mjs   (porta 5555)
 * A API tem de arrancar com (ver docs/AUTENTICACAO.md, secção Testes):
 *   MICROSOFT_AUTHORITY_HOST=http://localhost:5555  MICROSOFT_CLIENT_ID=ms-teste  MICROSOFT_CLIENT_SECRET=ms-segredo
 *   GOOGLE_AUTH_URL=http://localhost:5555/google/auth  GOOGLE_TOKEN_URL=http://localhost:5555/google/token
 *   GOOGLE_JWKS_URL=http://localhost:5555/google/certs  GOOGLE_ISSUER=http://localhost:5555/google
 *   GOOGLE_CLIENT_ID=g-teste  GOOGLE_CLIENT_SECRET=g-segredo
 */
import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportJWK, exportPKCS8, generateKeyPair, importPKCS8, importSPKI, exportSPKI, SignJWT } from 'jose';

export const CLIENTES = {
  microsoft: { id: 'ms-teste', segredo: 'ms-segredo' },
  google: { id: 'g-teste', segredo: 'g-segredo' },
};
export const TENANT_MSA = '9188040d-6c67-4c5b-b112-36a304b66dad';

export async function iniciarSimulador(porta = 5555) {
  const host = `http://localhost:${porta}`;
  // Chave guardada numa pasta temporária: a API guarda as chaves públicas em
  // cache, por isso o simulador usa sempre a mesma entre execuções.
  const ficheiro = join(tmpdir(), 'biblia-oidc-simulado.json');
  let publicKey, privateKey, kid;
  if (existsSync(ficheiro)) {
    const g = JSON.parse(readFileSync(ficheiro, 'utf8'));
    privateKey = await importPKCS8(g.privada, 'RS256');
    publicKey = await importSPKI(g.publica, 'RS256');
    kid = g.kid;
  } else {
    ({ publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true }));
    kid = `chave-${randomBytes(6).toString('hex')}`;
    writeFileSync(ficheiro, JSON.stringify({ kid, privada: await exportPKCS8(privateKey), publica: await exportSPKI(publicKey) }));
  }
  const jwk = { ...(await exportJWK(publicKey)), kid, alg: 'RS256', use: 'sig' };
  const proximo = { microsoft: null, google: null };
  const codigos = new Map();
  const pedidos = []; // registo para os testes verificarem parâmetros (PKCE, nonce, prompt)

  const ler = (req) =>
    new Promise((ok) => {
      let b = '';
      req.on('data', (c) => (b += c));
      req.on('end', () => ok(b));
    });
  const json = (res, status, obj) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(obj));
  };

  const servidor = http.createServer(async (req, res) => {
    const url = new URL(req.url, host);
    const p = url.pathname;
    try {
      if (req.method === 'POST' && p === '/_proximo') {
        const c = JSON.parse(await ler(req));
        proximo[c.fornecedor] = c;
        return json(res, 200, { ok: true });
      }
      const ms = /^\/([^/]+)\/oauth2\/v2\.0\/(authorize|token)$/.exec(p);
      const fornecedor = ms ? 'microsoft' : p.startsWith('/google/') ? 'google' : null;

      if (p.endsWith('/discovery/v2.0/keys') || p === '/google/certs') return json(res, 200, { keys: [jwk] });

      if ((ms && ms[2] === 'authorize') || p === '/google/auth') {
        const q = Object.fromEntries(url.searchParams);
        pedidos.push({ fornecedor, ...q });
        const cfg = proximo[fornecedor] ?? {};
        const destino = new URL(q.redirect_uri);
        destino.searchParams.set('state', q.state);
        if (q.client_id !== CLIENTES[fornecedor].id) {
          destino.searchParams.set('error', 'unauthorized_client');
        } else if (cfg.erro) {
          destino.searchParams.set('error', cfg.erro);
        } else {
          const code = randomBytes(16).toString('hex');
          codigos.set(code, { fornecedor, q, cfg, tenant: ms?.[1] });
          destino.searchParams.set('code', code);
        }
        res.writeHead(302, { Location: destino.toString() });
        return res.end();
      }

      if ((ms && ms[2] === 'token') || p === '/google/token') {
        const f = Object.fromEntries(new URLSearchParams(await ler(req)));
        const c = codigos.get(f.code);
        codigos.delete(f.code);
        if (!c || c.fornecedor !== fornecedor) return json(res, 400, { error: 'invalid_grant' });
        const cli = CLIENTES[fornecedor];
        if (f.client_id !== cli.id || f.client_secret !== cli.segredo) return json(res, 401, { error: 'invalid_client' });
        if (f.redirect_uri !== c.q.redirect_uri) return json(res, 400, { error: 'invalid_grant', detalhe: 'redirect_uri' });
        const desafio = createHash('sha256').update(f.code_verifier ?? '').digest('base64url');
        if (desafio !== c.q.code_challenge) return json(res, 400, { error: 'invalid_grant', detalhe: 'pkce' });

        const cfg = c.cfg;
        const tid = cfg.tid ?? TENANT_MSA;
        const claims =
          fornecedor === 'microsoft'
            ? { tid, oid: cfg.oid ?? cfg.sub, email: cfg.email, preferred_username: cfg.preferred_username ?? cfg.email, name: cfg.name }
            : { email: cfg.email, email_verified: cfg.email_verified ?? true, name: cfg.name };
        if (cfg.roles) claims.roles = cfg.roles;
        const iss = cfg.issErrado ?? (fornecedor === 'microsoft' ? `${host}/${tid}/v2.0` : `${host}/google`);
        const id_token = await new SignJWT({ ...claims, nonce: cfg.nonceErrado ?? c.q.nonce })
          .setProtectedHeader({ alg: 'RS256', kid })
          .setIssuer(iss)
          .setAudience(cfg.audErrada ?? cli.id)
          .setSubject(cfg.sub)
          .setIssuedAt()
          .setExpirationTime(cfg.expirado ? '-5m' : '10m')
          .sign(privateKey);
        return json(res, 200, { id_token, access_token: 'nao-usado', token_type: 'Bearer' });
      }
      json(res, 404, { error: 'not_found' });
    } catch (e) {
      json(res, 500, { error: String(e) });
    }
  });
  await new Promise((ok) => servidor.listen(porta, ok));
  return {
    host,
    pedidos,
    fechar: () => new Promise((ok) => servidor.close(ok)),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await iniciarSimulador(Number(process.env.PORTA ?? 5555));
  console.log(`Fornecedor OIDC simulado em ${s.host}`);
}
