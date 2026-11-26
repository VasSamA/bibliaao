'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, guardarSessao } from '../../lib/api';
import { caminhoSeguro } from '../../lib/sessao';
import { BotoesExternos, mensagemErroExterno } from '../../components/BotoesExternos';

function Login() {
  const router = useRouter();
  const q = useSearchParams();
  const voltarA = caminhoSeguro(q.get('voltarA'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(mensagemErroExterno(q.get('erro'), q.get('fornecedor')));
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const tokens = await api.post<{ accessToken: string; refreshToken: string }>('/auth/login', { email, password });
      guardarSessao(tokens);
      router.push(voltarA);
    } catch (err: any) {
      setError(err.message ?? 'Não foi possível iniciar sessão.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="font-serif text-3xl font-semibold mb-6 text-center">Entrar</h1>
      {error && (
        <p role="alert" className="mb-5 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </p>
      )}
      <BotoesExternos voltarA={voltarA} aoErro={setError} />
      <div className="my-6 flex items-center gap-3 text-xs text-sacred-400">
        <span className="h-px flex-1 bg-sacred-100 dark:bg-sacred-700" />
        ou com e-mail
        <span className="h-px flex-1 bg-sacred-100 dark:bg-sacred-700" />
      </div>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className="block text-sm mb-1">E-mail</label>
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-sacred-200 dark:border-sacred-700 bg-transparent px-3 py-2" />
        </div>
        <div>
          <label htmlFor="senha" className="block text-sm mb-1">Palavra-passe</label>
          <input id="senha" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-sacred-200 dark:border-sacred-700 bg-transparent px-3 py-2" />
        </div>
        <button disabled={loading} className="w-full rounded-full bg-sacred-600 py-2.5 text-white hover:bg-sacred-700 disabled:opacity-60">
          {loading ? 'A entrar...' : 'Entrar'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm">
        Ainda não tem conta?{' '}
        <Link href={`/registo${voltarA !== '/perfil' ? `?voltarA=${encodeURIComponent(voltarA)}` : ''}`} className="text-gold-700 dark:text-gold-400">
          Registe-se
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}
