/**
 * Sessão no navegador (só no cliente).
 *
 * Guarda o access token e o refresh token em localStorage, mais uma "geração"
 * que muda a cada início e fim de sessão. Uma renovação que estava em curso
 * quando a geração mudou é descartada ao chegar: terminar sessão nunca é
 * desfeito por uma resposta tardia (ver renovarSessao em lib/api.ts).
 */
export const K_ACESSO = 'biblia_access_token';
export const K_REFRESH = 'biblia_refresh_token';
export const K_GERACAO = 'biblia_sessao_geracao';
export const EVENTO_SESSAO = 'biblia-sessao';

const ls = () => (typeof window === 'undefined' ? null : window.localStorage);

export function geracao(): string {
  return ls()?.getItem(K_GERACAO) ?? '0';
}

function novaGeracao() {
  ls()?.setItem(K_GERACAO, `${Date.now()}-${Math.random().toString(36).slice(2)}`);
}

export function temSessao(): boolean {
  try {
    return Boolean(ls()?.getItem(K_ACESSO));
  } catch {
    return false;
  }
}

export function avisarMudanca() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_SESSAO));
}

/** Depois de login, registo ou SSO. */
export function guardarSessao(t: { accessToken: string; refreshToken: string | null }) {
  novaGeracao();
  ls()?.setItem(K_ACESSO, t.accessToken);
  if (t.refreshToken) ls()?.setItem(K_REFRESH, t.refreshToken);
  avisarMudanca();
}

/** Limpa a sessão local (sem chamar a API). */
export function limparSessaoLocal() {
  novaGeracao();
  ls()?.removeItem(K_ACESSO);
  ls()?.removeItem(K_REFRESH);
  avisarMudanca();
}

/** Id do utilizador no access token (só para marcar dados locais; nunca para autorizar). */
export function utilizadorActual(): string | null {
  const t = ls()?.getItem(K_ACESSO);
  if (!t) return null;
  try {
    const p = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof p.sub === 'string' ? p.sub : null;
  } catch {
    return null;
  }
}

/** Só caminhos relativos do próprio site. */
export function caminhoSeguro(v: string | null | undefined, omissao = '/perfil'): string {
  if (!v || !v.startsWith('/') || v.startsWith('//') || v.includes('\\')) return omissao;
  return v;
}
