'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api';
import {
  AcoesItem,
  Aviso,
  Campo,
  EstadoBadge,
  mensagemGuardar,
  botao,
  botaoPrimario,
  campo,
  mensagem,
  slugify,
  useDados,
  type Estado,
} from '@/components/admin/biblioteca';

type Colecao = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  status: Estado;
  version: number;
  studies: Array<{
    id: string;
    slug: string;
    title: string;
    subtitle: string | null;
    status: Estado;
    year: number | null;
    quarter: number | null;
    _count: { units: number };
  }>;
};

function EditarColecao({ c, aoGuardar }: { c: Colecao; aoGuardar: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState({ title: c.title, slug: c.slug, description: c.description ?? '' });
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  if (!aberto) {
    return (
      <button type="button" className={botao} onClick={() => setAberto(true)}>
        Editar
      </button>
    );
  }
  return (
    <form
      className="mt-3 grid w-full gap-3 rounded-xl bg-parchment-100 p-4 dark:bg-sacred-800 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          const r = await api.patch<{ resultado: string }>(`/biblioteca/admin/colecoes/${c.id}`, {
            title: f.title,
            slug: f.slug,
            description: f.description.trim() || null,
            version: c.version,
          });
          setMsg(r?.resultado === 'aplicada' ? { tipo: 'ok', texto: 'Colecção guardada.' } : mensagemGuardar(r, 'A versão'));
          aoGuardar();
        } catch (err) {
          setMsg({ tipo: 'erro', texto: mensagem(err) });
        }
      }}
    >
      {c.status === 'PUBLICADO' && (
        <p className="text-xs text-sacred-600 sm:col-span-2 dark:text-parchment-200">
          Colecção publicada: as alterações ficam em proposta até um moderador aprovar.
        </p>
      )}
      <Campo rotulo="Título">
        <input required className={campo} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      </Campo>
      <Campo rotulo="Endereço (slug)">
        <input required className={campo} value={f.slug} onChange={(e) => setF({ ...f, slug: slugify(e.target.value) })} />
      </Campo>
      <div className="sm:col-span-2">
        <Campo rotulo="Descrição">
          <textarea rows={2} className={campo} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Campo>
      </div>
      {msg && <div className="sm:col-span-2"><Aviso tipo={msg.tipo}>{msg.texto}</Aviso></div>}
      <div className="flex gap-2 sm:col-span-2">
        <button className={botaoPrimario}>{c.status === 'PUBLICADO' ? 'Guardar proposta' : 'Guardar'}</button>
        <button type="button" className={botao} onClick={() => setAberto(false)}>
          Fechar
        </button>
      </div>
    </form>
  );
}

function NovaColecao({ aoCriar }: { aoCriar: () => void }) {
  const [titulo, setTitulo] = useState('');
  const [slug, setSlug] = useState('');
  const [descricao, setDescricao] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    try {
      await api.post('/biblioteca/admin/colecoes', { title: titulo, slug: slug || slugify(titulo), description: descricao || undefined });
      setTitulo('');
      setSlug('');
      setDescricao('');
      aoCriar();
    } catch (err) {
      setErro(mensagem(err));
    }
  }
  return (
    <form onSubmit={criar} className="grid gap-3 rounded-2xl border border-dashed border-sacred-200 p-5 dark:border-sacred-700 sm:grid-cols-2">
      <p className="font-semibold sm:col-span-2">Nova colecção</p>
      <Campo rotulo="Título" ajuda="Ex.: Escola Sabatina, Estudos Bíblicos, Leitura em Grupo">
        <input required className={campo} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      </Campo>
      <Campo rotulo="Endereço (slug)" ajuda={`Por omissão: ${slugify(titulo) || '...'}`}>
        <input className={campo} value={slug} onChange={(e) => setSlug(slugify(e.target.value))} />
      </Campo>
      <div className="sm:col-span-2">
        <Campo rotulo="Descrição (opcional)">
          <textarea rows={2} className={campo} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </Campo>
      </div>
      {erro && <div className="sm:col-span-2"><Aviso>{erro}</Aviso></div>}
      <div className="sm:col-span-2">
        <button className={botaoPrimario}>Criar colecção</button>
      </div>
    </form>
  );
}

