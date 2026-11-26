'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, terminarSessao } from '../../../lib/api';
import { BotoesExternos, NOMES_FORNECEDOR, mensagemErroExterno } from '../../../components/BotoesExternos';

type Sessao = { id: string; provider: string; userAgent: string | null; createdAt: string; lastUsedAt: string; actual: boolean };
type Associacoes = {
  temPalavraPasse: boolean;
  contas: Array<{ provider: string; email: string | null; createdAt: string }>;
  fornecedores: Array<{ id: string; nome: string; activo: boolean }>;
};

const campo = 'w-full rounded-lg border border-sacred-200 dark:border-sacred-700 bg-transparent px-3 py-2';
const botao = 'rounded-full border border-sacred-200 px-3 py-1 text-xs font-semibold hover:border-gold-500 dark:border-sacred-600';
const quando = (iso: string) => new Date(iso).toLocaleString('pt-PT', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Luanda' });

/** Descrição simples do navegador a partir do user agent. */
function dispositivo(ua: string | null) {
  if (!ua) return 'Dispositivo desconhecido';
  const so = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  const nav = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  return [nav, so].filter(Boolean).join(' em ');
}

function Definicoes() {
  const router = useRouter();
  const q = useSearchParams();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sessoes, setSessoes] = useState<Sessao[] | null>(null);
  const [assoc, setAssoc] = useState<Associacoes | null>(null);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(() => {
    const associado = q.get('associado');
    if (associado) return { tipo: 'ok', texto: `Conta ${NOMES_FORNECEDOR[associado] ?? associado} associada. Pode passar a entrar com ela.` };
    const e = mensagemErroExterno(q.get('erro'), q.get('fornecedor'));
    return e ? { tipo: 'erro', texto: e } : null;
  });
  const [semSessao, setSemSessao] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const [s, a] = await Promise.all([api.get<Sessao[]>('/auth/sessoes'), api.get<Associacoes>('/auth/externo/associacoes')]);
      setSessoes(s);
      setAssoc(a);
    } catch {
      setSemSessao(true);
    }
  }, []);
  useEffect(() => {
    carregar();
  }, [carregar]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (form.newPassword !== form.confirmPassword) {
      setError('A confirmação não corresponde à nova palavra-passe.');
      return;
    }
    setLoading(true);
    try {
      const r = await api.patch<{ sessoesTerminadas?: number }>('/utilizadores/perfil/senha', {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      setSuccess(
        `Palavra-passe alterada.${r?.sessoesTerminadas ? ` Por segurança, terminámos ${r.sessoesTerminadas} sessão(ões) noutros dispositivos.` : ''}`,
      );
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      carregar();
    } catch (err: any) {
      setError(err.message ?? 'Não foi possível alterar a palavra-passe.');
    } finally {
      setLoading(false);
    }
  }

  async function sair() {
    await terminarSessao();
    router.push('/login');
  }

  if (semSessao) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-sacred-600 dark:text-parchment-200">Inicie sessão para ver as definições da conta.</p>
        <Link href="/login?voltarA=/perfil/definicoes" className="mt-4 inline-block font-semibold underline">
          Entrar
        </Link>
      </div>
    );
  }

  const outras = sessoes?.filter((s) => !s.actual) ?? [];

  return (
    <div className="mx-auto max-w-xl space-y-12 px-4 py-16">
      <div>
        <Link href="/perfil" className="text-sm text-sacred-500 hover:text-gold-600">
          ← Voltar ao perfil
        </Link>
        <h1 className="mt-4 font-serif text-3xl font-semibold">Definições</h1>
        {aviso && (
          <p
            role={aviso.tipo === 'erro' ? 'alert' : 'status'}
            className={`mt-4 rounded-lg px-3 py-2 text-sm ${aviso.tipo === 'erro' ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300' : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'}`}
          >
            {aviso.texto}
          </p>
        )}
      </div>

      <section aria-labelledby="contas">
        <h2 id="contas" className="mb-1 font-medium">Contas associadas</h2>
        <p className="mb-4 text-sm text-sacred-500 dark:text-parchment-200">
          Entre também com a sua conta Microsoft ou Google. Para associar, inicie sessão aqui e confirme no fornecedor.
        </p>
        <ul className="mb-4 space-y-2">
          {assoc?.contas.map((c) => (
            <li key={c.provider} className="flex items-center justify-between gap-3 rounded-xl border border-sacred-100 px-4 py-3 dark:border-sacred-700">
              <span>
                <span className="font-medium">{NOMES_FORNECEDOR[c.provider] ?? c.provider}</span>
                {c.email && <span className="block text-xs text-sacred-500">{c.email}</span>}
              </span>
              <button
                type="button"
                className={botao}
                onClick={async () => {
                  try {
                    await api.delete(`/auth/externo/${c.provider}`);
                    setAviso({ tipo: 'ok', texto: `Conta ${NOMES_FORNECEDOR[c.provider]} removida.` });
                    carregar();
                  } catch (e) {
                    setAviso({ tipo: 'erro', texto: e instanceof Error ? e.message : 'Não foi possível remover.' });
                  }
                }}
              >
                Remover
              </button>
            </li>
          ))}
        </ul>
        {assoc && assoc.fornecedores.some((f) => f.activo && !assoc.contas.some((c) => c.provider === f.id)) && (
          <AssociarRestantes assoc={assoc} aoErro={(m) => setAviso({ tipo: 'erro', texto: m })} />
        )}
      </section>

      <section aria-labelledby="sessoes">
        <h2 id="sessoes" className="mb-1 font-medium">Sessões activas</h2>
        <p className="mb-4 text-sm text-sacred-500 dark:text-parchment-200">
          Se perdeu um dispositivo ou não reconhece uma sessão, termine-a aqui.
        </p>
        <ul className="space-y-2">
          {sessoes?.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 rounded-xl border border-sacred-100 px-4 py-3 dark:border-sacred-700">
              <span className="text-sm">
                <span className="font-medium">{dispositivo(s.userAgent)}</span>
                {s.actual && <span className="ml-2 rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-bold uppercase text-sacred-900">Este dispositivo</span>}
                <span className="block text-xs text-sacred-500">
                  {s.provider === 'password' ? 'E-mail e palavra-passe' : NOMES_FORNECEDOR[s.provider]} · última actividade {quando(s.lastUsedAt)}
                </span>
              </span>
              <button
                type="button"
                className={botao}
                onClick={async () => {
                  if (s.actual) return sair();
                  await api.delete(`/auth/sessoes/${s.id}`);
                  carregar();
                }}
              >
                Terminar
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          {outras.length > 0 && (
            <button
              type="button"
              className={botao}
              onClick={async () => {
                const r = await api.post<{ terminadas: number }>('/auth/sessoes/terminar-todas', {});
                setAviso({ tipo: 'ok', texto: `${r.terminadas} sessão(ões) terminada(s) noutros dispositivos.` });
                carregar();
              }}
            >
              Terminar todas as outras sessões
            </button>
          )}
          <button type="button" className={botao} onClick={sair}>
            Terminar sessão neste dispositivo
          </button>
        </div>
        <p className="mt-3 text-xs text-sacred-500 dark:text-parchment-200">
          Terminar sessão no Biblia.ao não termina a sua sessão na Microsoft ou na Google. Num computador partilhado, termine
          também a sessão no site do fornecedor.
        </p>
      </section>

      {assoc?.temPalavraPasse !== false && (
        <section aria-labelledby="senha">
          <h2 id="senha" className="mb-4 font-medium">Alterar palavra-passe</h2>
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label htmlFor="atual" className="block text-sm mb-1">Palavra-passe actual</label>
              <input id="atual" type="password" required autoComplete="current-password" value={form.currentPassword}
                onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} className={campo} />
            </div>
            <div>
              <label htmlFor="nova" className="block text-sm mb-1">Nova palavra-passe (mín. 8 caracteres)</label>
              <input id="nova" type="password" required minLength={8} autoComplete="new-password" value={form.newPassword}
                onChange={(e) => setForm({ ...form, newPassword: e.target.value })} className={campo} />
            </div>
            <div>
              <label htmlFor="confirmar" className="block text-sm mb-1">Confirmar nova palavra-passe</label>
              <input id="confirmar" type="password" required minLength={8} autoComplete="new-password" value={form.confirmPassword}
                onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} className={campo} />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            {success && <p className="text-sm text-green-600">{success}</p>}
            <button disabled={loading} className="w-full rounded-full bg-sacred-600 py-2.5 text-white hover:bg-sacred-700 disabled:opacity-60">
              {loading ? 'A guardar...' : 'Guardar nova palavra-passe'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}

function AssociarRestantes({ assoc, aoErro }: { assoc: Associacoes; aoErro: (m: string) => void }) {
  // Mostra só os botões dos fornecedores activos ainda não associados.
  const ja = new Set(assoc.contas.map((c) => c.provider));
  return (
    <div className="[&_button]:max-w-xs">
      <BotoesExternos modo="associar" voltarA="/perfil/definicoes" aoErro={aoErro} filtrar={(id) => !ja.has(id)} />
    </div>
  );
}

export default function DefinicoesPage() {
  return (
    <Suspense>
      <Definicoes />
    </Suspense>
  );
}
