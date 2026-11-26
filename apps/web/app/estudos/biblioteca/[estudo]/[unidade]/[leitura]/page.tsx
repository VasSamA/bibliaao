import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BlocosLeitura } from '@/components/biblioteca/BlocosLeitura';
import { LeitorCliente } from '@/components/biblioteca/LeitorCliente';
import { EstadoVazio, Trilho } from '@/components/biblioteca/Trilho';
import {
  dataLonga,
  getLeitura,
  hrefEstudo,
  hrefLeitura,
  hrefUnidade,
  nomeUnidade,
  type LeituraVizinha,
} from '@/lib/biblioteca';
import { getLivrosPadrao, hrefDaReferencia } from '@/lib/estudos';

type Props = { params: { estudo: string; unidade: string; leitura: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { dados } = await getLeitura(params.estudo, params.unidade, params.leitura);
  if (!dados) return { title: 'Leitura não encontrada - Biblia.ao', robots: { index: false } };
  const nome = nomeUnidade(dados.estudo.unitLabel, dados.unidade.number);
  return {
    title: `${dados.leitura.title} - ${nome} - ${dados.estudo.title} - Biblia.ao`,
    description: `${dados.estudo.title}, ${nome}: ${dados.unidade.title}`,
    openGraph: {
      title: dados.leitura.title,
      ...(dados.leitura.coverImageUrl ? { images: [dados.leitura.coverImageUrl] } : {}),
    },
  };
}

function hrefVizinha(estudo: string, v: LeituraVizinha) {
  return v ? hrefLeitura(estudo, v.unidade.slug, v.slug) : null;
}

export default async function LeituraPage({ params }: Props) {
  const { dados, erro } = await getLeitura(params.estudo, params.unidade, params.leitura);
  if (erro) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <EstadoVazio>Não foi possível carregar esta leitura neste momento. Tente novamente dentro de instantes.</EstadoVazio>
      </div>
    );
  }
  if (!dados) notFound();

  const { estudo, unidade, leitura, posicao, anterior, seguinte } = dados;
  const nome = nomeUnidade(estudo.unitLabel, unidade.number);
  const data = dataLonga(leitura.date, true);
  const hrefAnterior = hrefVizinha(estudo.slug, anterior);
  const hrefSeguinte = hrefVizinha(estudo.slug, seguinte);
  const indice = hrefUnidade(estudo.slug, unidade.slug);

  const referencias = leitura.references.flatMap((r) => r.split(';').map((x) => x.trim()).filter(Boolean));
  const livros = referencias.length || leitura.memoryVerseReference ? await getLivrosPadrao() : null;
  const linkRef = (ref: string) => (livros ? hrefDaReferencia(ref, livros.versao, livros.livros) : null);

  return (
    <article className="leitor-diario mx-auto max-w-2xl px-4 pt-10 sm:pb-16 sm:pt-14">
      <Trilho
        itens={[
          { href: '/estudos/biblioteca', texto: 'Biblioteca' },
          { href: hrefEstudo(estudo.slug), texto: estudo.title },
          { href: indice, texto: nome },
          { texto: leitura.label ?? leitura.title },
        ]}
      />

      <header className="mt-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gold-700 dark:text-gold-400">
          {nome} · {estudo.readingLabel} {posicao.indice} de {posicao.total}
        </p>
        {(leitura.label || data) && (
          <p className="mt-2 text-sm font-medium text-sacred-600 dark:text-parchment-200">
            {/* Evita "Terça-feira · Terça-feira, 24 de ..." quando o rótulo já é o dia da semana. */}
            {data && leitura.label && data.startsWith(leitura.label)
              ? data
              : [leitura.label, data].filter(Boolean).join(' · ')}
          </p>
        )}
        <h1 className="break-words [hyphens:auto] mt-2 font-serif text-3xl font-semibold leading-tight text-sacred-900 dark:text-parchment-50 sm:text-4xl">
          {leitura.title}
        </h1>
      </header>

      <details className="group mt-6 rounded-xl border border-sacred-100 dark:border-sacred-700">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-sacred-700 marker:hidden dark:text-parchment-100 [&::-webkit-details-marker]:hidden">
          <span>
            Índice: {nome} · {unidade.title}
          </span>
          <span aria-hidden="true" className="transition-transform group-open:rotate-180">▾</span>
        </summary>
        <ol className="border-t border-sacred-100 py-1 dark:border-sacred-700">
          {unidade.leituras.map((l, i) => {
            const atual = l.slug === leitura.slug;
            return (
              <li key={l.slug}>
                <Link
                  href={hrefLeitura(estudo.slug, unidade.slug, l.slug)}
                  aria-current={atual ? 'page' : undefined}
                  className={`flex gap-3 px-4 py-2 text-sm hover:bg-parchment-100 dark:hover:bg-sacred-800 ${
                    atual ? 'font-semibold text-sacred-900 dark:text-gold-400' : 'text-sacred-600 dark:text-parchment-200'
                  }`}
                >
                  <span className="w-5 shrink-0 text-right text-sacred-400">{i + 1}</span>
                  <span>{[...new Set([l.label, l.title])].filter(Boolean).join(' · ')}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </details>

      <div className="mt-8">
        <LeitorCliente
          readingId={leitura.id}
          estudo={estudo.slug}
          estudoTitulo={estudo.title}
          unidade={unidade.slug}
          unidadeTitulo={`${nome}: ${unidade.title}`}
          leitura={leitura.slug}
          leituraTitulo={leitura.title}
          leituraRotulo={leitura.label}
          hrefAnterior={hrefAnterior}
          hrefSeguinte={hrefSeguinte}
        >
          {leitura.coverImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={leitura.coverImageUrl} alt={leitura.coverImageAlt ?? ''} className="mb-8 w-full rounded-xl object-cover" />
          )}

          {leitura.memoryVerseText && (
            <figure className="mb-8 rounded-xl bg-sacred-900 px-[1.3em] py-[1.1em] text-white">
              <p className="mb-2 text-[0.68em] font-bold uppercase tracking-[0.18em] text-gold-400">Verso para memorizar</p>
              <blockquote className="font-serif text-[1.2em] italic leading-relaxed">{leitura.memoryVerseText}</blockquote>
              {leitura.memoryVerseReference && (
                <figcaption className="mt-2 text-[0.85em] font-semibold text-gold-400">
                  {linkRef(leitura.memoryVerseReference) ? (
                    <Link href={linkRef(leitura.memoryVerseReference)!} className="underline-offset-2 hover:underline">
                      {leitura.memoryVerseReference}
                    </Link>
                  ) : (
                    leitura.memoryVerseReference
                  )}
                </figcaption>
              )}
            </figure>
          )}

          {referencias.length > 0 && (
            <section aria-labelledby="refs" className="mb-8">
              <h2 id="refs" className="mb-2 text-[0.68em] font-bold uppercase tracking-[0.18em] text-gold-700 dark:text-gold-400">
                Leitura bíblica
              </h2>
              <ul className="flex flex-wrap gap-2">
                {referencias.map((ref) => {
                  const href = linkRef(ref);
                  const classe =
                    'inline-block rounded-full border px-3 py-1 text-[0.82em] font-medium text-sacred-700 dark:text-parchment-100';
                  return (
                    <li key={ref}>
                      {href ? (
                        <Link href={href} className={`${classe} border-sacred-200 hover:border-gold-500 hover:text-gold-600 dark:border-sacred-600`}>
                          {ref}
                        </Link>
                      ) : (
                        <span className={`${classe} border-sacred-100 dark:border-sacred-700`}>{ref}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {leitura.content.length > 0 ? (
            <BlocosLeitura blocos={leitura.content} />
          ) : (
            <EstadoVazio>Esta leitura ainda não tem texto.</EstadoVazio>
          )}
        </LeitorCliente>
      </div>

      <nav aria-label="Navegação entre leituras" className="mt-12 grid gap-3 sm:grid-cols-2">
        {anterior ? (
          <Link
            href={hrefAnterior!}
            rel="prev"
            className="rounded-xl border border-sacred-100 p-4 hover:border-gold-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:border-sacred-700"
          >
            <span className="block text-xs font-semibold text-sacred-500 dark:text-parchment-200">← Leitura anterior</span>
            <span className="mt-1 block font-medium text-sacred-900 dark:text-parchment-50">
              {anterior.mudaDeUnidade && `${nomeUnidade(estudo.unitLabel, anterior.unidade.number)} · `}
              {anterior.label ?? anterior.title}
            </span>
          </Link>
        ) : (
          <span className="hidden sm:block" />
        )}
        {seguinte ? (
          <Link
            href={hrefSeguinte!}
            rel="next"
            className="rounded-xl bg-sacred-700 p-4 text-right text-white hover:bg-sacred-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:bg-gold-500 dark:text-sacred-900 dark:hover:bg-gold-400"
          >
            <span className="block text-xs font-semibold opacity-80">
              {seguinte.mudaDeUnidade ? `Continuar: ${nomeUnidade(estudo.unitLabel, seguinte.unidade.number)}` : 'Próxima leitura'} →
            </span>
            <span className="mt-1 block font-medium">
              {seguinte.mudaDeUnidade ? seguinte.unidade.title : seguinte.label ?? seguinte.title}
            </span>
          </Link>
        ) : (
          <div className="rounded-xl border border-dashed border-sacred-200 p-4 text-sm text-sacred-600 dark:border-sacred-700 dark:text-parchment-200 sm:text-right">
            Chegou à última leitura publicada.{' '}
            <Link href={hrefEstudo(estudo.slug)} className="font-semibold underline">
              Voltar ao estudo
            </Link>
          </div>
        )}
      </nav>

      {estudo.credits && (
        <p className="mt-10 whitespace-pre-line border-t border-sacred-100 pt-4 text-xs text-sacred-500 dark:border-sacred-700 dark:text-parchment-200">
          {estudo.credits}
        </p>
      )}

      {/* Barra no telemóvel (anterior, índice, próxima): fica no fundo do ecrã
          enquanto se lê e pára no fim do artigo, sem tapar o rodapé. */}
      <nav
        aria-label="Navegação rápida"
        className="sticky bottom-0 z-40 -mx-4 mt-10 grid grid-cols-3 border-t border-sacred-100 bg-parchment-50/95 text-sm backdrop-blur dark:border-sacred-700 dark:bg-sacred-900/95 sm:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {hrefAnterior ? (
          <Link href={hrefAnterior} className="px-3 py-3 text-left font-medium text-sacred-700 dark:text-parchment-100">
            ← Anterior
          </Link>
        ) : (
          <span className="px-3 py-3 text-left text-sacred-300 dark:text-sacred-600" aria-hidden="true">← Anterior</span>
        )}
        <Link href={indice} className="px-3 py-3 text-center font-semibold text-sacred-900 dark:text-gold-400">
          Índice
        </Link>
        {hrefSeguinte ? (
          <Link href={hrefSeguinte} className="px-3 py-3 text-right font-medium text-sacred-700 dark:text-parchment-100">
            Próxima →
          </Link>
        ) : (
          <span className="px-3 py-3 text-right text-sacred-300 dark:text-sacred-600" aria-hidden="true">Próxima →</span>
        )}
      </nav>
    </article>
  );
}
