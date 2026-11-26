'use client';

import { api } from '@/lib/api';
import { temSessao as sessaoIniciada, utilizadorActual } from '@/lib/sessao';

/**
 * Progresso de leitura da biblioteca, no dispositivo e na conta.
 *
 * Resolução de conflitos (igual no dispositivo e no servidor):
 * - «Continuar a ler»: fica a leitura aberta mais recentemente (hora de abertura).
 * - "Lida": por leitura, ganha a alteração mais recente (hora da alteração);
 *   em empate, "lida" ganha. Marcas locais mais recentes do que as da conta
 *   são enviadas para a conta; as da conta mais recentes substituem as locais.
 * - Ao terminar sessão, apaga-se deste dispositivo o progresso associado à
 *   conta (continua guardado na conta); o progresso anónimo mantém-se.
 */
export type Marca = { lida: boolean; em: string };
export type ProgressoLocal = {
  estudo: string;
  estudoTitulo: string;
  unidade: string;
  unidadeTitulo: string;
  leitura: string;
  leituraTitulo: string;
  leituraRotulo: string | null;
  atualizadoEm: string;
  marcas: Record<string, Marca>; // por id da leitura
  concluidas?: string[]; // formato antigo ("unidade/leitura"), só leitura
  conta?: string | null;
};

type ProgressoApi = {
  estudo: { slug: string; title: string };
  leitura: { slug: string; label: string | null; title: string; unidade: { slug: string; title: string } } | null;
  updatedAt: string | null;
  marcas: Array<{ readingId: string; completed: boolean; changedAt: string }>;
};

const CHAVE = 'biblia_biblioteca_progresso';

function ler(): Record<string, ProgressoLocal> {
  try {
    const todos = JSON.parse(localStorage.getItem(CHAVE) ?? '{}') ?? {};
    for (const p of Object.values(todos) as ProgressoLocal[]) p.marcas ??= {};
    return todos;
  } catch {
    return {};
  }
}
function gravar(todos: Record<string, ProgressoLocal>) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(todos));
  } catch {
    /* armazenamento indisponível (modo privado, quota): ignora */
  }
}

export const temSessao = sessaoIniciada;

export function progressoLocal(estudo: string): ProgressoLocal | null {
  return ler()[estudo] ?? null;
}

export function todosLocais(): ProgressoLocal[] {
  return Object.values(ler()).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
}

/** Ao terminar sessão: remove o que pertence à conta; mantém o progresso anónimo. */
export function limparProgressoDaConta() {
  const todos = ler();
  for (const [k, p] of Object.entries(todos)) if (p.conta) delete todos[k];
  gravar(todos);
}

const maisRecente = (a: string | null | undefined, b: string | null | undefined) => (a ?? '') > (b ?? '');

/** Junta marcas: por leitura, a mais recente; empate -> lida. */
function juntarMarcas(local: Record<string, Marca>, conta: ProgressoApi['marcas']): Record<string, Marca> {
  const r: Record<string, Marca> = { ...local };
  for (const m of conta) {
    const l = r[m.readingId];
    if (!l || maisRecente(m.changedAt, l.em) || (m.changedAt === l.em && m.completed)) r[m.readingId] = { lida: m.completed, em: m.changedAt };
  }
  return r;
}

function daApi(p: ProgressoApi, local?: ProgressoLocal | null): ProgressoLocal | null {
  if (!p.leitura && !local) return null;
  const usarConta = p.leitura && (!local || maisRecente(p.updatedAt, local.atualizadoEm));
  return {
    ...(local ?? ({} as ProgressoLocal)),
    ...(usarConta
      ? {
          estudo: p.estudo.slug,
          estudoTitulo: p.estudo.title,
          unidade: p.leitura!.unidade.slug,
          unidadeTitulo: p.leitura!.unidade.title,
          leitura: p.leitura!.slug,
          leituraTitulo: p.leitura!.title,
          leituraRotulo: p.leitura!.label,
          atualizadoEm: p.updatedAt!,
        }
      : {}),
    marcas: juntarMarcas(local?.marcas ?? {}, p.marcas),
  } as ProgressoLocal;
}

