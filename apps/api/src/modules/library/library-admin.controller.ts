import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuditLogInterceptor } from '../../common/interceptors/audit-log.interceptor';
import { LibraryAdminService, TIPOS, type Tipo } from './library-admin.service';
import {
  CreateCollectionDto,
  CreateReadingDto,
  CreateStudyDto,
  CreateUnitDto,
  PublishDto,
  RejectRevisionDto,
  ReorderDto,
  UpdateCollectionDto,
  UpdateReadingDto,
  UpdateStudyDto,
  UpdateUnitDto,
} from './dto/library.dto';

// Mesmas regras de perfil dos Estudos e Reflexões (studies.controller.ts).
const EDITORES = [UserRole.EDITOR_CONTEUDO, UserRole.PASTOR, UserRole.ADMINISTRADOR, UserRole.SUPER_ADMINISTRADOR];
const PUBLICADORES = [UserRole.MODERADOR, UserRole.ADMINISTRADOR, UserRole.SUPER_ADMINISTRADOR];
const ADMINS = [UserRole.ADMINISTRADOR, UserRole.SUPER_ADMINISTRADOR];

type Eu = { id: string; role: string };

function tipo(valor: string): Tipo {
  if (!(TIPOS as readonly string[]).includes(valor)) {
    throw new BadRequestException(`Tipo inválido. Use: ${TIPOS.join(', ')}.`);
  }
  return valor as Tipo;
}

@ApiTags('biblioteca (administração)')
@Controller('biblioteca/admin')
@UseInterceptors(AuditLogInterceptor)
@Roles(...EDITORES)
export class LibraryAdminController {
  constructor(private readonly admin: LibraryAdminService) {}

  @Get('colecoes')
  colecoes() {
    return this.admin.colecoes();
  }

  @Get('estudos/:id')
  estudo(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.estudo(id);
  }

  @Get('leituras/:id')
  leitura(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.leitura(id);
  }

  @Post('colecoes')
  criarColecao(@Body() dto: CreateCollectionDto) {
    return this.admin.criarColecao(dto);
  }

  @Patch('colecoes/:id')
  editarColecao(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCollectionDto, @CurrentUser() eu: Eu) {
    return this.admin.editarColecao(id, dto, eu);
  }

  @Post('estudos')
  criarEstudo(@Body() dto: CreateStudyDto) {
    return this.admin.criarEstudo(dto);
  }

  @Patch('estudos/:id')
  editarEstudo(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStudyDto, @CurrentUser() eu: Eu) {
    return this.admin.editarEstudo(id, dto, eu);
  }

  @Post('unidades')
  criarUnidade(@Body() dto: CreateUnitDto) {
    return this.admin.criarUnidade(dto);
  }

  @Patch('unidades/:id')
  editarUnidade(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUnitDto, @CurrentUser() eu: Eu) {
    return this.admin.editarUnidade(id, dto, eu);
  }

  @Post('leituras')
  criarLeitura(@Body() dto: CreateReadingDto) {
    return this.admin.criarLeitura(dto);
  }

  @Patch('leituras/:id')
  editarLeitura(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateReadingDto, @CurrentUser() eu: Eu) {
    return this.admin.editarLeitura(id, dto, eu);
  }

  @Put(':tipo/ordem')
  ordenar(@Param('tipo') t: string, @Body() dto: ReorderDto, @CurrentUser() eu: Eu) {
    return this.admin.ordenar(tipo(t), dto.ids, eu);
  }

  // ---------- Propostas de alteração a conteúdo publicado ----------

  @Get('propostas')
  propostas(@CurrentUser() eu: Eu, @Query('estado') estado?: string, @Query('minhas') minhas?: string, @Query('conteudo') conteudo?: string) {
    return this.admin.propostas({ estado, minhas: minhas === '1' || minhas === 'true', entityId: conteudo }, eu);
  }

  @Get('propostas/:id')
  proposta(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.proposta(id);
  }

  @Get(':tipo/:id/propostas')
  propostasDoConteudo(@Param('tipo') t: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.propostasDoConteudo(tipo(t), id);
  }

  /** Aprovar: só moderador ou superior. Um editor não consegue aprovar, nem a sua própria proposta. */
  @Roles(...PUBLICADORES)
  @Patch('propostas/:id/aprovar')
  aprovar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() eu: Eu) {
    return this.admin.aprovar(id, eu);
  }

  @Roles(...PUBLICADORES)
  @Patch('propostas/:id/rejeitar')
  rejeitar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectRevisionDto, @CurrentUser() eu: Eu) {
    return this.admin.rejeitar(id, eu, dto.motivo);
  }

  /** O autor pode retirar a sua proposta pendente. */
  @Patch('propostas/:id/retirar')
  retirar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() eu: Eu) {
    return this.admin.retirar(id, eu);
  }

  @Roles(...PUBLICADORES)
  @Patch(':tipo/:id/publicar')
  publicar(@Param('tipo') t: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PublishDto) {
    return this.admin.publicar(tipo(t), id, dto?.emCascata ?? false);
  }

  @Roles(...PUBLICADORES)
  @Patch(':tipo/:id/despublicar')
  despublicar(@Param('tipo') t: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.despublicar(tipo(t), id);
  }

  @Roles(...ADMINS)
  @Delete(':tipo/:id')
  apagar(@Param('tipo') t: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.apagar(tipo(t), id);
  }
}
