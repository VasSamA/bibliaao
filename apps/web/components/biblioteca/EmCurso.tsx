'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { hrefLeitura } from '@/lib/biblioteca';
import { listaEmCurso, type ProgressoLocal } from './progresso';

/** Faixa «Continuar a ler» da biblioteca: só aparece se houver leituras em curso. */
export function EmCurso({ estudosVisiveis }: { estudosVisiveis: string[] }) {
  const [lista, setLista] = useState<ProgressoLocal[]>([]);

  useEffect(() => {
    let ativo = true;
    listaEmCurso().then((l) => ativo && setLista(l.filter((p) => estudosVisiveis.includes(p.estudo)).slice(0, 3)));
    return () => {
      ativo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estudosVisiveis.join('|')]);

  if (lista.length === 0) return null;
  return (
    <section aria-labelledby="em-curso" className="mb-10">
      <h2 id="em-curso" className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-gold-700 dark:text-gold-400">
        Continuar a ler
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {lista.map((p) => (
          <li key={p.estudo}>
            <Link
              href={hrefLeitura(p.estudo, p.unidade, p.leitura)}
              className="block rounded-xl border border-sacred-100 bg-white/60 p-4 hover:border-gold-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:border-sacred-700 dark:bg-sacred-800/40"
            >
              <span className="block text-xs text-sacred-500 dark:text-parchment-200">{p.estudoTitulo}</span>
              <span className="mt-1 block font-serif text-lg font-semibold text-sacred-900 dark:text-parchment-50">
                {p.leituraTitulo}
              </span>
              <span className="mt-1 block text-xs text-sacred-500 dark:text-parchment-200">
                {[p.unidadeTitulo, p.leituraRotulo].filter(Boolean).join(' · ')}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
