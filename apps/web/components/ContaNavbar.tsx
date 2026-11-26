'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { terminarSessao } from '@/lib/api';
import { EVENTO_SESSAO, K_ACESSO, temSessao } from '@/lib/sessao';

/** «Entrar» ou «A minha conta» + «Sair», conforme a sessão neste navegador (actualiza entre separadores). */
export function ContaNavbar() {
  const router = useRouter();
  const [sessao, setSessao] = useState(false);

  useEffect(() => {
    const ver = () => setSessao(temSessao());
    ver();
    const porStorage = (e: StorageEvent) => (e.key === null || e.key === K_ACESSO) && ver();
    window.addEventListener(EVENTO_SESSAO, ver);
    window.addEventListener('storage', porStorage);
    return () => {
      window.removeEventListener(EVENTO_SESSAO, ver);
      window.removeEventListener('storage', porStorage);
    };
  }, []);

  const classe =
    'hidden sm:inline-flex rounded-full border border-sacred-600 px-4 py-1.5 text-sm text-sacred-700 dark:text-parchment-100 dark:border-gold-400 hover:bg-sacred-600 hover:text-white dark:hover:bg-gold-500 transition-colors';

  if (!sessao) {
    return (
      <Link href="/login" className={classe}>
        Entrar
      </Link>
    );
  }
  return (
    <span className="hidden items-center gap-2 sm:inline-flex">
      <Link href="/perfil" className={classe.replace('hidden sm:inline-flex', 'inline-flex')}>
        A minha conta
      </Link>
      <button
        type="button"
        onClick={async () => {
          await terminarSessao();
          router.push('/');
          router.refresh();
        }}
        className="rounded-full px-3 py-1.5 text-sm text-sacred-600 hover:text-gold-600 dark:text-parchment-200"
      >
        Sair
      </button>
    </span>
  );
}
