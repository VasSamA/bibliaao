import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SessionsService, type MetaPedido } from './sessions.service';
import { OidcService } from './oidc.service';

const meta = (req: Request): MetaPedido => ({ ip: req.ip, userAgent: req.headers['user-agent'] ?? null });
type Eu = { id: string; sessionId?: string };

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessions: SessionsService,
    private readonly oidc: OidcService,
  ) {}

  @Public()
  @Post('registo')
  register(@Body() dto: RegisterDto, @Req() req: Request) {
    return this.authService.register(dto, meta(req));
  }

  @Public()
  @Post('login')
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.login(dto, meta(req));
  }

  /** Renova a sessão. refreshToken null na resposta = manter o refresh token actual (renovação simultânea). */
  @Public()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body('refreshToken') refreshToken: string, @Req() req: Request) {
    return this.authService.refresh(refreshToken, meta(req));
  }

  /** Termina a sessão deste dispositivo. Público: funciona mesmo com o access token expirado. */
  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Body('refreshToken') refreshToken: string | undefined, @Req() req: Request) {
    const bearer = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
    return this.sessions.terminar(refreshToken, bearer, meta(req));
  }

  // ---------- Sessões da conta (dispositivos) ----------

  @Get('sessoes')
  listarSessoes(@CurrentUser() eu: Eu) {
    return this.sessions.listar(eu.id, eu.sessionId);
  }

  /** Termina uma sessão concreta (ex.: dispositivo perdido). */
  @Delete('sessoes/:id')
  terminarSessao(@CurrentUser() eu: Eu, @Param('id', ParseUUIDPipe) id: string) {
    return this.sessions.revogarPropria(eu.id, id, eu.sessionId);
  }

  /** Termina todas as sessões da conta; por omissão mantém a actual. */
  @Post('sessoes/terminar-todas')
  @HttpCode(200)
  async terminarTodas(@CurrentUser() eu: Eu, @Body('incluirEsta') incluirEsta?: boolean) {
    const n = await this.sessions.revogarTodas(eu.id, 'logout_todas', eu.id, incluirEsta ? undefined : eu.sessionId);
    return { terminadas: n };
  }

  // ---------- Microsoft e Google ----------

  @Public()
  @Get('externo/fornecedores')
  fornecedores() {
    return this.oidc.fornecedores();
  }

  @Public()
  @Post('externo/:fornecedor/iniciar')
  @HttpCode(200)
  iniciar(@Param('fornecedor') f: string, @Body('voltarA') voltarA?: string) {
    return this.oidc.iniciar(f, 'entrar', voltarA);
  }

  /** Associar uma conta externa à conta com sessão iniciada (prova de controlo de ambas). */
  @Post('externo/:fornecedor/associar')
  @HttpCode(200)
  associar(@CurrentUser() eu: Eu, @Param('fornecedor') f: string, @Body('voltarA') voltarA?: string) {
    return this.oidc.iniciar(f, 'associar', voltarA, eu.id);
  }

  @Public()
  @Get('externo/:fornecedor/retorno')
  async retorno(
    @Param('fornecedor') f: string,
    @Query() q: { code?: string; state?: string; error?: string },
    @Req() req: Request,
    @Res() res: Response,
  ) {
    res.redirect(302, await this.oidc.retorno(f, q, meta(req)));
  }

  @Public()
  @Post('externo/trocar')
  @HttpCode(200)
  trocar(@Body('codigo') codigo: string, @Req() req: Request) {
    return this.oidc.trocar(codigo, meta(req));
  }

  @Get('externo/associacoes')
  associacoes(@CurrentUser() eu: Eu) {
    return this.oidc.associacoes(eu.id);
  }

  @Delete('externo/:fornecedor')
  desassociar(@CurrentUser() eu: Eu, @Param('fornecedor') f: string) {
    return this.oidc.desassociar(eu.id, f);
  }
}
