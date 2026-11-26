import { BadRequestException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'crypto';
import * as argon2 from 'argon2';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { auditar } from '../../common/utils/auditoria';
import { eProtegido } from '../../common/utils/contas-protegidas';
import { SessionsService, aleatorio, hash, type MetaPedido } from './sessions.service';

export const FORNECEDORES = ['microsoft', 'google'] as const;
export type Fornecedor = (typeof FORNECEDORES)[number];

/** Tenant das contas pessoais Microsoft (MSA). */
const TENANT_MSA = '9188040d-6c67-4c5b-b112-36a304b66dad';
const VALIDADE_FLUXO_MS = 10 * 60_000;
const VALIDADE_TROCA_MS = 2 * 60_000;

type Config = {
  id: Fornecedor;
  nome: string;
  clientId: string;
  clientSecret: string;
  authorizeUrl: string;
  tokenUrl: string;
  jwksUrl: string;
  validarEmissor: (iss: string | undefined, claims: JWTPayload) => boolean;
};

export type Identidade = { subject: string; tenantId?: string; email?: string; emailVerificado: boolean; nome?: string };

/** Erros conhecidos que o site traduz em mensagens (ver apps/web/app/login). */
export type ErroExterno =
  | 'cancelado'
  | 'falha'
  | 'estado-invalido'
  | 'conta-existente'
  | 'conta-desactivada'
  | 'sem-email'
  | 'ja-associada'
  | 'tenant-nao-permitido';

class FalhaExterna extends Error {
  constructor(readonly codigo: ErroExterno, detalhe?: string) {
    super(detalhe ?? codigo);
  }
}

/**
 * Início de sessão com Microsoft (Entra ID / contas pessoais) e Google pelo
 * fluxo OIDC "authorization code" com PKCE, state e nonce. O id_token é
 * validado no backend (assinatura pelas chaves públicas do fornecedor, emissor,
 * audiência, nonce e validade). Nenhuma conta é associada só por o e-mail
 * coincidir: isso exige entrar primeiro com a palavra-passe e associar nas
 * definições.
 */
@Injectable()
export class OidcService {
  private readonly logger = new Logger(OidcService.name);
  private readonly jwks = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

  constructor(private readonly prisma: PrismaService, private readonly sessions: SessionsService) {}

  // ---------- Configuração (só variáveis de ambiente; nada de segredos no código) ----------

  config(id: string): Config | null {
    const env = process.env;
    if (id === 'microsoft') {
      if (!env.MICROSOFT_CLIENT_ID || !env.MICROSOFT_CLIENT_SECRET) return null;
      const host = (env.MICROSOFT_AUTHORITY_HOST ?? 'https://login.microsoftonline.com').replace(/\/$/, '');
      const tenant = env.MICROSOFT_TENANT ?? 'common';
      const permitidos = (env.MICROSOFT_ALLOWED_TENANTS ?? '')
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
        .map((t) => (t === 'consumers' ? TENANT_MSA : t));
      return {
        id: 'microsoft',
        nome: 'Microsoft',
        clientId: env.MICROSOFT_CLIENT_ID,
        clientSecret: env.MICROSOFT_CLIENT_SECRET,
        authorizeUrl: `${host}/${tenant}/oauth2/v2.0/authorize`,
        tokenUrl: `${host}/${tenant}/oauth2/v2.0/token`,
        jwksUrl: `${host}/${tenant}/discovery/v2.0/keys`,
        validarEmissor: (iss, c) => {
          const tid = String(c.tid ?? '').toLowerCase();
          if (!tid || iss !== `${host}/${tid}/v2.0`) return false;
          if (tenant === 'consumers' && tid !== TENANT_MSA) return false;
          if (tenant === 'organizations' && tid === TENANT_MSA) return false;
          if (!['common', 'consumers', 'organizations'].includes(tenant) && tid !== tenant.toLowerCase()) return false;
          if (permitidos.length && !permitidos.includes(tid)) throw new FalhaExterna('tenant-nao-permitido');
          return true;
        },
      };
    }
    if (id === 'google') {
      if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return null;
      const emissores = env.GOOGLE_ISSUER ? [env.GOOGLE_ISSUER] : ['https://accounts.google.com', 'accounts.google.com'];
      return {
        id: 'google',
        nome: 'Google',
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        authorizeUrl: env.GOOGLE_AUTH_URL ?? 'https://accounts.google.com/o/oauth2/v2/auth',
        tokenUrl: env.GOOGLE_TOKEN_URL ?? 'https://oauth2.googleapis.com/token',
        jwksUrl: env.GOOGLE_JWKS_URL ?? 'https://www.googleapis.com/oauth2/v3/certs',
        validarEmissor: (iss) => Boolean(iss && emissores.includes(iss)),
      };
    }
    return null;
  }

  fornecedores() {
    return FORNECEDORES.map((id) => ({ id, nome: id === 'microsoft' ? 'Microsoft' : 'Google', activo: Boolean(this.config(id)) }));
  }

  private exigir(id: string): Config {
    if (!(FORNECEDORES as readonly string[]).includes(id)) throw new NotFoundException('Fornecedor desconhecido.');
    const c = this.config(id);
    if (!c) throw new ServiceUnavailableException(`O início de sessão com ${id} não está configurado.`);
    return c;
  }

  private urlRetorno(id: Fornecedor) {
    const base = (process.env.AUTH_REDIRECT_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
    return `${base}/auth/externo/${id}/retorno`;
  }

  get urlSite() {
    return (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  }

  /** Só caminhos relativos do próprio site (evita redireccionamentos abertos). */
  static caminhoSeguro(v: unknown, omissao: string): string {
    if (typeof v !== 'string' || !v.startsWith('/') || v.startsWith('//') || v.includes('\\') || v.length > 300) return omissao;
    return v;
  }

  // ---------- 1. Iniciar ----------

  async iniciar(id: string, modo: 'entrar' | 'associar', voltarA: unknown, userId?: string) {
    const c = this.exigir(id);
    const state = aleatorio(24);
    const codeVerifier = aleatorio(48);
    const nonce = aleatorio(24);
    await this.prisma.authFlow.create({
      data: {
        stateHash: hash(state),
        provider: c.id,
        mode: modo,
        userId: userId ?? null,
        codeVerifier,
        nonce,
        redirectTo: OidcService.caminhoSeguro(voltarA, modo === 'associar' ? '/perfil/definicoes' : '/perfil'),
        expiresAt: new Date(Date.now() + VALIDADE_FLUXO_MS),
      },
    });
    // Limpeza oportunista de fluxos antigos.
    await this.prisma.authFlow.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 24 * 3600_000) } } });

    const p = new URLSearchParams({
      client_id: c.clientId,
      response_type: 'code',
      redirect_uri: this.urlRetorno(c.id),
      scope: 'openid profile email',
      state,
      nonce,
      code_challenge: createHash('sha256').update(codeVerifier).digest('base64url'),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });
    if (c.id === 'microsoft') p.set('response_mode', 'query');
    return { url: `${c.authorizeUrl}?${p.toString()}` };
  }

  // ---------- 2. Retorno do fornecedor ----------

  /** Devolve sempre o endereço do site para onde redireccionar (sucesso ou erro). */
  async retorno(id: string, q: { code?: string; state?: string; error?: string }, meta: MetaPedido): Promise<string> {
    let modo = 'entrar';
    let destinoErro = '/login';
    try {
      if (!(FORNECEDORES as readonly string[]).includes(id)) throw new FalhaExterna('falha');
      const fluxo = q.state
        ? await this.prisma.authFlow.findUnique({ where: { stateHash: hash(String(q.state)) } })
        : null;
      if (!fluxo || fluxo.provider !== id || fluxo.consumedAt || fluxo.exchangeCodeHash || fluxo.expiresAt < new Date()) {
        throw new FalhaExterna('estado-invalido');
      }
      modo = fluxo.mode;
      destinoErro = modo === 'associar' ? '/perfil/definicoes' : '/login';
      // O state só serve uma vez.
      const gasto = await this.prisma.authFlow.updateMany({
        where: { id: fluxo.id, consumedAt: null, exchangeCodeHash: null },
        data: { consumedAt: new Date() },
      });
      if (gasto.count === 0) throw new FalhaExterna('estado-invalido');

      if (q.error) throw new FalhaExterna(q.error === 'access_denied' ? 'cancelado' : 'falha', `erro do fornecedor: ${q.error}`);
      if (!q.code) throw new FalhaExterna('falha', 'sem código');

      const c = this.exigir(id);
      const identidade = await this.validarCodigo(c, String(q.code), fluxo.codeVerifier, fluxo.nonce);

      if (modo === 'associar') {
        await this.associar(c.id, identidade, fluxo.userId, meta);
        return `${this.urlSite}${this.juntar(fluxo.redirectTo ?? '/perfil/definicoes', { associado: c.id })}`;
      }

      const userId = await this.entrarOuCriar(c.id, identidade, meta);
      const codigo = aleatorio(32);
      await this.prisma.authFlow.update({
        where: { id: fluxo.id },
        data: { exchangeCodeHash: hash(codigo), resultUserId: userId, consumedAt: null, expiresAt: new Date(Date.now() + VALIDADE_TROCA_MS) },
      });
      return `${this.urlSite}/login/externo?codigo=${encodeURIComponent(codigo)}`;
    } catch (e) {
      const codigo: ErroExterno = e instanceof FalhaExterna ? e.codigo : 'falha';
      if (!(e instanceof FalhaExterna)) this.logger.warn(`Falha no retorno de ${id}: ${(e as Error)?.message}`);
      await auditar(this.prisma, {
        action: `auth.externo.erro.${codigo}`,
        metadata: { fornecedor: id, modo, detalhe: (e as Error)?.message?.slice(0, 200) },
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
      return `${this.urlSite}${this.juntar(destinoErro, { erro: codigo, fornecedor: id })}`;
    }
  }

  private juntar(caminho: string, q: Record<string, string>) {
    return `${caminho}${caminho.includes('?') ? '&' : '?'}${new URLSearchParams(q).toString()}`;
  }

  private async validarCodigo(c: Config, code: string, codeVerifier: string, nonce: string): Promise<Identidade> {
    const res = await fetch(c.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: this.urlRetorno(c.id),
        client_id: c.clientId,
        client_secret: c.clientSecret,
        code_verifier: codeVerifier,
      }),
    });
    const corpo = (await res.json().catch(() => ({}))) as { id_token?: string; error?: string };
    if (!res.ok || !corpo.id_token) throw new FalhaExterna('falha', `troca de código recusada: ${corpo.error ?? res.status}`);

    let jwks = this.jwks.get(c.jwksUrl);
    if (!jwks) {
      jwks = createRemoteJWKSet(new URL(c.jwksUrl));
      this.jwks.set(c.jwksUrl, jwks);
    }
    let claims: JWTPayload;
    try {
      ({ payload: claims } = await jwtVerify(corpo.id_token, jwks, { audience: c.clientId, clockTolerance: 60 }));
    } catch (e) {
      throw new FalhaExterna('falha', `id_token inválido: ${(e as Error).message}`);
    }
    if (!c.validarEmissor(claims.iss, claims)) throw new FalhaExterna('falha', `emissor inválido: ${claims.iss}`);
    if (claims.nonce !== nonce) throw new FalhaExterna('falha', 'nonce inválido');
    if (!claims.sub) throw new FalhaExterna('falha', 'sem sub');

    const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
    if (c.id === 'microsoft') {
      const tid = String(claims.tid).toLowerCase();
      const email = texto(claims.email) ?? (texto(claims.preferred_username)?.includes('@') ? texto(claims.preferred_username) : undefined);
      return {
        subject: `${tid}:${texto(claims.oid) ?? claims.sub}`,
        tenantId: tid,
        email: email?.toLowerCase(),
        // A Microsoft não garante que o e-mail foi verificado; não se marca como verificado.
        emailVerificado: false,
        nome: texto(claims.name),
      };
    }
    const verificado = claims.email_verified === true || claims.email_verified === 'true';
    return {
      subject: claims.sub,
      email: verificado ? texto(claims.email)?.toLowerCase() : undefined,
      emailVerificado: verificado,
      nome: texto(claims.name),
    };
  }

  private async entrarOuCriar(provider: Fornecedor, id: Identidade, meta: MetaPedido): Promise<string> {
    const existente = await this.prisma.userIdentity.findUnique({
      where: { provider_subject: { provider, subject: id.subject } },
      include: { user: { select: { id: true, isActive: true } } },
    });
    if (existente) {
      if (!existente.user.isActive) throw new FalhaExterna('conta-desactivada');
      await this.prisma.userIdentity.update({ where: { id: existente.id }, data: { lastLoginAt: new Date(), email: id.email } });
      return existente.user.id;
    }
    if (!id.email) throw new FalhaExterna('sem-email');
    // Nunca associar automaticamente por e-mail: a pessoa tem de provar que controla a conta.
    const mesmoEmail = await this.prisma.user.findFirst({ where: { email: { equals: id.email, mode: 'insensitive' } } });
    if (mesmoEmail || eProtegido(id.email)) throw new FalhaExterna('conta-existente');

    const user = await this.prisma.user.create({
      data: {
        name: id.nome ?? id.email.split('@')[0],
        email: id.email,
        // Palavra-passe aleatória e inutilizável; hasPassword=false bloqueia o login por senha.
        passwordHash: await argon2.hash(aleatorio(32)),
        hasPassword: false,
        role: UserRole.UTILIZADOR_REGISTADO, // nunca privilégios a partir do fornecedor
        emailVerifiedAt: id.emailVerificado ? new Date() : null,
        identities: { create: { provider, subject: id.subject, tenantId: id.tenantId, email: id.email, lastLoginAt: new Date() } },
      },
    });
    await auditar(this.prisma, {
      userId: user.id,
      action: 'auth.externo.registo',
      entityType: 'user',
      entityId: user.id,
      metadata: { fornecedor: provider },
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });
    return user.id;
  }

  private async associar(provider: Fornecedor, id: Identidade, userId: string | null, meta: MetaPedido) {
    const user = userId ? await this.prisma.user.findUnique({ where: { id: userId } }) : null;
    if (!user) throw new FalhaExterna('estado-invalido');
    if (!user.isActive) throw new FalhaExterna('conta-desactivada');
    const existente = await this.prisma.userIdentity.findUnique({ where: { provider_subject: { provider, subject: id.subject } } });
    if (existente && existente.userId !== user.id) throw new FalhaExterna('ja-associada');
    if (!existente) {
      await this.prisma.userIdentity.create({
        data: { userId: user.id, provider, subject: id.subject, tenantId: id.tenantId, email: id.email },
      });
      await auditar(this.prisma, {
        userId: user.id,
        action: 'auth.externo.associar',
        entityType: 'user',
        entityId: user.id,
        metadata: { fornecedor: provider },
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
    }
  }

  // ---------- 3. Troca do código de uso único por uma sessão ----------

  async trocar(codigo: unknown, meta: MetaPedido) {
    if (typeof codigo !== 'string' || codigo.length > 200) throw new BadRequestException('Código inválido.');
    const fluxo = await this.prisma.authFlow.findUnique({ where: { exchangeCodeHash: hash(codigo) } });
    if (!fluxo || fluxo.consumedAt || fluxo.expiresAt < new Date() || !fluxo.resultUserId) {
      throw new BadRequestException('O código de início de sessão expirou ou já foi usado. Tente novamente.');
    }
    const gasto = await this.prisma.authFlow.updateMany({ where: { id: fluxo.id, consumedAt: null }, data: { consumedAt: new Date() } });
    if (gasto.count === 0) throw new BadRequestException('O código de início de sessão já foi usado.');
    const user = await this.prisma.user.findUnique({ where: { id: fluxo.resultUserId } });
    if (!user || !user.isActive) throw new BadRequestException('Conta desactivada. Contacte o suporte.');
    const tokens = await this.sessions.criar(user, fluxo.provider, meta);
    return { ...tokens, voltarA: fluxo.redirectTo ?? '/perfil' };
  }

  // ---------- Contas associadas ----------

  async associacoes(userId: string) {
    const [user, ids] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { hasPassword: true, email: true } }),
      this.prisma.userIdentity.findMany({
        where: { userId },
        select: { provider: true, email: true, createdAt: true, lastLoginAt: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    return { temPalavraPasse: user?.hasPassword ?? false, email: user?.email, contas: ids, fornecedores: this.fornecedores() };
  }

  async desassociar(userId: string, provider: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { identities: true } });
    if (!user) throw new NotFoundException();
    const alvo = user.identities.filter((i) => i.provider === provider);
    if (!alvo.length) throw new NotFoundException('Esta conta não está associada.');
    const restantes = user.identities.length - alvo.length;
    if (!user.hasPassword && restantes === 0) {
      throw new BadRequestException('Não pode remover o único método de entrada. Associe outra conta primeiro.');
    }
    await this.prisma.userIdentity.deleteMany({ where: { userId, provider } });
    await auditar(this.prisma, { userId, action: 'auth.externo.desassociar', entityType: 'user', entityId: userId, metadata: { fornecedor: provider } });
    return { ok: true };
  }
}
