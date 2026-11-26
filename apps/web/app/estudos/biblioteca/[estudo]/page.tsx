import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CapaEstudo } from '@/components/biblioteca/CapaEstudo';
import { ContinuarALer } from '@/components/biblioteca/ContinuarALer';
import { EstadoVazio, Trilho } from '@/components/biblioteca/Trilho';
import {
  contemDia,
  getEstudo,
  hojeEmLuanda,
  hrefLeitura,
  hrefUnidade,
  intervalo,
  leituraDeHoje,
  nomeUnidade,
  periodoEdicao,
  plural,
  textoHoje,
} from '@/lib/biblioteca';

type Props = { params: { estudo: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { dados } = await getEstudo(params.estudo);
  if (!dados) return { title: 'Estudo não encontrado - Biblia.ao', robots: { index: false } };
  return {
    title: `${dados.title} - Biblioteca - Biblia.ao`,
    description: dados.description ?? dados.subtitle ?? undefined,
    openGraph: {
      title: dados.title,
      description: dados.description ?? undefined,
      ...(dados.coverImageUrl ? { images: [dados.coverImageUrl] } : {}),
    },
  };
}

export default async function EstudoPage({ params }: Props) {
  const { dados: estudo, erro } = await getEstudo(params.estudo);
  if (erro) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <EstadoVazio>Não foi possível carregar este estudo neste momento. Tente novamente dentro de instantes.</EstadoVazio>
      </div>
    );
  }
  if (!estudo) notFound();

  const hoje = hojeEmLuanda();
  const deHoje = leituraDeHoje(estudo.unidades, hoje);
  const primeiraUnidade = estudo.unidades.find((u) => u.leituras.length > 0);
  const primeira = primeiraUnidade ? { unidade: primeiraUnidade.slug, leitura: primeiraUnidade.leituras[0].slug } : null;
  const periodo = periodoEdicao(estudo);
  const datas = intervalo(estudo.startsOn, estudo.endsOn);

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
      <Trilho
        itens={[
          { href: '/estudos/biblioteca', texto: 'Biblioteca' },
          { href: `/estudos/biblioteca?colecao=${estudo.collection.slug}`, texto: estudo.collection.title },
          { texto: estudo.title },
        ]}
      />

      <header className="mt-8 grid gap-8 sm:grid-cols-[minmax(0,220px)_1fr] sm:items-start">
        <div className="mx-auto w-40 sm:w-full">
          <CapaEstudo url={estudo.coverImageUrl} alt={estudo.coverImageAlt} sobretitulo={periodo} />
        </div>
        <div className="min-w-0">
          {(periodo || datas) && (
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-gold-700 dark:text-gold-400">
              {[periodo, datas].filter(Boolean).join(' · ')}
            </p>
          )}
          <h1 className="break-words [hyphens:auto] font-serif text-3xl font-semibold leading-tight text-sacred-900 dark:text-parchment-50 sm:text-4xl">
            {estudo.title}
          </h1>
          {estudo.subtitle && <p className="mt-2 text-lg text-sacred-700 dark:text-parchment-100">{estudo.subtitle}</p>}
          {estudo.description && (
            <p className="mt-4 whitespace-pre-line leading-relaxed text-sacred-600 dark:text-parchment-200">{estudo.description}</p>
          )}
          <div className="mt-6 flex flex-wrap items-start gap-3">
            <ContinuarALer estudo={estudo.slug} primeira={primeira} />
            {deHoje && (
              <Link
                href={hrefLeitura(estudo.slug, deHoje.unidade, deHoje.leitura.slug)}
                className="inline-flex items-center justify-center rounded-full border border-gold-500 px-6 py-3 text-sm font-semibold text-sacred-800 hover:bg-gold-500 hover:text-sacred-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:text-parchment-50"
              >
                {textoHoje(estudo.unitLabel)}
              </Link>
            )}
          </div>
        </div>
      </header>

      <section aria-labelledby="unidades" className="mt-14">
        <h2 id="unidades" className="mb-4 font-serif text-2xl font-semibold text-sacred-900 dark:text-parchment-50">
          {plural(estudo.unitLabel, 2)}
        </h2>
        {estudo.unidades.length === 0 ? (
          <EstadoVazio>Este estudo ainda não tem conteúdo publicado. Volte em breve.</EstadoVazio>
        ) : (
          <ol className="divide-y divide-sacred-100 overflow-hidden rounded-2xl border border-sacred-100 dark:divide-sacred-700 dark:border-sacred-700">
            {estudo.unidades.map((u) => {
              const atual = contemDia(u.startsOn, u.endsOn, hoje);
              const datasU = intervalo(u.startsOn, u.endsOn);
              return (
                <li key={u.slug}>
                  <Link
                    href={hrefUnidade(estudo.slug, u.slug)}
                    aria-current={atual ? 'date' : undefined}
                    className={`flex items-start gap-4 p-4 hover:bg-parchment-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold-500 dark:hover:bg-sacred-800 sm:p-5 ${
                      atual ? 'bg-parchment-100 dark:bg-sacred-800/70' : ''
                    }`}
                  >
                    <span className="w-16 shrink-0 pt-1 text-xs font-bold uppercase tracking-[0.12em] text-gold-700 dark:text-gold-400">
                      {nomeUnidade(estudo.unitLabel, u.number)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-serif text-lg font-semibold text-sacred-900 dark:text-parchment-50">{u.title}</span>
                        {atual && (
                          <span className="rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sacred-900">
                            Em curso
                          </span>
                        )}
                      </span>
                      {u.summary && (
                        <span className="mt-1 line-clamp-2 block text-sm text-sacred-600 dark:text-parchment-200">{u.summary}</span>
                      )}
                      <span className="mt-1 block text-xs text-sacred-400 dark:text-parchment-200">
                        {[datasU, `${u.leituras.length} ${plural(estudo.readingLabel, u.leituras.length).toLowerCase()}`]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {estudo.credits && (
        <section aria-labelledby="creditos" className="mt-12 rounded-xl border border-sacred-100 p-5 dark:border-sacred-700">
          <h2 id="creditos" className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-gold-700 dark:text-gold-400">
            Créditos e fontes
          </h2>
          <p className="whitespace-pre-line text-sm text-sacred-700 dark:text-parchment-100">{estudo.credits}</p>
        </section>
      )}
    </div>
  );
}
