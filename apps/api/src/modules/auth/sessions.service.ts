import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { auditar, duracaoMs } from '../../common/utils/auditoria';

export type MetaPedido = { ip?: string | null; userAgent?: string | null };
export type Tokens = { accessToken: string; refreshToken: string | null };

/**
 * Margem para dois separadores/pedidos que renovam o mesmo token ao mesmo tempo
 * (30 s; AUTH_REFRESH_GRACE_SECONDS só para testes).
 */
export const MARGEM_CONCORRENCIA_MS = Number(process.env.AUTH_REFRESH_GRACE_SECONDS ?? 30) * 1000;

export function hash(valor: string) {
  return createHash('sha256').update(valor).digest('hex');
}
export function aleatorio(bytes = 32) {
  return randomBytes(bytes).toString('base64url');
}

/**
 * Política de sessões:
 * - Uma sessão (user_sessions) por início de sessão / dispositivo. Expira por
 *   inactividade (JWT_REFRESH_EXPIRES_IN, 30 dias por omissão, renovável).
 * - Refresh token opaco, guardado só como hash, de uso único (rotação). Usar de
 *   novo um token já gasto, fora de MARGEM_CONCORRENCIA_MS, revoga a sessão.
 * - Access token JWT curto (JWT_ACCESS_EXPIRES_IN) com o id da sessão (sid).
 *   A JwtStrategy valida a sessão em cada pedido: revogar tem efeito imediato,
 *   também nos access tokens já emitidos.
 */
