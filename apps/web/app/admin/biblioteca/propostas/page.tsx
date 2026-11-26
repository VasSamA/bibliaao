'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { utilizadorActual } from '@/lib/sessao';
import type { BlocoLeitura } from '@/lib/biblioteca';
import { BlocosLeitura } from '@/components/biblioteca/BlocosLeitura';
import { ESTADOS_PROPOSTA, Aviso, botao, botaoPrimario, campo, mensagem, useDados, type Proposta } from '@/components/admin/biblioteca';

type Descrita = Proposta & { titulo: string | null; versaoActual: number | null; estudoId: string | null };
type Detalhe = Descrita & { atuais: Record<string, unknown> | null; titulos?: Record<string, string> };

const TIPOS: Record<string, string> = { colecoes: 'Colecção', estudos: 'Estudo', unidades: 'Unidade', leituras: 'Leitura' };
const CAMPOS: Record<string, string> = {
  title: 'Título', slug: 'Endereço', subtitle: 'Subtítulo', description: 'Descrição', summary: 'Resumo', label: 'Rótulo',
  date: 'Data', startsOn: 'Início', endsOn: 'Fim', number: 'Número', year: 'Ano', quarter: 'Trimestre', credits: 'Créditos',
  coverImageUrl: 'Imagem', coverImageAlt: 'Texto alternativo da imagem', memoryVerseText: 'Verso para memorizar',
  memoryVerseReference: 'Referência do verso', references: 'Referências bíblicas', content: 'Conteúdo', unitLabel: 'Nome da unidade',
  readingLabel: 'Nome da leitura', collectionId: 'Colecção (mudança de nível)', studyId: 'Estudo (mudança de nível)',
  unitId: 'Unidade (mudança de nível)', order: 'Ordem',
};
const PODE_DECIDIR = ['MODERADOR', 'ADMINISTRADOR', 'SUPER_ADMINISTRADOR'];
const dataHora = (iso: string) => new Date(iso).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Luanda' });

function Valor({ campo: k, v }: { campo: string; v: unknown }) {
  if (v === null || v === undefined || v === '') return <span className="italic text-sacred-400">(vazio)</span>;
  if (k === 'content' && Array.isArray(v)) {
    return (
      <div className="max-h-80 overflow-auto rounded-lg border border-sacred-100 p-3 text-[14px] dark:border-sacred-700">
        <BlocosLeitura blocos={v as BlocoLeitura[]} />
      </div>
    );
  }
  if (Array.isArray(v)) return <span>{v.join('; ')}</span>;
  return <span className="whitespace-pre-line break-words">{String(v)}</span>;
}

