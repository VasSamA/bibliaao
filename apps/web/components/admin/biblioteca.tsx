'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import type { BlocoLeitura } from '@/lib/biblioteca';

/**
 * Peças partilhadas da administração da Biblioteca de Estudos.
 * As permissões são aplicadas pela API (perfis): aqui só se mostram os erros.
 */

export type Estado = 'RASCUNHO' | 'PENDENTE_APROVACAO' | 'PUBLICADO' | 'ARQUIVADO' | 'REJEITADO';
export type TipoAdmin = 'colecoes' | 'estudos' | 'unidades' | 'leituras';

export const ESTADOS: Record<Estado, string> = {
  RASCUNHO: 'Rascunho',
  PENDENTE_APROVACAO: 'Em revisão',
  PUBLICADO: 'Publicado',
  ARQUIVADO: 'Arquivado',
  REJEITADO: 'Rejeitado',
};

export function slugify(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

/** Carrega dados da API com estado de erro legível (401/403 incluídos). */
export function useDados<T>(caminho: string | null) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const recarregar = useCallback(async () => {
    if (!caminho) return;
    setCarregando(true);
    try {
      setDados(await api.get<T>(caminho));
      setErro(null);
    } catch (e) {
      setErro(mensagem(e));
    } finally {
      setCarregando(false);
    }
  }, [caminho]);
  useEffect(() => {
    recarregar();
  }, [recarregar]);
  return { dados, erro, carregando, recarregar, setDados };
}

export function mensagem(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/401|Unauthorized|autentica/i.test(m)) return 'Sessão inválida ou expirada. Inicie sessão com uma conta de editor.';
  if (/403|permissão/i.test(m)) return 'A sua conta não tem permissão para esta operação.';
  return Array.isArray(m) ? m.join(' ') : m;
}

export function Aviso({ tipo = 'erro', children }: { tipo?: 'erro' | 'ok'; children: ReactNode }) {
  return (
    <p
      role={tipo === 'erro' ? 'alert' : 'status'}
      className={`rounded-lg px-3 py-2 text-sm ${
        tipo === 'erro'
          ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
          : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
      }`}
    >
      {children}
      {tipo === 'erro' && /sessão/i.test(String(children)) && (
        <>
          {' '}
          <a href="/login" className="font-semibold underline">
            Entrar
          </a>
        </>
      )}
    </p>
  );
}

