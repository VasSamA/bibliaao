'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { utilizadorActual } from '@/lib/sessao';
import { dataLonga, diaISO, hrefEstudo, nomeUnidade } from '@/lib/biblioteca';
import {
  AcoesItem,
  AvisoPropostas,
  Aviso,
  mensagemGuardar,
  type Proposta,
  Campo,
  CarregarImagem,
  EstadoBadge,
  botao,
  botaoPrimario,
  campo,
  mensagem,
  slugify,
  useDados,
  type Estado,
} from '@/components/admin/biblioteca';

type Leitura = { id: string; slug: string; label: string | null; title: string; date: string | null; status: Estado };
type Unidade = {
  id: string;
  slug: string;
  number: number | null;
  title: string;
  summary: string | null;
  coverImageUrl: string | null;
  coverImageAlt: string | null;
  memoryVerseText: string | null;
  memoryVerseReference: string | null;
  startsOn: string | null;
  endsOn: string | null;
  status: Estado;
  version: number;
  readings: Leitura[];
};
type Estudo = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  coverImageUrl: string | null;
  coverImageAlt: string | null;
  unitLabel: string;
  readingLabel: string;
  year: number | null;
  quarter: number | null;
  startsOn: string | null;
  endsOn: string | null;
  credits: string | null;
  status: Estado;
  version: number;
  collection: { id: string; title: string; status: Estado };
  units: Unidade[];
  pendentes: Record<string, number>;
};

/** Propostas de um conteúdo; devolve também as alterações pendentes do próprio editor (para pré-preencher). */
function usePropostas(tipo: string, id: string | undefined, versao: number | undefined) {
  const { dados } = useDados<Proposta[]>(id ? `/biblioteca/admin/${tipo}/${id}/propostas?v=${versao ?? 0}` : null);
  const eu = typeof window !== 'undefined' ? utilizadorActual() : null;
  const minha = dados?.find((p) => p.status === 'PENDENTE' && p.author.id === eu);
  return { propostas: dados ?? [], minhas: (minha?.changes ?? {}) as Record<string, any>, eu, carregadas: dados !== null || !id };
}

function Pendentes({ n }: { n?: number }) {
  if (!n) return null;
  return (
    <a href="/admin/biblioteca/propostas" className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
      {n} proposta{n > 1 ? 's' : ''} pendente{n > 1 ? 's' : ''}
    </a>
  );
}

/** Converte o formulário (strings) para o corpo do PATCH: vazio -> null. */
function limpar(f: Record<string, string>, numeros: string[] = []) {
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(f)) {
    const t = v.trim();
    r[k] = t === '' ? null : numeros.includes(k) ? Number(t) : t;
  }
  return r;
}
const txt = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(v));

