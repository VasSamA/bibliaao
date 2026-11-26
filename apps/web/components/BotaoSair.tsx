'use client';

import { useRouter } from 'next/navigation';
import { terminarSessao } from '@/lib/api';

export function BotaoSair() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await terminarSessao();
        router.push('/login');
      }}
      className="rounded-full border border-sacred-200 px-5 py-2 text-sm font-semibold hover:border-gold-500 dark:border-sacred-600"
    >
      Terminar sessão
    </button>
  );
}