/** O mais recente entre o dispositivo e a conta. */
export async function obterProgresso(estudo: string): Promise<ProgressoLocal | null> {
  const local = progressoLocal(estudo);
  if (!sessaoIniciada()) return local;
  try {
    const remoto = await api.get<ProgressoApi | null>(`/biblioteca/estudos/${encodeURIComponent(estudo)}/progresso`);
    return remoto ? daApi(remoto, local) ?? local : local;
  } catch {
    return local;
  }
}

export async function listaEmCurso(): Promise<ProgressoLocal[]> {
  const locais = todosLocais();
  if (!sessaoIniciada()) return locais;
  try {
    const remotos = (await api.get<ProgressoApi[]>('/biblioteca/progresso'))
      .map((p) => daApi(p, locais.find((l) => l.estudo === p.estudo.slug)))
      .filter((p): p is ProgressoLocal => Boolean(p && p.leitura));
    const porEstudo = new Map<string, ProgressoLocal>();
    for (const p of [...remotos, ...locais]) {
      const atual = porEstudo.get(p.estudo);
      if (!atual || maisRecente(p.atualizadoEm, atual.atualizadoEm)) porEstudo.set(p.estudo, p);
    }
    return [...porEstudo.values()].sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
  } catch {
    return locais;
  }
}

/** Estado "lida" de uma leitura no progresso local (inclui o formato antigo). */
export function estaLida(p: ProgressoLocal | null, readingId: string, chaveAntiga: string): boolean {
  if (!p) return false;
  const m = p.marcas?.[readingId];
  if (m) return m.lida;
  return p.concluidas?.includes(chaveAntiga) ?? false;
}

/**
 * Regista a abertura de uma leitura (e, se `concluida` vier, o estado "lida")
 * no dispositivo e na conta, e devolve o progresso já reconciliado.
 */
export async function registarLeitura(
  dados: Omit<ProgressoLocal, 'atualizadoEm' | 'marcas' | 'concluidas' | 'conta'> & { readingId: string; concluida?: boolean },
): Promise<ProgressoLocal> {
  const { readingId, concluida, ...resto } = dados;
  const agora = new Date().toISOString();
  const todos = ler();
  const anterior = todos[resto.estudo];
  const marcas = { ...(anterior?.marcas ?? {}) };
  // Migra o formato antigo desta leitura.
  const chaveAntiga = `${resto.unidade}/${resto.leitura}`;
  if (!marcas[readingId] && anterior?.concluidas?.includes(chaveAntiga)) marcas[readingId] = { lida: true, em: anterior.atualizadoEm };
  if (concluida !== undefined) marcas[readingId] = { lida: concluida, em: agora };
  const conta = sessaoIniciada() ? utilizadorActual() : null;
  todos[resto.estudo] = { ...resto, atualizadoEm: agora, marcas, concluidas: anterior?.concluidas, conta: conta ?? anterior?.conta ?? null };
  gravar(todos);

  if (!conta) return todos[resto.estudo];
  try {
    const remoto = await api.put<ProgressoApi | null>('/biblioteca/progresso', {
      readingId,
      abertaEm: agora,
      ...(concluida !== undefined ? { concluida, alteradoEm: agora } : {}),
    });
    if (!remoto) return todos[resto.estudo];
    // Envia para a conta as marcas deste dispositivo mais recentes do que as da conta.
    const daConta = new Map(remoto.marcas.map((m) => [m.readingId, m]));
    const enviar = Object.entries(marcas).filter(([id, m]) => {
      const c = daConta.get(id);
      return id !== readingId && (!c || maisRecente(m.em, c.changedAt));
    });
    for (const [id, m] of enviar) {
      try {
        await api.put('/biblioteca/progresso', { readingId: id, concluida: m.lida, alteradoEm: m.em, apenasMarca: true });
      } catch {
        /* leitura despublicada entretanto: ignora */
      }
    }
    const final = ler();
    final[resto.estudo] = { ...final[resto.estudo], marcas: juntarMarcas(final[resto.estudo].marcas, remoto.marcas), conta };
    gravar(final);
    return final[resto.estudo];
  } catch {
    return todos[resto.estudo];
  }
}