function FormEstudo({ estudo, aoGuardar }: { estudo: Estudo; aoGuardar: () => void }) {
  const { propostas, minhas, eu, carregadas } = usePropostas('estudos', estudo.id, estudo.version);
  const e0 = { ...estudo, ...minhas };
  const inicial = () => ({
    title: e0.title,
    slug: e0.slug,
    subtitle: txt(e0.subtitle),
    description: txt(e0.description),
    coverImageUrl: txt(e0.coverImageUrl),
    coverImageAlt: txt(e0.coverImageAlt),
    unitLabel: e0.unitLabel,
    readingLabel: e0.readingLabel,
    year: txt(e0.year),
    quarter: txt(e0.quarter),
    startsOn: txt(diaISO(e0.startsOn)),
    endsOn: txt(diaISO(e0.endsOn)),
    credits: txt(e0.credits),
  });
  const [f, setF] = useState(inicial);
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  useEffect(() => setF(inicial()), [estudo, carregadas, propostas.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      const r = await api.patch<{ resultado: string }>(`/biblioteca/admin/estudos/${estudo.id}`, {
        ...limpar(f, ['year', 'quarter']),
        version: estudo.version,
      });
      setMsg(r?.resultado === 'aplicada' ? { tipo: 'ok', texto: 'Estudo guardado.' } : mensagemGuardar(r, 'A versão'));
      aoGuardar();
    } catch (err) {
      setMsg({ tipo: 'erro', texto: mensagem(err) });
    }
  }

  return (
    <form onSubmit={guardar} className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <AvisoPropostas publicado={estudo.status === 'PUBLICADO'} propostas={propostas} eu={eu} />
      </div>
      <Campo rotulo="Título">
        <input required className={campo} value={f.title} onChange={set('title')} />
      </Campo>
      <Campo rotulo="Endereço (slug)" ajuda={`/estudos/biblioteca/${f.slug}`}>
        <input required className={campo} value={f.slug} onChange={(e) => setF({ ...f, slug: slugify(e.target.value) })} />
      </Campo>
      <Campo rotulo="Subtítulo">
        <input className={campo} value={f.subtitle} onChange={set('subtitle')} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="A unidade chama-se">
          <input required className={campo} value={f.unitLabel} onChange={set('unitLabel')} />
        </Campo>
        <Campo rotulo="Cada leitura chama-se">
          <input required className={campo} value={f.readingLabel} onChange={set('readingLabel')} />
        </Campo>
      </div>
      <div className="sm:col-span-2">
        <Campo rotulo="Descrição">
          <textarea rows={3} className={campo} value={f.description} onChange={set('description')} />
        </Campo>
      </div>
      <Campo rotulo="Imagem de capa (endereço)">
        <input className={campo} value={f.coverImageUrl} onChange={set('coverImageUrl')} placeholder="https://..." />
        <CarregarImagem aoCarregar={(url) => setF((x) => ({ ...x, coverImageUrl: url }))} />
      </Campo>
      <Campo rotulo="Descrição da capa (texto alternativo)">
        <input className={campo} value={f.coverImageAlt} onChange={set('coverImageAlt')} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Ano (opcional)">
          <input type="number" className={campo} value={f.year} onChange={set('year')} />
        </Campo>
        <Campo rotulo="Trimestre (opcional)">
          <select className={campo} value={f.quarter} onChange={set('quarter')}>
            <option value="">-</option>
            {[1, 2, 3, 4].map((q) => (
              <option key={q} value={q}>
                {q}.º
              </option>
            ))}
          </select>
        </Campo>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Início (opcional)">
          <input type="date" className={campo} value={f.startsOn} onChange={set('startsOn')} />
        </Campo>
        <Campo rotulo="Fim (opcional)">
          <input type="date" className={campo} value={f.endsOn} onChange={set('endsOn')} />
        </Campo>
      </div>
      <div className="sm:col-span-2">
        <Campo rotulo="Créditos e fontes" ajuda="Autoria, obra de apoio e direitos. Aparece na página do estudo e no fim de cada leitura.">
          <textarea rows={2} className={campo} value={f.credits} onChange={set('credits')} />
        </Campo>
      </div>
      {msg && <div className="sm:col-span-2"><Aviso tipo={msg.tipo}>{msg.texto}</Aviso></div>}
      <div className="sm:col-span-2">
        <button className={botaoPrimario}>{estudo.status === 'PUBLICADO' ? 'Guardar proposta' : 'Guardar estudo'}</button>
      </div>
    </form>
  );
}

