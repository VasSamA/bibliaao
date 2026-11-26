import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { LibraryService } from './library.service';
import { SaveProgressDto } from './dto/library.dto';

/** Área pública da biblioteca de estudos (só conteúdo publicado) e progresso do leitor. */
@ApiTags('biblioteca')
@Controller('biblioteca')
export class LibraryController {
  constructor(private readonly library: LibraryService) {}

  @Public()
  @Get()
  biblioteca(@Query('q') q?: string, @Query('colecao') colecao?: string) {
    return this.library.biblioteca({ q, colecao });
  }

  @Public()
  @Get('estudos/:estudo')
  estudo(@Param('estudo') estudo: string) {
    return this.library.estudo(estudo);
  }

  @Public()
  @Get('estudos/:estudo/unidades/:unidade')
  unidade(@Param('estudo') estudo: string, @Param('unidade') unidade: string) {
    return this.library.unidade(estudo, unidade);
  }

  @Public()
  @Get('estudos/:estudo/unidades/:unidade/leituras/:leitura')
  leitura(@Param('estudo') estudo: string, @Param('unidade') unidade: string, @Param('leitura') leitura: string) {
    return this.library.leitura(estudo, unidade, leitura);
  }

  // Progresso: qualquer utilizador autenticado (guard JWT global).
  @Get('progresso')
  meuProgresso(@CurrentUser() user: { id: string }) {
    return this.library.meuProgresso(user.id);
  }

  @Get('estudos/:estudo/progresso')
  progressoNoEstudo(@CurrentUser() user: { id: string }, @Param('estudo') estudo: string) {
    return this.library.progressoNoEstudo(user.id, estudo);
  }

  @Put('progresso')
  guardarProgresso(@CurrentUser() user: { id: string }, @Body() dto: SaveProgressDto) {
    return this.library.guardarProgresso(user.id, dto);
  }
}
