'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { diaISO, hrefLeitura, nomeUnidade, type BlocoLeitura } from '@/lib/biblioteca';
import { BlocosLeitura } from '@/components/biblioteca/BlocosLeitura';
import { utilizadorActual } from '@/lib/sessao';
import {
  AJUDA_TEXTO,
  AcoesItem,
  AvisoPropostas,
  mensagemGuardar,
  type Proposta,
  Aviso,
  Campo,
  CarregarImagem,
  EstadoBadge,
  botao,
  botaoPrimario,
  campo,
  mensagem,
  slugify,
  textoParaBlocos,
  useDados,
  type Estado,
} from '@/components/admin/biblioteca';

type LeituraAdmin = {
  id: string;
  slug: string;
  label: string | null;
  title: string;
  date: string | null;
  coverImageUrl: string | null;
  coverImageAlt: string | null;
  memoryVerseText: string | null;
  memoryVerseReference: string | null;
  references: string[];
  content: BlocoLeitura[];
  status: Estado;
  version: number;
  propostas: Proposta[];
  unit: {
    id: string;
    slug: string;
    title: string;
    number: number | null;
    status: Estado;
    study: { id: string; slug: string; title: string; status: Estado; unitLabel: string; readingLabel: string };
  };
};

const TIPOS: Array<{ tipo: BlocoLeitura['tipo']; nome: string }> = [
  { tipo: 'paragrafo', nome: 'Parágrafo' },
  { tipo: 'titulo', nome: 'Título' },
  { tipo: 'biblico', nome: 'Texto bíblico' },
  { tipo: 'pergunta', nome: 'Pergunta' },
  { tipo: 'citacao', nome: 'Citação' },
  { tipo: 'destaque', nome: 'Destaque' },
  { tipo: 'lista', nome: 'Lista' },
  { tipo: 'imagem', nome: 'Imagem' },
];

function novoBloco(tipo: BlocoLeitura['tipo']): BlocoLeitura {
  if (tipo === 'lista') return { tipo, itens: [''] };
  if (tipo === 'imagem') return { tipo, url: '', alt: '' };
  return { tipo, texto: '' } as BlocoLeitura;
}

function EditorBloco({ bloco, mudar }: { bloco: BlocoLeitura; mudar: (b: BlocoLeitura) => void }) {
  switch (bloco.tipo) {
    case 'lista':
      return (
        <Campo rotulo="Itens (um por linha)">
          <textarea
            rows={Math.max(3, bloco.itens.length)}
            className={campo}
            value={bloco.itens.join('\n')}
            onChange={(e) => mudar({ ...bloco, itens: e.target.value.split('\n') })}
          />
        </Campo>
      );
    case 'imagem':
      return (
        <div className="grid gap-2 sm:grid-cols-2">
          <Campo rotulo="Endereço da imagem">
            <input className={campo} value={bloco.url} onChange={(e) => mudar({ ...bloco, url: e.target.value })} placeholder="https://..." />
            <CarregarImagem aoCarregar={(url) => mudar({ ...bloco, url })} />
          </Campo>
          <Campo rotulo="Texto alternativo (obrigatório)">
            <input className={campo} value={bloco.alt} onChange={(e) => mudar({ ...bloco, alt: e.target.value })} />
          </Campo>
          <div className="sm:col-span-2">
            <Campo rotulo="Legenda (opcional)">
              <input className={campo} value={bloco.legenda ?? ''} onChange={(e) => mudar({ ...bloco, legenda: e.target.value || undefined })} />
            </Campo>
          </div>
        </div>
      );
    default:
      return (
        <div className="space-y-2">
          {bloco.tipo === 'biblico' && (
            <Campo rotulo="Referência">
              <input
                className={campo}
                value={bloco.referencia ?? ''}
                onChange={(e) => mudar({ ...bloco, referencia: e.target.value || undefined })}
                placeholder="Lucas 19:41-44"
              />
            </Campo>
          )}
          <Campo rotulo="Texto" ajuda="Aceita **negrito** e *itálico*.">
            <textarea
              rows={bloco.tipo === 'titulo' ? 1 : 4}
              className={campo}
              value={bloco.texto}
              onChange={(e) => mudar({ ...bloco, texto: e.target.value } as BlocoLeitura)}
            />
          </Campo>
          {bloco.tipo === 'citacao' && (
            <Campo rotulo="Fonte (opcional)">
              <input className={campo} value={bloco.fonte ?? ''} onChange={(e) => mudar({ ...bloco, fonte: e.target.value || undefined })} />
            </Campo>
          )}
        </div>
      );
  }
}

