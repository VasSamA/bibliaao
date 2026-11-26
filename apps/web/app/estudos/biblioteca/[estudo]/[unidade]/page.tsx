import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EstadoVazio, Trilho } from '@/components/biblioteca/Trilho';
import {
  dataLonga,
  diaISO,
  getUnidade,
  hojeEmLuanda,
  hrefEstudo,
  hrefLeitura,
  hrefUnidade,
  intervalo,
  nomeUnidade,
  textoHoje,
} from '@/lib/biblioteca';

type Props = { params: { estudo: string; unidade: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { dados } = await getUnidade(params.estudo, params.unidade);
  if (!dados) return { title: 'Não encontrado - Biblia.ao', robots: { index: false } };
  const nome = nomeUnidade(dados.estudo.unitLabel, dados.unidade.number);
  return {
    title: `${nome}: ${dados.unidade.title} - ${dados.estudo.title} - Biblia.ao`,
    description: dados.unidade.summary ?? undefined,
  };
}

export default async function UnidadePage({ params }: Props) {
  const { dados, erro } = await getUnidade(params.estudo, params.unidade);
  if (erro) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EstadoVazio>Não foi possível carregar este conteúdo neste momento. Tente novamente dentro de instantes.</EstadoVazio>
      </div>
    );
  }
  if (!dados) notFound();

  const { estudo, unidade, leituras, anterior, seguinte, posicao } = dados;
  const hoje = hojeEmLuanda();
  const deHoje = leituras.find((l) => diaISO(l.date) === hoje);
  const datas = intervalo(unidade.startsOn, unidade.endsOn);
  const nome = nomeUnidade(estudo.unitLabel, unidade.number);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
      <Trilho
        itens={[
          { href: '/estudos/biblioteca', texto: 'Biblioteca' },
          { href: hrefEstudo(estudo.slug), texto: estudo.title },
          { texto: nome },
        ]}
      />

      <header className="mt-8">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-gold-700 dark:text-gold-400">
          {[nome, posicao.total > 1 ? `${posicao.indice} de ${posicao.total}` : null, datas].filter(Boolean).join(' · ')}
        </p>
        <h1 className="break-words [hyphens:auto] font-serif text-3xl font-semibold leading-tight text-sacred-900 dark:text-parchment-50 sm:text-4xl">
          {unidade.title}
        </h1>
        {unidade.summary && (
          <p className="mt-4 whitespace-pre-line text-lg leading-relaxed text-sacred-600 dark:text-parchment-200">{unidade.summary}</p>
        )}
      </header>

      {unidade.coverImageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={unidade.coverImageUrl} alt={unidade.coverImageAlt ?? ''} className="mt-8 w-full rounded-xl object-cover" />
      )}

      {unidade.memoryVerseText && (
        <figure className="mt-8 rounded-xl bg-sacred-900 px-6 py-5 text-white">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-gold-400">Verso para memorizar</p>
          <blockquote className="font-serif text-xl italic leading-relaxed">{unidade.memoryVerseText}</blockquote>
          {unidade.memoryVerseReference && (
            <figcaption className="mt-2 text-sm font-semibold text-gold-400">{unidade.memoryVerseReference}</figcaption>
          )}
        </figure>
      )}

      {deHoje && (
        <Link
          href={hrefLeitura(estudo.slug, unidade.slug, deHoje.slug)}
          className="mt-8 flex items-center justify-between gap-4 rounded-xl border-2 border-gold-500 px-5 py-4 hover:bg-parchment-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:hover:bg-sacred-800"
        >
          <span>
            <span className="block font-semibold text-sacred-900 dark:text-parchment-50">{textoHoje(estudo.unitLabel)}</span>
            <span className="block text-sm text-sacred-600 dark:text-parchment-200">
              {[...new Set([deHoje.label, deHoje.title])].filter(Boolean).join(' · ')}
            </span>
          </span>
          <span aria-hidden="true" className="text-xl text-gold-600">→</span>
        </Link>
      )}

      <section aria-labelledby="leituras" className="mt-10">
        <h2 id="leituras" className="mb-4 font-serif text-2xl font-semibold text-sacred-900 dark:text-parchment-50">
          Índice
        </h2>
        {leituras.length === 0 ? (
          <EstadoVazio>Ainda não há leituras publicadas. Volte em breve.</EstadoVazio>
        ) : (
          <ol className="divide-y divide-sacred-100 overflow-hidden rounded-2xl border border-sacred-100 dark:divide-sacred-700 dark:border-sacred-700">
            {leituras.map((l, i) => {
              const eHoje = diaISO(l.date) === hoje;
              return (
                <li key={l.slug}>
                  <Link
                    href={hrefLeitura(estudo.slug, unidade.slug, l.slug)}
                    aria-current={eHoje ? 'date' : undefined}
                    className={`flex items-center gap-4 p-4 hover:bg-parchment-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold-500 dark:hover:bg-sacred-800 ${
                      eHoje ? 'bg-parchment-100 dark:bg-sacred-800/70' : ''
                    }`}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-sacred-200 text-xs font-bold text-sacred-600 dark:border-sacred-600 dark:text-parchment-100">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-gold-700 dark:text-gold-400">
                        {l.label ?? `${estudo.readingLabel} ${i + 1}`}
                        {eHoje && (
                          <span className="rounded-full bg-gold-500 px-2 py-0.5 text-[10px] tracking-wide text-sacred-900">Hoje</span>
                        )}
                      </span>
                      <span className="mt-0.5 block font-medium text-sacred-900 dark:text-parchment-50">{l.title}</span>
                      {l.date && (
                        <span className="block text-xs text-sacred-400 dark:text-parchment-200">{dataLonga(l.date)}</span>
                      )}
                    </span>
                    <span aria-hidden="true" className="text-sacred-300">→</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <nav aria-label={`${estudo.unitLabel} anterior e seguinte`} className="mt-12 grid gap-3 sm:grid-cols-2">
        {anterior ? (
          <Link
            href={hrefUnidade(estudo.slug, anterior.slug)}
            className="rounded-xl border border-sacred-100 p-4 hover:border-gold-500 dark:border-sacred-700"
          >
            <span className="block text-xs text-sacred-500 dark:text-parchment-200">← {nomeUnidade(estudo.unitLabel, anterior.number)}</span>
            <span className="font-medium text-sacred-900 dark:text-parchment-50">{anterior.title}</span>
          </Link>
        ) : (
          <span className="hidden sm:block" />
        )}
        {seguinte && (
          <Link
            href={hrefUnidade(estudo.slug, seguinte.slug)}
            className="rounded-xl border border-sacred-100 p-4 text-right hover:border-gold-500 dark:border-sacred-700"
          >
            <span className="block text-xs text-sacred-500 dark:text-parchment-200">{nomeUnidade(estudo.unitLabel, seguinte.number)} →</span>
            <span className="font-medium text-sacred-900 dark:text-parchment-50">{seguinte.title}</span>
          </Link>
        )}
      </nav>
    </div>
  );
}