function FormUnidade({
  estudoId,
  unidade,
  aoGuardar,
  aoCancelar,
}: {
  estudoId: string;
  unidade?: Unidade;
  aoGuardar: () => void;
  aoCancelar: () => void;
}) {
  const { propostas, minhas, eu } = usePropostas('unidades', unidade?.id, unidade?.version);
  const u0 = unidade ? { ...unidade, ...minhas } : undefined;
  const [f, setF] = useState({
    title: txt(unidade?.title),
    slug: txt(unidade?.slug),
    number: txt(unidade?.number),
    summary: txt(unidade?.summary),
    memoryVerseText: txt(unidade?.memoryVerseText),
    memoryVerseReference: txt(unidade?.memoryVerseReference),
    startsOn: txt(diaISO(unidade?.startsOn)),
    endsOn: txt(diaISO(unidade?.endsOn)),
    coverImageUrl: txt(unidade?.coverImageUrl),
    coverImageAlt: txt(unidade?.coverImageAlt),
  });
  const [erro, setErro] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  // Quando chega a proposta pendente do próprio editor, o formulário mostra-a.
  useEffect(() => {
    if (!u0 || !Object.keys(minhas).length) return;
    setF({
      title: txt(u0.title),
      slug: txt(u0.slug),
      number: txt(u0.number),
      summary: txt(u0.summary),
      memoryVerseText: txt(u0.memoryVerseText),
      memoryVerseReference: txt(u0.memoryVerseReference),
      startsOn: txt(diaISO(u0.startsOn)),
      endsOn: txt(diaISO(u0.endsOn)),
      coverImageUrl: txt(u0.coverImageUrl),
      coverImageAlt: txt(u0.coverImageAlt),
    });
  }, [propostas.length]); // eslint-disable-line react-hooks/exhaustive-deps

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setInfo(null);
    const corpo = limpar({ ...f, slug: f.slug || slugify(f.number ? `licao-${f.number}` : f.title) }, ['number']);
    try {
      if (unidade) {
        const r = await api.patch<{ resultado: string }>(`/biblioteca/admin/unidades/${unidade.id}`, { ...corpo, version: unidade.version });
        if (r?.resultado === 'proposta') {
          setInfo(mensagemGuardar(r, 'A versão').texto);
          return;
        }
      } else {
        // Na criação, campos vazios simplesmente não se enviam.
        const criar = Object.fromEntries(Object.entries(corpo).filter(([, v]) => v !== null));
        await api.post('/biblioteca/admin/unidades', { studyId: estudoId, ...criar });
      }
      aoGuardar();
    } catch (err) {
      setErro(mensagem(err));
    }
  }

  return (
    <form onSubmit={guardar} className="mt-3 grid gap-3 rounded-xl bg-parchment-100 p-4 dark:bg-sacred-800 sm:grid-cols-4">
      {unidade && (
        <div className="sm:col-span-4">
          <AvisoPropostas publicado={unidade.status === 'PUBLICADO'} propostas={propostas} eu={eu} />
        </div>
      )}
      <Campo rotulo="Número">
        <input type="number" className={campo} value={f.number} onChange={set('number')} />
      </Campo>
      <div className="sm:col-span-2">
        <Campo rotulo="Título">
          <input required className={campo} value={f.title} onChange={set('title')} />
        </Campo>
      </div>
      <Campo rotulo="Endereço (slug)" ajuda={!f.slug ? slugify(f.number ? `licao-${f.number}` : f.title) : undefined}>
        <input className={campo} value={f.slug} onChange={(e) => setF({ ...f, slug: slugify(e.target.value) })} />
      </Campo>
      <div className="sm:col-span-4">
        <Campo rotulo="Introdução ou resumo">
          <textarea rows={2} className={campo} value={f.summary} onChange={set('summary')} />
        </Campo>
      </div>
      <div className="sm:col-span-3">
        <Campo rotulo="Verso para memorizar (opcional)">
          <input className={campo} value={f.memoryVerseText} onChange={set('memoryVerseText')} />
        </Campo>
      </div>
      <Campo rotulo="Referência do verso">
        <input className={campo} value={f.memoryVerseReference} onChange={set('memoryVerseReference')} placeholder="João 3:16" />
      </Campo>
      <Campo rotulo="Início (opcional)">
        <input type="date" className={campo} value={f.startsOn} onChange={set('startsOn')} />
      </Campo>
      <Campo rotulo="Fim (opcional)">
        <input type="date" className={campo} value={f.endsOn} onChange={set('endsOn')} />
      </Campo>
      <div className="sm:col-span-2">
        <Campo rotulo="Imagem (endereço, opcional)">
          <input className={campo} value={f.coverImageUrl} onChange={set('coverImageUrl')} />
          <CarregarImagem aoCarregar={(url) => setF((x) => ({ ...x, coverImageUrl: url }))} />
        </Campo>
      </div>
      {f.coverImageUrl && (
        <div className="sm:col-span-4">
          <Campo rotulo="Texto alternativo da imagem">
            <input className={campo} value={f.coverImageAlt} onChange={set('coverImageAlt')} />
          </Campo>
        </div>
      )}
      {erro && <div className="sm:col-span-4"><Aviso>{erro}</Aviso></div>}
      {info && <div className="sm:col-span-4"><Aviso tipo="ok">{info}</Aviso></div>}
      <div className="flex gap-2 sm:col-span-4">
        <button className={botaoPrimario}>{unidade ? (unidade.status === 'PUBLICADO' ? 'Guardar proposta' : 'Guardar') : 'Criar unidade'}</button>
        <button type="button" className={botao} onClick={aoCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

const DIAS = [
  ['sabado', 'Sábado à tarde'],
  ['domingo', 'Domingo'],
  ['segunda', 'Segunda-feira'],
  ['terca', 'Terça-feira'],
  ['quarta', 'Quarta-feira'],
  ['quinta', 'Quinta-feira'],
  ['sexta', 'Sexta-feira'],
];

function NovaLeitura({ unidade, aoCriar }: { unidade: Unidade; aoCriar: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState({ title: '', slug: '', label: '', date: '' });
  const [erro, setErro] = useState<string | null>(null);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    try {
      const r = await api.post<{ id: string }>('/biblioteca/admin/leituras', {
        unitId: unidade.id,
        title: f.title,
        slug: f.slug || slugify(f.label || f.title),
        ...(f.label ? { label: f.label } : {}),
        ...(f.date ? { date: f.date } : {}),
      });
      window.location.href = `/admin/biblioteca/leituras/${r.id}`;
    } catch (err) {
      setErro(mensagem(err));
    }
  }

  /** Atalho para lições semanais: cria as 7 leituras (sábado a sexta) com datas, a partir do início da unidade. */
  async function gerarSemana() {
    const inicio = diaISO(unidade.startsOn);
    if (!inicio) return setErro('Defina primeiro a data de início da unidade (o sábado).');
    setErro(null);
    try {
      for (let i = 0; i < 7; i++) {
        const d = new Date(`${inicio}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + i);
        await api.post('/biblioteca/admin/leituras', {
          unitId: unidade.id,
          slug: DIAS[i][0],
          label: DIAS[i][1],
          title: i === 0 ? `Introdução: ${unidade.title}` : DIAS[i][1],
          date: d.toISOString().slice(0, 10),
        });
      }
      aoCriar();
    } catch (err) {
      setErro(mensagem(err));
      aoCriar();
    }
  }

  return (
    <div className="mt-2">
      {!aberto ? (
        <span className="flex flex-wrap gap-2">
          <button type="button" className={botao} onClick={() => setAberto(true)}>
            + Nova leitura
          </button>
          {unidade.readings.length === 0 && (
            <button type="button" className={botao} onClick={gerarSemana} title="Cria 7 leituras de sábado a sexta-feira, com datas">
              + Gerar semana (sábado a sexta)
            </button>
          )}
        </span>
      ) : (
        <form onSubmit={criar} className="grid gap-3 rounded-xl bg-parchment-100 p-4 dark:bg-sacred-800 sm:grid-cols-4">
          <Campo rotulo="Rótulo (opcional)" ajuda="Ex.: Domingo, Leitura 1">
            <input className={campo} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} />
          </Campo>
          <div className="sm:col-span-2">
            <Campo rotulo="Título">
              <input required className={campo} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
            </Campo>
          </div>
          <Campo rotulo="Data (opcional)">
            <input type="date" className={campo} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          </Campo>
          <div className="flex gap-2 sm:col-span-4">
            <button className={botaoPrimario}>Criar e editar texto</button>
            <button type="button" className={botao} onClick={() => setAberto(false)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      {erro && <div className="mt-2"><Aviso>{erro}</Aviso></div>}
    </div>
  );
}

function Apagar({ tipo, id, aoApagar }: { tipo: string; id: string; aoApagar: () => void }) {
  const [erro, setErro] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={`${botao} text-red-700 dark:text-red-300`}
        onClick={async () => {
          if (!window.confirm('Apagar definitivamente? Esta acção não pode ser desfeita.')) return;
          try {
            await api.delete(`/biblioteca/admin/${tipo}/${id}`);
            aoApagar();
          } catch (e) {
            setErro(mensagem(e));
          }
        }}
      >
        Apagar
      </button>
      {erro && <span className="basis-full text-xs text-red-600">{erro}</span>}
    </>
  );
}

export default function AdminEstudoPage({ params }: { params: { id: string } }) {
  const { dados: estudo, erro, recarregar } = useDados<Estudo>(`/biblioteca/admin/estudos/${params.id}`);
  const [editar, setEditar] = useState<string | null>(null); // id da unidade em edição, ou "nova"

  if (erro) return <Aviso>{erro}</Aviso>;
  if (!estudo) return <p className="text-sm text-sacred-500">A carregar...</p>;
  const idsUnidades = estudo.units.map((u) => u.id);

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin/biblioteca" className="text-sm text-sacred-500 hover:text-gold-600">
          ← Biblioteca ({estudo.collection.title})
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-serif text-2xl font-semibold">
            {estudo.title} <EstadoBadge estado={estudo.status} />
            <Pendentes n={estudo.pendentes?.[estudo.id]} />
          </h1>
          <span className="flex flex-wrap gap-2">
            <AcoesItem tipo="estudos" id={estudo.id} estado={estudo.status} aoMudar={recarregar} cascata="Publicar com tudo" />
            {estudo.status === 'PUBLICADO' && (
              <Link href={hrefEstudo(estudo.slug)} className={botao} target="_blank">
                Ver página pública
              </Link>
            )}
          </span>
        </div>
        {estudo.collection.status !== 'PUBLICADO' && (
          <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
            A colecção «{estudo.collection.title}» não está publicada: nada deste estudo é visível ao público.
          </p>
        )}
      </div>

      <section className="rounded-2xl border border-sacred-100 p-5 dark:border-sacred-700">
        <h2 className="mb-4 font-semibold">Dados do estudo</h2>
        <FormEstudo estudo={estudo} aoGuardar={recarregar} />
      </section>

      <section>
        <h2 className="mb-3 font-serif text-xl font-semibold">Unidades ({estudo.unitLabel.toLowerCase()})</h2>
        <ol className="space-y-4">
          {estudo.units.map((u) => (
            <li key={u.id} className="rounded-2xl border border-sacred-100 p-4 dark:border-sacred-700">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">
                    {nomeUnidade(estudo.unitLabel, u.number)}: {u.title} <EstadoBadge estado={u.status} />
                    <Pendentes n={estudo.pendentes?.[u.id]} />
                  </p>
                  <p className="text-xs text-sacred-500">
                    /{u.slug}
                    {u.startsOn && ` · ${dataLonga(u.startsOn)}`}
                    {u.endsOn && ` a ${dataLonga(u.endsOn)}`}
                  </p>
                </div>
                <span className="flex flex-wrap gap-1.5">
                  <button type="button" className={botao} onClick={() => setEditar(editar === u.id ? null : u.id)}>
                    Editar
                  </button>
                  <AcoesItem tipo="unidades" id={u.id} estado={u.status} irmaos={idsUnidades} aoMudar={recarregar} cascata="Publicar com leituras" />
                  {u.readings.length === 0 && <Apagar tipo="unidades" id={u.id} aoApagar={recarregar} />}
                </span>
              </div>
              {editar === u.id && (
                <FormUnidade
                  estudoId={estudo.id}
                  unidade={u}
                  aoCancelar={() => setEditar(null)}
                  aoGuardar={() => {
                    setEditar(null);
                    recarregar();
                  }}
                />
              )}
              <ul className="mt-3 divide-y divide-sacred-100 border-t border-sacred-100 dark:divide-sacred-700 dark:border-sacred-700">
                {u.readings.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span>
                      <Link href={`/admin/biblioteca/leituras/${r.id}`} className="font-medium hover:text-gold-600">
                        {[...new Set([r.label, r.title])].filter(Boolean).join(' · ')}
                      </Link>{' '}
                      <EstadoBadge estado={r.status} />
                      <Pendentes n={estudo.pendentes?.[r.id]} />
                      {r.date && <span className="ml-2 text-xs text-sacred-500">{dataLonga(r.date)}</span>}
                    </span>
                    <span className="flex flex-wrap gap-1.5">
                      <AcoesItem tipo="leituras" id={r.id} estado={r.status} irmaos={u.readings.map((x) => x.id)} aoMudar={recarregar} />
                      <Apagar tipo="leituras" id={r.id} aoApagar={recarregar} />
                    </span>
                  </li>
                ))}
              </ul>
              <NovaLeitura unidade={u} aoCriar={recarregar} />
            </li>
          ))}
        </ol>
        {editar === 'nova' ? (
          <FormUnidade
            estudoId={estudo.id}
            aoCancelar={() => setEditar(null)}
            aoGuardar={() => {
              setEditar(null);
              recarregar();
            }}
          />
        ) : (
          <button type="button" className={`${botao} mt-4`} onClick={() => setEditar('nova')}>
            + Nova unidade
          </button>
        )}
        {estudo.units.length === 0 && <Apagar tipo="estudos" id={estudo.id} aoApagar={() => (window.location.href = '/admin/biblioteca')} />}
      </section>
    </div>
  );
}
