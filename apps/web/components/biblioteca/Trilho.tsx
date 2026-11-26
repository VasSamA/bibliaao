import Link from 'next/link';

/** Trilho de navegação (breadcrumb). O último elemento é a página actual. */
export function Trilho({ itens }: { itens: Array<{ href?: string; texto: string }> }) {
  return (
    <nav aria-label="Localização" className="text-sm">
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sacred-500 dark:text-parchment-200">
        {itens.map((item, i) => (
          <li key={i} className="flex min-w-0 max-w-full items-center gap-1.5">
            {i > 0 && <span aria-hidden="true" className="text-sacred-300 dark:text-sacred-500">/</span>}
            {item.href ? (
              <Link href={item.href} className="truncate font-medium text-sacred-700 hover:text-gold-600 dark:text-parchment-100 dark:hover:text-gold-400 max-w-[14rem] sm:max-w-[22rem]" title={item.texto}>
                {item.texto}
              </Link>
            ) : (
              <span aria-current="page" className="line-clamp-1">
                {item.texto}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function EstadoVazio({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="status"
      className="rounded-xl border border-dashed border-sacred-200 p-8 text-center text-sacred-500 dark:border-sacred-700 dark:text-parchment-200"
    >
      {children}
    </div>
  );
}