export default function AdminLeituraPage({ params }: { params: { id: string } }) {
  const { dados, erro, recarregar } = useDados<LeituraAdmin>(`/biblioteca/admin/leituras/${params.id}`);
  const [f, setF] = useState({ title: '', slug: '', label: '', date: '', coverImageUrl: '', coverImageAlt: '', memoryVerseText: '', memoryVerseReference: '', references: '' });
  const [blocos, setBlocos] = useState<BlocoLeitura[]>([]);
  const [importar, setImportar] = useState('');
  const [verImportar, setVerImportar] = useState(false);
  const [preVer, setPreVer] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  const [alterado, setAlterado] = useState(false);

  const [eu, setEu] = useState<string | null>(null);
  useEffect(() => setEu(utilizadorActual()), []);

  useEffect(() => {
    if (!dados) return;
    // Se este editor tem uma proposta pendente, o formulário mostra-a (não a versão publicada).
    const minha = dados.propostas?.find((p) => p.status === 'PENDENTE' && p.author.id === utilizadorActual());
    const v = { ...dados, ...((minha?.changes ?? {}) as Partial<LeituraAdmin>) };
    setF({
      title: v.title,
      slug: v.slug,
      label: v.label ?? '',
      date: diaISO(v.date) ?? '',
      coverImageUrl: v.coverImageUrl ?? '',
      coverImageAlt: v.coverImageAlt ?? '',
      memoryVerseText: v.memoryVerseText ?? '',
      memoryVerseReference: v.memoryVerseReference ?? '',
      references: (v.references ?? []).join('\n'),
    });
    setBlocos(Array.isArray(v.content) ? v.content : []);
    setAlterado(false);
  }, [dados]);

  // Aviso ao sair com alterações por guardar.
  useEffect(() => {
    const antes = (e: BeforeUnloadEvent) => {
      if (alterado) e.preventDefault();
    };
    window.addEventListener('beforeunload', antes);
    return () => window.removeEventListener('beforeunload', antes);
  }, [alterado]);

  if (erro) return <Aviso>{erro}</Aviso>;
  if (!dados) return <p className="text-sm text-sacred-500">A carregar...</p>;

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    setF({ ...f, [k]: e.target.value });
    setAlterado(true);
  };
  const mudarBlocos = (b: BlocoLeitura[]) => {
    setBlocos(b);
    setAlterado(true);
  };
  const mover = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= blocos.length) return;
    const n = [...blocos];
    [n[i], n[j]] = [n[j], n[i]];
    mudarBlocos(n);
  };

  async function guardar() {
    setMsg(null);
    const vazio = (v: string) => (v.trim() === '' ? null : v.trim());
    // Limpa linhas vazias das listas antes de enviar.
    const conteudo = blocos.map((b) => (b.tipo === 'lista' ? { ...b, itens: b.itens.filter((x) => x.trim()) } : b));
    try {
      const r = await api.patch<{ resultado: string }>(`/biblioteca/admin/leituras/${params.id}`, {
        version: dados!.version,
        title: f.title,
        slug: f.slug,
        label: vazio(f.label),
        date: vazio(f.date),
        coverImageUrl: vazio(f.coverImageUrl),
        coverImageAlt: vazio(f.coverImageAlt),
        memoryVerseText: vazio(f.memoryVerseText),
        memoryVerseReference: vazio(f.memoryVerseReference),
        references: f.references.split('\n').map((r) => r.trim()).filter(Boolean),
        content: conteudo,
      });
      setMsg(mensagemGuardar(r, 'A leitura'));
      setAlterado(false);
      recarregar();
    } catch (err) {
      setMsg({ tipo: 'erro', texto: mensagem(err) });
    }
  }

  const u = dados.unit;
  const visivel = dados.status === 'PUBLICADO' && u.status === 'PUBLICADO' && u.study.status === 'PUBLICADO';

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/admin/biblioteca/estudos/${u.study.id}`} className="text-sm text-sacred-500 hover:text-gold-600">
          ← {u.study.title} · {nomeUnidade(u.study.unitLabel, u.number)}: {u.title}
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-serif text-2xl font-semibold">
            {dados.title} <EstadoBadge estado={dados.status} />
          </h1>
          <span className="flex flex-wrap gap-2">
            <AcoesItem tipo="leituras" id={dados.id} estado={dados.status} aoMudar={recarregar} />
            {visivel && (
              <Link href={hrefLeitura(u.study.slug, u.slug, dados.slug)} target="_blank" className={botao}>
                Ver página pública
              </Link>
            )}
          </span>
        </div>
      </div>

      <AvisoPropostas publicado={dados.status === 'PUBLICADO'} propostas={dados.propostas ?? []} eu={eu} />

      <section className="grid gap-3 rounded-2xl border border-sacred-100 p-5 dark:border-sacred-700 sm:grid-cols-4">
        <Campo rotulo="Rótulo" ajuda="Ex.: Domingo, Leitura 1">
          <input className={campo} value={f.label} onChange={set('label')} />
        </Campo>
        <div className="sm:col-span-2">
          <Campo rotulo="Título">
            <input required className={campo} value={f.title} onChange={set('title')} />
          </Campo>
        </div>
        <Campo rotulo="Data (opcional)">
          <input type="date" className={campo} value={f.date} onChange={set('date')} />
        </Campo>
        <Campo rotulo="Endereço (slug)">
          <input className={campo} value={f.slug} onChange={(e) => { setF({ ...f, slug: slugify(e.target.value) }); setAlterado(true); }} />
        </Campo>
        <div className="sm:col-span-3">
          <Campo rotulo="Referências bíblicas (uma por linha)" ajuda="Ligam ao leitor bíblico quando o livro é reconhecido.">
            <textarea rows={2} className={campo} value={f.references} onChange={set('references')} />
          </Campo>
        </div>
        <div className="sm:col-span-3">
          <Campo rotulo="Verso para memorizar (opcional)">
            <input className={campo} value={f.memoryVerseText} onChange={set('memoryVerseText')} />
          </Campo>
        </div>
        <Campo rotulo="Referência do verso">
          <input className={campo} value={f.memoryVerseReference} onChange={set('memoryVerseReference')} />
        </Campo>
        <div className="sm:col-span-2">
          <Campo rotulo="Imagem de destaque (opcional)">
            <input className={campo} value={f.coverImageUrl} onChange={set('coverImageUrl')} placeholder="https://..." />
            <CarregarImagem aoCarregar={(url) => { setF((x) => ({ ...x, coverImageUrl: url })); setAlterado(true); }} />
          </Campo>
        </div>
        <div className="sm:col-span-2">
          <Campo rotulo="Texto alternativo da imagem">
            <input className={campo} value={f.coverImageAlt} onChange={set('coverImageAlt')} />
          </Campo>
        </div>
      </section>

      <section className="rounded-2xl border border-sacred-100 p-5 dark:border-sacred-700">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Conteúdo ({blocos.length} blocos)</h2>
          <span className="flex gap-2">
            <button type="button" className={botao} onClick={() => setVerImportar(!verImportar)}>
              Importar de texto
            </button>
            <button type="button" className={botao} aria-pressed={preVer} onClick={() => setPreVer(!preVer)}>
              {preVer ? 'Editar' : 'Pré-visualizar'}
            </button>
          </span>
        </div>

        {verImportar && (
          <div className="mb-6 rounded-xl bg-parchment-100 p-4 dark:bg-sacred-800">
            <pre className="mb-2 whitespace-pre-wrap text-xs text-sacred-600 dark:text-parchment-200">{AJUDA_TEXTO}</pre>
            <textarea rows={8} className={campo} value={importar} onChange={(e) => setImportar(e.target.value)} />
            <div className="mt-2 flex gap-2">
              <button type="button" className={botao} onClick={() => { mudarBlocos([...blocos, ...textoParaBlocos(importar)]); setImportar(''); setVerImportar(false); }}>
                Acrescentar ao fim
              </button>
              <button
                type="button"
                className={botao}
                onClick={() => {
                  if (blocos.length && !window.confirm('Substituir todo o conteúdo actual?')) return;
                  mudarBlocos(textoParaBlocos(importar));
                  setImportar('');
                  setVerImportar(false);
                }}
              >
                Substituir tudo
              </button>
            </div>
          </div>
        )}

        {preVer ? (
          <div className="mx-auto max-w-2xl text-[18px]">
            <BlocosLeitura blocos={blocos} />
          </div>
        ) : (
          <ol className="space-y-3">
            {blocos.map((b, i) => (
              <li key={i} className="rounded-xl border border-sacred-100 p-3 dark:border-sacred-700">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <select
                    className="rounded-md border border-sacred-200 bg-transparent px-2 py-1 text-xs font-semibold dark:border-sacred-600"
                    value={b.tipo}
                    aria-label="Tipo de bloco"
                    onChange={(e) => {
                      const tipo = e.target.value as BlocoLeitura['tipo'];
                      const texto = 'texto' in b ? b.texto : '';
                      const n = novoBloco(tipo);
                      if ('texto' in n) (n as { texto: string }).texto = texto;
                      mudarBlocos(blocos.map((x, j) => (j === i ? n : x)));
                    }}
                  >
                    {TIPOS.map((t) => (
                      <option key={t.tipo} value={t.tipo}>
                        {t.nome}
                      </option>
                    ))}
                  </select>
                  <span className="flex gap-1">
                    <button type="button" className={botao} disabled={i === 0} onClick={() => mover(i, -1)} aria-label="Subir bloco">↑</button>
                    <button type="button" className={botao} disabled={i === blocos.length - 1} onClick={() => mover(i, 1)} aria-label="Descer bloco">↓</button>
                    <button type="button" className={botao} onClick={() => mudarBlocos(blocos.filter((_, j) => j !== i))} aria-label="Remover bloco">✕</button>
                  </span>
                </div>
                <EditorBloco bloco={b} mudar={(nb) => mudarBlocos(blocos.map((x, j) => (j === i ? nb : x)))} />
              </li>
            ))}
          </ol>
        )}

        {!preVer && (
          <div className="mt-4 flex flex-wrap gap-2">
            {TIPOS.map((t) => (
              <button key={t.tipo} type="button" className={botao} onClick={() => mudarBlocos([...blocos, novoBloco(t.tipo)])}>
                + {t.nome}
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-sacred-100 bg-parchment-50/95 py-3 backdrop-blur dark:border-sacred-700 dark:bg-sacred-900/95">
        <button type="button" className={botaoPrimario} onClick={guardar}>
          {dados.status === 'PUBLICADO' ? 'Guardar proposta' : 'Guardar leitura'}
        </button>
        {alterado && <span className="text-xs text-amber-700 dark:text-amber-300">Alterações por guardar</span>}
        {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
        {msg?.tipo === 'erro' && /entretanto|versão/.test(msg.texto) && (
          <button type="button" className={botao} onClick={() => { setAlterado(false); recarregar(); setMsg(null); }}>
            Recarregar a versão actual
          </button>
        )}
      </div>
    </div>
  );
}
