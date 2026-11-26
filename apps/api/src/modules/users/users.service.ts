import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UserRole } from '@prisma/client';
import { SessionsService } from '../auth/sessions.service';
import { eProtegido, emailsProtegidos } from '../../common/utils/contas-protegidas';
import { auditar } from '../../common/utils/auditoria';

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);
  constructor(private readonly prisma: PrismaService, private readonly sessions: SessionsService) {}

  /**
   * Ao arrancar: garante que as contas de administração principal existentes
   * mantêm SUPER_ADMINISTRADOR e estão activas (repõe se alguém as alterou na
   * base). Só actua sobre contas JÁ promovidas pelo operador (ver
   * garantir-super-admin.ts); uma conta com o endereço mas nunca promovida não
   * é tocada e fica um aviso no registo.
   */
  async onModuleInit() {
    try {
      for (const email of emailsProtegidos()) {
        const u = await this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
        if (!u) {
          this.logger.warn(`Conta de administração principal ${email} não existe. Criar com: npm run admin:garantir`);
          continue;
        }
        const marcada = await this.prisma.auditLog.findFirst({
          where: { action: 'admin.master.garantir', entityId: u.id },
          select: { id: true },
        });
        if (!marcada) {
          this.logger.warn(`Conta ${email} existe mas nunca foi confirmada pelo operador. Correr: npm run admin:garantir`);
          continue;
        }
        if (u.role !== UserRole.SUPER_ADMINISTRADOR || !u.isActive) {
          await this.prisma.user.update({ where: { id: u.id }, data: { role: UserRole.SUPER_ADMINISTRADOR, isActive: true } });
          await auditar(this.prisma, { action: 'admin.master.reposto', entityType: 'user', entityId: u.id, metadata: { antes: { role: u.role, isActive: u.isActive } } });
          this.logger.warn(`Perfil SUPER_ADMINISTRADOR reposto em ${email}.`);
        }
      }
    } catch (e) {
      this.logger.error(`Verificação das contas de administração principal falhou: ${(e as Error).message}`);
    }
  }

  /** Bloqueia acções sobre a conta de administração principal feitas por outra pessoa. */
  private async exigirNaoProtegida(id: string, accao: string, porUserId?: string) {
    const u = await this.prisma.user.findUnique({ where: { id }, select: { email: true } });
    if (u && eProtegido(u.email) && porUserId !== id) {
      throw new ForbiddenException(`Esta é uma conta de administração principal protegida: não é possível ${accao}.`);
    }
  }

  async findAll(params: { page?: number; pageSize?: number; role?: UserRole }) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const where = params.role ? { role: params.role } : {};

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Utilizador não encontrado.');
    const { passwordHash, ...safe } = user;
    return safe;
  }

  async update(id: string, dto: UpdateUserDto) {
    await this.findOne(id);
    const updated = await this.prisma.user.update({ where: { id }, data: dto });
    const { passwordHash, ...safe } = updated;
    return safe;
  }

  async updateRole(id: string, role: UserRole) {
    await this.findOne(id);
    if (role !== UserRole.SUPER_ADMINISTRADOR) await this.exigirNaoProtegida(id, 'alterar o perfil de acesso');
    const updated = await this.prisma.user.update({ where: { id }, data: { role } });
    const { passwordHash, ...safe } = updated;
    return safe;
  }

  /** Desactivar uma conta revoga logo todas as suas sessões (inclui access tokens já emitidos). */
  async deactivate(id: string, porUserId?: string) {
    await this.findOne(id);
    await this.exigirNaoProtegida(id, 'desactivar a conta', '__ninguem__');
    const user = await this.prisma.user.update({ where: { id }, data: { isActive: false } });
    const terminadas = await this.sessions.revogarTodas(id, 'conta_desactivada', porUserId ?? null);
    const { passwordHash: _p, ...safe } = user;
    return { ...safe, sessoesTerminadas: terminadas };
  }

  async reactivate(id: string) {
    await this.findOne(id);
    const user = await this.prisma.user.update({ where: { id }, data: { isActive: true } });
    const { passwordHash: _p, ...safe } = user;
    return safe;
  }

  /** Encerrar todas as sessões de um utilizador (ex.: dispositivo perdido comunicado ao suporte). */
  async terminarSessoes(id: string, porUserId: string) {
    await this.findOne(id);
    await this.exigirNaoProtegida(id, 'terminar as sessões desta conta', porUserId);
    return { terminadas: await this.sessions.revogarTodas(id, 'admin', porUserId) };
  }

  async changePassword(id: string, dto: ChangePasswordDto, sessaoActual?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Utilizador não encontrado.');
    if (!user.hasPassword) {
      throw new BadRequestException('Esta conta entra com Microsoft ou Google e não tem palavra-passe própria.');
    }

    const currentValid = await argon2.verify(user.passwordHash, dto.currentPassword);
    if (!currentValid) throw new UnauthorizedException('Senha atual incorreta.');

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException('A nova senha deve ser diferente da atual.');
    }

    const passwordHash = await argon2.hash(dto.newPassword);
    await this.prisma.user.update({ where: { id }, data: { passwordHash } });
    // Por segurança, termina as sessões dos outros dispositivos.
    const terminadas = await this.sessions.revogarTodas(id, 'senha_alterada', id, sessaoActual);
    return { message: 'Senha alterada com sucesso.', sessoesTerminadas: terminadas };
  }
}