function NovoEstudo({ colecaoId, aoCriar }: { colecaoId: string; aoCriar: (id: string) => void }) {
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState({ title: '', slug: '', unitLabel: 'Lição', readingLabel: 'Leitura', year: '', quarter: '' });
  const [erro, setErro] = useState<string | null>(null);
  if (!aberto) {
    return (
      <button type="button" className={botao} onClick={() => setAberto(true)}>
        + Novo estudo ou edição
      </button>
    );
  }
  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    try {
      const r = await api.post<{ id: string }>('/biblioteca/admin/estudos', {
        collectionId: colecaoId,
        title: f.title,
        slug: f.slug || slugify(f.title),
        unitLabel: f.unitLabel,
        readingLabel: f.readingLabel,
        ...(f.year ? { year: Number(f.year) } : {}),
        ...(f.quarter ? { quarter: Number(f.quarter) } : {}),
      });
      aoCriar(r.id);
    } catch (err) {
      setErro(mensagem(err));
    }
  }
  return (
    <form onSubmit={criar} className="mt-3 grid gap-3 rounded-xl bg-parchment-100 p-4 dark:bg-sacred-800 sm:grid-cols-3">
      <div className="sm:col-span-2">
        <Campo rotulo="Título">
          <input required className={campo} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Campo>
      </div>
      <Campo rotulo="Endereço (slug)" ajuda={slugify(f.title) || undefined}>
        <input className={campo} value={f.slug} onChange={(e) => setF({ ...f, slug: slugify(e.target.value) })} />
      </Campo>
      <Campo rotulo="A unidade chama-se" ajuda="Lição, Semana, Capítulo, Tema...">
        <input required className={campo} value={f.unitLabel} onChange={(e) => setF({ ...f, unitLabel: e.target.value })} />
      </Campo>
      <Campo rotulo="Cada leitura chama-se" ajuda="Dia, Leitura...">
        <input required className={campo} value={f.readingLabel} onChange={(e) => setF({ ...f, readingLabel: e.target.value })} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Ano">
          <input type="number" className={campo} value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} />
        </Campo>
        <Campo rotulo="Trimestre">
          <select className={campo} value={f.quarter} onChange={(e) => setF({ ...f, quarter: e.target.value })}>
            <option value="">-</option>
            {[1, 2, 3, 4].map((q) => (
              <option key={q} value={q}>
                {q}.º
              </option>
            ))}
          </select>
        </Campo>
      </div>
      {erro && <div className="sm:col-span-3"><Aviso>{erro}</Aviso></div>}
      <div className="flex gap-2 sm:col-span-3">
        <button className={botaoPrimario}>Criar e editar</button>
        <button type="button" className={botao} onClick={() => setAberto(false)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export default function AdminBibliotecaPage() {
  const { dados: resposta, erro, carregando, recarregar } = useDados<{ colecoes: Colecao[]; pendentes: Record<string, number> }>(
    '/biblioteca/admin/colecoes',
  );
  const dados = resposta?.colecoes ?? null;
  const { dados: pendentes } = useDados<Array<{ id: string }>>('/biblioteca/admin/propostas?estado=PENDENTE');

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-2xl font-semibold">Biblioteca de estudos</h1>
        <p className="mt-1 max-w-2xl text-sm text-sacred-600 dark:text-parchment-200">
          Colecção → Estudo ou edição → Unidade → Leitura. Um conteúdo só aparece ao público quando ele e todos os níveis
          acima estão publicados. Alterações a conteúdo publicado (incluindo a ordem) ficam em proposta até um moderador
          aprovar. Publicar, despublicar e aprovar exige perfil de moderador ou superior; apagar, administrador.
        </p>
        <p className="mt-2 flex flex-wrap gap-4 text-sm">
          <Link href="/admin/biblioteca/propostas" className="font-semibold underline">
            Propostas de alteração{pendentes?.length ? ` (${pendentes.length} pendente${pendentes.length > 1 ? 's' : ''})` : ''}
          </Link>
          <Link href="/estudos/biblioteca" className="font-semibold underline">
            Ver a biblioteca pública
          </Link>
        </p>
      </div>

      {erro && <Aviso>{erro}</Aviso>}
      {carregando && !dados && <p className="text-sm text-sacred-500">A carregar...</p>}

      {dados && dados.length === 0 && <p className="text-sm text-sacred-500">Ainda não há colecções.</p>}

      {dados?.map((c) => (
        <section key={c.id} className="rounded-2xl border border-sacred-100 p-5 dark:border-sacred-700">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-semibold">
                {c.title} <EstadoBadge estado={c.status} />
              </h2>
              <p className="text-xs text-sacred-500">/{c.slug}</p>
              {c.description && <p className="mt-1 text-sm text-sacred-600 dark:text-parchment-200">{c.description}</p>}
            </div>
            <span className="flex flex-wrap gap-1.5">
              <AcoesItem
                tipo="colecoes"
                id={c.id}
                estado={c.status}
                irmaos={dados.map((x) => x.id)}
                aoMudar={recarregar}
                cascata="Publicar tudo"
              />
            </span>
            <EditarColecao c={c} aoGuardar={recarregar} />
          </div>

          <ul className="mt-4 divide-y divide-sacred-100 dark:divide-sacred-700">
            {c.studies.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <Link href={`/admin/biblioteca/estudos/${s.id}`} className="font-medium hover:text-gold-600">
                    {s.title}
                  </Link>{' '}
                  <EstadoBadge estado={s.status} />
                  <p className="text-xs text-sacred-500">
                    {[s.quarter && s.year ? `${s.quarter}.º trimestre de ${s.year}` : s.year, `${s._count.units} unidade(s)`]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <AcoesItem tipo="estudos" id={s.id} estado={s.status} irmaos={c.studies.map((x) => x.id)} aoMudar={recarregar} />
              </li>
            ))}
          </ul>
          <NovoEstudo colecaoId={c.id} aoCriar={(id) => (window.location.href = `/admin/biblioteca/estudos/${id}`)} />
        </section>
      ))}

      {!erro && <NovaColecao aoCriar={recarregar} />}
    </div>
  );
}
