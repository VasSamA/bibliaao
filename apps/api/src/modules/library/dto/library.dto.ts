import { PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLUG_MSG = { message: 'O endereço (slug) só pode ter letras minúsculas, números e hífenes, ex.: licao-9.' };
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const DATA_MSG = { message: 'Data no formato AAAA-MM-DD.' };
const ESTADOS = ['RASCUNHO', 'PENDENTE_APROVACAO', 'ARQUIVADO', 'REJEITADO'];

// O estado PUBLICADO só se atribui pelos endpoints /publicar (perfil MODERADOR
// ou superior), tal como nos estudos. Por isso não é aceite aqui.

export class CreateCollectionDto {
  @IsString() @MaxLength(200) title: string;
  @IsString() @Matches(SLUG, SLUG_MSG) @MaxLength(120) slug: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) coverImageUrl?: string | null;
  @IsOptional() @IsInt() order?: number;
  @IsOptional() @IsIn(ESTADOS) status?: string;
}
export class UpdateCollectionDto extends PartialType(CreateCollectionDto) {
  /** Versão que o editor abriu (bloqueio optimista). Recomendado. */
  @IsOptional() @IsInt() @Min(1) version?: number;
}

export class CreateStudyDto {
  @IsUUID() collectionId: string;
  @IsString() @MaxLength(200) title: string;
  @IsString() @Matches(SLUG, SLUG_MSG) @MaxLength(120) slug: string;
  @IsOptional() @IsString() @MaxLength(300) subtitle?: string | null;
  @IsOptional() @IsString() @MaxLength(4000) description?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) coverImageUrl?: string | null;
  @IsOptional() @IsString() @MaxLength(300) coverImageAlt?: string | null;
  @IsOptional() @IsString() @MaxLength(40) unitLabel?: string;
  @IsOptional() @IsString() @MaxLength(40) readingLabel?: string;
  @IsOptional() @IsInt() @Min(1900) @Max(2200) year?: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(4) quarter?: number | null;
  @IsOptional() @Matches(DATA, DATA_MSG) startsOn?: string | null;
  @IsOptional() @Matches(DATA, DATA_MSG) endsOn?: string | null;
  @IsOptional() @IsString() @MaxLength(4000) credits?: string | null;
  @IsOptional() @IsInt() order?: number;
  @IsOptional() @IsIn(ESTADOS) status?: string;
}
export class UpdateStudyDto extends PartialType(CreateStudyDto) {
  /** Versão que o editor abriu (bloqueio optimista). Recomendado. */
  @IsOptional() @IsInt() @Min(1) version?: number;
}

export class CreateUnitDto {
  @IsUUID() studyId: string;
  @IsString() @MaxLength(200) title: string;
  @IsString() @Matches(SLUG, SLUG_MSG) @MaxLength(120) slug: string;
  @IsOptional() @IsInt() @Min(0) @Max(10000) number?: number | null;
  @IsOptional() @IsString() @MaxLength(4000) summary?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) coverImageUrl?: string | null;
  @IsOptional() @IsString() @MaxLength(300) coverImageAlt?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) memoryVerseText?: string | null;
  @IsOptional() @IsString() @MaxLength(200) memoryVerseReference?: string | null;
  @IsOptional() @Matches(DATA, DATA_MSG) startsOn?: string | null;
  @IsOptional() @Matches(DATA, DATA_MSG) endsOn?: string | null;
  @IsOptional() @IsInt() order?: number;
  @IsOptional() @IsIn(ESTADOS) status?: string;
}
export class UpdateUnitDto extends PartialType(CreateUnitDto) {
  /** Versão que o editor abriu (bloqueio optimista). Recomendado. */
  @IsOptional() @IsInt() @Min(1) version?: number;
}

export class CreateReadingDto {
  @IsUUID() unitId: string;
  @IsString() @MaxLength(200) title: string;
  @IsString() @Matches(SLUG, SLUG_MSG) @MaxLength(120) slug: string;
  @IsOptional() @IsString() @MaxLength(80) label?: string | null;
  @IsOptional() @Matches(DATA, DATA_MSG) date?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) coverImageUrl?: string | null;
  @IsOptional() @IsString() @MaxLength(300) coverImageAlt?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) memoryVerseText?: string | null;
  @IsOptional() @IsString() @MaxLength(200) memoryVerseReference?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(60) @IsString({ each: true }) @MaxLength(200, { each: true }) references?: string[];
  /** Lista de blocos; validada em content-blocks.ts. */
  @IsOptional() @IsArray() content?: unknown[];
  @IsOptional() @IsInt() order?: number;
  @IsOptional() @IsIn(ESTADOS) status?: string;
}
export class UpdateReadingDto extends PartialType(CreateReadingDto) {
  /** Versão que o editor abriu (bloqueio optimista). Recomendado. */
  @IsOptional() @IsInt() @Min(1) version?: number;
}

export class ReorderDto {
  @IsArray() @ArrayMaxSize(500) @IsUUID('all', { each: true }) ids: string[];
}

export class PublishDto {
  /** Publicar também tudo o que está abaixo (ex.: todas as lições e leituras de um trimestre). */
  @IsOptional() @IsBoolean() emCascata?: boolean;
}

export class SaveProgressDto {
  @IsUUID() readingId: string;
  /** true/false = marcar/desmarcar como lida. Omitido = não mexe no estado "lida". */
  @IsOptional() @IsBoolean() concluida?: boolean;
  /** Hora (ISO) em que o dispositivo marcou/desmarcou; resolve conflitos entre dispositivos. */
  @IsOptional() @IsISO8601() alteradoEm?: string;
  /** Hora (ISO) em que a leitura foi aberta («Continuar a ler»). */
  @IsOptional() @IsISO8601() abertaEm?: string;
  /** Só sincronizar o estado "lida", sem mudar a última leitura aberta. */
  @IsOptional() @IsBoolean() apenasMarca?: boolean;
}

export class RejectRevisionDto {
  @IsOptional() @IsString() @MaxLength(2000) motivo?: string;
}
