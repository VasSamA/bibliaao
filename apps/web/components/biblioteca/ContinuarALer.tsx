'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { hrefLeitura } from '@/lib/biblioteca';
import { obterProgresso, type ProgressoLocal } from './progresso';

/**
 * Botão principal da página do estudo: «Continuar a ler» quando há progresso
 * (no dispositivo ou na conta), senão «Começar a ler» na primeira leitura.
 */
export function ContinuarALer({
  estudo,
  primeira,
  className = '',
}: {
  estudo: string;
  primeira: { unidade: string; leitura: string } | null;
  className?: string;
}) {
  const [progresso, setProgresso] = useState<ProgressoLocal | null>(null);

  useEffect(() => {
    let ativo = true;
    obterProgresso(estudo).then((p) => ativo && setProgresso(p));
    return () => {
      ativo = false;
    };
  }, [estudo]);

  const base =
    'inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2';

  if (progresso) {
    return (
      <div className={`flex flex-col gap-1 ${className}`}>
        <Link
          href={hrefLeitura(estudo, progresso.unidade, progresso.leitura)}
          className={`${base} bg-sacred-700 text-white hover:bg-sacred-600 dark:bg-gold-500 dark:text-sacred-900 dark:hover:bg-gold-400`}
        >
          Continuar a ler
        </Link>
        <span className="text-xs text-sacred-500 dark:text-parchment-200">
          {[progresso.unidadeTitulo, progresso.leituraRotulo ?? progresso.leituraTitulo].filter(Boolean).join(' · ')}
        </span>
      </div>
    );
  }
  if (!primeira) return null;
  return (
    <Link
      href={hrefLeitura(estudo, primeira.unidade, primeira.leitura)}
      className={`${base} bg-sacred-700 text-white hover:bg-sacred-600 dark:bg-gold-500 dark:text-sacred-900 dark:hover:bg-gold-400 ${className}`}
    >
      Começar a ler
    </Link>
  );
}
