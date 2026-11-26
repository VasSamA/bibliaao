import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContentStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const PUBLICADO = ContentStatus.PUBLICADO;

/** Ordem configurada; o número e a data só desempatam. */
const ORDEM_UNIDADES: Prisma.LibraryUnitOrderByWithRelationInput[] = [
  { order: 'asc' },
  { number: 'asc' },
  { createdAt: 'asc' },
];
const ORDEM_LEITURAS: Prisma.LibraryReadingOrderByWithRelationInput[] = [
  { order: 'asc' },
  { date: 'asc' },
  { createdAt: 'asc' },
];

const CAMPOS_ESTUDO = {
  id: true,
  slug: true,
  title: true,
  subtitle: true,
  description: true,
  coverImageUrl: true,
  coverImageAlt: true,
  unitLabel: true,
  readingLabel: true,
  year: true,
  quarter: true,
  startsOn: true,
  endsOn: true,
  credits: true,
  publishedAt: true,
} satisfies Prisma.LibraryStudySelect;

const CAMPOS_LEITURA_INDICE = {
  id: true,
  slug: true,
  label: true,
  title: true,
  date: true,
  order: true,
} satisfies Prisma.LibraryReadingSelect;

const CAMPOS_UNIDADE_INDICE = {
  id: true,
  slug: true,
  number: true,
  title: true,
  summary: true,
  coverImageUrl: true,
  coverImageAlt: true,
  startsOn: true,
  endsOn: true,
} satisfies Prisma.LibraryUnitSelect;

type LeituraIndice = Prisma.LibraryReadingGetPayload<{ select: typeof CAMPOS_LEITURA_INDICE }>;

/**
 * Leitura pública da biblioteca e progresso do leitor. Só devolve conteúdo
 * cuja cadeia inteira (colecção, estudo, unidade, leitura) está PUBLICADO;
 * o resto responde 404, como se não existisse.
 */
@Injectable()
export class LibraryService {
  constructor(private readonly prisma: PrismaService) {}

