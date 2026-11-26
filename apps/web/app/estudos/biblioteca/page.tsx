import Link from 'next/link';
import { CapaEstudo } from '@/components/biblioteca/CapaEstudo';
import { EmCurso } from '@/components/biblioteca/EmCurso';
import { EstadoVazio, Trilho } from '@/components/biblioteca/Trilho';
import { getBiblioteca, hrefEstudo, intervalo, periodoEdicao, plural, type EstudoResumo } from '@/lib/biblioteca';

export const metadata = {
  title: 'Biblioteca de estudos - Biblia.ao',
  description: 'Lições, séries bíblicas e leituras organizadas, para ler um dia de cada vez.',
};

// Pesquisa e filtros só aparecem quando há conteúdo que os justifique.
const MIN_ESTUDOS_PARA_PESQUISA = 6;
const MIN_COLECOES_PARA_FILTRO = 2;

function Cartao({ estudo }: { estudo: EstudoResumo }) {
  const periodo = periodoEdicao(estudo);
  const datas = intervalo(estudo.startsOn, estudo.endsOn);
  const n = estudo.unidadesPublicadas ?? 0;
  return (
    <Link
      href={hrefEstudo(estudo.slug)}
      className="group flex gap-4 rounded-2xl border border-sacred-100 p-3 transition-shadow hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:border-sacred-700 sm:flex-col sm:p-4"
    >
      <div className="w-24 shrink-0 sm:w-full">
        <CapaEstudo url={estudo.coverImageUrl} alt={estudo.coverImageAlt} sobretitulo={periodo} compacta />
      </div>
      <div className="flex min-w-0 flex-1 flex-col" lang="pt">
        {periodo && (
          <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.15em] text-gold-700 dark:text-gold-400">{periodo}</p>
        )}
        <h3 className="break-words font-serif text-lg font-semibold leading-snug [hyphens:auto] text-sacred-900 group-hover:text-gold-600 dark:text-parchment-50 dark:group-hover:text-gold-400 sm:text-xl">
          {estudo.title}
        </h3>
        {estudo.subtitle && <p className="mt-0.5 text-sm text-sacred-700 dark:text-parchment-100">{estudo.subtitle}</p>}
        {estudo.description && (
          <p className="mt-2 line-clamp-3 text-sm text-sacred-600 dark:text-parchment-200">{estudo.description}</p>
        )}
        <p className="mt-auto pt-3 text-xs text-sacred-400 dark:text-parchment-200">
          {[datas, n > 0 ? `${n} ${plural(estudo.unitLabel, n).toLowerCase()}` : null]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
    </Link>
  );
}

