import Link from 'next/link';

const NAV = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/conteudos', label: 'Conteúdos' },
  { href: '/admin/biblioteca', label: 'Biblioteca de estudos' },
  { href: '/admin/biblioteca/propostas', label: 'Propostas da biblioteca' },
  { href: '/admin/utilizadores', label: 'Utilizadores' },
  { href: '/admin/igrejas', label: 'Igrejas' },
  { href: '/admin/recursos', label: 'Recursos' },
  { href: '/admin/comentarios', label: 'Comentários' },
  { href: '/admin/relatorios', label: 'Relatórios' },
  { href: '/admin/configuracoes', label: 'Configurações' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="painel-admin mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 lg:flex-row lg:gap-8 lg:py-10">
      <aside className="lg:w-56 lg:shrink-0">
        <p className="mb-3 font-serif text-lg font-semibold lg:mb-4">Painel Administrativo</p>
        <nav aria-label="Painel administrativo" className="-mx-1 flex gap-1 overflow-x-auto pb-1 text-sm lg:mx-0 lg:block lg:space-y-1 lg:overflow-visible">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="block shrink-0 whitespace-nowrap rounded-lg px-3 py-2 hover:bg-sacred-100 dark:hover:bg-sacred-800">
              {n.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
