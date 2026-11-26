import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from '../../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { UserRole } from '@prisma/client';
import { SessionsService, type MetaPedido } from './sessions.service';
import { eProtegido } from '../../common/utils/contas-protegidas';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly sessions: SessionsService) {}

  /** Procura por e-mail sem distinguir maiúsculas (evita contas duplicadas por "A@x" vs "a@x"). */
  porEmail(email: string) {
    return this.prisma.user.findFirst({ where: { email: { equals: email.trim(), mode: 'insensitive' } } });
  }

  async register(dto: RegisterDto, meta: MetaPedido = {}) {
    // Endereços das contas de administração principal estão reservados (criadas só pelo operador).
    if (eProtegido(dto.email) || (await this.porEmail(dto.email))) throw new ConflictException('Este e-mail já está registado.');

    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email.trim(),
        phone: dto.phone,
        passwordHash,
        role: UserRole.UTILIZADOR_REGISTADO,
      },
    });
    return this.sessions.criar(user, 'password', meta);
  }

  async login(dto: LoginDto, meta: MetaPedido = {}) {
    const user = await this.porEmail(dto.email);
    // Contas criadas por Microsoft/Google não têm palavra-passe própria.
    if (!user || !user.hasPassword || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('Credenciais inválidas.');
    }
    if (!user.isActive) throw new UnauthorizedException('Conta desativada. Contacte o suporte.');
    return this.sessions.criar(user, 'password', meta);
  }

  refresh(refreshToken: string, meta: MetaPedido = {}) {
    return this.sessions.renovar(refreshToken, meta);
  }
}
