import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { SessionsService } from '../sessions.service';

/**
 * Valida o access token E a sessão a que pertence (sid): uma sessão revogada,
 * expirada ou de uma conta desactivada deixa de ser aceite de imediato, mesmo
 * que o access token ainda não tenha expirado. O perfil (role) vem da base de
 * dados, não do token, para que promoções e despromoções contem logo.
 * Tokens emitidos antes desta versão (sem sid) são recusados.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly sessions: SessionsService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_ACCESS_SECRET ?? 'change-me-access-secret',
    });
  }

  async validate(payload: { sub: string; sid?: string }) {
    if (!payload?.sid) return null;
    const sessao = await this.sessions.sessaoActiva(payload.sid, payload.sub);
    if (!sessao) return null;
    const { passwordHash: _p, ...safeUser } = sessao.user;
    return { ...safeUser, sessionId: sessao.id };
  }
}
