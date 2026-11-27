import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Saúde da API, usada pelo deploy (infra/deploy/verificar-api.sh) e por monitorização.
 *
 * - versao: commit publicado (VERSAO_APP, definido pelo workflow ao activar a imagem).
 * - base:   a base responde e tem as tabelas mais recentes do schema desta versão.
 *
 * Não expõe dados nem detalhes de erros.
 */
@ApiTags('saude')
@Controller('saude')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @SkipThrottle()
  @Get()
  async verificar() {
    const versao = process.env.VERSAO_APP || 'desconhecida';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      // Falham se a base não tiver as migrações de 20261125 (sessões e propostas).
      await this.prisma.userSession.findFirst({ select: { id: true } });
      await this.prisma.libraryRevision.findFirst({ select: { id: true } });
    } catch {
      throw new ServiceUnavailableException({ estado: 'erro', versao, base: 'indisponivel' });
    }
    return { estado: 'ok', versao, base: 'ok' };
  }
}
