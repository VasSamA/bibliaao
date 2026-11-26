import { BadRequestException } from '@nestjs/common';

/**
 * Conteúdo de uma leitura: lista ordenada de blocos estruturados. Não guarda
 * HTML nem paginação visual; o leitor decide como apresentar cada bloco.
 * No texto dos blocos aceita-se apenas `**negrito**` e `*itálico*`.
 */
export const TIPOS_BLOCO = [
  'paragrafo',
  'titulo',
  'pergunta',
  'citacao',
  'biblico',
  'destaque',
  'lista',
  'imagem',
] as const;

export type TipoBloco = (typeof TIPOS_BLOCO)[number];

export type BlocoLeitura =
  | { tipo: 'paragrafo' | 'titulo' | 'pergunta' | 'destaque'; texto: string }
  | { tipo: 'citacao'; texto: string; fonte?: string }
  | { tipo: 'biblico'; texto: string; referencia?: string }
  | { tipo: 'lista'; itens: string[] }
  | { tipo: 'imagem'; url: string; alt: string; legenda?: string };

const MAX_BLOCOS = 400;
const MAX_TEXTO = 20000;
const MAX_CURTO = 300;

function texto(valor: unknown, campo: string, indice: number, max = MAX_TEXTO, obrigatorio = true): string | undefined {
  if (valor === undefined || valor === null || valor === '') {
    if (obrigatorio) throw new BadRequestException(`Bloco ${indice + 1}: o campo "${campo}" é obrigatório.`);
    return undefined;
  }
  if (typeof valor !== 'string') throw new BadRequestException(`Bloco ${indice + 1}: "${campo}" tem de ser texto.`);
  const limpo = valor.replace(/\r\n/g, '\n').trim();
  if (!limpo && obrigatorio) throw new BadRequestException(`Bloco ${indice + 1}: o campo "${campo}" é obrigatório.`);
  if (limpo.length > max) throw new BadRequestException(`Bloco ${indice + 1}: "${campo}" excede ${max} caracteres.`);
  return limpo || undefined;
}

/** Endereço de imagem aceite: https absoluto ou caminho do próprio site. */
export function urlImagemValida(url: string): boolean {
  return /^https:\/\/[^\s<>"]+$/i.test(url) || /^\/[^\s<>"]*$/.test(url);
}

/** Valida e normaliza o conteúdo recebido da administração. Descarta campos desconhecidos. */
export function normalizarBlocos(entrada: unknown): BlocoLeitura[] {
  if (entrada === undefined || entrada === null) return [];
  if (!Array.isArray(entrada)) throw new BadRequestException('O conteúdo tem de ser uma lista de blocos.');
  if (entrada.length > MAX_BLOCOS) throw new BadRequestException(`O conteúdo excede ${MAX_BLOCOS} blocos.`);

  return entrada.map((bruto, i): BlocoLeitura => {
    if (!bruto || typeof bruto !== 'object') throw new BadRequestException(`Bloco ${i + 1}: formato inválido.`);
    const b = bruto as Record<string, unknown>;
    const tipo = b.tipo as TipoBloco;
    switch (tipo) {
      case 'paragrafo':
      case 'pergunta':
      case 'destaque':
        return { tipo, texto: texto(b.texto, 'texto', i)! };
      case 'titulo':
        return { tipo, texto: texto(b.texto, 'texto', i, MAX_CURTO)! };
      case 'citacao': {
        const fonte = texto(b.fonte, 'fonte', i, MAX_CURTO, false);
        return { tipo, texto: texto(b.texto, 'texto', i)!, ...(fonte ? { fonte } : {}) };
      }
      case 'biblico': {
        const referencia = texto(b.referencia, 'referencia', i, MAX_CURTO, false);
        return { tipo, texto: texto(b.texto, 'texto', i)!, ...(referencia ? { referencia } : {}) };
      }
      case 'lista': {
        if (!Array.isArray(b.itens) || b.itens.length === 0) {
          throw new BadRequestException(`Bloco ${i + 1}: a lista precisa de pelo menos um item.`);
        }
        const itens = b.itens.map((item) => texto(item, 'itens', i, 2000, false)).filter((x): x is string => !!x);
        if (itens.length === 0) throw new BadRequestException(`Bloco ${i + 1}: a lista precisa de pelo menos um item.`);
        return { tipo, itens };
      }
      case 'imagem': {
        const url = texto(b.url, 'url', i, 2000)!;
        if (!urlImagemValida(url)) {
          throw new BadRequestException(`Bloco ${i + 1}: o endereço da imagem tem de começar por https:// ou /.`);
        }
        const legenda = texto(b.legenda, 'legenda', i, MAX_CURTO, false);
        // Texto alternativo obrigatório: acessibilidade (leitores de ecrã).
        return { tipo, url, alt: texto(b.alt, 'alt', i, MAX_CURTO)!, ...(legenda ? { legenda } : {}) };
      }
      default:
        throw new BadRequestException(
          `Bloco ${i + 1}: tipo "${String(b.tipo)}" desconhecido. Tipos aceites: ${TIPOS_BLOCO.join(', ')}.`,
        );
    }
  });
}
