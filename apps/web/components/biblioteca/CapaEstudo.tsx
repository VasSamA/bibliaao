import { BookOpen } from 'lucide-react';

/**
 * Capa de um estudo.
 * - Com imagem: mostra-a inteira (object-contain), sem cortar o texto que as
 *   capas costumam ter (título, trimestre), em qualquer largura de ecrã.
 * - Sem imagem: capa decorativa com a paleta do site; o título fica sempre no
 *   texto ao lado, para não se repetir nem ser cortado.
 * `compacta` usa um formato mais baixo na capa decorativa (cartões da biblioteca).
 */
export function CapaEstudo({
  url,
  alt,
  sobretitulo,
  compacta = false,
  className = '',
}: {
  url: string | null;
  alt?: string | null;
  sobretitulo?: string | null;
  compacta?: boolean;
  className?: string;
}) {
  if (url) {
    return (
      <div className={`overflow-hidden rounded-xl bg-parchment-100 dark:bg-sacred-800 ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={alt ?? ''} loading="lazy" className="aspect-[3/4] h-full w-full object-contain" />
      </div>
    );
  }
  return (
    <div
      aria-hidden="true"
      className={`relative flex aspect-[3/4] w-full flex-col items-center justify-center gap-3 overflow-hidden rounded-xl bg-sacred-900 p-4 text-center ${
        compacta ? 'sm:aspect-[16/10]' : ''
      } ${className}`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 80% 15%, rgba(217,169,98,0.35), transparent 45%), radial-gradient(circle at 10% 90%, rgba(28,77,89,0.9), transparent 55%)',
      }}
    >
      <BookOpen className="h-1/4 w-1/4 text-gold-400" strokeWidth={1.25} />
      {sobretitulo && (
        // Nunca parte palavras a meio. Na capa pequena do telemóvel (cartões) o
        // período já aparece no texto ao lado, por isso não se repete aqui.
        <span
          className={`max-w-full text-[10px] font-bold uppercase leading-tight tracking-[0.12em] text-gold-400 [hyphens:none] [overflow-wrap:normal] ${
            compacta ? 'hidden sm:block' : ''
          }`}
        >
          {sobretitulo}
        </span>
      )}
    </div>
  );
}
