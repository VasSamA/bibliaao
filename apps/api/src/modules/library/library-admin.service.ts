import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ContentStatus, LibraryRevisionStatus, Prisma } from '@prisma/client';
import { auditar } from '../../common/utils/auditoria';
import { PrismaService } from '../../prisma/prisma.service';
import { normalizarBlocos } from './content-blocks';
import {
  CreateCollectionDto,
  CreateReadingDto,
  CreateStudyDto,
  CreateUnitDto,
  UpdateCollectionDto,
  UpdateReadingDto,
  UpdateStudyDto,
  UpdateUnitDto,
} from './dto/library.dto';

export const TIPOS = ['colecoes', 'estudos', 'unidades', 'leituras'] as const;
export type Tipo = (typeof TIPOS)[number];

const NOMES: Record<Tipo, string> = {
  colecoes: 'Colecção',
  estudos: 'Estudo',
  unidades: 'Unidade',
  leituras: 'Leitura',
};

/** Converte "AAAA-MM-DD" num Date (coluna DATE); null limpa o campo; undefined não mexe. */
function data(valor: string | null | undefined): Date | null | undefined {
  if (valor === undefined) return undefined;
  if (valor === null || valor === '') return null;
  const d = new Date(`${valor}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== valor) {
    throw new BadRequestException(`Data inválida: ${valor}.`);
  }
  return d;
}

/** Campos obrigatórios não podem ser limpos com null num PATCH. */
function semNulosObrigatorios<T extends object>(dto: T, campos: string[]): T {
  const valores = dto as Record<string, unknown>;
  for (const c of campos) {
    if (c in valores && (valores[c] === null || valores[c] === '')) {
      throw new BadRequestException(`O campo "${c}" não pode ficar vazio.`);
    }
  }
  return dto;
}

function erroPrisma(e: unknown, tipo: Tipo): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === 'P2002') {
      throw new ConflictException(`Já existe ${NOMES[tipo].toLowerCase()} com este endereço (slug) neste nível.`);
    }
    if (e.code === 'P2025') throw new NotFoundException(`${NOMES[tipo]} não encontrada.`);
    if (e.code === 'P2003') throw new BadRequestException('Referência inválida ao nível acima.');
  }
  throw e;
}

export type Autor = { id: string; role?: string };

const OBRIGATORIOS: Record<Tipo, string[]> = {
  colecoes: ['title', 'slug'],
  estudos: ['title', 'slug', 'collectionId', 'unitLabel', 'readingLabel'],
  unidades: ['title', 'slug', 'studyId'],
  leituras: ['title', 'slug', 'unitId'],
};
const PAI: Record<Tipo, string | null> = { colecoes: null, estudos: 'collectionId', unidades: 'studyId', leituras: 'unitId' };
/** Onde o slug tem de ser único: global (colecções, estudos) ou dentro do nível acima. */
const ESCOPO_SLUG: Record<Tipo, boolean> = { colecoes: false, estudos: false, unidades: true, leituras: true };
const CAMPOS_DATA = ['startsOn', 'endsOn', 'date'];

/** Converte os campos recebidos para a forma JSON guardada nas propostas (datas "AAAA-MM-DD"). */
function serializar(tipo: Tipo, campos: Record<string, any>): Record<string, any> {
  const r: Record<string, any> = {};
  for (const [k, v] of Object.entries(campos)) {
    if (v === undefined) continue;
    if (CAMPOS_DATA.includes(k)) {
      const d = data(v);
      r[k] = d ? d.toISOString().slice(0, 10) : null;
    } else if (k === 'references') r[k] = (v ?? []).map((x: string) => x.trim()).filter(Boolean);
    else if (k === 'content') r[k] = normalizarBlocos(v);
    else r[k] = v;
  }
  if (tipo !== 'leituras') delete r.content;
  return r;
}

function comparavel(k: string, v: unknown): string {
  if (v instanceof Date) return JSON.stringify(CAMPOS_DATA.includes(k) ? v.toISOString().slice(0, 10) : v.toISOString());
  return JSON.stringify(v ?? null);
}

function diferencas(atual: Record<string, any>, novos: Record<string, any>) {
  const m: Record<string, any> = {};
  for (const [k, v] of Object.entries(novos)) if (comparavel(k, atual[k]) !== comparavel(k, v)) m[k] = v;
  return m;
}

function serializarAtual(atual: Record<string, any>, campos: string[]) {
  return Object.fromEntries(campos.map((k) => [k, JSON.parse(comparavel(k, atual[k]))]));
}
const anteriores = (atual: Record<string, any>, m: Record<string, any>) => serializarAtual(atual, Object.keys(m));

/** Forma JSON (proposta) -> dados Prisma. */
function paraBase(m: Record<string, any>) {
  const r: Record<string, any> = {};
  for (const [k, v] of Object.entries(m)) {
    if (CAMPOS_DATA.includes(k)) r[k] = v ? new Date(`${v}T00:00:00.000Z`) : null;
    else if (k === 'content') r[k] = v as Prisma.InputJsonValue;
    else if (k === 'status') r[k] = v as ContentStatus;
    else r[k] = v;
  }
  return r;
}

/**
 * Gestão da biblioteca na administração. Vê e edita conteúdo em qualquer
 * estado; publicar e despublicar têm endpoints próprios (perfil superior).
 */
@Injectable()
export class LibraryAdminService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- Leitura (administração) ----------

  async colecoes() {
    const lista = await this.prisma.libraryCollection.findMany({
      orderBy: [{ order: 'asc' }, { title: 'asc' }],
      include: {
        studies: {
          orderBy: [{ order: 'asc' }, { title: 'asc' }],
          select: {
            id: true,
            slug: true,
            title: true,
            subtitle: true,
            status: true,
            order: true,
            year: true,
            quarter: true,
            coverImageUrl: true,
            version: true,
            _count: { select: { units: true } },
          },
        },
      },
    });
    const pendentes = await this.pendentesPor([...lista.map((c) => c.id), ...lista.flatMap((c) => c.studies.map((s) => s.id)), 'raiz']);
    return { colecoes: lista, pendentes };
  }

  async estudo(id: string) {
    const estudo = await this.prisma.libraryStudy.findUnique({
      where: { id },
      include: {
        collection: { select: { id: true, slug: true, title: true, status: true } },
        units: {
          orderBy: [{ order: 'asc' }, { number: 'asc' }, { createdAt: 'asc' }],
          include: {
            readings: {
              orderBy: [{ order: 'asc' }, { date: 'asc' }, { createdAt: 'asc' }],
              select: { id: true, slug: true, label: true, title: true, date: true, status: true, order: true, version: true },
            },
          },
        },
      },
    });
    if (!estudo) throw new NotFoundException('Estudo não encontrado.');
    const ids = [estudo.id, ...estudo.units.map((u) => u.id), ...estudo.units.flatMap((u) => u.readings.map((r) => r.id))];
    return { ...estudo, pendentes: await this.pendentesPor(ids) };
  }

  async leitura(id: string) {
    const leitura = await this.prisma.libraryReading.findUnique({
      where: { id },
      include: {
        unit: {
          select: {
            id: true,
            slug: true,
            title: true,
            number: true,
            status: true,
            study: { select: { id: true, slug: true, title: true, status: true, unitLabel: true, readingLabel: true } },
          },
        },
      },
    });
    if (!leitura) throw new NotFoundException('Leitura não encontrada.');
    return { ...leitura, propostas: await this.propostasRecentes('leituras', id) };
  }

  /** Últimas propostas de um conteúdo (pendentes primeiro), para o editor mostrar estado e motivo. */
  async propostasRecentes(tipo: Tipo, id: string) {
    const l = await this.prisma.libraryRevision.findMany({
      where: { entityType: tipo, entityId: id, kind: 'campos' },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: { author: { select: { id: true, name: true } }, decidedBy: { select: { id: true, name: true } } },
    });
    return l.sort((a, b) => Number(b.status === 'PENDENTE') - Number(a.status === 'PENDENTE'));
  }

  async propostasDoConteudo(tipo: Tipo, id: string) {
    return this.propostasRecentes(tipo, id);
  }

  // ---------- Criar ----------

  private async proximaOrdem(tipo: Tipo, paiId?: string) {
    const agg =
      tipo === 'colecoes'
        ? await this.prisma.libraryCollection.aggregate({ _max: { order: true } })
        : tipo === 'estudos'
          ? await this.prisma.libraryStudy.aggregate({ _max: { order: true }, where: { collectionId: paiId } })
          : tipo === 'unidades'
            ? await this.prisma.libraryUnit.aggregate({ _max: { order: true }, where: { studyId: paiId } })
            : await this.prisma.libraryReading.aggregate({ _max: { order: true }, where: { unitId: paiId } });
    return (agg._max.order ?? -1) + 1;
  }

  async criarColecao(dto: CreateCollectionDto) {
    try {
      return await this.prisma.libraryCollection.create({
        data: {
          ...dto,
          status: (dto.status as ContentStatus) ?? ContentStatus.RASCUNHO,
          order: dto.order ?? (await this.proximaOrdem('colecoes')),
        },
      });
    } catch (e) {
      erroPrisma(e, 'colecoes');
    }
  }

  async criarEstudo(dto: CreateStudyDto) {
    const { startsOn, endsOn, ...resto } = dto;
    try {
      return await this.prisma.libraryStudy.create({
        data: {
          ...resto,
          startsOn: data(startsOn),
          endsOn: data(endsOn),
          status: (dto.status as ContentStatus) ?? ContentStatus.RASCUNHO,
          order: dto.order ?? (await this.proximaOrdem('estudos', dto.collectionId)),
        },
      });
    } catch (e) {
      erroPrisma(e, 'estudos');
    }
  }

  async criarUnidade(dto: CreateUnitDto) {
    const { startsOn, endsOn, ...resto } = dto;
    try {
      return await this.prisma.libraryUnit.create({
        data: {
          ...resto,
          startsOn: data(startsOn),
          endsOn: data(endsOn),
          status: (dto.status as ContentStatus) ?? ContentStatus.RASCUNHO,
          order: dto.order ?? (await this.proximaOrdem('unidades', dto.studyId)),
        },
      });
    } catch (e) {
      erroPrisma(e, 'unidades');
    }
  }

  async criarLeitura(dto: CreateReadingDto) {
    const { date, content, ...resto } = dto;
    try {
      return await this.prisma.libraryReading.create({
        data: {
          ...resto,
          references: (dto.references ?? []).map((r) => r.trim()).filter(Boolean),
          date: data(date),
          content: normalizarBlocos(content) as unknown as Prisma.InputJsonValue,
          status: (dto.status as ContentStatus) ?? ContentStatus.RASCUNHO,
          order: dto.order ?? (await this.proximaOrdem('leituras', dto.unitId)),
        },
      });
    } catch (e) {
      erroPrisma(e, 'leituras');
    }
  }

  // ---------- Editar (directo em rascunho; proposta se publicado) ----------

  editarColecao(id: string, dto: UpdateCollectionDto, autor: Autor) {
    return this.editar('colecoes', id, dto, autor);
  }
  editarEstudo(id: string, dto: UpdateStudyDto, autor: Autor) {
    return this.editar('estudos', id, dto, autor);
  }
  editarUnidade(id: string, dto: UpdateUnitDto, autor: Autor) {
    return this.editar('unidades', id, dto, autor);
  }
  editarLeitura(id: string, dto: UpdateReadingDto, autor: Autor) {
    return this.editar('leituras', id, dto, autor);
  }

  private delegado(tipo: Tipo, tx: Prisma.TransactionClient = this.prisma): any {
    return { colecoes: tx.libraryCollection, estudos: tx.libraryStudy, unidades: tx.libraryUnit, leituras: tx.libraryReading }[tipo];
  }

  /**
   * Regra editorial:
   * - Conteúdo NÃO publicado: a alteração aplica-se logo (é invisível ao público).
   * - Conteúdo PUBLICADO: a alteração fica numa proposta (library_revisions); o
   *   público continua a ver a versão aprovada até um moderador aprovar.
   * - Em ambos os casos, `version` protege contra sobreposições silenciosas:
   *   quem guardar com uma versão antiga recebe 409.
   */
  private async editar(tipo: Tipo, id: string, dto: Record<string, any>, autor: Autor) {
    const { version, ...campos } = dto;
    semNulosObrigatorios(campos, OBRIGATORIOS[tipo]);
    const atual = await this.delegado(tipo).findUnique({ where: { id } });
    if (!atual) throw new NotFoundException(`${NOMES[tipo]} não encontrada.`);
    if (version !== undefined && version !== atual.version) {
      throw new ConflictException(
        `Outra pessoa alterou este conteúdo entretanto (versão ${atual.version}, abriu a ${version}). Recarregue antes de guardar.`,
      );
    }
    const novos = serializar(tipo, campos);
    const mudancas = diferencas(atual, novos);
    if (Object.keys(mudancas).length === 0) return { resultado: 'sem-alteracoes', item: atual };

    if (atual.status === ContentStatus.PUBLICADO) {
      if ('status' in mudancas) {
        throw new BadRequestException('Este conteúdo está publicado. Use "Despublicar" para mudar o estado.');
      }
      await this.validarMudancas(tipo, id, atual, mudancas);
      const proposta = await this.guardarProposta(tipo, id, 'campos', atual.version, mudancas, anteriores(atual, mudancas), autor);
      return { resultado: 'proposta', proposta };
    }

    try {
      const r = await this.delegado(tipo).updateMany({
        where: { id, version: atual.version },
        data: { ...paraBase(mudancas), version: { increment: 1 } },
      });
      if (r.count === 0) throw new ConflictException('Outra pessoa alterou este conteúdo entretanto. Recarregue antes de guardar.');
    } catch (e) {
      erroPrisma(e, tipo);
    }
    await auditar(this.prisma, {
      userId: autor.id,
      action: 'biblioteca.editar',
      entityType: `library.${tipo}`,
      entityId: id,
      metadata: { campos: Object.keys(mudancas), versao: atual.version + 1 },
    });
    return { resultado: 'aplicada', item: await this.delegado(tipo).findUnique({ where: { id } }) };
  }

  /** Valida antes de propor (endereço único no nível, nível acima existente). */
  private async validarMudancas(tipo: Tipo, id: string, atual: any, m: Record<string, any>) {
    const pai = PAI[tipo];
    const paiId = pai ? m[pai] ?? atual[pai] : null;
    if (pai && m[pai]) {
      const tipoPai = ({ collectionId: 'colecoes', studyId: 'estudos', unitId: 'unidades' } as const)[pai as 'collectionId'];
      if (!(await this.delegado(tipoPai).findUnique({ where: { id: m[pai] } }))) {
        throw new BadRequestException('O nível acima indicado não existe.');
      }
    }
    if (m.slug) {
      const igual = await this.delegado(tipo).findFirst({ where: { slug: m.slug, id: { not: id }, ...(pai && ESCOPO_SLUG[tipo] ? { [pai]: paiId } : {}) } });
      if (igual) throw new ConflictException(`Já existe ${NOMES[tipo].toLowerCase()} com este endereço (slug) neste nível.`);
    }
  }

  /** Cria a proposta, ou actualiza a proposta pendente do mesmo autor sobre a mesma versão. */
  private async guardarProposta(
    tipo: Tipo,
    entityId: string,
    kind: 'campos' | 'ordem',
    baseVersion: number,
    changes: Record<string, any>,
    previous: Record<string, any>,
    autor: Autor,
  ) {
    const minha = await this.prisma.libraryRevision.findFirst({
      where: { entityType: tipo, entityId, kind, authorId: autor.id, status: LibraryRevisionStatus.PENDENTE },
      orderBy: { createdAt: 'desc' },
    });
    let proposta;
    if (minha && minha.baseVersion === baseVersion && kind === 'campos') {
      proposta = await this.prisma.libraryRevision.update({
        where: { id: minha.id },
        data: { changes: changes as Prisma.InputJsonValue, previous: previous as Prisma.InputJsonValue },
      });
    } else {
      if (minha) {
        await this.prisma.libraryRevision.update({
          where: { id: minha.id },
          data: { status: LibraryRevisionStatus.RETIRADA, reason: 'Substituída por uma proposta mais recente do mesmo autor.' },
        });
      }
      proposta = await this.prisma.libraryRevision.create({
        data: {
          entityType: tipo,
          entityId,
          kind,
          baseVersion,
          changes: changes as Prisma.InputJsonValue,
          previous: previous as Prisma.InputJsonValue,
          authorId: autor.id,
        },
      });
    }
    await auditar(this.prisma, {
      userId: autor.id,
      action: 'biblioteca.proposta.guardar',
      entityType: `library.${tipo}`,
      entityId,
      metadata: { proposta: proposta.id, kind, baseVersion, campos: kind === 'campos' ? Object.keys(changes) : ['ordem'] },
    });
    return proposta;
  }

  // ---------- Publicar / despublicar ----------

  private async estadoDe(tipo: Tipo, id: string): Promise<ContentStatus> {
    const sel = { select: { status: true }, where: { id } } as const;
    const r =
      tipo === 'colecoes'
        ? await this.prisma.libraryCollection.findUnique(sel)
        : tipo === 'estudos'
          ? await this.prisma.libraryStudy.findUnique(sel)
          : tipo === 'unidades'
            ? await this.prisma.libraryUnit.findUnique(sel)
            : await this.prisma.libraryReading.findUnique(sel);
    if (!r) throw new NotFoundException(`${NOMES[tipo]} não encontrada.`);
    return r.status;
  }

  async publicar(tipo: Tipo, id: string, emCascata = false) {
    await this.estadoDe(tipo, id);
    const agora = new Date();
    // publishedAt guarda a primeira publicação real; republicar não a altera.
    const publicar = async (delegate: any, where: object) => {
      await delegate.updateMany({ where: { ...where, publishedAt: null }, data: { publishedAt: agora } });
      return delegate.updateMany({ where, data: { status: ContentStatus.PUBLICADO } });
    };
    return this.prisma.$transaction(async (tx) => {
      const delegados = {
        colecoes: tx.libraryCollection,
        estudos: tx.libraryStudy,
        unidades: tx.libraryUnit,
        leituras: tx.libraryReading,
      };
      await publicar(delegados[tipo], { id });
      let descendentes = 0;
      if (emCascata && tipo !== 'leituras') {
        // Em cascata publica só o que está em rascunho ou revisão; arquivado e rejeitado ficam como estão.
        const pendentes = { status: { in: [ContentStatus.RASCUNHO, ContentStatus.PENDENTE_APROVACAO] } };
        if (tipo === 'colecoes') {
          descendentes += (await publicar(tx.libraryStudy, { collectionId: id, ...pendentes })).count;
          descendentes += (await publicar(tx.libraryUnit, { study: { collectionId: id }, ...pendentes })).count;
          descendentes += (await publicar(tx.libraryReading, { unit: { study: { collectionId: id } }, ...pendentes })).count;
        } else if (tipo === 'estudos') {
          descendentes += (await publicar(tx.libraryUnit, { studyId: id, ...pendentes })).count;
          descendentes += (await publicar(tx.libraryReading, { unit: { studyId: id }, ...pendentes })).count;
        } else {
          descendentes += (await publicar(tx.libraryReading, { unitId: id, ...pendentes })).count;
        }
      }
      return { id, tipo, status: ContentStatus.PUBLICADO, descendentesPublicados: descendentes };
    });
  }

  /** Volta a rascunho. Os níveis abaixo deixam de estar visíveis (cascata), sem mudar o seu estado. */
  async despublicar(tipo: Tipo, id: string) {
    await this.estadoDe(tipo, id);
    const data = { status: ContentStatus.RASCUNHO };
    if (tipo === 'colecoes') await this.prisma.libraryCollection.update({ where: { id }, data });
    if (tipo === 'estudos') await this.prisma.libraryStudy.update({ where: { id }, data });
    if (tipo === 'unidades') await this.prisma.libraryUnit.update({ where: { id }, data });
    if (tipo === 'leituras') await this.prisma.libraryReading.update({ where: { id }, data });
    return { id, tipo, status: ContentStatus.RASCUNHO };
  }

  // ---------- Ordenar ----------

  /** Irmãos (mesmo nível acima) pela ordem actual. */
  private async irmaos(tipo: Tipo, paiId: string | null) {
    const pai = PAI[tipo];
    return this.delegado(tipo).findMany({
      where: pai ? { [pai]: paiId } : {},
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, status: true },
    }) as Promise<Array<{ id: string; status: ContentStatus }>>;
  }

  /**
   * Recebe TODOS os irmãos pela nova ordem. Se algum estiver publicado, a nova
   * ordem altera o que o público vê e fica em proposta; senão aplica-se logo.
   */
  async ordenar(tipo: Tipo, ids: string[], autor: Autor) {
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Lista com ids repetidos.');
    if (ids.length === 0) return { resultado: 'sem-alteracoes' };
    const pai = PAI[tipo];
    const itens = await this.delegado(tipo).findMany({ where: { id: { in: ids } }, select: { id: true, ...(pai ? { [pai]: true } : {}) } });
    if (itens.length !== ids.length) throw new NotFoundException('Algum dos elementos não existe.');
    const pais = new Set(itens.map((i: any) => (pai ? i[pai] : 'raiz')));
    if (pais.size > 1) throw new BadRequestException('Só se podem ordenar elementos do mesmo nível.');
    const paiId = pai ? (itens[0] as any)[pai] : null;
    const atuais = await this.irmaos(tipo, paiId);
    if (atuais.length !== ids.length) throw new BadRequestException('Envie todos os elementos deste nível, pela nova ordem.');
    const anterior = atuais.map((a) => a.id);
    if (anterior.join() === ids.join()) return { resultado: 'sem-alteracoes' };

    if (atuais.some((a) => a.status === ContentStatus.PUBLICADO)) {
      const proposta = await this.guardarProposta(tipo, paiId ?? 'raiz', 'ordem', 0, { ids }, { ids: anterior }, autor);
      return { resultado: 'proposta', proposta };
    }
    await this.aplicarOrdem(tipo, ids);
    await auditar(this.prisma, { userId: autor.id, action: 'biblioteca.ordenar', entityType: `library.${tipo}`, entityId: paiId ?? 'raiz', metadata: { ids } });
    return { resultado: 'aplicada' };
  }

  private async aplicarOrdem(tipo: Tipo, ids: string[], tx: Prisma.TransactionClient = this.prisma) {
    for (const [order, id] of ids.entries()) {
      await this.delegado(tipo, tx).update({ where: { id }, data: { order } });
    }
  }

  // ---------- Propostas: listar, aprovar, rejeitar, retirar ----------

  async propostas(filtro: { estado?: string; minhas?: boolean; entityId?: string }, eu: Autor) {
    const estados = Object.values(LibraryRevisionStatus) as string[];
    const lista = await this.prisma.libraryRevision.findMany({
      where: {
        ...(filtro.estado && estados.includes(filtro.estado) ? { status: filtro.estado as LibraryRevisionStatus } : {}),
        ...(filtro.minhas ? { authorId: eu.id } : {}),
        ...(filtro.entityId ? { entityId: filtro.entityId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { author: { select: { id: true, name: true } }, decidedBy: { select: { id: true, name: true } } },
    });
    return Promise.all(lista.map((r) => this.descrever(r)));
  }

  async proposta(id: string) {
    const r = await this.prisma.libraryRevision.findUnique({
      where: { id },
      include: { author: { select: { id: true, name: true } }, decidedBy: { select: { id: true, name: true } } },
    });
    if (!r) throw new NotFoundException('Proposta não encontrada.');
    const d = await this.descrever(r);
    // Valores actuais dos campos propostos (para mostrar se a versão mudou entretanto).
    let atuais: Record<string, unknown> | null = null;
    if (r.kind === 'campos') {
      const e = await this.delegado(r.entityType as Tipo).findUnique({ where: { id: r.entityId } });
      atuais = e ? serializarAtual(e, Object.keys(r.changes as object)) : null;
    } else {
      atuais = { ids: (await this.irmaos(r.entityType as Tipo, r.entityId === 'raiz' ? null : r.entityId)).map((a) => a.id) };
    }
    // Títulos dos elementos envolvidos numa proposta de ordem, para a mostrar legível.
    let titulos: Record<string, string> | undefined;
    if (r.kind === 'ordem') {
      const todos = [...new Set([...(r.changes as any).ids, ...(r.previous as any).ids])];
      const l = await this.delegado(r.entityType as Tipo).findMany({ where: { id: { in: todos } }, select: { id: true, title: true } });
      titulos = Object.fromEntries(l.map((x: any) => [x.id, x.title]));
    }
    return { ...d, atuais, titulos };
  }

  /** Título e versão actual do conteúdo a que a proposta se refere. */
  private async descrever(r: any) {
    const tipo = r.entityType as Tipo;
    let titulo: string | null = null;
    let versaoActual: number | null = null;
    let estudoId: string | null = null;
    if (r.kind === 'campos') {
      const e = await this.delegado(tipo).findUnique({ where: { id: r.entityId } });
      titulo = e?.title ?? null;
      versaoActual = e?.version ?? null;
      estudoId = tipo === 'estudos' ? r.entityId : tipo === 'unidades' ? e?.studyId : null;
      if (tipo === 'leituras' && e) estudoId = (await this.prisma.libraryUnit.findUnique({ where: { id: e.unitId } }))?.studyId ?? null;
    } else {
      const tipoPai = ({ estudos: 'colecoes', unidades: 'estudos', leituras: 'unidades' } as Record<string, Tipo>)[tipo];
      const p = tipoPai && r.entityId !== 'raiz' ? await this.delegado(tipoPai).findUnique({ where: { id: r.entityId } }) : null;
      titulo = r.entityId === 'raiz' ? 'Ordem das colecções' : p ? `Ordem em «${p.title}»` : '(nível apagado)';
      estudoId = tipoPai === 'estudos' ? r.entityId : tipoPai === 'unidades' ? p?.studyId ?? null : null;
    }
    return { ...r, titulo, versaoActual, estudoId };
  }

  async aprovar(id: string, eu: Autor) {
    const r = await this.prisma.libraryRevision.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Proposta não encontrada.');
    if (r.status !== LibraryRevisionStatus.PENDENTE) throw new ConflictException('Esta proposta já não está pendente.');
    const tipo = r.entityType as Tipo;
    const desactualizar = async (motivo: string) => {
      await this.prisma.libraryRevision.update({
        where: { id },
        data: { status: LibraryRevisionStatus.DESACTUALIZADA, reason: motivo, decidedById: eu.id, decidedAt: new Date() },
      });
      await auditar(this.prisma, { userId: eu.id, action: 'biblioteca.proposta.desactualizada', entityType: `library.${tipo}`, entityId: r.entityId, metadata: { proposta: id } });
      throw new ConflictException(`${motivo} O autor tem de refazer a proposta sobre a versão actual.`);
    };

    if (r.kind === 'ordem') {
      const atuais = (await this.irmaos(tipo, r.entityId === 'raiz' ? null : r.entityId)).map((a) => a.id);
      const base = (r.previous as { ids: string[] }).ids;
      const nova = (r.changes as { ids: string[] }).ids;
      if (atuais.join() !== base.join()) await desactualizar('A ordem mudou desde a proposta.');
      await this.prisma.$transaction(async (tx) => {
        await this.aplicarOrdem(tipo, nova, tx);
        await this.fecharAprovada(tx, r, eu);
      });
    } else {
      const atual = await this.delegado(tipo).findUnique({ where: { id: r.entityId } });
      if (!atual) await desactualizar('O conteúdo foi apagado.');
      if (atual.version !== r.baseVersion) await desactualizar('A versão publicada mudou desde a proposta.');
      try {
        await this.prisma.$transaction(async (tx) => {
          const u = await this.delegado(tipo, tx).updateMany({
            where: { id: r.entityId, version: r.baseVersion },
            data: { ...paraBase(r.changes as Record<string, any>), version: { increment: 1 } },
          });
          if (u.count === 0) throw new ConflictException('A versão mudou durante a aprovação. Tente de novo.');
          await this.fecharAprovada(tx, r, eu);
        });
      } catch (e) {
        erroPrisma(e, tipo);
      }
    }
    await auditar(this.prisma, {
      userId: eu.id,
      action: 'biblioteca.proposta.aprovar',
      entityType: `library.${tipo}`,
      entityId: r.entityId,
      metadata: { proposta: id, autor: r.authorId, autoAprovacao: r.authorId === eu.id },
    });
    return this.proposta(id);
  }

  /** Marca como aprovada e torna desactualizadas as outras pendentes sobre a mesma base. */
  private async fecharAprovada(tx: Prisma.TransactionClient, r: { id: string; entityType: string; entityId: string; kind: string }, eu: Autor) {
    await tx.libraryRevision.update({
      where: { id: r.id },
      data: { status: LibraryRevisionStatus.APROVADA, decidedById: eu.id, decidedAt: new Date() },
    });
    const outras = await tx.libraryRevision.findMany({
      where: { entityType: r.entityType, entityId: r.entityId, kind: r.kind, status: LibraryRevisionStatus.PENDENTE, id: { not: r.id } },
      select: { id: true },
    });
    if (outras.length) {
      await auditar(this.prisma, {
        userId: eu.id,
        action: 'biblioteca.proposta.desactualizada',
        entityType: `library.${r.entityType}`,
        entityId: r.entityId,
        metadata: { propostas: outras.map((o) => o.id), porAprovacaoDe: r.id },
      });
    }
    await tx.libraryRevision.updateMany({
      where: { id: { in: outras.map((o) => o.id) } },
      data: {
        status: LibraryRevisionStatus.DESACTUALIZADA,
        reason: 'Outra proposta sobre a mesma versão foi aprovada primeiro. Reveja a versão actual e proponha de novo.',
        decidedAt: new Date(),
      },
    });
  }

  async rejeitar(id: string, eu: Autor, motivo?: string) {
    const r = await this.prisma.libraryRevision.updateMany({
      where: { id, status: LibraryRevisionStatus.PENDENTE },
      data: { status: LibraryRevisionStatus.REJEITADA, reason: motivo?.trim() || null, decidedById: eu.id, decidedAt: new Date() },
    });
    if (r.count === 0) throw new ConflictException('Esta proposta não existe ou já não está pendente.');
    const p = await this.prisma.libraryRevision.findUnique({ where: { id } });
    await auditar(this.prisma, {
      userId: eu.id,
      action: 'biblioteca.proposta.rejeitar',
      entityType: `library.${p!.entityType}`,
      entityId: p!.entityId,
      metadata: { proposta: id, autor: p!.authorId, motivo: motivo ?? null },
    });
    return this.proposta(id);
  }

  async retirar(id: string, eu: Autor) {
    const r = await this.prisma.libraryRevision.updateMany({
      where: { id, status: LibraryRevisionStatus.PENDENTE, authorId: eu.id },
      data: { status: LibraryRevisionStatus.RETIRADA, decidedAt: new Date() },
    });
    if (r.count === 0) throw new ConflictException('Só o autor pode retirar uma proposta pendente.');
    await auditar(this.prisma, { userId: eu.id, action: 'biblioteca.proposta.retirar', entityType: 'library.proposta', entityId: id });
    return this.proposta(id);
  }

  /** Propostas pendentes por conteúdo (para os editores mostrarem avisos). */
  async pendentesPor(ids: string[]) {
    if (ids.length === 0) return {};
    const g = await this.prisma.libraryRevision.groupBy({
      by: ['entityId'],
      where: { entityId: { in: ids }, status: LibraryRevisionStatus.PENDENTE },
      _count: { _all: true },
    });
    return Object.fromEntries(g.map((x) => [x.entityId, x._count._all]));
  }

  // ---------- Apagar ----------

  /** Só apaga níveis vazios, para nunca levar lições ou leituras por arrasto. */
  async apagar(tipo: Tipo, id: string) {
    await this.estadoDe(tipo, id);
    if (tipo === 'colecoes' && (await this.prisma.libraryStudy.count({ where: { collectionId: id } })) > 0) {
      throw new ConflictException('A colecção ainda tem estudos. Apague-os ou mova-os primeiro.');
    }
    if (tipo === 'estudos' && (await this.prisma.libraryUnit.count({ where: { studyId: id } })) > 0) {
      throw new ConflictException('O estudo ainda tem unidades. Apague-as primeiro.');
    }
    if (tipo === 'unidades' && (await this.prisma.libraryReading.count({ where: { unitId: id } })) > 0) {
      throw new ConflictException('A unidade ainda tem leituras. Apague-as primeiro.');
    }
    if (tipo === 'colecoes') await this.prisma.libraryCollection.delete({ where: { id } });
    if (tipo === 'estudos') await this.prisma.libraryStudy.delete({ where: { id } });
    if (tipo === 'unidades') await this.prisma.libraryUnit.delete({ where: { id } });
    if (tipo === 'leituras') await this.prisma.libraryReading.delete({ where: { id } });
    // Propostas pendentes sobre este conteúdo (ou sobre a ordem dos seus filhos) deixam de fazer sentido.
    await this.prisma.libraryRevision.updateMany({
      where: { entityId: id, status: LibraryRevisionStatus.PENDENTE },
      data: { status: LibraryRevisionStatus.RETIRADA, reason: 'O conteúdo foi apagado.', decidedAt: new Date() },
    });
    return { ok: true };
  }
}