export function EstadoBadge({ estado }: { estado: Estado }) {
  const cor =
    estado === 'PUBLICADO'
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
      : estado === 'PENDENTE_APROVACAO'
        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
        : 'bg-sacred-100 text-sacred-700 dark:bg-sacred-700 dark:text-parchment-100';
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${cor}`}>{ESTADOS[estado]}</span>;
}

export const botao =
  'inline-flex items-center gap-1 rounded-full border border-sacred-200 px-3 py-1 text-xs font-semibold text-sacred-700 hover:border-gold-500 disabled:opacity-40 dark:border-sacred-600 dark:text-parchment-100';
export const botaoPrimario =
  'inline-flex items-center gap-1 rounded-full bg-sacred-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sacred-600 disabled:opacity-50 dark:bg-gold-500 dark:text-sacred-900';
export const campo =
  'w-full rounded-lg border border-sacred-200 bg-white px-3 py-2 text-sm text-sacred-900 focus:border-gold-500 focus:outline-none dark:border-sacred-600 dark:bg-sacred-800 dark:text-parchment-50';

export function Campo({ rotulo, ajuda, children }: { rotulo: string; ajuda?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-sacred-700 dark:text-parchment-100">{rotulo}</span>
      {children}
      {ajuda && <span className="mt-1 block text-xs text-sacred-500 dark:text-parchment-200">{ajuda}</span>}
    </label>
  );
}

/** Publicar (com opção de cascata), despublicar e mover para cima/baixo. */
export function AcoesItem({
  tipo,
  id,
  estado,
  irmaos,
  aoMudar,
  cascata,
}: {
  tipo: TipoAdmin;
  id: string;
  estado: Estado;
  irmaos?: string[]; // ids dos irmãos pela ordem actual, para mover
  aoMudar: () => void;
  cascata?: string; // texto do botão "publicar com tudo o que está abaixo"
}) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function correr(fn: () => Promise<unknown>) {
    setOcupado(true);
    setErro(null);
    setInfo(null);
    try {
      const r = (await fn()) as { resultado?: string } | null;
      if (r?.resultado === 'proposta') setInfo('Nova ordem enviada para aprovação de um moderador.');
      aoMudar();
    } catch (e) {
      setErro(mensagem(e));
    } finally {
      setOcupado(false);
    }
  }
  const mover = (delta: number) => {
    if (!irmaos) return;
    const i = irmaos.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= irmaos.length) return;
    const nova = [...irmaos];
    [nova[i], nova[j]] = [nova[j], nova[i]];
    correr(() => api.put(`/biblioteca/admin/${tipo}/ordem`, { ids: nova }));
  };
  const pos = irmaos ? irmaos.indexOf(id) : -1;

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {irmaos && (
        <>
          <button type="button" className={botao} disabled={ocupado || pos <= 0} onClick={() => mover(-1)} aria-label="Mover para cima">
            ↑
          </button>
          <button
            type="button"
            className={botao}
            disabled={ocupado || pos === irmaos.length - 1}
            onClick={() => mover(1)}
            aria-label="Mover para baixo"
          >
            ↓
          </button>
        </>
      )}
      {estado === 'PUBLICADO' ? (
        <button
          type="button"
          className={botao}
          disabled={ocupado}
          onClick={() => correr(() => api.patch(`/biblioteca/admin/${tipo}/${id}/despublicar`))}
        >
          Despublicar
        </button>
      ) : (
        <button
          type="button"
          className={botao}
          disabled={ocupado}
          onClick={() => correr(() => api.patch(`/biblioteca/admin/${tipo}/${id}/publicar`, {}))}
        >
          Publicar
        </button>
      )}
      {cascata && (
        <button
          type="button"
          className={botao}
          disabled={ocupado}
          title="Publica também os rascunhos e revisões abaixo deste nível"
          onClick={() => correr(() => api.patch(`/biblioteca/admin/${tipo}/${id}/publicar`, { emCascata: true }))}
        >
          {cascata}
        </button>
      )}
      {erro && <span className="basis-full text-xs text-red-600">{erro}</span>}
      {info && <span className="basis-full text-xs text-amber-700 dark:text-amber-300">{info}</span>}
    </span>
  );
}

/**
 * Carrega uma imagem pelo armazenamento já existente (POST /storage/url-upload,
 * URL assinado) e devolve o endereço público. Se o armazenamento não estiver
 * configurado, mostra o erro e pode colar-se um endereço https manualmente.
 */
export function CarregarImagem({ aoCarregar }: { aoCarregar: (url: string) => void }) {
  const [estado, setEstado] = useState<string | null>(null);
  async function escolher(ficheiro: File | undefined) {
    if (!ficheiro) return;
    setEstado('A carregar...');
    try {
      const { uploadUrl, publicUrl } = await api.post<{ uploadUrl: string; publicUrl: string }>('/storage/url-upload', {
        category: 'imagem',
        fileName: ficheiro.name.replace(/[^\w.-]+/g, '-'),
        mimeType: ficheiro.type,
      });
      const res = await fetch(uploadUrl, {
        method: 'PUT',
        body: ficheiro,
        headers: { 'Content-Type': ficheiro.type, 'x-ms-blob-type': 'BlockBlob' },
      });
      if (!res.ok) throw new Error(`O armazenamento recusou o ficheiro (${res.status}).`);
      aoCarregar(publicUrl);
      setEstado(null);
    } catch (e) {
      setEstado(`Não foi possível carregar: ${mensagem(e)} Pode colar um endereço https.`);
    }
  }
  return (
    <span className="mt-1 block text-xs">
      <label className="cursor-pointer font-semibold text-sacred-700 underline dark:text-parchment-100">
        Carregar imagem (PNG, JPEG ou WebP)
        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => escolher(e.target.files?.[0])} />
      </label>
      {estado && <span className="ml-2 text-sacred-500">{estado}</span>}
    </span>
  );
}

// ---------- Importar texto para blocos ----------

export const AJUDA_TEXTO = `Uma linha em branco separa blocos.
## Título
Texto normal = parágrafo (aceita **negrito** e *itálico*)
? Pergunta para reflectir
! Destaque
> Citação  (linha seguinte opcional: -- Fonte)
>> João 3:16 | Texto bíblico
- item de lista
![texto alternativo](https://endereco/imagem.jpg)`;

/** Converte texto simples nas convenções acima numa lista de blocos. */
export function textoParaBlocos(texto: string): BlocoLeitura[] {
  const blocos: BlocoLeitura[] = [];
  for (const grupo of texto.replace(/\r\n/g, '\n').split(/\n\s*\n/)) {
    const linhas = grupo.split('\n').map((l) => l.trim()).filter(Boolean);
    if (linhas.length === 0) continue;
    const primeira = linhas[0];
    const img = /^!\[(.*)\]\((\S+)\)$/.exec(primeira);
    if (img) blocos.push({ tipo: 'imagem', alt: img[1], url: img[2] });
    else if (primeira.startsWith('## ')) blocos.push({ tipo: 'titulo', texto: linhas.join(' ').slice(3) });
    else if (primeira.startsWith('? ')) blocos.push({ tipo: 'pergunta', texto: linhas.map((l) => l.replace(/^\?\s?/, '')).join('\n') });
    else if (primeira.startsWith('! ')) blocos.push({ tipo: 'destaque', texto: linhas.map((l) => l.replace(/^!\s?/, '')).join('\n') });
    else if (primeira.startsWith('>>')) {
      const [ref, ...resto] = linhas.map((l) => l.replace(/^>>\s?/, '')).join(' ').split('|');
      blocos.push(resto.length ? { tipo: 'biblico', referencia: ref.trim(), texto: resto.join('|').trim() } : { tipo: 'biblico', texto: ref.trim() });
    } else if (primeira.startsWith('>')) {
      const fonte = linhas.find((l) => l.startsWith('--'));
      const corpo = linhas.filter((l) => !l.startsWith('--')).map((l) => l.replace(/^>\s?/, '')).join('\n');
      blocos.push({ tipo: 'citacao', texto: corpo, ...(fonte ? { fonte: fonte.replace(/^--\s?/, '') } : {}) });
    } else if (linhas.every((l) => /^[-*]\s+/.test(l))) {
      blocos.push({ tipo: 'lista', itens: linhas.map((l) => l.replace(/^[-*]\s+/, '')) });
    } else blocos.push({ tipo: 'paragrafo', texto: linhas.join('\n') });
  }
  return blocos;
}

// ---------- Propostas (alterações a conteúdo publicado) ----------

export type Proposta = {
  id: string;
  entityType: TipoAdmin;
  entityId: string;
  kind: 'campos' | 'ordem';
  baseVersion: number;
  changes: Record<string, unknown>;
  previous: Record<string, unknown>;
  status: 'PENDENTE' | 'APROVADA' | 'REJEITADA' | 'DESACTUALIZADA' | 'RETIRADA';
  reason: string | null;
  createdAt: string;
  updatedAt: string;
  decidedAt: string | null;
  author: { id: string; name: string };
  decidedBy: { id: string; name: string } | null;
};

export const ESTADOS_PROPOSTA: Record<Proposta['status'], string> = {
  PENDENTE: 'Pendente de aprovação',
  APROVADA: 'Aprovada',
  REJEITADA: 'Rejeitada',
  DESACTUALIZADA: 'Desactualizada',
  RETIRADA: 'Retirada',
};

const dataHora = (iso: string) => new Date(iso).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Luanda' });

/**
 * Aviso no topo dos editores: explica a regra quando o conteúdo está publicado,
 * mostra a proposta pendente do próprio editor (que é carregada no formulário),
 * a última decisão sobre as suas propostas (com motivo) e propostas de outros.
 */
export function AvisoPropostas({ publicado, propostas, eu }: { publicado: boolean; propostas: Proposta[]; eu: string | null }) {
  const minhaPendente = propostas.find((p) => p.status === 'PENDENTE' && p.author.id === eu);
  const outrasPendentes = propostas.filter((p) => p.status === 'PENDENTE' && p.author.id !== eu);
  const ultimaMinha = propostas.find((p) => p.author.id === eu && p.status !== 'PENDENTE' && p.status !== 'RETIRADA');
  if (!publicado && !propostas.length) return null;
  return (
    <div className="space-y-2 text-sm">
      {publicado && (
        <p className="rounded-lg bg-sacred-50 px-3 py-2 text-sacred-700 dark:bg-sacred-800 dark:text-parchment-100">
          Este conteúdo está <strong>publicado</strong>. As alterações que guardar ficam numa <strong>proposta</strong>; o
          público continua a ver a versão actual até um moderador aprovar.{' '}
          <a href="/admin/biblioteca/propostas" className="font-semibold underline">Ver propostas</a>
        </p>
      )}
      {minhaPendente && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          O formulário mostra a sua <strong>proposta pendente</strong> (actualizada em {dataHora(minhaPendente.updatedAt)}). Ao
          guardar, actualiza essa proposta.
        </p>
      )}
      {ultimaMinha && !minhaPendente && (
        <p
          className={`rounded-lg px-3 py-2 ${ultimaMinha.status === 'APROVADA' ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'}`}
        >
          A sua última proposta foi <strong>{ESTADOS_PROPOSTA[ultimaMinha.status].toLowerCase()}</strong>
          {ultimaMinha.decidedBy ? ` por ${ultimaMinha.decidedBy.name}` : ''}
          {ultimaMinha.decidedAt ? ` em ${dataHora(ultimaMinha.decidedAt)}` : ''}.
          {ultimaMinha.reason && <> Motivo: «{ultimaMinha.reason}»</>}
        </p>
      )}
      {outrasPendentes.length > 0 && (
        <p className="rounded-lg bg-parchment-100 px-3 py-2 text-sacred-700 dark:bg-sacred-800 dark:text-parchment-100">
          {outrasPendentes.length === 1 ? 'Há 1 proposta pendente' : `Há ${outrasPendentes.length} propostas pendentes`} de
          outra pessoa ({outrasPendentes.map((p) => p.author.name).join(', ')}). Se uma for aprovada primeiro, as restantes
          ficam desactualizadas e têm de ser refeitas.
        </p>
      )}
    </div>
  );
}

/** Mensagem do resultado de guardar (aplicado / proposta / sem alterações). */
export function mensagemGuardar(r: { resultado?: string } | null, nome: string): { tipo: 'ok' | 'erro'; texto: string } {
  if (r?.resultado === 'proposta') return { tipo: 'ok', texto: `Proposta guardada. ${nome} publicada continua igual até um moderador aprovar.` };
  if (r?.resultado === 'sem-alteracoes') return { tipo: 'ok', texto: 'Não há alterações para guardar.' };
  return { tipo: 'ok', texto: `${nome} guardada.` };
}
