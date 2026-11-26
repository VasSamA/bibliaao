'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, guardarSessao } from '../../../lib/api';
import { caminhoSeguro } from '../../../lib/sessao';

/**
 * Regresso do início de sessão com Microsoft/Google. A API redirecciona para
 * aqui com um código de uso único (válido 2 minutos), trocado por uma sessão.
 * Os tokens nunca passam pelo endereço da página.
 */
function Externo() {
  const router = useRouter();
  const q = useSearchParams();
  const [erro, setErro] = useState<string | null>(null);
  const feito = useRef(false);

  useEffect(() => {
    if (feito.current) return;
    feito.current = true;
    const codigo = q.get('codigo');
    // Retira o código da barra de endereço e do histórico.
    window.history.replaceState(null, '', '/login/externo');
    if (!codigo) {
      setErro('Pedido de início de sessão inválido.');
      return;
    }
    api
      .post<{ accessToken: string; refreshToken: string; voltarA: string }>('/auth/externo/trocar', { codigo })
      .then((t) => {
        guardarSessao(t);
        router.replace(caminhoSeguro(t.voltarA));
      })
      .catch((e) => setErro(e instanceof Error ? e.message : 'Não foi possível concluir o início de sessão.'));
  }, [q, router]);

  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      {erro ? (
        <>
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {erro}
          </p>
          <Link href="/login" className="mt-6 inline-block font-semibold underline">
            Voltar a «Entrar»
          </Link>
        </>
      ) : (
        <p role="status" className="text-sacred-600 dark:text-parchment-200">
          A concluir o início de sessão...
        </p>
      )}
    </div>
  );
}

export default function LoginExternoPage() {
  return (
    <Suspense>
      <Externo />
    </Suspense>
  );
}