function Diferencas({ d }: { d: Detalhe }) {
  if (d.kind === 'ordem') {
    const nome = (id: string) => d.titulos?.[id] ?? id.slice(0, 8);
    const base = (d.previous as { ids: string[] }).ids;
    const nova = (d.changes as { ids: string[] }).ids;
    const mudou = d.atuais && JSON.stringify((d.atuais as { ids: string[] }).ids) !== JSON.stringify(base);
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-semibold text-sacred-500">Ordem publicada (base)</p>
          <ol className="list-decimal pl-5 text-sm">{base.map((id) => <li key={id}>{nome(id)}</li>)}</ol>
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold text-sacred-500">Ordem proposta</p>
          <ol className="list-decimal pl-5 text-sm">{nova.map((id) => <li key={id}>{nome(id)}</li>)}</ol>
        </div>
        {mudou && d.status === 'PENDENTE' && <p className="text-xs text-amber-700 sm:col-span-2">A ordem publicada mudou desde a proposta.</p>}
      </div>
    );
  }
  return (
    <table className="w-full table-fixed text-sm">
      <thead>
        <tr className="text-left text-xs text-sacred-500">
          <th className="w-40 py-1 pr-3">Campo</th>
          <th className="py-1 pr-3">Versão publicada (base v{d.baseVersion})</th>
          <th className="py-1">Proposta</th>
        </tr>
      </thead>
      <tbody>
        {Object.keys(d.changes).map((k) => {
          const mudouDepois = d.atuais && JSON.stringify(d.atuais[k]) !== JSON.stringify((d.previous as Record<string, unknown>)[k]);
          return (
            <tr key={k} className="border-t border-sacred-100 align-top dark:border-sacred-700">
              <td className="py-2 pr-3 font-medium">
                {CAMPOS[k] ?? k}
                {mudouDepois && d.status === 'PENDENTE' && <span className="block text-xs text-amber-700">mudou depois da proposta</span>}
              </td>
              <td className="py-2 pr-3 text-sacred-600 dark:text-parchment-200"><Valor campo={k} v={(d.previous as Record<string, unknown>)[k]} /></td>
              <td className="py-2"><Valor campo={k} v={d.changes[k]} /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Cartao({ p, eu, podeDecidir, aoMudar }: { p: Descrita; eu: string | null; podeDecidir: boolean; aoMudar: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [detalhe, setDetalhe] = useState<Detalhe | null>(null);
  const [motivo, setMotivo] = useState('');
  const [rejeitar, setRejeitar] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);

  async function abrir() {
    setAberto(!aberto);
    if (!detalhe) setDetalhe(await api.get<Detalhe>(`/biblioteca/admin/propostas/${p.id}`));
  }
  async function accao(caminho: string, corpo?: unknown) {
    setMsg(null);
    try {
      await api.patch(`/biblioteca/admin/propostas/${p.id}/${caminho}`, corpo);
      aoMudar();
    } catch (e) {
      setMsg({ tipo: 'erro', texto: mensagem(e) });
      aoMudar();
    }
  }
  const cor =
    p.status === 'PENDENTE' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
      : p.status === 'APROVADA' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
        : p.status === 'REJEITADA' ? 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-200'
          : 'bg-sacred-100 text-sacred-700 dark:bg-sacred-700 dark:text-parchment-100';
  const editar = p.entityType === 'leituras' && p.kind === 'campos' ? `/admin/biblioteca/leituras/${p.entityId}` : p.estudoId ? `/admin/biblioteca/estudos/${p.estudoId}` : '/admin/biblioteca';

  return (
    <li className="rounded-2xl border border-sacred-100 p-4 dark:border-sacred-700">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-gold-700 dark:text-gold-400">
            {TIPOS[p.entityType] ?? p.entityType} · {p.kind === 'ordem' ? 'nova ordem' : `${Object.keys(p.changes).length} campo(s)`}
          </p>
          <p className="font-medium">
            <Link href={editar} className="hover:text-gold-600">{p.titulo ?? '(conteúdo apagado)'}</Link>{' '}
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${cor}`}>{ESTADOS_PROPOSTA[p.status]}</span>
          </p>
          <p className="text-xs text-sacred-500">
            Proposta por {p.author.name}
            {p.author.id === eu ? ' (eu)' : ''} em {dataHora(p.updatedAt)}
            {p.decidedBy && ` · decidida por ${p.decidedBy.name}`}
            {p.decidedAt && ` em ${dataHora(p.decidedAt)}`}
          </p>
          {p.reason && <p className="mt-1 text-sm text-sacred-700 dark:text-parchment-100">Motivo: «{p.reason}»</p>}
        </div>
        <span className="flex flex-wrap gap-1.5">
          <button type="button" className={botao} onClick={abrir} aria-expanded={aberto}>
            {aberto ? 'Fechar' : 'Ver diferenças'}
          </button>
          {p.status === 'PENDENTE' && podeDecidir && (
            <>
              <button type="button" className={botao} onClick={() => accao('aprovar')}>
                Aprovar{p.author.id === eu ? ' (minha)' : ''}
              </button>
              <button type="button" className={`${botao} text-red-700 dark:text-red-300`} onClick={() => setRejeitar(!rejeitar)}>
                Rejeitar
              </button>
            </>
          )}
          {p.status === 'PENDENTE' && p.author.id === eu && (
            <button type="button" className={botao} onClick={() => accao('retirar')}>
              Retirar
            </button>
          )}
        </span>
      </div>
      {rejeitar && (
        <div className="mt-3 space-y-2">
          <textarea rows={2} className={campo} placeholder="Motivo da rejeição (recomendado: o autor vê este texto)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <button type="button" className={botaoPrimario} onClick={() => accao('rejeitar', { motivo })}>
            Confirmar rejeição
          </button>
        </div>
      )}
      {msg && <div className="mt-2"><Aviso tipo={msg.tipo}>{msg.texto}</Aviso></div>}
      {aberto && <div className="mt-4">{detalhe ? <Diferencas d={detalhe} /> : <p className="text-sm text-sacred-500">A carregar...</p>}</div>}
    </li>
  );
}

const FILTROS = [
  { id: 'pendentes', nome: 'Pendentes', q: 'estado=PENDENTE' },
  { id: 'minhas', nome: 'As minhas', q: 'minhas=1' },
  { id: 'todas', nome: 'Todas', q: '' },
];

export default function PropostasPage() {
  const [filtro, setFiltro] = useState('pendentes');
  const { dados, erro, recarregar } = useDados<Descrita[]>(`/biblioteca/admin/propostas?${FILTROS.find((f) => f.id === filtro)!.q}`);
  const { dados: perfil } = useDados<{ id: string; role: string }>('/utilizadores/perfil');
  const [eu, setEu] = useState<string | null>(null);
  useEffect(() => setEu(utilizadorActual()), []);
  const podeDecidir = PODE_DECIDIR.includes(perfil?.role ?? '');

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/biblioteca" className="text-sm text-sacred-500 hover:text-gold-600">← Biblioteca de estudos</Link>
        <h1 className="mt-2 font-serif text-2xl font-semibold">Propostas de alteração</h1>
        <p className="mt-1 max-w-2xl text-sm text-sacred-600 dark:text-parchment-200">
          Alterações a conteúdo publicado ficam aqui até serem aprovadas. Enquanto isso, o público vê a versão aprovada.
          {podeDecidir
            ? ' Como moderador ou administrador, pode aprovar ou rejeitar, incluindo as suas próprias propostas (fica registado).'
            : ' Só moderadores e administradores podem aprovar ou rejeitar. Pode retirar as suas propostas pendentes.'}
        </p>
      </div>
      <nav aria-label="Filtrar propostas" className="flex flex-wrap gap-2">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filtro === f.id}
            onClick={() => setFiltro(f.id)}
            className={`rounded-full border px-4 py-1.5 text-xs font-semibold ${filtro === f.id ? 'border-sacred-700 bg-sacred-700 text-white dark:border-gold-500 dark:bg-gold-500 dark:text-sacred-900' : 'border-sacred-200 dark:border-sacred-600'}`}
          >
            {f.nome}
          </button>
        ))}
      </nav>
      {erro && <Aviso>{erro}</Aviso>}
      {dados && dados.length === 0 && <p className="text-sm text-sacred-500">Não há propostas {filtro === 'pendentes' ? 'pendentes' : 'neste filtro'}.</p>}
      <ul className="space-y-3">
        {dados?.map((p) => <Cartao key={p.id} p={p} eu={eu} podeDecidir={podeDecidir} aoMudar={recarregar} />)}
      </ul>
    </div>
  );
}
