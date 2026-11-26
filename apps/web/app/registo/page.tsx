'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, guardarSessao } from '../../lib/api';
import { caminhoSeguro } from '../../lib/sessao';
import { BotoesExternos } from '../../components/BotoesExternos';

export default function RegistoPage() {
  return (
    <Suspense>
      <Registo />
    </Suspense>
  );
}

function Registo() {
  const router = useRouter();
  const voltarA = caminhoSeguro(useSearchParams().get('voltarA'));
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      guardarSessao(await api.post<{ accessToken: string; refreshToken: string }>('/auth/registo', form));
      router.push(voltarA);
    } catch (err: any) {
      setError(err.message ?? 'Não foi possível criar a conta.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="font-serif text-3xl font-semibold mb-6 text-center">Criar conta</h1>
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
          <label className="block text-sm mb-1">Nome</label>
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full rounded-lg border border-sacred-200 dark:border-sacred-700 bg-transparent px-3 py-2" />
        </div>
        <div>
          <label className="block text-sm mb-1">E-mail</label>
          <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="w-full rounded-lg border border-sacred-200 dark:border-sacred-700 bg-transparent px-3 py-2" />
        </div>
        <div>
          <label className="block text-sm mb-1">Senha (mín. 8 caracteres)</label>
          <input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="w-full rounded-lg border border-sacred-200 dark:border-sacred-700 bg-transparent px-3 py-2" />
        </div>
        <button disabled={loading} className="w-full rounded-full bg-sacred-600 py-2.5 text-white hover:bg-sacred-700 disabled:opacity-60">
          {loading ? 'A criar conta...' : 'Criar conta'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm">
        Já tens conta? <a href="/login" className="text-gold-600 dark:text-gold-400">Entra aqui</a>
      </p>
    </div>
  );
}
