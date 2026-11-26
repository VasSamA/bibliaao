/**
 * Biblioteca de Estudos: tipos, acesso à API pública e formatação.
 *
 * Hierarquia: Colecção -> Estudo (edição) -> Unidade -> Leitura. Os rótulos
 * públicos da unidade e da leitura vêm do estudo (`unitLabel`, `readingLabel`),
 * p. ex. "Lição"/"Dia" na Escola Sabatina, "Capítulo"/"Leitura" num livro.
 * A API só devolve conteúdo publicado; o resto responde 404.
 */
const API_URL = process.env.API_URL ?? 'http://localhost:4000/api/v1';

export type BlocoLeitura =
  | { tipo: 'paragrafo' | 'titulo' | 'pergunta' | 'destaque'; texto: string }
  | { tipo: 'citacao'; texto: string; fonte?: string }
  | { tipo: 'biblico'; texto: string; referencia?: string }
  | { tipo: 'lista'; itens: string[] }
  | { tipo: 'imagem'; url: string; alt: string; legenda?: string };

export type EstudoResumo = {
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
  unidadesPublicadas?: number;
};

export type Biblioteca = {
  totalEstudos: number;
  totalColecoes: number;
  colecoes: Array<{
    slug: string;
    title: string;
    description: string | null;
    coverImageUrl: string | null;
    estudos: EstudoResumo[];
  }>;
};

export type LeituraIndice = { slug: string; label: string | null; title: string; date: string | null };

export type UnidadeIndice = {
  slug: string;
  number: number | null;
  title: string;
  summary: string | null;
  coverImageUrl: string | null;
  coverImageAlt: string | null;
  startsOn: string | null;
  endsOn: string | null;
  leituras: LeituraIndice[];
};

export type Estudo = EstudoResumo & {
  collection: { slug: string; title: string };
  unidades: UnidadeIndice[];
};

export type UnidadeVizinha = { slug: string; number: number | null; title: string; primeiraLeitura: string | null } | null;

export type Unidade = {
  estudo: { slug: string; title: string; unitLabel: string; readingLabel: string; collection: { slug: string; title: string } };
  unidade: Omit<UnidadeIndice, 'leituras'> & { memoryVerseText: string | null; memoryVerseReference: string | null };
  leituras: LeituraIndice[];
  posicao: { indice: number; total: number };
  anterior: UnidadeVizinha;
  seguinte: UnidadeVizinha;
};

export type LeituraVizinha = {
  unidade: { slug: string; number: number | null; title: string };
  slug: string;
  label: string | null;
  title: string;
  mudaDeUnidade: boolean;
} | null;

export type Leitura = {
  estudo: {
    slug: string;
    title: string;
    unitLabel: string;
    readingLabel: string;
    credits: string | null;
    collection: { slug: string; title: string };
  };
  unidade: { slug: string; number: number | null; title: string; leituras: LeituraIndice[] };
  leitura: {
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
  };
  posicao: { indice: number; total: number };
  anterior: LeituraVizinha;
  seguinte: LeituraVizinha;
};

export type Resultado<T> = { dados: T | null; erro: boolean };

async function obter<T>(caminho: string): Promise<Resultado<T>> {
  try {
    const res = await fetch(`${API_URL}${caminho}`, { cache: 'no-store' });
    if (res.status === 404) return { dados: null, erro: false };
    if (!res.ok) return { dados: null, erro: true };
    return { dados: (await res.json()) as T, erro: false };
  } catch {
    return { dados: null, erro: true };
  }
}

const seg = encodeURIComponent;

export function getBiblioteca(filtros: { q?: string; colecao?: string } = {}) {
  const p = new URLSearchParams();
  if (filtros.q) p.set('q', filtros.q);
  if (filtros.colecao) p.set('colecao', filtros.colecao);
  const q = p.toString();
  return obter<Biblioteca>(`/biblioteca${q ? `?${q}` : ''}`);
}
export const getEstudo = (estudo: string) => obter<Estudo>(`/biblioteca/estudos/${seg(estudo)}`);
export const getUnidade = (estudo: string, unidade: string) =>
  obter<Unidade>(`/biblioteca/estudos/${seg(estudo)}/unidades/${seg(unidade)}`);
export const getLeitura = (estudo: string, unidade: string, leitura: string) =>
  obter<Leitura>(`/biblioteca/estudos/${seg(estudo)}/unidades/${seg(unidade)}/leituras/${seg(leitura)}`);