  async biblioteca(params: { q?: string; colecao?: string }) {
    const q = params.q?.trim().slice(0, 100) || undefined;
    const filtroTexto: Prisma.LibraryStudyWhereInput | undefined = q
      ? {
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { subtitle: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        }
      : undefined;

    const colecoes = await this.prisma.libraryCollection.findMany({
      where: { status: PUBLICADO, ...(params.colecao ? { slug: params.colecao } : {}) },
      orderBy: [{ order: 'asc' }, { title: 'asc' }],
      select: {
        slug: true,
        title: true,
        description: true,
        coverImageUrl: true,
        studies: {
          where: { status: PUBLICADO, ...filtroTexto },
          orderBy: [{ order: 'asc' }, { year: 'desc' }, { quarter: 'desc' }, { title: 'asc' }],
          select: {
            ...CAMPOS_ESTUDO,
            _count: { select: { units: { where: { status: PUBLICADO } } } },
          },
        },
      },
    });

    // Total de estudos publicados (sem filtros), para a página decidir se mostra pesquisa e filtros.
    const totalEstudos = await this.prisma.libraryStudy.count({
      where: { status: PUBLICADO, collection: { status: PUBLICADO } },
    });
    const totalColecoes = await this.prisma.libraryCollection.count({
      where: { status: PUBLICADO, studies: { some: { status: PUBLICADO } } },
    });

    return {
      totalEstudos,
      totalColecoes,
      colecoes: colecoes
        .filter((c) => c.studies.length > 0)
        .map(({ studies, ...c }) => ({
          ...c,
          estudos: studies.map(({ _count, id: _id, ...e }) => ({ ...e, unidadesPublicadas: _count.units })),
        })),
    };
  }

  /** Estudo publicado com o índice completo (unidades e leituras publicadas, sem o texto). */
  private async arvore(slug: string) {
    const estudo = await this.prisma.libraryStudy.findFirst({
      where: { slug, status: PUBLICADO, collection: { status: PUBLICADO } },
      select: {
        ...CAMPOS_ESTUDO,
        collection: { select: { slug: true, title: true } },
        units: {
          where: { status: PUBLICADO },
          orderBy: ORDEM_UNIDADES,
          select: {
            ...CAMPOS_UNIDADE_INDICE,
            readings: { where: { status: PUBLICADO }, orderBy: ORDEM_LEITURAS, select: CAMPOS_LEITURA_INDICE },
          },
        },
      },
    });
    if (!estudo) throw new NotFoundException('Estudo não encontrado.');
    return estudo;
  }

  async estudo(slug: string) {
    const { id: _id, units, ...estudo } = await this.arvore(slug);
    return {
      ...estudo,
      unidades: units.map(({ id: _u, readings, ...u }) => ({
        ...u,
        leituras: readings.map(({ id: _l, order: _o, ...l }) => l),
      })),
    };
  }

  async unidade(slugEstudo: string, slugUnidade: string) {
    const { units, id: _id, ...estudo } = await this.arvore(slugEstudo);
    const i = units.findIndex((u) => u.slug === slugUnidade);
    if (i < 0) throw new NotFoundException('Unidade não encontrada.');

    const detalhe = await this.prisma.libraryUnit.findUnique({
      where: { id: units[i].id },
      select: { memoryVerseText: true, memoryVerseReference: true },
    });
    const resumo = (u: (typeof units)[number] | undefined) =>
      u ? { slug: u.slug, number: u.number, title: u.title, primeiraLeitura: u.readings[0]?.slug ?? null } : null;
    const { id: _u, readings, ...unidade } = units[i];

    return {
      estudo: { slug: estudo.slug, title: estudo.title, unitLabel: estudo.unitLabel, readingLabel: estudo.readingLabel, collection: estudo.collection },
      unidade: { ...unidade, ...detalhe },
      leituras: readings.map(({ id: _l, order: _o, ...l }) => l),
      posicao: { indice: i + 1, total: units.length },
      anterior: resumo(units[i - 1]),
      seguinte: resumo(units[i + 1]),
    };
  }

  async leitura(slugEstudo: string, slugUnidade: string, slugLeitura: string) {
    const { units, ...estudo } = await this.arvore(slugEstudo);
    const ui = units.findIndex((u) => u.slug === slugUnidade);
    if (ui < 0) throw new NotFoundException('Leitura não encontrada.');
    const unidade = units[ui];
    const li = unidade.readings.findIndex((r) => r.slug === slugLeitura);
    if (li < 0) throw new NotFoundException('Leitura não encontrada.');

    const leitura = await this.prisma.libraryReading.findUnique({
      where: { id: unidade.readings[li].id },
      select: {
        id: true,
        slug: true,
        label: true,
        title: true,
        date: true,
        coverImageUrl: true,
        coverImageAlt: true,
        memoryVerseText: true,
        memoryVerseReference: true,
        references: true,
        content: true,
      },
    });
    if (!leitura) throw new NotFoundException('Leitura não encontrada.');

    // Sequência global pela ordem configurada: passa de uma unidade para a
    // primeira leitura da unidade seguinte publicada (e vice-versa).
    const sequencia: Array<{ unidade: (typeof units)[number]; leitura: LeituraIndice }> = units.flatMap((u) =>
      u.readings.map((r) => ({ unidade: u, leitura: r })),
    );
    const gi = sequencia.findIndex((s) => s.leitura.id === leitura.id);
    const ref = (s: (typeof sequencia)[number] | undefined) =>
      s
        ? {
            unidade: { slug: s.unidade.slug, number: s.unidade.number, title: s.unidade.title },
            slug: s.leitura.slug,
            label: s.leitura.label,
            title: s.leitura.title,
            mudaDeUnidade: s.unidade.id !== unidade.id,
          }
        : null;

    return {
      estudo: {
        id: estudo.id,
        slug: estudo.slug,
        title: estudo.title,
        unitLabel: estudo.unitLabel,
        readingLabel: estudo.readingLabel,
        credits: estudo.credits,
        collection: estudo.collection,
      },
      unidade: {
        slug: unidade.slug,
        number: unidade.number,
        title: unidade.title,
        leituras: unidade.readings.map(({ id: _l, order: _o, ...l }) => l),
      },
      leitura,
      posicao: { indice: li + 1, total: unidade.readings.length },
      anterior: ref(sequencia[gi - 1]),
      seguinte: ref(sequencia[gi + 1]),
    };
  }

  // ---------- Progresso de leitura ("Continuar a ler") ----------
  //
  // Regras de concorrência (vários dispositivos da mesma conta):
  // - "Lida" é guardado por leitura (library_reading_marks), com a hora da
  //   alteração (changedAt). Leituras diferentes nunca se sobrepõem.
  // - Na mesma leitura ganha a alteração mais recente; em empate, "lida" ganha.
  //   A actualização é um único INSERT ... ON CONFLICT ... WHERE (atómico).
  // - "Continuar a ler" (última leitura aberta) segue a mesma regra com
  //   lastOpenedAt: um pedido atrasado de outro dispositivo não apaga uma
  //   leitura aberta depois.
  // - A hora enviada pelo dispositivo é limitada à hora do servidor (um relógio
  //   adiantado não ganha a todos os outros).

  /** Uma leitura conta como visível só se toda a cadeia estiver publicada. */
  private leituraPublica(readingId: string) {
    return this.prisma.libraryReading.findFirst({
      where: {
        id: readingId,
        status: PUBLICADO,
        unit: { status: PUBLICADO, study: { status: PUBLICADO, collection: { status: PUBLICADO } } },
      },
      select: { id: true, unit: { select: { studyId: true } } },
    });
  }

  private readonly progressoVisivel = {
    study: { status: PUBLICADO, collection: { status: PUBLICADO } },
    reading: { status: PUBLICADO, unit: { status: PUBLICADO } },
  } satisfies Prisma.LibraryReadingProgressWhereInput;

  private readonly selectProgresso = {
    studyId: true,
    lastOpenedAt: true,
    study: { select: { slug: true, title: true } },
    reading: {
      select: { slug: true, label: true, title: true, unit: { select: { slug: true, title: true, number: true } } },
    },
  } satisfies Prisma.LibraryReadingProgressSelect;

  /** Progresso de um estudo: última leitura aberta (pode não existir) e marcas "lida". */
  private async formatar(
    userId: string,
    estudo: { id: string; slug: string; title: string },
    p: Prisma.LibraryReadingProgressGetPayload<{ select: LibraryService['selectProgresso'] }> | null,
  ) {
    const marcas = await this.prisma.libraryReadingMark.findMany({
      where: { userId, reading: { unit: { studyId: estudo.id } } },
      select: { readingId: true, completed: true, changedAt: true },
    });
    if (!p && marcas.length === 0) return null;
    return {
      estudo: { slug: estudo.slug, title: estudo.title },
      leitura: p ? { slug: p.reading.slug, label: p.reading.label, title: p.reading.title, unidade: p.reading.unit } : null,
      updatedAt: p?.lastOpenedAt ?? null,
      marcas,
      completedReadingIds: marcas.filter((m) => m.completed).map((m) => m.readingId),
      concluidas: marcas.filter((m) => m.completed).length,
    };
  }

  async meuProgresso(userId: string) {
    const lista = await this.prisma.libraryReadingProgress.findMany({
      where: { userId, ...this.progressoVisivel },
      orderBy: { lastOpenedAt: 'desc' },
      take: 20,
      select: { ...this.selectProgresso, study: { select: { id: true, slug: true, title: true } } },
    });
    return Promise.all(lista.map((p) => this.formatar(userId, p.study, p)));
  }

  private async progressoPorEstudo(userId: string, estudo: { id: string; slug: string; title: string }) {
    const p = await this.prisma.libraryReadingProgress.findFirst({
      where: { userId, studyId: estudo.id, reading: this.progressoVisivel.reading },
      select: this.selectProgresso,
    });
    return this.formatar(userId, estudo, p);
  }

  async progressoNoEstudo(userId: string, slugEstudo: string) {
    const estudo = await this.prisma.libraryStudy.findFirst({
      where: { slug: slugEstudo, status: PUBLICADO, collection: { status: PUBLICADO } },
      select: { id: true, slug: true, title: true },
    });
    return estudo ? this.progressoPorEstudo(userId, estudo) : null;
  }

  /** Hora de um evento do dispositivo, nunca no futuro em relação ao servidor. */
  private static hora(valor: string | undefined, agora: Date): Date {
    if (!valor) return agora;
    const d = new Date(valor);
    if (Number.isNaN(d.getTime()) || d > agora) return agora;
    return d;
  }

  /**
   * Regista a abertura de uma leitura (se `abertaEm` vier, ou se nada vier) e/ou
   * o estado "lida" (se `concluida` vier). Ambos com resolução atómica.
   */
  async guardarProgresso(
    userId: string,
    dados: { readingId: string; concluida?: boolean; alteradoEm?: string; abertaEm?: string; apenasMarca?: boolean },
  ) {
    const leitura = await this.leituraPublica(dados.readingId);
    if (!leitura) throw new BadRequestException('Leitura inválida.');
    const studyId = leitura.unit.studyId;
    const agora = new Date();

    if (!dados.apenasMarca) {
      const aberta = LibraryService.hora(dados.abertaEm, agora);
      await this.prisma.$executeRaw`
        INSERT INTO "library_reading_progress" ("id", "userId", "studyId", "readingId", "lastOpenedAt", "createdAt", "updatedAt")
        VALUES (gen_random_uuid()::text, ${userId}, ${studyId}, ${dados.readingId}, ${aberta}, ${agora}, ${agora})
        ON CONFLICT ("userId", "studyId") DO UPDATE
          SET "readingId" = EXCLUDED."readingId", "lastOpenedAt" = EXCLUDED."lastOpenedAt", "updatedAt" = EXCLUDED."updatedAt"
          WHERE "library_reading_progress"."lastOpenedAt" <= EXCLUDED."lastOpenedAt"`;
    }

    if (dados.concluida !== undefined) {
      const em = LibraryService.hora(dados.alteradoEm, agora);
      await this.prisma.$executeRaw`
        INSERT INTO "library_reading_marks" ("userId", "readingId", "completed", "changedAt", "updatedAt")
        VALUES (${userId}, ${dados.readingId}, ${dados.concluida}, ${em}, ${agora})
        ON CONFLICT ("userId", "readingId") DO UPDATE
          SET "completed" = EXCLUDED."completed", "changedAt" = EXCLUDED."changedAt", "updatedAt" = EXCLUDED."updatedAt"
          WHERE "library_reading_marks"."changedAt" < EXCLUDED."changedAt"
             OR ("library_reading_marks"."changedAt" = EXCLUDED."changedAt" AND EXCLUDED."completed" = true)`;
    }

    const estudo = await this.prisma.libraryStudy.findUnique({ where: { id: studyId }, select: { id: true, slug: true, title: true } });
    return this.progressoPorEstudo(userId, estudo!);
  }
}
