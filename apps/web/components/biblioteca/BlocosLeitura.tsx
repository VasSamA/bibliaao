import { inline } from '../ConteudoEstudo';
import type { BlocoLeitura } from '@/lib/biblioteca';

/**
 * Apresenta o conteúdo estruturado de uma leitura. Usado no leitor público e na
 * pré-visualização da administração. Nunca interpreta HTML; o texto só aceita
 * **negrito** e *itálico*. O tamanho de letra herda do contentor (em `em`).
 */
export function BlocosLeitura({ blocos }: { blocos: BlocoLeitura[] }) {
  return (
    <div className="space-y-[1.1em] leading-[1.8] text-sacred-800 dark:text-parchment-100">
      {blocos.map((b, i) => {
        switch (b.tipo) {
          case 'titulo':
            return (
              <h2 key={i} className="pt-[0.6em] font-serif text-[1.45em] font-semibold leading-snug text-sacred-900 dark:text-parchment-50">
                {inline(b.texto)}
              </h2>
            );
          case 'pergunta':
            return (
              <div
                key={i}
                className="rounded-xl border border-gold-500/50 bg-parchment-100 px-[1.1em] py-[0.9em] dark:border-gold-400/40 dark:bg-sacred-800"
              >
                <p className="mb-1 text-[0.72em] font-bold uppercase tracking-[0.16em] text-gold-700 dark:text-gold-400">
                  Para reflectir
                </p>
                <p className="whitespace-pre-line font-medium text-sacred-900 dark:text-parchment-50">{inline(b.texto)}</p>
              </div>
            );
          case 'destaque':
            return (
              <p
                key={i}
                className="whitespace-pre-line rounded-lg bg-sacred-50 px-[1.1em] py-[0.8em] text-[0.95em] font-medium text-sacred-700 dark:bg-sacred-800/70 dark:text-parchment-100"
              >
                {inline(b.texto)}
              </p>
            );
          case 'citacao':
            return (
              <figure key={i} className="border-l-4 border-sacred-300 pl-[1em] dark:border-sacred-500">
                <blockquote className="whitespace-pre-line font-serif text-[1.12em] italic text-sacred-800 dark:text-parchment-100">
                  {inline(b.texto)}
                </blockquote>
                {b.fonte && (
                  <figcaption className="mt-1 text-[0.82em] text-sacred-500 dark:text-parchment-200">{b.fonte}</figcaption>
                )}
              </figure>
            );
          case 'biblico':
            return (
              <figure
                key={i}
                className="border-l-4 border-gold-500 bg-parchment-100 px-[1.1em] py-[0.8em] dark:bg-sacred-800"
              >
                <blockquote className="whitespace-pre-line font-serif text-[1.15em] italic text-sacred-900 dark:text-parchment-50">
                  {inline(b.texto)}
                </blockquote>
                {b.referencia && (
                  <figcaption className="mt-1 text-[0.8em] font-bold uppercase tracking-[0.12em] text-gold-700 dark:text-gold-400">
                    {b.referencia}
                  </figcaption>
                )}
              </figure>
            );
          case 'lista':
            return (
              <ul key={i} className="list-disc space-y-[0.35em] pl-[1.4em] marker:text-gold-600">
                {b.itens.map((item, j) => (
                  <li key={j}>{inline(item)}</li>
                ))}
              </ul>
            );
          case 'imagem':
            return (
              <figure key={i}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={b.url} alt={b.alt} loading="lazy" className="w-full rounded-xl object-cover" />
                {b.legenda && (
                  <figcaption className="mt-2 text-center text-[0.82em] text-sacred-500 dark:text-parchment-200">{b.legenda}</figcaption>
                )}
              </figure>
            );
          case 'paragrafo':
          default:
            return (
              <p key={i} className="whitespace-pre-line">
                {inline((b as { texto?: string }).texto ?? '')}
              </p>
            );
        }
      })}
    </div>
  );
}