export default async function BibliotecaPage({ searchParams }: { searchParams: { q?: string; colecao?: string } }) {
  const q = searchParams.q?.trim().slice(0, 100) || undefined;
  const colecao = searchParams.colecao?.trim() || undefined;
  const filtrado = Boolean(q || colecao);

  const [{ dados: tudo, erro }, filtradoRes] = await Promise.all([
    getBiblioteca(),
    filtrado ? getBiblioteca({ q, colecao }) : Promise.resolve(null),
  ]);
  const vista = filtrado ? filtradoRes?.dados : tudo;
  const falhou = erro || (filtrado && filtradoRes?.erro);

  const mostrarPesquisa = (tudo?.totalEstudos ?? 0) >= MIN_ESTUDOS_PARA_PESQUISA || Boolean(q);
  const mostrarFiltro = (tudo?.totalColecoes ?? 0) >= MIN_COLECOES_PARA_FILTRO;
  const estudosVisiveis = tudo?.colecoes.flatMap((c) => c.estudos.map((e) => e.slug)) ?? [];

  const chip = (ativo: boolean) =>
    `rounded-full border px-4 py-1.5 text-xs font-semibold ${
      ativo
        ? 'border-sacred-700 bg-sacred-700 text-white dark:border-gold-500 dark:bg-gold-500 dark:text-sacred-900'
        : 'border-sacred-200 text-sacred-700 hover:border-gold-500 dark:border-sacred-600 dark:text-parchment-100'
    }`;
  const comFiltros = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const todos = { q, colecao, ...extra };
    for (const [k, v] of Object.entries(todos)) if (v) p.set(k, v);
    const s = p.toString();
    return `/estudos/biblioteca${s ? `?${s}` : ''}`;
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
      <Trilho itens={[{ href: '/estudos', texto: 'Estudos e Reflexões' }, { texto: 'Biblioteca' }]} />
      <header className="mb-8 mt-6 max-w-2xl">
        <h1 className="font-serif text-3xl font-semibold text-sacred-900 dark:text-parchment-50 sm:text-4xl">
          Biblioteca de estudos
        </h1>
        <p className="mt-3 text-sacred-600 dark:text-parchment-200">
          Lições, séries bíblicas e leituras organizadas, para ler um dia de cada vez.
        </p>
      </header>

      <EmCurso estudosVisiveis={estudosVisiveis} />

      {(mostrarPesquisa || mostrarFiltro) && !erro && (
        <div className="mb-10 space-y-4">
          {mostrarPesquisa && (
            <form action="/estudos/biblioteca" method="get" role="search" className="flex max-w-xl gap-2">
              {colecao && <input type="hidden" name="colecao" value={colecao} />}
              <label htmlFor="pesquisa-biblioteca" className="sr-only">
                Pesquisar estudos
              </label>
              <input
                id="pesquisa-biblioteca"
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Pesquisar estudos"
                className="min-w-0 flex-1 rounded-full border border-sacred-200 bg-white px-4 py-2 text-sm text-sacred-900 placeholder:text-sacred-400 focus:border-gold-500 focus:outline-none dark:border-sacred-600 dark:bg-sacred-800 dark:text-parchment-50"
              />
              <button className="rounded-full bg-sacred-700 px-5 py-2 text-sm font-semibold text-white hover:bg-sacred-600 dark:bg-gold-500 dark:text-sacred-900">
                Pesquisar
              </button>
            </form>
          )}
          {mostrarFiltro && (
            <nav aria-label="Filtrar por colecção" className="flex flex-wrap gap-2">
              <Link href={comFiltros({ colecao: undefined })} aria-current={!colecao ? 'true' : undefined} className={chip(!colecao)}>
                Todas
              </Link>
              {tudo!.colecoes.map((c) => (
                <Link
                  key={c.slug}
                  href={comFiltros({ colecao: c.slug })}
                  aria-current={colecao === c.slug ? 'true' : undefined}
                  className={chip(colecao === c.slug)}
                >
                  {c.title}
                </Link>
              ))}
            </nav>
          )}
        </div>
      )}

      {falhou ? (
        <EstadoVazio>Não foi possível carregar a biblioteca neste momento. Tente novamente dentro de instantes.</EstadoVazio>
      ) : !vista || vista.colecoes.length === 0 ? (
        <EstadoVazio>
          {filtrado ? (
            <>
              {q ? <>Nenhum estudo corresponde a «{q}».</> : 'Não há estudos publicados nesta colecção.'}{' '}
              <Link href="/estudos/biblioteca" className="font-semibold underline">
                Ver toda a biblioteca
              </Link>
            </>
          ) : (
            'Ainda não há estudos publicados na biblioteca. Volte em breve.'
          )}
        </EstadoVazio>
      ) : (
        <div className="space-y-14">
          {vista.colecoes.map((c) => (
            <section key={c.slug} aria-labelledby={`colecao-${c.slug}`}>
              <div className="mb-5 border-b border-sacred-100 pb-3 dark:border-sacred-700">
                <h2 id={`colecao-${c.slug}`} className="font-serif text-2xl font-semibold text-sacred-900 dark:text-parchment-50">
                  {c.title}
                </h2>
                {c.description && <p className="mt-1 text-sm text-sacred-600 dark:text-parchment-200">{c.description}</p>}
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {c.estudos.map((e) => (
                  <Cartao key={e.slug} estudo={e} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