@Injectable()
export class SessionsService {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService) {}

  private get ttlSessaoMs() {
    return duracaoMs(process.env.JWT_REFRESH_EXPIRES_IN, '30d');
  }

  private assinarAcesso(userId: string, sessionId: string, role: string) {
    return this.jwt.sign(
      { sub: userId, sid: sessionId, role },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m' },
    );
  }

  private async novoRefresh(userId: string, sessionId: string, expiresAt: Date) {
    const token = aleatorio(32);
    await this.prisma.refreshToken.create({ data: { userId, sessionId, tokenHash: hash(token), expiresAt } });
    return token;
  }

  async criar(user: { id: string; role: string }, provider: string, meta: MetaPedido): Promise<Tokens> {
    const expiresAt = new Date(Date.now() + this.ttlSessaoMs);
    const sessao = await this.prisma.userSession.create({
      data: {
        userId: user.id,
        provider,
        expiresAt,
        ipAddress: meta.ip ?? undefined,
        userAgent: meta.userAgent?.slice(0, 300) ?? undefined,
      },
    });
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await auditar(this.prisma, {
      userId: user.id,
      action: 'auth.sessao.criar',
      entityType: 'user_session',
      entityId: sessao.id,
      metadata: { provider },
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });
    return {
      accessToken: this.assinarAcesso(user.id, sessao.id, user.role),
      refreshToken: await this.novoRefresh(user.id, sessao.id, expiresAt),
    };
  }

  async renovar(refreshToken: string | undefined, meta: MetaPedido): Promise<Tokens> {
    const invalido = () => new UnauthorizedException('Sessão inválida ou terminada. Inicie sessão novamente.');
    if (!refreshToken || typeof refreshToken !== 'string' || refreshToken.length > 200) throw invalido();
    const agora = new Date();
    const rt = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hash(refreshToken) },
      include: { session: { include: { user: { select: { id: true, role: true, isActive: true } } } } },
    });
    const s = rt?.session;
    if (!rt || !s || rt.revoked || s.revokedAt || s.expiresAt < agora || rt.expiresAt < agora || !s.user.isActive) {
      throw invalido();
    }

    if (rt.usedAt) {
      if (agora.getTime() - rt.usedAt.getTime() <= MARGEM_CONCORRENCIA_MS) {
        // Renovação simultânea (outro separador já rodou este token): só um novo
        // access token; o cliente mantém o refresh token que o outro guardou.
        return { accessToken: this.assinarAcesso(s.userId, s.id, s.user.role), refreshToken: null };
      }
      await this.revogar(s.id, 'reutilizacao', null, meta);
      throw invalido();
    }

    // Reclamar o token de forma atómica: só um pedido o consegue gastar.
    const reclamado = await this.prisma.refreshToken.updateMany({
      where: { id: rt.id, usedAt: null },
      data: { usedAt: agora },
    });
    if (reclamado.count === 0) {
      return { accessToken: this.assinarAcesso(s.userId, s.id, s.user.role), refreshToken: null };
    }
    const expiresAt = new Date(agora.getTime() + this.ttlSessaoMs);
    await this.prisma.userSession.update({ where: { id: s.id }, data: { lastUsedAt: agora, expiresAt } });
    return {
      accessToken: this.assinarAcesso(s.userId, s.id, s.user.role),
      refreshToken: await this.novoRefresh(s.userId, s.id, expiresAt),
    };
  }

  /** Valida o sid de um access token (chamado pela JwtStrategy em cada pedido). */
  async sessaoActiva(sessionId: string, userId: string) {
    const s = await this.prisma.userSession.findUnique({ where: { id: sessionId }, include: { user: true } });
    if (!s || s.userId !== userId || s.revokedAt || s.expiresAt < new Date() || !s.user.isActive) return null;
    return s;
  }

  async revogar(sessionId: string, motivo: string, porUserId: string | null, meta: MetaPedido = {}) {
    const r = await this.prisma.userSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: motivo },
    });
    await this.prisma.refreshToken.updateMany({ where: { sessionId }, data: { revoked: true } });
    if (r.count) {
      await auditar(this.prisma, {
        userId: porUserId,
        action: `auth.sessao.revogar.${motivo}`,
        entityType: 'user_session',
        entityId: sessionId,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
    }
    return r.count;
  }

  /** Revoga todas as sessões da conta (opcionalmente excepto uma). */
  async revogarTodas(userId: string, motivo: string, porUserId: string | null, exceptoSessionId?: string) {
    const alvo = await this.prisma.userSession.findMany({
      where: { userId, revokedAt: null, ...(exceptoSessionId ? { id: { not: exceptoSessionId } } : {}) },
      select: { id: true },
    });
    const ids = alvo.map((s) => s.id);
    if (ids.length) {
      await this.prisma.userSession.updateMany({ where: { id: { in: ids } }, data: { revokedAt: new Date(), revokedReason: motivo } });
      await this.prisma.refreshToken.updateMany({ where: { sessionId: { in: ids } }, data: { revoked: true } });
      await auditar(this.prisma, {
        userId: porUserId,
        action: `auth.sessao.revogar_todas.${motivo}`,
        entityType: 'user',
        entityId: userId,
        metadata: { sessoes: ids.length, exceptoSessionId: exceptoSessionId ?? null },
      });
    }
    return ids.length;
  }

  /**
   * Terminar sessão: aceita o refresh token (mesmo já rodado) ou o access token
   * (mesmo expirado, desde que a assinatura seja válida). Idempotente.
   */
  async terminar(refreshToken: string | undefined, accessToken: string | undefined, meta: MetaPedido) {
    let sessionId: string | null = null;
    let userId: string | null = null;
    if (refreshToken && typeof refreshToken === 'string' && refreshToken.length <= 200) {
      const rt = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hash(refreshToken) } });
      if (rt?.sessionId) {
        sessionId = rt.sessionId;
        userId = rt.userId;
      }
    }
    if (!sessionId && accessToken) {
      try {
        const p = this.jwt.verify(accessToken, { secret: process.env.JWT_ACCESS_SECRET, ignoreExpiration: true });
        if (p?.sid) {
          sessionId = p.sid;
          userId = p.sub;
        }
      } catch {
        /* token inválido: nada a revogar */
      }
    }
    if (sessionId) await this.revogar(sessionId, 'logout', userId, meta);
    return { ok: true };
  }

  async listar(userId: string, sessaoActual?: string) {
    const sessoes = await this.prisma.userSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: 'desc' },
      select: { id: true, provider: true, userAgent: true, ipAddress: true, createdAt: true, lastUsedAt: true },
    });
    return sessoes.map((s) => ({ ...s, actual: s.id === sessaoActual }));
  }

  async revogarPropria(userId: string, sessionId: string, porSessao?: string) {
    const s = await this.prisma.userSession.findFirst({ where: { id: sessionId, userId } });
    if (!s) throw new NotFoundException('Sessão não encontrada.');
    await this.revogar(sessionId, sessionId === porSessao ? 'logout' : 'dispositivo', userId);
    return { ok: true };
  }
}