// ---------- Endereços ----------

export const BASE = '/estudos/biblioteca';
export const hrefEstudo = (e: string) => `${BASE}/${e}`;
export const hrefUnidade = (e: string, u: string) => `${BASE}/${e}/${u}`;
export const hrefLeitura = (e: string, u: string, l: string) => `${BASE}/${e}/${u}/${l}`;

// ---------- Datas (ortografia anterior ao Acordo de 1990: meses com maiúscula) ----------

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const DIAS_SEMANA = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

/** "AAAA-MM-DD" a partir do valor da API (coluna DATE devolvida como ISO à meia-noite UTC). */
export function diaISO(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(valor);
  return m ? m[1] : null;
}

function partes(dia: string) {
  const [a, m, d] = dia.split('-').map(Number);
  return { a, m, d, semana: new Date(Date.UTC(a, m - 1, d)).getUTCDay() };
}

/** "24 de Novembro de 2026" */
export function dataLonga(valor: string | null | undefined, comSemana = false): string | null {
  const dia = diaISO(valor);
  if (!dia) return null;
  const { a, m, d, semana } = partes(dia);
  return `${comSemana ? `${DIAS_SEMANA[semana]}, ` : ''}${d} de ${MESES[m - 1]} de ${a}`;
}

/** "21 a 27 de Novembro de 2026", "28 de Novembro a 4 de Dezembro de 2026" */
export function intervalo(inicio: string | null | undefined, fim: string | null | undefined): string | null {
  const i = diaISO(inicio);
  const f = diaISO(fim);
  if (!i && !f) return null;
  if (!i || !f || i === f) return dataLonga(i ?? f);
  const a = partes(i);
  const b = partes(f);
  if (a.a !== b.a) return `${dataLonga(i)} a ${dataLonga(f)}`;
  if (a.m !== b.m) return `${a.d} de ${MESES[a.m - 1]} a ${b.d} de ${MESES[b.m - 1]} de ${b.a}`;
  return `${a.d} a ${b.d} de ${MESES[b.m - 1]} de ${b.a}`;
}

/**
 * Data de hoje em Angola (Africa/Luanda), "AAAA-MM-DD". O público principal é
 * angolano; usar um fuso fixo evita que "hoje" dependa do relógio do servidor.
 */
export function hojeEmLuanda(agora = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Luanda',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(agora);
  } catch {
    // Runtime sem dados de fusos: Angola usa UTC+1 todo o ano (sem horário de Verão).
    return new Date(agora.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10);
  }
}

export function contemDia(inicio: string | null, fim: string | null, dia: string): boolean {
  const i = diaISO(inicio);
  const f = diaISO(fim);
  if (!i || !f) return false;
  return i <= dia && dia <= f;
}

/** Rótulo "4.º trimestre de 2026" / "2026" / null */
export function periodoEdicao(e: Pick<EstudoResumo, 'year' | 'quarter'>): string | null {
  if (e.quarter && e.year) return `${e.quarter}.º trimestre de ${e.year}`;
  if (e.year) return String(e.year);
  return null;
}

/** "Lição 9", ou só "Lição" se não houver número. */
export function nomeUnidade(unitLabel: string, numero: number | null): string {
  return numero !== null && numero !== undefined ? `${unitLabel} ${numero}` : unitLabel;
}

/** Texto do botão de leitura do dia. */
export function textoHoje(unitLabel: string): string {
  return unitLabel.toLowerCase() === 'lição' ? 'Ler a lição de hoje' : 'Ler a leitura de hoje';
}

/** Leitura publicada com a data de hoje, se existir. */
export function leituraDeHoje(
  unidades: Array<{ slug: string; leituras: LeituraIndice[] }>,
  hoje: string,
): { unidade: string; leitura: LeituraIndice } | null {
  for (const u of unidades) {
    const l = u.leituras.find((x) => diaISO(x.date) === hoje);
    if (l) return { unidade: u.slug, leitura: l };
  }
  return null;
}

/** Plural simples dos rótulos de unidade: Lição -> Lições, Capítulo -> Capítulos. */
export function plural(rotulo: string, n: number): string {
  if (n === 1) return rotulo;
  if (/ão$/i.test(rotulo)) return rotulo.replace(/ão$/i, 'ões');
  if (/[rsz]$/i.test(rotulo)) return `${rotulo}es`;
  return `${rotulo}s`;
}
