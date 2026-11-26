import { K_ACESSO, K_REFRESH, geracao, guardarSessao, limparSessaoLocal } from './sessao';

/**
 * Cliente de acesso à API do Biblia.ao (apps/api).
 *
 * Nota: não usar um caminho começado por "/api/" para chamadas do browser —
 * a Azure Static Web Apps reserva esse prefixo para as suas próprias Azure
 * Functions e devolve 404 antes mesmo de chegar ao Next.js. Por isso o
 * browser chama a Container App diretamente (autorizado via CORS_ORIGINS).
 *
 * O endereço público da API vem de NEXT_PUBLIC_API_URL, definido no build
 * (GitHub Actions, variável API_PUBLIC_URL). O valor abaixo é só um recurso
 * de último caso para builds sem essa variável.
 */
const PRODUCTION_API_URL =
  'https://biblia-production-api.victoriousplant-a5611e3c.westeurope.azurecontainerapps.io/api/v1';

const BASE_URL =
  typeof window === 'undefined'
    ? process.env.API_URL ?? 'http://localhost:4000/api/v1'
    : process.env.NEXT_PUBLIC_API_URL ?? PRODUCTION_API_URL;

/**
 * Renovação automática da sessão. O access token dura pouco (15 min); ao
 * receber 401, o navegador usa o refresh token uma vez e repete o pedido.
 * - Pedidos simultâneos partilham a mesma renovação (uma só chamada).
 * - Se outro separador já renovou, usa-se o token novo sem chamar a API.
 * - Se o utilizador terminou sessão (ou entrou noutra conta) enquanto a
 *   renovação estava em curso, a resposta é descartada: a sessão não volta.
 * - refreshToken null na resposta = renovação simultânea noutro separador;
 *   mantém-se o refresh token guardado.
 */
let renovacao: Promise<boolean> | null = null;
/** Rotas que emitem ou terminam sessão: um 401 nelas nunca dispara renovação. */
const SEM_RENOVACAO = ['/auth/login', '/auth/registo', '/auth/refresh', '/auth/logout', '/auth/externo/trocar'];
async function renovarSessao(tokenQueFalhou: string): Promise<boolean> {
  const atual = localStorage.getItem(K_ACESSO);
  if (atual && atual !== tokenQueFalhou) return true; // outro separador já renovou
  const refreshToken = localStorage.getItem(K_REFRESH);
  if (!refreshToken) return false;
  const g = geracao();
  renovacao ??= (async () => {
    try {
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (geracao() !== g) return false; // terminou sessão entretanto: descartar
      if (!res.ok) {
        if (res.status === 401 && localStorage.getItem(K_REFRESH) === refreshToken) limparSessaoLocal();
        return false;
      }
      const t = await res.json();
      if (geracao() !== g) return false;
      localStorage.setItem(K_ACESSO, t.accessToken);
      if (t.refreshToken) localStorage.setItem(K_REFRESH, t.refreshToken);
      return true;
    } catch {
      return false;
    } finally {
      setTimeout(() => (renovacao = null), 0);
    }
  })();
  return renovacao;
}

async function request<T>(path: string, options: RequestInit = {}, repetido = false): Promise<T> {
  const token = typeof window !== 'undefined' ? localStorage.getItem(K_ACESSO) : null;
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    cache: options.cache ?? 'no-store',
  });
  if (res.status === 401 && token && !repetido && !SEM_RENOVACAO.some((r) => path.startsWith(r)) && (await renovarSessao(token))) {
    return request<T>(path, options, true);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const m = Array.isArray(body.message) ? body.message.join(' ') : body.message;
    throw Object.assign(new Error(m ?? `Erro ${res.status} ao contactar a API.`), { status: res.status });
  }
  // Algumas rotas devolvem corpo vazio (ex.: null); trata-o como null em vez de erro.
  const texto = await res.text();
  return (texto ? JSON.parse(texto) : null) as T;
}

/**
 * Terminar sessão neste dispositivo. A geração muda ANTES de tudo, para que
 * uma renovação em curso seja descartada; depois revoga a sessão na API
 * (mesmo que o access token já tenha expirado) e limpa os dados da conta
 * guardados neste dispositivo.
 */
export async function terminarSessao() {
  const refreshToken = localStorage.getItem(K_REFRESH);
  const accessToken = localStorage.getItem(K_ACESSO);
  limparSessaoLocal();
  try {
    const { limparProgressoDaConta } = await import('../components/biblioteca/progresso');
    limparProgressoDaConta();
  } catch {
    /* sem biblioteca carregada: nada a limpar */
  }
  try {
    await fetch(`${BASE_URL}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify({ refreshToken }),
      keepalive: true,
    });
  } catch {
    /* sem rede: a sessão local já foi limpa; a do servidor expira por inactividade */
  }
}

export { guardarSessao };

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, data?: unknown) =>
    request<T>(path, { method: 'POST', body: data ? JSON.stringify(data) : undefined }),
  patch: <T>(path: string, data?: unknown) =>
    request<T>(path, { method: 'PATCH', body: data ? JSON.stringify(data) : undefined }),
  put: <T>(path: string, data?: unknown) =>
    request<T>(path, { method: 'PUT', body: data ? JSON.stringify(data) : undefined }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
